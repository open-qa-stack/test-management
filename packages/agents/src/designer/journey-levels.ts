import type { ScenarioLevel } from "@open-qa-stack/domain";

/** The levels whose tests are journeys across applications. */
export const JOURNEY_LEVELS: ReadonlySet<ScenarioLevel> = new Set(["cross-application", "end-to-end"]);
