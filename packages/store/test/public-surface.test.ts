import assert from "node:assert/strict";
import { describe, it } from "vitest";
import * as store from "../src/index.ts";

describe("the package", () => {
  it("gives the connection, the migrations, the stores of the catalogue of the blocks, of the sessions, of the configuration, of the documents, of the executions, of the campaigns, of the schedules, of the settings of the domains, of the memories, of the tests and of their catalogue, of the tests the designs wrote, of the recordings, of the records the agents called, and the database of an instance assembled from them, and nothing of its tables", () => {
    assert.deepEqual(Object.keys(store).sort(), [
      "BlockCatalogStore",
      "CampaignStore",
      "ConfigurationStore",
      "DATABASE_URL_VARIABLE",
      "DataRecordStore",
      "Database",
      "DatabaseStatus",
      "DatabaseUnavailableError",
      "DatabaseUrl",
      "DefectStore",
      "DocumentStore",
      "DomainSettingStore",
      "ExecutionStore",
      "InstanceDatabase",
      "LessonStore",
      "MemoryStore",
      "PendingMigrationsError",
      "RecordingStore",
      "ReviewCatalogStore",
      "ScheduleStore",
      "SchemaMigrations",
      "SessionStore",
      "TestCatalogStore",
      "TestDecisionStore",
      "TestStore",
      "instanceDatabaseUrl",
      "runMigrations",
    ]);
  });
});
