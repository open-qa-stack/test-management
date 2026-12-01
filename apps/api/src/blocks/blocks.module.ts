import { Module } from "@nestjs/common";
import { RepositoryBlocks } from "@open-qa-stack/engine";
import { ConfigurationStore } from "@open-qa-stack/store";
import { ApiConfiguration } from "../config/api-configuration.ts";
import { DatabaseModule } from "../database/database.module.ts";
import { BlocksController } from "./blocks.controller.ts";

/**
 * The route of the catalogue of the blocks of the test repository, over the operation of the engine that reads them
 * from their files, under the folders of the configuration in force. The route holds no rule of its own.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [BlocksController],
  providers: [
    {
      provide: RepositoryBlocks,
      inject: [ApiConfiguration, ConfigurationStore],
      useFactory: ({ repository }: ApiConfiguration, configuration: ConfigurationStore) => new RepositoryBlocks(repository, configuration),
    },
  ],
})
export class BlocksModule {}
