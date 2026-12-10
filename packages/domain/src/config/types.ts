import type { AgentsSettings } from "../agent/team-instructions.ts";
/** Version of the configuration file format, independent of the product version. */
export type FormatVersion = 1;

/** What an application exposes: a user interface, an API, or both. */
export type ApplicationType = "web" | "api" | "web-and-api";

/** How a user signs in to an application. */
export type AuthenticationMethod = "none" | "form";

/** A test account, given by the environment variables that hold its credentials. */
export interface Account {
  name: string;
  usernameEnv: string;
  passwordEnv: string;
}

/** How users sign in to an application, and the test accounts to use. */
export interface Authentication {
  method: AuthenticationMethod;
  accounts?: Account[];
}

/**
 * The key an API of an environment asks of every call, given, as a test account is, by the environment variable that
 * holds it: never its value.
 */
export interface ApiKey {
  /** The header that carries it, such as `Authorization`. */
  header: string;
  /** What comes before it in that header, such as `Bearer `; nothing when absent. */
  prefix?: string;
  /** The variable that holds it. */
  valueEnv: string;
}

/** An API of an environment, named so that knowledge sources can refer to it. */
export interface NamedApi {
  name: string;
  baseUrl: string;
  /** The key it asks of every call, if it asks one. */
  key?: ApiKey;
}

/** Where an application runs: its user interface and its APIs. */
export interface Environment {
  name: string;
  uiUrl?: string;
  /** What the agent that explores the user interface may do: change no data, `read-only` when absent, or submit the forms that create or change some. */
  exploration?: "read-only" | "read-write";
  /**
   * What the tests may leave of the data they write there, when no command resets them: `allowed`, anything;
   * `preferably-restored`, the default, what they can put back is put back, else they write on data of their own;
   * `restored`, nothing: each scenario that writes puts back all it changed, its own data too.
   */
  leftData?: LeftData;
  /** What the agents may do there, each allowed when left out: write tests, run them. */
  allow?: EnvironmentAllowance;
  /** The command that resets the data of the application there before each run of the tests, in place of that of the application. */
  resetCommand?: string;
  /** How the person explains that the data of the application are put back there, in their words, in place of that of the application. */
  resetInstructions?: string;
  apis?: NamedApi[];
}

/** What the tests may leave of the data they write in an environment. */
export type LeftData = "allowed" | "preferably-restored" | "restored";

/** What the agents may do in an environment, each allowed when left out. */
export interface EnvironmentAllowance {
  /** Whether tests may be written there. */
  design?: boolean;
  /** Whether tests may be run there. */
  run?: boolean;
}

/** The part of a page that holds an element, such as the row of a table: by role, and a part of its accessible name. */
export interface DesignatedScope {
  role: string;
  name?: string;
}

/**
 * An element of a page as a test finds it: by role and accessible name, by label, by placeholder, by test id, or by text, as the locators
 * the test charter recommends; inside a part of the page when it repeats.
 */
export type DesignatedElement = ({ role: string; name?: string } | { label: string } | { placeholder: string } | { testId: string } | { text: string }) & {
  within?: DesignatedScope;
};

/**
 * What the people of the project forbid the agents in an application: the pages of a path, or an element, or a zone that
 * holds elements, of every page or of those of a path.
 */
export interface ForbiddenArea {
  /** What the people call it, which a refusal names. */
  name: string;
  /** The paths of the pages it covers, where `*` stands for any characters, such as `/admin/*`; every page when absent. */
  page?: string;
  /** The element, or the zone whose elements are all forbidden; the whole page when absent. */
  element?: DesignatedElement;
  /** The one environment it holds in; every one when absent. */
  environment?: string;
}

/** An application under test. */
export interface Application {
  id: string;
  name: string;
  type: ApplicationType;
  authentication: Authentication;
  /** The command that resets its data before each run of the tests, in each environment that gives none of its own. */
  resetCommand?: string;
  /** How the person explains that its data are put back, in their words, in each environment that gives no explanation of its own. */
  resetInstructions?: string;
  environments: Environment[];
  /** What the agents may not do on its pages, nor a test they write. */
  forbidden?: ForbiddenArea[];
}

/** Where a knowledge source belongs: an application, optionally narrowed to one of its environments and APIs. */
export interface Attachment {
  application: string;
  environment?: string;
  api?: string;
}

interface KnowledgeBase {
  id: string;
  /** The applications the source belongs to; none for a source of the whole project. */
  attachments?: Attachment[];
}

/** An OpenAPI contract, served at a URL or stored in the repository: exactly one of the two. */
export type OpenApiKnowledge = KnowledgeBase & { type: "openapi" } & ({ url: string; path?: never } | { path: string; url?: never });

/** A PostgreSQL database, given by the variable that holds its connection string. */
export interface PostgresqlKnowledge extends KnowledgeBase {
  type: "postgresql";
  connectionStringEnv: string;
  /** What the agents may write in it: nothing by default; with `cleanup`, the SQL that removes what a test created, which the harness checks in a transaction rolled back before the test runs it at its end. */
  writes?: "none" | "cleanup";
}

/** Documents of the test repository, such as specifications: one file, or a folder of them. */
export interface DocumentKnowledge extends KnowledgeBase {
  type: "document";
  path: string;
  stored?: never;
}

/** Documents uploaded to the instance, which its database keeps, instead of files of the test repository. */
export interface StoredDocumentKnowledge extends KnowledgeBase {
  type: "document";
  stored: true;
  path?: never;
}

/**
 * Commands the agents may run in a source code folder, from the safest to the riskiest: none, the git
 * history only, or any shell command.
 */
export type SourceCodeCommands = "none" | "git" | "shell";

/** The source code of an application, in a folder of the workstation, possibly outside the test repository. */
export interface SourceCodeKnowledge extends KnowledgeBase {
  type: "source-code";
  path: string;
  commands?: SourceCodeCommands;
}

/** A container engine whose command line reads the logs of a container. */
export type ContainerEngine = "podman" | "docker";

/**
 * The logs of a service: a file of the workstation, or a container read by the command of its engine;
 * exactly one of the two.
 */
export type LogsKnowledge = KnowledgeBase & { type: "logs" } & (
    { path: string; container?: never; engine?: never } | { container: string; engine: ContainerEngine; path?: never }
  );

/** Something the agents may read about the applications. */
export type Knowledge = OpenApiKnowledge | PostgresqlKnowledge | DocumentKnowledge | StoredDocumentKnowledge | SourceCodeKnowledge | LogsKnowledge;

/**
 * The knowledge sources as a run reaches them: the documents an instance keeps are read from the folder the run
 * writes them to, as the documents of the test repository are.
 */
export type ReachableKnowledge = Exclude<Knowledge, StoredDocumentKnowledge>;

/**
 * The knowledge sources a cartography maps into domains: all but logs, which tell what a service did, not
 * what an application holds.
 */
export type MappedKnowledge = Exclude<ReachableKnowledge, LogsKnowledge>;

/** Layout of the test repository; every folder is relative to its root. */
export interface Repository {
  appsDir?: string;
  /** Folder, inside each application folder, holding its tests. */
  testsDir?: string;
  blocksDir?: string;
  journeysDir?: string;
  stateDir?: string;
  knowledgeDir?: string;
}

/** A rule of the default test charter the designer and the reviewer should not apply, with the reason. */
export interface DisabledCharterRule {
  rule: string;
  reason: string;
}

/** A rule the designer and the reviewer apply after the default ones. */
export interface AddedCharterRule {
  id: string;
  statement: string;
  reason: string;
}

/** Changes to the default test charter. */
export interface CharterSettings {
  disable?: DisabledCharterRule[];
  add?: AddedCharterRule[];
}

/** What a model can do besides reading and writing text: `vision`, it reads images. */
export type ModelCapability = "vision";

/** The roles of agents that may each use a model of their own: the one that maps the knowledge, the one that plans and writes the tests, the one that reviews them. */
export type ModelRole = "cartographer" | "designer" | "reviewer";

/** The model of one role, offered by the connection the configuration names for every one: what an expert tunes on that one is not taken over. */
export interface RoleModel {
  model: string;
  capabilities?: ModelCapability[];
  reasoningEffort?: string;
}

/** The roles that have a model of their own; the others use the model of every one. */
export type RoleModels = Partial<Record<ModelRole, RoleModel>>;

/**
 * How a server of models is spoken to: `openai`, an OpenAI-compatible API, behind the gateway of the product; `anthropic`,
 * the native API of Anthropic, which the runtime of the agents calls itself, with its prompt cache.
 */
export type ModelApi = "openai" | "anthropic";

/** A model of a server reached with a provider key: an OpenAI-compatible server, or the API of Anthropic. */
export interface ProviderKeyModel {
  mode: "provider-key";
  provider: ModelApi;
  baseUrl: string;
  model: string;
  apiKeyEnv?: string;
  capabilities?: ModelCapability[];
  reasoningEffort?: string;
  requestTimeoutSeconds?: number;
  roles?: RoleModels;
}

/**
 * A model of GitHub Copilot, reached with the GitHub account the machine that runs the product signed in with,
 * through the GitHub CLI or the Copilot CLI: the file names no key, and the product reads no token.
 */
export interface GitHubModel {
  mode: "github";
  /** The identifier of the model, as Copilot names it. */
  model: string;
  capabilities?: ModelCapability[];
  reasoningEffort?: string;
  roles?: RoleModels;
}

/** Connection to the model: a provider key on an OpenAI-compatible server, or the GitHub account of the machine. */
export type Model = ProviderKeyModel | GitHubModel;

/** The criteria that bound each task of a bounded level, each a positive integer; one at least is given. */
export interface TaskCriteria {
  /** Minutes a task may run. */
  maxMinutes?: number;
  /** Model calls a task may make. */
  maxIterations?: number;
  /** Browser actions a task may take. */
  maxActions?: number;
}

/**
 * How far the agents may go on their own: `autonomous`, with no limit per task, or `bounded` by the
 * criteria of `task`. `guardrailMinutes` is how long, from the start of a run, the tasks of its agents may
 * go on.
 */
export type Autonomy =
  { level: "autonomous"; guardrailMinutes?: number } | { level: "bounded"; task: TaskCriteria; batch?: BatchCriteria; guardrailMinutes?: number };

/** What ends the batch of a run, the rounds of design it makes one after the other; a criterion left out takes its default. */
export interface BatchCriteria {
  /** Tests a batch may write. */
  maxTests?: number;
  /** Rounds in a row that may bring no new test. */
  maxIdleRounds?: number;
}

/** A language the product speaks, as a BCP 47 tag: English or French. */
export type Language = "en" | "fr";

/** The configuration file as written by the user, once it matches the schema. */
export interface OqasConfig {
  $schema?: string;
  formatVersion: FormatVersion;
  /** The language the console, the conversation of the command line and the agents speak to the person in; `en` when absent. */
  language?: Language;
  applications: Application[];
  knowledge: Knowledge[];
  repository?: Repository;
  charter?: CharterSettings;
  cartography?: CartographySettings;
  design?: DesignSettings;
  model: Model;
  /** What the team asks of each agent. */
  agents?: AgentsSettings;
  /** `autonomous` when absent. */
  autonomy?: Autonomy;
}

/** How the sources are mapped. */
export interface CartographySettings {
  /** Most sources mapped at once, each in its own task; one by default. */
  concurrency?: number;
}

/**
 * How the tests of a repository are built: `page-objects`, against the page objects of the screens, given by
 * the fixtures the tests share; `fixtures`, each line on the page, the applications given by those fixtures;
 * `standalone`, each test on its own, importing Playwright itself, nothing written beside it.
 */
export type TestArchitecture = "page-objects" | "fixtures" | "standalone";

/** How the tests are designed. */
export interface DesignSettings {
  /**
   * How the levels asked are designed: `by-level`, one after the other from the base of the pyramid of tests, each with an agent that
   * plans it alone then the agent that writes its tests, and told the tests of the levels below; `single`, all in one plan. `by-level` by default.
   */
  passes?: "by-level" | "single";
  /** Whether the APIs of the applications that have one are tested, in a pass of their own after the screens of each level; `true` by default. */
  apiTests?: boolean;
  /** Whether the tests the repository already has are run before the design, so that those that pass then must pass after it; `true` by default. */
  reference?: boolean;
  /** Whether visual tests are designed, in a pass of their own after the other tests; `true` by default. */
  visualTests?: boolean;
  /** The share of the pixels of a screen that may differ from its reference, from 0 to 1; `0.01` by default. */
  visualTolerance?: number;
  /** How the tests are built; `page-objects` by default. */
  architecture?: TestArchitecture;
  /** Path of the file of the fixtures the tests share, relative to the root of the test repository; `shared/fixtures.ts` in the folder of the applications by default. */
  fixturesFile?: string;
  /** Whether an agent of its own reviews the scenarios of a plan for duplicates; `true` by default. */
  reviewPlan?: boolean;
  /** Whether an agent of its own reviews each test that passed against the scenario of its plan; `true` by default. */
  reviewTests?: boolean;
  /** Whether an agent of its own reviews the quality of the code of each test that passed; `true` by default. */
  reviewCode?: boolean;
  /** The levels of the pyramid of tests a plan is asked for; `smoke`, `functional` and `business` by default. */
  levels?: TestLevel[];
  /** The language of what the tests say: their titles, their steps and the intents written in their code; `en` by default. */
  testLanguage?: Language;
}

/** A level of the pyramid of tests, from its base to its top. */
export type TestLevel = "smoke" | "functional" | "business" | "cross-application" | "end-to-end";

/** A limit set to `null` is not bounded by the level. */
export interface ResolvedLimits {
  task: { maxIterations: number | null; maxMinutes: number | null; maxActions: number | null };
  /** What ends a batch: the tests it may write, and the rounds in a row that may bring no new one. */
  batch: { maxTests: number | null; maxIdleRounds: number };
  /** How long, in minutes from the start of a run, the tasks of its agents may go on. */
  guardrailMinutes: number;
}

/** The configuration once validated, with every default applied. */
export interface ResolvedConfig {
  formatVersion: FormatVersion;
  language: Language;
  applications: Application[];
  knowledge: ReachableKnowledge[];
  repository: Required<Repository>;
  charter: Required<CharterSettings>;
  cartography: Required<CartographySettings>;
  design: Required<DesignSettings>;
  model: Model;
  agents: AgentsSettings;
  autonomy: { level: Autonomy["level"]; limits: ResolvedLimits };
}

/** Family of a configuration error. */
export type ConfigErrorKind = "syntax" | "structure" | "reference" | "environment";

/** Why a configuration file is refused. */
export interface ConfigError {
  kind: ConfigErrorKind;
  /** JSON Pointer (RFC 6901) to the offending location; the empty string designates the whole document. */
  path: string;
  /** Short identifier of the rule that was violated, stable across releases. */
  rule: string;
  message: string;
}

/** The outcome of `validateConfig`: the configuration, or every error found. */
export type ValidationResult = { ok: true; config: ResolvedConfig } | { ok: false; errors: ConfigError[] };
