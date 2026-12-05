import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { QaStep } from "../src/report/qa-view.ts";
import type { ChainedBlock, ChainedRelay } from "../src/blocks/journey.ts";
import { journeyPassage } from "../src/blocks/journey-passage.ts";

/** A block of the chain. */
const block = (number: number, application: string, name: string): ChainedBlock => ({
  kind: "block",
  number,
  application,
  name,
  title: `Title of ${name}`,
  path: `apps/${application}/blocks/${name}.ts`,
  inputs: [],
  outputs: [],
});

const CHAIN: readonly (ChainedBlock | ChainedRelay)[] = [
  block(1, "shop", "addToCart"),
  { kind: "relay", from: "shop", to: "desk", after: 1 },
  block(2, "desk", "shipOrder"),
  { kind: "relay", from: "desk", to: "bank", after: 2 },
  block(3, "bank", "pay"),
];

/** A step of a report. */
const step = (title: string, state: QaStep["state"], duration: number, role?: QaStep["role"], steps: readonly QaStep[] = []): QaStep => ({
  title,
  state,
  duration,
  ...(role === undefined ? {} : { role }),
  steps,
});

const states = (chain: ReturnType<typeof journeyPassage>) =>
  chain.map(({ passage }) => (passage === undefined ? "-" : `${passage.state} ${passage.duration ?? ""}`.trim()));

describe("the chain of a journey with how its latest passage went", () => {
  it("gives each block and each relay the state and the duration of its step, found at any depth, in order", () => {
    const steps = [
      step("Sign in", "passed", 5),
      step("Title of addToCart", "passed", 120, { kind: "block", application: "shop", name: "addToCart" }),
      step("Ship", "passed", 300, undefined, [
        step("Relay from shop to desk", "passed", 40, { kind: "relay", from: "shop", to: "desk" }),
        step("Title of shipOrder", "passed", 200, { kind: "block", application: "desk", name: "shipOrder" }),
      ]),
      step("Title of addToCart", "passed", 1, { kind: "block", application: "shop", name: "addToCart" }),
      step("Relay from desk to bank", "passed", 30, { kind: "relay", from: "desk", to: "bank" }),
      step("Title of pay", "passed", 90, { kind: "block", application: "bank", name: "pay" }),
    ];
    assert.deepEqual(states(journeyPassage(CHAIN, steps)), ["passed 120", "passed 40", "passed 200", "passed 30", "passed 90"]);
  });

  it("marks what follows a relay that failed as not run", () => {
    const steps = [
      step("Title of addToCart", "passed", 120, { kind: "block", application: "shop", name: "addToCart" }),
      step("Relay from shop to desk", "passed", 40, { kind: "relay", from: "shop", to: "desk" }),
      step("Title of shipOrder", "passed", 200, { kind: "block", application: "desk", name: "shipOrder" }),
      step("Relay from desk to bank", "failed", 5000, { kind: "relay", from: "desk", to: "bank" }),
    ];
    assert.deepEqual(states(journeyPassage(CHAIN, steps)), ["passed 120", "passed 40", "passed 200", "failed 5000", "not_run"]);
  });

  it("marks a link the passage holds no step for as not run, and those after it", () => {
    const steps = [
      step("Title of addToCart", "passed", 120, { kind: "block", application: "shop", name: "addToCart" }),
      step("Title of pay", "passed", 90, { kind: "block", application: "bank", name: "pay" }),
    ];
    assert.deepEqual(states(journeyPassage(CHAIN, steps)), ["passed 120", "not_run", "not_run", "not_run", "not_run"]);
  });

  it("gives no state before a first passage", () => {
    assert.deepEqual(journeyPassage(CHAIN, undefined), CHAIN);
  });
});
