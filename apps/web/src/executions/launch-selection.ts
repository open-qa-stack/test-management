import type { ConfigurationView, LastVerdict, RepositoryTest } from "@open-qa-stack/domain/sessions";

/** The tests a launch is made of, before the applications narrow them: every one, those whose last run failed, or those never run. */
export const LAUNCH_SCOPES = ["all", "failing", "never_run"] as const;

/** The tests a launch is made of. */
export type LaunchScope = (typeof LAUNCH_SCOPES)[number];

/** @returns Whether a word of an address names the tests a launch is made of. */
export function isLaunchScope(value: string | undefined): value is LaunchScope {
  return LAUNCH_SCOPES.some((scope) => scope === value);
}

/** Whether a test is the one a verdict was given to. */
const sameTest = (test: RepositoryTest, verdict: LastVerdict): boolean => test.path === verdict.path && test.title === verdict.title;

/**
 * The tests of the repository a scope keeps.
 *
 * @param tests - The tests of the repository.
 * @param verdicts - What came of each test the instance ever ran, last.
 * @param scope - The tests to keep.
 * @returns Those it keeps, in their order.
 */
export function testsOfScope(tests: readonly RepositoryTest[], verdicts: readonly LastVerdict[], scope: LaunchScope): RepositoryTest[] {
  if (scope === "all") return [...tests];
  if (scope === "failing") return tests.filter((test) => verdicts.some((verdict) => sameTest(test, verdict) && verdict.verdict === "failed"));
  return tests.filter((test) => !verdicts.some((verdict) => sameTest(test, verdict)));
}

/** The applications the tests go through, each with how many go through it, in the order of their first test. */
export function applicationsOf(tests: readonly RepositoryTest[]): { readonly id: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const test of tests) for (const application of test.applications) counts.set(application, (counts.get(application) ?? 0) + 1);
  return [...counts].map(([id, count]) => ({ id, count })).toSorted((left, right) => left.id.localeCompare(right.id));
}

/** The tests a launch runs: those that go through an application left ticked, and those that go through none. */
export function launchedTests(tests: readonly RepositoryTest[], unticked: ReadonlySet<string>): RepositoryTest[] {
  return tests.filter(({ applications }) => applications.length === 0 || applications.some((application) => !unticked.has(application)));
}

/** The files a launch runs its tests from, each once. */
export function launchedPaths(tests: readonly RepositoryTest[]): string[] {
  return [...new Set(tests.map(({ path }) => path))];
}

/** An environment the configuration declares, with the applications that run on it. */
export interface LaunchEnvironment {
  readonly name: string;
  /** The identifiers of the applications declared on it. */
  readonly applications: readonly string[];
}

/** The environments the configuration in force declares, in its order, each with the applications declared on it. */
export function launchEnvironmentsOf({ revision }: Pick<ConfigurationView, "revision">): LaunchEnvironment[] {
  const applications = revision?.document.applications ?? [];
  const names = [...new Set(applications.flatMap(({ environments }) => environments.map(({ name }) => name)))];
  return names.map((name) => ({
    name,
    applications: applications.filter(({ environments }) => environments.some((environment) => environment.name === name)).map(({ id }) => id),
  }));
}
