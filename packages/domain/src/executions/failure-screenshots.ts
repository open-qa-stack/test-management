import { reportEntries } from "../report/json-report.ts";
import { reportedPath } from "../report/reported-path.ts";
import type { ExecutionResult } from "./execution.ts";

/** The screenshot the runner took of a failed test, as it ended: the test named as an execution names it, and the image. */
export interface FailureScreenshot extends Pick<ExecutionResult, "path" | "title" | "project"> {
  /** Where the runner wrote the PNG image, as its report gives it: an absolute path, until the next run clears it. */
  readonly screenshot: string;
}

/**
 * The screenshots the runner took of the failed tests of a report, when the configuration asks for one on failure.
 *
 * @param json - The text of the JSON of the Playwright reporter after a run.
 * @param appsDir - The folder of the applications, relative to the test repository, which the runner looks for tests in.
 * @returns For each failed test whose last attempt attached a PNG image named `screenshot` in a file, that file, in the
 * order of the report; none when the text is not such a report.
 */
export function failureScreenshots(json: string, appsDir: string): FailureScreenshot[] {
  return (reportEntries(json) ?? []).flatMap(({ file, title, test }) => {
    if (test.status !== "unexpected") return [];
    const image = test.results.at(-1)?.attachments?.findLast((attachment) => attachment.name === "screenshot" && attachment.contentType === "image/png");
    return image?.path === undefined ? [] : [{ path: reportedPath(appsDir, file), title, project: test.projectName, screenshot: image.path }];
  });
}
