import { useState } from "react";
import type { ConfigurationView, ForbiddenArea } from "@open-qa-stack/domain/sessions";
import type { ApiError } from "../api/api-error.ts";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import type { ForbiddenControls } from "./forbidden-panel.tsx";

/** What the agents are forbidden in an application, as the configuration in force says, and what changes it. */
export interface Forbidden {
  /** Its areas; none while they are read. */
  readonly areas?: readonly ForbiddenArea[];
  /** Whether a change is under way. */
  readonly pending: boolean;
  /** Why the instance refused the last change, when it did. */
  readonly refusal?: string;
  readonly controls: ForbiddenControls;
}

/** The areas of an application in a configuration. */
const areasOf = (view: ConfigurationView, application: string | undefined): readonly ForbiddenArea[] =>
  view.revision?.document.applications.find(({ id }) => id === application)?.forbidden ?? [];

/** The number of the revision a view of the configuration shows; 0 for none. */
const revisionOf = (view: ConfigurationView | undefined): number => view?.revision?.number ?? 0;

/**
 * Keeps what the agents are forbidden in an application in step with the configuration in force, and changes it: each
 * change is a revision of the configuration, made from the one in force.
 *
 * @param application - The identifier of the application; none while it is unknown, which has no area.
 * @returns Its areas, and what adds or takes one away.
 */
export function useForbidden(application: string | undefined): Forbidden {
  const polled = usePolled(() => api.configuration(), `forbidden:${application ?? ""}`);
  const [saved, setSaved] = useState<ConfigurationView>();
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  // What the person saved is shown until the instance tells a later revision.
  const latest = revisionOf(saved) > revisionOf(polled.value) ? saved : polled.value;
  const change = (edit: (areas: readonly ForbiddenArea[]) => readonly ForbiddenArea[]): void => {
    setPending(true);
    api
      .configuration()
      .then((view) => {
        // A browser opens only on an application the configuration in force declares.
        const revision = view.revision!;
        const applications = revision.document.applications.map((one) =>
          one.id === application ? { ...one, forbidden: [...edit(areasOf(view, application))] } : one,
        );
        return api.save({ basedOn: revision.number, document: { ...revision.document, applications } });
      })
      .then(
        (view) => {
          setRefusal(undefined);
          setSaved(view);
        },
        (error: ApiError) => setRefusal(error.message),
      )
      .finally(() => setPending(false));
  };
  return {
    ...(latest === undefined ? {} : { areas: areasOf(latest, application) }),
    pending,
    ...(refusal === undefined ? {} : { refusal }),
    controls: {
      add: (area) => change((areas) => [...areas, area]),
      remove: (index) => change((areas) => areas.filter((_area, rank) => rank !== index)),
    },
  };
}
