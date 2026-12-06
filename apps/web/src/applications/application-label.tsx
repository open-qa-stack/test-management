import type { ReactNode } from "react";
import { CategoryLabel } from "@open-qa-stack/ui";
import { applicationCategory, applicationName } from "./application-names.ts";

/**
 * The name of an application on a line of a list, led by a square of its colour.
 *
 * @param props - The identifier of the application.
 * @returns The label.
 */
export function ApplicationLabel({ id }: { readonly id: string }): ReactNode {
  return <CategoryLabel category={applicationCategory(id)}>{applicationName(id)}</CategoryLabel>;
}
