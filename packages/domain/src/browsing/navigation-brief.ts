import { tabVariable } from "../test-repository/tab-variable.ts";
import { BrowsingRefusedError } from "./browsing-errors.ts";
import type { Recording } from "./shared-browser.ts";

/**
 * What the agents are told, after the words of the person, when they start a session from a navigation they recorded:
 * the navigation, which the agents take as the preamble of the tests and as the context of what they do.
 *
 * @remarks
 * The navigation is told as the lines of a Playwright test its steps make, in order: a value kept secret is read from
 * its variable there, never written. The agents reuse the blocks that already do a part of it, or propose new ones, and
 * vary the values the person marked so.
 *
 * @param recording - The navigation they recorded.
 * @param step - The number of the step they point at, which what they ask is about; none for the navigation whole.
 * @returns What the agents are told of the navigation.
 * @throws {@link BrowsingRefusedError} saying what to do, for a step the recording does not have.
 */
export function navigationBrief(recording: Recording, step?: number): string {
  const { application, environment, steps } = recording;
  return [
    `The person recorded a navigation on the application ${application}, in the environment ${environment}, to start from. ` +
      "Take it as the preamble of the tests asked for, and as the context of what they do: reuse the blocks that already do a part of it, or propose new ones. " +
      "Its steps, as the lines of a Playwright test:",
    steps.map(({ number, code }) => `${number}. ${code}`).join("\n"),
    ...crossed(steps),
    ...varied(steps),
    ...pointed(steps, step),
  ].join("\n\n");
}

/** What the agents are told of the step the person points at; nothing when they point at none. */
function pointed(steps: Recording["steps"], number: number | undefined): string[] {
  if (number === undefined) return [];
  const step = steps.find((candidate) => candidate.number === number);
  if (step === undefined) throw new BrowsingRefusedError(`The recording has no step ${number}: point at one of steps 1 to ${steps.length}.`);
  const element = step.locator === undefined ? "" : `, on the element ${step.locator}`;
  return [`The person points at step ${number}, done on the page ${step.page.title || step.page.url}${element}: what they ask is about it first.`];
}

/** What the agents are told of the tabs of other applications the steps are done on; nothing when they are all on the page of the recording. */
function crossed(steps: Recording["steps"]): string[] {
  const tabs = [...new Set(steps.flatMap(({ application }) => (application === undefined ? [] : [application])))];
  return tabs.length === 0
    ? []
    : [
        `It crosses applications: the steps on ${tabs.map((application) => `${tabVariable(application)} are done on a tab of ${application}`).join(", ")}, opened with context.newPage(), as a journey does.`,
      ];
}

/** What the agents are told of the steps whose value the person marked to vary; nothing when there is none. */
function varied(steps: Recording["steps"]): string[] {
  const marked = steps.filter(({ mark }) => mark?.kind === "varied").map(({ number, value }) => `${number} (${JSON.stringify(value)})`);
  return marked.length === 0
    ? []
    : [`The person marked as data to vary the values of steps ${marked.join(", ")}: the tests try other values there, not only the one recorded.`];
}
