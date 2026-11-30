import { Logger, Module } from "@nestjs/common";
import { Campaigns, Configuration, Schedules, Sessions } from "@open-qa-stack/engine";
import { CampaignStore, ExecutionStore, ScheduleStore } from "@open-qa-stack/store";
import { CampaignsModule } from "../campaigns/campaigns.module.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { RepositoryConfigurationModule } from "../repository-configuration/repository-configuration.module.ts";
import { SessionsModule } from "../sessions/sessions.module.ts";
import { SchedulesController } from "./schedules.controller.ts";
import { SchedulesLifecycle } from "./schedules-lifecycle.ts";

/**
 * The routes of the schedules, over the operations of the engine, which keep them in the database of the instance and
 * launch their tests, at each of their occurrences, in the turn of the sessions this process hosts.
 */
@Module({
  imports: [DatabaseModule, RepositoryConfigurationModule, SessionsModule, CampaignsModule],
  controllers: [SchedulesController],
  providers: [
    SchedulesLifecycle,
    {
      provide: Schedules,
      inject: [ScheduleStore, ExecutionStore, CampaignStore, Configuration, Sessions, Campaigns],
      useFactory: (
        store: ScheduleStore,
        executions: ExecutionStore,
        campaigns: CampaignStore,
        configuration: Configuration,
        launcher: Sessions,
        campaignLauncher: Campaigns,
      ) => new Schedules({ store, executions, campaigns, configuration, launcher, campaignLauncher, logger: new Logger("Schedules") }),
    },
  ],
})
export class SchedulesModule {}
