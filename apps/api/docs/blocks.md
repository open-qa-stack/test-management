# Blocks

A block is a business action of a test repository, such as requesting a quote: an exported function of the blocks folder of an application (`<repository.appsDir>/<application>/<repository.blocksDir>/`, `apps/<application>/blocks/` by default) whose body returns its step, `test.step`, with a written title. A test composes blocks and assertions; a change of a screen is then corrected in one block, and every test that uses it follows. The API gives the catalogue of the blocks as their files are now, read at each call: nothing is kept. The route is the operation of the engine that reads them, said in HTTP.

The shape of the body is the type `BlockCatalog` of `@open-qa-stack/domain/sessions`. A client ignores a field it does not know.

| Route | Answer |
|---|---|
| `GET /api/blocks` | The blocks of the test repository, in the order of their files, with what keeps some apart. |

The answer is given with `cache-control: no-store`; an answer that is not a success is a [problem](sessions.md#problems).

## The catalogue

```http
GET /api/blocks
```

```json
{
  "items": [
    {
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
/** Requests a quote for an insurance. */
export function requestQuote(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number }): Promise<string> {
  return test.step("Request a quote", async () => {
    // …
  });
}
```

The compiler of TypeScript reads the blocks, with the `tsconfig.json` of the repository when it has one: the types are those it gives, whether or not the code writes them.

- `signature` is how a test calls the block: every parameter as the function declares it, the page among them, with its type, then what it gives back.
- `inputs` are the parameters of the block, but the page, its context, the browser, the client of an API and the information on the test it acts with (`Page`, `BrowserContext`, `Browser`, `APIRequestContext`, `TestInfo`). A parameter the block destructures gives one input per property.
- `output` is the type of what the block gives back once its step is over, its promise unwrapped; a block that gives nothing back has none.
- `description` is the documentation comment of the function; a block without one has none.
- `state` is how the block last ended: `result` is `failed` when its step failed in a test of the latest execution the instance keeps that ran it, `passed` otherwise, with that `execution` and when it ran, `ranAt`. A block no execution kept ran has none, and so has each of two blocks of one title. The steps of an execution are kept with it when it is kept, from its report read once: no report is read to answer. The executions kept before the instance kept their steps tell nothing.
- `usedBy` lists the files of tests (`*.spec.ts`, `*.test.ts`) of the folder of the applications, then those of the folder of the journeys (`repository.journeysDir`, `journeys` by default), that import the file of the block: a file that imports it without calling it is listed.

## Anomalies

| `kind` | What it is |
|---|---|
| `not_a_step` | An exported function of a blocks folder whose body does not return `test.step` with a written title, in its last statement. It is no block. |
| `duplicate_title` | Each of two blocks of one title: the reports give the step of either under the same title, which no result can tell apart. Both stay in `items`. |
| `imports_test` | A block file that imports a file of tests: a block is composed by tests, never the reverse. |
| `unreadable` | A block file a syntax error keeps from being read. |
