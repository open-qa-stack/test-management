# Browsers

**English** · [Français](../../fr/api/browsers.md)

From the console, a person can drive a browser that runs on the instance. Playwright drives it, and the console shows its page live. While they browse, the person can record what they do, replay it, and turn it into a block the tests reuse.

A short scenario:

1. `POST /api/browsers` with `{ application, environment }` opens a browser on the user interface of that application.
2. The console follows `GET /api/browsers/<id>/events` and rebuilds the page.
3. The person clicks a button: the console sends `{ "kind": "click", "generation": 3, "node": 42 }` to `POST /api/browsers/<id>/gestures`, and the instance clicks the real page.

## How it works

- **The page is not filmed.** rrweb records its document and each change of it. The console rebuilds the page in a frame of its own, sandboxed, where no script of the page runs.
- **Gestures go back to the real page.** A gesture of the person (a click, a choice in a list, a text typed, a key, a scroll, an address) is sent to the instance, which does it on the real page with Playwright.
- **Where it opens.** A browser opens on the user interface of an application in one of its environments, as the configuration in force declares it (`uiUrl`), in a window of 1280 by 800 pixels.
- **Each browser is separate.** Each has a context of its own, so two browsers share no cookie.
- **Browsers live in memory.** The process holds them, and closes them when it stops: a browser is not found again once the API has started again.

The routes are the operations of the engine on the browsers, `SharedBrowsers`, said in HTTP.

| Route | Answer |
|---|---|
| `GET /api/browsers` | The browsers open, the first opened first: each `{ id, application, environment, page: { url, title }, openedAt, recording? }`, the type `SharedBrowser`. |
| `POST /api/browsers` | Opens a browser — `{ application, environment }` — on the user interface of the application in the environment, and answers it with `201`, its page loaded. |
| `GET /api/browsers/<id>/events` | What the browser shows, as [server-sent events](#what-a-browser-shows). |
| `POST /api/browsers/<id>/gestures` | Does a [gesture](#gestures) on the page, and answers the browser, where its page is now. |
| `POST /api/browsers/<id>/designation` | Tells how a test finds the element of a node, `{ "generation": 3, "node": 42 }`, without acting on it: `{ "page": …, "element": { "role": "button", "name": "Delete" }, "code": "page.getByRole(\"button\", { name: \"Delete\", exact: true })" }`, without `element` nor `code` when no locator tells it apart. This is how the console designates what the agents are forbidden. |
| `POST /api/browsers/<id>/recording` | Starts to [record](#recordings) what the person does, and answers the browser with its `recording`. |
| `DELETE /api/browsers/<id>/recording` | Stops the recording and keeps it, and answers it, the type `Recording`. |
| `POST /api/browsers/<id>/replay` | [Replays](#replays) a recording of the application of the browser, `{ "recording": "<id>" }`, and answers what it did, the type `Replay`. |
| `DELETE /api/browsers/<id>` | Closes the browser, keeping the recording that runs, and answers `204`. |
| `GET /api/recordings` | The recordings kept, the latest started first, each without its steps but with how many: the type `RecordingSummary`. |
| `GET /api/recordings/<id>` | One recording, with its steps. |
| `PUT /api/recordings/<id>/steps/<number>/marking` | [Marks the value](#marks) of a step — `{ "kind": "varied" }` or `{ "kind": "secret", "variable" }` — and answers the recording. |
| `DELETE /api/recordings/<id>/steps/<number>/marking` | Takes the mark to vary of a step away, and answers the recording. |
| `DELETE /api/recordings/<id>/steps/<number>` | Cuts the step out of the recording, those after it moving up a number, and answers the recording. A step the recording does not have, and its only step, are refused, `422 browsing_refused`. |
| `POST /api/recordings/<id>/block` | [Makes a block](#blocks) of the recording, `{ "title" }`, written to the test repository and committed, and answers it as `GET /api/blocks` gives it, `201`. |
| `GET /api/recordings/<id>/trace` | The Playwright trace of the recording, `application/zip`, which the trace viewer the console serves opens. |

The shapes of the bodies are the types of `@open-qa-stack/domain/sessions`. Every answer is given with `cache-control: no-store`; every answer that is not a success is a [problem](sessions.md#problems).

## What a browser shows

The stream opens on the whole page: the browser records its document again for each follower, so someone who joins late sees it too. Each message has an event as `data`, of a `kind`:

| `kind` | What it tells |
|---|---|
| `page` | An event rrweb recorded of the page, `event`, and the `generation` of the document it belongs to, from 1. A document whole — an event of type 4, which tells its address, then one of type 2 — starts a generation, which numbers the nodes of the document anew. |
| `moved` | Where the page is after a gesture: `page: { url, title }`. |
| `step` | A step a recording kept: `step`, as in a [recording](#recordings). |
| `closed` | The browser closed: the stream ends. |

A comment is sent at each heartbeat, so the proxies on the way do not cut a stream that has nothing to say. A password typed is masked in what rrweb records: the console never shows one.

## Gestures

A gesture is an object of a `kind`. A gesture on an element names it by two numbers:

- the `generation` of the document the person saw;
- the `node` rrweb gave the element in it.

A node of a past generation is refused, since the page changed since.

| `kind` | Its fields | What it does |
|---|---|---|
| `click` | `generation`, `node` | Clicks the element. |
| `select` | `generation`, `node`, `value` | Chooses the option of the value in a list. |
| `credential` | `generation`, `node`, `account`, `field` | Fills the element with the user name, `field: "username"`, or the password, `"password"`, of a test account the configuration declares for the application, read from its variable — the environment of the API, completed with the values saved in the settings. The value never travels: the person names the account. |
| `expect` | `generation`, `node` | Does nothing to the page: the recording that runs keeps what the element shows as a step that expects it — the value of a field (`toHaveValue`), else its text (`toHaveText`; `toContainText` with its first 200 characters for a longer one), else the element itself (`toBeVisible`); a password is never kept. Refused, `422 browsing_refused`, when nothing is recorded. |
| `type` | `text`, up to 2,000 characters | Types the text where the page has its focus. |
| `press` | `key` | Presses a key where the page has its focus: one of `Enter`, `Tab`, `Escape`, `Backspace`, `Delete`, the arrows, `Home`, `End`, `PageUp` and `PageDown`; a space is typed. |
| `scroll` | `x`, `y`, each up to 10,000 pixels either way | Scrolls the page from its middle. |
| `goto` | `url` | Opens an address, absolute or a path of the application. The person goes where they want: no address is refused but one that is not of a page. |
| `back`, `forward`, `reload` | — | Goes back, forward, or loads the page again. |

Gestures run one after the other, in the order they came.

## Recordings

A recording keeps what the person does on a browser as steps. Each step comes with the Playwright code a test writes for it, and holds:

- its `number`, from 1, and its `kind`;
- when it was done, and the page it was done on;
- the locator of its element, when one tells it apart from the others: by its role and name, its label, its test identifier, its text;
- the `code`.

How steps are written:

- The first step opens the page where the browser is.
- Texts typed one after the other into one field make one step, which fills it.
- A step on a password fills it from a variable, so a recording keeps no password. A password typed by hand leaves a comment saying so.
- An element no locator tells apart leaves a comment that says how to make it one.

A recording is also kept from the run of a test, out of the trace that run kept: see [a run kept as a recording](tests.md#a-run-kept-as-a-recording).

Where a recording is kept:

- **The steps** go to the database of the instance once the recording stops, under its identifier.
- **The Playwright trace** of the page while it recorded (its actions, its documents and its screens) goes beside the test repository, in `<stateDir>/recordings/<id>.zip`. So a recording starts only on an instance started with a test repository.

### Marks

Once the recording is kept, a person can mark the value a step fills, types or chooses. The step keeps it as its `mark`.

| Mark | Body | What it means |
|---|---|---|
| To vary | `{ "kind": "varied" }` | The value is data, which the tests vary rather than keep the one recorded. A session started from the recording is told so. |
| Secret | `{ "kind": "secret", "variable" }` | The test reads the value from the variable, written in capitals, digits and `_` from a capital. The recording forgets the value, and the code of the step reads the variable. |

- A password, whose value was never kept, is made a secret to name its variable.
- An option chosen is no secret.
- A mark to vary can be taken away. A secret cannot, since its value is forgotten: record the step again to keep one.

### Replays

A recording replays on a browser open on its application, in any of its environments, the way a test runs it: each step finds its element by its locator, not by a node, and gives the value recorded, or reads a secret or a credential from its variable.

The browser shows each step as it is done. The answer comes once they all are, or at the first that cannot be: `{ "browser", "replayed": 2, "of": 3, "failure": { "step": 3, "reason": "…" } }`, without `failure` when every step was done.

**When a step fails.** A step fails when its element is not found, when no locator told it apart, when its variable is not set, and for a password the recording does not keep. The reason says what to do.

**Steps that check.** A step that expects what an element shows checks it: its value, its text whole or in part, that it is visible, or how many elements its locator finds. A step that expects the opposite checks that the element is hidden, shows something else, or that the locator finds any other number. An element that shows otherwise stops the replay, saying what it shows.

**Several applications.** A run of a test of several applications kept as a recording has steps on the tab of another application. Such a step is done on a tab of the browser, opened in the same context on the user interface of that application in the environment of the browser, as a test of several applications opens one. The person following the browser is shown its page alone, and the tabs are closed once the replay ends. An application without an address of its user interface in that environment stops the replay at its first step, saying so.

**Limits.**

- A recording of another application is refused, `422 browsing_refused`.
- The steps replayed are not added to the recording the browser keeps, if it keeps one.

### Blocks

A person makes a block of a recording under a title, such as `Request a quote`. The block is:

- a function of the blocks folder of its application, `apps/<application>/blocks/request-a-quote.ts` by default, named after the title, `requestAQuote`;
- whose step, `test.step("Request a quote", …)`, runs the code of the steps in order;
- which takes the page, then each value to vary as a parameter, a `string` named after its element; a secret is read from its variable;
- which imports its `test` from the fixtures the tests share, else from Playwright, and bears its identifier, the tag `@oqas-id`.

The file is committed alone to the branch the test repository is on, and the block joins the catalogue.

It is refused, `422 browsing_refused`, with what to do, for:

- a title that names no function: it must start with a word, not be one word TypeScript keeps, and have at most 120 characters;
- the name or the title of a block the repository has;
- a file already there;
- an instance without a configuration in force;
- a test repository git cannot commit to: not the root of a repository with a commit, no branch, an operation under way, or a hook that refuses.

## Problems

| `code` | Status | When |
|---|---|---|
| `invalid_request` | `400` | The body of an opening names no application or no environment; that of a gesture is none of the gestures; that of a designation names no node; that of a replay names no recording; that of a mark is none of the marks, or the number of its step is not one from 1; that of a block names no title. |
| `unknown_browser` | `404` | No browser is open under the identifier: it was closed, or the instance started again. The detail says to list them with `GET /browsers`. |
| `unknown_recording` | `404` | The instance keeps no recording under the identifier, or no trace of it. The detail says to list them with `GET /recordings`. |
| `browsing_refused` | `422` | What was asked cannot be done, and the detail says what to do instead: an application, an environment or a user interface the configuration does not declare; a user interface that does not load; a node of a page that changed since, or no longer on it; a gesture the element does not take; an account the application does not declare, or a variable not set; an address that is not of a page, or that does not load; a recording started twice, or stopped when none runs; a recording on an instance with no test repository; a step that gives no value to mark, a value to vary that was not kept, an option made a secret, a secret whose mark is taken away. |
