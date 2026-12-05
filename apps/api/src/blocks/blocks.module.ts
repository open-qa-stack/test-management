import { Module } from "@nestjs/common";
import { Configuration, JourneyReadings, RepositoryBlocks, TestReadings } from "@open-qa-stack/engine";
import { BlockCatalogStore, ExecutionStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { RepositoryConfigurationModule } from "../repository-configuration/repository-configuration.module.ts";
import { BlocksController } from "./blocks.controller.ts";
import { BlocksLifecycle } from "./blocks-lifecycle.ts";

/**
 * The routes of the catalogue of the blocks of the test repository, over the operation of the engine that keeps it in
 * the database of the instance, each block with how it last ended in the executions kept, and of a journey that chains
 * them, with how its latest passage went; the catalogue is read again from the files when the API starts. The routes
 * hold no rule of their own.
 */
@Module({
  imports: [DatabaseModule, RepositoryConfigurationModule],
  controllers: [BlocksController],
  providers: [
    {
      provide: RepositoryBlocks,
      // The configuration in force is taken from its file when the database keeps none yet, as the API starts.
      inject: [ApiConfiguration, Configuration, ExecutionStore, BlockCatalogStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, executions: ExecutionStore, catalogs: BlockCatalogStore) =>
        new RepositoryBlocks({ repository, configuration, executions, catalogs }),
    },
    {
      provide: JourneyReadings,
      inject: [ApiConfiguration, Configuration, ExecutionStore, RepositoryBlocks],
      useFactory: ({ repository }: ApiConfiguration, configuration: Configuration, executions: ExecutionStore, blocks: RepositoryBlocks) =>
        new JourneyReadings({ blocks, readings: new TestReadings(repository, configuration, executions), executions, configuration }),
    },
    BlocksLifecycle,
  ],
  exports: [RepositoryBlocks],
})
export class BlocksModule {}
