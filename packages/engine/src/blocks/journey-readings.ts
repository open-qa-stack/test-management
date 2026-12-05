import {
  journeyPassage,
  UnknownJourneyError,
  type ConfigurationQueries,
  type CrossedApplication,
  type ExecutionStorePort,
  type JourneyReading,
} from "@open-qa-stack/domain";
import type { TestReadings } from "../tests/test-readings.ts";
import type { RepositoryBlocks } from "./repository-blocks.ts";

/** What the reading of a journey works with. */
export interface JourneyReadingsOptions {
  /** The catalogue of the blocks, which holds each journey as its code chains them. */
  readonly blocks: Pick<RepositoryBlocks, "catalog">;
  /** What reads a test in steps from the latest execution that ran it. */
  readonly readings: Pick<TestReadings, "read">;
  /** Where the executions are kept, which tell the environment one ran against. */
  readonly executions: Pick<ExecutionStorePort, "get">;
  /** What tells the revision in force of the configuration, which names the applications and their addresses. */
  readonly configuration: ConfigurationQueries;
}

/**
 * The operation that reads a journey across applications as a person follows it: the blocks it chains and its relays,
 * each with how it ended in the latest passage, and the applications it goes through, with their addresses. Whatever
 * shows it — a REST API, a terminal — calls it and holds no rule of its own.
 *
 * @remarks
 * The chain is that of the catalogue, read from the code of the journey; how each link ended is that of its step in
 * the latest execution kept that ran the journey. Nothing is read from the files to answer.
 */
export class JourneyReadings {
  readonly #options: JourneyReadingsOptions;

  /** @param options - The catalogue, the readings of the tests, the executions and the configuration. */
  constructor(options: JourneyReadingsOptions) {
    this.#options = options;
  }

  /**
   * @param path - The path of the journey, relative to the root of the test repository.
   * @returns The journey, with its latest passage, if any, and the applications it goes through.
   * @throws `UnknownJourneyError` when the catalogue holds no journey at the path.
   */
  async read(path: string): Promise<JourneyReading> {
    const { blocks, readings, executions, configuration } = this.#options;
    const journey = (await blocks.catalog()).journeys.find((candidate) => candidate.path === path);
    if (journey === undefined) throw new UnknownJourneyError(path);
    const [reading, revision] = await Promise.all([readings.read(path), configuration.inForce()]);
    const { view, execution, ranAt } = reading;
    const environment = execution === undefined ? undefined : (await executions.get(execution))?.environment;
    const configured = revision?.document.applications ?? [];
    const applications = journey.applications.map((id): CrossedApplication => {
      const application = configured.find((candidate) => candidate.id === id);
      const addresses = (application?.environments ?? []).flatMap(({ name, uiUrl, apis }) => {
        const url = uiUrl ?? apis?.[0]?.baseUrl;
        return url === undefined ? [] : [{ environment: name, url }];
      });
      return { id, name: application?.name ?? id, addresses };
    });
    return {
      ...journey,
      chain: journeyPassage(journey.chain, view?.steps),
      ...(view === undefined
        ? {}
        : { passage: { execution: execution!, ranAt: ranAt!, ...(environment === undefined ? {} : { environment }), status: view.status } }),
      applications,
    };
  }
}
