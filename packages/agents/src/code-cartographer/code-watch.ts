import { posix } from "node:path";
import type { ToolDefinition } from "@open-qa-stack/domain";

/** The calls of a tool of the code that show the text of the file they name, by the end of the name of the tool. */
const READS = ["read_file", "outline"];

/**
 * What an agent saw of the source code of a source, as its calls of its tools tell.
 *
 * @remarks
 * The harness holds a placement to what the agent looked at, not to what it says: a folder is looked into once
 * the agent read or outlined one of the files it holds, at any depth, and its name seen once a listing returned
 * one of them. A call that fails shows nothing.
 */
export class CodeWatch {
  private readonly listed = new Set<string>();
  private readonly read = new Set<string>();

  /**
   * The tools of the code, watched.
   *
   * @param tools - The tools of the source code.
   * @returns The same tools, each call that succeeds recorded.
   */
  public watched(tools: readonly ToolDefinition[]): ToolDefinition[] {
    return tools.map((tool) => ({
      ...tool,
      execute: async (args) => {
        const result = await tool.execute(args);
        if (typeof result === "object" && result !== null && "error" in result) return result;
        const files = (result as { files?: unknown } | null)?.files;
        if (tool.name.endsWith("list_files") && Array.isArray(files)) for (const file of files) this.listed.add(String(file));
        const path = (args as { path?: unknown } | null)?.path;
        if (READS.some((action) => tool.name.endsWith(action)) && typeof path === "string") this.read.add(path);
        return result;
      },
    }));
  }

  /**
   * Whether the agent read or outlined a file of a folder.
   *
   * @param folder - The folder, relative to the root of the code; `.` for the root.
   * @returns `true` once a call showed the text of one of its files.
   */
  public lookedInto(folder: string): boolean {
    return [...this.read].some((file) => holds(folder, file));
  }

  /**
   * Whether a listing returned a file of a folder.
   *
   * @param folder - The folder, relative to the root of the code; `.` for the root.
   * @returns `true` once the agent saw it in a listing, or looked into it.
   */
  public saw(folder: string): boolean {
    return this.lookedInto(folder) || [...this.listed].some((file) => holds(folder, file));
  }
}

/** Whether a folder holds a file, at any depth. */
function holds(folder: string, file: string): boolean {
  return folder === "." || posix.normalize(file).startsWith(`${folder}/`);
}
