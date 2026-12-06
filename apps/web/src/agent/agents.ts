import type { Speaker } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";

/**
 * The family of a speaker, which gives its picture its hue: the agents that receive and map, the one that plans, the
 * one that writes, those that review, the harness, and the person.
 */
export type Family = "intake" | "planner" | "writer" | "reviewer" | "harness" | "person";

/** How the console shows who speaks: a name, a role, and the family its picture takes its hue from. */
export interface Identity {
  /** The name shown beside what it says. */
  readonly name: string;
  /** What it is there for, in a few words. */
  readonly role: string;
  /** The family its picture takes its hue from. */
  readonly family: Family;
}

/** The family of everyone a session shows. */
const FAMILIES: Readonly<Record<Speaker, Family>> = {
  user: "person",
  receptionist: "intake",
  cartographer: "intake",
  planner: "planner",
  writer: "writer",
  plan_reviewer: "reviewer",
  coherence_reviewer: "reviewer",
  code_reviewer: "reviewer",
  harness: "harness",
};

/**
 * Tells who speaks in a session.
 *
 * @param speaker - The person, an agent or the harness.
 * @returns Its identity, its name and its role in the language of the console.
 */
export function identityOf(speaker: Speaker): Identity {
  return { name: t(`speakers.${speaker}.name`), role: t(`speakers.${speaker}.role`), family: FAMILIES[speaker] };
}

/** Everyone but the person, in the order they come into a session. */
export const AGENTS: readonly Speaker[] = [
  "receptionist",
  "cartographer",
  "planner",
  "plan_reviewer",
  "writer",
  "coherence_reviewer",
  "code_reviewer",
  "harness",
];
