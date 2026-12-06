import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import preview from "../.storybook/preview.tsx";

setProjectAnnotations(preview);

/** The modules of stories of the catalogue, by the name of their file. */
const MODULES = import.meta.glob<Record<string, unknown>>("../stories/*.stories.tsx", { eager: true });

/** A story of the catalogue, ready to render. */
export interface CatalogueStory {
  /** Its file and its name, such as `button / Primary`. */
  readonly name: string;
  /** Its identifier in the catalogue, such as `components-button--primary`. */
  readonly id: string;
  /** Its markup, as the server renders it. */
  readonly html: string;
}

/** Every story of the catalogue, rendered. */
export const STORIES: readonly CatalogueStory[] = Object.entries(MODULES).flatMap(([file, module]) => {
  const composed = composeStories(module as Parameters<typeof composeStories>[0]) as Record<string, { (): ReactNode; id: string; storyName?: string }>;
  const stem = file.replace(/^.*\/(.*)\.stories\.tsx$/, "$1");
  return Object.entries(composed).map(([key, Story]) => ({ name: `${stem} / ${key}`, id: Story.id, html: renderToStaticMarkup(<Story />) }));
});

/**
 * The markup of one story.
 *
 * @param name - Its file and its name, such as `button / Primary`.
 * @returns Its markup.
 * @throws When the catalogue has no such story.
 */
export function storyHtml(name: string): string {
  const story = STORIES.find((candidate) => candidate.name === name);
  if (story === undefined) throw new Error(`No story ${name}`);
  return story.html;
}
