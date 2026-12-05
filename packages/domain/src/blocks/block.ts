import type { BlockRequirement } from "./block-requirements.ts";
import type { Journey } from "./journey.ts";

/** A value a block takes, beside the page, the context or the client it acts with. */
export interface BlockInput {
  /** Its name: that of a parameter, or of a property of a parameter the block destructures. */
  readonly name: string;
  /** Its type, as the compiler writes it, such as `"car" | "home"`. */
  readonly type: string;
  /** The place of the parameter it is, or that it is a property of, from 0, those the block acts with counted. */
  readonly parameter: number;
  /** Whether it is a property of a parameter the block destructures. */
  readonly destructured?: true;
}

/** The files of tests that import a block, by their paths. */
export interface BlockUse {
  /** The tests of the applications. */
  readonly tests: readonly string[];
  /** The journeys across applications. */
  readonly journeys: readonly string[];
}

/** How a block last ended: that of its step in the latest execution that ran it. */
export interface BlockState {
  /** `failed` when its step failed in a test of that execution, `passed` otherwise. */
  readonly result: "passed" | "failed";
  /** The identifier of that execution. */
  readonly execution: string;
  /** When it ran, as an ISO 8601 date. */
  readonly ranAt: string;
}

/**
 * A block of the test repository: a business action a test composes with others, written as an exported function of
 * the blocks folder of an application whose body returns its step, `test.step`.
 */
export interface Block {
  /**
   * Its identifier, the UUID of the tag `@oqas-id <uuid>` of its documentation comment, which stays with it when its
   * name, its title or its file change; none for a block never given one, or whose identifier another block bears.
   */
  readonly id?: string;
  /** The application whose folder holds it. */
  readonly application: string;
  /** The name it is exported under, such as `requestQuote`. */
  readonly name: string;
  /** The title of its step, as reports give it, such as `Request a quote`. */
  readonly title: string;
  /** How a test calls it, every parameter with its type, such as `(page: Page, type: "car" | "home") => Promise<string>`. */
  readonly signature: string;
  /** What it takes, in order. */
  readonly inputs: readonly BlockInput[];
  /** The type of what it gives back once its step is over; none for a block that gives nothing back. */
  readonly output?: string;
  /** What it does, as its documentation comment says; none without one. */
  readonly description?: string;
  /** The titles of the steps its step calls, in the order of its code, without those they call in turn; none for a step that calls none. */
  readonly steps?: readonly string[];
  /** The path of its file, relative to the root of the test repository. */
  readonly path: string;
  /** Its code, as its file writes it, from its declaration to its end, without its documentation comment. */
  readonly code: string;
  /** The tests and the journeys that import it. */
  readonly usedBy: BlockUse;
  /** The blocks it needs before it, whose outputs the tests and the journeys that call it give to its inputs; none for a block given none. */
  readonly requires?: readonly BlockRequirement[];
  /** How it last ended; none for a block no execution kept ran, or whose title another block bears. */
  readonly state?: BlockState;
}

/**
 * What the catalogue keeps apart from the blocks: a function of a blocks folder that does not return its step, two
 * blocks of one title, which results could not tell apart, two blocks of one identifier, such as a block copied whole, a
 * block file that imports a file of tests, or one that cannot be read.
 */
export type BlockAnomaly =
  | { readonly kind: "not_a_step"; readonly path: string; readonly name: string }
  | { readonly kind: "duplicate_title"; readonly path: string; readonly name: string; readonly title: string }
  | { readonly kind: "duplicate_id"; readonly path: string; readonly name: string; readonly id: string }
  | { readonly kind: "imports_test"; readonly path: string; readonly imported: string }
  | { readonly kind: "unreadable"; readonly path: string };

/** The blocks of the test repository, as `GET /blocks` answers, with what keeps some of them apart, and the journeys that chain them. */
export interface BlockCatalog {
  readonly items: readonly Block[];
  readonly anomalies: readonly BlockAnomaly[];
  /** The journeys across applications, in the order of their paths, each as its code chains the blocks. */
  readonly journeys: readonly Journey[];
  /** When its files were read, as an ISO 8601 date; none for a catalogue not yet kept. */
  readonly readAt?: string;
}

/** A function a file of a blocks folder exports, as the compiler reads it. */
export interface ExportedFunction {
  readonly name: string;
  /** The UUID of the tag `@oqas-id <uuid>` of its documentation comment; none without one. */
  readonly id?: string;
  /** The title of the step its body returns; none when its body returns no `test.step` with a written title. */
  readonly title?: string;
  /** Every parameter with its type, then what it gives back, such as `(page: Page, id: number) => Promise<string>`. */
  readonly signature: string;
  readonly inputs: readonly BlockInput[];
  /** The type of what it gives back, its promise unwrapped; none for `void`. */
  readonly output?: string;
  readonly description?: string;
  /** The titles of the steps the step its body returns calls, in order, without those they call in turn; none for a step that calls none. */
  readonly steps?: readonly string[];
  /** Its code, from its declaration to its end, without its documentation comment: that of the variable it is given to, for an arrow function. */
  readonly code: string;
}

/** A file of a blocks folder, as the compiler reads it. */
export interface BlockFile {
  /** Its path, relative to the root of the test repository. */
  readonly path: string;
  /** The application whose folder holds it. */
  readonly application: string;
  /** The functions it exports, in the order of the file; none for a file that cannot be read. */
  readonly functions: readonly ExportedFunction[];
  /** What it imports, as its declarations write it, such as `../tests/quote.spec.ts`. */
  readonly imports: readonly string[];
  /** Whether a syntax error keeps it from being read. */
  readonly unreadable?: boolean;
}

/** A file of tests, as the compiler reads it: what it imports. */
export interface ImportingFile {
  /** Its path, relative to the root of the test repository. */
  readonly path: string;
  /** A test of an application, or a journey across applications. */
  readonly kind: "test" | "journey";
  /** What it imports, as its declarations write it, such as `./blocks/quote.ts`. */
  readonly imports: readonly string[];
}
