import type {
  SkippableStep,
  StepMark,
  AgentKey,
  DomainChange,
  CampaignDetails,
  CampaignLaunchScope,
  DefectReport,
  DefectStatus,
  ExecutionOrigin,
  SchedulePlan,
  ExecutionOutcome,
  FailureQualification,
  LessonDraft,
  MemoryChange,
  ReviewCorrection,
  ReviewDecision,
  TestEdit,
} from "@open-qa-stack/domain";

/** What the command is asked to do, with what that takes. */
export type Command =
  /** Print the usage. */
  | { readonly name: "help" }
  /** Initialise the test repository as a Playwright project. */
  | { readonly name: "init" }
  /** Open the conversation, where the sessions are opened and followed. */
  | { readonly name: "converse"; readonly environment?: string; readonly interactive?: true }
  /** Open a session, and follow it to its end. */
  | { readonly name: "run"; readonly brief: string; readonly environment?: string; readonly interactive?: true }
  /** List the sessions. */
  | { readonly name: "sessions" }
  /** Print a session and its thread so far. */
  | { readonly name: "show"; readonly session: string }
  /** Follow a session to its end. */
  | { readonly name: "attach"; readonly session: string }
  /** Say something to a session that goes on. */
  | { readonly name: "say"; readonly session: string; readonly text: string }
  /** Interrupt a session that goes on. */
  | { readonly name: "stop"; readonly session: string }
  /** Hold the agents of a session that goes on between two actions, or let them go on. */
  | { readonly name: "pause" | "unpause"; readonly session: string }
  /** Skip a step of a session that goes on, among those a person may skip. */
  | { readonly name: "skip"; readonly session: string; readonly step: SkippableStep }
  /** Print the configuration in force, take the configuration file as it, or write it to the file. */
  | { readonly name: "config"; readonly action: ConfigAction }
  /** List the knowledge sources of the configuration in force, with the documents the instance keeps of each. */
  | { readonly name: "knowledge"; readonly action: "list" }
  /** Set the connection to the model step by step, in the terminal. */
  | { readonly name: "model"; readonly action: "setup" }
  /** Test the connection to the model in force, and list the models it offers. */
  | { readonly name: "model"; readonly action: "status" }
  /** Set the connection to the model, then test it. */
  | { readonly name: "model"; readonly action: "set"; readonly connection: ModelArguments }
  /** List what the team asks of each agent. */
  /** `oqas charter`: the rules of the test charter, as the configuration in force sets them. */
  | { readonly name: "charter" }
  /** `oqas recordings`: the navigations a person recorded on a browser of the instance. */
  | { readonly name: "recordings"; readonly action: "list" }
  /** One recording, with the code of its steps. */
  | { readonly name: "recordings"; readonly action: "show"; readonly id: string }
  /** Write the Playwright trace of a recording to a file. */
  | { readonly name: "recordings"; readonly action: "trace"; readonly id: string; readonly file: string }
  /** Mark the value of a step of a recording, a secret or data to vary; without a mark, take its mark away. */
  | { readonly name: "recordings"; readonly action: "mark"; readonly id: string; readonly number: number; readonly mark?: StepMark }
  /** Cut a step out of a recording. */
  | { readonly name: "recordings"; readonly action: "cut"; readonly id: string; readonly number: number }
  /** Make a block of a recording, under the title given, in the test repository. */
  | { readonly name: "recordings"; readonly action: "block"; readonly id: string; readonly title: string }
  /** Keep as a recording what the run of a test did, a tab for each application, from the trace of an execution or the latest. */
  | { readonly name: "recordings"; readonly action: "record"; readonly path: string; readonly execution?: string }
  /** `oqas blocks [journey]`: the catalogue of the blocks of the test repository, with what keeps some apart, or a journey that chains them. */
  | { readonly name: "blocks"; readonly journey?: string }
  | { readonly name: "agents"; readonly action: "list" }
  /** Give an agent the instructions of the team, or take them back. */
  | { readonly name: "agents"; readonly action: "instruct"; readonly agent: AgentKey; readonly instructions?: string }
  /** Print the prompt of an agent in force, or as the code writes it. */
  | { readonly name: "agents"; readonly action: "prompt" | "default"; readonly agent: AgentKey }
  /** Put the prompt a file holds in place of that of an agent, or give the agent its own back. */
  | { readonly name: "agents"; readonly action: "replace"; readonly agent: AgentKey; readonly file?: string }
  /** Upload files as documents of a source the instance keeps. */
  | { readonly name: "knowledge"; readonly action: "add-document"; readonly source: string; readonly files: readonly string[] }
  /** Tell where the cartography of the knowledge stands, source by source. */
  | { readonly name: "knowledge"; readonly action: "mapping" }
  /** List the domains the cartography found in the knowledge. */
  | { readonly name: "knowledge"; readonly action: "domains" }
  /** Exclude a domain from the sessions and the agents, take it back, or rename it. */
  | { readonly name: "knowledge"; readonly action: "domain"; readonly domain: string; readonly change: DomainChange }
  /** Print a document a source of the instance keeps. */
  | { readonly name: "knowledge"; readonly action: "read"; readonly source: string; readonly document: string }
  /** Remove a document from a source of the instance. */
  | { readonly name: "knowledge"; readonly action: "remove"; readonly source: string; readonly document: string }
  /** Tell where the test repository stands: its folder, whether it is a git repository, and a Playwright project. */
  | { readonly name: "repository"; readonly action?: "sync" }
  /** Name the project of the instance, and its applications. */
  | { readonly name: "project" }
  /** Map the knowledge again, one source or every source, and follow the session that maps it. */
  | { readonly name: "remap"; readonly source?: string }
  /** Test that the knowledge sources of the configuration in force answer, or one of them. */
  | { readonly name: "knowledge"; readonly action: "check"; readonly source?: string }
  /** Test that each address of the environments of the applications answers, or of one application. */
  | { readonly name: "applications"; readonly action: "check"; readonly application?: string }
  /** List the variables the configuration in force names, and where the value of each comes from. */
  | { readonly name: "secrets"; readonly action: "list" }
  /** Save the value of one of them, read from the input of the command, out of the test repository. */
  | { readonly name: "secrets"; readonly action: "set"; readonly variable: string }
  /** List the tests of the test repository, with what keeps some of its files from being listed as they are. */
  | { readonly name: "tests"; readonly action: "list" }
  /** List what came of each test the last time it ran. */
  | { readonly name: "tests"; readonly action: "verdicts" }
  /** Read a test in steps, as the latest run that ran it reported it; list what came of its file in the latest executions; or the versions of its tests. */
  | { readonly name: "tests"; readonly action: "read" | "executions" | "versions" | "source"; readonly path: string }
  /** Change a test of the test repository: its own title, or the text of one of its steps. */
  | { readonly name: "tests"; readonly action: "change"; readonly path: string; readonly title: string; readonly change: TestEdit }
  /** Write the trace the latest run kept of a test to a file. */
  | { readonly name: "tests"; readonly action: "trace"; readonly path: string; readonly file: string }
  /** Write the capture the latest run attached for a step of a test to a file. */
  | { readonly name: "tests"; readonly action: "capture"; readonly path: string; readonly step: number; readonly file: string }
  /** List the tests the agents wrote for a person to review, and those set aside. */
  | { readonly name: "reviews"; readonly action: "list" }
  /** Tell what a person reads to decide of one of them, by its identifier. */
  | { readonly name: "reviews"; readonly action: "show"; readonly id: string }
  /** Validate one of them, which enters the working branch, or set it aside with why. */
  | { readonly name: "reviews"; readonly action: "decide"; readonly id: string; readonly decision: ReviewDecision; readonly version?: number }
  /** Put one of them that was set aside back in review, as it was. */
  | { readonly name: "reviews"; readonly action: "restore"; readonly id: string; readonly version?: number }
  /** Have the session that wrote one of them correct it, as the person says. */
  | { readonly name: "reviews"; readonly action: "correct"; readonly id: string; readonly correction: ReviewCorrection; readonly version?: number }
  /** List the defects reported from tests that failed. */
  | { readonly name: "defects"; readonly action: "list" }
  /** Report a defect of a test. */
  | { readonly name: "defects"; readonly action: "report"; readonly report: DefectReport }
  /** Mark a defect fixed, close it, or open it again. */
  | { readonly name: "defects"; readonly action: "change"; readonly id: string; readonly status: DefectStatus; readonly version?: number }
  /** List the lessons the people of the project gave the agents, and what the agents noted. */
  | { readonly name: "memory"; readonly action: "list" }
  /** Keep an instruction for the agents. */
  | { readonly name: "memory"; readonly action: "add"; readonly draft: LessonDraft }
  /** Change a line of the memory: whether it applies, or what it says. */
  | { readonly name: "memory"; readonly action: "change"; readonly id: string; readonly change: MemoryChange }
  /** Launch tests of the test repository as they are, with no agent, in this process, and follow them to their end. */
  | { readonly name: "launch"; readonly paths: readonly string[]; readonly environment?: string }
  /** List the campaigns, the latest planned first, with how many of their tests came to each verdict. */
  | { readonly name: "campaigns"; readonly action: "list" }
  /** Plan a campaign against an environment, with no test yet. */
  | { readonly name: "campaigns"; readonly action: "plan"; readonly campaign: string; readonly environment: string; readonly details?: CampaignDetails }
  /** Print a campaign with what came of each of its tests, make it ready, or close it. */
  | { readonly name: "campaigns"; readonly action: "show" | "ready" | "close"; readonly campaign: string }
  /** Choose the tests of a campaign that is planned: every test of the files named. */
  | { readonly name: "campaigns"; readonly action: "choose"; readonly campaign: string; readonly paths: readonly string[] }
  /** Launch the tests of a campaign, every one or some, in this process, and follow them to their end. */
  | { readonly name: "campaigns"; readonly action: "launch"; readonly campaign: string; readonly only?: CampaignLaunchScope }
  /** List the schedules, the latest made first, with when each runs next and what came of its latest launch. */
  | { readonly name: "schedules"; readonly action: "list" }
  /** Make a schedule, active, that launches tests at a time of the day. */
  | { readonly name: "schedules"; readonly action: "add"; readonly plan: SchedulePlan }
  /** Pause a schedule, resume it, or remove it. */
  | { readonly name: "schedules"; readonly action: "pause" | "resume" | "remove"; readonly schedule: string }
  /** List the executions of tests, the latest first, a page at a time. */
  | { readonly name: "executions"; readonly action: "list"; readonly outcome?: ExecutionOutcome; readonly origin?: ExecutionOrigin; readonly before?: string }
  /** Print an execution, with what came of each of its tests. */
  | { readonly name: "executions"; readonly action: "show"; readonly execution: string }
  /** Qualify the failure of a test of an execution, as the person sees it. */
  | {
      readonly name: "executions";
      readonly action: "qualify";
      readonly execution: string;
      readonly path: string;
      readonly title: string;
      readonly qualification: FailureQualification;
      readonly comment?: string;
    }
  /** Serve the console of the test repository, and the sessions opened in it. */
  | { readonly name: "ui"; readonly host: string; readonly port: number };

/**
 * The connection `oqas model set` is given: the GitHub account of the machine, or a provider named or reached by the
 * address of its server, with the variable of its key; and the model.
 */
export type ModelArguments =
  { readonly github: true; readonly model: string } | { readonly github: false; readonly provider: string; readonly keyEnv?: string; readonly model: string };

/**
 * What `oqas config` does: print the configuration in force, take the configuration file as it, write it over the
 * file, list its revisions, or check the file without taking it.
 */
export type ConfigAction = "show" | "import" | "export" | "history" | "check";
