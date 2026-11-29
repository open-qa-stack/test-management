import { exportFile, scopedToolName, type ElementDraft, type SourceInventory } from "@open-qa-stack/tools";
import { HandedInMap, type HandedInMapOptions, type MapPart } from "../source-workflow/handed-in-map.ts";
import type { CodeWatch } from "./code-watch.ts";

/** A part of the source code: one of the folders its inventory lists, `.` being its root. */
interface CodePart extends MapPart {
  readonly kind: "folder";
}

/** What a map of source code needs. */
export interface CodeMapOptions extends HandedInMapOptions {
  /** What the harness read of the code: its folders, and what is known of each. */
  readonly inventory: SourceInventory;
  /** What the agent saw of the code. */
  readonly watch: CodeWatch;
}

/**
 * The map of the source code of a source, as the agent that reads it hands it in, domain by domain.
 *
 * @remarks
 * An element is one of the folders the inventory lists, by its path relative to the root of the code. The
 * harness holds what is handed in to what the agent looked at: a folder is placed once the agent read or
 * outlined one of its files, and set aside once it saw one in a listing. A folder that serves no functional
 * area — its tests, its build, its technical plumbing — is set aside with why, and stays in no domain. The map is
 * over once every folder is placed or set aside. What every map does besides is that of `HandedInMap`.
 */
export class CodeMap extends HandedInMap<CodePart> {
  private readonly inventory: SourceInventory;
  private readonly watch: CodeWatch;

  /** @param options - What the map needs. */
  public constructor(options: CodeMapOptions) {
    const folder = { type: "string", description: "Path of the folder, relative to the root of the code, as the request lists it; . for the root." };
    super(options, {
      things: "folders",
      one: "a folder",
      given: { properties: { folder }, required: ["folder"] },
      write:
        "Hands one functional domain in: its elements, each a folder of the code with its role, then the markdown body of its file, which names every element between backticks. A domain handed in again replaces what was kept of it.",
      aside:
        "Sets aside the folders that serve no functional area, with why: the tests of the code, its build, its technical plumbing such as error pages or configuration. They stay in the source, in no domain.",
      noElement: "The domain has no element. Give its folders in elements.",
      noAside: "Give in elements the folders to set aside.",
      hint: "",
    });
    this.inventory = options.inventory;
    this.watch = options.watch;
  }

  /** {@inheritDoc HandedInMap.part} */
  protected part(given: Readonly<Record<string, unknown>>): CodePart | string {
    const folder = String(given["folder"]);
    if (!this.inventory.items.includes(folder))
      return `${folder} is no folder of ${this.sourceId} the request lists. Give one of: ${this.inventory.items.join(", ")}.`;
    return { name: folder, kind: "folder" };
  }

  /** {@inheritDoc HandedInMap.placeProblem} */
  protected placeProblem({ name }: CodePart): string | undefined {
    return this.watch.lookedInto(name)
      ? undefined
      : `You read nothing of the folder ${name}. Call ${this.tool("outline")} or ${this.tool("read_file")} on one of its files before you place it.`;
  }

  /** {@inheritDoc HandedInMap.asideProblem} */
  protected asideProblem({ name }: CodePart): string | undefined {
    return this.watch.saw(name) ? undefined : `You saw nothing of the folder ${name}. List its files with ${this.tool("list_files")} before you set it aside.`;
  }

  /** The folders nothing was said of, in the order of the inventory. */
  protected remaining(settled: readonly CodePart[]): CodePart[] {
    return this.inventory.items.filter((item) => !settled.some((part) => part.name === item)).map((name) => ({ name, kind: "folder" as const }));
  }

  /** {@inheritDoc HandedInMap.text} */
  protected async text({ name }: CodePart): Promise<string> {
    const { files, routes } = this.facts(name);
    return [`# ${name}`, "", `Source files: ${files}.`, ...(routes.length === 0 ? [] : ["", "Routes:", ...routes.map((route) => `- ${route}`)])].join("\n");
  }

  /** An element of the map, as an element of the export: a folder, by its files and the routes they declare. */
  protected draft({ name }: CodePart, text: string): ElementDraft {
    const { files, routes } = this.facts(name);
    return {
      name,
      kind: "folder",
      summary: [`folder ${name} (files: ${files})`, ...(routes.length === 0 ? [] : [`routes: ${routes.join(", ")}`])].join("\n  "),
      definition: text,
      names: [],
      links: [],
      file: exportFile("folders", name, "md"),
    };
  }

  /** A folder is held by the element that names it. */
  protected held(part: CodePart, element: CodePart): boolean {
    return element.name === part.name;
  }

  /** A folder left is named by its path. */
  protected called(part: CodePart): string {
    return part.name;
  }

  /** A domain of code is handed in with its elements and its body, and nothing else. */
  protected more(): Readonly<Record<string, unknown>> {
    return {};
  }

  /** {@inheritDoc HandedInMap.extra} */
  protected extra(): { readonly problems: readonly string[]; readonly added: string } {
    return { problems: [], added: "" };
  }

  /** No question is asked of a domain of code. */
  protected question(): string | undefined {
    return undefined;
  }

  /** What the harness read of a folder of the inventory: its number of source files, and the routes they declare. */
  private facts(folder: string): { readonly files: number; readonly routes: readonly string[] } {
    // The inventory gives these facts of each folder it lists.
    return this.inventory.facts.get(folder) as { files: number; routes: readonly string[] };
  }

  /** The name of a tool of the code of the source. */
  private tool(action: string): string {
    return scopedToolName(this.sourceId, action);
  }
}
