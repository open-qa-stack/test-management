import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { KeptMemories, scriptedServer } from "@open-qa-stack/testing";
import { liveRuntime, Run } from "../src/index.ts";
import { chain, configText, FakeRunner, journalOf, plugged, repository, WITNESS } from "./run-support.ts";

/** The knowledge of a test repository whose database is read in the environment of the run. */
const KNOWLEDGE = [
  { id: "order-specs", type: "document", path: "specs/orders.md", attachments: [{ application: "shop", environment: "local" }] },
  { id: "shop-db", type: "postgresql", connectionStringEnv: "SHOP_DB_URL", attachments: [{ application: "shop", environment: "local" }] },
];

/**
 * Runs the prerequisites of a run whose database is connected with a given role, and asks the run to stop once they end.
 *
 * @param serverAccess - Whether the role of the database connection can reach its server.
 * @returns What the prerequisites told besides their start and their end, and the queries the database was sent.
 */
async function checked(serverAccess: boolean) {
  const server = await scriptedServer(chain());
  const root = repository(configText(server.baseUrl, { knowledge: KNOWLEDGE }));
  const host = plugged(root);
  const stop = new AbortController();
  const queries: string[] = [];
  try {
    await new Run({
      memory: new KeptMemories(),
      repositoryRoot: root,
      environment: "local",
      env: { SHOP_DB_URL: WITNESS },
      ...host.ports,
      journal: {
        location: (run) => host.ports.journal.location(run),
        keep: (run, earlier) => host.ports.journal.keep(run, earlier),
        entry: (entry) => {
          host.ports.journal.entry(entry);
          if (entry.step === "prerequisites" && entry.event === "finished") stop.abort();
        },
      },
      openRuntime: (config) => liveRuntime(config, {}),
      runner: new FakeRunner(root),
      sqlClient: () => ({
        query: async (text) => {
          queries.push(text);
          return { columns: ["server_access"], rows: [{ server_access: serverAccess }] };
        },
      }),
      now: () => new Date("2026-11-13T12:00:00.000Z"),
      stop: stop.signal,
    }).run();
  } finally {
    await server.close();
  }
  const told = journalOf(root)
    .filter((entry) => entry.step === "prerequisites" && entry.event !== "started" && entry.event !== "finished")
    .map(({ event, message }) => [event, message]);
  return { told, queries };
}

describe("a run whose database is connected with a role that can reach its server", () => {
  it("tells it once, in its prerequisites: the database, its application, why its agents run no free query, and the role to declare", async () => {
    const { told, queries } = await checked(true);
    assert.deepEqual(told, [
      [
        "info",
        "The agents are given no free query on the database shop-db of the application shop: the role of the database connection can reach the server's files or programs. Declare a connection with a role that is neither a superuser nor a member of pg_read_server_files, pg_write_server_files or pg_execute_server_program.",
      ],
    ]);
    assert.equal(queries.length, 1, "the role is read once");
  });

  it("tells nothing of a database whose role cannot", async () => {
    const { told, queries } = await checked(false);
    assert.deepEqual([told, queries.length], [[], 1]);
  });
});
