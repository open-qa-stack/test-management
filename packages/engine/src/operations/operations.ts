import { OPERATIONS } from "@open-qa-stack/domain";
import type { AgentPrompts } from "../agents/agent-prompts.ts";
import type { CharterRules } from "../charter/charter-rules.ts";
import type { Campaigns } from "../campaigns/campaigns.ts";
import type { Schedules } from "../schedules/schedules.ts";
import type { Configuration } from "../configuration/configuration.ts";
import type { ModelConnection } from "../configuration/model-connection.ts";
import type { EnvironmentAddresses } from "../configuration/environment-addresses.ts";
import type { KnowledgeDocuments } from "../documents/knowledge-documents.ts";
import type { Executions } from "../executions/executions.ts";
import type { PastRuns } from "../executions/past-runs.ts";
import type { KnowledgeDomains } from "../knowledge/knowledge-domains.ts";
import type { KnowledgeMapping } from "../knowledge/knowledge-mapping.ts";
import type { KnowledgeSources } from "../knowledge/knowledge-sources.ts";
import type { RepositorySetup } from "../repository/repository-setup.ts";
import type { Secrets } from "../secrets/secrets.ts";
import type { Sessions } from "../sessions/sessions.ts";
import type { DesignedTests } from "../reviews/designed-tests.ts";
import type { TestReviews } from "../reviews/test-reviews.ts";
import type { Defects } from "../defects/defects.ts";
import type { AgentMemory } from "../memory/agent-memory.ts";
import type { JourneyReadings } from "../blocks/journey-readings.ts";
import type { RepositoryBlocks } from "../blocks/repository-blocks.ts";
import type { RepositorySync } from "../repository/repository-sync.ts";
import type { RepositoryTests } from "../tests/repository-tests.ts";
import type { TestReadings } from "../tests/test-readings.ts";
import type { TestSources } from "../tests/test-sources.ts";
import type { SharedBrowsers } from "../browsing/shared-browsers.ts";
import type { RecordingBlocks } from "../browsing/recording-blocks.ts";

/** The classes of the engine whose methods a client or a host calls, by name. */
export interface EngineClasses {
  readonly Sessions: Sessions;
  readonly Configuration: Configuration;
  readonly ModelConnection: ModelConnection;
  readonly EnvironmentAddresses: EnvironmentAddresses;
  readonly Secrets: Secrets;
  readonly RepositorySetup: RepositorySetup;
  readonly KnowledgeDocuments: KnowledgeDocuments;
  readonly KnowledgeDomains: KnowledgeDomains;
  readonly KnowledgeSources: KnowledgeSources;
  readonly KnowledgeMapping: KnowledgeMapping;
  readonly RepositoryTests: RepositoryTests;
  readonly RepositoryBlocks: RepositoryBlocks;
  readonly JourneyReadings: JourneyReadings;
  readonly RecordingBlocks: RecordingBlocks;
  readonly RepositorySync: RepositorySync;
  readonly TestReviews: TestReviews;
  readonly DesignedTests: DesignedTests;
  readonly Defects: Defects;
  readonly AgentMemory: AgentMemory;
  readonly TestReadings: TestReadings;
  readonly TestSources: TestSources;
  readonly Executions: Executions;
  readonly PastRuns: PastRuns;
  readonly Campaigns: Campaigns;
  readonly Schedules: Schedules;
  readonly AgentPrompts: AgentPrompts;
  readonly CharterRules: CharterRules;
  readonly SharedBrowsers: SharedBrowsers;
}

/** The methods of each class of the engine, by the name of the class. */
type MethodsOf = { readonly [C in keyof EngineClasses]?: readonly (keyof EngineClasses[C] & string)[] };

/** The operations of the domain name methods of the classes of the engine: the compiler refuses one that is none. */
export const ENGINE_OPERATIONS: MethodsOf = OPERATIONS;

/**
 * The methods of the engine that a host calls, not a person: they are no operation, and no client offers them.
 *
 * - `Sessions.start` and `Sessions.stop`: a host starts the sessions and stops them as it starts and stops.
 * - `Configuration.current` and `Configuration.inForce`: the runs and the hosts read the revision in force, which an
 *   instance that keeps none takes from the configuration file.
 * - `Configuration.whenRecorded`: the operations on sessions map the knowledge of a source added once its revision is recorded.
 * - `Secrets.current`: the operations on sessions read the environment of the runs through it.
 * - `KnowledgeDomains.forget`: the execution of a session forgets what was set of the domains its cartography no longer found.
 * - `PastRuns.take`: a host keeps the runs of the repository as executions as it starts.
 * - `RepositoryBlocks.refresh`: a host reads the catalogue of the blocks again as it starts, and the keeping of an execution does after the run.
 * - `RepositoryTests.list`: the campaigns check the tests they choose against it.
 * - `RepositoryTests.refresh`: a host reads the tests again as it starts, as do the end of a session, a test changed or validated, and the resynchronisation.
 * - `RepositoryTests.source`: the source of a test is read from it.
 * - `DesignedTests.list` and `DesignedTests.refresh`: the review reads the tests the designs wrote from it; a host reads them again as it starts, as do the end of a session and the resynchronisation.
 * - `Schedules.start` and `Schedules.stop`: the host that launches the tests of the schedules starts and stops them as it starts and stops.
 * - `SharedBrowsers.context` and `SharedBrowsers.capture`: the sessions read what a browser shows as they open one asked from it, and their agents read it again.
 */
export const HOST_METHODS = {
  Sessions: ["start", "stop"],
  Configuration: ["current", "inForce", "whenRecorded"],
  Secrets: ["current"],
  KnowledgeDomains: ["forget"],
  PastRuns: ["take"],
  RepositoryBlocks: ["refresh"],
  RepositoryTests: ["list", "refresh", "source"],
  DesignedTests: ["list", "refresh"],
  Schedules: ["start", "stop"],
  SharedBrowsers: ["capture", "closeAll", "context"],
} as const satisfies MethodsOf;
