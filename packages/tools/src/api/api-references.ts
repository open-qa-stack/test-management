/** A placeholder in a value of a call: `{{demo.password}}`, the credential of an account, or `{{3.customer.id}}`, a value of the answer of the action 3. */
const PLACEHOLDER = /\{\{([^{}]+)\}\}/g;

/** What a placeholder stands for: the credential of a declared test account, or a value of the body an earlier action answered. */
export type ApiReference =
  | { readonly kind: "credential"; readonly account: string; readonly field: "username" | "password" }
  | { readonly kind: "answer"; readonly action: number; readonly path: readonly (string | number)[] };

/**
 * Reads a placeholder of a call.
 *
 * @param written - What is between the braces, such as `demo.password` or `3.customer.id`.
 * @returns What it stands for; `undefined` when it names neither a credential nor a value of an answer.
 */
export function referenceOf(written: string): ApiReference | undefined {
  const [head, ...rest] = written.trim().split(".");
  if (head !== undefined && /^\d+$/.test(head))
    return { kind: "answer", action: Number(head), path: rest.map((part) => (/^\d+$/.test(part) ? Number(part) : part)) };
  if (head === undefined || head === "" || rest.length !== 1) return undefined;
  const [field] = rest;
  return field === "username" || field === "password" ? { kind: "credential", account: head, field } : undefined;
}

/**
 * The placeholders of a text, in order.
 *
 * @param text - A string of a call: its path, a value of its query, of its headers or of its body.
 * @returns What each placeholder holds, between the braces.
 */
export function placeholdersOf(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]!);
}

/**
 * Replaces each placeholder of a text.
 *
 * @param text - The text.
 * @param replace - What replaces the content of a placeholder.
 * @returns The text, each placeholder replaced.
 */
export function replacePlaceholders(text: string, replace: (written: string) => string): string {
  return text.replace(PLACEHOLDER, (_whole, written: string) => replace(written));
}

/**
 * The value at a path of a body.
 *
 * @param body - The body, as JSON parsed.
 * @param path - Its keys and indexes, from the root.
 * @returns The value there; `undefined` when the body holds none there.
 */
export function valueAt(body: unknown, path: readonly (string | number)[]): unknown {
  let value = body;
  for (const part of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string | number, unknown>)[part];
  }
  return value;
}

/**
 * The expression a test reads a value of an answer with: `body3.customer.id`, `body3.items[0]`.
 *
 * @param action - The number of the action that answered.
 * @param path - Its keys and indexes, from the root of its body.
 * @returns The expression.
 */
export function answerExpression(action: number, path: readonly (string | number)[]): string {
  return path.reduce<string>(
    (expression, part) =>
      typeof part === "number"
        ? `${expression}[${part}]`
        : /^[A-Za-z_$][\w$]*$/.test(part)
          ? `${expression}.${part}`
          : `${expression}[${JSON.stringify(part)}]`,
    `body${action}`,
  );
}
