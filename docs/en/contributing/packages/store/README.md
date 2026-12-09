# @open-qa-stack/store

The database of an instance: what keeps its project, its sessions, their events, the messages sent to them, the revisions of its configuration, the documents uploaded to its knowledge sources, the executions of tests, the catalogues of the tests and of the blocks, the decisions of the review, the campaigns, the schedules, the defects, the recordings, what a person set of the domains of the knowledge, the records the agents called, the lessons and the memories of the agents. The processes of the instance, the API and the `oqas` command, reach it through this package, and meet in it — see [docs/database.md](../../database.md).

The database is a setting, not a mode. There is one schema, one series of migrations and one set of statements, written with [Kysely](https://kysely.dev); the connection URL alone tells which database runs them: a SQLite file, which needs no database installed, or a PostgreSQL server. Both are supported, which means the same tests run on both at every commit.

| Folder | What it holds |
|---|---|
| `src/database/` | `DatabaseUrl`, the URL that names the database, and `Database`, which runs the statements on it; `openKysely`, the one place that knows the databases the store supports, with what opens a SQLite file in `sqlite/` and the pool of PostgreSQL in `postgres/`; the type of the schema, `schema.ts`, and how a date and a JSON value are kept on each database, `stored-values.ts`; the versioned migrations of `migrations/` with what applies them, `SchemaMigrations` and `runMigrations`; and `DatabaseStatus`, which tells whether the database answers with its schema up to date. |
| `src/sessions/` | `SessionStore`, the project, the sessions, their events and their messages, with one command for each step of the life of a session: the `SessionStorePort` of `@open-qa-stack/domain`, whose rules it holds when two commands reach a session at once, from one process or from several. |
| `src/configuration/` | `ConfigurationStore`, the revisions of the configuration of the instance, each recorded on top of the revision in force: the `ConfigurationStorePort` of `@open-qa-stack/domain`. |
| `src/documents/` | `DocumentStore`, the documents uploaded to the knowledge sources of the instance, each upload kept whole or not at all: the `DocumentStorePort` of `@open-qa-stack/domain`. |
| `src/executions/` | `ExecutionStore`, the executions of tests with their results, their steps, their tests in steps and the versions of the tests: the `ExecutionStorePort` of `@open-qa-stack/domain`. |
| `src/tests/` | `TestCatalogStore`, the tests of the test repository as they were last read, with the text of their files, and `TestStore`, the tests under their identifier. |
| `src/blocks/` | `BlockCatalogStore`, the catalogue of the blocks as it was last read, with the titles each block was read with. |
| `src/reviews/` | `ReviewCatalogStore`, the tests the designs wrote for a person to review, and `TestDecisionStore`, what a person decided of each. |
| `src/campaigns/` | `CampaignStore`, the campaigns and the tests chosen for each. |
| `src/schedules/` | `ScheduleStore`, the schedules and their latest occurrence. |
| `src/defects/` | `DefectStore`, the defects reported from tests that failed. |
| `src/browsing/` | `RecordingStore`, the navigations recorded on the browsers of the instance. |
| `src/domains/` | `DomainSettingStore`, what a person set of the domains of the knowledge. |
| `src/test-data/` | `DataRecordStore`, the records of the applications the agents called an API on. |
| `src/lessons/` | `LessonStore`, the lessons the people of the project give the agents. |
| `src/memory/` | `MemoryStore`, the memories of the agents, each filed under a domain and a kind: the `MemoryStorePort` of `@open-qa-stack/domain`. |
| `src/instance/` | `InstanceDatabase`, the database of an instance assembled once for every process that reaches it, with the rule that brings its schema in order; `instanceDatabaseUrl`, which tells where that database is from the settings of the instance. |

The package holds no framework and no logger: whoever runs it hands over the logger of its process, a `StoreLogger`. `@open-qa-stack/store/testing` gives the packages that use it the databases of their tests: a SQLite file of their own, or a database of a disposable PostgreSQL server.
