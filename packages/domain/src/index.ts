export type { AgentEvent, TerminalEvent } from "./agent/agent-event.ts";
export { AGENT_KEYS, type AgentKey } from "./agent/agent-key.ts";
export { MAX_REPLACED_PROMPT, missingVariables, replacedPrompt, type AgentPrompt, type AgentPromptList, type ReplacedPrompt } from "./agent/agent-prompt.ts";
export type { CharterRuleList, CharterRuleView } from "./charter/charter-rule-view.ts";
export { MAX_TEAM_INSTRUCTIONS, teamInstructions, type AgentSettings, type AgentsSettings } from "./agent/team-instructions.ts";
export type { AgentRuntime, SessionOptions } from "./agent/agent-runtime.ts";
export type { AgentSession } from "./agent/agent-session.ts";
export { AgentRuntimeError } from "./agent/errors/agent-runtime-error.ts";
export { ModelResponseError } from "./agent/errors/model-response-error.ts";
export { ModelKeyRefusedError } from "./agent/errors/model-key-refused-error.ts";
export { ModelUnreachableError } from "./agent/errors/model-unreachable-error.ts";
export { ReplayMissError } from "./agent/errors/replay-miss-error.ts";
export { SessionClosedError } from "./agent/errors/session-closed-error.ts";
export type { StopReason, TaskCounters, TaskLimits } from "./agent/task-limits.ts";
export type { JsonSchema, ToolDefinition } from "./agent/tool-definition.ts";
export { FinalToolResult } from "./agent/final-tool-result.ts";
export { isRecord, parseJson, textOf } from "./json.ts";
export { byCodeUnits } from "./text-order.ts";
export { imageTokens, PIXELS_PER_TOKEN } from "./image/image-tokens.ts";
export { ImageToolResult, MAX_RESULT_IMAGES } from "./image/image-tool-result.ts";
export { pngSize, type ImageSize } from "./image/png-size.ts";
export type { CharterFinding, CompilerFinding, FindingPosition, ProposedTest, TestCheck, TestFinding } from "./test/test-check.ts";
export type { Verdict } from "./test/verdict.ts";
export type { CommandOutcome, CommandRunner, StepCommand } from "./test/command-runner.ts";
export { lockedPlaywrightVersion } from "./test/playwright-version.ts";
export type { AttemptStatus, ListedTest, ReportedAttempt, ReportedStatus, ReportedTest } from "./test/reported-test.ts";
export {
  attemptErrors,
  reportEntries,
  type JsonAttachment,
  type JsonError,
  type JsonResult,
  type JsonSpec,
  type JsonStep,
  type JsonSuite,
  type JsonTest,
  type ReportEntry,
} from "./report/json-report.ts";
export { reportedFile, reportedPath } from "./report/reported-path.ts";
export { qaViews, type QaBlock, type QaCapture, type QaDetails, type QaStep, type QaStepRole, type QaView, type QaViews } from "./report/qa-view.ts";
export { networkFailureAddresses, rateLimited, testVerdicts, type RunFacts, type TestVerdict } from "./test/test-verdicts.ts";
export type { TestReference, TestRunner, TestTrial, TriedTest } from "./test/test-runner.ts";
export type {
  DuplicateOrigin,
  PlanDecision,
  PlanEnd,
  ExpectedElement,
  PlannedLine,
  PlannedExpect,
  PlannedScenario,
  PlannedScreenshot,
  PlannedStep,
  PlanReview,
  AnswerValue,
  ScenarioCase,
  ScenarioEffect,
  ScenarioKind,
  ScenarioLevel,
  ScenarioSource,
  ScenarioValue,
  SetAsideScenario,
  TestPlan,
  UncoveredRequest,
} from "./test/test-plan.ts";
export { scenarioKindOf, SCREEN_KINDS } from "./test/test-plan.ts";
export { activityRefusal, type EnvironmentActivity } from "./config/environment-activity.ts";
export { leftDataOf, MAX_RESET_INSTRUCTIONS, resetApplications, resetCommandOf, resetInstructionsOf, restoredApplications } from "./config/data-reset.ts";
export { coversPage, forbiddenAreas, forbiddenElements, forbiddenPage } from "./config/forbidden-areas.ts";
export { DEFAULT_GUARDRAIL_MINUTES, DEFAULT_IDLE_ROUNDS, DEFAULT_TASK_MINUTES, resolveLimits } from "./config/autonomy.ts";
export { apiUrlVariable, baseUrlVariable } from "./config/base-url-variable.ts";
export { attachmentsOf, isProjectWide, isReadIn, sourceApplications } from "./config/knowledge-reach.ts";
export { declaredValues, declaredVariables, secretVariables, type DeclaredVariable, type VariableSections } from "./config/declared-variables.ts";
export { configurationRefusal } from "./config/missing-variable.ts";
export { CONFIG_FILE_NAME, DATABASE_FILE_NAME, STATE_DIR_NAME } from "./config/file-names.ts";
export { configurationText } from "./config/configuration-text.ts";
export { DEFAULT_LANGUAGE, LANGUAGES, languageOf } from "./config/language.ts";
export type { ModelRole, RoleModel, RoleModels } from "./config/types.ts";
export { MODEL_ROLES, roleConfig, roleModel } from "./config/role-model.ts";
export { readsImages } from "./config/model-capabilities.ts";
export type { ModelChoice, ModelConnectionCheck } from "./config/model-connection.ts";
export type { AddressCheck } from "./config/address-check.ts";
export { GITHUB_COPILOT_URL, modelOrigin, type ModelOrigin } from "./config/model-origin.ts";
export { MODEL_PROVIDERS, providerOf, type ModelProvider } from "./config/model-providers.ts";
export { CHARTER_RULE_ID_PATTERN, configSchema, CONTAINER_NAME_PATTERN, ENV_VAR_PATTERN, SLUG_PATTERN } from "./config/schema.ts";
export { testFolders } from "./config/test-folders.ts";
export type * from "./config/types.ts";
export {
  declaredStateDir,
  DEFAULT_REPOSITORY,
  isKnowledgeSource,
  isModel,
  resolvedConfig,
  validateConfig,
  type EnvironmentVariables,
} from "./config/validate.ts";
export { knowledgeBaseSourceApplications } from "./knowledge-base/knowledge-base-source-applications.ts";
export { placementErrors, unplacedItems, type SourceInventory } from "./knowledge-base/placement.ts";
export { knowledgeBaseSchema, domainSubmissionSchema } from "./knowledge-base/schema.ts";
export type * from "./knowledge-base/types.ts";
export { validateKnowledgeBase, validateDomainSubmission } from "./knowledge-base/validate.ts";
export { sourceCardSchema, sourceCardSubmissionSchema } from "./source-card/schema.ts";
export type * from "./source-card/types.ts";
export { validateSourceCard, validateSourceCardSubmission } from "./source-card/validate.ts";
export { placementSubmissionSchema, sourceManifestSchema } from "./source-manifest/schema.ts";
export type * from "./source-manifest/types.ts";
export { validatePlacementSubmission, validateSourceManifest } from "./source-manifest/validate.ts";
export {
  API_TESTS_FOLDER,
  applicationClass,
  applicationPages,
  PAGES_FOLDER,
  PAGES_INDEX,
  screenMember,
  SHARED_FOLDER,
  type ScreenClass,
} from "./test-repository/application-pages.ts";
export { applicationVariable, camelName, className } from "./test-repository/application-variable.ts";
export { appsFrom, sharedFixtures } from "./test-repository/shared-fixtures.ts";
export { ENVIRONMENT_VARIABLE, GLOBAL_SETUP_FILE, PLAYWRIGHT_CONFIG, PLAYWRIGHT_CONFIG_MARK } from "./test-repository/playwright-config.ts";
export { GLOBAL_SETUP } from "./test-repository/global-setup.ts";
export { DATABASE_CLEANUP, DATABASE_CLEANUP_FILE, DATABASE_CLEANUP_PACKAGES } from "./test-repository/database-cleanup.ts";
export { tabVariable } from "./test-repository/tab-variable.ts";
export { ExitCode, type ExitCodeValue } from "./run/exit-code.ts";
export type { ModelUsage } from "./run/model-usage.ts";
export { PERSON_TAG, personTags, type PersonMessage } from "./run/person-message.ts";
export { entryLine, SKIPPABLE_STEPS, type RunEntry, type RunScope, type SkippableStep, type Step } from "./run/run-entry.ts";
export type { BatchEnd, DesignBatch, RunState } from "./run/run-state.ts";
export { runFolderDate, runIdAt, RUNS_FOLDER, traceFile, TRACES_FOLDER } from "./run/state-folder.ts";
export { withoutClosing } from "./run/tag-closing.ts";
export type { HarnessEvent, PhaseOutcome, TracedAgentEvent, TraceLine, TracePhase } from "./run/trace-line.ts";
export { journalLine, traceLine } from "./run-thread/run-lines.ts";
export { sessionResultOf } from "./run-thread/run-result.ts";
export { RunThread } from "./run-thread/run-thread.ts";
export type { CommandStep, RelayedPhase, RunLine, RunLineEvent } from "./run-thread/thread-line.ts";
export { MessageNotPendingError } from "./session-life/message-not-pending-error.ts";
export type { PendingMessage } from "./session-life/pending-message.ts";
export type { AddressedCommand, SessionCommand } from "./session-life/session-command.ts";
export type { AskedOpening, SessionCommands } from "./session-life/session-commands.ts";
export { SessionEndedError } from "./session-life/session-ended-error.ts";
export { accepts, ASKED_STATE, isTerminal, nextState, refusalOf, SESSION_LIFE } from "./session-life/session-life.ts";
export type { SessionQueries } from "./session-life/session-queries.ts";
export type { SessionRefusal } from "./session-life/session-refusal.ts";
export { SessionStateError } from "./session-life/session-state-error.ts";
export type { SessionStorePort } from "./session-life/session-store-port.ts";
export { UnknownSessionError } from "./session-life/unknown-session-error.ts";
export type { ConfigurationCommands } from "./configuration-life/configuration-commands.ts";
export type { ConfigurationQueries } from "./configuration-life/configuration-queries.ts";
export type { ConfigurationRevision, RevisionEntry, RevisionOrigin, RevisionSummary } from "./configuration-life/configuration-revision.ts";
export type { ConfigurationStorePort } from "./configuration-life/configuration-store-port.ts";
export type { ConfigurationView } from "./configuration-life/configuration-view.ts";
export { fileStateOf, type FileState } from "./configuration-life/file-state.ts";
export { InvalidConfigurationError } from "./configuration-life/invalid-configuration-error.ts";
export { NoConfigurationError } from "./configuration-life/no-configuration-error.ts";
export { revisionDocument, type RevisionDocument } from "./configuration-life/revision-document.ts";
export { StaleRevisionError } from "./configuration-life/stale-revision-error.ts";
export type { DocumentStorePort } from "./knowledge-documents/document-store-port.ts";
export { InvalidDocumentsError } from "./knowledge-documents/invalid-documents-error.ts";
export type { DocumentEntry, DocumentList, StoredDocument, StoredDocumentSummary } from "./knowledge-documents/stored-document.ts";
export type { RepositoryTest, RepositoryTestAnomaly, RepositoryTestList } from "./repository-tests/repository-test.ts";
export type {
  Execution,
  ExecutionFailure,
  ExecutionList,
  ExecutionOrigin,
  ExecutionOutcome,
  ExecutionQuery,
  ExecutionResult,
  ExecutionVerdict,
  TestExecution,
  TestExecutionList,
  LastVerdict,
  LastVerdictList,
} from "./executions/execution.ts";
export { EXECUTION_ORIGINS } from "./executions/execution.ts";
export { QualificationRefusedError } from "./executions/qualification-refused-error.ts";
export { changedUnder, updateRequest } from "./executions/update-request.ts";
export {
  FAILURE_QUALIFICATIONS,
  MAX_READING_CAUSE,
  MAX_READING_SOURCES,
  MAX_READING_TEXT,
  MAX_SOURCE_REFERENCE,
  READING_SOURCE_KINDS,
  MAX_QUALIFICATION_COMMENT,
  failureReadingOf,
  isFailureReading,
  qualificationDraftOf,
  type HumanQualification,
  type QualificationDraft,
  type FailureQualification,
  type FailureReading,
  type ReadingSource,
  type ReadingSourceKind,
  type ResultReading,
  type ExecutionReading,
  type UnavailableReading,
} from "./executions/failure-reading.ts";
export { versionStep, type TestVersion, type TestVersionList, type VersionStep } from "./executions/test-version.ts";
export { UnknownExecutionError } from "./executions/unknown-execution-error.ts";
export type { EndedLaunch, FinishedTest, LaunchProgress, LaunchRequest, LaunchState, TestLaunch } from "./executions/test-launch.ts";
export { LaunchRefusedError } from "./executions/launch-refused-error.ts";
export { launchProgress } from "./executions/launch-progress.ts";
export { scopedConfig, type ScopedConfig } from "./sessions/scoped-config.ts";
export type {
  Campaign,
  CampaignCounts,
  CampaignDetails,
  CampaignLaunchScope,
  CampaignList,
  CampaignOverview,
  CampaignPlan,
  CampaignProgress,
  CampaignResult,
  CampaignStatus,
  CampaignTest,
  CampaignVerdict,
} from "./campaigns/campaign.ts";
export { CAMPAIGN_DETAILS } from "./campaigns/campaign.ts";
export {
  campaignCounts,
  campaignResults,
  campaignTransition,
  campaignWindow,
  campaignVerdict,
  chosenTests,
  failureStanding,
  type FailureStanding,
} from "./campaigns/campaign-rules.ts";
export { CampaignRefusedError } from "./campaigns/campaign-refused-error.ts";
export { UnknownCampaignError } from "./campaigns/unknown-campaign-error.ts";
export type { Schedule, ScheduleDay, ScheduleList, ScheduleOccurrence, ScheduleOverview, SchedulePlan, ScheduleTiming } from "./schedules/schedule.ts";
export { SCHEDULE_DAYS } from "./schedules/schedule.ts";
export { nextOccurrence, schedulePlan } from "./schedules/schedule-rules.ts";
export { ScheduleRefusedError } from "./schedules/schedule-refused-error.ts";
export { UnknownScheduleError } from "./schedules/unknown-schedule-error.ts";
export type { ScheduleStorePort } from "./schedules/schedule-store-port.ts";
export { OPERATIONS, SCREEN_OPERATIONS, operationIds, type OperationId } from "./operations/operations.ts";
export { declaredSecrets } from "./secrets/declared-secrets.ts";
export type { SourceCheck } from "./knowledge-check/source-check.ts";
export type { CartographyState, MappedSource, MappingState } from "./knowledge-check/knowledge-mapping.ts";
export type { KnowledgeRemap } from "./knowledge-check/knowledge-remap.ts";
export { SecretRefusedError } from "./secrets/secret-refused-error.ts";
export type { SecretKind, SecretList, SecretSource, SecretState } from "./secrets/secret-state.ts";
export { UnknownSecretError } from "./secrets/unknown-secret-error.ts";
export type { CampaignStorePort } from "./campaigns/campaign-store-port.ts";
export { resultChange, type ResultChange } from "./executions/result-change.ts";
export { executionResults } from "./executions/execution-results.ts";
export { failureScreenshots, type FailureScreenshot } from "./executions/failure-screenshots.ts";
export type { ExecutionStorePort, KeptView, ReportReading } from "./executions/execution-store-port.ts";
export { testFacets, type TestFacets } from "./repository-tests/test-facets.ts";
export type { TestReading } from "./repository-tests/test-reading.ts";
export { UnknownCaptureError } from "./repository-tests/unknown-capture-error.ts";
export { UnknownTraceError } from "./repository-tests/unknown-trace-error.ts";
export { TEST_ID_TAG, testIdOf, testIdTag } from "./repository-tests/test-id.ts";
export { MAX_TEST_TEXT, stepWording, textRefusal, type TestChange, type TestEdit, type TestSource } from "./repository-tests/test-change.ts";
export { UnknownTestError } from "./repository-tests/unknown-test-error.ts";
export { TestChangeRefusedError } from "./repository-tests/test-change-refused-error.ts";
export type { IdentifiedTest, TestPlace, TestStorePort } from "./repository-tests/test-store-port.ts";
export type { TestCatalog, TestCatalogStorePort } from "./repository-tests/test-catalog-store-port.ts";
export { isStoredDocuments, STORED_DOCUMENTS_FOLDER, storedDocumentSources, storedDocumentsPath } from "./knowledge-documents/stored-documents-path.ts";
export { UnknownDocumentError } from "./knowledge-documents/unknown-document-error.ts";
export { UnknownDocumentSourceError } from "./knowledge-documents/unknown-document-source-error.ts";
export {
  DOCUMENT_EXTENSIONS,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_NAME_LENGTH,
  MAX_DOCUMENTS_PER_UPLOAD,
  readUpload,
  uploadErrors,
  type ReceivedFile,
  type UploadedFile,
  type UploadReading,
} from "./knowledge-documents/uploaded-documents.ts";
export { settledKnowledgeBase, type DomainChange, type DomainSetting } from "./knowledge-base/domain-setting.ts";
export type { DomainSettingStorePort } from "./knowledge-base/domain-setting-store-port.ts";
export { SET_ASIDE_REASONS } from "./test-review/test-review.ts";
export type {
  ProposedFile,
  ReviewedTest,
  ReviewQueue,
  ReviewRemark,
  ReplayedTest,
  ReviewStatus,
  SetAsideReason,
  TestDecision,
  TestProposal,
} from "./test-review/test-review.ts";
export type { TestDecisionStorePort } from "./test-review/test-decision-store-port.ts";
export type { DesignedProposal, ReviewCatalogStorePort } from "./test-review/review-catalog-store-port.ts";
export { UnknownProposalError } from "./test-review/unknown-proposal-error.ts";
export { updatedBlocks, type UpdatedBlocks } from "./test-review/updated-blocks.ts";
export { blocksInReview, type BlockInReview } from "./test-review/blocks-in-review.ts";
export { blockOrderRefusal, borrowedBlocks, followersOf, type BlockedProposal, type BorrowedBlock, type NewBlock } from "./test-review/block-order.ts";
export {
  DEFECT_SEVERITIES,
  defectReportOf,
  defectStatusOf,
  MAX_DEFECT_DESCRIPTION,
  MAX_DEFECT_TITLE,
  type Defect,
  type DefectList,
  type DefectReport,
  type DefectSeverity,
  type DefectStage,
  type DefectStatus,
  type DefectTest,
  type BlockedCampaign,
  type ListedDefect,
} from "./defects/defect.ts";
export { UnknownDefectError } from "./defects/unknown-defect-error.ts";
export { DefectRefusedError } from "./defects/defect-refused-error.ts";
export { DEFECT_LIFE, defectMovesFrom, defectRefusalOf, type DefectEvent } from "./defects/defect-life.ts";
export { REVIEW_LIFE, reviewRefusalOf, reviewStatusAfter, type ReviewEvent } from "./test-review/review-life.ts";
export type { DefectStorePort } from "./defects/defect-store-port.ts";
export { ReviewRefusedError } from "./test-review/review-refused-error.ts";
export { StaleVersionError } from "./versions/stale-version-error.ts";
export { readVersionOf } from "./versions/read-version.ts";
export {
  MAX_CORRECTION,
  MAX_SET_ASIDE_NOTE,
  reviewCorrectionOf,
  reviewDecisionOf,
  type CorrectedTest,
  type DecidedTest,
  type ReviewCorrection,
  type ReviewDecision,
} from "./test-review/review-decision.ts";
export { DomainRefusedError } from "./knowledge-base/domain-refused-error.ts";
export { UnknownDomainError } from "./knowledge-base/unknown-domain-error.ts";
export type { KnowledgeDomain, KnowledgeDomainList, KnowledgeDomainSource } from "./knowledge-base/knowledge-domain.ts";
export {
  GENERAL_DOMAIN,
  MEMORY_KINDS,
  type FoundMemory,
  type Memory,
  type MemoryContent,
  type MemoryFilter,
  type MemoryKind,
  type MemoryOrigin,
  type MemoryQuery,
} from "./memory/memory.ts";
export { closeMemories, MAX_CLOSE_MEMORIES, rankMemories } from "./memory/memory-ranking.ts";
export {
  LESSON_KINDS,
  LESSON_TARGETS,
  lessonDraftOf,
  lessonsFor,
  lessonsRule,
  MAX_LESSON,
  type Lesson,
  type LessonDraft,
  type LessonKind,
  type LessonTarget,
} from "./lessons/lesson.ts";
export type { LessonStorePort } from "./lessons/lesson-store-port.ts";
export { memoryChangeOf, type MemoryChange, type MemoryItem, type MemoryItemType, type MemoryList } from "./lessons/memory-item.ts";
export { UnknownMemoryError } from "./lessons/unknown-memory-error.ts";
export { MemoryRefusedError } from "./lessons/memory-refused-error.ts";
export type { MemoryStorePort } from "./memory/memory-store-port.ts";
export type { RepositoryPreparation, RepositoryState } from "./test-repository/repository-setup-state.ts";
export type { Block, BlockAnomaly, BlockCatalog, BlockFile, BlockInput, BlockState, BlockUse, ExportedFunction, ImportingFile } from "./blocks/block.ts";
export { BLOCK_ID_TAG, blockIdOf } from "./blocks/block-id.ts";
export { blockStates, stateTitles, type BlockTitles } from "./blocks/block-states.ts";
export type { BlockCatalogStorePort } from "./blocks/block-catalog-store-port.ts";
export type { DataRecord, DataRecordState, DataRecordUser } from "./test-data/data-record.ts";
export type { DataRecordStorePort } from "./test-data/data-record-store-port.ts";
export { executionSteps, type ExecutionStep } from "./executions/execution-steps.ts";
export { capturedIn, executionViews, type ExecutionView, type ExecutionViews, type HeldCapture } from "./executions/execution-views.ts";
export type { RepositorySyncReport } from "./repository/repository-sync-report.ts";
export { blockCatalog } from "./blocks/block-catalog.ts";
export { importedBlocks, importedModule } from "./blocks/imported-blocks.ts";
export { relayOf, relayTitle, type RelayLink } from "./blocks/relay-title.ts";
export type {
  CalledArgument,
  ChainedBlock,
  ChainedRelay,
  CrossedApplication,
  ImportedCall,
  InputSource,
  Journey,
  JourneyCode,
  JourneyData,
  JourneyReading,
  LinkPassage,
  PassedLink,
  RelayStep,
  WrittenExpression,
} from "./blocks/journey.ts";
export { journeyChain, type ChainableBlock } from "./blocks/journey-chain.ts";
export { blockRequirements, type BlockRequirement } from "./blocks/block-requirements.ts";
export { additionRequest, additionSources, sameSource, type AdditionSource, type JourneyAddition } from "./blocks/journey-addition.ts";
export { journeyPassage } from "./blocks/journey-passage.ts";
export { UnknownJourneyError } from "./blocks/unknown-journey-error.ts";
export {
  PRESSED_KEYS,
  type BrowsedPage,
  type SharedBrowserReader,
  type BrowserContext,
  type BrowsingEvent,
  type Designation,
  type Gesture,
  type PressedKey,
  type RecordedStep,
  type Recording,
  type Replay,
  type RecordingSummary,
  type SharedBrowser,
  type StepKind,
  type StepMark,
} from "./browsing/shared-browser.ts";
export type { RecordingStorePort } from "./browsing/recording-store-port.ts";
export { BrowsingRefusedError, UnknownBrowserError, UnknownRecordingError } from "./browsing/browsing-errors.ts";
export { designatedNodeOf, gestureOf, MAX_SCROLL, MAX_TYPED_LENGTH, type DesignatedNode } from "./browsing/gesture.ts";
export { navigationBrief } from "./browsing/navigation-brief.ts";
export { browserBrief } from "./browsing/browser-brief.ts";
export { markedSteps, stepMarkOf } from "./browsing/step-mark.ts";
export { cutSteps } from "./browsing/cut-steps.ts";
export { MAX_BLOCK_TITLE, recordingBlock, type WrittenBlock } from "./browsing/recording-block.ts";
export { withStep } from "./browsing/recorded-steps.ts";
export { MAX_EXPECTED_TEXT, stepOf, type Shown, type StepAction } from "./browsing/step-code.ts";
export {
  locatorElement,
  textCode,
  type FoundElement,
  type HeldElement,
  type LocatedElement,
  type LocatorFilter,
  type TextMatch,
  type TextPattern,
} from "./browsing/locator-element.ts";
export { tracedLocatorCode, tracedSteps, type TracedAction, type TracedLocator, type TracedTab } from "./browsing/traced-steps.ts";
export { replayActionOf, type Given, type ReplayAction, type Shows } from "./browsing/replay-action.ts";
export type { AgentScreenEvent } from "./browsing/agent-screen.ts";
