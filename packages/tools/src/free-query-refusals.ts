import { sourceApplications, type ReachableKnowledge } from "@open-qa-stack/domain";
import { defaultSqlClient, type KnowledgeAccess } from "./knowledge-tools.ts";
import { DatabaseCatalog } from "./postgresql/database-catalog.ts";
import { SERVER_ACCESS_REFUSAL } from "./postgresql/database-data.ts";
import { lazySqlClient } from "./postgresql/lazy-sql-client.ts";

/** A database the agents are given no free query on, and what a person is told of it. */
export interface FreeQueryRefusal {
  /** Identifier of the database. */
  readonly source: string;
  /** The sentence that names the database and the applications it is attached to, says why, and what to declare instead. */
  readonly note: string;
}

/**
 * Tells the databases no free query runs on: those whose connection role can reach the server, where each
 * call of the tool would be refused.
 *
 * @remarks
 * The role of each database is read once, from its catalog, all of them at once. A database that does not
 * answer is not listed: whoever reads it next is told why.
 *
 * @param knowledge - The knowledge sources the sessions read; the databases among them are asked.
 * @param access - The environment that holds their connection strings, and what makes their SQL client.
 * @returns The refusal of each such database, in the order of the sources.
 */
export async function freeQueryRefusals(
  knowledge: readonly ReachableKnowledge[],
  access: Pick<KnowledgeAccess, "env" | "sqlClient">,
): Promise<FreeQueryRefusal[]> {
  const databases = knowledge.filter((source) => source.type === "postgresql");
  const reaching = await Promise.all(
    databases.map((source) =>
      new DatabaseCatalog(lazySqlClient(source.connectionStringEnv, access.env, access.sqlClient ?? defaultSqlClient)).hasServerAccess().catch(() => false),
    ),
  );
  return databases
    .filter((_, index) => reaching[index])
    .map((source) => ({ source: source.id, note: `The agents are given no free query on ${named(source)}: ${SERVER_ACCESS_REFUSAL}` }));
}

/** A database as a person is told it: its identifier, and the applications it is attached to when it is attached to some. */
function named(source: Pick<ReachableKnowledge, "id" | "attachments">): string {
  const applications = sourceApplications(source);
  if (applications.length === 0) return `the database ${source.id}`;
  return `the database ${source.id} of the application${applications.length === 1 ? "" : "s"} ${applications.join(", ")}`;
}
