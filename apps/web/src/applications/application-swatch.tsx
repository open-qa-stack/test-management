import type { ReactNode } from "react";
import { Swatch } from "@open-qa-stack/ui";
import { applicationCategory, applicationName } from "./application-names.ts";

/**
 * The name of an application led by a square of its colour, where its picture would weigh too much: in a tree,
 * over a heading, among the facts of a test.
 *
 * @param props - The identifier of the application, and whether its name follows the square.
 * @returns The swatch.
 */
export function ApplicationSwatch({ id, named = true }: { readonly id: string; readonly named?: boolean }): ReactNode {
  return <Swatch category={applicationCategory(id)}>{named ? applicationName(id) : undefined}</Swatch>;
}
