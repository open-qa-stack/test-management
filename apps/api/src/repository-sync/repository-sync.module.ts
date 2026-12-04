import { Module } from "@nestjs/common";
import { PastRuns, RepositoryBlocks, RepositorySync } from "@open-qa-stack/engine";
import { ExecutionStore } from "@open-qa-stack/store";
import { BlocksModule } from "../blocks/blocks.module.ts";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { ExecutionsModule } from "../executions/executions.module.ts";
import { RepositorySyncController } from "./repository-sync.controller.ts";

/** The route of the resynchronisation of the test repository, over the operation of the engine. The route holds no rule of its own. */
@Module({
  imports: [DatabaseModule, ExecutionsModule, BlocksModule],
  controllers: [RepositorySyncController],
  providers: [
    {
      provide: RepositorySync,
      inject: [ApiConfiguration, ExecutionStore, PastRuns, RepositoryBlocks],
      useFactory: ({ repository }: ApiConfiguration, executions: ExecutionStore, pastRuns: PastRuns, blocks: RepositoryBlocks) =>
        new RepositorySync({ repository, executions, pastRuns, blocks }),
    },
  ],
})
export class RepositorySyncModule {}
