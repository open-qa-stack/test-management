import { Module } from "@nestjs/common";
import { RepositoryBlocks } from "@open-qa-stack/engine";
import { BlockCatalogStore, ConfigurationStore, ExecutionStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { BlocksController } from "./blocks.controller.ts";
import { BlocksLifecycle } from "./blocks-lifecycle.ts";

/**
 * The route of the catalogue of the blocks of the test repository, over the operation of the engine that keeps it in
 * the database of the instance, each block with how it last ended in the executions kept; the catalogue is read again
 * from the files when the API starts. The route holds no rule of its own.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [BlocksController],
  providers: [
    {
      provide: RepositoryBlocks,
      inject: [ApiConfiguration, ConfigurationStore, ExecutionStore, BlockCatalogStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: ConfigurationStore, executions: ExecutionStore, catalogs: BlockCatalogStore) =>
        new RepositoryBlocks({ repository, configuration, executions, catalogs }),
    },
    BlocksLifecycle,
  ],
  exports: [RepositoryBlocks],
})
export class BlocksModule {}
