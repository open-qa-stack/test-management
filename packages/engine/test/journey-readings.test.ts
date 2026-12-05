import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { UnknownJourneyError, type BlockCatalog, type Execution, type OqasConfig, type QaView, type TestReading } from "@open-qa-stack/domain";
import { JourneyReadings } from "../src/blocks/journey-readings.ts";
import { MemoryConfigurationStore } from "./support/memory-configuration-store.ts";

const PATH = "journeys/shop/order.spec.ts";

const DOCUMENT = {
  version: 1,
  applications: [
    {
      id: "shop",
      name: "Shop",
      type: "web",
      authentication: { method: "none" },
      environments: [{ name: "local", uiUrl: "http://localhost:3000" }, { name: "bare" }],
    },
    {
      id: "desk",
      name: "Desk",
      type: "api",
      authentication: { method: "none" },
      environments: [{ name: "local", apis: [{ name: "Orders", baseUrl: "http://localhost:8080" }] }],
    },
  ],
  model: { mode: "provider-key", provider: "openai", baseUrl: "http://127.0.0.1:9/v1", model: "test-model" },
} as unknown as OqasConfig;

const CATALOG: BlockCatalog = {
  items: [],
  anomalies: [],
  journeys: [
    {
      path: PATH,
      chain: [
        {
          kind: "block",
          number: 1,
          application: "shop",
          name: "addToCart",
          title: "Add to the cart",
          path: "apps/shop/blocks/cart.ts",
          inputs: [],
          outputs: [],
        },
        { kind: "relay", from: "shop", to: "desk", after: 1 },
      ],
      applications: ["shop", "desk", "bank"],
      data: [],
    },
  ],
};

const VIEW = {
  id: "shop › ../journeys/shop/order.spec.ts:3 › Order",
  status: "unexpected",
  steps: [
    { title: "Add to the cart", state: "passed", duration: 120, role: { kind: "block", application: "shop", name: "addToCart" }, steps: [] },
    { title: "Relay from shop to desk", state: "failed", duration: 5000, role: { kind: "relay", from: "shop", to: "desk" }, steps: [] },
  ],
} as unknown as QaView;

/** The reading of the journeys, over a catalogue, a test read as given, the executions given and the configuration. */
async function journeys(reading: TestReading, kept: Partial<Execution> | undefined, configured = true) {
  const configuration = new MemoryConfigurationStore();
  if (configured) await configuration.record({ origin: "file", fileDigest: "a1", document: DOCUMENT }, 0);
  return new JourneyReadings({
    blocks: { catalog: async () => CATALOG },
    readings: { read: async (path) => ({ ...reading, path }) },
    executions: { get: async () => kept as Execution | undefined },
    configuration,
  });
}

describe("the reading of a journey across applications", () => {
  it("gives its chain with how each link ended in its latest passage, and the applications with their addresses", async () => {
    const read = await (await journeys({ path: PATH, execution: "e1", ranAt: "2026-12-05T10:00:00.000Z", view: VIEW }, { environment: "local" })).read(PATH);
    assert.deepEqual(read.passage, { execution: "e1", ranAt: "2026-12-05T10:00:00.000Z", environment: "local", status: "unexpected" });
    assert.deepEqual(
      read.chain.map(({ passage }) => passage),
      [
        { state: "passed", duration: 120 },
        { state: "failed", duration: 5000 },
      ],
    );
    assert.deepEqual(read.applications, [
      { id: "shop", name: "Shop", addresses: [{ environment: "local", url: "http://localhost:3000" }] },
      { id: "desk", name: "Desk", addresses: [{ environment: "local", url: "http://localhost:8080" }] },
      { id: "bank", name: "bank", addresses: [] },
    ]);
    assert.equal(read.path, PATH);
  });

  it("gives no passage before a first one, nor the environment of an execution that does not tell it", async () => {
    const never = await (await journeys({ path: PATH }, undefined)).read(PATH);
    assert.equal(never.passage, undefined);
    assert.deepEqual(never.chain, CATALOG.journeys[0]!.chain);
    const unknown = await (await journeys({ path: PATH, execution: "e1", ranAt: "2026-12-05T10:00:00.000Z", view: VIEW }, {}, false)).read(PATH);
    assert.deepEqual(unknown.passage, { execution: "e1", ranAt: "2026-12-05T10:00:00.000Z", status: "unexpected" });
    assert.deepEqual(
      unknown.applications.map(({ name }) => name),
      ["shop", "desk", "bank"],
    );
  });

  it("refuses a path the catalogue holds no journey at", async () => {
    await assert.rejects((await journeys({ path: PATH }, undefined)).read("journeys/other.spec.ts"), UnknownJourneyError);
  });
});
