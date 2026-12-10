# Browser tools

**English** · [Français](../../fr/agents/browser-tools.md)

The browser tools let an agent explore the user interface of an application the way a tester would: open a page, read it, click, fill a field, look at what happened. Each action also returns the line of a Playwright test that does the same thing, so what the agent explores turns straight into test code.

## A first look

The agent reads the page with a snapshot, picks an element, and acts on it. Here it clicks the Search button of an application called `shop`:

| Call | `code` returned |
|---|---|
| `shop_click` on `{ "role": "button", "name": "Search" }` | `await page.getByRole("button", { name: "Search", exact: true }).click();` |

The tool also returns the address and the title of the page after the click. More examples are in [What an action returns](#what-an-action-returns).

## Getting the tools

`browserTools(applications, access)` gives a session the browser tools of each application that has a user interface (`uiUrl`) in the environment named by `access.environment`. It returns the tools and a `close()` that releases the browser: call it once the session is over.

Each tool name starts with `<id>`, the identifier of the application with hyphens turned into underscores: `customer-self-service` gives `customer_self_service_click`.

Browser actions count against the action limit of the task; the other tools do not.

## The tools

| Tool | What it does | Browser action |
|---|---|---|
| `<id>_goto` | Opens an address of the application, absolute or relative to its user interface. | yes |
| `<id>_snapshot` | Returns the accessibility tree of the page: each element you can act on, followed by its recommended locator. With `within` — a target written as for an action — it returns only the tree of that element, such as a table, a row or a dialog. When `within` finds it by role, a part of its name is enough, as for the part of the page that holds an element. | no |
| `<id>_click` | Clicks an element. An element whose name says it removes data is clicked only with `confirm`. | yes |
| `<id>_fill` | Fills a field with a text, or with the credential of a declared test account. | yes |
| `<id>_select_option` | Chooses an option of a select element, by its label or value. A list drawn by a library is not a select element: the tool says to click it, then its option. | yes |
| `<id>_check` | Checks or unchecks a checkbox or a radio button. | yes |
| `<id>_wait_for` | Waits until an element is visible or hidden, or until the address contains a text. | no |
| `<id>_screenshot` | Writes a PNG image of the viewport, or of the whole page, and returns its path. A model that reads images also gets the image, or that of one element, as described in [Screenshots the model reads](#screenshots-the-model-reads). | no |
| `<id>_network` | Returns the latest requests of the page: the documents and the API calls, the assets when asked, and every failed request. With `answers`, each call that writes comes with the body it sent and the one it answered, but a sign-in. | no |
| `<id>_console` | Returns the latest console messages and uncaught errors of the page. | no |

With vision, the agent also gets `<app>_compare`: see [Before and after an action](#screenshots-the-model-reads) below.

## What an action returns

`goto`, `click`, `fill`, `select_option` and `check` return the address and the title of the page afterwards, and in `code` the line a Playwright test writes to do the same:

| Call | `code` |
|---|---|
| `shop_goto` with `http://localhost:3000/orders?status=open`, the user interface being at `http://localhost:3000` | `await page.goto("/orders?status=open");` |
| `shop_click` on `{ "role": "button", "name": "Search" }` | `await page.getByRole("button", { name: "Search", exact: true }).click();` |
| `shop_fill` on `{ "label": "Email" }` with `{ "account": "demo", "field": "username" }`, the account reading its user name from `SHOP_USER` | `await page.getByLabel("Email", { exact: true }).fill(process.env.SHOP_USER!);` |
| `shop_select_option` on `{ "role": "combobox", "name": "Kind" }` with `Car` | `await page.getByRole("combobox", { name: "Kind", exact: true }).selectOption("Car");` |
| `shop_check` on `{ "role": "checkbox" }` with `checked: false` | `await page.getByRole("checkbox").uncheck();` |
| `shop_click` on `{ "role": "button", "name": "Edit", "within": { "role": "row", "name": "Lena Veldane" } }` | `await page.getByRole("row", { name: "Lena Veldane" }).getByRole("button", { name: "Edit", exact: true }).click();` |

- An address of the user interface becomes its path, query and fragment; the base URL of the test completes it.
- An address of an API of the application is given whole.
- A credential is read from the variable its account declares, never written.

## Elements and locators

Tools designate an element the way a test should:

- by role and accessible name,
- by label,
- by placeholder, for a field the page gives neither a name nor a label,
- by test id (`data-testid`),
- or by text.

Matching is always exact. CSS and XPath selectors are not accepted. `within` looks for the element inside a part of the page given by its role and a part of its accessible name, such as the row of a table. A target may carry `"exact": true`, as the locators of a snapshot end with; names, labels and texts are matched exactly either way, so it changes nothing.

### How a snapshot picks a locator

In a snapshot, each element you can act on — a control, or any element the page shows as clickable — ends with `→` and the Playwright locator to use for it.

1. The candidates follow the order the Playwright documentation recommends: role and name, then label, then placeholder, then test id, then text. The first one that finds this very element, and no other, is given.
2. When none does, they are tried again inside the closest row or dialog that holds the element. A row is named by the text of its first child that has one, such as its first cell. So a button repeated on each row gets `page.getByRole("row", { name: "Lena Veldane" }).getByRole("button", { name: "Edit", exact: true })`.
3. When none does there either, the snapshot says how many elements the first candidate matches, or that no candidate applies: the page lacks a robust locator for that element.

Also in a snapshot:

- An element inside a frame is marked as out of reach.
- An element the page replaced while the snapshot was taken is marked as changed.
- A snapshot gives a locator to 150 elements at most and is cut at a line beyond 12,000 characters. It says when it was.

### Elements without a name

Some elements have a role and no accessible name, such as a list that shows only its placeholder. They are designated by their role and a text they hold. The snapshot writes `page.getByRole("listbox").filter({ hasText: "Country" })`, and the target is `{ "role": "listbox", "hasText": "Country" }`.

When a role and a name match no element while the page shows elements of that role without a name, the tool says so.

### Icons in names

An icon font draws its icons with characters from the private-use areas of Unicode. A page puts them in the accessible name of a button that shows an icon before its text. A model that copies such a name writes a space in place of the icon, or nothing, and a name is matched exactly. So no locator of the tools holds one of these characters.

In a snapshot, an element whose name holds one is given:

1. by its role and the text a person reads in it, `page.getByRole("link").filter({ hasText: "Customers" })` — the target `{ "role": "link", "hasText": "Customers" }` — when that finds it alone;
2. else by another of its facts: its label, its placeholder, its test id, its exact text, or its row;
3. else its line says `no unique locator without its icon: 4 elements match page.getByRole("button")`, as for buttons named by icons alone.

A target is rewritten the same way before a tool looks for its element, so the `code` returned holds no such character either: a name gives way to the text it holds, and the name of the part of the page, a label and a text keep the part a person reads.

When a role and a name match no element while an element of that role has that name plus an icon, the tool says so: `The page shows 1 link named so but for an icon, a character no locator can write: use the locator the snapshot gives its line.`

## Safeguards

### Removing data

What an agent removes while it explores is gone for every test and every user of the environment. So `click` refuses an element whose name says it removes data — a word such as Delete, Remove, Erase, Supprimer or Löschen in its accessible name, its label or its text — until the agent calls again with `"confirm": true`:

```text
Nothing was clicked: "Delete order" may remove data of the application, …
```

The refusal points to the other ways: read the source, or plan a test that stops before the removal, such as one that cancels its confirmation.

This is a guess from words. An element that removes data under another name is not caught, and one that only opens a confirmation is caught all the same.

### Forbidden areas

The people of the project can forbid the agents parts of an application: the [forbidden areas](../use/configuration.md#forbidden-area) of its environment. Each tool that acts states them in its description, with their pages and locators, and refuses them:

- `goto` opens no page that an area forbids whole.
- `click`, `fill`, `select_option` and `check` act on no element of such a page, on no element an area forbids on that page, and on no element inside a zone it forbids. The elements checked are those the target designates on the page as it is at that moment.

Nothing is done, and the tool answers:

```text
Nothing was done: the people of the project forbid the agents "The administration", the page /admin/users. Do not look for another way to it: carry on without it, and if the task cannot be done without it, say so in your result.
```

Reading a forbidden page — its snapshot, a wait, a screenshot — is allowed.

## Test accounts

The agent types a credential by naming the account and the field, `{ "account": "demo", "field": "password" }`. The harness reads the value from the environment variable the account declares.

Nothing of a test account is masked: a test environment shows its credentials, an agent may type them as texts, and a test may hold them.

## Screenshots the model reads

With `vision: true`, the screenshot tool gives the model the image it writes, besides its path. The solo command sets it when the configuration declares the `vision` capability of the model. Without it, the tool returns the path alone and the model is never sent an image.

- **What the model gets.** The result says where the image is, gives the states the accessibility tree confirms, and the type and size of the image: `{ "path": "…/shop-1.png", "treeStates": ["button \"Delete\" [disabled]"], "image": { "mimeType": "image/png", "width": 1280, "height": 720 } }`. The model is shown the PNG image itself, in a message of its own that follows the result.
- **States confirmed by the tree.** `treeStates` lists each element of the captured area (the page, or the element of `within`) to which the accessibility tree gives a state — `disabled`, `checked`, `selected`, `expanded` or `pressed`, and the `mixed` forms. One line per element: its role, its name and its states. A model reading an image takes a grey button for a disabled one, or a tab in bold for the chosen one. A state the image suggests and the list does not confirm is a hypothesis: the agent names it as one, and never asserts it nor plans it as expected.
- **Never reduced.** The browser has a viewport of 1280 × 720 pixels, at a scale of one, and the image is taken at that scale: 1280 pixels wide for the viewport and for the whole page (`fullPage`). Instead of a smaller image, the agent asks for one element with `within`, designated as for an action: the image is then the box of that element, at the same scale. `within` and `fullPage` do not go together. The model runtime shows no image larger than it can send whole — 2000 pixels a side and 3 MiB with the Copilot SDK. The image of a longer page is written, and the result holds its path and, under `imageNotShown`, the reason.
- **What it is for.** The description of the tool tells the agent to use the image to find what a snapshot renders poorly, such as a button without a name or an icon alone; to base no assertion on the image alone; and to hold any state it sees to `treeStates`.
- **Before and after an action.** With vision, the agent also gets `<app>_compare`. It names, by its path, a screenshot the task took earlier, and the tool captures the same area again: the viewport, the whole page or the same element. The result gives:
  - both images, before then after, and the two paths;
  - what the accessibility tree of that area lost and gained in between (`treeChanges`, its `removed` and `added` lines, without their indentation, 60 a side at most);
  - `treeStates` as it is now.

  Two images are the most one result gives. A change the images alone suggest is a hypothesis unless the tree confirms it. A path the tool did not write, or a screenshot it did not give because the page showed a secret, is refused, with the list of screenshots it may compare with. A page that shows a secret after the action gives the paths alone. The comparison is for the agent to see what an action did. A visual test is different: it compares a screen with its reference using Playwright's `toHaveScreenshot`, at the tolerance of the configuration, without a model.
- **Password fields are covered.** Before the capture, each `input` of type `password`, in the page or in one of its frames, is covered by a box of one colour, on the image written and the image sent alike, whatever the field holds.
- **A page that shows a secret is not sent.** The secrets are the values the session gives with `secrets`, such as the connection strings of the databases and the key of the model; the credentials of the test accounts are not secrets. When the text of the page, just before or just after the capture, holds one of them in any of the forms the masking of the tools knows, whatever its case, the image is written but not given: the result holds the path and, under `imageNotShown`, the reason. The text read is that of the page and of each of its frames: the rendered text, that of the open shadow roots, and the value of each field other than a password field.
- **Three images per task.** An image stays in the conversation and goes again with each later call to the model, so the harness shows a task three images at most. Past them, the result holds the path and, under `imageNotShown`, a warning that the image is not shown.
- **Counted by the harness.** Models leave images out of the tokens they report. The harness counts each image at its width times its height over 1024 — about one token per block of 32 × 32 pixels — in each model call that carries it, and gives the total in `imageTokens` among the counters of the task. A recording keeps the fingerprint and the size of an image, never the image itself, and so does the trace of a run.

A local model that reads images answers slowly once an image is in the conversation: the first token may take several seconds.

### Trying it

Declare the capability on a model that reads images, served by a local server such as LM Studio:

```json
"model": { "mode": "provider-key", "provider": "openai", "baseUrl": "http://localhost:1234/v1", "model": "local-vision-model", "capabilities": ["vision"] }
```

Then run `oqas --environment local --brief "<what to test>"` at the root of the test repository.

- The screenshots are written under `<stateDir>/screenshots`.
- The trace of the run, under `<stateDir>/traces`, gives each `tool-result` of a screenshot with the size of its image or the reason it was not shown, and `imageTokens` in the counters of each task.

## Bounds

- **Browser.** A headless Chromium. It starts at the first call of a browser tool and is shared by the applications. Each application has its own browser context, opened on its user interface at its first call. A launch or an opening that fails is tried again at the next call.
- **Where a page may go.** A page may only navigate to the origins of its application: its user interface and the APIs of the environment. Any other navigation — an address given to `goto`, a link, a script, a redirect at any hop — is cancelled before it reaches the other host. The page stays where it was, and the refusal appears among the requests.
- **Redirects.** The harness follows the redirects of a navigation itself, ten at most, then sends the browser to the last address, which is thus requested twice. A form sent with `POST` is sent once.
- **Other requests.** Requests that are not navigations, such as images or API calls, are not filtered. The calls a page makes to the local services of its application are allowed, as in a browser that loads the page directly.
- **Timeouts.**
  - An action waits five seconds for its element to be ready, and a navigation fifteen seconds; `actionTimeoutMs` and `navigationTimeoutMs` change them.
  - An action on a target that matches no element fails after one second (`missingTimeoutMs`), the time an element being drawn needs on a settled page. The five seconds are for an element that is there but not ready: disabled, covered, not shown yet.
  - A wait lasts five seconds unless the agent asks otherwise, fifteen at most.
- **Settling.** Once a page is opened or acted on, the tool waits until the page has sent no request for 300 ms, 3 s at most (`settleTimeoutMs`), so that what the page loads from its services is on the screen when it is read. A page that keeps a request open is read once that time is over.
- **Network and console.** The network and console tools keep the last 50 entries of each kind, and return 20 unless the agent asks for more. A request still waiting for its answer shows as `pending`. Titles, addresses and console messages are cut beyond 500 characters.

## Failures

An action that fails, or a snapshot whose `within` matches no element or several, says why:

- no element matches,
- the element is disabled,
- it did not become ready in time,
- or several elements match.

A snapshot of the page as it is now follows, so the agent can choose its next step without another call.

- **A label close to a name.** A label that matches no element, while one field of the page has it as its accessible name, is answered with the target of that field, by role and name. A label that ends with a mark the accessible name leaves out, such as the asterisk of a required field, is not that text alone.
- **No guessing.** The tool acts on no other element than the one it was given.
- **Disabled.** A disabled element is said to be so, so that the agent finds what must be filled or chosen first, or leaves out what needs it.
- **Elements no locator tells apart.** Several elements that no locator allowed by the test charter tells apart — by role and name, label, test id or text, alone or inside a row or a dialog — are reported as a testability defect of the application, not of the test. The agent leaves out what needs one of them and says why, rather than trying other locators.
- **Not fatal.** A user interface that does not load, an unknown account or an unset variable fails the call, not the session.

## For harnesses

Two features serve the harness rather than the model.

- **`matches(application, targets)`**, which no model calls. On the page of the application as it is now, and without waiting, it counts the elements each target designates. For each target it returns the locator as a test writes it (`code`), the number of elements (`count`), and whether it is one element the page shows (`visible`). A harness uses it to check a locator it means to rely on. It returns nothing for an application without a user interface in the environment.
- **`access.watch`**, a `PageWatcher`. With it, the page of each application is recorded with rrweb from the moment it opens, as is a page a person drives in the console. `opened(application, recordAgain)` tells the watcher the page opened and gives what records it whole again; each event follows, in the generation of its document. The recording runs in the page, where the agent does not see it: its snapshots and screenshots are unchanged.
