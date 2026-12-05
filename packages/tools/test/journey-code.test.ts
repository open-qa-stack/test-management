import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { journeyCode } from "../src/source-code/journey-code.ts";

const JOURNEY = `import { test } from "../../apps/shared/fixtures.ts";
import { requestQuote as ask, readQuote } from "../../apps/self-service/blocks/quotes.ts";
import acceptQuote from "../../apps/policy/blocks/policies.ts";
import * as policies from "../../apps/policy/blocks/policies.ts";
import "./setup.ts";

test("Quote to policy", async ({ page, desk }) => {
  const quoteId = await ask(page, { type: "car", customer: customers.max.id, quoteId, ...extra, run() {} });
  await test.step("Relay from self-service to policy", async () => {});
  const { premium, policy: number, ...rest } = await readQuote(desk, quoteId, dates[0]!, format(quoteId), 3);
  let later;
  later = readQuote(desk, \`\${quoteId}\`);
  const [first] = readQuote(desk);
  await test.step("Accept the quote", async () => {});
  await test.step(title, async () => {});
  await test.step(\`Relay from policy to desk\`, async () => {});
  acceptQuote(desk);
  policies.acceptQuote(desk);
});
`;

describe("what the code of a journey does", () => {
  it("lists the calls of the functions it imports by name, with their arguments and outputs, and its relays, in the order of the text", async () => {
    const [test, ...steps] = (await journeyCode(JOURNEY))!;
    // The test itself is a call of a function the journey imports by name: the catalogue leaves it out, as no block.
    assert.deepEqual(test, { ...test, kind: "call", module: "../../apps/shared/fixtures.ts", name: "test", outputs: [] });
    assert.deepEqual(steps, [
      {
        kind: "call",
        module: "../../apps/self-service/blocks/quotes.ts",
        name: "requestQuote",
        arguments: [
          { expression: "page", root: "page" },
          {
            properties: [
              { key: "type", expression: '"car"' },
              { key: "customer", expression: "customers.max.id", root: "customers" },
              { key: "quoteId", expression: "quoteId", root: "quoteId" },
            ],
          },
        ],
        outputs: ["quoteId"],
      },
      { kind: "relay", from: "self-service", to: "policy" },
      {
        kind: "call",
        module: "../../apps/self-service/blocks/quotes.ts",
        name: "readQuote",
        arguments: [
          { expression: "desk", root: "desk" },
          { expression: "quoteId", root: "quoteId" },
          { expression: "dates[0]!", root: "dates" },
          { expression: "format(quoteId)", root: "format" },
          { expression: "3" },
        ],
        outputs: ["premium", "number"],
      },
      {
        kind: "call",
        module: "../../apps/self-service/blocks/quotes.ts",
        name: "readQuote",
        arguments: [{ expression: "desk", root: "desk" }, { expression: "`${quoteId}`" }],
        outputs: [],
      },
      { kind: "call", module: "../../apps/self-service/blocks/quotes.ts", name: "readQuote", arguments: [{ expression: "desk", root: "desk" }], outputs: [] },
    ]);
  });

  it("is none for a text a syntax error keeps from being read", async () => {
    assert.equal(await journeyCode('test("x", async () => {'), undefined);
  });
});
