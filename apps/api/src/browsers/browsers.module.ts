import { Module } from "@nestjs/common";
import { Configuration, RecordingBlocks, RepositoryBlocks, Secrets, SharedBrowsers } from "@open-qa-stack/engine";
import { RecordingStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { BlocksModule } from "../blocks/blocks.module.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { RepositoryConfigurationModule } from "../repository-configuration/repository-configuration.module.ts";
import { StreamPace } from "../sessions/stream-pace.ts";
import { BrowserStreams } from "./browser-streams.ts";
import { BrowsersController } from "./browsers.controller.ts";
import { RecordingsController } from "./recordings.controller.ts";

/**
 * The routes of the browsers of the instance a person drives from the console, and of the navigations recorded on them,
 * over the operations of the engine: the browsers are held by this process, which closes them, and keeps the recordings
 * that run, when it stops. The routes hold no rule of their own.
 */
@Module({
  imports: [DatabaseModule, RepositoryConfigurationModule, BlocksModule],
  controllers: [BrowsersController, RecordingsController],
  providers: [
    BrowserStreams,
    StreamPace,
    {
      provide: SharedBrowsers,
      // The credentials of the test accounts are read as the sessions read them: the environment of the API, completed
      // with the values saved in the settings.
      inject: [ApiConfiguration, Configuration, RecordingStore, Secrets],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, recordings: RecordingStore, env: Secrets) =>
        new SharedBrowsers({ repository, configuration, recordings, env }),
    },
    {
      provide: RecordingBlocks,
      inject: [ApiConfiguration, Configuration, RecordingStore, RepositoryBlocks],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, recordings: RecordingStore, blocks: RepositoryBlocks) =>
        new RecordingBlocks({ repository, configuration, recordings, blocks }),
    },
  ],
  // The sessions are asked from a browser a person shows the agents.
  exports: [SharedBrowsers],
})
export class BrowsersModule {}
