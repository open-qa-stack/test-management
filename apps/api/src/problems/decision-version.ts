import { BadRequestException } from "@nestjs/common";
import { readVersionOf } from "@open-qa-stack/domain";

/**
 * The version a decision of a test to review, or a move of a defect, was made from, when it gives one.
 *
 * @param body - The body of the request, or the query that holds `version`.
 * @returns The version; `undefined` when none is given.
 * @throws BadRequestException for a version that is no whole number from 0.
 */
export function versionOf(body: unknown): number | undefined {
  const version = readVersionOf(body);
  if (typeof version === "string") throw new BadRequestException(version);
  return version;
}
