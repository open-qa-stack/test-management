import { pngSize, type ImageSize } from "./png-size.ts";

/** The key of a result that says why the model is not shown the images of a tool. */
const IMAGE_NOT_SHOWN = "imageNotShown";

/** The most images one result of a tool gives: two, to compare a screen before and after an action. */
export const MAX_RESULT_IMAGES = 2;

/**
 * What a tool returns when it gives the model images besides its result: the screenshot of a page, say, or a page
 * before and after an action.
 *
 * @remarks
 * The runtime decides whether the model sees the images: only a model that reads images does, within the bounds of its
 * session, and it sees all of them or none. Otherwise the model reads the result alone, with the reason under
 * `imageNotShown`.
 */
export class ImageToolResult {
  /** What the model reads, with or without the images. */
  public readonly value: Readonly<Record<string, unknown>>;
  /** The bytes of each image, PNG images, in the order the model is shown them. */
  public readonly pngs: readonly Uint8Array[];
  /** The size of each image, read from its header. */
  public readonly sizes: readonly ImageSize[];

  /**
   * @param value - What the model reads, with or without the images.
   * @param pngs - The bytes of the images, one or `MAX_RESULT_IMAGES`.
   * @throws Error when the bytes of one are not those of a PNG image, or when there is no image or more than `MAX_RESULT_IMAGES`.
   */
  public constructor(value: Readonly<Record<string, unknown>>, ...pngs: Uint8Array[]) {
    if (pngs.length === 0 || pngs.length > MAX_RESULT_IMAGES) throw new Error(`A result gives 1 to ${MAX_RESULT_IMAGES} images, not ${pngs.length}.`);
    this.value = value;
    this.pngs = pngs;
    this.sizes = pngs.map(pngSize);
  }

  /**
   * A result whose images the model is not shown.
   *
   * @param value - What the model reads.
   * @param reason - Why it is not shown the images, written for the model.
   * @returns The value, with the reason under `imageNotShown`.
   */
  public static withheld(value: Readonly<Record<string, unknown>>, reason: string): Readonly<Record<string, unknown>> {
    return { ...value, [IMAGE_NOT_SHOWN]: reason };
  }
}
