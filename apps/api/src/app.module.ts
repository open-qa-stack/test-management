import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import type { ApiConfiguration } from "./config/api-configuration.ts";
import { CampaignsModule } from "./campaigns/campaigns.module.ts";
import { ConfigurationModule } from "./config/configuration.module.ts";
import { DatabaseModule } from "./database/database.module.ts";
import { ExecutionsModule } from "./executions/executions.module.ts";
import { HealthModule } from "./health/health.module.ts";
import { KnowledgeModule } from "./knowledge/knowledge.module.ts";
import { ReviewsModule } from "./reviews/reviews.module.ts";
import { DefectsModule } from "./defects/defects.module.ts";
import { MemoryModule } from "./memory/memory.module.ts";
import { TestsModule } from "./tests/tests.module.ts";
import { BlocksModule } from "./blocks/blocks.module.ts";
import { BrowsersModule } from "./browsers/browsers.module.ts";
import { RepositorySyncModule } from "./repository-sync/repository-sync.module.ts";
import { ProblemFilter } from "./problems/problem.filter.ts";
import { SchedulesModule } from "./schedules/schedules.module.ts";
import { RepositoryConfigurationModule } from "./repository-configuration/repository-configuration.module.ts";
import { SessionsModule } from "./sessions/sessions.module.ts";

/** The root module: it imports every module of the API, and answers the errors of all of them with a problem. */
@Module({})
export class AppModule {
  /** @param configuration - The configuration read at startup. */
  static forRoot(configuration: ApiConfiguration): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigurationModule.forRoot(configuration),
        DatabaseModule,
        HealthModule,
        KnowledgeModule,
        RepositoryConfigurationModule,
        SessionsModule,
        TestsModule,
        BlocksModule,
        RepositorySyncModule,
        ReviewsModule,
        DefectsModule,
        MemoryModule,
        ExecutionsModule,
        CampaignsModule,
        SchedulesModule,
        BrowsersModule,
      ],
      providers: [{ provide: APP_FILTER, useClass: ProblemFilter }],
    };
  }
}
