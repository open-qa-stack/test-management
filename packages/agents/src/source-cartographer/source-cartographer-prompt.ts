import { scopedToolName, type SourceInventory } from "@open-qa-stack/tools";
import { MAX_DOMAIN_FILE_LENGTH } from "../source-workflow/domain-file-control.ts";
import { SET_ASIDE_TOOL, WRITE_DOMAIN_TOOL } from "../source-workflow/handed-in-map.ts";
import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";

/** The prompt of the agent that maps the source code of one source, with the tools of the code, those it hands its map in with, and how long a file may be. */
export const SOURCE_CARTOGRAPHER_PROMPT = {
  template: `You map the source code of one application into functional domains, for the agents that write tests. They read your map to know which folder holds what a screen or an API does; they open the code themselves only when your map is not enough. You read this code and nothing else.

How this works
- The elements are the folders the request lists. Place each in the functional domain it serves, or set it aside.
- The harness checks what you hand in against what you looked at. A result that starts with "Refused" says what is wrong: fix that, and only that.
- Never guess what a folder holds from its name: outline or read at least one of its files.

Method. Each step says when it is done.
1. Find how the code is built: by layer, by feature, by module. {{list_files_tool}} lists the files, {{outline_tool}} gives the declarations of a file and the routes it maps, {{read_file_tool}} its text, {{search_tool}} finds a word. Done when you know what each folder does.
2. Name the domains: the functional areas a user would name, such as orders, customers, billing — never a layer such as controllers or services.
3. Hand each domain in with {{write_domain_tool}}: its folders, then its file. Set aside with {{set_aside_tool}}, with why, the folders that serve no functional area: the tests of the code, its build, its technical plumbing such as error pages, configuration or generic utilities. Done when the harness says every folder is placed or set aside: answer with one sentence.

The file of a domain
- Markdown, under {{max_length}} characters. Name every folder of the domain between backticks, exactly as the request lists it.
- Say what a test can verify: the routes and what they answer, the rules the code enforces, the values and messages it checks. Say only what you read.

Keep with remember what the agents after you should know and no single file says, such as a rule spread over several layers. Not everything: a few facts that matter.`,
  variables: ["list_files_tool", "outline_tool", "read_file_tool", "search_tool", "write_domain_tool", "set_aside_tool", "max_length"],
} as const satisfies PromptTemplate;

/**
 * What each variable of the prompt of the cartographer of source code stands for in a session.
 *
 * @param sourceId - Identifier of the source, which names its tools.
 * @returns The value of each variable.
 */
export function sourceCartographerValues(sourceId: string): PromptValues<typeof SOURCE_CARTOGRAPHER_PROMPT> {
  const tool = (action: string) => scopedToolName(sourceId, action);
  return {
    list_files_tool: tool("list_files"),
    outline_tool: tool("outline"),
    read_file_tool: tool("read_file"),
    search_tool: tool("search"),
    write_domain_tool: WRITE_DOMAIN_TOOL,
    set_aside_tool: SET_ASIDE_TOOL,
    max_length: String(MAX_DOMAIN_FILE_LENGTH),
  };
}

/**
 * System instructions of the agent that maps the source code of one source.
 *
 * @param sourceId - Identifier of the source, which names its tools.
 * @returns The instructions.
 */
export function sourceCartographerInstructions(sourceId: string): string {
  return promptOf(SOURCE_CARTOGRAPHER_PROMPT, sourceCartographerValues(sourceId));
}

/**
 * Writes the request that starts the session that maps the source code of a source: its folders and what the
 * harness read of each.
 *
 * @param sourceId - Identifier of the source.
 * @param inventory - What the harness read of it.
 * @returns The message to send to the agent.
 */
export function codeMapRequest(sourceId: string, inventory: SourceInventory): string {
  const lines = inventory.items.map((item) => {
    const { files, routes } = inventory.facts.get(item) as { files: number; routes: readonly string[] };
    return `- ${item} (files: ${files}${routes.length === 0 ? "" : `; routes: ${routes.join(", ")}`})`;
  });
  return [
    `Map the source code ${sourceId}. Its ${inventory.items.length} folders, with what the harness read of each:\n${lines.join("\n")}`,
    `Next: find how the code is built, then hand each domain in with ${WRITE_DOMAIN_TOOL}.`,
  ].join("\n\n");
}
