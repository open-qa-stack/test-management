import type {
  Block,
  BlockAnomaly,
  CampaignStatus,
  DataRecordUser,
  DesignedProposal,
  ExecutionOrigin,
  ExecutionVerdict,
  Journey,
  MemoryKind,
  OqasConfig,
  QaView,
  RecordedStep,
  RepositoryTest,
  RepositoryTestAnomaly,
  RevisionOrigin,
  ScheduleDay,
  SkippableStep,
} from "@open-qa-stack/domain";
import type { AgentRole, Application, SessionEvent, SessionResult, SessionScope, SessionState } from "@open-qa-stack/domain/sessions";
import type { StoredBoolean, StoredInstant, StoredJson } from "./stored-values.ts";

/**
 * The project of the instance: one row at most, which the check on its key holds it to.
 *
 * @remarks
 * The applications are served whole and never filtered on: they are kept as JSON.
 */
export interface ProjectTable {
  only: StoredBoolean;
  name: string | null;
  applications: StoredJson<readonly Application[]>;
}

/**
 * The sessions of the instance.
 *
 * @remarks
 * The state is a text: states are added over time, and a client reads one it does not know. The result is
 * served whole and never filtered on: it is kept as JSON. The host is the process that asked for the session
 * or took it over, as that process names itself, with the date of its last beat: a host whose beat is empty
 * or old is silent, and its sessions are left to others. An interruption another process asked for waits
 * there, dated, for the host to read it.
 */
export interface SessionsTable {
  id: string;
  /** `map` for a session that maps the knowledge alone; `null` for one that tests. */
  purpose: "map" | null;
  request: string | null;
  environment: string | null;
  scope: StoredJson<SessionScope> | null;
  /** 1 when the person asked to be questioned by the agents; nothing otherwise. */
  interactive: number | null;
  browser: string | null;
  opened_at: StoredInstant;
  last_event_at: StoredInstant;
  state: SessionState;
  result: StoredJson<SessionResult> | null;
  host: string | null;
  host_seen_at: StoredInstant | null;
  interruption_requested_at: StoredInstant | null;
  /** When a person held its agents between two actions, while they are held. */
  paused_at: StoredInstant | null;
  /** The steps a person asked to skip while it goes on, as a JSON array; empty while none is. */
  skipped_steps: StoredJson<SkippableStep[]> | null;
}

/**
 * The events of the sessions, each under its rank in its session: from 1, given once, never changed.
 *
 * @remarks
 * The payload is what the event carries besides its rank, its date and its type. It is served whole, in the
 * order its fields were written, and never filtered on.
 */
export interface SessionEventsTable {
  session_id: string;
  id: number;
  at: StoredInstant;
  type: SessionEvent["type"];
  payload: StoredJson<Readonly<Record<string, unknown>>>;
}

/**
 * The messages a person sent to a session that was going on, each under its number in its session: from 1,
 * given once, never changed.
 *
 * @remarks
 * A message waits until the work of its session hands it to an agent, which is then named with the date: a
 * message whose agent is empty is still to be delivered.
 */
export interface SessionMessagesTable {
  session_id: string;
  number: number;
  at: StoredInstant;
  text: string;
  delivered_to: AgentRole | null;
  delivered_at: StoredInstant | null;
}

/**
 * The revisions of the configuration of the instance, each under its number: from 1, given once, never changed.
 * The revision in force is the one with the highest.
 *
 * @remarks
 * The origin is a text, as the state of a session is. The document is served whole and never filtered on: it is
 * kept as JSON. The digest is that of the configuration file the revision was read from or wrote, which tells
 * whether the file changed since.
 */
export interface ConfigurationRevisionsTable {
  number: number;
  recorded_at: StoredInstant;
  origin: RevisionOrigin;
  file_digest: string;
  document: StoredJson<OqasConfig>;
}

/**
 * The documents uploaded to the knowledge sources of the instance, each under its source and its file name: an
 * upload of a name the source holds replaces it.
 *
 * @remarks
 * The source is the identifier a revision of the configuration declares it under: the documents stay with it,
 * whether a revision declares it or not. The size is that of the text in UTF-8, in bytes.
 */
export interface KnowledgeDocumentsTable {
  source: string;
  name: string;
  uploaded_at: StoredInstant;
  bytes: number;
  text: string;
}

/**
 * The campaigns, each under its identifier. The state is a text, as
 * that of a session is. When it became ready and when it was closed are empty until then.
 */
export interface CampaignsTable {
  id: string;
  name: string;
  environment: string;
  status: CampaignStatus;
  created_at: StoredInstant;
  ready_at: StoredInstant | null;
  closed_at: StoredInstant | null;
  objective: string | null;
  target_version: string | null;
  starts_on: string | null;
  ends_on: string | null;
  owner: string | null;
}

/** The tests chosen for a campaign, each named by the path of its file and its title: they may change while it is planned. */
export interface CampaignTestsTable {
  campaign_id: string;
  path: string;
  title: string;
}

/**
 * The executions of tests, each under its identifier. The origin is a text, as the state of a session is. The session
 * of an execution it ran is emptied when the session goes; the commit is empty for a test repository without one; the
 * campaign is empty for an execution launched for none, the schedule for one no schedule launched, the environment for one kept before the instance kept it.
 */
export interface ExecutionsTable {
  id: string;
  origin: ExecutionOrigin;
  session_id: string | null;
  campaign_id: string | null;
  schedule_id: string | null;
  ran_at: StoredInstant;
  commit_sha: string | null;
  environment: string | null;
  report: string;
}

/**
 * What came of each test of an execution, under its rank in the report of the execution, from 0. The verdict is a
 * text; the digest of the file is empty when the file could not be read. Where a test failed and why are empty for
 * one that did not fail, kept before the instance kept them, or whose report does not say them. The digest of the test,
 * whether it was committed — 0 or 1 — and its version are empty for a result without a digest of its test.
 */
export interface ExecutionResultsTable {
  execution_id: string;
  position: number;
  path: string;
  title: string;
  project: string;
  verdict: ExecutionVerdict;
  duration_ms: number;
  file_digest: string | null;
  failed_step: number | null;
  failed_step_title: string | null;
  error_message: string | null;
  expected: string | null;
  received: string | null;
  test_digest: string | null;
  committed: number | null;
  version: number | null;
  /** What the analyst read of the failure, as the JSON of a `ResultReading`. */
  reading: string | null;
  /** How people qualified the failure, the oldest first, as the JSON of a list of `HumanQualification`. */
  qualifications: string | null;
}

/** Each test of an execution in steps, as its report told it, by its rank in the report. */
export interface ExecutionViewsTable {
  execution_id: string;
  position: number;
  file: string;
  view: StoredJson<QaView>;
}

/** The catalogue of the blocks of the test repository as it was last read from its files, in its one row, `1`. */
/** A record of an application the agents called its API on. */
export interface DataRecordsTable {
  application: string;
  collection: string;
  identifier: string;
  state: string;
  changed_by: string | null;
  users: StoredJson<readonly DataRecordUser[]>;
  seen_at: StoredInstant;
}

export interface BlockCatalogTable {
  id: number;
  items: StoredJson<readonly Block[]>;
  anomalies: StoredJson<readonly BlockAnomaly[]>;
  /** None for a catalogue kept before the journeys were read. */
  journeys: StoredJson<readonly Journey[]> | null;
  read_at: StoredInstant;
}

/** A recording of a navigation a person made from the console. */
export interface RecordingsTable {
  id: string;
  application: string;
  environment: string;
  started_at: StoredInstant;
  stopped_at: StoredInstant;
  steps: StoredJson<readonly RecordedStep[]>;
  step_count: number;
}

/** A title an identifier of a block was read with. */
export interface BlockTitlesTable {
  block_id: string;
  title: string;
}

/** The tests of the test repository as they were last read from its files, in its one row, `1`. */
export interface TestCatalogTable {
  id: number;
  items: StoredJson<readonly RepositoryTest[]>;
  anomalies: StoredJson<readonly RepositoryTestAnomaly[]>;
  read_at: StoredInstant;
}

/** The text of each file of tests, under its path, as the catalogue of the tests last read it. */
export interface TestSourcesTable {
  path: string;
  content: string;
}

/** The tests the designs wrote, as the review last read them from the test repository, in its one row, `1`. */
export interface ReviewCatalogTable {
  id: number;
  items: StoredJson<readonly DesignedProposal[]>;
  read_at: StoredInstant;
}

/** How each step of an execution ended, one row per title of a step, `passed` or `failed`. */
export interface ExecutionStepsTable {
  execution_id: string;
  title: string;
  result: "passed" | "failed";
}

/**
 * The versions of the tests, each under the path of its file, its titles and its number from 1. The commit is empty
 * for a version never run committed.
 */
export interface TestVersionsTable {
  path: string;
  title: string;
  number: number;
  digest: string;
  commit_sha: string | null;
  since: StoredInstant;
}

/**
 * The tests the instance knows by their identifier, the UUID of their tag `@oqas-id-…`, each with the path of its file
 * and its titles as the repository last told them: its versions and its results are kept under that place.
 */
export interface TestsTable {
  id: string;
  path: string;
  title: string;
}

/**
 * The memories of the agents, each under its identifier, filed under a domain and a kind.
 *
 * @remarks
 * The kind is a text, as the state of a session is: kinds may be added without a migration. The tags are served
 * whole and never filtered on: they are kept as JSON. A memory never corrected has its three columns of the
 * correction empty.
 */
export interface MemoriesTable {
  id: string;
  domain: string;
  kind: MemoryKind;
  text: string;
  tags: StoredJson<readonly string[]>;
  source: string | null;
  written_role: string;
  written_task: string;
  written_at: StoredInstant;
  revised_role: string | null;
  revised_task: string | null;
  revised_at: StoredInstant | null;
  /** 1 when a person set the memory aside, 0 otherwise. */
  disabled: number;
}

/** The lessons the people of the project give the agents; whether one is active is 0 or 1. */
export interface LessonsTable {
  id: string;
  kind: string;
  text: string;
  application: string | null;
  target: string;
  active: number;
  written_at: string;
  test: string | null;
}

/** What a person set of the domains of the knowledge, each under its identifier; whether it is excluded is 0 or 1. */
export interface DomainSettingsTable {
  id: string;
  label: string | null;
  excluded: number;
}

/** What a person decided of each test the agents wrote, under its identifier: `validated` or `set_aside`, with the reason of the latter. */
export interface TestDecisionsTable {
  id: string;
  status: string;
  decided_at: string;
  reason: string | null;
  covered_by: string | null;
  note: string | null;
  session: string | null;
  version: number;
}

/** The defects a person reported from a test that failed, each under its number. */
export interface DefectsTable {
  number: number;
  title: string;
  severity: string;
  description: string;
  test_path: string;
  test_title: string;
  execution: string | null;
  status: string;
  opened_at: string;
  fixed_at: string | null;
  closed_at: string | null;
  version: number;
}

/**
 * The schedules, each under its identifier. The day is empty for one that runs every day; the campaign is empty for one
 * that launches files of tests, the environment for one of a campaign or that takes the only one declared; the paths
 * are a JSON array, empty for every test. Active is 1, paused 0. The latest occurrence is empty until one came, its
 * refusal when it launched.
 */
export interface SchedulesTable {
  id: string;
  name: string;
  time: string;
  day: ScheduleDay | null;
  campaign_id: string | null;
  environment: string | null;
  paths: StoredJson<string[]>;
  active: number;
  created_at: StoredInstant;
  last_at: StoredInstant | null;
  last_refusal: string | null;
}

/**
 * The schema of the database of an instance, on every database the store supports: the tables the migrations
 * create, and what the statements of the store are checked against.
 */
export interface StoreSchema {
  project: ProjectTable;
  sessions: SessionsTable;
  session_events: SessionEventsTable;
  session_messages: SessionMessagesTable;
  configuration_revisions: ConfigurationRevisionsTable;
  knowledge_documents: KnowledgeDocumentsTable;
  campaigns: CampaignsTable;
  campaign_tests: CampaignTestsTable;
  executions: ExecutionsTable;
  execution_results: ExecutionResultsTable;
  execution_steps: ExecutionStepsTable;
  block_catalog: BlockCatalogTable;
  data_records: DataRecordsTable;
  block_titles: BlockTitlesTable;
  recordings: RecordingsTable;
  execution_views: ExecutionViewsTable;
  test_catalog: TestCatalogTable;
  test_sources: TestSourcesTable;
  review_catalog: ReviewCatalogTable;
  test_versions: TestVersionsTable;
  tests: TestsTable;
  domain_settings: DomainSettingsTable;
  test_decisions: TestDecisionsTable;
  defects: DefectsTable;
  memories: MemoriesTable;
  lessons: LessonsTable;
  schedules: SchedulesTable;
}
