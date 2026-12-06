import type { ReactNode } from "react";
import { Monogram } from "@open-qa-stack/ui";
import { applicationCategory, applicationName } from "./application-names.ts";

/**
 * The picture of an application: the shape of the mark, flat in the colour of its category, with its initials; the
 * name beside it names it to a screen reader.
 *
 * @param props - The identifier of the application, and its size.
 * @returns The picture.
 */
export function ApplicationMark({ id, size = "md" }: { readonly id: string; readonly size?: "sm" | "md" | "lg" }): ReactNode {
  return <Monogram kind="application" category={applicationCategory(id)} name={applicationName(id)} size={size} decorative />;
}
