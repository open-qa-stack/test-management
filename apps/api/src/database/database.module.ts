import { Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import {
  CampaignStore,
  ConfigurationStore,
  Database,
  DatabaseStatus,
  DocumentStore,
  DomainSettingStore,
  BlockCatalogStore,
  DataRecordStore,
  ExecutionStore,
  InstanceDatabase,
  LessonStore,
  MemoryStore,
  ScheduleStore,
  SchemaMigrations,
  SessionStore,
  DefectStore,
  RecordingStore,
  ReviewCatalogStore,
  TestCatalogStore,
  TestDecisionStore,
  TestStore,
} from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { SchemaCheck } from "./schema-check.ts";

/**
 * Provides the database of the instance as the store assembles it for every process that reaches it, and
 * each of its parts to whoever needs one — the connection, the migrations, their status, the stores of the
 * sessions, of the configuration, of the documents of the knowledge sources, of the executions of tests, of the campaigns, of the memories of the agents and of the tests under their identifiers; checks its schema at startup, and closes its connections when the instance stops.
 */
@Module({
  providers: [
    {
      provide: InstanceDatabase,
      useFactory: (configuration: ApiConfiguration) => new InstanceDatabase(configuration.database, new Logger("Database")),
      inject: [ApiConfiguration],
    },
    { provide: Database, useFactory: (instance: InstanceDatabase) => instance.database, inject: [InstanceDatabase] },
    { provide: SchemaMigrations, useFactory: (instance: InstanceDatabase) => instance.migrations, inject: [InstanceDatabase] },
    { provide: DatabaseStatus, useFactory: (instance: InstanceDatabase) => instance.status, inject: [InstanceDatabase] },
    { provide: SessionStore, useFactory: (instance: InstanceDatabase) => instance.sessions, inject: [InstanceDatabase] },
    { provide: ConfigurationStore, useFactory: (instance: InstanceDatabase) => instance.configuration, inject: [InstanceDatabase] },
    { provide: DocumentStore, useFactory: (instance: InstanceDatabase) => instance.documents, inject: [InstanceDatabase] },
    { provide: DomainSettingStore, useFactory: (instance: InstanceDatabase) => instance.domainSettings, inject: [InstanceDatabase] },
    { provide: ExecutionStore, useFactory: (instance: InstanceDatabase) => instance.executions, inject: [InstanceDatabase] },
    { provide: BlockCatalogStore, useFactory: (instance: InstanceDatabase) => instance.blockCatalog, inject: [InstanceDatabase] },
    { provide: DataRecordStore, useFactory: (instance: InstanceDatabase) => instance.dataRecords, inject: [InstanceDatabase] },
    { provide: TestCatalogStore, useFactory: (instance: InstanceDatabase) => instance.testCatalog, inject: [InstanceDatabase] },
    { provide: CampaignStore, useFactory: (instance: InstanceDatabase) => instance.campaigns, inject: [InstanceDatabase] },
    { provide: ScheduleStore, useFactory: (instance: InstanceDatabase) => instance.schedules, inject: [InstanceDatabase] },
    { provide: MemoryStore, useFactory: (instance: InstanceDatabase) => instance.memory, inject: [InstanceDatabase] },
    { provide: LessonStore, useFactory: (instance: InstanceDatabase) => instance.lessons, inject: [InstanceDatabase] },
    { provide: TestStore, useFactory: (instance: InstanceDatabase) => instance.tests, inject: [InstanceDatabase] },
    { provide: TestDecisionStore, useFactory: (instance: InstanceDatabase) => instance.testDecisions, inject: [InstanceDatabase] },
    { provide: ReviewCatalogStore, useFactory: (instance: InstanceDatabase) => instance.reviewCatalog, inject: [InstanceDatabase] },
    { provide: DefectStore, useFactory: (instance: InstanceDatabase) => instance.defects, inject: [InstanceDatabase] },
    { provide: RecordingStore, useFactory: (instance: InstanceDatabase) => instance.recordings, inject: [InstanceDatabase] },
    SchemaCheck,
  ],
  exports: [
    InstanceDatabase,
    Database,
    SchemaMigrations,
    DatabaseStatus,
    SessionStore,
    ConfigurationStore,
    DocumentStore,
    DomainSettingStore,
    BlockCatalogStore,
    DataRecordStore,
    ExecutionStore,
    CampaignStore,
    ScheduleStore,
    LessonStore,
    MemoryStore,
    TestStore,
    TestCatalogStore,
    TestDecisionStore,
    ReviewCatalogStore,
    DefectStore,
    RecordingStore,
  ],
})
export class DatabaseModule implements OnApplicationShutdown {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  /** Closes every connection to the database, once nothing uses them any more. */
  async onApplicationShutdown(): Promise<void> {
    await this.#database.close();
  }
}
