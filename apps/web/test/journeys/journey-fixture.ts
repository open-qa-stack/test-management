import type { JourneyReading } from "@open-qa-stack/domain/sessions";

/** The path of the journey of the quote to the policy. */
export const JOURNEY_PATH = "journeys/customer-self-service/quotes/quote-to-policy.spec.ts";

/** A journey across three applications whose second relay failed in its latest passage. */
export const JOURNEY: JourneyReading = {
  path: JOURNEY_PATH,
  chain: [
    {
      kind: "block",
      number: 1,
      application: "customer-self-service",
      name: "signIn",
      title: "Sign in",
      path: "apps/customer-self-service/blocks/session.ts",
      inputs: [{ name: "customer", source: { data: "customers.max" } }],
      outputs: [],
      passage: { state: "passed", duration: 1200 },
    },
    {
      kind: "block",
      number: 2,
      application: "customer-self-service",
      name: "requestQuote",
      title: "Request a quote",
      path: "apps/customer-self-service/blocks/quotes.ts",
      inputs: [{ name: "type", source: { value: '"home"' } }],
      outputs: ["quoteRequestId"],
      passage: { state: "passed", duration: 4100 },
    },
    { kind: "relay", from: "customer-self-service", to: "policy-management", after: 2, passage: { state: "passed", duration: 900 } },
    {
      kind: "block",
      number: 3,
      application: "policy-management",
      name: "answerQuote",
      title: "Answer a quote",
      path: "apps/policy-management/blocks/quotes.ts",
      inputs: [{ name: "quoteRequestId", source: { block: 2, data: "quoteRequestId" } }],
      outputs: [],
      passage: { state: "passed", duration: 3600 },
    },
    { kind: "relay", from: "policy-management", to: "customer-self-service", after: 3, passage: { state: "failed", duration: 30000 } },
    {
      kind: "block",
      number: 4,
      application: "customer-self-service",
      name: "acceptQuote",
      title: "Accept a quote",
      path: "apps/customer-self-service/blocks/quotes.ts",
      inputs: [{ name: "quoteRequestId", source: { block: 2, data: "quoteRequestId" } }],
      outputs: ["policyId"],
      passage: { state: "not_run" },
    },
  ],
  passage: { execution: "e-journey", ranAt: "2026-12-05T03:21:00.000Z", environment: "local", status: "unexpected" },
  applications: [
    {
      id: "customer-self-service",
      name: "Customer Self-Service",
      addresses: [
        { environment: "local", url: "http://localhost:3000" },
        { environment: "staging", url: "https://staging.example.com" },
      ],
    },
    { id: "policy-management", name: "Policy Management", addresses: [{ environment: "local", url: "http://localhost:3010" }] },
    { id: "customer-management", name: "Customer Management", addresses: [] },
  ],
  data: [
    { name: "customers.max", readers: [1] },
    { name: "quoteRequestId", producer: 2, readers: [3, 4] },
  ],
};

/** The journey before any execution ran it. */
export const { passage: _passage, ...NEVER_RUN } = JOURNEY;
