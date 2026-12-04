import { Module } from "@nestjs/common";
import { Campaigns, RepositoryTests, Sessions } from "@open-qa-stack/engine";
import { CampaignStore, ExecutionStore } from "@open-qa-stack/store";
import { DatabaseModule } from "../database/database.module.ts";
import { SessionsModule } from "../sessions/sessions.module.ts";
import { TestsModule } from "../tests/tests.module.ts";
import { CampaignsController } from "./campaigns.controller.ts";

/**
 * The routes of the campaigns, over the operations of the engine, which keep them in the database of the instance, check
 * their tests against those of the test repository the instance keeps, and launch them in the turn of the sessions this process hosts.
 */
@Module({
  imports: [DatabaseModule, SessionsModule, TestsModule],
  controllers: [CampaignsController],
  providers: [
    {
      provide: Campaigns,
      inject: [CampaignStore, ExecutionStore, RepositoryTests, Sessions],
      useFactory: (store: CampaignStore, executions: ExecutionStore, tests: RepositoryTests, sessions: Sessions) =>
        new Campaigns({ store, executions, tests, launcher: sessions }),
    },
  ],
  exports: [Campaigns],
})
export class CampaignsModule {}
