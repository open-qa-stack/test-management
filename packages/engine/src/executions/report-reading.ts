import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { capturedIn, executionSteps, executionViews, type QaBlock, type ReportReading } from "@open-qa-stack/domain";

/** The folder, beside the report of a run, that the captures its report held are written to. */
const CAPTURES_FOLDER = "captures";

/** The extension of a file of each type of capture; another type is written without one. */
const EXTENSIONS: Readonly<Record<string, string>> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

/** What a report is read with. */
export interface ReportSource {
  /** Absolute path of the test repository. */
  readonly repository: string;
  /** The report, relative to the test repository. */
  readonly report: string;
  /** Its text, the JSON of the Playwright reporter. */
  readonly json: string;
  /** The blocks of the repository, whose steps are told. */
  readonly blocks: readonly QaBlock[];
}

/**
 * Reads what the report of an execution tells, once, when the execution is kept: how its steps ended, and its tests in
 * steps. The captures of steps the report holds itself are written to files beside it, in `captures/<rank of the
 * test>/<name>`, so that what is kept of them is a file, not its bytes.
 *
 * @param source - The test repository, the report and its text, and the blocks.
 * @returns How each step ended, and each test in steps with its captures in files; nothing for a report that cannot be read.
 * @throws When a capture cannot be written.
 */
export async function readReport({ repository, report, json, blocks }: ReportSource): Promise<ReportReading> {
  const { views, held } = executionViews(json, blocks);
  const folder = join(repository, dirname(report), CAPTURES_FOLDER);
  const files = views.map(() => new Map<string, string>());
  for (const { test, name, contentType, body } of held) {
    const file = join(folder, String(test), `${name}${EXTENSIONS[contentType] ?? ""}`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(body, "base64"));
    files[test]!.set(name, file);
  }
  return { steps: executionSteps(json), views: views.map(({ file, view }, rank) => ({ file, view: capturedIn(view, files[rank]!) })) };
}
