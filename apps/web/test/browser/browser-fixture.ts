import type { Recording, SharedBrowser } from "@open-qa-stack/domain/sessions";
import type { BrowsableApplication } from "../../src/browser/browser-paths.ts";

/** The applications a browser opens on: one with two environments and a test account. */
export const APPLICATIONS: readonly BrowsableApplication[] = [{ id: "shop", name: "Shop", environments: ["local", "staging"], accounts: ["agent"] }];

/** A browser open on the shop, recording. */
export const BROWSER: SharedBrowser = {
  id: "b-1",
  application: "shop",
  environment: "local",
  page: { url: "http://localhost:3000/quotes", title: "Quotes" },
  openedAt: "2026-12-05T01:00:00.000Z",
  recording: { id: "r-1", startedAt: "2026-12-05T01:01:00.000Z" },
};

const { recording: _recording, ...idle } = BROWSER;

/** The same browser, recording nothing. */
export const IDLE: SharedBrowser = idle;

/** A recording of two steps. */
export const RECORDING: Recording = {
  id: "r-1",
  application: "shop",
  environment: "local",
  startedAt: "2026-12-05T01:01:00.000Z",
  stoppedAt: "2026-12-05T01:03:00.000Z",
  steps: [
    {
      number: 1,
      kind: "open",
      at: "2026-12-05T01:01:00.000Z",
      page: { url: "http://localhost:3000/quotes", title: "Quotes" },
      code: 'await page.goto("/quotes");',
    },
    {
      number: 2,
      kind: "click",
      at: "2026-12-05T01:02:00.000Z",
      page: { url: "http://localhost:3000/quotes", title: "" },
      locator: 'page.getByRole("button", { name: "Ask", exact: true })',
      code: 'await page.getByRole("button", { name: "Ask", exact: true }).click();',
    },
  ],
};
