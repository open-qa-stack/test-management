import type { Block, BlockCatalog } from "@open-qa-stack/domain/sessions";

/** A block that asks a quote, used by tests and a journey, which passed last. */
export const REQUEST_QUOTE: Block = {
  id: "0b6f4c1e-8a7d-4a43-9b0e-2f1d7c5e9a10",
  application: "customer-self-service",
  name: "requestQuote",
  title: "Request a quote",
  signature: '(page: Page, type: "car" | "home") => Promise<string>',
  inputs: [{ name: "type", type: '"car" | "home"', parameter: 1 }],
  output: "string",
  description: "Fills the form of a quote and sends it.",
  steps: ["Open the form", "Choose the type", "Send it"],
  path: "apps/customer-self-service/blocks/quotes.ts",
  code: 'export function requestQuote(page: Page, type: "car" | "home") {\n  return test.step("Request a quote", async () => type);\n}',
  usedBy: {
    tests: [
      "apps/customer-self-service/tests/quotes/a.spec.ts",
      "apps/customer-self-service/tests/quotes/b.spec.ts",
      "apps/customer-self-service/tests/quotes/c.spec.ts",
    ],
    journeys: ["journeys/quote-to-policy.spec.ts"],
  },
  state: { result: "passed", execution: "e1", ranAt: "2026-11-26T09:00:00.000Z" },
};

/** A block of another application, which takes nothing, gives nothing back, and failed last. */
export const OPEN_POLICY: Block = {
  application: "policy-management",
  name: "openPolicy",
  title: "Open a policy",
  signature: "(page: Page) => Promise<void>",
  inputs: [],
  path: "apps/policy-management/blocks/policies.ts",
  code: 'export const openPolicy = (page: Page) => test.step("Open a policy", async () => {});',
  usedBy: { tests: [], journeys: [] },
  state: { result: "failed", execution: "e1", ranAt: "2026-11-26T09:00:00.000Z" },
};

/** A block never run, used by a single test. */
export const SIGN_IN: Block = {
  application: "customer-self-service",
  name: "signIn",
  title: "Sign in",
  signature: "(page: Page, email: string) => Promise<void>",
  inputs: [{ name: "email", type: "string", parameter: 1 }],
  path: "apps/customer-self-service/blocks/session.ts",
  code: 'export const signIn = (page: Page, email: string) => test.step("Sign in", async () => {});',
  usedBy: { tests: ["apps/customer-self-service/tests/session/sign-in.spec.ts"], journeys: [] },
};

/** The catalogue of the blocks, with what it keeps apart. */
export const CATALOG: BlockCatalog = {
  items: [REQUEST_QUOTE, OPEN_POLICY, SIGN_IN],
  anomalies: [
    { kind: "not_a_step", path: "apps/policy-management/blocks/policies.ts", name: "helper" },
    { kind: "unreadable", path: "apps/policy-management/blocks/broken.ts" },
  ],
  journeys: [],
  readAt: "2026-11-26T09:30:00.000Z",
};
