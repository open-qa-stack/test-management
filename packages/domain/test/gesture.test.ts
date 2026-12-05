import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { designatedNodeOf, gestureOf, MAX_SCROLL, MAX_TYPED_LENGTH } from "../src/index.ts";

describe("a gesture a client sends", () => {
  it("is read when its kind is known and its fields are whole", () => {
    assert.deepEqual(gestureOf({ kind: "click", generation: 2, node: 14, extra: 1 }), { kind: "click", generation: 2, node: 14 });
    assert.deepEqual(gestureOf({ kind: "expect", generation: 2, node: 14 }), { kind: "expect", generation: 2, node: 14 });
    assert.deepEqual(gestureOf({ kind: "select", generation: 0, node: 3, value: "car" }), { kind: "select", generation: 0, node: 3, value: "car" });
    assert.deepEqual(gestureOf({ kind: "credential", generation: 1, node: 3, account: "agent", field: "password" }), {
      kind: "credential",
      generation: 1,
      node: 3,
      account: "agent",
      field: "password",
    });
    assert.deepEqual(gestureOf({ kind: "type", text: "Lyon" }), { kind: "type", text: "Lyon" });
    assert.deepEqual(gestureOf({ kind: "press", key: "Enter" }), { kind: "press", key: "Enter" });
    assert.deepEqual(gestureOf({ kind: "scroll", x: 0, y: -120 }), { kind: "scroll", x: 0, y: -120 });
    assert.deepEqual(gestureOf({ kind: "goto", url: "/orders" }), { kind: "goto", url: "/orders" });
    for (const kind of ["back", "forward", "reload"]) assert.deepEqual(gestureOf({ kind }), { kind });
  });

  it("is none when it is not a gesture, or a field is missing or out of bounds", () => {
    for (const value of [
      null,
      "click",
      { kind: "hover" },
      { kind: "click", generation: -1, node: 2 },
      { kind: "click", generation: 1 },
      { kind: "click", generation: 1, node: 1.5 },
      { kind: "select", generation: 1, node: 2 },
      { kind: "credential", generation: 1, node: 2, account: "", field: "password" },
      { kind: "credential", generation: 1, node: 2, account: "agent", field: "token" },
      { kind: "credential", generation: 1, account: "agent", field: "password" },
      { kind: "type", text: "" },
      { kind: "type", text: "x".repeat(MAX_TYPED_LENGTH + 1) },
      { kind: "type" },
      { kind: "press", key: "a" },
      { kind: "scroll", x: 0, y: MAX_SCROLL + 1 },
      { kind: "scroll", x: Number.NaN, y: 0 },
      { kind: "goto", url: "" },
    ])
      assert.equal(gestureOf(value), undefined, JSON.stringify(value));
  });
});

describe("the element a person designates", () => {
  it("is read by its node in a generation, each a whole number from 0, and nothing else is", () => {
    assert.deepEqual(designatedNodeOf({ generation: 2, node: 0, extra: true }), { generation: 2, node: 0 });
    for (const value of [null, [], { generation: 1 }, { generation: -1, node: 3 }, { generation: 1, node: 1.5 }])
      assert.equal(designatedNodeOf(value), undefined);
  });
});
