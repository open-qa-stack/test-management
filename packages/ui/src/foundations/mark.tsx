import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon.tsx";

/**
 * What the agents are at, as the mark tells it: available, at work, waiting for a person, done with failures, done
 * with all green, or with nothing to show.
 */
export type MarkState = "idle" | "busy" | "waiting" | "failing" | "passing" | "empty";

/** The most cards the mark stacks behind itself, however many tasks run. */
const MOST_CARDS = 3;

/** What the mark needs. */
export interface MarkProps {
  /** What the agents are at. */
  readonly state: MarkState;
  /** How many tasks run, one card each behind the face, three at most; only while busy or waiting. */
  readonly tasks?: number;
  /** Its size: in a row, in the menu, in a card, or alone on an empty page. */
  readonly size?: "sm" | "md" | "lg" | "xl";
  /** What it says, which assistive technologies read; none when the words beside it say it already. */
  readonly label?: string;
}

/**
 * The mark of Open QA Stack, the face of its agents: the logo, with a card behind it for each task at work, stacked
 * down and to the right, and a light that tells the state at a glance. The stack exists only while work goes on; a
 * card that waits for a person turns amber. The light stops pulsing when motion is reduced.
 *
 * @param props - The state, the tasks, the size and the words.
 * @returns The mark.
 */
export function Mark({ state, tasks = 0, size = "md", label }: MarkProps): ReactNode {
  const working = state === "busy" || state === "waiting";
  const cards = working ? Math.min(Math.max(tasks, 1), MOST_CARDS) : 0;
  return (
    <span className={`oq-mark oq-mark-${size} oq-mark-${state}`} {...(label === undefined ? { "aria-hidden": "true" } : { role: "img", "aria-label": label })}>
      {Array.from({ length: cards }, (_, rank) => (
        <span key={rank} className={state === "waiting" && rank === 0 ? "oq-mark-card oq-mark-card-waiting" : "oq-mark-card"} />
      ))}
      <span className="oq-mark-face">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={state === "failing" ? "M8 8l8 8M16 8l-8 8" : "M6.5 12.5l3.5 3.5 7.5-8.5"} />
        </svg>
      </span>
      {state !== "empty" && <span className="oq-mark-light" />}
    </span>
  );
}

/** Who or what a monogram stands for: a role of the agents, an application, or a person. */
export type MonogramKind =
  | { readonly kind: "agent"; readonly role: "intake" | "planner" | "writer" | "reviewer" | "harness" }
  | { readonly kind: "application"; readonly category: 1 | 2 | 3 | 4 | 5 | 6 }
  | { readonly kind: "person" };

/** What a monogram needs. */
export type MonogramProps = MonogramKind & {
  /** The name it stands for, which assistive technologies read and whose initials it shows. */
  readonly name: string;
  /** The letters it shows; the initials of the first two words of the name by default. */
  readonly initials?: string;
  readonly size?: "sm" | "md" | "lg";
  /** The light at its corner: the state of an application or of an agent; none by default. */
  readonly light?: "ok" | "ko" | "busy" | "waiting";
  /** Whether the words beside it already name it, so that assistive technologies skip it. */
  readonly decorative?: boolean;
};

/** The initials of a name: the first letter of each of its first two words. */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word !== "")
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

/** The class that gives a monogram its colour. */
function hueOf(props: MonogramKind): string {
  if (props.kind === "agent") return `oq-monogram-role-${props.role}`;
  if (props.kind === "application") return `oq-monogram-category-${props.category}`;
  return "oq-monogram-person";
}

/**
 * The picture of an agent, an application or a person: the shape of the mark, with initials. An agent wears the
 * muted hue of its role, an application one of the categories, flat; none takes the blue of the mark. The sheet draws
 * the initials, so that the text around a monogram is its words alone.
 *
 * @param props - What it stands for, its name, its size and its light.
 * @returns The monogram.
 */
export function Monogram(props: MonogramProps): ReactNode {
  const { name, initials = initialsOf(name), size = "md", light, decorative = false } = props;
  return (
    <span className={`oq-monogram oq-monogram-${size} ${hueOf(props)}`} {...(decorative ? { "aria-hidden": "true" } : { role: "img", "aria-label": name })}>
      <span className="oq-monogram-face" data-initials={initials} />
      {light !== undefined && <span className={`oq-monogram-light oq-monogram-light-${light}`} />}
    </span>
  );
}

/** What a tile of an icon needs. */
export interface IconTileProps {
  /** The icon it holds. */
  readonly icon: IconName;
}

/**
 * An icon on a neutral tile of the size of a monogram, which stands for a thing that has no colour of its own nor a
 * state to tell, as a source of the knowledge.
 *
 * @param props - The icon.
 * @returns The tile.
 */
export function IconTile({ icon }: IconTileProps): ReactNode {
  return (
    <span className="oq-icon-tile" aria-hidden="true">
      <Icon name={icon} />
    </span>
  );
}
