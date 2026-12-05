import { Module } from "@nestjs/common";
import { Configuration, RepositoryTests, TestReadings, TestSources } from "@open-qa-stack/engine";
import { ConfigurationStore, ExecutionStore, TestCatalogStore, TestStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { BrowsersModule } from "../browsers/browsers.module.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { ExecutionsModule } from "../executions/executions.module.ts";
import { RepositoryConfigurationModule } from "../repository-configuration/repository-configuration.module.ts";
import { TestsController } from "./tests.controller.ts";
import { TestsLifecycle } from "./tests-lifecycle.ts";

/**
 * The routes of the tests of the test repository, over the operations of the engine that keep them in the database of
 * the instance as their files under the folder of the applications of the configuration in force tell them, read again
 * when the API starts, in steps from the reports of their runs, and by
 * the executions the instance keeps of them; and of their source, which a person reads and changes. The routes hold no
 * rule of their own.
 */
@Module({
  // A run of a test is kept as a recording, as the browsers of the instance keep them.
  imports: [BrowsersModule, DatabaseModule, ExecutionsModule, RepositoryConfigurationModule],
  controllers: [TestsController],
  providers: [
    {
      provide: RepositoryTests,
      // The configuration in force is taken from its file when the database keeps none yet, as the API starts.
      inject: [ApiConfiguration, Configuration, TestStore, TestCatalogStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, identities: TestStore, catalogs: TestCatalogStore) =>
        new RepositoryTests({ repository, configuration, identities, catalogs }),
    },
    TestsLifecycle,
    {
      provide: TestSources,
      inject: [ApiConfiguration, ConfigurationStore, RepositoryTests, TestStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: ConfigurationStore, tests: RepositoryTests, identities: TestStore) =>
        new TestSources({ repository, configuration, tests, identities }),
    },
    {
      provide: TestReadings,
      inject: [ApiConfiguration, ConfigurationStore, ExecutionStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: ConfigurationStore, executions: ExecutionStore) =>
        new TestReadings(repository, configuration, executions),
    },
  ],
  exports: [RepositoryTests],
})
export class TestsModule {}
