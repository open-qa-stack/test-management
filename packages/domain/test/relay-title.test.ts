import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { relayOf, relayTitle } from "../src/index.ts";

describe("the title of the step that checks a relay", () => {
  it("names the applications the test leaves and arrives on, and reads them back", () => {
    const title = relayTitle({ from: "customer-self-service", to: "policy-management" });
    assert.equal(title, "Relay from customer-self-service to policy-management");
    assert.deepEqual(relayOf(title), { from: "customer-self-service", to: "policy-management" });
  });

  it("reads no relay in the title of another step", () => {
    assert.deepEqual(["1. Relay from shop to desk", "Relay from shop", "Relay from my shop to desk", "Ask for a quote"].map(relayOf), [
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
