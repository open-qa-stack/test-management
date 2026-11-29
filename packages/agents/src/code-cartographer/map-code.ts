import type { AgentEvent, AgentRuntime, Language, SourceManifest, TaskLimits, ToolDefinition } from "@open-qa-stack/domain";
import type { SourceInventory } from "@open-qa-stack/tools";
import { knowledgeLanguageRule } from "../common/language-rules.ts";
import type { Journal } from "../common/journal.ts";
import type { SessionsUse } from "../source-workflow/group-elements.ts";
import { runMapSession } from "../source-workflow/map-session.ts";
import type { SourceFolder } from "../source-workflow/source-folder.ts";
import { writeMap } from "../source-workflow/written-map.ts";
import { codeMapRequest, sourceCartographerInstructions, sourceCartographerValues } from "../source-cartographer/source-cartographer-prompt.ts";
import { CodeMap } from "./code-map.ts";
import { CodeWatch } from "./code-watch.ts";

/** What the cartography of the source code of a source needs. */
export interface MapCodeOptions {
  /** The language the knowledge is written in: that of the person. */
  readonly language: Language;
  /** The source. */
  readonly source: SourceManifest["source"];
  /** What the harness read of the code: its folders, and what is known of each. */
  readonly inventory: SourceInventory;
  /** The tools of the code of this source. */
  readonly tools: readonly ToolDefinition[];
  /** The folder of the source, in the test repository. */
  readonly folder: SourceFolder;
  /** The runtime that opens the session. */
  readonly runtime: AgentRuntime;
  /** The limits of the session. */
  readonly limits: TaskLimits;
  /** The notes the agent may take and read. */
  readonly notes: readonly ToolDefinition[];
  /** The secrets of the configuration, which no file may hold. */
  readonly secrets: readonly string[];
  /** Where what the harness checked, refused and wrote is written. */
  readonly journal: Journal;
  /** Receives each message sent to the agent, before it is sent. */
  readonly sent: (message: string) => void;
  /** Receives each event of the session, as it comes. */
  readonly received: (event: AgentEvent) => void;
  /** The clock of the manifest date. */
  readonly now: () => Date;
}

/**
 * Maps the source code of a source with the agent that reads it: one session, in which the agent finds how the
 * code is built, reads what it needs, and hands each domain in with its folders and its file.
 *
 * @remarks
 * The agent gets the tools of this code, watched, the notes, and the two tools of the map; a folder that serves no
 * functional area is set aside with why. What the map holds once the session is over is written by `writeMap`, in
 * the same shape as for a source the harness exports itself.
 *
 * @param options - What the cartography needs.
 * @returns The manifest as it was written, and what the session used.
 * @throws Error when a file cannot be written to the disk, or the session cannot be opened.
 */
export async function mapCode(options: MapCodeOptions): Promise<SessionsUse & { readonly manifest: SourceManifest }> {
  const { source, inventory, folder, journal, now } = options;
  const watch = new CodeWatch();
  const map = new CodeMap({ sourceId: source.id, inventory, watch, secrets: options.secrets, journal });
  const task = {
    agent: "source-cartographer" as const,
    instructions: `${sourceCartographerInstructions(source.id)}\n\n${knowledgeLanguageRule(options.language)}`,
    values: sourceCartographerValues(source.id),
    tools: [...watch.watched(options.tools), ...options.notes, ...map.tools()],
    request: codeMapRequest(source.id, inventory),
    reminder: () => map.reminder(),
    sent: options.sent,
    received: options.received,
  };
  const used = await runMapSession({ runtime: options.runtime, task, limits: options.limits, journal, sourceId: source.id, doing: "maps" });
  const manifest = await writeMap({ source, folder, result: await map.result(), partial: inventory.truncated === true, journal, now });
  return { ...used, manifest };
}
