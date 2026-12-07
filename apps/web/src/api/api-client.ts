import type {
  BlockCatalog,
  JourneyReading,
  Block,
  Designation,
  Gesture,
  Recording,
  Replay,
  RecordingSummary,
  StepMark,
  SharedBrowser,
  Campaign,
  CampaignLaunchScope,
  CampaignList,
  CampaignPlan,
  CampaignProgress,
  DecidedTest,
  DefectList,
  DefectReport,
  DefectStatus,
  CampaignTest,
  Schedule,
  ScheduleList,
  SchedulePlan,
  ConfigError,
  ConfigurationCheck,
  ConfigurationView,
  DocumentList,
  DomainChange,
  Execution,
  ExecutionList,
  ExecutionQuery,
  KnowledgeDomain,
  KnowledgeDomainList,
  LaunchRequest,
  LaunchState,
  ListedDefect,
  MessageReceipt,
  Model,
  ModelConnectionCheck,
  OqasConfig,
  Problem,
  Project,
  RepositoryPreparation,
  RepositorySyncReport,
  RepositoryState,
  RepositoryTest,
  RepositoryTestList,
  CorrectedTest,
  LessonDraft,
  MemoryChange,
  MemoryItem,
  MemoryList,
  ReviewCorrection,
  ReviewDecision,
  ReviewQueue,
  TestExecution,
  TestExecutionList,
  LastVerdict,
  LastVerdictList,
  AgentPrompt,
  AgentPromptList,
  CharterRuleList,
  CharterRuleView,
  TestLaunch,
  TestChange,
  TestProposal,
  TestReading,
  TestSource,
  TestVersion,
  TestVersionList,
  RevisionChange,
  RevisionList,
  RevisionSummary,
  Session,
  SessionList,
  SessionMessage,
  SessionOpening,
  StoredDocument,
  StoredDocumentSummary,
  SecretList,
  SecretState,
  Knowledge,
  SourceCheck,
  AddressCheck,
  CartographyState,
  KnowledgeRemap,
  SkippableStep,
} from "@open-qa-stack/domain/sessions";
import { ApiError } from "./api-error.ts";
import { t } from "../i18n/i18n.ts";
import { problemCode, problemText } from "./problem-text.ts";

/** The path the console reaches the API of its instance under. */
export const API_BASE = "/api";

/** How the console reaches the network: the `fetch` of the browser, or a double in a test. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** What a call that posts a JSON body is made with. */
function posting(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

/** The path of a browser of the instance. */
function browserPath(id: string): string {
  return `/browsers/${encodeURIComponent(id)}`;
}

/** The path of the documents of a knowledge source. */
function documentsPath(source: string): string {
  return `/knowledge/${encodeURIComponent(source)}/documents`;
}

/** The error an answer that is not a success stands for: its problem when it carries one, worded for the person. */
async function failureOf(response: Response): Promise<ApiError> {
  const problem = (await response.json().catch(() => undefined)) as Partial<Record<keyof Problem, unknown>> | null | undefined;
  const code = problemCode(problem?.code);
  const errors = Array.isArray(problem?.errors) ? (problem.errors as ConfigError[]) : [];
  return new ApiError(problemText(code, problem?.detail), response.status, code, errors);
}

/**
 * The API of the instance, as the console calls it. Every failure is an {@link ApiError}: an answer that is
 * not a success carries its status and the code of its problem, a success that cannot be read its status and
 * the code `error`, an instance that cannot be reached the status `0` and the code `unreachable`.
 */
export class ApiClient {
  readonly #fetch: Fetch;

  /**
   * @param fetch - How the client reaches the network.
   */
  public constructor(fetch: Fetch) {
    this.#fetch = fetch;
  }

  /** @returns The project of the instance. */
  public project(): Promise<Project> {
    return this.#ask<Project>("/project");
  }

  /** @returns The sessions of the project, the latest first. */
  public async sessions(): Promise<readonly Session[]> {
    return (await this.#ask<SessionList>("/sessions")).items;
  }

  /**
   * Reads one session, whether the list of the project still has it or not.
   *
   * @param id - The identifier of the session.
   * @returns The session; the failure carries the code `unknown_session` when the instance keeps none of that name.
   */
  public session(id: string): Promise<Session> {
    return this.#ask<Session>(`/sessions/${encodeURIComponent(id)}`);
  }

  /**
   * Opens a session.
   *
   * @param opening - What to test.
   * @returns The session opened.
   */
  public open(opening: SessionOpening): Promise<Session> {
    return this.#ask<Session>("/sessions", posting(opening));
  }

  /**
   * Sends a message to the agents of a session that goes on.
   *
   * @param id - The identifier of the session.
   * @param message - What the person says.
   * @returns The receipt of the message; the failure carries the code `session_ended` when the session no longer goes on.
   */
  public say(id: string, message: SessionMessage): Promise<MessageReceipt> {
    return this.#ask<MessageReceipt>(`/sessions/${encodeURIComponent(id)}/messages`, posting(message));
  }

  /**
   * Designates an element of a page the agents of a session drive, by its node, to comment on it.
   *
   * @returns Where the page is, with the element and its locator when a locator tells it apart.
   */
  public designateOnScreen(id: string, application: string, generation: number, node: number): Promise<Designation> {
    return this.#ask<Designation>(`/sessions/${encodeURIComponent(id)}/screen/designation`, posting({ application, generation, node }));
  }

  /**
   * Resumes a session that ended with what the person says more to it, for a new turn of its work.
   *
   * @param id - The identifier of the session.
   * @param message - What the person asks of the new turn.
   * @returns The session, `running` or `queued` for its new turn; the failure carries the code `session_running` when the session goes on.
   */
  public resume(id: string, message: SessionMessage): Promise<Session> {
    return this.#ask<Session>(`/sessions/${encodeURIComponent(id)}/resumption`, posting(message));
  }

  /**
   * Asks the instance to interrupt a session that goes on. The instance takes the request and answers at
   * once: the session ends when the process that runs it obeyed, which its stream tells.
   *
   * @param id - The identifier of the session.
   * @returns Once the request is taken; the failure carries the code `session_ended` when the session no longer goes on.
   */
  public async interrupt(id: string): Promise<void> {
    await this.#answer(`/sessions/${encodeURIComponent(id)}/interruption`, { method: "POST" });
  }

  /**
   * Holds the agents of a session that goes on before their next action, whichever process runs it, or lets them act again.
   *
   * @param id - The identifier of the session.
   * @param paused - Whether its agents hold.
   * @returns The session, as the instance keeps it now.
   */
  public pause(id: string, paused: boolean): Promise<Session> {
    return this.#ask<Session>(`/sessions/${encodeURIComponent(id)}/pause`, { method: paused ? "PUT" : "DELETE" });
  }

  /**
   * Skips a step of a session that goes on, whichever process runs it: the step stops while it runs, or is left out
   * when it comes.
   *
   * @param id - The identifier of the session.
   * @param step - The step to skip, among those a person may skip.
   * @returns The session, as the instance keeps it now, the step among those `skipped`.
   */
  public skipStep(id: string, step: SkippableStep): Promise<Session> {
    return this.#ask<Session>(`/sessions/${encodeURIComponent(id)}/skips/${step}`, { method: "PUT" });
  }

  /** @returns The configuration of the instance as it is now: the revision in force, and how its file stands to it. */
  public configuration(): Promise<ConfigurationView> {
    return this.#ask<ConfigurationView>("/configuration");
  }

  /** @returns The revisions of the configuration, the latest first. */
  public async revisions(): Promise<readonly RevisionSummary[]> {
    return (await this.#ask<RevisionList>("/configuration/revisions")).items;
  }

  /**
   * Checks a configuration, without anything recorded.
   *
   * @param document - The configuration.
   * @returns Every error it holds, each where it is; none when it is valid.
   */
  public async check(document: OqasConfig): Promise<readonly ConfigError[]> {
    return (await this.#ask<ConfigurationCheck>("/configuration/validation", posting(document))).errors;
  }

  /** @returns Where the test repository of the instance stands: a git repository with a commit, a Playwright project. */
  public async repository(): Promise<RepositoryState> {
    return this.#ask<RepositoryState>("/repository");
  }

  /**
   * Makes a Playwright project of the test repository, from the configuration in force, and a git repository with a
   * commit of a folder that is none.
   *
   * @returns What was written, kept and committed.
   */
  public async prepareRepository(): Promise<RepositoryPreparation> {
    return this.#ask<RepositoryPreparation>("/repository/preparation", { method: "POST" });
  }

  /**
   * Reads the test repository again into the database of the instance, for when they drifted apart.
   *
   * @returns How many past runs were taken, how many executions gained their steps, and how many blocks the catalogue holds.
   */
  public async syncRepository(): Promise<RepositorySyncReport> {
    return this.#ask<RepositorySyncReport>("/repository/sync", { method: "POST" });
  }

  /**
   * Tests a connection to the model as the person drafts it: nothing is saved.
   *
   * @param model - The section `model` of the draft.
   * @param key - The key the person typed and did not save yet; the one the variable holds otherwise.
   * @returns Whether the model answers and what it offers, or why it does not.
   */
  public async testModel(model: Model, key?: string): Promise<ModelConnectionCheck> {
    return this.#ask<ModelConnectionCheck>("/configuration/model-connection", posting(key === undefined ? model : { ...model, key }));
  }

  /**
   * Tests that a knowledge source answers, as the person drafts it: nothing is saved nor indexed.
   *
   * @param source - The source.
   * @param value - The connection string the person typed for a database, and did not save yet.
   * @returns Whether it answers, with the number of items it holds, or why it does not.
   */
  public async checkSource(source: Knowledge, value?: string): Promise<SourceCheck> {
    return this.#ask<SourceCheck>("/knowledge/check", posting(value === undefined ? source : { ...source, value }));
  }

  /**
   * Tests that an address of an environment answers, as the person typed it: nothing is saved.
   *
   * @param address - The address of the interface, or of an API, of the environment.
   * @returns Whether something answers there, or why not.
   */
  public async checkAddress(address: string): Promise<AddressCheck> {
    return this.#ask<AddressCheck>("/configuration/address-check", posting({ address }));
  }

  /** @returns Where the cartography of the knowledge stands, source by source, with the knowledge base that puts their cards together. */
  public async mapping(): Promise<CartographyState> {
    return this.#ask<CartographyState>("/knowledge/mapping");
  }

  /**
   * Maps the knowledge again: the source named, or every source.
   *
   * @param source - The identifier of the source; every source when none is named.
   * @returns The session that maps it, opened or already at work, or that no such source is declared.
   */
  public async remap(source?: string): Promise<KnowledgeRemap> {
    return this.#ask<KnowledgeRemap>("/knowledge/mapping", posting(source === undefined ? {} : { source }));
  }

  /** @returns Each variable the configuration in force names, and where its value comes from; never a value. */
  public async secrets(): Promise<readonly SecretState[]> {
    return (await this.#ask<SecretList>("/secrets")).secrets;
  }

  /**
   * Saves the value of a variable the configuration in force names, on the machine of the instance, out of the test
   * repository, in place of the one saved.
   *
   * @param name - The name of the variable.
   * @param value - Its value.
   * @returns Once it is saved; the failure carries the code `unknown_secret` when the configuration does not name it,
   * `secret_refused` when the environment of the instance sets it.
   */
  public async saveSecret(name: string, value: string): Promise<void> {
    await this.#answer(`/secrets/${encodeURIComponent(name)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value }),
    });
  }

  /**
   * Saves a change of the configuration, as the revision in force: no file is written.
   *
   * @param change - The configuration as it is to be, and the revision it was made from.
   * @returns The configuration as it is now; the failure carries the code `stale_revision`, or `invalid_configuration`
   * with its errors, when the instance refuses the change.
   */
  public save(change: RevisionChange): Promise<ConfigurationView> {
    return this.#ask<ConfigurationView>("/configuration/revisions", posting(change));
  }

  /**
   * Takes the file of the configuration as it is now as the revision in force.
   *
   * @returns The configuration as it is now; the failure carries the code `invalid_configuration` with its errors
   * when the file is not valid.
   */
  public synchronise(): Promise<ConfigurationView> {
    return this.#ask<ConfigurationView>("/configuration/synchronisation", { method: "POST" });
  }

  /**
   * Writes the revision in force to the file of the configuration, in the order of its schema.
   *
   * @returns The configuration as it is now.
   */
  public writeFile(): Promise<ConfigurationView> {
    return this.#ask<ConfigurationView>("/configuration/file", { method: "PUT" });
  }

  /**
   * Lists the tests of the test repository, as their files are now.
   *
   * @returns The tests, in the order of their paths, each with what its tags say of it.
   */
  public async tests(): Promise<readonly RepositoryTest[]> {
    return (await this.#ask<RepositoryTestList>("/tests")).items;
  }

  /**
   * Reads the queue of the review: the tests the agents wrote for a person to review, and those set aside.
   *
   * @returns The tests, the oldest design first, and how many of each.
   */
  public async reviews(): Promise<ReviewQueue> {
    return this.#ask<ReviewQueue>("/reviews");
  }

  /**
   * Reads what a person reads to decide of a test the agents wrote.
   *
   * @param id - The identifier of its tag `@oqas-id-…`.
   * @returns Its scenario, its runs, the remarks of its reviewers and the files its design wrote; the failure carries the
   * code `not_found` when no design gave the identifier.
   */
  public async proposal(id: string): Promise<TestProposal> {
    return this.#ask<TestProposal>(`/reviews/${encodeURIComponent(id)}`);
  }

  /**
   * Keeps what a person decides of a test the agents wrote: to validate it, which has it enter the working branch of the
   * test repository, or to set it aside, with why.
   *
   * @param id - The identifier of its tag `@oqas-id-…`.
   * @param decision - The decision.
   * @param version - The version of the test the person decided from.
   * @returns The decision kept, and for a test validated the branch it entered; the failure carries the code
   * `stale_version` when another decision was kept since the version, and `review_refused` when the repository or the
   * instance cannot take it now.
   */
  public async decide(id: string, decision: ReviewDecision, version: number): Promise<DecidedTest> {
    return this.#ask<DecidedTest>(`/reviews/${encodeURIComponent(id)}/decision`, { ...posting({ ...decision, version }), method: "PUT" });
  }

  /** @returns The lines of the memory of the agents, the latest first, and how many are active and set aside. */
  public async memory(): Promise<MemoryList> {
    return this.#ask<MemoryList>("/memory");
  }

  /**
   * Gives the agents an instruction.
   *
   * @param draft - What it says, where, for what, and whether it applies.
   * @returns It, as a line of the memory.
   */
  public async addLesson(draft: LessonDraft): Promise<MemoryItem> {
    return this.#ask<MemoryItem>("/memory", posting(draft));
  }

  /**
   * Changes a line of the memory of the agents.
   *
   * @param id - Its identifier.
   * @param change - What changes.
   * @returns The line as it stands; the failure carries the code `unknown_memory` or `memory_refused` when the instance refuses it.
   */
  public async changeMemory(id: string, change: MemoryChange): Promise<MemoryItem> {
    return this.#ask<MemoryItem>(`/memory/${encodeURIComponent(id)}`, { ...posting(change), method: "PATCH" });
  }

  /**
   * Asks the session that wrote a test to review to correct it, as the person says.
   *
   * @param id - The identifier of the test.
   * @param correction - What to change.
   * @param version - The version of the test the person decided from.
   * @returns The decision that keeps the test in correction, and the session resumed to correct it.
   */
  public async correct(id: string, correction: ReviewCorrection, version: number): Promise<CorrectedTest> {
    return this.#ask<CorrectedTest>(`/reviews/${encodeURIComponent(id)}/correction`, posting({ ...correction, version }));
  }

  /**
   * Puts a test set aside back in review, as it was.
   *
   * @param id - The identifier of the test.
   * @param version - The version of the test the person decided from.
   */
  public async restore(id: string, version: number): Promise<void> {
    await this.#answer(`/reviews/${encodeURIComponent(id)}/decision?version=${version}`, { method: "DELETE" });
  }

  /**
   * Reads the defects reported from tests that failed.
   *
   * @returns The defects, the latest reported first, each with where it stands, and how many each view holds.
   */
  public async defects(): Promise<DefectList> {
    return this.#ask<DefectList>("/defects");
  }

  /**
   * Reports a defect of a test that failed, which the instance keeps.
   *
   * @param report - Its title, its severity, its description, the test and the execution it comes from.
   * @returns The defect kept, open, under its reference.
   */
  public async reportDefect(report: DefectReport): Promise<ListedDefect> {
    return this.#ask<ListedDefect>("/defects", posting(report));
  }

  /**
   * Moves a defect: fixed, closed, or open again.
   *
   * @param id - Its reference, such as `D-12`.
   * @param status - Where it stands now.
   * @param version - The version of the defect the person moved it from.
   * @returns The defect as it stands; the failure carries the code `unknown_defect` when the instance keeps none of the reference,
   * `stale_version` when another move was kept since the version, and `defect_refused` when the life of a defect does not allow the move.
   */
  public async changeDefect(id: string, status: DefectStatus, version: number): Promise<ListedDefect> {
    return this.#ask<ListedDefect>(`/defects/${encodeURIComponent(id)}`, { ...posting({ status, version }), method: "PATCH" });
  }

  /**
   * Qualifies the failure of a test of an execution, as the person sees it.
   *
   * @param id - The identifier of the execution.
   * @param asked - The failed test, by its path and its title, the qualification, and why when the person said it.
   * @returns The execution, with the qualification; the failure carries the code `qualification_refused` when the execution has no such failed test.
   */
  public async qualifyFailure(id: string, asked: { path: string; title: string; qualification: string; comment?: string }): Promise<Execution> {
    return this.#ask<Execution>(`/executions/${encodeURIComponent(id)}/qualifications`, posting(asked));
  }

  /**
   * Reads the code of a file of tests, as it is now.
   *
   * @param path - The path of the file, relative to the root of the test repository.
   * @returns Its text; the failure carries the code `unknown_test` when the repository lists no file of tests of the path.
   */
  public async testSource(path: string): Promise<string> {
    return (await this.#ask<TestSource>(`/tests/source?${new URLSearchParams({ path }).toString()}`)).content;
  }

  /**
   * Changes a test of the repository: its own title, or the text of one of its steps. Its file is written, not committed.
   *
   * @param change - The test, by its path and its titles, and what changes of it.
   * @returns The test as its file now tells it; the failure carries the code `unknown_test` for a test the repository no
   * longer holds, or `test_change_refused` for a change that cannot be written.
   */
  public changeTest(change: TestChange): Promise<RepositoryTest> {
    return this.#ask<RepositoryTest>("/tests", { ...posting(change), method: "PATCH" });
  }

  /**
   * Reads a page of the executions of tests the instance keeps.
   *
   * @param query - Which executions, how many, and the one the page starts after; the latest of all when it says nothing.
   * @returns The executions of the page, the latest first, each with what came of each of its tests, how many the query keeps, the rank of the first of the page, and the last one when a page comes after it.
   */
  public executionPage(query: Partial<ExecutionQuery> = {}): Promise<ExecutionList> {
    const parameters = new URLSearchParams(Object.entries(query).map(([name, value]) => [name, String(value)])).toString();
    return this.#ask<ExecutionList>(parameters === "" ? "/executions" : `/executions?${parameters}`);
  }

  /**
   * Reads one execution of tests the instance keeps.
   *
   * @param id - The identifier of the execution.
   * @returns The execution, with what came of each of its tests; the failure carries the code `unknown_execution` when the instance keeps none under it.
   */
  public execution(id: string): Promise<Execution> {
    return this.#ask<Execution>(`/executions/${encodeURIComponent(id)}`);
  }

  /**
   * Reads what came of the tests of a file in its latest executions.
   *
   * @param path - The path of the file, relative to the root of the test repository.
   * @returns Each execution that ran a test of it, the latest first, with what came of that test.
   */
  public async testExecutions(path: string): Promise<readonly TestExecution[]> {
    return (await this.#ask<TestExecutionList>(`/tests/executions?${new URLSearchParams({ path }).toString()}`)).items;
  }

  /**
   * Reads the versions of the tests of a file.
   *
   * @param path - The path of the file, relative to the root of the test repository.
   * @returns The versions of its tests, the latest first, then by their titles.
   */
  public async testVersions(path: string): Promise<readonly TestVersion[]> {
    return (await this.#ask<TestVersionList>(`/tests/versions?${new URLSearchParams({ path }).toString()}`)).items;
  }

  /** Reads the rules of the default test charter, which the configuration may set aside or add to. */
  public async charterRules(): Promise<readonly CharterRuleView[]> {
    return (await this.#ask<CharterRuleList>("/configuration/charter")).items;
  }

  /** Reads the prompt of each agent as the code writes it, which a prompt of the team may replace. */
  public async agentPrompts(): Promise<readonly AgentPrompt[]> {
    return (await this.#ask<AgentPromptList>("/configuration/agents")).items;
  }

  /** Reads the catalogue of the blocks of the test repository, each with how it last ended, with what it keeps apart. */
  public blocks(): Promise<BlockCatalog> {
    return this.#ask<BlockCatalog>("/blocks");
  }

  /**
   * Reads a journey across applications: its blocks and its relays, each with how its latest passage went, and the applications it goes through.
   *
   * @param path - The path of the journey, relative to the root of the test repository.
   */
  public journey(path: string): Promise<JourneyReading> {
    return this.#ask<JourneyReading>(`/blocks/journey?${new URLSearchParams({ path }).toString()}`);
  }

  /** Reads what came of each test the last time an execution ran it and did not skip it. */
  public async testVerdicts(): Promise<readonly LastVerdict[]> {
    return (await this.#ask<LastVerdictList>("/tests/verdicts")).items;
  }

  /**
   * Reads a test of the repository in steps, from the run of an execution.
   *
   * @param path - The path of the test, relative to the root of the test repository.
   * @param execution - The identifier of the execution.
   * @returns The test in steps; without a view when the report of the execution is gone or did not hold it.
   */
  public testReading(path: string, execution: string): Promise<TestReading> {
    return this.#ask<TestReading>(`/tests/reading?${new URLSearchParams({ path, execution }).toString()}`);
  }

  /**
   * Keeps as a recording what the run of a test did, a tab for each application, from the trace of an execution.
   *
   * @param path - The path of the test, relative to the root of the test repository.
   * @param execution - The identifier of the execution.
   * @returns The recording; the failure carries the code `unknown_trace` when the execution kept no trace of the test,
   * or `browsing_refused`, saying what to do, when the trace makes no recording.
   */
  public recordRun(path: string, execution: string): Promise<Recording> {
    return this.#ask<Recording>(`/tests/recording?${new URLSearchParams({ path, execution }).toString()}`, { method: "POST" });
  }

  /**
   * Lists the documents of a knowledge source the instance keeps.
   *
   * @param source - The identifier of the source.
   * @returns Its documents, without their texts, in the order of their names; the failure carries the code
   * `unknown_document_source` when the configuration in force declares no such source.
   */
  public async documents(source: string): Promise<readonly StoredDocumentSummary[]> {
    return (await this.#ask<DocumentList>(documentsPath(source))).items;
  }

  /**
   * Reads a document of a knowledge source.
   *
   * @param source - The identifier of the source.
   * @param name - The file name of the document.
   * @returns The document, with its text; the failure carries the code `unknown_document` when the source holds none of that name.
   */
  public document(source: string, name: string): Promise<StoredDocument> {
    return this.#ask<StoredDocument>(`${documentsPath(source)}/${encodeURIComponent(name)}`);
  }

  /**
   * Uploads files as documents of a knowledge source, all of them or none.
   *
   * @param source - The identifier of the source.
   * @param files - The files, each named as its document.
   * @returns The documents of the source as they are now; the failure carries the code `invalid_documents` with its
   * errors, each at its file, when the instance refuses them.
   */
  public async upload(source: string, files: readonly File[]): Promise<readonly StoredDocumentSummary[]> {
    const body = new FormData();
    for (const file of files) body.append("documents", file, file.name);
    return (await this.#ask<DocumentList>(documentsPath(source), { method: "POST", body })).items;
  }

  /**
   * Removes a document of a knowledge source.
   *
   * @param source - The identifier of the source.
   * @param name - The file name of the document.
   * @returns Once it is removed; the failure carries the code `unknown_document` when the source no longer holds it.
   */
  public async removeDocument(source: string, name: string): Promise<void> {
    await this.#answer(`${documentsPath(source)}/${encodeURIComponent(name)}`, { method: "DELETE" });
  }

  /** @returns Every campaign of the instance, the latest planned first. */
  public async campaigns(): Promise<CampaignList> {
    return this.#ask<CampaignList>("/campaigns");
  }

  /**
   * Plans a campaign.
   *
   * @param plan - Its name and its environment; its tests are chosen next.
   * @returns The campaign, planned; the failure carries the code `invalid_request` for a plan that is not one.
   */
  public planCampaign(plan: CampaignPlan): Promise<Campaign> {
    return this.#ask<Campaign>("/campaigns", posting(plan));
  }

  /**
   * @param id - The identifier of a campaign.
   * @returns The campaign with what came of each of its tests; the failure carries the code `unknown_campaign` when the instance keeps none under it.
   */
  public campaign(id: string): Promise<CampaignProgress> {
    return this.#ask<CampaignProgress>(`/campaigns/${encodeURIComponent(id)}`);
  }

  /**
   * Chooses the tests of a planned campaign, in place of those chosen before.
   *
   * @returns The campaign; the failure carries the code `campaign_refused` when it is no longer planned, or a test is not one of the repository.
   */
  public chooseCampaignTests(id: string, tests: readonly CampaignTest[]): Promise<Campaign> {
    return this.#ask<Campaign>(`/campaigns/${encodeURIComponent(id)}/tests`, { ...posting({ tests }), method: "PUT" });
  }

  /** Fixes the tests of a planned campaign; the failure carries the code `campaign_refused` when its state does not allow it, or its scope takes no test. */
  public readyCampaign(id: string): Promise<Campaign> {
    return this.#ask<Campaign>(`/campaigns/${encodeURIComponent(id)}/readiness`, { method: "POST" });
  }

  /**
   * Launches the tests of a campaign: every one, those that failed, or those not run yet.
   *
   * @returns The launch; the failure carries the code `launch_refused` while a session or another launch runs.
   */
  public launchCampaign(id: string, only?: CampaignLaunchScope): Promise<TestLaunch> {
    return this.#ask<TestLaunch>(`/campaigns/${encodeURIComponent(id)}/launches`, posting(only === undefined ? {} : { only }));
  }

  /** Closes a campaign in progress, for good. */
  public closeCampaign(id: string): Promise<Campaign> {
    return this.#ask<Campaign>(`/campaigns/${encodeURIComponent(id)}/closure`, { method: "POST" });
  }

  /** @returns The schedules, the latest made first, with when each runs next and the latest execution it launched. */
  public schedules(): Promise<ScheduleList> {
    return this.#ask<ScheduleList>("/schedules");
  }

  /**
   * Makes a schedule, active.
   *
   * @returns The schedule; the failure carries the code `schedule_refused` for a time, a day, a campaign or an environment that is none.
   */
  public planSchedule(plan: SchedulePlan): Promise<Schedule> {
    return this.#ask<Schedule>("/schedules", posting(plan));
  }

  /** Pauses a schedule; the failure carries the code `unknown_schedule` when the instance keeps none under the identifier. */
  public pauseSchedule(id: string): Promise<Schedule> {
    return this.#ask<Schedule>(`/schedules/${encodeURIComponent(id)}/pause`, { method: "POST" });
  }

  /** Resumes a schedule, which waits for its next occurrence. */
  public resumeSchedule(id: string): Promise<Schedule> {
    return this.#ask<Schedule>(`/schedules/${encodeURIComponent(id)}/resumption`, { method: "POST" });
  }

  /** Removes a schedule; the executions it launched stay. */
  public async removeSchedule(id: string): Promise<void> {
    await this.#answer(`/schedules/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /**
   * Launches tests of the repository as they are, with no agent.
   *
   * @returns The launch, which runs; the failure carries the code `launch_refused` while a session or another launch runs.
   */
  public launch(request: LaunchRequest): Promise<TestLaunch> {
    return this.#ask<TestLaunch>("/launches", posting(request));
  }

  /** @returns The launch of tests that runs in the instance, and the last one that ended. */
  public launches(): Promise<LaunchState> {
    return this.#ask<LaunchState>("/launches");
  }

  /** @returns The domains of the knowledge of the project, as the cartography named them; none before it. */
  public async domains(): Promise<readonly KnowledgeDomain[]> {
    return (await this.#ask<KnowledgeDomainList>("/knowledge/domains")).items;
  }

  /**
   * Renames a domain of the knowledge, excludes it or takes it back.
   *
   * @param id - The identifier of the domain.
   * @param change - What changes.
   * @returns The domain; the failure carries the code `domain_refused` for a name that is empty or too long.
   */
  public changeDomain(id: string, change: DomainChange): Promise<KnowledgeDomain> {
    return this.#ask<KnowledgeDomain>(`/knowledge/domains/${encodeURIComponent(id)}`, { ...posting(change), method: "PATCH" });
  }

  /** @returns The browsers of the instance open, the first opened first. */
  public browsers(): Promise<readonly SharedBrowser[]> {
    return this.#ask<readonly SharedBrowser[]>("/browsers");
  }

  /**
   * Opens a browser of the instance on the user interface of an application in one of its environments.
   *
   * @returns The browser, its page loaded; the failure carries the code `browsing_refused` when it cannot be opened, and why.
   */
  public openBrowser(application: string, environment: string): Promise<SharedBrowser> {
    return this.#ask<SharedBrowser>("/browsers", posting({ application, environment }));
  }

  /**
   * Does a gesture of the person on the page of a browser.
   *
   * @returns The browser, where its page is now; the failure carries the code `browsing_refused` when it cannot be done, and why.
   */
  public act(id: string, gesture: Gesture): Promise<SharedBrowser> {
    return this.#ask<SharedBrowser>(`${browserPath(id)}/gestures`, posting(gesture));
  }

  /**
   * Tells how a test finds an element of the page of a browser, without acting on it.
   *
   * @returns Where the page is, and the element as a test finds it, when a locator tells it apart.
   */
  public designate(id: string, generation: number, node: number): Promise<Designation> {
    return this.#ask<Designation>(`${browserPath(id)}/designation`, posting({ generation, node }));
  }

  /** @returns The browser, with the recording it starts. */
  public startRecording(id: string): Promise<SharedBrowser> {
    return this.#ask<SharedBrowser>(`${browserPath(id)}/recording`, { method: "POST" });
  }

  /** @returns The recording the browser stops, as the instance keeps it. */
  public stopRecording(id: string): Promise<Recording> {
    return this.#ask<Recording>(`${browserPath(id)}/recording`, { method: "DELETE" });
  }

  /** Closes a browser, keeping the recording that runs. */
  public async closeBrowser(id: string): Promise<void> {
    await this.#answer(browserPath(id), { method: "DELETE" });
  }

  /** @returns The navigations recorded, the latest first, each with how many steps it kept. */
  public recordings(): Promise<readonly RecordingSummary[]> {
    return this.#ask<readonly RecordingSummary[]>("/recordings");
  }

  /** @returns A recording, with its steps and the code of each. */
  public recording(id: string): Promise<Recording> {
    return this.#ask<Recording>(`/recordings/${encodeURIComponent(id)}`);
  }

  /**
   * Marks the value of a step of a recording: a secret a variable gives, or data the tests vary; or takes its mark away.
   *
   * @returns The recording, its steps as they are now kept.
   */
  public markStep(id: string, number: number, mark?: StepMark): Promise<Recording> {
    const path = `/recordings/${encodeURIComponent(id)}/steps/${number}/marking`;
    return this.#ask<Recording>(path, mark === undefined ? { method: "DELETE" } : { ...posting(mark), method: "PUT" });
  }

  /**
   * Replays a recording on a browser of its application, step by step.
   *
   * @returns The steps done, until the one that could not be, with why.
   */
  public replay(id: string, recording: string): Promise<Replay> {
    return this.#ask<Replay>(`${browserPath(id)}/replay`, posting({ recording }));
  }

  /**
   * Cuts a step out of a recording: those after it move up a number.
   *
   * @returns The recording, its steps as they are now kept.
   */
  public cutStep(id: string, number: number): Promise<Recording> {
    return this.#ask<Recording>(`/recordings/${encodeURIComponent(id)}/steps/${number}`, { method: "DELETE" });
  }

  /**
   * Makes a block of a recording, written to the test repository and committed.
   *
   * @returns The block, as the catalogue gives it.
   */
  public makeBlock(id: string, title: string): Promise<Block> {
    return this.#ask<Block>(`/recordings/${encodeURIComponent(id)}/block`, posting({ title }));
  }

  /** The answer of the instance to a call, once it is a success. */
  async #answer(path: string, init?: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await this.#fetch(`${API_BASE}${path}`, init);
    } catch {
      throw new ApiError(t("problems.unreachable"), 0, "unreachable");
    }
    if (!response.ok) throw await failureOf(response);
    return response;
  }

  async #ask<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.#answer(path, init);
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError(t("problems.unreadable"), response.status, "error");
    }
  }
}
