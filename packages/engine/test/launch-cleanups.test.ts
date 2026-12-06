import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { DesignedProposal, ResolvedConfig, ReviewCatalogStorePort } from "@open-qa-stack/domain";
import type { AppliedCleanup, CleanupStatement, TableCounts } from "@open-qa-stack/tools";
import { LaunchCleanups, type CleanupBase } from "../src/executions/launch-cleanups.ts";

const ORDERS = "apps/shop/tests/orders.spec.ts";
const CUSTOMERS = "apps/shop/tests/customers.spec.ts";
const DELETE_ORDER = "DELETE FROM orders WHERE reference = 'Oqas'";
const DELETE_CUSTOMER = "DELETE FROM customers WHERE name = 'Oqas Ada'";
const BEFORE: TableCounts = new Map([["public.orders", 3]]);

/** A configuration whose shop base may be cleaned, and whose ledger base may not. */
const CONFIG = {
  knowledge: [
    { id: "shop-db", type: "postgresql", connectionStringEnv: "SHOP_DB_URL", writes: "cleanup" },
    { id: "ledger-db", type: "postgresql", connectionStringEnv: "LEDGER_DB_URL" },
    { id: "shop-api", type: "openapi", path: "contracts/shop.json" },
  ],
} as unknown as ResolvedConfig;

/** The tests the designs kept: two with a cleanup of the shop base, one with a cleanup of the ledger base, one with none. */
const catalog = (statements = [DELETE_ORDER]): ReviewCatalogStorePort => ({
  current: async () =>
    [
      { path: ORDERS, cleanup: { source: "shop-db", statements, at: "2026-12-06T10:00:00.000Z" } },
      { path: CUSTOMERS, cleanup: { source: "shop-db", statements: [DELETE_CUSTOMER], at: "2026-12-06T10:00:00.000Z" } },
      { path: "apps/ledger/tests/entries.spec.ts", cleanup: { source: "ledger-db", statements: [DELETE_ORDER], at: "2026-12-06T10:00:00.000Z" } },
      { path: "apps/shop/tests/search.spec.ts" },
    ] as unknown as DesignedProposal[],
  keep: async () => undefined,
});

/** A base that counts `BEFORE` and applies as `apply` says, remembering what it was asked. */
function base(apply: () => Promise<AppliedCleanup> = async () => ({ committed: true, rows: [1, 0], drift: [] }), census = async () => BEFORE) {
  const asked: { statements: readonly CleanupStatement[]; baseline: TableCounts }[] = [];
  const reached: string[] = [];
  const reach = (connectionString: () => string): CleanupBase => {
    reached.push(connectionString());
    return {
      census,
      apply: async (statements, baseline) => (asked.push({ statements, baseline }), apply()),
    };
  };
  return { reach, asked, reached };
}

const ENV = { SHOP_DB_URL: "postgresql://shop@db/shop" };

describe("the cleanups of the tests of a launch", () => {
  it("run in one transaction per base, for the tests that ran, compared with the counts of before them", async () => {
    const { reach, asked, reached } = base();
    const cleanups = await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: catalog(), reach });
    assert.deepEqual(reached, [ENV.SHOP_DB_URL]);
    assert.deepEqual(await cleanups.after([ORDERS, CUSTOMERS, "apps/ledger/tests/entries.spec.ts"]), {
      cleanups: [{ source: "shop-db", tests: [ORDERS, CUSTOMERS], committed: true, rows: 1 }],
    });
    assert.deepEqual(
      asked.map(({ statements, baseline }) => [statements.map(({ sql }) => sql), baseline]),
      [[[DELETE_ORDER, DELETE_CUSTOMER], BEFORE]],
    );
    // A launch that ran none of them cleans nothing.
    assert.deepEqual(await cleanups.after(["apps/shop/tests/search.spec.ts"]), {});
  });

  it("say why nothing was kept, with the tables that drifted", async () => {
    const drift = [{ table: "public.orders", before: 3, after: 2 }];
    const { reach } = base(async () => ({ committed: false, rows: [2], drift }));
    const cleanups = await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: catalog(), reach });
    assert.deepEqual(await cleanups.after([ORDERS]), { cleanups: [{ source: "shop-db", tests: [ORDERS], committed: false, rows: 2, drift }] });
  });

  it("keep nothing when the base could not be counted, a statement is refused, or the base fails", async () => {
    const uncounted = base(undefined, async () => {
      throw new Error("The database failed: ECONNREFUSED.");
    });
    const counted = await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: catalog(), reach: uncounted.reach });
    assert.deepEqual((await counted.after([ORDERS])).cleanups, [
      {
        source: "shop-db",
        tests: [ORDERS],
        committed: false,
        reason: "The rows could not be counted before the tests ran: The database failed: ECONNREFUSED.",
      },
    ]);
    assert.equal(uncounted.asked.length, 0);
    const edited = base();
    const refused = await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: catalog(["TRUNCATE orders"]), reach: edited.reach });
    assert.deepEqual((await refused.after([ORDERS])).cleanups?.[0]?.reason, "A statement of a cleanup is one DELETE FROM or UPDATE of one table.");
    assert.equal(edited.asked.length, 0);
    const failing = base(async () => {
      throw new Error("The database failed: 55P03.");
    });
    const failed = await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: catalog(), reach: failing.reach });
    assert.deepEqual((await failed.after([ORDERS])).cleanups?.[0], {
      source: "shop-db",
      tests: [ORDERS],
      committed: false,
      reason: "The database failed: 55P03.",
    });
  });

  it("reach PostgreSQL itself by default, and say when its address is not set", async () => {
    const cleanups = await LaunchCleanups.prepare({ config: CONFIG, env: {}, reviews: catalog(), reach: undefined });
    assert.deepEqual(
      (await cleanups.after([ORDERS])).cleanups?.[0]?.reason,
      "The rows could not be counted before the tests ran: Environment variable SHOP_DB_URL is not set.",
    );
  });

  it("are none for a host that keeps no tests, or before any is kept", async () => {
    const { reach, reached } = base();
    assert.deepEqual(await (await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: undefined, reach })).after([ORDERS]), {});
    const empty: ReviewCatalogStorePort = { current: async () => undefined, keep: async () => undefined };
    assert.deepEqual(await (await LaunchCleanups.prepare({ config: CONFIG, env: ENV, reviews: empty, reach })).after([ORDERS]), {});
    assert.deepEqual(reached, []);
  });
});
