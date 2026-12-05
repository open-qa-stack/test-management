import { isRecord } from "../json.ts";
import { PRESSED_KEYS, type Gesture, type PressedKey } from "./shared-browser.ts";

/** The longest text one gesture types. */
export const MAX_TYPED_LENGTH = 2000;

/** The farthest one gesture scrolls, in pixels, each way. */
export const MAX_SCROLL = 10_000;

/** Whether a value is a whole number from 0. */
const isRank = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Whether a value is a number of pixels a gesture may scroll by. */
const isShift = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= MAX_SCROLL;

/** An element of a page a person designates: by its node, in the generation of the page they saw. */
export interface DesignatedNode {
  readonly generation: number;
  readonly node: number;
}

/**
 * Reads the node of an element a person designates from what a client sent.
 *
 * @param value - What was sent, as JSON gives it.
 * @returns The node; `undefined` for a value that names none.
 */
export function designatedNodeOf(value: unknown): DesignatedNode | undefined {
  if (!isRecord(value)) return undefined;
  const { generation, node } = value;
  return isRank(generation) && isRank(node) ? { generation, node } : undefined;
}

/**
 * Reads a gesture from what a client sent.
 *
 * @param value - What was sent, as JSON gives it.
 * @returns The gesture; `undefined` for a value that is none: of no kind known, or a field missing or out of bounds.
 */
export function gestureOf(value: unknown): Gesture | undefined {
  if (!isRecord(value)) return undefined;
  const { kind, generation, node } = value;
  const designated = isRank(generation) && isRank(node);
  switch (kind) {
    case "click":
    case "expect":
      return designated ? { kind, generation, node } : undefined;
    case "select":
      return designated && typeof value["value"] === "string" ? { kind, generation, node, value: value["value"] } : undefined;
    case "credential": {
      const { account, field } = value;
      return designated && typeof account === "string" && account !== "" && (field === "username" || field === "password")
        ? { kind, generation, node, account, field }
        : undefined;
    }
    case "type": {
      const { text } = value;
      return typeof text === "string" && text !== "" && text.length <= MAX_TYPED_LENGTH ? { kind, text } : undefined;
    }
    case "press": {
      const { key } = value;
      return PRESSED_KEYS.includes(key as PressedKey) ? { kind, key: key as PressedKey } : undefined;
    }
    case "scroll": {
      const { x, y } = value;
      return isShift(x) && isShift(y) ? { kind, x, y } : undefined;
    }
    case "goto": {
      const { url } = value;
      return typeof url === "string" && url !== "" ? { kind, url } : undefined;
    }
    case "back":
    case "forward":
    case "reload":
      return { kind };
    default:
      return undefined;
  }
}
