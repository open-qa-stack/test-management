import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { BrowsingRefusedError, markedSteps, navigationBrief, stepMarkOf, type RecordedStep } from "../src/index.ts";

const PAGE = { url: "http://localhost:3000/", title: "Shop" };
const AT = "2026-12-05T01:00:00.000Z";
const CITY = 'page.getByLabel("City", { exact: true })';
const STEPS: RecordedStep[] = [
  { number: 1, kind: "open", at: AT, page: PAGE, code: 'await page.goto("/");' },
  { number: 2, kind: "fill", at: AT, page: PAGE, locator: CITY, value: "Lyon", code: `await ${CITY}.fill("Lyon");` },
  { number: 3, kind: "type", at: AT, page: PAGE, value: "abc", code: 'await page.keyboard.type("abc");' },
  { number: 4, kind: "select", at: AT, page: PAGE, locator: CITY, value: "car", code: `await ${CITY}.selectOption("car");` },
  { number: 5, kind: "fill", at: AT, page: PAGE, locator: CITY, code: "// A password was typed: the recording keeps none, a test reads it from a variable." },
  { number: 6, kind: "fill", at: AT, page: PAGE, value: "x", code: "// no locator tells the element apart." },
];

describe("a mark a person puts on a step of a recording", () => {
  it("is read when it is a secret with a variable written as one, or a value to vary", () => {
    assert.deepEqual(stepMarkOf({ kind: "secret", variable: "SHOP_CITY" }), { kind: "secret", variable: "SHOP_CITY" });
    assert.deepEqual(stepMarkOf({ kind: "varied", variable: "X" }), { kind: "varied" });
    for (const none of [null, { kind: "secret" }, { kind: "secret", variable: "shop city" }, { kind: "hidden" }]) assert.equal(stepMarkOf(none), undefined);
  });

  it("has a test vary a value, which the agents are told, and takes the mark away", () => {
    const varied = markedSteps(STEPS, 2, { kind: "varied" });
    assert.deepEqual(varied[1], { ...STEPS[1], mark: { kind: "varied" } });
    assert.deepEqual(markedSteps(varied, 2, undefined)[1], STEPS[1]);
    const recording = { id: "r-1", application: "shop", environment: "local", startedAt: AT, stoppedAt: AT, steps: markedSteps(varied, 4, { kind: "varied" }) };
    assert.match(
      navigationBrief(recording),
      /\n\nThe person marked as data to vary the values of steps 2 \("Lyon"\), 4 \("car"\): the tests try other values there, not only the one recorded\.$/,
    );
  });

  it("has a test read a secret from its variable, and forgets its value for good", () => {
    const secret = { kind: "secret", variable: "SHOP_CITY" } as const;
    const read = (number: number) => markedSteps(STEPS, number, secret)[number - 1];
    assert.deepEqual(read(2), {
      number: 2,
      kind: "fill",
      at: AT,
      page: PAGE,
      locator: CITY,
      code: `await ${CITY}.fill(process.env.SHOP_CITY!);`,
      mark: secret,
    });
    assert.equal(read(3)?.code, "await page.keyboard.type(process.env.SHOP_CITY!);");
    assert.equal(markedSteps([{ ...STEPS[2]!, number: 1, application: "desk" }], 1, secret)[0]?.code, "await deskPage.keyboard.type(process.env.SHOP_CITY!);");
    assert.equal(read(5)?.code, `await ${CITY}.fill(process.env.SHOP_CITY!);`);
    assert.deepEqual(read(6), { number: 6, kind: "fill", at: AT, page: PAGE, code: "// no locator tells the element apart.", mark: secret });
    assert.throws(() => markedSteps([read(2)!], 2, undefined), /forgotten when it was made a secret: record the step again/);
  });

  it("is refused, saying what to do, on a step the recording lacks, one with no value, and a list kept secret", () => {
    const refused = (number: number, mark: Parameters<typeof markedSteps>[2], why: RegExp) =>
      assert.throws(
        () => markedSteps(STEPS, number, mark),
        (error) => error instanceof BrowsingRefusedError && why.test(error.message),
      );
    refused(9, { kind: "varied" }, /no step 9: mark one of steps 1 to 6\./);
    refused(1, { kind: "varied" }, /Step 1 gives no value to mark/);
    refused(5, { kind: "varied" }, /Step 5 keeps no value to vary: mark it a secret/);
    refused(4, { kind: "secret", variable: "KIND" }, /Step 4 chooses an option, which no secret hides: mark it to vary instead\./);
  });
});
