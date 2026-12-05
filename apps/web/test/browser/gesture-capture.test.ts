import assert from "node:assert/strict";
import type { Gesture } from "@open-qa-stack/domain/sessions";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import {
  captureGestures,
  designatingOnly,
  mirroredNode,
  SCROLLING_MS,
  TYPING_MS,
  type ArmedCredential,
  type CapturedDocument,
} from "../../src/browser/gesture-capture.ts";

/** A document shown, whose listeners a test calls as the browser of the person would. */
class ShownDocument implements CapturedDocument {
  readonly listeners = new Map<string, (event: never) => void>();

  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null): void {
    this.listeners.set(type, listener as unknown as (event: never) => void);
  }

  removeEventListener(type: string): void {
    this.listeners.delete(type);
  }

  /** Has the browser of the person dispatch an event, and tells whether the capture kept the document from doing it. */
  dispatch(type: string, fields: object): boolean {
    let prevented = false;
    this.listeners.get(type)?.({ ...fields, preventDefault: () => (prevented = true) } as never);
    return prevented;
  }
}

/** An element of the document shown, with the node the recording gave it. */
const element = (node: number | undefined, tagName = "BUTTON", value?: string) => ({ node, tagName, ...(value === undefined ? {} : { value }) });

/** A key, with no modifier unless one is given. */
const key = (name: string, modifiers: object = {}) => ({ key: name, ctrlKey: false, metaKey: false, altKey: false, target: null, ...modifiers });

describe("the gestures a person makes on a page shown", () => {
  let shown: ShownDocument;
  let sent: Gesture[];
  let armed: ArmedCredential | undefined;
  let designating: boolean;
  let designated: [number, number][];
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    shown = new ShownDocument();
    sent = [];
    armed = undefined;
    designating = false;
    designated = [];
    stop = captureGestures(shown, {
      generation: () => 3,
      nodeOf: (target) => (target as { node?: number } | null)?.node,
      armed: () => armed,
      disarm: () => (armed = undefined),
      send: (gesture) => sent.push(gesture),
      designating: () => designating,
      designate: (generation, node) => designated.push([generation, node]),
    });
  });
  afterEach(() => vi.useRealTimers());

  it("click an element by its node in the generation shown, or fill it with the credential chosen, once", () => {
    assert.equal(shown.dispatch("click", { target: element(7) }), true);
    armed = { account: "agent", field: "password" };
    shown.dispatch("click", { target: element(8, "INPUT") });
    shown.dispatch("click", { target: element(8, "INPUT") });
    // An element the recording did not number is no gesture.
    assert.equal(shown.dispatch("click", { target: element(undefined) }), true);
    assert.deepEqual(sent, [
      { kind: "click", generation: 3, node: 7 },
      { kind: "credential", generation: 3, node: 8, account: "agent", field: "password" },
      { kind: "click", generation: 3, node: 8 },
    ]);
  });

  it("designate an element, a list included, rather than act on it, while the person designates", () => {
    designating = true;
    armed = { account: "agent", field: "password" };
    assert.equal(shown.dispatch("click", { target: element(7) }), true);
    assert.equal(shown.dispatch("click", { target: element(4, "SELECT") }), true);
    shown.dispatch("click", { target: element(undefined) });
    assert.deepEqual(
      [designated, sent, armed],
      [
        [
          [3, 7],
          [3, 4],
        ],
        [],
        { account: "agent", field: "password" },
      ],
    );
  });

  it("leave a list to open in the frame, and send the option chosen", () => {
    assert.equal(shown.dispatch("click", { target: element(4, "SELECT") }), false);
    assert.equal(shown.dispatch("click", { target: element(5, "OPTION") }), false);
    shown.dispatch("change", { target: element(4, "SELECT", "car") });
    shown.dispatch("change", { target: element(undefined, "SELECT", "car") });
    shown.dispatch("change", { target: element(6, "DIV") });
    assert.deepEqual(sent, [{ kind: "select", generation: 3, node: 4, value: "car" }]);
  });

  it("gather the keys typed into one text, sent at a pause or before another gesture, and press the keys a gesture presses", () => {
    for (const letter of "Lyon") assert.equal(shown.dispatch("keydown", key(letter)), true);
    vi.advanceTimersByTime(TYPING_MS);
    shown.dispatch("keydown", key("a"));
    assert.equal(shown.dispatch("keydown", key("Enter")), true);
    shown.dispatch("keydown", key("b"));
    shown.dispatch("click", { target: element(2) });
    // A key with a modifier, and one no gesture presses, are left to the browser of the person.
    assert.equal(shown.dispatch("keydown", key("c", { metaKey: true })), false);
    assert.equal(shown.dispatch("keydown", key("v", { ctrlKey: true })), false);
    assert.equal(shown.dispatch("keydown", key("x", { altKey: true })), false);
    assert.equal(shown.dispatch("keydown", key("F5")), false);
    assert.deepEqual(sent, [
      { kind: "type", text: "Lyon" },
      { kind: "type", text: "a" },
      { kind: "press", key: "Enter" },
      { kind: "type", text: "b" },
      { kind: "click", generation: 3, node: 2 },
    ]);
  });

  it("gather the turns of the wheel into one scroll, and submit no form shown", () => {
    assert.equal(shown.dispatch("wheel", { target: null, deltaX: 0, deltaY: 100 }), true);
    shown.dispatch("wheel", { target: null, deltaX: 10, deltaY: 50 });
    vi.advanceTimersByTime(SCROLLING_MS);
    assert.equal(shown.dispatch("submit", { target: null }), true);
    assert.deepEqual(sent, [{ kind: "scroll", x: 10, y: 150 }]);
  });

  it("stop, sending what they still gather, and listen no more", () => {
    shown.dispatch("keydown", key("z"));
    shown.dispatch("wheel", { target: null, deltaX: 0, deltaY: 30 });
    stop();
    assert.deepEqual(sent, [
      { kind: "type", text: "z" },
      { kind: "scroll", x: 0, y: 30 },
    ]);
    assert.equal(shown.listeners.size, 0);
    stop();
    assert.equal(sent.length, 2);
  });
});

describe("the node of an element shown, and a capture that only designates", () => {
  it("reads the node the recording gave, none for an element it gave none", () => {
    const mirror = { getId: (node: Node) => (node === (null as unknown as Node) ? -1 : 7) };
    assert.equal(mirroredNode(mirror, {} as EventTarget), 7);
    assert.equal(mirroredNode(mirror, null), undefined);
  });

  it("designates, sends nothing and fills no credential", () => {
    const designated: number[][] = [];
    const context = designatingOnly({ generation: () => 2, nodeOf: () => 5, designate: (generation, node) => designated.push([generation, node]) });
    assert.equal(context.designating(), true);
    assert.equal(context.armed(), undefined);
    context.disarm();
    context.send({ kind: "press", key: "Enter" });
    context.designate(2, 5);
    assert.deepEqual(designated, [[2, 5]]);
  });
});
