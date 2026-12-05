import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "vitest";

/** The folder of the code of the console. */
const SOURCES = join(import.meta.dirname, "..", "src");

/**
 * The files that use the tint of the agents, each with what of an agent it marks: an agent, its work under way, or what it
 * wrote and no person reviewed yet. No other file may use it.
 */
const ALLOWED: Readonly<Record<string, string>> = {
  "ui/badge.tsx": "the tone a badge takes for what comes from an agent",
  "ui/ui.css": "the colours of that badge",
  "tokens.css": "the colours of the tint",
  "agent/agents.ts": "the agents that map and that plan",
  "agent/agent-home-screen.tsx": "the tests the agents wrote, waiting for a review",
  "agent/agent-home.css": "the way to the tests the agents wrote",
  "agent/verdict-card.tsx": "a verdict an agent that reviews gave",
  "blocks/blocks-screen.tsx": "a block an agent proposed, waiting for a review",
  "campaigns/campaign-blockers.tsx": "the qualification of a failure the analyst read",
  "knowledge/knowledge-screen.tsx": "a source an agent maps now",
  "memory/memory-screen.tsx": "what an agent noted",
  "review/review-card.tsx": "a test an agent wrote",
  "shell/navigation.ts": "the count of the tests the agents wrote, waiting for a review",
  "shell/shell.css": "that count, in the menu and in the tabs",
  "tests/failure-reading-note.tsx": "what the analyst read of a failure",
};

/** Every file of code of the console, by its path from the folder of the code. */
function filesOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesOf(join(folder, entry.name)) : /\.(tsx?|css)$/.test(entry.name) ? [relative(SOURCES, join(folder, entry.name))] : [],
  );
}

describe("the tint of the agents", () => {
  it("marks only an agent, its work under way, or what it wrote, in the files that say so", () => {
    const tinted = filesOf(SOURCES).filter((file) => /"ai"|tone="ai"|var\(--ai|--ai:/.test(readFileSync(join(SOURCES, file), "utf8")));
    assert.deepEqual(tinted.toSorted(), Object.keys(ALLOWED).toSorted());
  });
});
