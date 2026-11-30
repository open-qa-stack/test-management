/** The states an accessibility tree gives an element, and the forms they take in a Playwright snapshot. */
const STATE = /^(?:checked|disabled|expanded|pressed|selected)(?:=mixed)?$/;
/** An element line of a snapshot: the role, the quoted name, then its attributes in brackets. */
const ELEMENT = /^\s*- '?([a-z]+)(?: ("(?:[^"\\]|\\.)*"))?((?: \[[^\]]+\])*)/;

/**
 * Lists the elements of an accessibility tree that bear a state, and their states: what confirms a state
 * an image suggests, such as a button that looks disabled.
 *
 * @param tree - The tree, as Playwright's `ariaSnapshot` writes it.
 * @returns One line per element with a state, in the order of the tree: its role, its name, then its states
 * in brackets, as in `button "Save" [disabled]`.
 */
export function treeStates(tree: string): string[] {
  return tree.split("\n").flatMap((line) => {
    const match = ELEMENT.exec(line);
    if (match === null) return [];
    const [, role, name, attributes] = match as unknown as [string, string, string | undefined, string];
    const states = [...attributes.matchAll(/\[([^\]]+)\]/g)].map(([, attribute]) => attribute!).filter((attribute) => STATE.test(attribute));
    if (states.length === 0) return [];
    return [[role, ...(name === undefined ? [] : [name]), ...states.map((state) => `[${state}]`)].join(" ")];
  });
}
