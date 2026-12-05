import { PRESSED_KEYS, type Gesture, type PressedKey } from "@open-qa-stack/domain/sessions";

/** How long the keys typed one after the other are gathered into one text, in milliseconds. */
export const TYPING_MS = 250;

/** How long the turns of the wheel are gathered into one scroll, in milliseconds. */
export const SCROLLING_MS = 150;

/** The account whose credential the next element clicked is filled with, when the person chose one. */
export interface ArmedCredential {
  readonly account: string;
  readonly field: "username" | "password";
}

/** What the capture of the gestures works with. */
export interface CaptureContext {
  /** The generation of the document shown, from 1. */
  readonly generation: () => number;
  /** The node the recording gave an element of the document shown; none for an element it did not record. */
  readonly nodeOf: (target: EventTarget | null) => number | undefined;
  /** The credential the next click fills in place, when the person chose one; it is used once. */
  readonly armed: () => ArmedCredential | undefined;
  /** Called once a credential is used. */
  readonly disarm: () => void;
  /** Sends a gesture to the browser of the instance. */
  readonly send: (gesture: Gesture) => void;
  /** Whether the next click designates its element rather than acting on it. */
  readonly designating: () => boolean;
  /** Designates an element, by its node in the generation shown. */
  readonly designate: (generation: number, node: number) => void;
}

/** What the capture reads of an event of the document shown. */
interface CapturedEvent {
  readonly target: EventTarget | null;
  preventDefault(): void;
}

/** A target that holds a value, as a list does. */
interface Valued {
  readonly tagName?: string;
  readonly value?: string;
}

/** A key pressed in the document shown. */
interface KeyEvent extends CapturedEvent {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/** A turn of the wheel in the document shown. */
interface WheelTurn extends CapturedEvent {
  readonly deltaX: number;
  readonly deltaY: number;
}

/** What the capture listens to: the document shown, rebuilt in its frame. */
export type CapturedDocument = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Whether a key is one a gesture presses. */
function isPressed(key: string): key is PressedKey {
  return (PRESSED_KEYS as readonly string[]).includes(key);
}

/** Whether a target is a list, whose options the frame shows itself. */
function isList(target: EventTarget | null): boolean {
  return (target as Valued | null)?.tagName === "SELECT" || (target as Valued | null)?.tagName === "OPTION";
}

/**
 * Captures what a person does on the document of a browser of the instance, as the console shows it, and sends it as
 * gestures: the document shown does none of it itself, and changes only as the page of the instance does.
 *
 * @remarks
 * A click designates its element by the node the recording gave it, in the generation shown; when the person chose a
 * credential, it fills the element with it instead; when they designate an element, a list included, it acts on nothing. A list opens in the frame, and the option chosen is sent. The keys
 * that type are gathered into one text, sent once the person pauses or presses another key; the keys a gesture presses
 * are sent as they are, and a key with a modifier is left to the browser of the person. The turns of the wheel are
 * gathered into one scroll.
 *
 * @param document - The document shown.
 * @param context - What the capture works with.
 * @returns What stops the capture, sending what it still gathers.
 */
export function captureGestures(document: CapturedDocument, context: CaptureContext): () => void {
  let text = "";
  let typing: ReturnType<typeof setTimeout> | undefined;
  let scrolled = { x: 0, y: 0 };
  let scrolling: ReturnType<typeof setTimeout> | undefined;
  const typed = (): void => {
    clearTimeout(typing);
    typing = undefined;
    if (text !== "") context.send({ kind: "type", text });
    text = "";
  };
  const scroll = (): void => {
    scrolling = undefined;
    context.send({ kind: "scroll", ...scrolled });
    scrolled = { x: 0, y: 0 };
  };
  const click = (event: CapturedEvent): void => {
    const designating = context.designating();
    if (isList(event.target) && !designating) return;
    event.preventDefault();
    typed();
    const node = context.nodeOf(event.target);
    if (node === undefined) return;
    const generation = context.generation();
    if (designating) {
      context.designate(generation, node);
      return;
    }
    const credential = context.armed();
    if (credential === undefined) {
      context.send({ kind: "click", generation, node });
      return;
    }
    context.disarm();
    context.send({ kind: "credential", generation, node, ...credential });
  };
  const change = (event: CapturedEvent): void => {
    const node = context.nodeOf(event.target);
    const { value } = event.target as Valued;
    if (node !== undefined && value !== undefined) context.send({ kind: "select", generation: context.generation(), node, value });
  };
  const key = (event: KeyEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.length === 1) {
      event.preventDefault();
      text += event.key;
      clearTimeout(typing);
      typing = setTimeout(typed, TYPING_MS);
    } else if (isPressed(event.key)) {
      event.preventDefault();
      typed();
      context.send({ kind: "press", key: event.key });
    }
  };
  const wheel = (event: WheelTurn): void => {
    event.preventDefault();
    scrolled = { x: scrolled.x + event.deltaX, y: scrolled.y + event.deltaY };
    scrolling ??= setTimeout(scroll, SCROLLING_MS);
  };
  // A form shown submits nothing: the page of the instance does, once the person clicks or presses Enter there.
  const submit = (event: CapturedEvent): void => event.preventDefault();
  const listeners = { click, change, keydown: key, wheel, submit } as const;
  for (const [type, listener] of Object.entries(listeners))
    document.addEventListener(type, listener as unknown as EventListener, { capture: true, passive: false });
  return () => {
    for (const [type, listener] of Object.entries(listeners)) document.removeEventListener(type, listener as unknown as EventListener, { capture: true });
    typed();
    if (scrolling === undefined) return;
    clearTimeout(scrolling);
    scroll();
  };
}

/** What reads the nodes the recording gave the elements of the document shown, as rrweb's mirror does. */
export interface NodeMirror {
  getId(node: Node): number;
}

/**
 * The node the recording gave an element of the document shown.
 *
 * @param mirror - What reads the nodes of the document shown.
 * @param target - The element.
 * @returns Its node; none for an element the recording did not give one.
 */
export function mirroredNode(mirror: NodeMirror, target: EventTarget | null): number | undefined {
  const node = mirror.getId(target as Node);
  return node > 0 ? node : undefined;
}

/**
 * What the capture works with when every click only designates its element: nothing is sent, no credential is filled.
 *
 * @param context - The generation shown, the node of an element, and what designates it.
 * @returns The context of the capture.
 */
export function designatingOnly(context: Pick<CaptureContext, "generation" | "nodeOf" | "designate">): CaptureContext {
  return { ...context, armed: () => undefined, disarm: () => undefined, send: () => undefined, designating: () => true };
}
