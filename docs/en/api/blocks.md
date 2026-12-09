# Blocks

**English** · [Français](../../fr/api/blocks.md)

A block is a business action of a test repository, such as requesting a quote. Tests compose blocks and assertions, so when a screen changes you correct one block, and every test that uses it follows. These routes give the catalogue of the blocks, and the journeys that chain them across applications.

In code, a block is an exported function of the blocks folder of an application whose body returns its step, `test.step`, with a written title. The folder is `<repository.appsDir>/<application>/<repository.blocksDir>/`, so `apps/<application>/blocks/` by default.

**Where the catalogue comes from.** The instance keeps the catalogue in its database, and a request reads the database alone. The catalogue is read from the files:

- when the API starts;
- each time an execution is kept, since the run may have written blocks;
- when the test repository is [read again](#reading-the-test-repository-again).

The routes are the operations of the engine, said in HTTP.

| Route | Answer |
|---|---|
| `GET /api/blocks` | The blocks of the test repository, in the order of their files, with what keeps some apart, and the journeys that chain them. |
| `GET /api/blocks/journey?path=<path>` | A journey across applications, its blocks and its relays each with how its latest passage went, and the applications it goes through. |
| `POST /api/repository/sync` | Reads the test repository again into the database of the instance, and tells what it brought. |

The shape of the body is the type `BlockCatalog` of `@open-qa-stack/domain/sessions`. A client ignores a field it does not know. The answer is given with `cache-control: no-store`; an answer that is not a success is a [problem](sessions.md#problems).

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
        { "name": "type", "type": "\"car\" | \"home\"", "parameter": 1, "destructured": true },
        { "name": "deductible", "type": "number", "parameter": 1, "destructured": true }
      ],
      "output": "string",
      "description": "Requests a quote for an insurance.",
      "path": "apps/customer-self-service/blocks/quote.ts",
      "usedBy": { "tests": ["apps/customer-self-service/tests/quotes/car.spec.ts"], "journeys": ["journeys/claim.spec.ts"] },
      "requires": [
        { "application": "customer-self-service", "name": "signIn", "title": "Sign in", "path": "apps/customer-self-service/blocks/session.ts", "input": "session", "data": "session" }
      ],
      "state": { "result": "passed", "execution": "0135e6ed-c915-4346-88fb-9f25e6602534", "ranAt": "2026-12-04T10:00:00.000Z" }
    }
  ],
  "anomalies": [{ "kind": "not_a_step", "path": "apps/customer-self-service/blocks/quote.ts", "name": "formatAmount" }],
  "journeys": []
}
```

That item describes the block written so:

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

The TypeScript compiler reads the blocks, with the `tsconfig.json` of the repository when it has one. The types are those the compiler gives, whether or not the code writes them.

### The fields of a block

| Field | What it is |
|---|---|
| `id` | Names the block for good: the UUID of the tag `@oqas-id <uuid>` of its documentation comment, which the code bears as a test bears its tag `@oqas-id-<uuid>`. See [the identifier](#the-identifier). |
| `signature` | How a test calls the block: every parameter as the function declares it, the page among them, with its type, then what it gives back. |
| `inputs` | The parameters of the block, except the page, its context, the browser, the client of an API and the information on the test it acts with (`Page`, `BrowserContext`, `Browser`, `APIRequestContext`, `TestInfo`). A parameter the block destructures gives one input per property, `destructured`. `parameter` is the place of the parameter, from 0, the page and the others counted: a journey matches each argument of a call with it. |
| `output` | The type of what the block gives back once its step is over, its promise unwrapped. A block that gives nothing back has none. |
| `description` | The documentation comment of the function. A block without one has none. |
| `state` | How the block last ended. See [the state](#the-state). |
| `requires` | The blocks the block needs before it. See [what a block requires](#what-a-block-requires). |
| `usedBy` | The files of tests (`*.spec.ts`, `*.test.ts`) of the folder of the applications, then those of the folder of the journeys (`repository.journeysDir`, `journeys` by default), that import the file of the block. A file that imports it without calling it is listed. |

### The identifier

`id` stays with the block when its name, the title of its step or its file change.

- A design writes it in each block it creates.
- A block written by hand bears one when a person writes the tag.
- A block without the tag has no `id`, and neither has each of two blocks of one identifier, such as a block copied whole.

### The state

`state` is how the block last ended:

- `result` is `failed` when its step failed in a test of the latest execution the instance keeps that ran it, and `passed` otherwise;
- `execution` is that execution, and `ranAt` when it ran.

A block that no kept execution ran has no `state`, and neither has each of two blocks of one title.

A block with an identifier keeps its state when the title of its step changes. The instance keeps each title it read for the identifier, and the latest result under any of them counts, except for a former title that another block bears now, or that another identifier was read with too.

The steps of an execution are kept with it when it is kept, from its report read once: no report is read to answer. The executions kept before the instance kept their steps tell nothing.

### What a block requires

`requires` lists, for each input of the block, the block before it whose output a test or a journey that calls it gives to that input. Each entry has the `input` given, and `data`, the name the output is bound to.

What a block needs comes in by its inputs, read in the code of the tests and the journeys; no other declaration is read. A block given no output of another has no `requires`.

## Journeys

A journey is a test file of the folder of the journeys that chains blocks across applications. `journeys` lists those files, in the order of their paths. Each is read from its code, without running it: the blocks it calls and the relays it checks, in the order of the text. It is read with the catalogue, and kept with it.

```ts
import { requestQuote } from "../../apps/customer-self-service/blocks/quote.ts";
import { acceptQuote } from "../../apps/policy-management/blocks/policies.ts";

test("Quote to policy", async ({ page, desk }) => {
  const quoteId = await requestQuote(page, { type: "car", deductible: customers.max.deductible });
  await test.step("Relay from customer-self-service to policy-management", async () => {
    // …
  });
  await acceptQuote(desk, quoteId);
});
```

```json
{
  "path": "journeys/customer-self-service/quotes/quote-to-policy.spec.ts",
  "chain": [
    {
      "kind": "block", "number": 1, "application": "customer-self-service", "name": "requestQuote", "title": "Request a quote", "path": "apps/customer-self-service/blocks/quote.ts",
      "inputs": [
        { "name": "type", "source": { "value": "\"car\"" } },
        { "name": "deductible", "source": { "data": "customers.max.deductible" } }
      ],
      "outputs": ["quoteId"]
    },
    { "kind": "relay", "from": "customer-self-service", "to": "policy-management", "after": 1 },
    {
      "kind": "block", "number": 2, "application": "policy-management", "name": "acceptQuote", "title": "Accept a quote", "path": "apps/policy-management/blocks/policies.ts",
      "inputs": [{ "name": "quoteId", "source": { "block": 1, "data": "quoteId" } }],
      "outputs": []
    }
  ],
  "applications": ["customer-self-service", "policy-management"],
  "data": [
    { "name": "customers.max.deductible", "readers": [1] },
    { "name": "quoteId", "producer": 1, "readers": [2] }
  ]
}
```

- **`chain`** holds the blocks, numbered from 1 in the order of the calls, each with the `path` of its file, and the relays.
  - A call counts as a block when it calls, by the name it is exported under, a block of the file it imports it by name from. Other calls are left out.
  - A relay is a step titled `Relay from <application> to <application>`, placed after the block before it in the code (`after`, 0 before the first).
- **Each input** of a block says where its value comes from:
  - `block` and `data`: what a block before gave back, and the name it is bound to;
  - `data` alone: an object of the data of the test, by the code that names it;
  - `value`: a value written in place.

  An argument is matched with the parameter at its place. An argument the block acts with, such as the page, gives no input; an object written in place gives one input per property.
- **`outputs`** are the names what a block gives back is bound to: a variable, or each name an object pattern destructures.
- **`applications`** are those the journey goes through, in the order it first reaches them, by its blocks and its relays.
- **`data`** lists each piece of data a block is given, from a block before or from the data of the test, with the block that gave it back (`producer`) and the blocks given it (`readers`).
- A journey that a syntax error keeps from being read has `unreadable` and an empty chain.

## A journey

```http
GET /api/blocks/journey?path=journeys/customer-self-service/quotes/quote-to-policy.spec.ts
```

The answer is the journey of the path, as the catalogue holds it, with what its latest passage tells, in the shape of the type `JourneyReading`:

```json
{
  "path": "journeys/customer-self-service/quotes/quote-to-policy.spec.ts",
  "chain": [
    { "kind": "block", "number": 1, "application": "customer-self-service", "name": "requestQuote", "title": "Request a quote", "path": "apps/customer-self-service/blocks/quote.ts", "inputs": [], "outputs": ["quoteId"], "passage": { "state": "passed", "duration": 1840 } },
    { "kind": "relay", "from": "customer-self-service", "to": "policy-management", "after": 1, "passage": { "state": "failed", "duration": 30000 } },
    { "kind": "block", "number": 2, "application": "policy-management", "name": "acceptQuote", "title": "Accept a quote", "path": "apps/policy-management/blocks/policies.ts", "inputs": [], "outputs": [], "passage": { "state": "not_run" } }
  ],
  "passage": { "execution": "0135e6ed-c915-4346-88fb-9f25e6602534", "ranAt": "2026-12-05T10:00:00.000Z", "environment": "local", "status": "unexpected" },
  "applications": [
    { "id": "customer-self-service", "name": "Customer Self-Service", "addresses": [{ "environment": "local", "url": "http://localhost:3000" }] },
    { "id": "policy-management", "name": "Policy Management", "addresses": [{ "environment": "local", "url": "http://localhost:3010" }] }
  ],
  "data": []
}
```

- **`passage`** is the latest execution the instance keeps that ran the journey: its identifier, when it ran, the environment it ran against when the execution tells it, and the status the reporter gave the test. A journey that no kept execution ran has no `passage`, and neither have its links.
- **Each block and relay** has the `passage` of its step in that execution: `passed` or `failed`, with its `duration` in milliseconds. The steps are matched in order. Once one failed, or the execution holds no step for one, those after it are `not_run`.
- **`applications`** gives each application the journey goes through its name, and the address of each of its environments in the configuration in force: the address of its interface, or of its first API. An application the configuration does not hold has its identifier for a name, and no address. To know whether an address answers, ask `POST /api/configuration/address-check`.

A path where the catalogue holds no journey is answered with the problem `unknown_journey`, `404`; a query without a path with `400`.

## Anomalies

`anomalies` lists what keeps a function or a file apart from the catalogue, or makes it ambiguous:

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

Sometimes the database no longer tells what the files of the test repository hold: files changed while the instance was stopped, or executions were kept before their tests in steps were. A person then asks for the repository to be read again. The console offers it on the card of the test repository of the configuration.

It reads again, and the answer counts:

| Field | What was read |
|---|---|
| `tests` | The tests, and those the designs wrote for the review: how many the repository lists. |
| `blocks` | The catalogue of the blocks: how many it holds. |
| `runs` | The runs the instance did not keep yet, now kept. |
| `executions` | The executions kept without their tests in steps, now given what their report tells: how their steps ended, and their tests in steps. |

The shape of the body is the type `RepositorySyncReport` of `@open-qa-stack/domain/sessions`.
