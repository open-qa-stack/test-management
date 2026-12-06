import type { ReactNode } from "react";
import { Button, IconButton } from "../components/button.tsx";

/** What a view of another tool, set in the page, needs. */
export interface EmbeddedViewProps {
  /** What the view shows, which titles its frame for assistive technologies. */
  readonly title: string;
  /** The address the frame shows. */
  readonly src: string;
  /** The address that opens the view in full, in a new tab; the frame's own by default. */
  readonly fullHref?: string;
  /** The words of the link that opens it in a new tab. */
  readonly openLabel: string;
  /** The words of the button that puts it in full screen; none leaves the button out. */
  readonly fullScreenLabel?: string;
  /** What puts it in full screen. */
  readonly onFullScreen?: () => void;
  /** What is shown above the frame, at the left of its buttons: the address of a page, the name of a trace. */
  readonly caption?: ReactNode;
  /** Its height: a part of a page, or the most of a window. */
  readonly height?: "md" | "lg" | "fill";
}

/**
 * A view of another tool set in the page, such as the trace viewer of Playwright or a browser of the instance, with
 * the way to open it in full in a new tab, and in full screen.
 *
 * @param props - The view, its address, how it opens in full and its height.
 * @returns The view.
 */
export function EmbeddedView({ title, src, fullHref = src, openLabel, fullScreenLabel, onFullScreen, caption, height = "md" }: EmbeddedViewProps): ReactNode {
  return (
    <figure className={`oq-embedded oq-embedded-${height}`}>
      <figcaption className="oq-embedded-bar">
        <span className="oq-embedded-caption">{caption ?? title}</span>
        <Button href={fullHref} newTab size="sm" icon="external">
          {openLabel}
        </Button>
        {fullScreenLabel !== undefined && (
          <IconButton icon="fullscreen" label={fullScreenLabel} framed {...(onFullScreen === undefined ? {} : { onClick: onFullScreen })} />
        )}
      </figcaption>
      <iframe className="oq-embedded-frame" title={title} src={src} />
    </figure>
  );
}
