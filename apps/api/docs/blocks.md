# Blocks

A block is a business action of a test repository, such as requesting a quote: an exported function of the blocks folder of an application (`<repository.appsDir>/<application>/<repository.blocksDir>/`, `apps/<application>/blocks/` by default) whose body returns its step, `test.step`, with a written title. A test composes blocks and assertions; a change of a screen is then corrected in one block, and every test that uses it follows. The API gives the catalogue of the blocks the instance keeps in its database: it is read from the files when the API starts, each time an execution is kept — the run may have written blocks — and when the test repository is [read again](#reading-the-test-repository-again); a request reads the database alone. The routes are the operations of the engine, said in HTTP.

The shape of the body is the type `BlockCatalog` of `@open-qa-stack/domain/sessions`. A client ignores a field it does not know.

| Route | Answer |
|---|---|
| `GET /api/blocks` | The blocks of the test repository, in the order of their files, with what keeps some apart. |
| `POST /api/repository/sync` | Reads the test repository again into the database of the instance, and tells what it brought. |

The answer is given with `cache-control: no-store`; an answer that is not a success is a [problem](sessions.md#problems).

## The catalogue

```http
GET /api/blocks
```

```json
{
  "items": [
    {
      "id": "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40",
      "application": "customer-self-service",
      "name": "requestQuote",
      "title": "Request a quote",
      "signature": "(page: Page, { type, deductible }: { type: \"car\" | \"home\"; deductible: number; }) => Promise<string>",
      "inputs": [
        { "name": "type", "type": "\"car\" | \"home\"" },
        { "name": "deductible", "type": "number" }
      ],
      "output": "string",
      "description": "Requests a quote for an insurance.",
      "path": "apps/customer-self-service/blocks/quote.ts",
      "usedBy": { "tests": ["apps/customer-self-service/tests/quotes/car.spec.ts"], "journeys": ["journeys/claim.spec.ts"] },
      "state": { "result": "passed", "execution": "0135e6ed-c915-4346-88fb-9f25e6602534", "ranAt": "2026-12-04T10:00:00.000Z" }
    }
  ],
  "anomalies": [{ "kind": "not_a_step", "path": "apps/customer-self-service/blocks/quote.ts", "name": "formatAmount" }]
}
```

For the block written so:

```ts
/**
 * Requests a quote for an insurance.
 *
 * @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40
 */
export function requestQuote(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number }): Promise<string> {
  return test.step("Request a quote", async () => {
    // …
  });
}
```

The compiler of TypeScript reads the blocks, with the `tsconfig.json` of the repository when it has one: the types are those it gives, whether or not the code writes them.

- `id` names the block for good: the UUID of the tag `@oqas-id <uuid>` of its documentation comment, which the code bears as a test bears its tag `@oqas-id-<uuid>`. It stays with the block when its name, the title of its step or its file change. A design writes it in each block it creates; a block written by hand bears one when a person writes the tag. A block without one has none, and so has each of two blocks of one identifier, such as a block copied whole.
- `signature` is how a test calls the block: every parameter as the function declares it, the page among them, with its type, then what it gives back.
- `inputs` are the parameters of the block, but the page, its context, the browser, the client of an API and the information on the test it acts with (`Page`, `BrowserContext`, `Browser`, `APIRequestContext`, `TestInfo`). A parameter the block destructures gives one input per property.
- `output` is the type of what the block gives back once its step is over, its promise unwrapped; a block that gives nothing back has none.
- `description` is the documentation comment of the function; a block without one has none.
- `state` is how the block last ended: `result` is `failed` when its step failed in a test of the latest execution the instance keeps that ran it, `passed` otherwise, with that `execution` and when it ran, `ranAt`. A block no execution kept ran has none, and so has each of two blocks of one title. A block of an identifier keeps its state when the title of its step changes: the instance keeps each title it read for the identifier, and the latest result under any of them tells, but for a former title another block bears now or another identifier was read with too. The steps of an execution are kept with it when it is kept, from its report read once: no report is read to answer. The executions kept before the instance kept their steps tell nothing.
- `usedBy` lists the files of tests (`*.spec.ts`, `*.test.ts`) of the folder of the applications, then those of the folder of the journeys (`repository.journeysDir`, `journeys` by default), that import the file of the block: a file that imports it without calling it is listed.

## Anomalies

| `kind` | What it is |
|---|---|
| `not_a_step` | An exported function of a blocks folder whose body does not return `test.step` with a written title, in its last statement. It is no block. |
| `duplicate_title` | Each of two blocks of one title: the reports give the step of either under the same title, which no result can tell apart. Both stay in `items`. |
| `duplicate_id` | Each of two blocks of one identifier, such as a block copied whole with its comment: the identifier names neither. Both stay in `items`, without `id`. |
| `imports_test` | A block file that imports a file of tests: a block is composed by tests, never the reverse. |
| `unreadable` | A block file a syntax error keeps from being read. |

## Reading the test repository again

```http
POST /api/repository/sync
```

```json
{ "runs": 0, "executions": 12, "blocks": 9, "tests": 48 }
```

When the database no longer tells what the files of the test repository hold — files changed while the instance was stopped, executions kept before their tests in steps were — a person asks for the repository to be read again; the console offers it on the card of the test repository of the configuration. It reads the tests again (`tests`, how many the repository lists), those the designs wrote for the review, and the catalogue of the blocks (`blocks`, how many it holds), keeps the runs the instance did not keep yet (`runs`), and gives the executions kept without their tests in steps what their report tells (`executions`): how their steps ended, and their tests in steps. The shape of the body is the type `RepositorySyncReport` of `@open-qa-stack/domain/sessions`.
