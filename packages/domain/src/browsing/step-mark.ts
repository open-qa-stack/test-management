import { isRecord } from "../json.ts";
import { tabVariable } from "../test-repository/tab-variable.ts";
import { BrowsingRefusedError } from "./browsing-errors.ts";
import type { RecordedStep, StepMark } from "./shared-browser.ts";

/** The name of a variable a secret is read from, as a shell and a test write it. */
const VARIABLE = /^[A-Z][A-Z0-9_]{0,63}$/;

/** The kinds of step whose value a person marks: what they filled, typed or chose. */
const VALUED: ReadonlySet<RecordedStep["kind"]> = new Set(["fill", "type", "select"]);

/**
 * Reads a mark from what a client sent.
 *
 * @param value - What was sent, as JSON gives it.
 * @returns The mark; `undefined` for a value that is none: of no kind known, or a secret without a variable written as one.
 */
export function stepMarkOf(value: unknown): StepMark | undefined {
  if (!isRecord(value)) return undefined;
  const { kind, variable } = value;
  if (kind === "varied") return { kind };
  return kind === "secret" && typeof variable === "string" && VARIABLE.test(variable) ? { kind, variable } : undefined;
}

/**
 * The steps of a recording once a person marked the value of one, or took its mark away.
 *
 * @remarks
 * A step marked secret forgets its value: its line reads the variable, and no mark taken away brings the value back.
 * The value of a password was never kept: it is marked a secret as well, to name its variable.
 *
 * @param steps - The steps of the recording.
 * @param number - The number of the step.
 * @param mark - The mark; none to take the mark of the step away.
 * @returns The steps, the one of the number marked.
 * @throws {@link BrowsingRefusedError} saying what to do, for a step the recording does not have, one that gives no
 * value, a value to vary that was not kept, a select kept secret, and a secret whose mark is taken away.
 */
export function markedSteps(steps: readonly RecordedStep[], number: number, mark: StepMark | undefined): RecordedStep[] {
  const step = steps.find((candidate) => candidate.number === number);
  if (step === undefined) throw new BrowsingRefusedError(`The recording has no step ${number}: mark one of steps 1 to ${steps.length}.`);
  if (!VALUED.has(step.kind)) throw new BrowsingRefusedError(`Step ${number} gives no value to mark: mark a step that fills, types or chooses one.`);
  if (step.mark?.kind === "secret")
    throw new BrowsingRefusedError(`The value of step ${number} was forgotten when it was made a secret: record the step again to keep a value.`);
  return steps.map((candidate) => (candidate === step ? marked(step, mark) : candidate));
}

/** A step with a mark, or without one. */
function marked(step: RecordedStep, mark: StepMark | undefined): RecordedStep {
  const { mark: _mark, ...unmarked } = step;
  if (mark === undefined) return unmarked;
  if (mark.kind === "varied") {
    if (step.value === undefined) throw new BrowsingRefusedError(`Step ${step.number} keeps no value to vary: mark it a secret to name its variable.`);
    return { ...unmarked, mark };
  }
  if (step.kind === "select") throw new BrowsingRefusedError(`Step ${step.number} chooses an option, which no secret hides: mark it to vary instead.`);
  const { value: _value, ...forgotten } = unmarked;
  const read = `process.env.${mark.variable}!`;
  const code =
    step.kind === "type"
      ? `await ${step.application === undefined ? "page" : tabVariable(step.application)}.keyboard.type(${read});`
      : step.locator === undefined
        ? step.code
        : `await ${step.locator}.fill(${read});`;
  return { ...forgotten, code, mark };
}
