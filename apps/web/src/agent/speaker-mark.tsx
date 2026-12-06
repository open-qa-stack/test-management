import type { ReactNode } from "react";
import { Monogram } from "@open-qa-stack/ui";
import { identityOf } from "./agents.ts";
import type { Speaker } from "@open-qa-stack/domain/sessions";

/** What the mark of a speaker needs. */
export interface SpeakerMarkProps {
  readonly speaker: Speaker;
  /** Whether the speaker is speaking or acting now, which lights the corner of the mark. */
  readonly active?: boolean;
  /** Its size: `sm` in a line of text, `md` at the head of a turn, `lg` where the agents are introduced. */
  readonly size?: "sm" | "md" | "lg";
}

/**
 * The picture of who speaks: the shape of the mark, in the muted hue of its family, with the initial of its name; an
 * agent at work lights its corner. The initial is drawn by the sheet, so that the text of the thread is its words alone. None of the hues is the blue of the mark nor the colour of a state.
 *
 * @param props - The speaker, its size, and whether it is active.
 * @returns The mark, which the name beside it names to a screen reader.
 */
export function SpeakerMark({ speaker, active = false, size = "md" }: SpeakerMarkProps): ReactNode {
  const { name, family } = identityOf(speaker);
  const kind = family === "person" ? ({ kind: "person" } as const) : ({ kind: "agent", role: family } as const);
  return <Monogram {...kind} name={name} initials={name.charAt(0).toUpperCase()} size={size} {...(active ? { light: "busy" as const } : {})} decorative />;
}
