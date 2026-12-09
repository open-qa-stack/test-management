# @open-qa-stack/domain

The rules and the formats of the product in plain TypeScript, with no framework, which every other package builds on:

- the `AgentRuntime` port that agents run on, the tests an agent proposes and how they are checked and run, and the verdicts drawn from a run;
- the formats every package reads and writes, each with its JSON Schema, its types and its validation: the configuration file `oqas.json` ([docs/configuration.md](../../../use/configuration.md)), the knowledge base ([docs/knowledge-base.md](../../../agents/knowledge-base.md)), the source cards ([docs/source-card.md](../../../agents/source-card.md)) and the source manifests ([docs/source-manifest.md](../../../agents/source-manifest.md));
- the names and the folders of a test repository;
- what a run says: its journal, its traces, its state, and how they read as the thread of a session;
- the contract of sessions between the API and its clients, and the life of a session, with the port of what keeps the sessions.

## Folders

| Folder                 | Holds                                                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/agent/`           | The `AgentRuntime` port, its sessions, their events and their errors, the limits of a task and the definition of a tool.                                                                                                                                                                             |
| `src/config/`          | The configuration file `oqas.json`: its schema, its types, its validation, and the names of the file and of the state folder.                                                                                                                                                                        |
| `src/knowledge-base/`    | The knowledge base: its schema, its types, its validation and the placement of what the sources hold.                                                                                                                                                                                                  |
| `src/source-card/`     | The source cards: their schema, their types and their validation.                                                                                                                                                                                                                                    |
| `src/source-manifest/` | The source manifests: their schema, their types and their validation.                                                                                                                                                                                                                                |
| `src/image/`           | What an image costs a model, and the result of a tool that returns one.                                                                                                                                                                                                                              |
| `src/test/`            | The tests an agent proposes, the plan they come from, the ports that check and run them, and the verdicts drawn from a run.                                                                                                                                                                          |
| `src/report/` | The JSON of the Playwright reporter: `reportEntries`, which walks its suites and names each test as the harness does, and `qaViews`, which reads each test in steps as a person checks it — the `test.step` it calls, numbered, their states, durations and captures, the step that failed, what the failed assertion expected and received, the steps of the blocks given and those that check a relay — from the report alone. |
| `src/repository-tests/` | A test of the test repository as its file tells it, `RepositoryTest`, and `testFacets`, which reads what its tags say of it. |
| `src/test-repository/` | The names and the folders of the tests, the pages and the fixtures in a test repository.                                                                                                                                                                                                             |
| `src/json.ts` | What reads a value no type vouches for — a line of a file, the body of a request: `parseJson`, `isRecord`, `textOf`. |
| `src/run/`             | The vocabulary of a run, as every package that writes or reads one shares it: an entry of the journal and the steps, a line of a trace with its phases and its events, the state of a run and its exit codes, the folders of the state folder the agents and the tests write to, and the tag of a message of the person. |
| `src/run-thread/`      | The translation of what a run says into the events of a session: the lines of a journal and of traces as they are read, `RunThread`, which tells them as events without their ranks, and the result of a session read from the state of its run. No file and no framework: whoever receives the lines calls it. |
| `src/sessions/`        | The contract of sessions: the project, a session, its events, the problems of the API; and the reading of a thread into its steps and turns, which every client shares. No module of Node.js. |
| `src/session-life/`    | The life of a session, stated once: `SESSION_LIFE`, the states each command is for and the state it leaves, with what follows from it — `isTerminal`, `accepts`, `nextState`, `refusalOf` — the errors a refused command raises, and `SessionStorePort`, the commands and the queries of what keeps the sessions, those by which several processes meet there included. |
| `src/configuration-life/` | The revisions of the configuration an instance keeps: their origin, how the file stands to them, the refusals, and the port of their store. |
| `src/knowledge-documents/` | The documents of the sources declared `stored`: the rules of an upload, the refusals and the port of their store. |
| `src/knowledge-check/` | What the test of a knowledge source found, where the cartography stands, and what a new mapping of the knowledge gives. |
| `src/charter/` | A rule of the default test charter, as a client reads it. |
| `src/blocks/` | The blocks of a test repository and the journeys that chain them across applications, with their catalogue and the port of its store. |
| `src/browsing/` | The navigations recorded on a browser of the instance: their steps, their marks, the code a test writes for each, the block made of one, and the port of their store. |
| `src/executions/` | The executions of tests: their results and steps, what changed since the last run, the reading of a failure and its qualification, and the port of their store. |
| `src/campaigns/` | The campaigns of tests, their rules and the port of their store. |
| `src/schedules/` | The schedules that launch tests at a time of the day, their rules and the port of their store. |
| `src/test-review/` | The tests the agents wrote for a person to review: the decisions, their life, the refusals and the port of their catalogue. |
| `src/defects/` | The defects reported from tests that failed, their life and the port of their store. |
| `src/lessons/` | The instructions the people of the project give the agents, and the port of their store. |
| `src/memory/` | What the agents note while they work, how it is ranked, and the port of its store. |
| `src/test-data/` | The records of an application the agents created, changed or removed, and the tests that rely on them. |
| `src/secrets/` | The variables a configuration names, where the value of each comes from, and the refusals. |
| `src/repository/` | What a resynchronisation of the test repository brought into the database of the instance. |
| `src/versions/` | The version a decision is made from, and the refusal once another replaced it. |
| `src/operations/` | `OPERATIONS`, the operations of the engine a person asks for, which every client fulfils. |
| `src/text-order.ts` | The order of two texts by their code units, the same on every machine. |

## Entries

| Entry                                      | Holds                                                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `@open-qa-stack/domain`                    | Everything but the contract of sessions, the rules of the life of a session included, for the packages that run on Node.js.        |
| `@open-qa-stack/domain/sessions`           | The contract of sessions and the reading of a thread, `src/sessions/`, which import no module of Node.js, so that the web console reads them with browser types. |
| `@open-qa-stack/domain/<name>.schema.json` | The JSON Schema of a format: `oqas`, `oqas-knowledge-base`, `oqas-source-card` and `oqas-source-manifest`, written by `pnpm schema`. |
