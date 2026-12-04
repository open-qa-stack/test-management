import { UUID } from "../repository-tests/test-id.ts";

/** The tag of the documentation comment of a block that names it for good: `@oqas-id <uuid>`, without its `@`. */
export const BLOCK_ID_TAG = "oqas-id";

/**
 * The identifier of a block, as the tags of its documentation comment give it: it stays with the block when its name,
 * the title of its step or its file change, so that the instance keeps its state under it.
 *
 * @param tags - The tags of its documentation comment, each by its name without its `@` and its text.
 * @returns The UUID of its first tag `@oqas-id` that holds one; `undefined` when none does.
 */
export function blockIdOf(tags: readonly { readonly name: string; readonly text?: string | undefined }[]): string | undefined {
  return tags
    .filter(({ name }) => name === BLOCK_ID_TAG)
    .map(({ text }) => text?.trim() ?? "")
    .find((text) => UUID.test(text));
}
