import type { AddressCheck, JourneyReading } from "@open-qa-stack/domain/sessions";

/** Whether an address of an application answers, as the console last asked it: none while it asks. */
export interface Reach {
  readonly check?: AddressCheck;
  /** When it was asked, as an ISO 8601 date. */
  readonly at: string;
}

/** What the console last found of each address, by address. */
export type Reaches = Readonly<Record<string, Reach>>;

/** How a journey stands: passed, failed, blocked by an application that does not answer, or not run. */
export type JourneyVerdict = "passed" | "failed" | "blocked" | "not_run";

/**
 * The environment a journey is shown on: that of its latest passage, or the first one its applications have an address in.
 *
 * @param journey - The journey.
 * @returns The name of the environment; none for applications without an address.
 */
export function journeyEnvironment({ passage, applications }: JourneyReading): string | undefined {
  return passage?.environment ?? applications.flatMap(({ addresses }) => addresses)[0]?.environment;
}

/**
 * The addresses of the applications of a journey on the environment it is shown on, by application.
 *
 * @param journey - The journey.
 * @returns The address of each application that has one there.
 */
export function shownAddresses(journey: JourneyReading): ReadonlyMap<string, string> {
  const environment = journeyEnvironment(journey);
  return new Map(
    journey.applications.flatMap(({ id, addresses }) => {
      const found = addresses.find((address) => address.environment === environment);
      return found === undefined ? [] : [[id, found.url] as const];
    }),
  );
}

/**
 * How a journey stands: blocked when an application it goes through does not answer, which is no defect of the journey;
 * otherwise as its latest passage ended, or not run before one.
 *
 * @param journey - The journey, with its latest passage.
 * @param reaches - What the console found of the addresses of its applications.
 * @returns The verdict.
 */
export function journeyVerdict(journey: JourneyReading, reaches: Reaches): JourneyVerdict {
  const down = [...shownAddresses(journey).values()].some((url) => {
    const check = reaches[url]?.check;
    return check !== undefined && check.state !== "answers";
  });
  if (down) return "blocked";
  const status = journey.passage?.status;
  if (status === "expected" || status === "flaky") return "passed";
  return status === "unexpected" ? "failed" : "not_run";
}
