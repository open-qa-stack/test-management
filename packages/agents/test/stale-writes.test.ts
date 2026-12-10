import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { PlannedScenario } from "@open-qa-stack/domain";
import { moduleSyntax } from "@open-qa-stack/tools";
import { scenarioErrors } from "../src/designer/scenario-gates.ts";
import { staleWriteErrors, uniqueValues } from "../src/designer/stale-writes.ts";

/** A scenario that sends a message it makes up and a topic it picks, and expects both in the history. */
const SEND: PlannedScenario = {
  id: "send-message",
  title: "Send a message to a customer",
  intent: "Verifies that a message sent shows in the history of the customer.",
  kind: "functional",
  level: "business",
  effect: "write",
  case: "nominal",
  application: "desk",
  domain: "customers",
  feature: "chat",
  sources: [{ source: "desk" }],
  data: [
    { value: "Hello from the desk", from: "made-up" },
    { value: "Billing", from: "desk" },
  ],
  steps: [
    { action: "Open the chat", code: [], expects: [] },
    {
      action: "Send the message",
      code: [],
      expects: [{ result: "The message is in the history", shows: ["Hello from the desk", "Billing", "Sent"], absent: [], elements: [] }],
    },
  ],
};

const OPEN = `  await test.step("1. Open the chat", async () => {\n    await page.goto("/chat");\n  });`;
/** A test of the scenario: what it holds before its steps, then the lines of its second step. */
const spec = (before: string, second: readonly string[]) =>
  `import { expect, test } from "@playwright/test";\n\ntest("send", async ({ page }) => {\n${before}${OPEN}\n  await test.step("2. Send the message", async () => {\n${second.join("\n")}\n  });\n});\n`;

const SENT = `    await expect(page.getByText("Sent")).toBeVisible();`;
const TOPIC = `    await page.getByRole("combobox", { name: "Topic" }).selectOption("Billing");`;
/** The topic counted against the number of its messages before the step. */
const COUNTED = [`    const before = await page.getByText("Billing").count();`, TOPIC, `    await expect(page.getByText("Billing")).toHaveCount(before + 1);`];

async function stale(text: string, scenario = SEND): Promise<string[]> {
  const syntax = await moduleSyntax(text);
  assert.ok(syntax.ok, JSON.stringify(syntax));
  return staleWriteErrors(syntax.outline, text, scenario).map((refusal) => `${refusal.code}: ${refusal.message}`);
}

describe("the test of a scenario that writes what it then expects", () => {
  it("refuses a value it writes expected as written, which a past run left on the screen, telling how to make it unique or count it", async () => {
    const text = spec("", [
      `    await page.getByRole("textbox", { name: "Message" }).fill("Hello from the desk");`,
      TOPIC,
      `    await expect(page.getByText("Hello from the desk").filter({ visible: true })).not.toHaveCount(0);`,
      `    await expect(page.getByText("Billing").filter({ visible: true })).not.toHaveCount(0);`,
      SENT,
    ]);
    const errors = await stale(text);
    assert.equal(errors.length, 3);
    assert.match(errors[0]!, /^TEST-STALE: step 2 expects "Hello from the desk", which holds a value the test writes: a past run left it/);
    assert.match(errors[0]!, /Make "Hello from the desk" unique to the run, such as const value = `Hello from the desk \$\{Date\.now\(\)\}`;/);
    // A value the screen offered cannot change: its elements are counted.
    assert.match(errors[1]!, /^TEST-STALE: step 2 expects "Billing".*Count its elements before the step that writes it, and expect one more after/);
    // The two assertions of at least one element are told once for the step.
    assert.match(errors[2]!, /^TEST-STALE: step 2 asserts that at least one element is there with not\.toHaveCount\(0\): an element a past run left holds it/);
  });

  it("refuses at least one element of a text the test does not write, such as a status a past run left in a list", async () => {
    const text = spec("", [
      `    await page.getByRole("textbox", { name: "Message" }).fill(\`Hello from the desk \${Date.now()}\`);`,
      ...COUNTED,
      `    await expect(page.getByRole("cell", { name: "Waiting for Quote" })).not.toHaveCount(0);`,
      SENT,
    ]);
    const errors = await stale(text);
    assert.equal(errors.length, 2);
    // The message the test writes is not expected through its value made unique: it is told as well.
    assert.match(errors[0]!, /^TEST-STALE: step 2 expects "Hello from the desk"/);
    assert.match(
      errors[1]!,
      /^TEST-STALE: step 2 asserts that at least one element is there.*toHaveCount\(before \+ 1\);, or find the element by a value the test made unique to the run\.$/,
    );
  });

  it("accepts the value made unique, by its name or inline, and a count the test computes", async () => {
    const named = spec("  const message = `Hello from the desk ${Date.now()}`;\n", [
      `    await page.getByRole("textbox", { name: "Message" }).fill(message);`,
      ...COUNTED,
      `    await expect(page.getByText(message).filter({ visible: true })).not.toHaveCount(0);`,
      SENT,
    ]);
    assert.deepEqual(await stale(named), []);
    const inline = spec("  const stamp = Date.now();\n", [
      '    await page.getByRole("textbox", { name: "Message" }).fill(`Hello from the desk ${stamp}`);',
      ...COUNTED,
      "    await expect(page.getByText(`Hello from the desk ${stamp}`)).toBeVisible();",
      SENT,
    ]);
    assert.deepEqual(await stale(inline), []);
    // A count written as a number holds for any run.
    const fixed = spec("  const message = `Hello from the desk ${Date.now()}`;\n", [
      `    await page.getByRole("textbox", { name: "Message" }).fill(message);`,
      TOPIC,
      `    await expect(page.getByText("Billing")).toHaveCount(1);`,
      `    await expect(page.getByText(message)).toBeVisible();`,
      SENT,
    ]);
    assert.deepEqual(
      (await stale(fixed)).map((error) => error.slice(0, 33)),
      ['TEST-STALE: step 2 expects "Billi'],
    );
  });

  it("leaves aside a scenario that only reads, one of an API, and a step the test lacks", async () => {
    const asWritten = spec("", [`    await expect(page.getByText("Hello from the desk")).toBeVisible();`, SENT]);
    assert.deepEqual(await stale(asWritten, { ...SEND, effect: "read" }), []);
    assert.deepEqual(await stale(asWritten, { ...SEND, kind: "api" }), []);
    const lacking = `import { expect, test } from "@playwright/test";\n\ntest("send", async ({ page }) => {\n${OPEN}\n});\n`;
    assert.deepEqual(await stale(lacking), []);
  });

  it("lets the gate of the expected texts take the value made unique for the made-up value the plan expects", async () => {
    const text = spec("  const message = `Hello from the desk ${Date.now()}`;\n", [
      `    await page.getByRole("textbox", { name: "Message" }).fill(message);`,
      ...COUNTED,
      `    await expect(page.getByText(message)).toBeVisible();`,
      SENT,
    ]);
    const syntax = await moduleSyntax(text);
    assert.ok(syntax.ok);
    const help = { skeleton: "The skeleton.", codes: [] };
    assert.deepEqual(
      scenarioErrors(syntax.outline, SEND, help, uniqueValues(text)).map(({ code }) => code),
      [],
    );
    // A scenario that only reads makes no value unique: its test enters the value as the plan gives it.
    assert.deepEqual(
      scenarioErrors(syntax.outline, { ...SEND, effect: "read" }, help, uniqueValues(text)).map(({ code }) => code),
      ["TEST-VALUE"],
    );
    // Without the values made unique, the text is asserted nowhere.
    assert.deepEqual(
      scenarioErrors(syntax.outline, SEND, help).map(({ code }) => code),
      ["TEST-VALUE"],
    );
  });

  it("lists each template with an interpolation once, with the names that hold it", () => {
    const text = "const a = `x ${1}`;\nlet b = `x ${1}`;\nconst c = `plain`;\nfill(`y ${2}`);\nfill(`x ${1}`);";
    assert.deepEqual(uniqueValues(text), [
      { template: "x ${1}", text: "x  ", names: ["a", "b"] },
      { template: "y ${2}", text: "y  ", names: [] },
    ]);
  });
});
