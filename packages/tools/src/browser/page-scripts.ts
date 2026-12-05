/** What rrweb gives the window of a page it records. */
interface RecordingWindow {
  readonly rrwebRecord: { readonly record: { takeFullSnapshot(): void; readonly mirror: { getNode(id: number): unknown } } };
}

/** What a page gives of its document; the package is typed without the DOM library. */
interface DocumentWindow {
  readonly document: { readonly activeElement: unknown };
}

/**
 * The node rrweb gave an identifier in the document it recorded last. Runs in the page.
 *
 * @param id - The identifier.
 * @returns The node; `null` when none bears it.
 */
export function recordedNode(id: number): unknown {
  return (globalThis as unknown as RecordingWindow).rrwebRecord.record.mirror.getNode(id);
}

/** Has rrweb record the document whole again. Runs in the page. */
export function recordAgain(): void {
  (globalThis as unknown as RecordingWindow).rrwebRecord.record.takeFullSnapshot();
}

/** @returns The element that has the focus of the page, its body when none has. Runs in the page. */
export function focusedElement(): unknown {
  return (globalThis as unknown as DocumentWindow).document.activeElement;
}

/**
 * What a field holds, as a person sees it. Runs in the page.
 *
 * @param field - An element.
 * @returns Its value; `null` for a password; `undefined` for an element that holds no value.
 */
export function heldValue(field: unknown): string | null | undefined {
  const { type, value } = field as { readonly type?: unknown; readonly value?: unknown };
  if (typeof value !== "string") return undefined;
  return type === "password" ? null : value;
}

/**
 * What a field shows, which a recording expects. Runs in the page, alone: it reads nothing of this module.
 *
 * @param element - An element.
 * @returns Its value; `null` for a password, and for an element that is no field — an input, a text area or a list —:
 * a recording expects its text.
 */
export function shownValue(element: unknown): string | null {
  const { tagName, type, value } = element as { readonly tagName?: unknown; readonly type?: unknown; readonly value?: unknown };
  const field = tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
  return field && type !== "password" && typeof value === "string" ? value : null;
}
