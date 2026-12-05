import type { ReportedStatus } from "../test/reported-test.ts";
import type { RelayLink } from "./relay-title.ts";

/** An expression as the code writes it, with the identifier it starts with, its root, when it starts with one. */
export interface WrittenExpression {
  readonly expression: string;
  /** Such as `customers` for `customers.max.id`; none for a value written in place, such as `"car"`. */
  readonly root?: string;
}

/** An argument of a call, as the code writes it: an object written in place, by its properties, or another expression. */
export type CalledArgument = { readonly properties: readonly (WrittenExpression & { readonly key: string })[] } | WrittenExpression;

/** A call of a function a journey imports by name, as its code writes it. */
export interface ImportedCall {
  readonly kind: "call";
  /** The module it is imported from, as the import writes it, such as `../../apps/shop/blocks/quote.ts`. */
  readonly module: string;
  /** The name the module exports it under. */
  readonly name: string;
  /** Its arguments, in order. */
  readonly arguments: readonly CalledArgument[];
  /** The names what it gives back is bound to, in order: a variable, or each one an object pattern destructures; none when it is not bound. */
  readonly outputs: readonly string[];
}

/** A step of a journey that checks a relay, as its title names it. */
export type RelayStep = RelayLink & { readonly kind: "relay" };

/** What the code of a journey does, in the order of its text: the calls of the functions it imports by name, and its relays. */
export type JourneyCode = readonly (ImportedCall | RelayStep)[];

/** Where the value an input of a block is given comes from. */
export type InputSource =
  /** What a block before gives back, and the name it is bound to. */
  | { readonly block: number; readonly data: string }
  /** An object of the data of the test, by the code that names it, such as `customers.max`. */
  | { readonly data: string }
  /** A value written in place, such as `"car"`. */
  | { readonly value: string };

/** A block a journey calls, numbered from 1 in the order of the calls. */
export interface ChainedBlock {
  readonly kind: "block";
  readonly number: number;
  readonly application: string;
  readonly name: string;
  readonly title: string;
  /** The path of its file, relative to the root of the test repository. */
  readonly path: string;
  /** Its inputs the call gives, each with where its value comes from. */
  readonly inputs: readonly { readonly name: string; readonly source: InputSource }[];
  /** The names what it gives back is bound to. */
  readonly outputs: readonly string[];
}

/** A relay between two blocks of a journey, after the block before it: 0 before the first. */
export type ChainedRelay = RelayLink & { readonly kind: "relay"; readonly after: number };

/** A data a journey passes on: from a block to those after it, or from the data of the test. */
export interface JourneyData {
  readonly name: string;
  /** The block that gives it back; none for an object of the data of the test. */
  readonly producer?: number;
  /** The blocks given it, in order. */
  readonly readers: readonly number[];
}

/** A journey across applications as its code chains its blocks, read without running it. */
export interface Journey {
  /** The path of its file, relative to the root of the test repository. */
  readonly path: string;
  /** Its blocks and its relays, in the order of its code; none for a file that cannot be read. */
  readonly chain: readonly (ChainedBlock | ChainedRelay)[];
  /** The applications it goes through, in the order it first reaches them: those of its blocks and of its relays. */
  readonly applications: readonly string[];
  /** What it passes on, in the order of its code. */
  readonly data: readonly JourneyData[];
  /** Whether a syntax error keeps it from being read. */
  readonly unreadable?: boolean;
}

/** How a block or a relay of a journey ended in a passage: passed, failed, or not run, after one that failed. */
export interface LinkPassage {
  readonly state: "passed" | "failed" | "not_run";
  /** How long its step took, in milliseconds; none for one not run. */
  readonly duration?: number;
}

/** A block or a relay of a journey, with how it ended in the latest passage; none before a first passage. */
export type PassedLink = (ChainedBlock | ChainedRelay) & { readonly passage?: LinkPassage };

/** An application a journey goes through, with the address of each of its environments: that of its interface, or of its first API. */
export interface CrossedApplication {
  readonly id: string;
  /** Its name, as the configuration gives it; its identifier for an application the configuration does not hold. */
  readonly name: string;
  readonly addresses: readonly { readonly environment: string; readonly url: string }[];
}

/** A journey across applications as `GET /blocks/journey` answers: its chain, how its latest passage went, and the applications it goes through. */
export interface JourneyReading extends Omit<Journey, "chain" | "applications"> {
  readonly chain: readonly PassedLink[];
  /** Its latest passage: the execution, when it ran, against which environment when it is known, and how the test ended; none before a first one. */
  readonly passage?: {
    readonly execution: string;
    readonly ranAt: string;
    readonly environment?: string;
    readonly status: ReportedStatus;
  };
  readonly applications: readonly CrossedApplication[];
}
