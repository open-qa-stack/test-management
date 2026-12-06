/** The JSON type of a value, as a JSON schema names it. */
function typeOf(value: unknown): string {
  return Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
}

/**
 * Reads back the arguments a model wrote as text where the schema of the tool takes a list or an object: some models
 * send `"[{…}]"` for a list. Each such property is parsed when its text is JSON of the type the schema takes; any other
 * value is left as given, for the schema to refuse.
 *
 * @param args - The arguments of a call, as the model sent them.
 * @param schema - The JSON schema of the parameters of the tool.
 * @returns The arguments, with the lists and objects given as text read back.
 */
export function readStringifiedArguments(args: unknown, schema: object): unknown {
  const properties = (schema as { properties?: Record<string, { type?: unknown }> }).properties;
  if (typeOf(args) !== "object" || properties === undefined) return args;
  const read = { ...(args as Record<string, unknown>) };
  for (const [name, value] of Object.entries(read)) {
    const expected = properties[name]?.type;
    if (typeof value !== "string" || (expected !== "array" && expected !== "object")) continue;
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeOf(parsed) === expected) read[name] = parsed;
    } catch {
      // Text that is not JSON stays as given: the schema says what is wrong with it.
    }
  }
  return read;
}
