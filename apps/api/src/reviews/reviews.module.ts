import { Module } from "@nestjs/common";
import { Configuration, DesignedTests, RepositoryTests, Sessions, TestReviews } from "@open-qa-stack/engine";
import { BlockCatalogStore, ConfigurationStore, LessonStore, ReviewCatalogStore, TestDecisionStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { RepositoryConfigurationModule } from "../repository-configuration/repository-configuration.module.ts";
import { SessionsModule } from "../sessions/sessions.module.ts";
import { TestsModule } from "../tests/tests.module.ts";
import { ReviewsController } from "./reviews.controller.ts";
import { ReviewsLifecycle } from "./reviews-lifecycle.ts";

/**
 * The routes of the review of the tests the agents wrote, over the operation of the engine that reads them as the
 * database of the instance keeps them from the designs of the test repository — read again when the API starts — and
 * from what a person decided of each, and resumes in the turn of the sessions this process hosts the one that wrote a
 * test to correct it. The routes hold no rule of their own.
 */
@Module({
  imports: [DatabaseModule, SessionsModule, TestsModule, RepositoryConfigurationModule],
  controllers: [ReviewsController],
  providers: [
    {
      provide: DesignedTests,
      // The configuration in force is taken from its file when the database keeps none yet, as the API starts.
      inject: [ApiConfiguration, Configuration, ReviewCatalogStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, catalogs: ReviewCatalogStore) =>
        new DesignedTests({ repository, configuration, catalogs }),
    },
    {
      provide: TestReviews,
      inject: [ApiConfiguration, ConfigurationStore, TestDecisionStore, Sessions, DesignedTests, LessonStore, RepositoryTests, BlockCatalogStore],
      useFactory: (
        { repository }: ApiConfiguration,
        configuration: ConfigurationStore,
        decisions: TestDecisionStore,
        sessions: Sessions,
        designs: DesignedTests,
        lessons: LessonStore,
        tests: RepositoryTests,
        blocks: BlockCatalogStore,
      ) => new TestReviews({ repository, configuration, decisions, sessions, designs, lessons, tests, blocks }),
    },
    ReviewsLifecycle,
  ],
  exports: [DesignedTests],
})
export class ReviewsModule {}
