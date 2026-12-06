import type { Application, ConfiguredApplication } from "@open-qa-stack/domain/sessions";

/** The name of each application of the project, by its identifier, as the instance last described the project. */
let names: ReadonlyMap<string, string> = new Map();

/** The identifiers of the applications of the project, as the instance last described it. */
let ids: readonly string[] = [];

/**
 * Keeps the names of the applications of the project, which every screen then shows instead of their identifiers.
 *
 * @param applications - The applications, as the instance described the project.
 */
export function nameApplications(applications: readonly Application[]): void {
  names = new Map(applications.filter(({ name }) => name !== "").map(({ id, name }) => [id, name]));
  ids = applications.map(({ id }) => id);
}

/** @returns The identifiers of the applications of the project, as the instance last described it. */
export function applicationIds(): readonly string[] {
  return ids;
}

/**
 * Names an application for a person.
 *
 * @param id - Its identifier, as a test, an execution or a session gives it.
 * @returns Its name; the identifier for an application the project does not describe.
 */
export function applicationName(id: string): string {
  return names.get(id) ?? id;
}

/**
 * Names an application of the configuration.
 *
 * @param applications - The applications of the configuration.
 * @param id - The identifier of one of them.
 * @returns Its name; the identifier for an application that has none, or that the configuration does not declare.
 */
export function nameIn(applications: readonly ConfiguredApplication[], id: string): string {
  return applications.find((application) => application.id === id && application.name !== "")?.name ?? id;
}

/** The categories of colour an application takes its picture from, in turn. */
const CATEGORIES = 6;

/**
 * The category of colour of an application: its rank among the applications of the project, in turn, so that the
 * applications of a project never share one before all were taken; for an application the project does not describe,
 * one read from its identifier.
 *
 * @param id - Its identifier.
 * @returns Its category, from 1.
 */
export function applicationCategory(id: string): 1 | 2 | 3 | 4 | 5 | 6 {
  const rank = ids.indexOf(id);
  const index = rank === -1 ? Array.from({ length: id.length }, (_, at) => id.charCodeAt(at)).reduce((sum, code) => sum + code, 0) : rank;
  return ((index % CATEGORIES) + 1) as 1 | 2 | 3 | 4 | 5 | 6;
}
