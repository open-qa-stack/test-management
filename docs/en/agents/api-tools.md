# The tool that calls an API

**English** · [Français](../../fr/agents/api-tools.md)

Some applications are best explored through their API rather than their screens. The API tool lets an agent send a request, read the answer, and get back the lines of a Playwright test that send the same request — so what it learns turns straight into test code.

## A first look

The agent creates a customer with a `POST` on `customers`. The tool sends it, then answers with the call number, the status, the body, and this `code`:

```ts
const response3 = await request.post("customers", { data: { name: "Oqas Ada", password: `${process.env.SHOP_PASSWORD!}` } });
const body3 = await response3.json().catch(() => undefined);
```

Here the call is action 3, and the password of the test account is read from its variable, never written in the clear.

## Getting the tool

`apiTools(applications, access)` gives a session one tool for each application that has an API in its environment: `<application>_call_api`.

An agent calls the API with it as it acts on a user interface with the [browser tools](browser-tools.md). Each call that got an answer is an **action**, numbered, which a plan cites in the steps it does, and its result gives the lines of a test that make it again.

## A call

The agent gives:

- the `method`: `GET`, `HEAD`, `OPTIONS`, `POST`, `PUT`, `PATCH` or `DELETE`;
- the `path`, relative to the address of the API;
- the `query`, the `headers` and the JSON `body` it needs;
- `api`, to name the API among several of the environment.

The tool answers with:

| Field | What it holds |
|---|---|
| `action` | The number of the call. |
| `status` | The HTTP status. |
| `location` | Where a created record is, relative to the address of the API when it is on it. |
| `body` | The JSON answered, or its text. Past 20,000 characters it is cut, and `truncated` says so. |
| `changing` | For a call that reads — `GET`, `HEAD` or `OPTIONS` —, which the tool makes again at once: the paths of the values of the body that changed between the two, such as `timestamp` or `items.0.updatedAt`, 20 at most. A test never expects them. |
| `code` | The lines of a test that make the call again with the `request` fixture of Playwright, and read its JSON answer. |

A few details about `code`:

- An answer without a body, as a refusal for too many requests may be, reads as `undefined`. The assertion of the status that follows tells the status the API answered, not a JSON error.
- The path has no leading slash. The test project gives the address of the API as `baseURL`, ending with a slash, and Playwright keeps its path, such as `/api/`, which a leading slash would drop.

A call that got no answer — refused connection, or a wait past `timeoutMs`, 15 seconds by default — returns an `error` that names the address the API was expected at.

## Values never written in the clear

A string of a call may hold placeholders. The tool replaces them before it sends, and its code reads them where a test finds them:

| Placeholder | Stands for | In the code |
|---|---|---|
| `{{demo.username}}`, `{{demo.password}}` | a credential of the test account `demo` of the application | `process.env.<variable>!`, the variable the configuration names |
| `{{3.id}}`, `{{3.items.0.id}}` | a value of the body that action 3 answered | `body3.id`, `body3.items[0].id` |

A placeholder that names no declared account, no field `username` or `password`, no earlier action, or no value of its body is refused before anything is sent.

What the tool answers never shows the password of an account, nor a secret that `access.secrets` lists.

## What a call may do

- **`read-only` environment** (the default). The methods that write — `POST`, `PUT`, `PATCH` and `DELETE` — are refused before anything is sent, with what to do instead: read what the API answers, note what the operation needs.
- **`read-write` environment.** A call may write. `DELETE` removes only a record the session created: one that a `POST` or a `PUT` answered `2xx` for. The record is found by where its answer said (`location`), by an identifier its body gives — `id`, or a field ending in `Id` or `_id` — under its path, or, for `PUT`, at its path. A record removed is no longer the session's to remove.
- **Test accounts.** A test account is the one every test signs in with, and the tool cannot tell what a call changes of it.
  - A call acts as an account when it reads a value of the answer of a call that sent the credentials of that account, or of a call that acted as it.
  - For each account, the first such call that writes and is answered `2xx` gets a `note` with its answer: what it changed of the account itself, or of what the account is tied to, every test finds changed. The agent reads again what the account gives, puts back what differs, and tries what cannot be put back with an account it creates, where the application lets one sign up.
  - The description of the tool says so from the start, where the application declares an account.

## One numbering with the browser

The tools count their own calls from 1. A harness that numbers the actions of the browser too gives `access.number`, so that a call and a click share one numbering, and a plan cites both alike.
