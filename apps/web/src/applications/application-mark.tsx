import type { ReactNode } from "react";
import { Monogram } from "@open-qa-stack/ui";
import { applicationCategory, applicationName } from "./application-names.ts";

/**
 * The picture of an application: the shape of the mark, flat in the colour of its category, with its initials; the
 * name beside it names it to a screen reader. A light at its corner tells whether its tests pass.
 *
 * @param props - The identifier of the application, its size and its light.
 * @returns The picture.
 */
export function ApplicationMark({
  id,
  size = "md",
  light,
}: {
  readonly id: string;
  readonly size?: "sm" | "md" | "lg";
  /** Whether its tests pass, at its corner; none until they ran. */
  readonly light?: "ok" | "ko";
}): ReactNode {
  return (
    <Monogram
      kind="application"
      category={applicationCategory(id)}
      name={applicationName(id)}
      size={size}
      decorative
      {...(light === undefined ? {} : { light })}
    />
  );
}
