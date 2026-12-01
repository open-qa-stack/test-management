import type { ExpectedElement, PlannedScenario } from "@open-qa-stack/domain";
import { checkable } from "./observed.ts";

/**
 * A passage of a test from one application to another: the step that arrives on the second, and the first text
 * that step expects it to show, which tells that what was done on the first reached it.
 */
export interface Relay {
  /** The application the test leaves. */
  readonly from: string;
  /** The application it arrives on. */
  readonly to: string;
  /** The text the step expects the second to show. */
  readonly text: string;
  /** The element the plan gives for that text, if it gives one. */
  readonly element?: ExpectedElement;
}

/**
 * The title of the `test.step` that checks a relay, which the report then names.
 *
 * @param relay - The relay.
 * @returns The title.
 */
export function relayTitle({ from, to }: Pick<Relay, "from" | "to">): string {
  return `Relay from ${from} to ${to}`;
}

/**
 * The relay a step of a scenario arrives by: when it ends on another application than the step before it — the
 * first step, on another than that of the test — and expects a text to show there.
 *
 * @param scenario - The scenario.
 * @param at - The index of the step.
 * @returns The relay; none for a step on the same application as the one before, or that expects no text to show.
 */
export function relayAt(scenario: Pick<PlannedScenario, "application" | "steps">, at: number): Relay | undefined {
  const on = (index: number) => scenario.steps[index]?.application ?? scenario.application;
  const from = at === 0 ? scenario.application : on(at - 1);
  const to = on(at);
  if (from === to) return undefined;
  for (const expect of scenario.steps[at]!.expects) {
    const text = expect.shows.find(checkable);
    if (text === undefined) continue;
    const element = expect.elements.find((candidate) => candidate.text === text);
    return { from, to, text, ...(element === undefined ? {} : { element }) };
  }
  return undefined;
}

/**
 * The lines of the `test.step` that checks a relay, written for `page`: an `expect.poll` until the application arrived
 * on shows the text — a field holds it as its value. A step that ends by opening an address opens it again at
 * each try, for what was done on the other application may take a while to reach this one.
 *
 * @param relay - The relay.
 * @param reopens - Whether the step ends by opening an address.
 * @returns The lines, those inside the step indented by two spaces.
 */
export function relayLines(relay: Relay, reopens: boolean): string[] {
  const quoted = JSON.stringify(relay.text);
  const field = relay.element?.field === true;
  const subject = relay.element?.locator ?? `page.getByText(${quoted})`;
  return [
    `await test.step(${JSON.stringify(relayTitle(relay))}, async () => {`,
    `  // What was done on ${relay.from} reached ${relay.to}: poll until it shows it.`,
    "  await expect.poll(async () => {",
    ...(reopens ? ["    await page.reload();"] : []),
    `    return ${field ? `${subject}.inputValue()` : `${subject}.filter({ visible: true }).count()`};`,
    `  }).${field ? `toBe(${quoted})` : "toBeGreaterThan(0)"};`,
    "});",
  ];
}
