import { ImageToolResult } from "@open-qa-stack/domain";

/**
 * Images a session shows its model, at most: an image stays in the conversation, and goes again with
 * every later call to the model, until the session ends.
 */
export const MAX_SESSION_IMAGES = 3;
/** Longest side of an image the model is shown, in pixels: the Copilot SDK reduces a larger one. */
export const MAX_IMAGE_SIDE = 2000;
/** Most bytes of an image the model is shown: the Copilot SDK reduces a larger one. */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** An image as the model runtime sends it: a PNG image in base64. */
export interface EncodedImage {
  readonly mimeType: "image/png";
  readonly data: string;
}

/**
 * What the model and the events of the session are given for the result of a tool: the `result` the model reads and
 * the `tool-result` event reports, each image by its type and size only; and the `images` the model is shown besides,
 * if any, in their order.
 */
export type ShownResult = { readonly result: unknown } | { readonly result: unknown; readonly images: readonly EncodedImage[] };

/**
 * Decides which images of the tools of a session its model is shown.
 *
 * @remarks
 * A model that does not read images is shown none. One that does is shown the first `MAX_SESSION_IMAGES` that the SDK
 * sends as they are, at most `MAX_IMAGE_SIDE` pixels a side and `MAX_IMAGE_BYTES` bytes; the images of one result are
 * shown together or not at all. For any other, the result says why its images are not shown, and the model reads it
 * alone. The result of one image tells it under `image`, that of several under `images`.
 */
export class SessionImages {
  private readonly vision: boolean;
  private shown = 0;

  /** @param vision - Whether the model of the session reads images. */
  public constructor(vision: boolean) {
    this.vision = vision;
  }

  /**
   * What the model and the events are given for a result, the images already recorded considered.
   *
   * @param result - What the tool returned.
   * @returns The result itself, unless it is an `ImageToolResult`: then its value, with the type and size of its images
   * when the model is shown them, or the reason it is not.
   */
  public shownResult(result: unknown): ShownResult {
    if (!(result instanceof ImageToolResult)) return { result };
    const withheld = (reason: string): ShownResult => ({ result: ImageToolResult.withheld(result.value, reason) });
    if (!this.vision) return withheld("The model of this session does not read images.");
    const bounds = `${MAX_IMAGE_SIDE} pixels a side and ${MAX_IMAGE_BYTES} bytes`;
    for (const [at, { width, height }] of result.sizes.entries()) {
      const bytes = result.pngs[at]!.length;
      if (Math.max(width, height) > MAX_IMAGE_SIDE || bytes > MAX_IMAGE_BYTES)
        return withheld(
          `The image is ${width} × ${height} pixels and ${bytes} bytes, more than the ${bounds} shown whole: capture the viewport or one element.`,
        );
    }
    if (this.shown + result.pngs.length > MAX_SESSION_IMAGES) {
      const room = MAX_SESSION_IMAGES - this.shown;
      return withheld(
        room === 0
          ? `The task already holds ${MAX_SESSION_IMAGES} images, the most it may: this one is not shown.`
          : `Only ${room} of the ${result.pngs.length} images of this result would fit in the ${MAX_SESSION_IMAGES} a task may hold: none is shown.`,
      );
    }
    const described = result.sizes.map(({ width, height }) => ({ mimeType: "image/png", width, height }));
    return {
      result: { ...result.value, ...(described.length === 1 ? { image: described[0] } : { images: described }) },
      images: result.pngs.map((png) => ({ mimeType: "image/png", data: Buffer.from(png).toString("base64") })),
    };
  }

  /**
   * Counts the images of a result the model is given against `MAX_SESSION_IMAGES`.
   *
   * @param shown - What `shownResult` gave for it, and the model is given.
   */
  public record(shown: ShownResult): void {
    if ("images" in shown) this.shown += shown.images.length;
  }
}
