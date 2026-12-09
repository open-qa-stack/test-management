import { sessions } from "./0001-sessions.ts";
import { sessionHosts } from "./0002-session-hosts.ts";
import { configurationRevisions } from "./0003-configuration-revisions.ts";
import { knowledgeDocuments } from "./0004-knowledge-documents.ts";
import { executions } from "./0005-executions.ts";
import { executionFailures } from "./0006-execution-failures.ts";
import { testVersions } from "./0007-test-versions.ts";
import { campaigns } from "./0008-campaigns.ts";
import { sessionScopes } from "./0009-session-scopes.ts";
import { campaignSelections } from "./0010-campaign-selections.ts";
import { memories } from "./0011-memories.ts";
import { sessionPurposes } from "./0012-session-purposes.ts";
import { tests } from "./0013-tests.ts";
import { executionEnvironments } from "./0014-execution-environments.ts";
import { campaignDetails } from "./0015-campaign-details.ts";
import { domainSettings } from "./0016-domain-settings.ts";
import { testDecisions } from "./0017-test-decisions.ts";
import { defects } from "./0018-defects.ts";
import { testCorrections } from "./0019-test-corrections.ts";
import { lessons } from "./0020-lessons.ts";
import { decisionVersions } from "./0021-decision-versions.ts";
import { interactiveSessions } from "./0022-interactive-sessions.ts";
import { failureReadings } from "./0023-failure-readings.ts";
import { failureQualifications } from "./0024-failure-qualifications.ts";
import { schedules } from "./0025-schedules.ts";
import { executionSteps } from "./0026-execution-steps.ts";
import { blockCatalog } from "./0027-block-catalog.ts";
import { executionViews } from "./0028-execution-views.ts";
import { testCatalog } from "./0029-test-catalog.ts";
import { reviewCatalog } from "./0030-review-catalog.ts";
import { blockTitles } from "./0031-block-titles.ts";
import { recordings } from "./0032-recordings.ts";
import { sessionPauses } from "./0033-session-pauses.ts";
import { sessionBrowsers } from "./0034-session-browsers.ts";
import { journeyChains } from "./0035-journey-chains.ts";
import { sessionSkips } from "./0036-session-skips.ts";
import { dataRecords } from "./0037-data-records.ts";
import type { Migration } from "kysely/migration";

/**
 * The versioned migrations of the schema, each under its name: they are applied in the order of their names,
 * each one once, and run unchanged on every database the store supports.
 */
export const MIGRATIONS: Readonly<Record<string, Migration>> = {
  "0001_sessions": sessions,
  "0002_session_hosts": sessionHosts,
  "0003_configuration_revisions": configurationRevisions,
  "0004_knowledge_documents": knowledgeDocuments,
  "0005_executions": executions,
  "0006_execution_failures": executionFailures,
  "0007_test_versions": testVersions,
  "0008_campaigns": campaigns,
  "0009_session_scopes": sessionScopes,
  "0010_campaign_selections": campaignSelections,
  "0011_memories": memories,
  "0012_session_purposes": sessionPurposes,
  "0013_tests": tests,
  "0014_execution_environments": executionEnvironments,
  "0015_campaign_details": campaignDetails,
  "0016_domain_settings": domainSettings,
  "0017_test_decisions": testDecisions,
  "0018_defects": defects,
  "0019_test_corrections": testCorrections,
  "0020_lessons": lessons,
  "0021_decision_versions": decisionVersions,
  "0022_interactive_sessions": interactiveSessions,
  "0023_failure_readings": failureReadings,
  "0024_failure_qualifications": failureQualifications,
  "0025_schedules": schedules,
  "0026_execution_steps": executionSteps,
  "0027_block_catalog": blockCatalog,
  "0028_execution_views": executionViews,
  "0029_test_catalog": testCatalog,
  "0030_review_catalog": reviewCatalog,
  "0031_block_titles": blockTitles,
  "0032_recordings": recordings,
  "0033_session_pauses": sessionPauses,
  "0034_session_browsers": sessionBrowsers,
  "0035_journey_chains": journeyChains,
  "0036_session_skips": sessionSkips,
  "0037_data_records": dataRecords,
};
