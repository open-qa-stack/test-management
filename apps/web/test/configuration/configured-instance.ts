import type {
  CharterRuleView,
  AgentPrompt,
  ConfigError,
  ConfigurationView,
  OqasConfig,
  Problem,
  ProblemCode,
  RevisionChange,
  RevisionSummary,
} from "@open-qa-stack/domain/sessions";
import type { Api, ApiAnswer } from "../built-console.ts";
import { PlayedInstance } from "../played-instance.ts";
import { REVISIONS, VIEW } from "./configuration-fixture.ts";

/** The rules of the default charter the instance gives: two, as the harness writes them. */
export const CHARTER_RULES = [
  {
    id: "PW-WAIT-01",
    statement: "Wait on what the page shows, never a fixed time.",
    rationale: "A fixed wait is either too short or too long.",
    source: "https://playwright.dev/docs/actionability",
  },
  {
    id: "PW-SHOT-01",
    statement: "End each step with a screenshot.",
    rationale: "The person reads a test step by step.",
    source: "https://playwright.dev/docs/screenshots",
  },
];

/** The error the played instance finds in a configuration whose model has no name. */
export const UNNAMED_MODEL: ConfigError = { kind: "structure", path: "/model/model", rule: "empty-value", message: "Expected a non-empty value." };

/** An answer of the API that carries a JSON body. */
const json = (body: unknown, status = 200): ApiAnswer => ({ status, body: JSON.stringify(body) });

/** A problem, as the API answers one. */
function problem(code: ProblemCode, status: number, errors: readonly ConfigError[] = []): ApiAnswer {
  const body: Problem = {
    type: `/problems/${code}`,
    title: "A problem",
    status,
    detail: "The API says what went wrong.",
    code,
    ...(errors.length === 0 ? {} : { errors }),
  };
  return { status, contentType: "application/problem+json", body: JSON.stringify(body) };
}

/** The prompt of the writer as the code of the instance writes it. */
export const WRITER_PROMPT: AgentPrompt = {
  agent: "writer",
  template: "Write with {{run_tool}}, then {{propose_tool}}.",
  variables: ["run_tool", "propose_tool"],
  digest: "b".repeat(64),
};

/** The errors the played instance finds in a configuration: one, when its model has no name. */
const errorsOf = (document: OqasConfig): ConfigError[] => (document.model.model === undefined ? [UNNAMED_MODEL] : []);

/**
 * The API of an instance whose configuration a test changes as it goes, beside the sessions of a played instance:
 * it checks a draft, takes a change, which the file then differs from, and takes or writes the file.
 */
export class ConfiguredInstance {
  /** The sessions of the instance. */
  public readonly played = new PlayedInstance();
  /** The configuration as the API tells it now. */
  public view: ConfigurationView = VIEW;
  /** The revisions, the latest first. */
  public revisions: readonly RevisionSummary[] = REVISIONS;
  /** Whether the file differs from the revision in force. */
  public fileChanged = false;
  /** The changes the API took, in order. */
  public readonly saved: RevisionChange[] = [];
  /** The values the API saved for the variables of the configuration, by name. */
  public readonly values = new Map<string, string>();
  /** The prompts of the agents the API gives; none when it cannot read them. */
  public prompts: readonly AgentPrompt[] | undefined = [WRITER_PROMPT];
  /** The rules of the default charter the API gives; none when it cannot read them. */
  public rules: readonly CharterRuleView[] | undefined = CHARTER_RULES;

  /** Records a revision of an origin, which becomes the one in force. */
  #record(document: OqasConfig, origin: RevisionSummary["origin"]): ConfigurationView {
    // A change saved writes no file, which then differs from it; a file taken holds it.
    const summary: RevisionSummary = {
      number: (this.revisions[0]?.number ?? 0) + 1,
      recordedAt: "2026-11-18T10:00:00.000Z",
      origin,
      fileDigest: `d${this.revisions.length}`,
    };
    this.revisions = [summary, ...this.revisions];
    this.fileChanged = origin !== "file";
    this.view = { revision: { ...summary, document }, file: this.fileChanged ? "changed" : "in_step" };
    return this.view;
  }

  /** What the API answers. */
  public readonly api: Api = (request) => {
    const { path, method, body } = request;
    // A test repository that is no git repository yet, which the setting up makes one.
    if (path === "/api/repository") return json({ folder: "/work/shop-tests", git: "none", playwright: false });
    // One test of the shop, which passed last: the list of the applications tells it.
    if (path === "/api/tests") return json({ items: [{ path: "shop.spec.ts", title: "Shop opens", applications: ["shop"], tags: [], steps: [] }] });
    if (path === "/api/tests/verdicts") return json({ items: [{ path: "shop.spec.ts", title: "Shop opens", verdict: "passed" }] });
    if (path === "/api/repository/sync") return json({ runs: 0, executions: 2, blocks: 5, tests: 1 });
    if (path === "/api/repository/preparation") return json({ created: ["playwright.config.ts"], kept: [], committed: true });
    // Every address answers 200, but one that names a refused port.
    if (path === "/api/configuration/address-check") {
      const { address } = JSON.parse(body!) as { address: string };
      return json(address.includes(":1/") ? { state: "refused", url: address } : { state: "answers", url: address, status: 200 });
    }
    // A session maps the knowledge already: none other opens.
    if (path === "/api/knowledge/mapping" && method === "POST") return json({ state: "busy", session: { id: "mapping", state: "running", purpose: "map" } });
    // Every source answers, and holds three items.
    if (path === "/api/knowledge/check") return json({ state: "ok", items: 3 });
    // The key of the model of the fixtures, which the person types: saved once typed, missing before.
    if (path === "/api/secrets")
      return json({
        secrets: [{ name: "MODEL_KEY", kind: "model_key", paths: ["/model/apiKeyEnv"], source: this.values.has("MODEL_KEY") ? "saved" : "missing" }],
      });
    if (path.startsWith("/api/secrets/")) {
      this.values.set(decodeURIComponent(path.slice("/api/secrets/".length)), (JSON.parse(body!) as { value: string }).value);
      return { status: 204, body: "" };
    }
    if (!path.startsWith("/api/configuration")) return this.played.api(request);
    if (path === "/api/configuration") return json({ ...this.view, file: this.fileChanged ? "changed" : this.view.file });
    if (path === "/api/configuration/agents") return this.prompts === undefined ? problem("error", 500) : json({ items: this.prompts });
    if (path === "/api/configuration/charter") return this.rules === undefined ? problem("error", 500) : json({ items: this.rules });
    if (path === "/api/configuration/revisions" && method === "GET") return json({ items: this.revisions });
    if (path === "/api/configuration/validation") return json({ errors: errorsOf(JSON.parse(body!) as OqasConfig) });
    if (path === "/api/configuration/model-connection")
      return json({ state: "connected", models: [{ id: "saved-model", name: "saved-model", reasoningEfforts: [] }] });
    if (path === "/api/configuration/synchronisation") return json(this.#record(this.view.revision!.document, "file"));
    if (path === "/api/configuration/file") {
      this.fileChanged = false;
      this.view = { ...this.view, file: "in_step" };
      return json(this.view);
    }
    const change = JSON.parse(body!) as RevisionChange;
    if (change.basedOn !== (this.view.revision?.number ?? 0)) return problem("stale_revision", 409);
    const errors = errorsOf(change.document);
    if (errors.length > 0) return problem("invalid_configuration", 422, errors);
    this.saved.push(change);
    return json(this.#record(change.document, "console"), 201);
  };
}
