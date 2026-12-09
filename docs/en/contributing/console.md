# @open-qa-stack/web

**English** · [Français](../../fr/contributing/console.md)

The console is the web application of an instance: a React application built with Vite. It shows the agents at work, live, and lets a person drive them, review what they wrote, and follow the tests and their executions. This page is for you if you work on its code.

The console holds no sample data. Everything it shows comes from the API of its instance, [`@open-qa-stack/api`](../api/README.md).

To try it, start the development server from the root of the workspace, with an instance on `127.0.0.1:8080`:

```sh
pnpm --filter @open-qa-stack/web dev
```

## What it does

- Its first screen takes a request, which opens a session, and lists the sessions, the one whose agents are working first.
- The thread of a session fills event by event. A session that ended can be replayed step by step.
- [The configuration](#the-configuration) of the project is shown, changed and saved in a screen of its own.
- Its navigation also opens:
  - the discovery of the applications;
  - the tests to review;
  - the tests, the blocks they compose, their executions and campaigns;
  - the defects they found;
  - the applications;
  - the knowledge of the project;
  - the memory of its agents;
  - a browser of the instance, which a person drives and records.

**What it may import.** As a rule of the workspace, the console may import no package of the workspace other than:

- `@open-qa-stack/ui`, its design system;
- `@open-qa-stack/domain`, and of the domain only the contract of its API, `@open-qa-stack/domain/sessions` (the sessions, and the configuration). The rest of the domain runs on Node.js.

## Build and run

From the root of the workspace:

| Command                                  | What it does                                                                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @open-qa-stack/web dev`   | Serves the console with Vite's development server; what it asks under `/api` goes to the API of an instance on `127.0.0.1:8080`.              |
| `oqas --ui`                              | Serves the built console and the API of a test repository on one address, in one process: see [the command](../use/command.md#the-console). |
| `pnpm --filter @open-qa-stack/web build` | Builds the console into `apps/web/dist/`.                                                                                                     |
| `pnpm check`                             | Type-checks, builds every package, the console included, and runs the tests; it fails if the console does not build.                         |

The console reaches its instance under `/api`, on its own origin, where the API serves its routes. Two ways get there:

- the API serves the built console itself when it is given its folder, as `oqas --ui` has it do;
- or a reverse proxy sends that path to the API as it is, as Vite does while the console is developed.

## Layout

| Folder                        | What it holds                                                                                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/app.tsx` | The mount, and the application in a browser: it follows the address, names the page and moves the focus, beats a replay.                                                                                                              |
| `src/console.tsx`             | The console at a route: its screen in the shell.                                                                                                                                                                                      |
| `src/routing/`                | The route, read from the fragment of the address (`#/agent/sessions/<session>?actions=on`).                                                                                                                                           |
| `src/api/`                    | The client of the API, the one error every screen shows and its wordings, the poll of a call, the stream of a session, whether a session ended.                                                                                       |
| `src/i18n/`                   | The words of the console in each language the configuration names, read by i18next, and how it writes a duration and a date by `Intl`.                                                                                               |
| `src/shell/`                  | The frame of every screen (see below).                                                                                                                                                                                                |
| `src/ui/`                     | The components every screen shares, and their style sheet.                                                                                                                                                                            |
| `src/configuration/`          | The configuration: its form, the state of a draft and what keeps it in step with the instance, the words of the errors of its schema.                                                                                                 |
| `src/agent/`                  | The sessions: the words of the console for the steps of a thread, which `@open-qa-stack/domain/sessions` reads from the events of a session for every presentation, how a session is followed or replayed, its thread, and the panel of a look. |
| `src/browser/`                | The browser of the instance: the page shown live, the gestures captured on it, the recordings.                                                                                                                                        |
| `src/discovery/`, `src/review/`, `src/tests/`, `src/blocks/`, `src/journeys/`, `src/executions/`, `src/campaigns/`, `src/defects/`, `src/applications/`, `src/knowledge/`, `src/memory/` | One folder per screen of the navigation, or per screen under one: its page, its state when it keeps one, its words and its sheet, as the sections below tell. |

The frame in `src/shell/` is:

- **On a phone:** a bar that names the project. On a screen of the navigation, the tabs of the screens a person goes back to all day. The last tab lists the others, each with where it stands in a sentence (the domains mapped, the campaigns planned, the defects open, the applications, the sources), as much as the instance tells.
- **From 720 px:** a menu at the left of the page that folds to its icons.

### Three rules for every screen

1. **A screen holds no state.** It is a function of what the API told and of its route, and listens to no event.
2. **Every state is an address.** A filter or a selection is part of the address, so every state of the console can be linked to, and tested by rendering it.
3. **No screen calls the network.** The application alone holds state (what the API sent, and how each session is read) and hands it to the screen that shows it. `src/api/` calls the network, with the types of `@open-qa-stack/domain/sessions`.

### How a screen gets its data

The state of the console is a reducer, `src/agent/console-state.ts`. `src/agent/console-sync.ts` keeps it in step with the instance, and is the only caller of `src/api/`.

| What           | How it is read                                                                                                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The project    | Read once; again only while the API fails to describe it.                                                                                                                                                                                                                             |
| The sessions   | Listed again and again for the entry of the agent. A list is asked only once the one before was answered and two seconds passed. None is asked while the tab is hidden. A list asked before a session was opened, which may lack it, is ignored.                                        |
| The session an address opens | Does not depend on that list. It is read by its identifier (`GET /sessions/:id`) on arrival, and again each time its stream says it changed state: when it started, and when it ended, to learn what it came to. “Session not found” is shown only when the API answers `unknown_session`. |
| Its events     | Come from its stream (`GET /sessions/:id/events`).                                                                                                                                                                                                                                    |

**The stream** of a session:

- connects again by itself after any cut (a browser gives up for good on an answer that is not a success);
- waits a little longer each time, up to eight seconds, and asks for the events `?after=` the last it received;
- ends, and is not opened again, on the event that says the session no longer goes on;
- stays open for a session that waits its turn, `queued`: that session goes on, and its thread simply goes on once its agents start.

A session that did not change keeps the object the state already holds, so that what is computed from it is not computed again at every list.

#### The head of a session

A session is headed by its day and its hour, its state, and what was asked, on two lines at most. A summary follows:

- **While the session goes on:** what its agents do now, when it opened, the phase it is in and how many actions they did, under a banner while its stream is cut.
- **Once it ended:** why, when it stopped without ending; the tests the harness closed; how long it took; the work of its agents; and the branch of its tests, with a button that copies its name.

Both end on a line of the state of its phases, the passes of the plan in a row gathered.

#### The conversation

The conversation then reads as a chat: what was asked, then each phase on a line that unfolds, with its state, what came of it in a few words, and when it ran.

A phase opens by itself:

- while the agents work in it;
- when the session stopped in it;
- when it holds what the session produced;
- for the summary.

The others are folded. The person unfolds or folds each, by its key among what they unfolded.

What is said always shows. On top of it:

| Control              | Address              | Effect                                                                      |
| -------------------- | -------------------- | --------------------------------------------------------------------------- |
| Verdicts switch      | `?verdicts=off`      | Hides the verdicts of the harness and of the reviewers, shown by default.   |
| Actions switch       | `?actions=on`        | Shows the actions of the agents.                                            |
| « Unfold all »       | `?open=all`          | Opens every phase.                                                          |
| The name of an agent | `?agent=planner`     | Leaves that agent alone in the conversation.                                |

#### Speaking to the agents

Until a session ended, the person speaks to its agents from a composer under the thread, which stays at the bottom of the window.

- Enter or its button sends (`POST /sessions/:id/messages`); Shift+Enter starts a new line.
- Nothing is shown before the instance took the message. Its bubble comes with the stream, “waiting for an agent” until the event that names the agent it reached, then “delivered to …”. In a replay too, the delivery comes when it happened.
- Where the message is (sent, or refused and why) belongs to the session followed, in the state, and is forgotten with it. A refused message stays in the field.
- A message sent to a session that still waits its turn is delivered when its agents start.

Once the session ended, the composer stays and asks what the agents are to do next. Its button reads “Continue”: what the person sends resumes the session (`POST /sessions/:id/resumption`) for a new turn, which its stream tells under the verdict of the turn before, in the same thread.

A session that stopped without ending also offers « Resume the session », which resumes it where it stopped, without a word to write.

#### Stopping, pausing, skipping

While a session goes on (it runs, or waits its turn), its actions offer to stop it, never at one press:

1. “Stop the session” is a link to the same screen with `?stop=ask`, an address like any other state of the console. It opens a confirmation at the head of the session.
2. The confirmation says what stopping does, then offers the way out, “Cancel”, which takes the focus when it opens, and the button “Stop the session”, which alone asks the instance (`POST /sessions/:id/interruption`).
3. While the request is on its way, the button cannot be pressed again. A request the instance refused is told under it, in the wordings of the console, and the button asks again.
4. Once the instance took the request, the confirmation closes and the actions say “stop asked…” where the link stood, which takes the focus. A session another process runs goes on until that process obeyed: the console shows it “interrupted” only once its stream says so.

Where the request is belongs to the session followed, in the state, and is forgotten with it, or once the session ended: a session resumed after it can be stopped again. A session that ended offers nothing of it, but to replay it.

The list of the sessions offers a stop icon beside each session that runs: a link to the same confirmation on the screen of that session, on a phone as on a wide screen.

**Pause.** Beside it, « Pause the agents » holds them before their next action, whichever process runs the session (`PUT /sessions/:id/pause`). They finish the action under way. The button, pressed, reads « Let the agents act again » (`DELETE /sessions/:id/pause`) until the person lets them go on.

**Skip.** A step a person may skip (the run of the tests the repository already has) offers « Skip » at the right of its row while it runs, whichever process runs the session (`PUT /sessions/:id/skips/reference`). The step stops, the run goes on without it, and the button reads « Skip asked » until the step ends. Pressing it does not fold the row.

#### Errors and values the console does not know

- Every failure of the API is an `ApiError` with a `code`: the `code` of the problem the API answered, `error` when it gave none, or `unreachable` when no answer came.
- The console decides on that code alone. It words the codes it knows in its own words (`src/api/problem-text.ts`), shows the `detail` of the API otherwise, and says “Offline” only for `unreachable`.
- A value the console does not know (a state, a phase, an outcome, a type of event) reads as a neutral one, or is ignored. A later version of the API does not break an earlier console.
- One predicate, `hasEnded` of `@open-qa-stack/domain/sessions`, tells whether a session no longer goes on, for the console as for the conversation of the command line. It has not while the session is `queued` or `running`, and has in any other state, one the console does not know included.

### The entry of the agent

`#/agent` asks what to test.

- **The request.** Its button waits for a word. Ctrl+Enter in the field, or Cmd+Enter, presses it; Enter alone starts a new line.
- **The scope.** Then it asks what of the project to keep the session to, as controls under the request. A phone folds them under the scope in a few words, « Modifier » unfolding them. The controls are:
  - the environment, chosen among those the configuration declares when it declares several;
  - the applications;
  - the domains of the knowledge (`GET /knowledge/domains`, none before a cartography);
  - the levels.

  Each takes every one until some are ticked. A chip opens on its list in the page, under the chips, and says what it takes: every one, the names ticked, or how many. The session is opened with them (`scope` of `POST /sessions`), and its facts say what it is kept to.
- **Interactive mode.** « Me poser les questions des agents » opens the session with `interactive`: an agent that hesitates asks the person first, ten minutes at most, before the arbiter answers in their place. In the thread, a question of an agent is a card of its own (who asks, what, and the answers it proposes, as buttons that send one while it waits), then the answer and who gave it.
- **Starting points.** Under the request, the entry offers to start from what the project holds, each way left out when it holds nothing:
  - the tests that failed last (`GET /tests/verdicts`), to fix;
  - the tests the agents wrote that wait for a decision (`GET /reviews`), to review;
  - the domains of the cartography, to cover.
- **The list of sessions.** Each session says what was asked, on two lines at most, beside its state, then what came of its tests as the executions do: the bar of their verdicts (passed, skipped, blocked, without a verdict, failed, not run left empty), the failures, the tests blocked and those without a verdict in words, and how many passed out of how many.

### The configuration

`#/configuration` holds the settings of Open QA Stack itself. The applications under test and the knowledge the agents read have [screens of their own](#the-applications).

It shows the configuration in force, kept by the instance as revisions, in a form the person changes, then saves. `oqas.json` is a copy of it, written when the person asks.

- **What is changed:**
  - the model, chosen in a list (the GitHub account of the machine, a provider by its name, or another server by its address), then tested, and picked among the models the connection offers; the effort, the wait and whether it reads images are folded under « Advanced »;
  - the autonomy;
  - the levels of the pyramid of tests a plan is asked for;
  - the language of the console and of the agents, and that of the tests;
  - the layout of the test repository;
  - what the team asks of each agent: instructions added at the end of its prompt, or its whole prompt replaced from a copy of its own (`GET /configuration/agents`), with what it may break, the variables it leaves out and its own prompt beside it, folded, open when it changed since.

  A secret is never asked for: the configuration names the variable that holds it.
- **What is read only:** the JSON of the draft; the history of the revisions, the latest first, with where each comes from (the file, the console, or `oqas config export`).
- **The connection to the model** is tested by the instance (`POST /configuration/model-connection`) when the person asks. The card says in plain words what it found and what to do when it fails, and offers the models it found in a list. A test holds while the model is reached the same way.
- **Errors.** Each draft is checked by the instance (`POST /configuration/validation`) as it changes, by the schema of `oqas.json` and its rules: the console validates nothing itself.
  - Each error stands under its field, which it describes for a screen reader, worded by its rule (`src/configuration/configuration-words.ts`). A field left empty is one to fill, whatever rule it breaks.
  - All of them are counted at the head of the form, each with where it is in words, such as « Source pricing › Sert à 1 › Application » (`src/configuration/config-place.ts`).
  - The errors of what the person changed show at once; the others, such as those of an item just added, once they asked to save.
  - What an expert sets is folded under « Advanced », which opens by itself on an error of one of its fields: the identifier of an application, which follows its name while it is new; the variables that hold the credentials of an account and the connection string of a base, made of their names; the commands the agents may run in the code (`src/configuration/derived-names.ts`).
- **Saving** is explicit, by “Save” (`POST /configuration/revisions`), made from the revision the draft was read from. A change made from a revision another replaced since is refused, and “Discard the changes” takes the revision in force. A draft is kept while the instance tells a newer revision.
- **Cards at a glance:**
  - the model card asks for the connection, then the model, then says where its key comes from, before the test of the connection;
  - the levels of autonomy are a card each, the one chosen in the tone of the brand;
  - each level of design reads its meaning under its name;
  - each agent is a row that leads to its panel, with what the team asks of it.
- **Short cards.** Each setting shows what a person decides (the model, the level of autonomy, the levels of tests, the languages, the folder of the tests), and folds under « Advanced » what an expert sets (the limits of the autonomy, the other folders of the repository).
  - Chips at the head of the screen lead to each card, `?part=model`, `autonomy`, `design`, `languages`, `agents` or `repository`, which then comes into sight.
  - The cards stand two by two on a wide screen, each title over what the card is for.
  - The foot of the form says the revision in force, leads to its history, `?part=history`, which then unfolds, and holds “Save”, which waits for a change.
  - The history of the revisions, the file and the JSON are folded at the foot of the screen.
- **The file.** Saving writes no file. Beside the history, a card says whether `oqas.json` holds the revision in force, differs from it, or is missing.
  - “Write oqas.json” writes the revision in force to it (`PUT /configuration/file`).
  - “Take oqas.json” takes it as a new revision (`POST /configuration/synchronisation`).

#### First use

On an instance that has no configuration yet (the file is missing and no revision was saved), the screen is « Start a project » (`src/configuration/first-use.tsx`). It shows:

1. a welcome, which names the folder the project is written to and how to choose another (start the console again with `--repository`);
2. the applications, what the agents may read, the model, with the cards of the form;
3. a summary that says whether a git repository will be made, from `GET /repository`.

« Create the project » saves the first revision (`POST /configuration/revisions` from `0`), then the values typed, then sets the test repository up (`POST /repository/preparation`). The screen then leads to `#/agent`.

#### The values of the variables

The values of the variables (the key of the model, a connection string, an account of the tests) are typed beside the variable that names them (`SecretField` of `src/configuration/configuration-fields.tsx`), never in the draft.

- The screen keeps them apart. « Save » sends them once the configuration that names them is saved, one `PUT /secrets/{name}` each, or alone when the configuration did not change.
- A value typed for a variable the environment of the instance sets is left out, since the environment wins.
- The screen reads where each value comes from with the configuration (`GET /secrets`). A value saved is offered to be replaced, never shown. A variable the environment of the instance sets is not asked for.
- The test of the connection to the model sends the key typed and not saved yet.

#### Its state

The state of the screen is a reducer of its own, `src/configuration/configuration-state.ts`. `src/configuration/configuration-sync.ts` keeps it in step with the instance, reading the configuration and its revisions every two seconds.

Its fields are named after the JSON Pointer of what they hold, which the reducer changes and the errors of the instance name. `src/configuration/use-configuration-editor.ts` holds that state in a browser, as `src/app.tsx` does for the sessions, for `src/configuration/configuration-page.tsx` and the screens of the knowledge; both are measured there.

### The discovery

`#/discovery` shows what the cartography found in the knowledge (`GET /knowledge/mapping`, `GET /knowledge/domains`), read again every few seconds.

- **The domains.** Each shows what it covers, and how many applications and sources it comes from; its sources unfold. A domain is picked by its box; a domain picked is outlined.
- **Above them:**
  - a search narrows them to its words, `?q=<words>`;
  - « Tout choisir » picks those shown, or lets them go once all are;
  - a line says how many domains there are, from how many sources read when, with the way to each source, in the knowledge.
- **Before any domain,** each source and where its cartography stands show instead.
- **Generating tests.** « Générer les tests » opens a session kept to the domains picked (`POST /sessions` with `scope.domains`), whose request names them, and the console then shows it. A refusal of the instance stands under the domains.
- **Changing a domain.** A domain is renamed in a panel, `?panel=rename:<id>`, or excluded, from the menu at the foot of its card, or taken back (`PATCH /knowledge/domains/:id`). Those excluded stand apart, and are not to pick.
- **Before a cartography,** the screen says no domain was found yet, and leads to the knowledge.

`src/discovery/discovery-page.tsx` holds the screen in a browser, and is measured there.

### The applications

`#/applications` lists the applications of the configuration in force, a card each:

- its name over its identifier, and what it exposes;
- its environments, counted and named;
- how many APIs and sources it holds;
- its test accounts (none said in the tone of a warning).

Each card leads to its page, `#/applications/<id>`. The page shows what the application is, the sign-in of the users with the names of the variables that hold the credentials of the test accounts, and its environments (the address of the interface, the named APIs, what the exploration may do). It is changed, saved alone as a revision of its own, and followed under the identifier it was saved with.

- “Add an application” (`?add=application`) adds an empty one to fill in and save, which then leads to its page.
- “Remove the application” (`?drop=application`) asks to be confirmed, saves a revision without it, and leads back to the list.
- A change not saved is dropped once the person goes to another page (`src/configuration/use-item-pages.ts`, which the knowledge shares).

`src/applications/applications-page.tsx` holds the draft in a browser, and is measured there.

### The knowledge

`#/knowledge` shows the knowledge sources the configuration in force declares: those of the whole project first, then a card for each application, side by side as many as the width takes, with how many sources it holds. A source attached to several applications is listed under each.

Each source shows:

- its kind and its identifier, never a secret;
- the environment it is narrowed to;
- how many documents the instance keeps of it;
- where its cartography stands (`GET /knowledge/mapping`): waiting, being mapped, mapped, or mapped in part.

A card above says whether the cartography is up to date (the knowledge base written in full from every source mapped), to complete, or not made yet, and when the knowledge was put together by domain, beside the button that maps it all again.

- **Adding.** “Add knowledge” (`?add=source`) offers each kind of source, then the source of the kind chosen, with the fields of the configuration. It is tested, then saved alone as a revision of its own, and the screen leads to it.
- **A source's screen.** Each source leads to its own screen, `#/knowledge/<id>`, where it is changed, tested and saved alone, then followed under the identifier it was saved with.
- **Removing.** “Remove the source” (`?drop=source`) asks to be confirmed, saves a revision without it, and leads back to the knowledge.
- A change not saved is dropped once the person goes to another screen of the knowledge.

#### Stored documents

For a source declared `stored`, its screen lists its documents by their names, each with its size and the date it was uploaded:

- **Reading:** the name of a document opens its text under the list, at `?document=<name>`, an address like any other state of the console.
- **Uploading:** a form takes one or more Markdown files. The console checks them first by the rules of an upload of `@open-qa-stack/domain/sessions` (their count, their names, their formats, their sizes) and sends nothing that breaks one. The instance then checks them again, their encoding with them (`POST /knowledge/:source/documents`). Each error stands under the field, which it describes for a screen reader, beside the file it is about. Once the instance took them, the field is emptied and the screen says how many were uploaded.
- **Removing** is never one press: “Remove” is a link to `?remove=<name>`, which opens a confirmation that says it cannot be undone. Its button alone asks the instance (`DELETE /knowledge/:source/documents/:name`), and the confirmation closes once it was taken.

#### Its state

The draft of a source is that of the configuration (`src/configuration/use-configuration-editor.ts`), of which the screen shows the source alone, so that nothing else of the configuration changes with it.

The state of the screens is a reducer of its own, `src/knowledge/knowledge-state.ts`. `src/knowledge/knowledge-sync.ts` keeps it in step with the instance, reading the configuration in force and the documents of its stored sources every two seconds. `src/knowledge/knowledge-page.tsx` holds that state in a browser, and is measured there.

### The defects

`#/defects` lists the defects reported from tests that failed, kept by the instance (`GET /defects`), read again every few seconds. It has three views, each with how many it holds:

| View                                                         | Address             |
| ------------------------------------------------------------ | ------------------- |
| Those to deal with                                           | (default)           |
| Those fixed whose test is to run again                       | `?view=to_replay`   |
| Those closed, or whose test passed since they were fixed     | `?view=closed`      |

Each line gives its reference, its title, its severity, where it stands, its test (a link to its card) and when it was reported, with what can be done of it: mark it fixed, close it, open it again (`PATCH /defects/<id>`). A move the instance refuses says why.

Without a defect to deal with, the screen says how many tests failed the last time they ran, as of the latest execution (`GET /tests/verdicts`, `GET /executions?limit=1`), and leads to them in the list of the tests.

**Reporting a defect.** A defect is reported from the card of a test whose last run failed. « Signaler l’anomalie » opens a panel, `?panel=report`, whose title and description the console writes from the failure (the step, the error, what was expected and received, the execution) for the person to change, with a severity from S1 to S4 (`POST /defects`). Once kept, the console shows the defects.

`src/defects/defects-page.tsx` holds the screen in a browser, and is measured there.

### The memory

`#/memory` lists what the agents keep in mind before each task (`GET /memory`):

- the instructions the people of the project gave them;
- the corrections kept as instructions;
- the scenarios refused;
- what the agents noted themselves while they worked.

**Narrowing the list:**

| What                                                    | Address                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| Two views: those that apply, and those set aside        | `?view=inactive` for those set aside                           |
| A type chosen in a list                                 | `?type=instruction`, `correction`, `refusal` or `inferred`     |
| The lines whose text holds the words typed in « Chercher » | `?q=`                                                       |
| All lines (a view shows its first ten, then the others once asked) | `?shown=all`                                        |

Each line is a card: its type and where it applies (the application it is kept to or the whole project, and the work it is for, or the domain and the kind an agent filed it under), what it says, then when it was written, by an agent or not.

**Changing it:**

- « Ajouter une consigne » opens a panel, `?panel=add`, that gives the agents an instruction (`POST /memory`).
- « Ajuster » opens the panel of a line, `?panel=<id>`, that rewords it, changes its scope and its work, and sets it aside or takes it back (`PATCH /memory/<id>`). For what an agent noted, only its text and whether it applies.
- Nothing is deleted.

**From other screens:**

- « Demander une correction » keeps what is asked as an instruction for the design of the tests of the application of the test when « Mémoriser comme consigne » is left checked.
- « Écarter » keeps a refusal (not to propose the scenario again, with why) when « Ne plus proposer ce scénario » is checked.

`src/memory/memory-page.tsx` holds the screen in a browser, and is measured there.

### The review

`#/review` lists the tests the agents wrote for a person to decide on (`GET /reviews`), read again every few seconds.

**Views and filters.** Three views, each with how many tests it holds:

| View                                   | Address            |
| -------------------------------------- | ------------------ |
| The new tests to review                | (default)          |
| The updates of tests the agents propose | `?view=updates`   |
| The tests set aside                    | `?view=set_aside`  |

The tests of a view are narrowed to a domain, `?domain=<id>`, kept from a view to the next.

**The list.** Each test is numbered, with its domain and its level, and ticked when its last run passed and an agent reviewed it.

**The card.** The test shown, `?id=<id>`, is on its card (`GET /reviews/<id>`):

- that the agents wrote it, its status unless it is to review, whether it compares a screen, how it ran and whether it was reviewed;
- its title over a line of facts: its level, its domain and functionality, its application;
- why it was written, by the agents, with the brief and the sources;
- what it verifies, a card for each step with what it expects;
- what the agents that reviewed it said of its coherence and of its code;
- the code it adds, file by file, each with how many lines it adds, folded on its code;
- how many times it ran, and why it stands so.

One set aside says why.

**Keys.** J goes to the next test, K to the one before, C asks for a correction and E sets it aside, but not while a field holds the focus. Each button says its key.

**On a phone,** the list gives way to the card alone, with where it stands in the list and links to the tests before and after it.

**Deciding:**

- « Valider et passer au suivant », or V, validates the test shown (`PUT /reviews/<id>/decision`): it enters the working branch of the test repository, committed there, and the screen says where.
- « Écarter » opens a panel, `?panel=set-aside`, that asks why (already covered, with the test that covers it; out of scope; a wrong oracle; not at the right level) and a note.
- Once a decision is kept, the queue is read again and the next test shown. A decision the instance refuses says why, on the card.

**Empty views.** A view that lists nothing says all is reviewed, with a session to start, that no update came yet, or that nothing is set aside. One narrowed to a domain with no test says so, with the filters to clear.

`src/review/review-page.tsx` holds the screen in a browser, and is measured there.

### The tests

`#/tests` lists the tests of the test repository, as their files are now (`GET /tests`), application by application.

- Each application is a group that folds under its name, open when it holds a failure or comes first. A test that crosses applications is under the first it names.
- Each test shows what came of it the last time it ran (`GET /tests/verdicts`), its title, its domain and functionality, its level, whether it compares a screen, and how many steps it has.
- A test that failed shows in the tone of the failure, and each application says how many of its tests failed.

**Filters,** which the address keeps, an address like any other state of the console:

| Narrow to                                                        | Address                       |
| ---------------------------------------------------------------- | ----------------------------- |
| What came of them last: those that failed, or those that passed, flaky or not | `?outcome=failed\|passed` |
| A level of the pyramid, each with how many tests it holds (a phone chooses it in a panel, `?panel=levels`) | `?level=<level>` |
| The words of a search in their titles, paths and tags            | `?q=<words>`                  |

Its action, « Rejouer les N échecs », runs the files of the tests that failed again (`POST /launches`).

The state of the screen is a reducer of its own, `src/tests/tests-state.ts`. `src/tests/tests-sync.ts` keeps it in step with the instance, listing the tests every five seconds and keeping those it listed last while the instance does not answer. `src/tests/tests-page.tsx` holds that state in a browser, and is measured there.

#### The card of a test

Each test leads to its card, `#/tests/view?path=<path>`.

**What the test is:**

- its title, which a pencil beside it changes;
- its path, its level, its domain and functionality and its applications on a line;
- its steps as its file writes them, each with a pencil that changes it, the one its last run failed at marked with what was expected and received.

**What came of it lately** (`GET /tests/executions`):

- its latest verdict and when;
- how many of its latest ten executions passed, with a dot for each, the oldest on the left;
- the way to its latest result.

**Its versions** (`GET /tests/versions`), the latest first, each with when it was first run, how many executions ran it, and the commit it was first run committed at, or that it never was (a version a design ran before committing it).

**Its executions,** the latest first, each with its verdict, its origin, the version of the test and the commit it ran at (said not committed when the test differed from it), and its duration, leading to what came of the test there.

**A test whose last run failed** opens on that failure instead, in its tone:

- the step it failed at, when, how long it took, what ran it, where and at which version, and the way to that result;
- what its assertion expected and received, side by side;
- what to do: read its result first, then ask the agent, whose entry opens with the request written, `#/agent?request=<text>`, for the person to send, or report a defect;
- where it stands among the tests that failed last, in the order of the list, with the ways to the one before and the one after.

**Beside it,** the tests of the repository show by domain: every one or, `&tree=failing`, those whose last run failed (`GET /tests/verdicts`).

A test no longer in the repository says so, and still lists its executions.

**Running it again.** Its action, « Relancer ce test », runs its file again as it is, with no agent (`POST /launches`), against the environment chosen when the configuration declares several. The card follows the launch, says when it ran, and reads its executions again once it ended.

An execution launched so, or for a campaign, says it on its screen, which leads to the campaign. In the table of the executions, one launched for a campaign is named after it, and leads to it.

### The blocks

A block is a business action the tests compose. `#/blocks` lists the blocks of the test repository, which the agents look for before writing one (`GET /blocks`), read again every few seconds.

- **Views and search,** kept in the address: a view per application, `?app=<application>`, each with how many it holds; and a search, `&q=<words>`, which looks in the title, the name, the application and what a block takes and gives back.
- **Each line** gives the title and the name of the block, its application, what it takes and gives back, `(type) → string`, how many tests and journeys use it, and how it last ended.
- **A block opens in a panel,** `&file=<path>&block=<name>`:
  - where it is written, and its identifier, `@oqas-id`;
  - what its documentation comment says;
  - its inputs and its output, and how a test calls it;
  - the tests (each a link to its card) and the journeys that use it, the first three then the others folded;
  - how many of them a change of it runs again.
- **What the catalogue keeps apart** is listed under the table: a function that does not return its step, two blocks of one title or one identifier, a file that imports tests or cannot be read.
- **Adding.** « Nouveau bloc » leads to the entry of the agent. A recording also becomes a block, from the browser.

`src/blocks/blocks-page.tsx` holds the screen in a browser, and is measured there.

### The journeys

A journey is a test across applications that chains blocks. The panel of a block leads to each journey that uses it, on its screen, `#/blocks/journey?path=<path>` (`GET /blocks/journey`). The screen shows:

- the blocks it chains, as its code calls them, each with what it is given and what it gives back, the relays it checks between applications, and how each ended in its latest passage;
- what it passes on from one block to another;
- the applications it goes through, with their address on the environment shown and whether it answers (`POST /configuration/address-check`). An application that does not answer marks the journey blocked rather than failed.

Its actions:

- « Run » runs it again (`POST /launches`).
- « Ask the agent » opens the entry of the agent with a request about it.
- Nothing of the chain is edited here. « Add a block », `?panel=add`, opens a panel where the person picks a block of the catalogue (`GET /blocks`), where it goes, where each of its inputs comes from (what a block before gives back, or the data of the test) and what to verify after it. It opens a session that asks the agents to change the journey (`POST /sessions`), whose change waits in the review, and the console shows that session.

`src/journeys/journey-page.tsx` and `src/journeys/journey-addition-panel.tsx` hold it in a browser, and are measured there.

### The executions

An execution is one run of a set of tests. `#/executions` shows the executions the instance keeps, a page at a time (`GET /executions`), the latest first, a card each:

- whether a test failed, and when it ran, leading to the execution;
- where it comes from: the request of the session that ran it, leading to the session, or its campaign;
- the environment it ran against, when the instance kept it;
- how many tests it ran and how long they took together;
- a bar of what came of them with how many passed and failed, at the right of the card from a wide screen and under it on a phone.

Its foot leads to its failures, when a test failed, and to each of its tests.

**Filters:**

| Narrow to                                            | Address                          |
| ---------------------------------------------------- | -------------------------------- |
| Those where a test failed, or none did               | `?outcome=failing\|passing`      |
| Those of an origin                                   | `?origin=design\|manual\|campaign` |
| Those of a campaign                                  | `?campaign=<id>`                 |
| Those of the last day, seven days or thirty days, counted back from each reading | `?period=day\|week\|month` |

Choosing one opens the first page. A last list chooses how many a page holds, `?size=25|50|100`.

**The launch that runs** shows above them, on the first page, unless they are narrowed to what it is not or by what came of their tests. It leads to `#/executions/running`, which tells how far it went and each test it finished (`GET /launches`), then opens the execution it kept. The tests a session runs show once the session kept their execution.

**Paging.** A page goes on after the last execution of the one before it, `?before=<id>`, and says which of them it shows, such as “1–25 of 132”. The address keeps the filter and the page.

**Dates.** A date is written to the minute, its month abbreviated, such as “19 Nov 2026, 02:16”, on every screen of the console.

#### One execution

`#/executions/view?id=<id>` is the screen of an execution (`GET /executions/<id>`):

- the figures of its tests: passed, failed, skipped, fixed, and how long they took;
- the session that ran it and the version it ran at;
- its tests as a table for each application, the failures first: the verdict, what changed since its last run (a new failure, one that failed already, a test fixed), its title, its domain as the repository says it now (`GET /tests`), and its duration.

A search narrows them, `&q=<words>`. It opens on those to look at, the failures and the tests fixed, or on every test when there is none. The others are a view away, `&view=all|new_failures|fixed|flaky`, each with its count.

Its action, « Relancer les N échecs », runs the files of the tests that failed again (`POST /launches`), whole, and leads to the execution the launch kept. An execution launched for a campaign leaves it to the campaign.

#### The result of a test

`#/executions/result?id=<id>&path=<path>` is what came of a test in an execution, read in steps from the run of that execution (`GET /tests/reading?execution=<id>`), as a person checks it.

**Its head** is a card in the tone of how it ended:

- the step it failed at and out of how many;
- what its failed assertion expected and received, side by side, when its message says both;
- what the analyst read of a failure, marked as coming from an agent (`GET /tests/executions` keeps it with the result);
- its actions: the first opens the trace, when the run kept one; the next keeps the run as a recording (`POST /tests/recording`) and opens it, `#/browser?recording=<id>`, to replay it, ask the agents from it or make a block of it; and a failure offers to report a defect, on the card of the test (`?panel=report`).

**Its steps** follow, each with its state, its duration and, for the one that failed, what was expected and received.

**The page at one of them** (`GET /tests/capture`), which opens whole in a tab of its own:

1. the step the address names, `&step=<number>`;
2. or else the one that failed, which shows the page the runner captured at the failure when the test attached none of its own;
3. or else the last one captured.

The technical details are folded. Its crumbs lead back to the execution, and a link to the card of the test. An execution whose report is gone says so.

#### The trace

`#/executions/trace?id=<id>&path=<path>` is the trace the run of that execution kept of the test. The screen of the result leads to it when the run kept one (`GET /tests/reading` says so with `traced`).

- It takes the whole window, without the navigation. A bar leads back to the result, and names the test, its execution and the step it failed at.
- **From a tablet,** the trace viewer of Playwright, which the instance serves beside the console at `/trace-viewer/`, opened on `GET /tests/trace`, fills the rest as it is. Beside it stands the context of the test (what it expected and received, its steps, the report of a defect), which the bar hides and shows again (`&context=hidden`). The bar also opens the viewer in a tab of its own.
- **A phone** gets no viewer, whose panels do not fit its width. It is led back to the result, and may copy the link of the trace, to open on a computer, or open the viewer anyway.
- A run that kept no trace says so.

#### The campaigns

A campaign is a planned set of tests run against one environment. `#/campaigns` lists the campaigns, the latest planned first, each with the bar of the verdicts of its tests and how many ran.

**Planning one.** Beside the list, a form plans one: a name and an environment the configuration declares, and, folded, what may be said of it: its objective, the version it tests, its first and last days, and who is in charge.

**Before the first campaign,** the steps of one take the place of the list: a name and an environment; the choice of its tests among those of the repository (`GET /tests`), counted; then frozen and launched, each launch keeping what came of each test.

The version shows beside the environment of the campaign and of its executions.

**Choosing its tests.** A campaign planned opens on the choice of its tests (`PUT /campaigns/:id/tests`):

- the tests of the repository, narrowed by words of their title or path, level, domain, application and tag, or to those chosen;
- each ticked one by one, or those shown at once;
- the choice kept when the person is done, and the campaign fixed only once its choice is kept.

**One campaign,** `#/campaigns/view?id=<id>`:

- its life as steps;
- whether it passes once it is no longer planned (every test passed, at once or on a retry), which the list says too;
- its environment;
- how far it went: how many of its tests ran, the bar of their verdicts and a badge each;
- its tests, the failures first, each with its verdict in the latest execution of the campaign that ran it, which leads to its result, or « non joué ».

While its tests run, it follows the launch every second and a half: how many tests the runner finished out of how many, and the verdict of each test as soon as it finished.

**Its gestures** follow its state:

1. fix its tests while it is planned;
2. launch them once it is ready;
3. then launch again its failures, the tests not run, or all of them;
4. close it, which asks to be confirmed.

The screen says why the instance refused a gesture.

#### Scheduled launches

Under the campaigns, « Scheduled launches » lists the launches that run on their own (`GET /schedules`), the latest made first. It is read again at the pace of the console and after each gesture. Each says:

- when it runs: every day, or on a day of the week, at a time;
- what it launches (every test, or a campaign) and the environment of its tests;
- when it launches next, or that it is paused;
- what it launched nothing on, and why;
- its last execution, with its failures out of its tests, which leads to it.

A schedule is paused, resumed and removed from its row (`POST /schedules/:id/pause`, `POST /schedules/:id/resumption`, `DELETE /schedules/:id`). The executions it launched stay.

Another is planned in a panel, `?panel=schedule`: its name, its time and its day, what it launches and the environment of the tests (`POST /schedules`). A plan the instance refuses says why, and the panel closes on the list that holds it once it is taken.

`src/campaigns/schedules-page.tsx` holds it in a browser, and is measured there.

#### How these screens refresh

Each of these screens asks the instance again every five seconds while it shows, by `usePolled` of `src/api/use-polled.ts`, and keeps the answer it had while the instance does not answer. The pages that hold that state in a browser, `src/tests/test-page.tsx`, `src/tests/use-relaunch.ts` and the `*-page.tsx` of `src/executions/`, are measured there.

### The screen of the agents

While a session goes on, « Voir le navigateur » opens the panel `?screen=on` over its thread. There you watch the page each agent drives, live:

- rrweb rebuilds the page as the instance records it (`GET /sessions/:id/screen`), in a frame where no script of the page runs, scaled to its width;
- it shows the page of the application the agents acted on last, its name above it;
- the thread and the composer stay in reach behind it;
- the panel says when the stream is cut and resumes by itself, and when the run ended.

« Commenter une zone » has the next click on the page designate its element rather than reach it (`POST /sessions/:id/screen/designation`). It names the element by its locator, and sends what the person writes of it to the agents as a message, with the locator and the page.

`src/agent/agent-view.tsx` and `src/agent/agent-screen.tsx` hold it in a browser, and are measured there.

### The browser

`#/browser` opens a browser of the instance on the user interface of an application, in one of its environments with an address declared (`POST /browsers`). It lists the browsers open, to resume, and the recordings kept, each with its steps and its Playwright trace, which opens in the trace viewer.

#### The page live

`#/browser?id=<id>` shows the page live. rrweb rebuilds it as the instance records it (`GET /browsers/:id/events`), in a frame where no script of the page runs, scaled to the width of the screen.

- **Gestures.** What the person does there (a click, a choice in a list, a text typed, a key, a scroll, a form sent) is captured (`src/browser/gesture-capture.ts`) and sent as a gesture, one after the other (`POST /browsers/:id/gestures`).
- **The bar above** goes back, forward, reloads, opens an address, and fills a field with a credential of a test account, which the console names and the instance types.
- **Asking the agents.** « Demander aux agents » has the next click designate an element, or takes the page whole, and opens the panel `?panel=ask`. What the person writes there opens a session asked from the browser (`POST /sessions` with `browser`): the agents are shown the page, the element and what the page shows, and the person follows the session.
- **Forbidding.** « Interdire aux agents » has the next click designate an element rather than act on it (`POST /browsers/:id/designation`), and opens the panel `?panel=forbidden`. It forbids the agents that element, on the pages of a path or on every page, or the pages of a path whole, in every environment or one. Each change is a revision of the configuration, `applications[].forbidden`, made from the one in force.

#### Recording

1. « Enregistrer » starts a recording (`POST /browsers/:id/recording`). Its steps come with the events of the browser, each with its code.
2. While it runs, « Vérifier une valeur » has the next click designate an element whose value or text the recording expects (the gesture `expect`).
3. Stopping it (`DELETE /browsers/:id/recording`) leads to the recording, `#/browser?recording=<id>`.

#### A recording

On the screen of a recording:

- « Demander aux agents » opens a session in its environment with what the person writes, about the navigation whole or one of its steps (`POST /sessions` with `recording`, and `step`). The agents start from the navigation, as the preamble of the tests and as context.
- Each step can be marked (a value to vary, or a secret) and cut out (`DELETE /recordings/:id/steps/:number`).
- « Faire un bloc » makes a block of it under the title the person writes (`POST /recordings/:id/block`), written to the test repository and committed, and says where.
- « Rejouer » opens a browser on its application and environment, `#/browser?id=<id>&replay=<recording>`, which replays it once shown (`POST /browsers/:id/replay`). It says where it stopped and why, with a link back to the recording, `&step=<number>&stopped=<why>`, whose form asks the agents for a test that reproduces the navigation, about that step. A defect is reported from a test that fails, as ever. The address then forgets the replay, so that loading it again replays nothing.

`src/browser/browser-page.tsx`, `src/browser/live-page.tsx`, `src/browser/live-view.tsx` and `src/browser/use-forbidden.ts` hold the screens in a browser, and are measured there.

### The other entries, on a phone

On a phone, the tabs keep the screens a person goes back to all day: the agent, the tests to review, the tests and the executions. The last one, « More », opens `#/more`: every other entry of the navigation under the heading of its group, a row each.

Each row says where it stands in a sentence (the domains mapped, the campaigns planned, the defects open, the applications, the sources), each read from its own answer (`GET /knowledge/domains`, `GET /campaigns`, `GET /defects`, `GET /configuration`). What the instance cannot tell leaves only its entry without a sentence.

`src/shell/more-page.tsx` holds it in a browser, and is measured there.

### The palette and the shortcuts

**The palette.** Ctrl+K, or Cmd+K, opens the palette over any screen, `?find=open`, its field focused.

- It lists the screens whose name holds the words typed, every screen while nothing is, and, first, the words as a request to the agents.
- Enter searches them, the address keeping them, `&words=<words>`. Enter again on the same words opens the entry of the agent with them as its request.
- Escape closes it.

**The help.** `?` opens the help of the shortcuts, `?keys=open`, which lists:

| Where                    | Keys                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| Every screen             | Those of every screen                                                                    |
| The agent                | Those of the agent                                                                       |
| The review               | J and K for the next and the previous test, V to validate, C to ask for a correction, E to set aside |
| A test                   | R to run it again                                                                        |
| The result of an execution | The arrows for the step before and after                                               |

`src/shell/palette-form.tsx` holds the palette in a browser, and is measured there.

### Languages

The console speaks the language the configuration in force names, `language` of `oqas.json`, English by default.

- It reads it from the instance (`GET /configuration`) when it opens, and again once a change of the configuration was saved, then switches every screen at once.
- Until it read it, and while the instance has no configuration yet, it speaks the language of the browser when it has its words, English otherwise. « Start » saves that language in the first configuration.
- There is no other setting: one place decides, for the console, the conversation of the command line and the agents alike.

**Where the words live.** Its words are those of [i18next](https://www.i18next.com), with [react-i18next](https://react.i18next.com), in one JSON file per language under `src/i18n/`, with the same keys in each, which a test checks. The keys of `en.json` type every call.

- A count is written in the singular or the plural by the rules of its language, a duration and a date by `Intl`.
- What the agents and the harness wrote is shown as they wrote it, but for the sentences of the harness whose form the console knows, which it says again in its words. The refusal of a variable that is not set where the instance runs is among them.
- The tests of the console read it in French, which `test/in-french.ts` sets before each file. `test/i18n/` reads it in English too, and so does a test of the layout in a browser.

## Styles and design tokens

The style sheets are written for a phone first. The rules of a sheet lay out a narrow screen; a wider one only adds to them, in `@media (min-width: …)` blocks. No sheet holds a `max-width` query. There are two widths:

| From    | What it adds |
| ------- | ------------ |
| 720 px  | A tablet: the navigation as a menu at the left of the page, under the mark of the console and with the project, each with how many things wait behind it — the tests to review, those that failed last (`GET /reviews`, `GET /tests/verdicts`) —, which a button beside the mark folds to its icons and unfolds — the browser keeps it for the next visit; the breadcrumb of a page under another in place of the way back — a screen of the navigation opens on its title —; the title and what the page is for at the left, its actions at the right of both; wider gutters, the role of an agent beside its name, the state of a session beside its facts. |
| 1100 px | A desktop: what an agent had before its eyes as a drawer at the right; lower controls, pointed at rather than pressed. |

Below 1100 px, all that is pressed is 44 px high and wide at least, and a field is written at 16 px, so that a phone does not zoom on it. What moves does so only under `prefers-reduced-motion: no-preference`.

### The thread of a session

A session is its thread alone, in one column that starts where the title of the page does.

- **What the person asked** is their bubble, their words alone. What the agents were shown with it (the page of a browser, or a navigation recorded) is folded under it, « Contexte transmis aux agents », a framed label that unfolds it.
- **What the session works on** opens its thread, as soon as its configuration is resolved, in a card every filter keeps: the levels of the pyramid of tests asked, which alone are designed, the applications and the environment, with the key of the configuration that sets the levels.
- **The name of an agent,** in the thread, follows that agent (`?agent=planner`): the thread then shows it alone.
- **The filters of the thread:**

  | Filter              | Keeps                                                                                                  |
  | ------------------- | ------------------------------------------------------------------------------------------------------ |
  | `?show=talk`        | What is said, the notes of the harness included.                                                       |
  | `?show=actions`     | What is done.                                                                                          |
  | `?show=verdicts`    | The verdicts, of the harness and of the reviewers alike, with the plans it accepted and the verdicts of the tests. |

#### The look of an action

What an agent had before its eyes when it acted opens on demand, from the eye of that action, which names it in the address (`?look=6`).

- It is a panel that covers the screen below 1100 px, and a drawer at the right from there, which the thread makes room for.
- The panel is titled by what it shows: “Page looked at”, under the application and the address of the page, or “Test file”, under its path. The file of a test can be opened as soon as the agent hands it to a tool, while the test runs.
- Its link “Close”, the Escape key and the way back of the browser close it. The focus goes to its title when it opens, and back to the eye when it closes.
- An address whose `look` names no action that looked at something opens nothing.

**The line of a run** names the test, says how it ended and where the file is. It unfolds in place on the verdict of each test the run ran, what the tool answered when the run did not pass, and the code.

**The code of a test,** in the panel as in the line of a run, is coloured by [Shiki](https://shiki.style) with the grammar of TypeScript and its engine of regular expressions in JavaScript. Its theme's colours are variables of the sheet (`.code` in `src/ui/ui.css`), so that it takes the colours of the console. Shiki and the grammar are loaded apart, the first time code is drawn; until then, or if they cannot be loaded, the code is drawn plain.

A count is written in the singular or the plural as the language of the console has it, by i18next.

#### Every text shown whole

Every text a thread holds is shown whole: what an agent and the harness say, a verdict, a note, the answer of a tool, what an agent looked at.

- **A verdict,** of the harness or of a reviewer, is one form of card:
  1. its author first: “Harness”, marked “automatic check”, or the agent that reviewed, marked “reviewing agent”;
  2. then what it came to, and the code of the gate that refused;
  3. what it is about (the phase, the scenario, the tool, or what the reviewer reviewed);
  4. what it says;
  5. what it was told with, under “Details”: the text of the harness as it wrote it, or the call of the reviewer.
- **A refusal of the harness** is read by its form: what was refused, then why and what to do, the page it quotes folded under its address.
- **A long reason.** A reason too long for a few lines shows its first six lines over a button “Read more”, which unfolds it in place and says so to assistive technology (`aria-expanded`), then “Fold”. Which texts are unfolded belongs to the session followed, in the state.
- **One-line ellipsis.** It is left only where the whole text is one press away or already on the screen:
  - the first line of a reasoning, of a row of notes and of an action, in the line that unfolds it;
  - the title of the session in the breadcrumb, under which the page is titled with it;
  - the name of the project in the menu and in the bar of a phone, which the breadcrumb of a page shows whole.
- **A plan the harness accepted** is a card with a cell for each scenario, folded to its level, its title, its case and its application. A cell unfolds on all the plan says of it (what it verifies, its facts, its sources, its data, each step with the texts it expects the screen to show or no longer show), then on the scenario as the event told it, folded under “Details”.
- **Refusals before the plan.** The refusals of the harness about a scenario before its plan was accepted are counted on its line and told under its steps.
- **Grouped notes.** The notes of the harness that say the same of several sources in a row, such as the cards it kept because they were up to date, are one line: what they say around the name of a source, and how many sources. It unfolds on each note. The fold of the thread groups them, for the terminal too.

### The order of the sheets

Each selector is styled in one sheet, the one of its component. `src/main.tsx` imports them in this order:

1. `@open-qa-stack/ui/styles.css` (the tokens and the components of [the design system](packages/ui/README.md));
2. `src/base.css` (the page, links, the focus ring, the utility classes);
3. `src/ui/ui.css` (the components the screens share);
4. `src/shell/shell.css`;
5. then the sheet of each screen, such as `src/agent/session.css` or `src/campaigns/campaigns.css`.

### Colours

Colours and geometry are CSS custom properties, the tokens of the design system, declared on `:root` in `packages/ui/src/foundations/tokens/`:

- the primitives, where every colour is written;
- the semantic names the console reads, as a phone needs them. The semantic sheet changes, for the wider screens, the few that change.

The console declares no token of its own and writes no colour. Every other style sheet, component and page refers to a token with `var(--name)`.

A test fails on any colour literal (`#fff`, `rgb(…)`, `hsl(…)`…) or named colour (`white`) written elsewhere. It reads every page, style sheet, drawing and script of the package, outside `node_modules/`, `dist/` and `test/`:

- colour literals anywhere in them;
- named colours in CSS declarations, in the attributes and style elements of `.html` and `.svg` files, and in the string literals of scripts and components.

The name of a token is read as a word too: one that is the name of a colour, such as `--canvas`, fails.

To add a token:

1. Declare it in the design system, `packages/ui/src/foundations/tokens/`: a colour in `primitives.css`, and the name the console reads in `semantic.css`, next to the tokens of the same family (`--primary-soft` beside `--primary`).
2. Use it with `var(--name)` where it applies.
3. Add its name and value to `REFERENCE_TOKENS` in `test/tokens.test.ts` if it is a reference token of the design — every token of the geometry is one; a secondary colour goes to `SECONDARY_COLOURS`.

### Geometry

No sheet writes a length of its own. Every margin, padding, gap and offset, every radius, every size, line height and weight of the text, every border and shadow is a token, or `calc()`, `min()`, `max()` of tokens. `0`, `auto` and percentages are the only literals.

`test/geometry.test.ts` fails on anything else, on a custom property declared outside the tokens of the design system, and on a scale that breaks one of the rules below.

**Spacing.** One scale, on a grid of 4 px: `--space-1` `-2` `-3` `-4` `-6` `-8` `-12`, each named after its count of 4 px (4, 8, 12, 16, 24, 32, 48 px). Sizes are on the same grid:

| Token          | Size                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `--control`    | A control: 44 px, 32 px on a desktop.                                                          |
| `--row`        | A row: 48 px, 32 px on a desktop, so that the line inside its hairlines stays a finger high on a phone. |
| `--tap`        | What a finger presses: 44 px, 24 px on a desktop.                                              |
| `--bar`        | The bar of a phone, its tabs and the head of the menu.                                         |
| `--picture`, `--picture-sm` | The pictures of who speaks: 32 px and 20 px.                                      |

The columns are on the grid too. An icon is drawn at 12, 16, 20 or 24 px, its line 1.5 px thick at every size.

**Proximity.** What belongs together stands closer than what does not, by a factor of two at each level:

| Token        | Step  | Between                                                                                                       |
| ------------ | ----- | ------------------------------------------------------------------------------------------------------------- |
| `--gap-line` | 4 px  | a line and what hangs under it: the answer of a tool, the status of a message, the source of a scenario       |
| `--gap-row`  | 8 px  | the rows of one turn; the harness that hands the work over and the turn it opens; the head and text of a card |
| `--gap-turn` | 16 px | two turns of the thread; the bar, the passes, the filters and the thread of a session                         |
| `--gap-pass` | 32 px | a pass and what came before it                                                                                |

On a line, the parts of a row are 8 px apart, a dot and its word in a pill 4 px. A surface is padded at least as much as what it holds is spaced.

**Radii.** A surface set in another takes the radius of the outer one less the padding between them, rounded down to a step, and the least step when nothing is left. It never takes more than what holds it.

| Token              | Radius | Taken by                                                                                                            |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------- |
| `--radius-panel`   | 16 px  | what frames controls 8 px from its edge: the bar of a session, the field of the composer and of the entry; a bubble |
| `--radius-card`    | 12 px  | a card: the list of the sessions, a verdict, a plan, a result                                                       |
| `--radius-control` | 8 px   | a control (16 − 8), the row of an action, a frame, the picture of an agent (a quarter of its side)                  |
| `--radius-inner`   | 4 px   | what a row or a card holds: the eye of an action (8 − 4), a code, the answer of a tool, a small picture             |
| `--radius-pill`    | —      | chips, badges, dots                                                                                                 |

**Type.** One modular scale: 14 px times a power of 1.125, rounded to the pixel. That ratio is a major second, the gentlest that still tells two neighbouring roles apart in a dense console. Each role has a line height on the grid, and there are three weights (400, 500, 600).

The scale is the same at every width. The field a person types in is 16 px on a phone because the reading role is, and a desktop gets its density from lower controls, not from smaller text.

| Role    | Token            | Size / line | For                                                             |
| ------- | ---------------- | ----------- | --------------------------------------------------------------- |
| caption | `--type-caption` | 11 / 16 px  | times, badges, labels in capitals, code                         |
| small   | `--type-small`   | 12 / 16 px  | what is said beside: roles, facts, notes of the harness, chips  |
| body    | `--type-body`    | 14 / 20 px  | the console: actions, buttons, the navigation, rows             |
| reading | `--type-reading` | 16 / 24 px  | what is read or typed: what an agent says, a verdict, a request |
| heading | `--type-heading` | 18 / 24 px  | the title of a panel                                            |
| title   | `--type-title`   | 22 / 28 px  | the title of a page                                             |
| display | `--type-display` | 28 / 36 px  | the question of the entry                                       |

What is read at length (what an agent says, a verdict, a note) keeps to `--measure`, 64 `ch`, about 70 characters a line. A note of the harness, small text in a line or two, takes the wider `--measure-wide` (96ch).

**Keylines.** A page has one left edge, its gutter: the breadcrumb, the title, the bar, the passes, the filters, the thread and the composer start on it.

- The thread has a second one at every width, `--keyline`: the picture of an agent plus the gap beside it. What an agent said and did, the lines and the notes of the harness, the verdicts and the cards start there.
- What a surface holds is set in by `--pad`, a row and a card alike. The text of a line of the harness starts after the room of its mark.
- At the right, every time ends `--pad` from the edge of the column: the time of a turn, of a card, and of an action, whose eye stands in a column before it.

**Lines and elevation.** A border is `--hairline` wide; a focus ring and an accent are `--stroke`. A surface stands at one of two heights:

- resting on the page (`--elevation-rest`);
- raised over what scrolls under it (`--elevation-raised`: a bar that follows the page, the composer, the drawer).

## Tests

The tests run with Vitest.

- **Components and screens** are rendered in Node with `react-dom/server` and read as a person reads them: their text, and where their links lead.
- **The layout tests** build the console with Vite and use it in Chromium, at the widths of a phone and of a desktop. They check what overflows, what a finger can press, and how the look of an action opens, closes and moves the focus.

In the layout tests, the files are answered from the build, and what the console asks the API is answered by the test. The test plays an instance (`test/played-instance.ts`) that can:

- have a session go on, complete, or be interrupted once it was asked to stop;
- open a session that waits in the queue until it starts;
- refuse a stream, then open it again;
- take a message and deliver it, or refuse it;
- answer a problem;
- or not be reached.

### Coverage measured in the browser

The coverage of Node counts only the modules a test loads there, and some modules only run in a browser:

- `src/main.tsx`, which mounts the console;
- `src/app.tsx`, which follows the address, names the page, moves the focus, closes a look on Escape, asks for the stop a person confirmed and beats the clock of a replay;
- the pages and hooks that hold the state of a screen there, each named in its section above.

The tests in Chromium measure them instead. They map the coverage of the build back to their lines through its source map, and fail on any line that did not run. The manifest lists these modules under `coverage.measuredInBrowser`, so that `pnpm check` leaves their coverage to those tests.

Keep them small: what can be a function of its arguments belongs in a module Node tests.

### Types

`tsconfig.json` type-checks the console against the browser's types only, so code that needs Node does not compile. `test/tsconfig.json` adds Node's types for the tests.
