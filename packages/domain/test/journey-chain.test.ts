import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { BlockInput, JourneyCode } from "../src/index.ts";
import { journeyChain, type ChainableBlock } from "../src/blocks/journey-chain.ts";

const PATH = "journeys/self-service/quotes/quote-to-policy.spec.ts";
const QUOTES = "../../../apps/self-service/blocks/quotes.ts";
const POLICIES = "../../../apps/policy/blocks/policies.ts";

/** A block of the repository. */
const block = (application: string, file: string, name: string, inputs: readonly BlockInput[] = []): ChainableBlock => ({
  application,
  name,
  title: `Title of ${name}`,
  path: `apps/${application}/blocks/${file}`,
  inputs,
});

const BLOCKS = [
  block("self-service", "quotes.ts", "requestQuote", [
    { name: "type", type: "string", parameter: 1, destructured: true },
    { name: "customer", type: "string", parameter: 1, destructured: true },
  ]),
  block("self-service", "quotes.ts", "readQuote", [{ name: "quoteId", type: "string", parameter: 1 }]),
  block("policy", "policies.ts", "acceptQuote", [
    { name: "quoteId", type: "string", parameter: 1 },
    { name: "start", type: "string", parameter: 2, destructured: true },
  ]),
];

describe("the chain of a journey, from its code and the blocks of the repository", () => {
  it("numbers the blocks in the order of the calls, places each relay after the block before it, and leaves out other calls", () => {
    const code: JourneyCode = [
      { kind: "relay", from: "tester", to: "self-service" },
      { kind: "call", module: QUOTES, name: "requestQuote", arguments: [{ expression: "page", root: "page" }], outputs: ["quoteId"] },
      { kind: "call", module: QUOTES, name: "missing", arguments: [], outputs: [] },
      { kind: "call", module: POLICIES, name: "requestQuote", arguments: [], outputs: [] },
      { kind: "call", module: "@playwright/test", name: "expect", arguments: [], outputs: [] },
      { kind: "relay", from: "self-service", to: "policy" },
      { kind: "call", module: POLICIES, name: "acceptQuote", arguments: [], outputs: [] },
    ];
    const journey = journeyChain(PATH, code, BLOCKS);
    assert.deepEqual(
      journey.chain.map((link) =>
        link.kind === "block" ? `${link.number} ${link.application}/${link.name} ${link.title}` : `relay ${link.from}>${link.to} after ${link.after}`,
      ),
      [
        "relay tester>self-service after 0",
        "1 self-service/requestQuote Title of requestQuote",
        "relay self-service>policy after 1",
        "2 policy/acceptQuote Title of acceptQuote",
      ],
    );
    assert.deepEqual(journey.applications, ["tester", "self-service", "policy"]);
    assert.equal(journey.path, PATH);
    assert.equal(journey.unreadable, undefined);
  });

  it("gives each input its source: a block before, the data of the test, or a value written in place", () => {
    const code: JourneyCode = [
      {
        kind: "call",
        module: QUOTES,
        name: "requestQuote",
        arguments: [
          { expression: "page", root: "page" },
          {
            properties: [
              { key: "type", expression: '"car"' },
              { key: "customer", expression: "customers.max.id", root: "customers" },
            ],
          },
        ],
        outputs: ["quoteId"],
      },
      {
        kind: "call",
        module: QUOTES,
        name: "readQuote",
        arguments: [
          { expression: "page", root: "page" },
          { expression: "quoteId", root: "quoteId" },
        ],
        outputs: [],
      },
      {
        kind: "call",
        module: POLICIES,
        name: "acceptQuote",
        arguments: [
          { expression: "desk", root: "desk" },
          { expression: "quoteId", root: "quoteId" },
          { expression: "dates", root: "dates" },
        ],
        outputs: ["policy", "premium"],
      },
    ];
    const journey = journeyChain(PATH, code, BLOCKS);
    const inputs = journey.chain.flatMap((link) => (link.kind === "block" ? [link.inputs] : []));
    assert.deepEqual(inputs, [
      [
        { name: "type", source: { value: '"car"' } },
        { name: "customer", source: { data: "customers.max.id" } },
      ],
      [{ name: "quoteId", source: { block: 1, data: "quoteId" } }],
      [
        { name: "quoteId", source: { block: 1, data: "quoteId" } },
        { name: "start", source: { data: "dates.start" } },
      ],
    ]);
    assert.deepEqual(journey.chain.at(-1), { ...journey.chain.at(-1), outputs: ["policy", "premium"] });
    assert.deepEqual(journey.data, [
      { name: "customers.max.id", readers: [1] },
      { name: "quoteId", producer: 1, readers: [2, 3] },
      { name: "dates.start", readers: [3] },
    ]);
  });

  it("counts a reader once, and tells apart two blocks that give back under one name", () => {
    const read = (expression: string) => ({ expression, root: expression });
    const code: JourneyCode = [
      { kind: "call", module: QUOTES, name: "readQuote", arguments: [read("page"), read("first")], outputs: ["quoteId"] },
      {
        kind: "call",
        module: POLICIES,
        name: "acceptQuote",
        arguments: [read("page"), read("quoteId"), { properties: [{ key: "start", ...read("quoteId") }] }],
        outputs: [],
      },
      { kind: "call", module: QUOTES, name: "readQuote", arguments: [read("page"), read("quoteId")], outputs: ["quoteId"] },
      { kind: "call", module: QUOTES, name: "readQuote", arguments: [read("page"), read("quoteId")], outputs: [] },
    ];
    assert.deepEqual(journeyChain(PATH, code, BLOCKS).data, [
      { name: "first", readers: [1] },
      { name: "quoteId", producer: 1, readers: [2, 3] },
      { name: "quoteId", producer: 3, readers: [4] },
    ]);
  });

  it("chains nothing for a file a syntax error keeps from being read", () => {
    assert.deepEqual(journeyChain(PATH, undefined, BLOCKS), { path: PATH, chain: [], applications: [], data: [], unreadable: true });
  });
});
