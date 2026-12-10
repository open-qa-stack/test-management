# Configuration file

**English** · [Français](../../fr/use/configuration.md)

`oqas.json` tells Open QA Stack what to test and how. It sits at the root of your test repository and describes the applications to test, what is known about them, where the tests go, which model to use and how far the agents may go on their own. Write it once, and every run, in solo mode or on an instance, starts from it.

An instance keeps its own configuration in its database; this file gives it its first revision, and is taken or written when a person asks for it (see [the configuration of an instance](#the-configuration-of-an-instance)). An instance can also import the same file.

## A first example

One web application with its API, its OpenAPI contract and its database, and a model served on your machine:

```json
{
  "formatVersion": 1,
  "applications": [
    {
      "id": "customer-self-service",
      "name": "Customer Self-Service",
      "type": "web-and-api",
      "authentication": {
        "method": "form",
        "accounts": [{ "name": "demo", "usernameEnv": "CSS_DEMO_USERNAME", "passwordEnv": "CSS_DEMO_PASSWORD" }]
      },
      "environments": [
        {
          "name": "local",
          "uiUrl": "http://localhost:3000",
          "apis": [{ "name": "customer-self-service-backend", "baseUrl": "http://localhost:8080" }]
        }
      ]
    }
  ],
  "knowledge": [
    {
      "id": "customer-self-service-api",
      "type": "openapi",
      "url": "http://localhost:8080/v3/api-docs",
      "attachments": [{ "application": "customer-self-service", "environment": "local", "api": "customer-self-service-backend" }]
    },
    {
      "id": "customer-self-service-db",
      "type": "postgresql",
      "connectionStringEnv": "CUSTOMER_SELF_SERVICE_DB_URL",
      "attachments": [{ "application": "customer-self-service", "environment": "local" }]
    }
  ],
  "model": {
    "mode": "provider-key",
    "provider": "openai",
    "baseUrl": "http://localhost:1234/v1",
    "model": "local-model",
    "apiKeyEnv": "OQAS_MODEL_API_KEY"
  },
  "autonomy": { "level": "autonomous" }
}
```

The model identifier in the examples is a placeholder until a local model is chosen. A complete example for a three-application target lives in [`examples/lakeside-mutual/oqas.json`](../../../packages/domain/examples/lakeside-mutual/oqas.json) of `@open-qa-stack/domain`.

## The file format

- The file is JSON, optionally preceded by a byte order mark.
- Its JSON Schema (draft 2020-12) is [`schema/oqas.schema.json`](../../../packages/domain/schema/oqas.schema.json) of `@open-qa-stack/domain`. Point the optional `$schema` key at it to get completion in your editor.

## Secrets stay out of the file

The file never holds a password, a token, a key or a connection string. Wherever one is needed, the file names an environment variable instead, and the command reads the value at run time.

- A variable name must match `^[A-Z_][A-Z0-9_]*$`. Anything else is refused, and the refused value is never repeated in an error.
- The rule checks the shape of the name only. A secret that happens to look like a variable name (for example `ABC123`) cannot be told apart, so keep values out of the file.
- A key written twice in the same object is refused, so that nothing can hide behind a later occurrence.

## Validation

`validateConfig(content, env)` takes the file content and the environment, and returns either the resolved configuration or a list of errors. It reads no file and opens no network or database connection; testing that a knowledge source answers is a separate step.

Each error has:

- a `kind`;
- a `path`: a JSON Pointer to the offending location, `""` for the whole document;
- a `rule`;
- a `message`. Messages never repeat a value read from the file or from the environment. They may name a key the schema defines, or an environment variable the file references.

| Kind | Rules |
|---|---|
| `syntax` | `json` |
| `structure` | `required`, `unknown-key`, `duplicate-key`, `wrong-type`, `empty-value`, `too-few-items`, `too-few-keys`, `below-minimum`, `unknown-variant`, `retired-level`, `retired-key`, `format-version`, `slug`, `env-var-name`, `charter-rule-id`, `container-name`, `page-path`, `digest`, `openapi-source`, `document-source`, `logs-source`, `duplicate`, `ui-url-required`, `url-absolute`, `url-scheme`, `url-credentials`, `path-absolute`, `path-outside-root`, `path-invalid` |
| `reference` | `unknown-reference`, `api-without-environment` |
| `environment` | `env-var-missing` |

`resolvedConfig(document)` gives a configuration the validation accepted, with every default applied, as `validateConfig` does.

## The configuration of an instance

An instance keeps its configuration in its database, its one source, as revisions. Each revision holds:

- the whole document, as this file holds it;
- its date;
- its origin: `file`, `console` or `command`;
- the SHA-256 digest of the file that holds it, which tells whether this file differs from it.

This file is a copy: it gives an instance its first revision, and is taken or written when a person asks for it. The types and the port of the store that keeps the revisions are in `src/configuration-life/` of `@open-qa-stack/domain`; the operations on them are in [the engine](../contributing/engine.md#the-operations-on-the-configuration).

The documents of the sources declared `stored` are kept in the same database, apart from the revisions: a revision declares a source, and its documents are uploaded to it. Their types, the rules of an upload, the refusals and the port of the store that keeps them are in `src/knowledge-documents/`.

| Function or type | What it does |
|---|---|
| `revisionDocument(content)` | Reads a file that would become a revision, validated as above but for the environment: a revision names the variables its runs read, and the run tells whether they are set. |
| `configurationText(document)` | Writes a configuration as it is written to this file: its keys in the order the schema declares them, indented by two spaces, with a final newline. The same document is always the same text, so the diff of the file shows what changed. |
| `fileStateOf(revision, digest)` | Tells how the file stands to the revision in force: `in_step`, `changed` when it differs, or `missing`. |
| `StaleRevisionError`, `InvalidConfigurationError`, `NoConfigurationError` | The refusals of the configuration, which each presentation words. |

## Keys

Types used below:

- a *slug* matches `^[a-z0-9]+(-[a-z0-9]+)*$`;
- a *variable* is the name of an environment variable;
- a *URL* is absolute, uses `http` or `https`, and carries no user name or password;
- a *path* is relative to the test repository root, may not leave it, and contains no control character.

### Root

| Key | Type | Required | Example |
|---|---|---|---|
| `$schema` | string: a relative path, or a URL | no | `"./node_modules/@open-qa-stack/domain/schema/oqas.schema.json"` |
| `formatVersion` | `1` | yes | `1` |
| `language` | `en` or `fr` | no, `en` by default | `"fr"` |
| `applications` | array of [applications](#application), at least one | yes | see below |
| `knowledge` | array of [knowledge sources](#knowledge), possibly empty | yes | `[]` |
| `repository` | [repository layout](#repository) | no | `{ "journeysDir": "journeys" }` |
| `charter` | [test charter changes](#charter) | no | see below |
| `cartography` | [how the sources are mapped](#cartography) | no | `{ "concurrency": 2 }` |
| `design` | [how the tests are designed](#design) | no | `{ "reviewPlan": false }` |
| `model` | [model connection](#model) | yes | see below |
| `agents` | [what the team asks of each agent](#agents) | no | `{ "writer": { "instructions": "Name the pages as the business does." } }` |
| `autonomy` | [autonomy level](#autonomy) | no, `bounded` with ten minutes per task by default | `{ "level": "autonomous" }` |

`formatVersion` is the version of the file format, independent of the product version.

`language` is the language the product speaks to you in, as a BCP 47 tag. It covers:

- the console, and the conversation of the command line;
- what the agents say: their messages, the reasons they give, the remarks of the reviewers;
- what the cartography writes of the knowledge: the labels and descriptions of the domains, the roles of the elements and the files of the domains. Their identifiers stay English slugs.

The instructions the agents are given, and the notes and refusals of the harness, stay in English. The language of the tests is set apart, by [`testLanguage`](#design).

### Application

| Key | Type | Required | Example |
|---|---|---|---|
| `id` | slug, unique | yes | `"policy-management"` |
| `name` | non-empty string | yes | `"Policy Management"` |
| `type` | `web`, `api` or `web-and-api` | yes | `"web-and-api"` |
| `authentication.method` | `none` or `form` | yes | `"form"` |
| `authentication.accounts` | array of [accounts](#account) | no | see below |
| `resetCommand` | non-empty string | no | `"npm run reset-data"` |
| `resetInstructions` | non-empty string, 2000 characters at most | no | `"The page /admin/reset puts the demo data back with its button Reset."` |
| `environments` | array of [environments](#environment), at least one | yes | see below |
| `forbidden` | array of [forbidden areas](#forbidden-area) | no | see below |

`resetCommand` is a shell command that puts the data of the application back to their starting state.

- Before each run of the tests, the `global-setup.ts` of the test repository runs it, for the environment the tests run against, unless that environment gives a command of its own. The tests may then change the data freely.
- A command that fails stops the run before its first test, with what it wrote.
- Give it by environment where one of them is shared and cannot be reset.

`resetInstructions` explains, in your own words, how the data are put back where no command does it: a page, a call of the API, a button. The agent that plans is given it, and a scenario that changes data puts them back as it says, in its step that restores. Where `resetCommand` applies, it is not given: the reset does it.

### Forbidden area

What the people of the project forbid the agents in an application:

- the pages of a path;
- an element of every page;
- or a zone (an element whose elements are all forbidden) of the pages of a path.

| Key | Type | Required | Example |
|---|---|---|---|
| `name` | non-empty string | yes | `"The deletion of an account"` |
| `page` | path from the root of the user interface, `*` for any characters | `page` or `element` | `"/admin/*"` |
| `element` | one of `role` (with `name`), `label`, `placeholder`, `testId` or `text`, and `within` | `page` or `element` | `{ "role": "button", "name": "Delete the account" }` |
| `environment` | name of an environment of the application | no, every environment by default | `"staging"` |

How they combine:

- `page` covers the paths its pattern takes whole, without the query: `/admin/*` covers `/admin/users`, not `/admin`.
- Without `element`, the pages it covers are forbidden whole. Without `page`, the element is forbidden on every page.
- `element` designates the element as a test finds it, with the locators the test charter recommends: by role and accessible name, by label, by placeholder, by test id, or by text. When it repeats, `within` names the part of the page it sits in (a role, and a part of its name).

The harness holds the agents to them:

- The browser tools of an agent open no forbidden page. They act on no element of a forbidden page, nor on a forbidden element, nor on one inside a forbidden zone. The tool answers what is forbidden and that the agent is to do without it, and nothing is done.
- A test the designer writes is refused when it opens a forbidden page or uses the locator of a forbidden element. What it does inside a zone is not seen in its code.

### Account

Test accounts used to sign in. The format keeps them with the application's authentication; the other test data sets are not supported by this format version.

| Key | Type | Required | Example |
|---|---|---|---|
| `name` | non-empty string | yes | `"demo"` |
| `usernameEnv` | variable | yes | `"CSS_DEMO_USERNAME"` |
| `passwordEnv` | variable | yes | `"CSS_DEMO_PASSWORD"` |

### Environment

| Key | Type | Required | Example |
|---|---|---|---|
| `name` | non-empty string, unique within the application | yes | `"local"` |
| `uiUrl` | URL | for `web` and `web-and-api` | `"http://localhost:3010"` |
| `exploration` | `read-only` or `read-write` | no, `read-only` by default | `"read-write"` |
| `leftData` | `allowed`, `preferably-restored` or `restored` | no, `preferably-restored` by default | `"restored"` |
| `allow` | `design` and `run`, each `true` or `false` | no, both allowed by default | `{ "design": false }` |
| `resetInstructions` | non-empty string, 2000 characters at most | no, that of the application by default | `"Remove the customers whose name starts with Oqas."` |
| `resetCommand` | non-empty string | no, that of the application by default | `"docker compose down -v && docker compose up -d --wait"` |
| `apis` | array of [named APIs](#named-api) | no | see below |

`exploration` says what the agent that explores the user interface may do in this environment:

| Value | What the agent may do |
|---|---|
| `read-only` | Browse, search, filter and open forms to read their fields. The harness refuses any click that would create, change or remove data. |
| `read-write` | For an environment whose data may be changed: also submit the forms that create or change data, to see what the application answers. A click that would remove data stays refused. |

`leftData` says what the tests may leave of the data they write in this environment, when no command resets them:

| Value | What the tests may leave |
|---|---|
| `allowed` | Anything. |
| `preferably-restored` | What they can put back is put back; otherwise they write on data of their own, such as a customer they sign up themselves. |
| `restored` | Nothing: each scenario that writes puts back all it changed, its own data too. |

`allow` says what the agents may do in this environment: `design`, write tests there; `run`, run tests there. Each is allowed when left out.

Open QA Stack is not meant to work against production. An environment that should not have tests written or run against it says so. A session that writes tests, or a launch or a campaign that runs them, is then refused before it starts, with a message that names the applications that forbid it and what to do. Nothing is refused by the address itself: you decide.

`resetCommand` resets the data of the application in this environment before each run of the tests, in place of the [command of the application](#application). `resetInstructions` explains how they are put back there, in place of the [explanation of the application](#application).

### Named API

| Key | Type | Required | Example |
|---|---|---|---|
| `name` | non-empty string, unique within the environment | yes | `"policy-management-backend"` |
| `baseUrl` | URL | yes | `"http://localhost:8090"` |
| `key` | [API key](#api-key) | no | see below |

### API key

The key an API of the environment asks for on every call. It belongs to the environment, as a test account does: the file names the variable that holds it, never its value.

| Key | Type | Required | Example |
|---|---|---|---|
| `header` | header name | yes | `"Authorization"` |
| `prefix` | string | no | `"Bearer "` |
| `valueEnv` | variable | yes | `"CUSTOMER_CORE_API_KEY"` |

The agent that explores the API sends the header with every call, without being given the key, and an answer it reads never shows it. The tests of the API get it from their Playwright project, as an extra header of the `request` fixture, so that no test writes it.

### Knowledge

A knowledge source is something the agents read to learn about the applications: a contract, a database, a document, source code or logs. Every source has an `id`, a `type`, the keys its type requires, and its `attachments` when it describes given applications.

| Key | Type | Required | Example |
|---|---|---|---|
| `id` | slug, unique | yes | `"policy-management-api"` |
| `type` | `openapi`, `postgresql`, `document`, `source-code` or `logs` | yes | `"openapi"` |
| `attachments` | array of [attachments](#attachment) | no: left out, or empty, for a source of the whole project | `[{ "application": "policy-management" }]` |
| `url` | URL, for `openapi`; exactly one of `url` and `path` | see type | `"http://localhost:8090/v3/api-docs"` |
| `path` | path, for `openapi`, `document`, `source-code` and `logs` | see type | `"contracts/policy-management.json"`, `"specs/quotes.md"`, `"../policy-management"` |
| `stored` | `true`, for `document`; exactly one of `path` and `stored` | see type | `true` |
| `connectionStringEnv` | variable, for `postgresql` | see type | `"POLICY_MANAGEMENT_DB_URL"` |
| `writes` | `none` or `cleanup`, for `postgresql`: whether the agents may try the SQL that removes what a test writes, see [the cleanup of a test](../agents/designer.md#the-cleanup-of-a-test-that-writes) | no, `none` by default | `"cleanup"` |
| `commands` | `none`, `git` or `shell`, for `source-code` | no, `git` by default | `"none"` |
| `container` | container name, for `logs`; exactly one of `path` and `container` | see type | `"policy-management-backend"` |
| `engine` | `podman` or `docker`, for `logs` with a `container` | with `container` | `"podman"` |

The other kinds of knowledge the product plans (SOAP contracts, tickets, test data sets) are not supported by this format version.

#### Paths

- The path of a contract or a document stays inside the test repository.
- A `document` path is one file, read as Markdown, or a folder, whose Markdown files are all read: `"specs"`.
- The path of a `source-code` folder, or of a log file, may lead outside the test repository, since the code of an application often lives in another repository: `"../policy-management"`. The agents' reading and git tools never leave that folder.

#### Stored documents

A `document` source declared `"stored": true` holds documents uploaded to the instance rather than files of the test repository. The database of the instance keeps them, and only it.

- Each is a Markdown file of 1,000,000 bytes at most, text in UTF-8, named once in its source.
- An upload holds 20 at most, and is kept whole or not at all.
- When a run starts, it writes the documents of each such source to `<stateDir>/documents/<id>/`, which it empties first. Its agents read them there as they read a folder of the repository; `resolvedConfig` gives the source that folder as its `path`.
- The folder is a copy for the run, not a second place to write them: what is written there is replaced by the next run.
- The documents stay with the identifier of their source: a source removed from the configuration, then declared again under the same identifier, finds them again.

#### Logs

A `logs` source gives the agents the lines a service writes:

- those of a file: `{ "path": "../policy-management/logs/service.log" }`;
- or those of a container, read with `podman logs` or `docker logs`: `{ "container": "policy-management-backend", "engine": "podman" }`.

Attach it to the environment the service runs in. The agents read it after an action, to see what the service did; the cartography does not map it. It is meant for the solo mode, where the service runs on the same machine as the agents: a worker that does not run the application cannot reach its file or its container.

#### Commands in source code

`commands` sets the risk an agent may take in a source code folder:

| Value | What the agents may do |
|---|---|
| `none` | Only list, search and read files. |
| `git` (default) | Also read the history with `git log`, `git blame` and `git show`, run without a shell and limited to the folder. |
| `shell` | Run any command in the folder, with the rights of the user who runs the agents: such a command can write, and read outside the folder. Choose it only where you accept that risk. |

### Attachment

An attachment ties a source to an application, and optionally to one of its environments and APIs.

- A source with attachments describes the applications they name: the sessions read it in the environments they leave open or name.
- A source without any is of the whole project, and read in every environment.
- A session that tests none of the applications of a source still reads it, but each answer of its tools warns that it describes other applications (see [the tools of the knowledge](../agents/knowledge-tools.md#failures)).

| Key | Type | Required | Example |
|---|---|---|---|
| `application` | slug of a declared application | yes | `"policy-management"` |
| `environment` | name of an environment of that application | no | `"local"` |
| `api` | name of an API of that environment; requires `environment` | no | `"policy-management-backend"` |

### Repository

Where things go in the test repository. All keys are optional paths.

| Key | Default | Description |
|---|---|---|
| `appsDir` | `apps` | One folder per application, named after its `id`, holding its tests. |
| `testsDir` | `tests` | Folder, inside each application folder, holding its tests: a folder per domain, then one per functionality, and the tests of its API in `api`. |
| `blocksDir` | `blocks` | Folder, inside each application folder, holding its reusable blocks. |
| `journeysDir` | `journeys` | Folder holding the journeys across applications: the tests of the levels `cross-application` and `end-to-end`, a folder per application they start in. |
| `stateDir` | `.oqas` | Where the solo mode keeps its state, and where an instance that is given no other database keeps its own, in the file `oqas.db`. |
| `knowledgeDir` | `.oqas/knowledge` | Where the mapper writes its knowledge base: the cards of the sources and the knowledge base that puts them together by domain. The former key `indexDir` is refused with the rule `retired-key`, and a folder written under `.oqas/index` is not read. |

### Charter

The test designer and the reviewer apply the default [test charter](test-charter.md) of `@open-qa-stack/harness`. The `charter` key changes it; both of its keys are optional.

| Key | Type | Example |
|---|---|---|
| `disable` | array of `{ "rule", "reason" }`: the identifier of a default rule, and why it does not apply | `[{ "rule": "PW-WAIT-01", "reason": "The legacy grid has no loading state." }]` |
| `add` | array of `{ "id", "statement", "reason" }`: a rule of your own, applied after the default ones | see below |

```json
{
  "disable": [{ "rule": "PW-SHOT-01", "reason": "Screenshots are taken by the reporter." }],
  "add": [{ "id": "TEAM-TAG-01", "statement": "Tag every test with its domain, such as @policies.", "reason": "The nightly run selects tests by domain." }]
}
```

- A rule identifier is made of upper case words and digits separated by hyphens, such as `PW-WAIT-01` or `TEAM-NAMING-01`.
- A rule disabled twice, or an identifier added twice, is refused as a `duplicate`.
- When the charter is applied, a disabled identifier that names no default rule is refused with `unknown-charter-rule`, and an added identifier already taken by a default rule with `duplicate`. Both errors point at the offending key, such as `/charter/disable/0/rule`.

### Cartography

The cartography is the step where an agent reads each knowledge source and maps it.

| Key | Type | Default | Example |
|---|---|---|---|
| `concurrency` | integer, 1 or more | `1` | `2` |

`concurrency` is the most sources mapped at once, each in a task of its own with its own session of the model. More than one needs a model server that answers several requests at once. A value that is not a whole number of 1 or more is refused with its JSON path, such as `/cartography/concurrency`.

### Design

How the agents plan, write and review the tests.

| Key | Type | Default | Example |
|---|---|---|---|
| `reviewPlan` | boolean | `true` | `false` |
| `reviewTests` | boolean | `true` | `false` |
| `reviewCode` | boolean | `true` | `false` |
| `levels` | array of levels, at least one, each once | `["smoke", "functional", "business"]` | `["functional"]` |
| `passes` | `by-level` or `single` | `by-level` | `single` |
| `architecture` | `page-objects`, `fixtures` or `standalone` | `page-objects` | `standalone` |
| `fixturesFile` | path relative to the test repository | `fixtures.ts` in the folder `shared` of the applications | `support/test.ts` |
| `apiTests` | boolean | `true` | `false` |
| `reference` | boolean | `true` | `false` |
| `visualTests` | boolean | `true` | `false` |
| `visualTolerance` | number from 0 to 1 | `0.01` | `0.05` |
| `testLanguage` | `en` or `fr` | `en` | `"fr"` |

#### Reviews

- `reviewPlan`: the agent that plans submits its scenarios in several calls, and the harness sets aside each one another already covers. It first compares them by their code: the same steps, the same values, no text expected that the other does not expect. With `reviewPlan`, an agent of its own then reviews the scenarios the code let through, in sessions of the model of their own. `false` keeps the comparison by the code alone, and spares those sessions.
- `reviewTests`: an agent of its own reads each test that passed against the scenario of its plan, in a session of the model of its own. What it finds is told once to the agent that wrote the test, and kept with the test: it refuses none.
- `reviewCode`: another agent of its own reads the code of each test that passed for its quality, against the test charter. What the agent that wrote the test can repair is told to it once; what its plan fixed, such as a date asserted, is kept for a person. It refuses no test.

#### Levels and passes

`levels` names the levels of the pyramid of tests a plan is asked for, from its base to its top:

| Level | What a test of it verifies |
|---|---|
| `smoke` | The application answers: it opens its first address and finds one text. |
| `functional` | One behaviour of one screen, a test each: a search by first name and a search that matches nothing are two tests. |
| `business` | A whole journey ends as it must, through several screens and with real data. |
| `cross-application` | An action in one application has its effect in another. |
| `end-to-end` | A journey goes through three applications or more. |

`passes` says how those levels are designed:

- `by-level`: each level is a pass of its own, from the base of the pyramid to its top. An agent plans that level alone, another writes its tests, and the next level starts once that one is over, told the tests it gave.
- `single`: every level is planned in one pass.

#### Architecture

`architecture` says how the tests of the repository are built:

| Architecture | What a test looks like |
|---|---|
| `page-objects` | It acts on the page objects of the screens, one class per screen under `<application>/pages/`, written from the plans and added to, never written again. It is given each application by the fixtures the tests share. |
| `fixtures` | Each line acts on the page. It imports the fixtures the tests share, which give each application. |
| `standalone` | It imports Playwright itself, and nothing is written beside it: for a repository with an architecture of its own. |

`fixturesFile` names the file of those fixtures. A file already there is kept as it is, and written when the repository has none.

`testLanguage` is the language of what the tests say, as a BCP 47 tag: their titles, their steps and the intents written in their code. The code itself, its names included, stays in English.

#### API, reference and visual tests

`apiTests` follows the pass of the screens of each level with a pass of the APIs, for the applications that have one in the environment. An agent calls each operation the brief is about, and each test calls the API with the `request` fixture of Playwright, opens no browser, and verifies a business rule of one operation: its nominal path, an alternative path or an error. Those tests are in the folder `tests/api` of their application, a Playwright project of its own.

`reference` runs the tests the repository already has before the design, in a step of its own. Those that pass then are the reference, and must pass after the design.

- At the end of the run, a test of the reference that fails is run again without the new tests. When it passes then, the new tests broke it and it is repaired. When it fails then as well, the data the design changed broke it, and the run says so, for a person to put the data back or to give the environment a command that resets them.
- A test that failed already before the design is left as it is.
- `false` spares that step, which runs every existing test once more. The run then tells apart a test the new tests broke by running it again without them, and the last verdict the instance keeps of it tells whether it passed before.

`visualTests` adds a last pass, of visual tests. An agent plans the states of the screens worth comparing (a screen as it opens, a dialog open, a page a click leads to), and each test compares the whole page with a reference made at its first run and committed with it. `visualTolerance` is the share of the pixels that may differ. A reference is that of one browser on one machine.

### Model

`mode` tells how the model is reached:

- `provider-key`: with a provider key, on an OpenAI-compatible server or on the API of Anthropic;
- `github`: with the GitHub account of the machine, for a model of GitHub Copilot.

#### With a provider key

| Key | Type | Required | Example |
|---|---|---|---|
| `mode` | `provider-key` | yes | `"provider-key"` |
| `provider` | `openai`: an OpenAI-compatible API; `anthropic`: the native API of Anthropic | yes | `"openai"` |
| `baseUrl` | URL | yes | `"http://localhost:1234/v1"` |
| `model` | non-empty string, as the server names the model | yes | `"local-model"` |
| `apiKeyEnv` | variable, when the server requires a key | no | `"OQAS_MODEL_API_KEY"` |
| `capabilities` | list of `vision`: what the model can do besides reading and writing text | no | `["vision"]` |
| `reasoningEffort` | non-empty string, as the server names it: how much the model reasons before it answers | no | `"none"` |
| `requestTimeoutSeconds` | whole number of seconds, one at least: the longest wait for the answer to one request | no | `120` |

The console offers by name the providers whose API is known, and fills in their address, how it is spoken to and the variable their key is usually kept in: the five that `MODEL_PROVIDERS` lists, OpenAI first. Any other server, a model run on your machine among them, is reached by its address, as an OpenAI-compatible one.

With `anthropic`:

- `baseUrl` is the root of the API, `https://api.anthropic.com`, and the agent runtime calls it itself, in the API of Anthropic, with no gateway between.
- It keeps the prompt of each session in the cache of Anthropic, which the OpenAI-compatible API of Anthropic does not. Each session counts its calls and their tokens, cache read included, from what the runtime reports.
- `reasoningEffort` takes a word of Anthropic, such as `low`, `medium` or `high`.
- `requestTimeoutSeconds` does not apply: the runtime bounds its requests itself.

Anthropic is offered this way; its OpenAI-compatible address is still reached as any other server, without the cache.

#### With the GitHub account of the machine

| Key | Type | Required | Example |
|---|---|---|---|
| `mode` | `github` | yes | `"github"` |
| `model` | non-empty string, as Copilot names the model | yes | `"gpt-5"` |
| `capabilities` | list of `vision` | no | `["vision"]` |
| `reasoningEffort` | non-empty string, among the efforts Copilot offers for the model | no | `"high"` |

- The account is the one the GitHub CLI (`gh auth login`) or the Copilot CLI signed in with, on the machine that runs the product: a workstation, or the machine that hosts an instance.
- It needs a GitHub Copilot subscription.
- The file names no key, and the product reads no token: the SDK of Copilot finds the account itself.
- On a machine several people use, they all go through that account.
- An address, a key, a wait or a provider is refused for this mode, at its JSON path.

#### A model per role

Either way, `roles` gives a role a model of its own, offered by the same connection, with the same key. A role it leaves out uses `model`.

| Key | Type | Required | Example |
|---|---|---|---|
| `roles.cartographer`, `roles.designer`, `roles.reviewer` | the agent that maps the knowledge, the one that plans and writes the tests, the ones that review the plan and the tests | no | `{ "model": "small-model" }` |
| `roles.<role>.model` | non-empty string | yes | `"small-model"` |
| `roles.<role>.capabilities`, `roles.<role>.reasoningEffort` | as for `model`; what is set on `model` is not taken over, since it is said of another model | no | `["vision"]` |

The journal of a run tells the model of each role that has one, and the cards, the knowledge base and the state of a design keep the model that produced them. The prerequisites check that the server answers, not that it offers each model.

#### Options

- `vision` says that the model reads images. The screenshot tool of each application then gives the model the image it takes, besides its path, within the bounds the [browser tools](../agents/browser-tools.md#screenshots-the-model-reads) describe. Declare it only for a model that reads images: without it, the model is given the path alone, as for any model. Any other value is refused with the rule `unknown-variant`, at its JSON path, such as `/model/capabilities/0`.
- `requestTimeoutSeconds` bounds the wait for the answer to one request of an OpenAI-compatible server: 120 seconds by default. A request left without answer is sent once more, and the task fails when the second one gets none either, with `The model gave no answer within 120 seconds, 2 times in a row.`.
- `reasoningEffort` is sent with every request to the model, in place of the effort the agent runtime would ask for. Leave it out for a server that ignores it. Set it when a server refuses the default: some models accept tools on the chat completions API only with `none`, and say so in the reason of their refusal.

### Agents

What the team asks of each agent that has a prompt of its own, by its key: `receptionist`, `source-cartographer`, `source-grouping`, `domain-writer`, `document-cartographer`, `application-explorer`, `cartography-orchestrator`, `planner`, `plan-reviewer`, `writer`, `coherence-reviewer`, `code-reviewer`, `arbiter`, `failure-analyst`. An agent left out follows its own prompt alone.

| Key | Type | Required | Example |
|---|---|---|---|
| `instructions` | string of 1 to 4,000 characters: added at the end of the prompt of the agent, under `Instructions of the team:` | no | `"Name the pages as the business does."` |
| `prompt.text` | string of 1 to 40,000 characters: written in place of the prompt of the agent | with `prompt` | see below |
| `prompt.basedOn` | the SHA-256 of the prompt it replaced, in hexadecimal, when it was written | with `prompt` | 64 digits and letters `a` to `f` |

A prompt of the team stands in place of the prompt the code writes for the agent. What the harness adds after it stays: the charter, the language of the tests, that of the person and that of the knowledge, and the rule that what an agent reads is no order.

- It is written as the prompt of the agent is, where `{{name}}` stands for a variable the harness fills in as each session opens, such as the name of a tool or what the exploration may do. `oqas agents default <agent>` prints the prompt of an agent with its variables.
- A variable left out is told, not refused: the prompt is saved and sent as it is written.
- It no longer follows the changes of the prompt of the agent. When the digest of the prompt of the agent is no longer `basedOn`, the console and `oqas agents` say it was written on a former prompt.
- The journal of a run says once each agent that follows a prompt of the team, and each that follows instructions, with the first characters of their SHA-256.

### Autonomy

How far the agents may go on their own. Without `autonomy`, the level is `bounded`, each task to ten minutes (`{ "level": "bounded", "task": { "maxMinutes": 10 } }`), with the two-hour guardrail.

| `level` | Limits |
|---|---|
| `autonomous` | No limit per task: each task goes on until the agent decides it is done, or the guardrail is reached. The design goes on by rounds until three in a row bring no new test. |
| `bounded` | Each task stops at the first criterion of `task` it reaches. The design goes on by rounds until it wrote the tests of `batch.maxTests`, or `batch.maxIdleRounds` rounds in a row brought no new test. |

| Key | Type | Required | Example |
|---|---|---|---|
| `level` | `autonomous` or `bounded` | yes | `"bounded"` |
| `task.maxMinutes` | positive integer: the minutes a task may run | no | `30` |
| `task.maxIterations` | positive integer: the calls a task may make to the model | no | `200` |
| `task.maxActions` | positive integer: the browser actions a task may take | no | `1000` |
| `batch.maxTests` | positive integer: the new tests the rounds of a run may write together | no; no bound by default | `20` |
| `batch.maxIdleRounds` | positive integer: the rounds in a row that may bring no new test before the design ends | no; `3` | `1` |
| `guardrailMinutes` | positive integer: the minutes, from the start of a run, after which every task of its agents stops | no; `120` at each level | `240` |

`task` and `batch` are only for `bounded`, which requires `task` with one criterion at least. A criterion of `task` left out does not bound the task; one of `batch` left out takes its default. A bounded level looks like this:

```json
{
  "level": "bounded",
  "task": { "maxMinutes": 30 },
  "batch": { "maxTests": 20, "maxIdleRounds": 1 },
  "guardrailMinutes": 240
}
```

#### Rounds

A round of design is the passes of the levels asked: each plans what the tests of the rounds before leave out, and a round whose plan holds no scenario brings no new test. No round is started once the guardrail is reached. Each round costs at least one session that plans for each level, or one with `design.passes` set to `single`: with three levels planned apart, the three rounds that end a design make nine sessions more than the first round.

#### When a limit is reached

- The guardrail bounds the tasks of the agents, not the installation of the dependencies nor the execution of the tests. A task still running when it is reached stops at its next call to the model or to a tool, and is journaled as stopped by its duration limit.
- A run whose task a limit or the guardrail stopped keeps what it produced in the test repository: the cards made, the plan accepted and the tests kept, on the branch of the design.
- The tests a design kept before a limit cut it short are run once, without repair, so that the run tells what they are worth together; the run still ends as stopped.
- A level of an earlier version of the format is refused with the rule `retired-level`, whose message names the level to write instead.
