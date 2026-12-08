import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { ReachableKnowledge } from "@open-qa-stack/domain";
import { SERVER_ACCESS_QUERY } from "../src/postgresql/catalog-query.ts";
import { freeQueryRefusals, knowledgeTools, type SqlClient, type SqlResult } from "../src/index.ts";
import { sqlResult } from "./sql-result.ts";

const SHOP: ReachableKnowledge = { id: "shop-db", type: "postgresql", connectionStringEnv: "SHOP_DB_URL", attachments: [{ application: "shop" }] };
const STOCK: ReachableKnowledge = { id: "stock-db", type: "postgresql", connectionStringEnv: "STOCK_DB_URL" };
const SHARED: ReachableKnowledge = {
  id: "shared-db",
  type: "postgresql",
  connectionStringEnv: "SHARED_DB_URL",
  attachments: [{ application: "shop" }, { application: "ledger", environment: "local" }, { application: "shop", environment: "staging" }],
};
const SPECS: ReachableKnowledge = { id: "order-specs", type: "document", path: "specs/orders.md" };

const ENV = { SHOP_DB_URL: "postgresql://shop", STOCK_DB_URL: "postgresql://stock", SHARED_DB_URL: "postgresql://shared" };
const REMEDY =
  "the role of the database connection can reach the server's files or programs. Declare a connection with a role that is neither a superuser nor a member of pg_read_server_files, pg_write_server_files or pg_execute_server_program.";

/** Databases by their connection string, each with a role that reaches the server or not, or that does not answer; every query is remembered. */
class Roles {
  public readonly queries: string[] = [];
  private readonly reaching: Readonly<Record<string, boolean | Error>>;

  /** @param reaching - Whether the role of each connection reaches the server, or the error its database fails with. */
  public constructor(reaching: Readonly<Record<string, boolean | Error>>) {
    this.reaching = reaching;
  }

  /** The client of a connection string, as `KnowledgeAccess.sqlClient` makes it. */
  public readonly client = (connectionString: string): SqlClient => ({
    query: async (text): Promise<SqlResult> => {
      this.queries.push(`${connectionString}: ${text}`);
      const role = this.reaching[connectionString]!;
      if (role instanceof Error) throw role;
      return sqlResult([{ server_access: role }]);
    },
  });
}

describe("the databases the agents are given no free query on", () => {
  it("are those whose role can reach the server, each with what a person is told: the database, its application, why, and what to declare", async () => {
    const roles = new Roles({ "postgresql://shop": true, "postgresql://stock": false });
    assert.deepEqual(await freeQueryRefusals([SPECS, STOCK, SHOP], { env: ENV, sqlClient: roles.client }), [
      { source: "shop-db", note: `The agents are given no free query on the database shop-db of the application shop: ${REMEDY}` },
    ]);
    // The role of each database is read once, and nothing else is: a source that is no database is not asked.
    assert.deepEqual(roles.queries.toSorted(), [`postgresql://shop: ${SERVER_ACCESS_QUERY}`, `postgresql://stock: ${SERVER_ACCESS_QUERY}`]);
  });

  it("are named with every application they are attached to, or alone for a database of the whole project, in the order of the sources", async () => {
    const roles = new Roles({ "postgresql://shared": true, "postgresql://stock": true });
    assert.deepEqual(
      (await freeQueryRefusals([SHARED, STOCK], { env: ENV, sqlClient: roles.client })).map(({ note }) => note),
      [
        `The agents are given no free query on the database shared-db of the applications shop, ledger: ${REMEDY}`,
        `The agents are given no free query on the database stock-db: ${REMEDY}`,
      ],
    );
  });

  it("leave out a database that does not answer, or whose connection string is not set: whoever reads it next is told", async () => {
    const roles = new Roles({ "postgresql://shop": new Error("The database query failed: ECONNREFUSED.") });
    assert.deepEqual(await freeQueryRefusals([SHOP], { env: ENV, sqlClient: roles.client }), []);
    assert.equal(roles.queries.length, 1);
    // Without its connection string, no client is made: PostgreSQL itself, the default, is not reached.
    assert.deepEqual(await freeQueryRefusals([SHOP], { env: {} }), []);
  });
});

describe("the tools of a database read without free queries", () => {
  const names = (withoutFreeQuery?: readonly string[]) =>
    knowledgeTools([SHOP, STOCK], { repositoryRoot: "/nowhere", env: ENV, ...(withoutFreeQuery === undefined ? {} : { withoutFreeQuery }) }).map(
      (tool) => tool.name,
    );

  it("are its other tools alone, the other databases keeping theirs", () => {
    assert.deepEqual(names(["shop-db"]), [
      "shop_db_list_tables",
      "shop_db_describe_table",
      "shop_db_sample_rows",
      "shop_db_search",
      "stock_db_list_tables",
      "stock_db_describe_table",
      "stock_db_sample_rows",
      "stock_db_search",
      "stock_db_query",
    ]);
    assert.deepEqual(
      [names([]), names()].map((given) => given.filter((name) => name.endsWith("_query"))),
      [
        ["shop_db_query", "stock_db_query"],
        ["shop_db_query", "stock_db_query"],
      ],
    );
  });
});
