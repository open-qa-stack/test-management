import { api } from "../api/instance-api.ts";
import type { PolledState } from "../api/polled-state.ts";
import { usePolled } from "../api/use-polled.ts";
import { browsableApplications, type BrowsableApplication } from "./browser-paths.ts";

/**
 * Keeps the applications a browser opens on in step with the configuration in force.
 *
 * @returns Each application with an environment that has a user interface, and its test accounts.
 */
export function useBrowsable(): PolledState<readonly BrowsableApplication[]> {
  return usePolled(async () => browsableApplications((await api.configuration()).revision?.document), "browsable-applications");
}
