/** A passage of a test from one application to another, as the title of the step that checks it names it. */
export interface RelayLink {
  /** The application the test leaves. */
  readonly from: string;
  /** The application it arrives on. */
  readonly to: string;
}

/** The title of the step that checks a relay; the identifiers of applications hold no space. */
const RELAY_TITLE = /^Relay from (\S+) to (\S+)$/;

/**
 * The title of the `test.step` that checks a relay, which the report then names.
 *
 * @param relay - The applications the test leaves and arrives on.
 * @returns The title.
 */
export function relayTitle({ from, to }: RelayLink): string {
  return `Relay from ${from} to ${to}`;
}

/**
 * The relay the title of a step checks.
 *
 * @param title - The title of a step, as the report gives it.
 * @returns The applications it leaves and arrives on; none for a step that checks no relay.
 */
export function relayOf(title: string): RelayLink | undefined {
  const match = RELAY_TITLE.exec(title);
  return match === null ? undefined : { from: match[1]!, to: match[2]! };
}
