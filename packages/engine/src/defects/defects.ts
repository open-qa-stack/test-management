import {
  campaignResults,
  DefectRefusedError,
  defectRefusalOf,
  StaleVersionError,
  UnknownDefectError,
  type Defect,
  type DefectList,
  type DefectReport,
  type DefectStage,
  type DefectStatus,
  type DefectStorePort,
  type BlockedCampaign,
  type Campaign,
  type CampaignStorePort,
  type ExecutionStorePort,
  type ListedDefect,
} from "@open-qa-stack/domain";

/** How many of the latest executions of the file of a test are read to tell whether it passed since its defect was fixed. */
const READ_EXECUTIONS = 20;

/**
 * The operation of the defects a person reported from a test that failed, kept by the instance: no tool of tickets is
 * called. Whatever shows them — the console through the API, the command — calls it and holds no rule of its own.
 *
 * @remarks
 * A defect is open until the person marks it fixed; once fixed, its test is to run again until an execution after the
 * fix ran it and it passed, and it then counts with those closed. The person may close it, or open it again.
 */
export class Defects {
  readonly #store: DefectStorePort;
  readonly #executions: Pick<ExecutionStorePort, "ofFile" | "ofCampaign">;
  readonly #campaigns: Pick<CampaignStorePort, "list">;
  readonly #now: () => Date;

  /**
   * @param store - What keeps the defects.
   * @param executions - The executions the instance keeps, which tell whether the test of a defect fixed passed since,
   * and what came of the tests of a campaign.
   * @param campaigns - The campaigns the instance keeps, which an open defect may keep from passing.
   * @param now - The clock the defects are dated by.
   */
  constructor(
    store: DefectStorePort,
    executions: Pick<ExecutionStorePort, "ofFile" | "ofCampaign">,
    campaigns: Pick<CampaignStorePort, "list">,
    now: () => Date = () => new Date(),
  ) {
    this.#store = store;
    this.#executions = executions;
    this.#campaigns = campaigns;
    this.#now = now;
  }

  /**
   * @returns The defects, the latest reported first, each with where it stands — and, while open, the campaigns not
   * closed whose last run of its test failed —, and how many each view holds.
   */
  async list(): Promise<DefectList> {
    const failing = await this.#failingInCampaigns();
    const items = await Promise.all(
      (await this.#store.list()).map(async (defect) => {
        const listed = await this.#listed(defect);
        const blocks = defect.status === "open" ? failing.filter(({ failed }) => failed.has(testKey(defect))).map(({ campaign }) => campaign) : [];
        return blocks.length === 0 ? listed : { ...listed, blocks };
      }),
    );
    return {
      items,
      counts: {
        open: items.filter(({ stage }) => stage === "open").length,
        toReplay: items.filter(({ stage }) => stage === "to_replay").length,
        closed: items.filter(({ stage }) => stage === "closed" || stage === "replayed").length,
      },
    };
  }

  /**
   * Keeps a defect a person reports of a test, open.
   *
   * @param report - What they report.
   * @returns The defect kept, under its reference.
   */
  async report(report: DefectReport): Promise<ListedDefect> {
    return { ...(await this.#store.add(report, this.#now().toISOString())), stage: "open" };
  }

  /**
   * Moves a defect: fixed, closed, or open again, which forgets when it was fixed and closed.
   *
   * @param id - Its reference.
   * @param status - Where it stands now.
   * @param read - The version of the defect the person moved it from; any when left out.
   * @returns The defect as it stands.
   * @throws UnknownDefectError when the instance keeps no defect of the reference.
   * @throws StaleVersionError when another move was kept since the version read.
   * @throws DefectRefusedError when the life of a defect does not allow the move from where it stands.
   */
  async change(id: string, status: DefectStatus, read?: number): Promise<ListedDefect> {
    const defect = await this.#store.get(id);
    if (defect === undefined) throw new UnknownDefectError(id);
    if (read !== undefined && read !== defect.version) throw new StaleVersionError(`The defect ${id} is ${defect.status}`, read, defect.version);
    const refusal = defectRefusalOf(id, defect.status, status);
    if (refusal !== undefined) throw new DefectRefusedError(refusal);
    if (defect.status === status) return this.#listed(defect);
    const at = this.#now().toISOString();
    const { fixedAt: _fixed, closedAt: _closed, version, ...rest } = defect;
    const kept = { ...rest, version: version + 1 };
    const moved: Defect =
      status === "open"
        ? { ...kept, status }
        : status === "fixed"
          ? { ...kept, status, fixedAt: at }
          : { ...kept, status, ...(defect.fixedAt === undefined ? {} : { fixedAt: defect.fixedAt }), closedAt: at };
    if (!(await this.#store.set(moved))) {
      const now = (await this.#store.get(id))!;
      throw new StaleVersionError(`The defect ${id} is ${now.status}`, version, now.version);
    }
    return this.#listed(moved);
  }

  /** Each campaign not closed, with the tests whose last run in it failed. */
  async #failingInCampaigns(): Promise<{ readonly campaign: BlockedCampaign; readonly failed: ReadonlySet<string> }[]> {
    const going = (await this.#campaigns.list()).filter(({ status }) => status === "ready" || status === "in_progress");
    return Promise.all(
      going.map(async ({ id, name, tests }: Campaign) => {
        const results = campaignResults(tests, await this.#executions.ofCampaign(id));
        return { campaign: { id, name }, failed: new Set(results.filter(({ verdict }) => verdict === "failed").map(testKey)) };
      }),
    );
  }

  /** A defect with where it stands: a defect fixed whose test passed in an execution after the fix is replayed. */
  async #listed(defect: Defect): Promise<ListedDefect> {
    return { ...defect, stage: await this.#stage(defect) };
  }

  async #stage({ status, fixedAt, test }: Defect): Promise<DefectStage> {
    if (status !== "fixed") return status;
    const ran = await this.#executions.ofFile(test.path, READ_EXECUTIONS);
    const replayed = ran.some(({ ranAt, result }) => result.title === test.title && result.verdict === "passed" && ranAt > fixedAt!);
    return replayed ? "replayed" : "to_replay";
  }
}

/** What names a test among those of a campaign: the path of its file and its titles. */
function testKey(named: { readonly path: string; readonly title: string } | Defect): string {
  const { path, title } = "test" in named ? named.test : named;
  return JSON.stringify([path, title]);
}
