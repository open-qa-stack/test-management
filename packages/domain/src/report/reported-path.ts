import { posix } from "node:path";

/**
 * The path of a test file in the test repository, from its file as the Playwright reporter gives it: relative to
 * the folder the runner looks for tests in, the folder of the applications. A journey, in a folder beside it, is
 * reported as `../journeys/…`.
 *
 * @param appsDir - The folder of the applications, relative to the test repository.
 * @param file - The file, as the report gives it.
 * @returns Its path, relative to the test repository, such as `journeys/shop/orders/pay/pay.spec.ts`.
 */
export function reportedPath(appsDir: string, file: string): string {
  return posix.normalize(posix.join(appsDir, file));
}

/**
 * The file of a test as the Playwright reporter gives it, from its path in the test repository: what
 * {@link reportedPath} gives back.
 *
 * @param appsDir - The folder of the applications, relative to the test repository.
 * @param path - The path of the file, relative to the test repository.
 * @returns The file, relative to the folder of the applications.
 */
export function reportedFile(appsDir: string, path: string): string {
  return posix.relative(appsDir, path);
}
