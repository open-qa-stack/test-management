# The engine

**English** · [Français](../../fr/contributing/engine.md)

The engine, `@open-qa-stack/engine`, is the application core of Open QA Stack: every rule of the product lives here, and nowhere else. If you change how a run, a session, the configuration or a campaign behaves, this is the package you change. [The `oqas` command](../use/command.md) says the operations in a terminal and [the API](../api/sessions.md) says them in HTTP, both on the database of the instance; neither adds a rule.

The engine holds a few classes:

- **`Run`** is one run on a test repository: every step, in one place, whatever starts it.
- **`Sessions`** holds [the operations on the sessions of an instance](#the-operations-on-sessions): open one, speak to it, resume it once it ended, interrupt it, read them, follow one. It runs each session with a `Run`, in the process that hosts them.
- **`Configuration`** holds [the operations on the configuration of an instance](#the-operations-on-the-configuration): read it, check a change, save one, take or write `oqas.json`. It keeps the revisions in the database.
- **The other operations** work on the documents of the knowledge sources, the tests of the repository, the executions, the browsers of the instance and the campaigns. They follow below.

Here is a run started from code:

```ts
import { liveRuntime, Run } from "@open-qa-stack/engine";

const code = await new Run({
  repositoryRoot: "/work/tests",
  configuration, // a ConfigurationSource, such as a Configuration
  environment: "local",
  brief: "Test the search of a customer and their profile.",
  env: process.env,
  journal, // a JournalOutput
  openInbox: (run) => inboxOf(run), // an Inbox
  store, // a RunStore
  openRuntime: (config) => liveRuntime(config, process.env),
}).run();
```

## What a run does

A run goes through eight steps. Each step starts only when the one before succeeded. Once the prerequisites passed, the summary runs whatever happens to the others.

1. **Configuration.** The run reads the revision in force of the configuration through the `configuration` port. An instance that keeps none yet takes `oqas.json` at the root of the test repository as its first. The run then validates the configuration against the environment, chooses the environment to run against, and resolves the test charter.
2. **Prerequisites.** The run checks that:
   - the folder is the root of a git repository with a commit;
   - the model server answers its list of models with the key. A server that does not answer, or refuses the key, is reported with the variable of the key, never its value. A model of GitHub Copilot has no server of its own to ask: its session tells whether it answers;
   - `npm` can be run;
   - the repository is a Playwright project.

   It also reads, once, the role each database of the environment is connected with. A database whose role can reach its server stops nothing. The journal says instead that the agents get no free query on that database, naming the database, its applications and the role to declare, and no session of the run is given the tool that runs such a query.
3. **Reception.** This step needs a `reception` (where the tests the instance keeps are read) and a brief. The receptionist of `@open-qa-stack/agents` reads the brief first.
   - When the brief is a question, the receptionist answers it itself, from the tests it finds and reads. The run then goes to its summary with nothing mapped or designed: its state says `answered`, and it ends as `passed`.
   - When the brief asks for tests, the receptionist chooses the levels of the pyramid they belong to, among those of the configuration. The run goes on with the design of those levels alone.
   - A receptionist that fails or reaches a limit stops the run as `interrupted`.

   A session's run is given the catalogue of its host. A run without one, or without a brief, skips this step.
4. **Cartography.** The documents of the sources the instance keeps are written to the state folder, where the agents read them. Then the cartographer of `@open-qa-stack/agents` maps the sources without an up-to-date card, and consolidates them into the knowledge base.
5. **Reference.** With `design.reference`, the tests the repository already has run before the design: those that pass must still pass after it. A person may skip this step, before it starts or while it runs. The last verdict the instance keeps of each test then tells whether it passed before.
6. **Design.** The dependencies of the test repository are installed. Then the designer of `@open-qa-stack/agents` designs the tests in passes, on a new local branch. Each test is checked against the charter and run against the application before it is kept. A run given the `branch` of an earlier run goes on with that branch instead: the design checks it out, reads the tests it holds as those of the repository, and commits its own tests on it.
7. **Execution.** The tests designed run together with those the repository already had, and the harness gives a verdict per test. The designer repairs two kinds of failure: a test designed that passed alone and fails in the suite, and a test the repository had that passed before the run and fails after its tests. The suite then runs again, as long as each repair leaves fewer tests failing.
8. **Summary.** The run reports the messages no agent received, closes the runtime of the agents, and writes the state of the run.

[The page of the command](../use/command.md#steps) says what each step does for the person who asks for the tests.

### How a run ends

`run()` resolves with the code the run ends with, one of the `ExitCode` of `@open-qa-stack/domain`:

| Code | Name |
| --- | --- |
| 0 | `passed` |
| 1 | `failed` |
| 2 | `unsettled` |
| 3 | `configuration` |
| 4 | `prerequisite` |
| 5 | `interrupted` |

A step that stops on an unexpected error is reported in the journal and ends the run with `interrupted`. `run()` rejects only when a port does: the journal refuses an entry outside a step, or the state cannot be written.

## What stays in the test repository

The test repository is a folder the engine works in, in every host. It holds:

- the branch of the design and its commits;
- the test files;
- the cards and the knowledge base;
- the design state and the traces of the agents, under the state folder;
- the result of the run of the tests.

A host gives the engine a folder that is the root of a git repository; the engine does not abstract the file system. Nothing is pushed, and the git configuration of the repository is left as it is.

## Ports

A port is what differs from one host to another. The engine declares the port; the host gives its adapter in the options of the run.

| Option | Port | What the engine does with it |
| --- | --- | --- |
| `configuration` | `ConfigurationSource` | Gives the revision in force of the configuration, `current()`. A first file that is not valid, or no configuration at all, stops the run with `configuration` (3), its errors in the journal. A variable the configuration names that is not set where the instance runs is reported as `[CONFIG-VARIABLE]`: which variable, what the configuration reads it as (the key of an API, a credential of an account, the connection string of a source, the key of the model) and what to do. |
| `journal` | `JournalOutput` | Tells what the run does, one entry at a time, and has the journal kept once the prerequisites passed. |
| `follow` | `(line: TraceLine) => void`, optional | Shows each line of the trace of the agents as it is written. |
| `watch` | `PageWatcher` of `@open-qa-stack/tools`, optional | Records the pages the agents drive, as a person who follows the run sees them. |
| `openInbox` | `(run: RunReference) => Inbox` | Gives the agents what a person says while the run is going. |
| `questionWaitMs` | `number` | How long the agents wait for the person to answer a question before the arbiter answers in their place. When left out, the arbiter answers at once. A session whose person asked to be questioned runs with ten minutes. |
| `documents` | `DocumentStorePort` of `@open-qa-stack/domain` | Gives the documents of the knowledge sources the instance keeps, which the cartography writes to the state folder first. |
| `memory` | `MemoryStorePort` of `@open-qa-stack/domain` | Keeps the [memories of the agents](../agents/cartographer.md#memory), which they recall and add to. |
| `lessons` | `readonly Lesson[]` of `@open-qa-stack/domain`, optional | The lessons the people of the project gave the agents, each given to the agent it is for. |
| `dataRecords` | `DataRecordStorePort` of `@open-qa-stack/domain`, optional | Keeps, from one run to the next, the records the agents called an API on, with the tests that rely on them: the [ledger of the records](../agents/designer.md#the-ledger-of-the-records). |
| `domainSettings` | `readonly DomainSetting[]` of `@open-qa-stack/domain`, optional | What a person set for the domains of the knowledge, which the design follows. |
| `sharedBrowser` | `SharedBrowserReader` of `@open-qa-stack/domain`, optional | Reads again, as it is now, the browser of the instance the session was asked from. |
| `store` | `RunStore` | Writes the state of the run at its end. |
| `lastVerdicts` | `() => Promise<readonly LastVerdict[]>`, optional | What came of each test the last time the instance ran it. Without the step of reference, it tells whether a test the repository had passed before the run. |
| `openRuntime` | `(config: ResolvedConfig) => Promise<OpenRuntime>` | Opens the runtime of the agents when the first step that calls the model starts, and closes it in the summary. |
| `runner` | `CommandRunner` of `@open-qa-stack/domain`, optional | Runs `npm` and the tests. |
| `sqlClient` | `(connectionString: string) => SqlClient` of `@open-qa-stack/tools`, optional | Reads the role each database is connected with, in the prerequisites; PostgreSQL by default. |
| `now` | `() => Date`, optional | Dates the run, its entries and its steps, and counts the guardrail of the autonomy. |
| `stop` | `AbortSignal`, optional | Asks the run to stop, when its host aborts it: see [stopping a run](#stopping-a-run). |
| `skips` | `StepSkips`, optional | The steps a person skips while the run goes on: the step of reference. |

One host plugs a run into these ports for every presentation, a terminal and a server alike: [the operations on sessions](#the-operations-on-sessions). Here is what it gives:

| Option | The adapter the operations give |
| --- | --- |
| `configuration` | The `Configuration` of the host: a session that starts reads the revision in force. |
| `journal` | `SessionJournal`: each entry becomes events of the session, once the journal is kept. |
| `follow` | Each line becomes events of the session. |
| `openInbox` | `SessionInbox`: the messages the person said to the session, dropped in memory once the store took them. |
| `store` | `SessionRunStore`: the state gives the result the session is completed with. |
| `openRuntime` | `liveRuntime`, with the environment of the process, unless the host of the operations gives another. |
| `runner` | A `LocalRunner` in the test repository, which is the default, unless the host of the operations gives another. |
| `now` | The system clock, which is the default, unless the host of the operations gives another. |
| `stop` | The signal of the execution, aborted when the session is interrupted or its host stops. |

What a run says is the same in every host. It is declared in `@open-qa-stack/domain`, under `src/run/`, so that whoever reads a run finds it without depending on the engine:

- `RunEntry` and its steps;
- `TraceLine`, with its phases and its events;
- `RunState` and `ExitCode`;
- `PersonMessage`;
- the folders of the state folder the agents and the tests write to: `RUNS_FOLDER`, `TRACES_FOLDER`.

The engine declares its ports and none of these.

A `RunReference` names a run for a port: its identifier (`oqas-` followed by the date it started at), and the state folder of the test repository as the configuration names it, for a host that keeps a run beside the tests.

### `JournalOutput`

```ts
interface JournalOutput {
  location(run: RunReference): string;
  keep(run: RunReference, earlier: readonly RunEntry[]): void;
  entry(entry: RunEntry): void;
}
```

`entry` receives each entry as it is written. An entry holds:

- when it was written, and its step;
- whether it starts or ends the step, informs, or tells an error;
- the message;
- for the end of a step, how long the step took and how many requests it sent to the model;
- for the end of the configuration, the `scope` of the run: the environment it targets, the identifiers of the applications the configuration declares, and the levels of the pyramid of tests its design is asked for.

`entryLine` writes an entry as the line a person reads, the same in every host. The engine masks every value the configuration declares as a secret before an entry leaves it.

`keep` is called once, when the prerequisites passed: a run the configuration or the prerequisites stop keeps no journal. It receives the entries written so far, to be kept before those to come. The entries of the configuration were written before the secrets were known; `keep` gives them masked, so the journal kept holds no secret. `location` names the journal kept, and the state of the run holds that name under `journal`.

An output that throws stops the step under way, which the journal then reports if it still can.

### `Inbox`

```ts
interface Inbox {
  pending(): readonly PersonMessage[];
  heard(): readonly PersonMessage[];
  delivered(through: number): void;
}
```

The inbox of a run is the `Inbox` of `@open-qa-stack/agents`. The sessions that lead a step read it:

- `pending` gives the messages no session received yet, numbered from 1 in the order they were sent;
- `delivered` marks them as received;
- `heard` gives those received since the run started, which later sessions are reminded of.

Reading waits for nothing: an inbox reads what it holds and returns. That is why a host that takes the messages from elsewhere, such as a database, fetches them on its own and drops them in. The summary reports each message still pending, which no agent received.

`openInbox` is called once per run, after the configuration.

### `RunStore`

```ts
interface RunStore {
  write(run: RunReference, state: RunState): Promise<void>;
}
```

`write` is called once, in the summary, with the `RunState` of the run: what it targeted, each step with its duration and its requests to the model, what the cartography and the design produced, the verdict of each test, and the step a limit stopped, when one did. A store that cannot write rejects, and `run()` rejects with it.

A run a limit stopped is not resumed. What it produced stays in the test repository, and the next run maps only the sources without an up-to-date card. A next run on the same branch, such as the next turn of its session, goes on with the design the limit stopped: the scenarios its accepted plan left without a test are written without planning again. A run on a branch of its own designs anew.

## The language of the person

The runtime of the agents is wrapped in a `SpokenRuntime`. Every session of a run (cartography, design and reviews alike) then ends its instructions with `languageRule` of `@open-qa-stack/agents` for the `language` of the configuration, English by default. What an agent says to the person, the reasons it gives and the findings it reports are written in that language. The instructions themselves, and the messages of the harness to the agents, stay in English.

## The scope of a run

A run may be given a scope, as a session keeps it: some applications, some domains of the knowledge, some levels.

- **Applications and levels.** `scopedConfig` of the domain first narrows the configuration to the scope. The run works on the applications and the levels the scope names alone, as if the configuration declared no other. A scope that names an application or a level the configuration does not declare stops the run at its configuration.
- **Domains.** They go to the design. The agent that plans is told the knowledge base holds those domains alone, and the plan may only cite them. A domain the knowledge does not have designs nothing, and the run says which.

The journal reports the scope at the end of the configuration.

## Stopping a run

A host stops a run by aborting the `AbortSignal` it gave as `stop`. Nothing is killed: the run stops itself, where it already holds its guards.

- The runtime of the agents is wrapped in a `StoppableRuntime`, next to the guardrail of the autonomy and the count of the requests. Once the stop is asked, it opens no session, and the turn under way of every session ends at once on a `RunStoppedError`, in the middle of a call to the model, which no one waits for.
- The step that led the session stops on that refusal, and the journal says so: `The cartography stopped: the run was asked to stop.`
- No other step of the chain starts (the cartography, the design, the execution), and the one that would have started says so. What runs outside the agents and is under way, an installation or the tests, goes to its end first.
- The summary closes the run as it closes any other: the runtime is closed, the state is written, and `run()` resolves with `interrupted` (5).

## What a host of a run provides

To run the engine, a host:

1. Gives it a test repository as a folder, the root of a git repository with a commit, and the environment variables the configuration names: an environment, or something that reads it as each run starts, such as `Secrets`.
2. Implements `JournalOutput`, to show the entries to whoever follows the run and to keep them; `RunStore`, to keep the state of each run; and `Inbox`, to hand the agents what a person says while the run is going.
3. Takes the lines of the trace of the agents with `follow`, to show them at work.
4. Opens the runtime of the agents. `liveRuntime` opens it on the model of the configuration: through a gateway of its own for a provider key, with the GitHub account of the machine for a model of GitHub Copilot. Every host uses it unless it brings another `AgentRuntime`.
5. Turns the end of `run()` into what it reports. The operations on sessions end a session with the result read from the state the run wrote, and interrupt a session whose run wrote none, or was asked to stop.

A host must also expect that `keep` is never called for a run the configuration or the prerequisites stopped. A host that waits for `keep` to report the entries reports those it holds when `run()` returns.

A host holds no step of a run. It imports `@open-qa-stack/engine`; the engine imports no host.

## The operations and their clients

The operations of the engine are listed in `OPERATIONS` of `@open-qa-stack/domain`, grouped by the class that holds them. That list is the contract every client fulfils. A person reaches each operation in three clients: the console (through the API), the command, and the conversation. Each client says, in a test of parity typed on that list, how it offers each operation, or why it does not yet:

| Client | Its test of parity | What the test checks |
|---|---|---|
| The API, and the console through it | `apps/api/test/operation-parity.test.ts`, `apps/web/test/operation-parity.test.ts` | The route answers, not as a route the framework does not know; the client of the console has the method, and a screen calls it. |
| The command | `apps/cli/test/operation-parity.test.ts` | The arguments are ones the command takes. |
| The conversation | the same file | The command after a slash is one of the conversation. |

The rules that follow:

- An operation added to the list does not compile in these tests until each client says how it offers it, or names it missing with a reason. The count of operations missing in a client only goes down.
- The operations that show a page live and act on it, `SCREEN_OPERATIONS`, need a screen. The command and the conversation say why they do not offer them, which is not a gap.
- The engine checks the other way round. `packages/engine/test/operations.test.ts` refuses a class the engine exports that the list does not name, and a public method of its classes that is neither in the list nor in `HOST_METHODS`, the methods a host calls as it starts or stops, each with why it is one.

## The operations on sessions

`Sessions` is what an instance does with its sessions, with no HTTP, no terminal and no SQL in it. A presentation calls these operations and adds nothing to them: [the API](../api/sessions.md) in HTTP, [the `oqas` command](../use/command.md) in a terminal.

```ts
import { Sessions } from "@open-qa-stack/engine";

const sessions = new Sessions({ store, repository: "/srv/tests", takesOver: true, env: process.env, logger });
await sessions.start();
const session = await sessions.open({ request: "Test the search of a customer.", environment: "local" });
const events = await sessions.events(session.id, 0);
const leave = events.subscribe({ event: (event) => show(event), ended: () => done(), failed: (error) => report(error) });
```

| Operation | What it does |
| --- | --- |
| `start()` | Starts hosting. It reads the revision in force, taking `oqas.json` as the first on an instance that keeps none; saves the project it names to the store; interrupts the sessions a process that died left `running`; takes over those it left waiting when the host stays; starts the first; and beats from then on. Done once; a start that failed is done again when a session is next opened. |
| `stop(withinMs)` | Stops hosting: no other session starts, the one that runs is asked to stop, and its end is awaited for the time given. Resolves with `false` when it did not end in time: the execution is then left to end by itself, and gives up what the store, which its host closes, no longer takes. The beats end, and those the process gave are withdrawn: what it still hosts reads as left at once. No timer outlives it. |
| `open(opening)` | Asks the store for the session, then starts it at once when none runs: it is returned `running`, or `queued` when it waits its turn. See [the openings](#what-an-opening-may-name) below. Raises `NoRepositoryError` on a host without a test repository. |
| `say(id, message)` | Has the store take the message, which numbers it and tells it in the thread, then drops it in the inbox of the execution of the session when it runs here. |
| `resume(id, message)` | Has the store resume a session that ended, for a new turn on what the person says, then starts it at once when none runs, as `open` does: it is returned `running`, or `queued`. Raises `SessionStateError` for a session that goes on, which takes a message instead, and `NoRepositoryError` on a host without a test repository. |
| `interrupt(id)` | Asks a session that runs here to stop; interrupts at once one that waits; leaves in the store the interruption of one another process runs. |
| `pause(id, paused)` | Has the store keep that a person holds the agents of a session that goes on, or no longer does, and holds or releases them at once when it runs here: they finish the action under way and wait before the next one. |
| `skip(id, step)` | Has the store keep that a person skips a step of a session that goes on (the step of reference), and skips it at once when it runs here: the run stops the step while it runs, or leaves it out when it comes. |
| `remap(source?)` | Maps the knowledge again. It drops the card of the source named, or of every source of the first environment, with the domains it found, then opens a session of purpose `map`. When such a session waits or runs already, it says so and drops nothing. A source the configuration does not declare is reported. Raises `NoRepositoryError` on a host without a test repository. |
| `project()` | The project: named after the test repository, with the applications of the revision in force of the configuration, so that a change saved names them at once. For a host without a test repository, as the store keeps it. |
| `sessions()`, `session(id)` | Read what the store keeps. |
| `thread(id)` | Reads the events of a session so far. |
| `events(id, after)` | Gives the events of a session to follow, from a rank on, to its end. |

A session that does not exist raises `UnknownSessionError`. A session that ended refuses a message or an interruption with `SessionEndedError`. These are errors of `@open-qa-stack/domain`, which a presentation words for its client.

### What an opening may name

- **A browser of the instance (`browser`).** The opening asks its request followed by the page, the element designated and what the page shows, as `browserBrief` of the domain writes it from `SharedBrowsers.context` of the host. It works in the environment of the browser unless it names another. The session keeps the identifier of the browser, which its agents read again as they work, with `context` of the host. `UnknownBrowserError` when the host has no such browser open.
- **A recording (`recording`).** The opening asks its request followed by the navigation, as `navigationBrief` of the domain writes it, from the store of the recordings of the host. `UnknownRecordingError` when that store keeps none under that identifier.

### The turns of a session

A session is worked on in turns: the first on what opened it, and one more each time a person resumes it once it ended.

The run of a turn that resumes a session is asked what the person says now. Before that, it receives what its agents need of the earlier turns: what was asked first and since, the messages that reached an agent, what the receptionist answered, and the verdicts of the last turn that completed. It is also given the branch the tests of those turns are on, and goes on with it: its design reads them as the tests of the repository, sets aside what they already cover, and commits its own tests beside them.

A message no agent received in an earlier turn is handed to the agents of this one, as any message the session holds. The result of the session is that of its last turn, which the completion of the turn tells in the thread.

### In the process that hosts

Whoever hosts the operations calls the engine directly, as an asynchronous function, in its own process. There is no separate process that executes, and no queue between processes. The store keeps the truth (the sessions, their events, the messages), and three small things live in the memory of the process.

**The registry of the running executions.** `RunningExecutions` holds one entry per session that runs in the process; that is how an operation that names a session finds its execution again. An entry holds three things:

- `inbox`, the `Inbox` of the run, which the agents read at each of their steps;
- `stop`, an `AbortController` whose signal the run was given;
- `ended`, the promise of the execution, which settles once the session has its end written, and never rejects.

The registry decides nothing and keeps no state of a session: an execution is added before its first step and removed after its last.

**The line of the sessions that wait.** One session runs at a time in a process: two runs in the same test repository would write on each other's branch. `WaitingSessions` is the order they start in, which is the order they were asked for. When an execution ends, the next session starts.

**The notifications of the events.** `EventNotifications` wakes whoever follows a session this process hosts, once the store took what the session gained. Nothing listens to the database.

### Several processes on one store

Several processes may reach the same store: a server, and commands in terminals. The registry of one is out of reach of the others, so **the store is where they meet**. Three rules keep them out of each other's way.

**1. A process hosts the sessions it opened, and no other.** `Sessions` names itself when it is made, `host-` followed by a random identifier, and the store keeps that name on each session it asks for and starts. Only `start()` and `open()` make a process a host. A process that calls neither (it reads, says, interrupts, follows) hosts nothing, beats on nothing, and never touches a session other than the one it is asked about.

**2. A host beats.** Every `beatMs`, a second by default, a host:

1. tells the store it is alive: each session it hosts that goes on bears the date of the beat;
2. sees to what a dead host left. The sessions whose host has not beaten for `silentAfterMs`, 15 seconds by default, are interrupted when they ran. When they waited, they are taken over (lined up here, then run) if this host is one that stays (`takesOver`). A host that runs the session it opens and leaves, such as `oqas --brief`, takes none over: they wait for a host that stays;
3. reads the messages each session it runs was sent, and drops them in the inbox of its execution, which takes a message once;
4. reads the interruptions asked for its sessions, and aborts the `stop` of each.

A beat is a handful of short statements. A beat the store does not answer is reported once, and made again at the next.

**3. What crosses processes goes through the store, and is read at the next beat.**

| From another process | What the store keeps | When the host acts |
| --- | --- | --- |
| `say(id, message)` | The message, numbered and told in the thread, pending. | At its next beat: within `beatMs`, the message is in the inbox, and the agent at work finds it at its next step. |
| `interrupt(id)` of a session that runs | The date the interruption was asked, on the session. | At its next beat: within `beatMs`, the run is asked to stop, and the session is told interrupted once it did. |
| `pause(id, paused)` | The date the pause was asked, on the session, or none. | At its next beat: within `beatMs`, the agents hold before their next action, or act again; a session that waits starts held. A question asked of a person releases them while it waits for its answer. |
| `interrupt(id)` of a session that waits, or whose host is silent | The session, interrupted at once. | Its host finds it ended when its turn comes, and passes over it. |
| `events(id, after)` | Nothing. | The follower reads the store again every `followMs`, half a second by default, until the session ended. |

The paces are a `SessionsPace`, which a host gives as `pace`; `DEFAULT_PACE` is the one above. The silence that signals a death is long compared with the beat, on purpose: a host that is only slow (a machine under load, a write that waits for another process) is never taken for dead.

What these rules do not do: they do not keep two hosts from each running a session in the same test repository at the same time. A person who starts a second host on a repository takes that on.

### How a message travels

1. `say` has the store take the message: the store numbers it, keeps it as pending, and appends the `user_message` event that tells it.
2. The registry is asked for the execution of the session. When there is one, the message is dropped in its inbox, where the agent at work finds it at its next step, and whoever follows the session is woken.
3. When there is none, the session waits, or another process runs it: the message stays pending in the store. An execution reads the pending messages of its session when it starts, and its host reads them again at each beat.
4. The run hands the message to an agent. The trace line that says so becomes the command of the store that marks it delivered, which appends `message_delivered`.

A message may reach the inbox more than once: dropped by `say`, it is also among those the store keeps until an agent received it. It enters the inbox once, by its number.

### How an event travels

1. The run writes an entry of its journal, or a line of the trace of its agents.
2. `RunThread` of `@open-qa-stack/domain` turns it into the events of the session, as it does for every host.
3. `SessionWriter` writes them to the store, in the order they were told, one write at a time; what is told meanwhile goes together in the next write. A write that fails is made again, after a delay that doubles up to a bound, until the store takes it.
4. Once the store took a write, the session is notified in memory, and each `SessionEventStream` subscribed to it in this process reads the store from the last event it told. A stream on a session another process hosts is notified by no one, and reads the store again at the pace of its process.

`events(id, after)` gives a `SessionEventStream`. Its `subscribe` tells the listener the events the store holds after the rank, then each new one as the session is notified. It ends after the event that tells the session ended, at once when that event is at or before the rank. The function `subscribe` returns stops following; a stream that ended or failed releases itself.

### The screen of the agents

`screen(id, listener)` shows the person who follows a session what its agents see. The browser tools of each application record its page with rrweb as they open it, and `AgentScreens` hands each event to the listeners of the session, in the memory of the process, as it comes. Nothing is written to the store.

- A listener that comes while a page is open first gets the page recorded whole again.
- A session that waits its turn tells nothing until it runs.
- A session that ended tells `{ kind: "ended" }` at once.
- A session another process hosts tells nothing, since its pages are in that process.
- The end of the run is told to each listener, which then hears nothing more.

The function `screen` returns stops following.

`designate(id, application, generation, node)` tells how a test finds an element of the page of an application the agents drive, by the node rrweb gave it in a generation of that page, without acting on it, so that a person can comment on it. It is refused when the agents have no page of that application open in this process, when the page changed since that generation, and when the element is no longer on it.

### The end of a session

| What happened | How the session ends |
| --- | --- |
| The run went to its summary. | `completed`, with the result read from the state the run wrote: `answered` when the receptionist answered alone, `passed`, `failed`, `inconclusive`, or `stopped` when a step did not go to its end. |
| The run went to its summary, and ran its tests. | As above, once the execution of its tests is kept in the store of the executions, from the report of the runner. A store that refuses it is logged and told as a `refusal` event; the session keeps its result. |
| The configuration or a prerequisite stopped the run. | `interrupted`: the entries the run wrote are told as events, since they are all that says why. |
| The session was interrupted, or its host stopped. | `interrupted`, once the run ended by itself, whatever it wrote. |
| The run, or a reading of the store around it, failed. | `interrupted`, after a `refusal` event that says why. The failure is logged, and the next session runs. |
| The store refused to start the session. | It is logged and passed over: the session stays as the store keeps it. |
| Another process asked for its interruption. | `interrupted`, as when it is asked here: the host reads the request at its next beat. |
| The store ended the session under its execution: its host went silent for longer than the pace allows, and another took it for dead. | The execution is told to stop, and writes nothing more. |

A process that is killed leaves its session `running` in the store, and beats no more. Once its silence has lasted, the next host to beat interrupts the session; an interruption asked meanwhile does so at once.

### The knowledge mapped as it is added

A host that maps the knowledge opens a session of purpose `map` at two moments: once it started, and once it recorded a revision of the configuration. It does so when a source the cartography reads (a knowledge source other than logs, or the interface of an application) has no card yet in the test repository, or when no knowledge base puts the cards together. It does not when such a session waits or runs already.

- The session maps the first environment the configuration declares. Its run is that of a session that tests, ended once the knowledge base is written, with no brief and no design. Its result is `passed` with no test.
- A card or a knowledge base that is there is kept: whether it is up to date is for the cartography to tell, at the next session.
- What keeps the host from asking, such as a store that does not answer, is logged, and the next revision or start tries again.
- A revision another process recorded is seen at the next start.

### Hosting the operations

A host gives `Sessions` a `SessionsHost`:

| Field | What the host provides |
| --- | --- |
| `store` | The `SessionStorePort` of `@open-qa-stack/domain`: where the sessions are kept. `@open-qa-stack/store` implements it on the database of the instance, a SQLite file or a PostgreSQL server. |
| `configuration` | The [`Configuration`](#the-operations-on-the-configuration) of the instance, on the same test repository: the runs and the host read the revision in force through it. |
| `documents` | The `DocumentStorePort` of `@open-qa-stack/domain`: where the documents of the knowledge sources the instance keeps are, which the runs write to the state folder. |
| `memory` | The `MemoryStorePort` of `@open-qa-stack/domain`: where the [memories of the agents](../agents/cartographer.md#memory) are kept, which the agents of every run recall and add to. |
| `domainSettings` | The `DomainSettingStorePort` of `@open-qa-stack/domain`: what a person set for the domains of the knowledge, which the sessions follow. |
| `lessons` | The `LessonStorePort` of `@open-qa-stack/domain`, to `list` the lessons the people of the project gave the agents, which each run reads as it starts. |
| `dataRecords`, optional | The `DataRecordStorePort` of `@open-qa-stack/domain`: the records the agents call an API on, which each run reads as it designs, and keeps. |
| `executions` | The `ExecutionStorePort` of `@open-qa-stack/domain`: where the execution of the tests each session or launch ran is kept. |
| `blockCatalog`, optional | The store of the catalogue of the blocks, read again each time an execution is kept. |
| `testCatalog`, optional | The store of the catalogue of the tests, and what keeps the tests under their identifiers: the tests are read again once a session ended. |
| `reviewCatalog`, optional | The store of the tests the designs wrote, read again once a session ended. |
| `recordings`, optional | The store of the navigations recorded, which a session may start from. |
| `browsers`, optional | The browsers of the instance a session may be asked from: `context` and `capture` of `SharedBrowsers`. |
| `repository` | The absolute path of the test repository the sessions run in, a folder that holds `oqas.json`; `undefined` for a host that only serves what the store keeps. |
| `takesOver` | Whether the host stays to run whatever waits, as a server does, and so takes over the sessions that wait for a host that died; `false` for a host that runs the session it opens and leaves. |
| `mapsKnowledge`, optional | Whether the host [maps the knowledge that waits](#the-knowledge-mapped-as-it-is-added), as a server and the conversation do; `false` by default, for a command that runs the session it opens and leaves. |
| `env` | The environment of the runs: the variables the configuration of the repository names (the key of the model, the test accounts), or an `EnvironmentSource` read again as each run starts. |
| `logger` | A `SessionsLogger`: where a session that starts, one that is over and what goes wrong around them are reported. |
| `openRuntime`, optional | Opens the runtime of the agents of a run; `liveRuntime` on the model of the configuration by default. |
| `runner`, optional | The `CommandRunner` that runs npm and the tests; the machine, in the test repository, by default. |
| `now`, optional | The clock of the runs; that of the machine by default. |
| `writerPace`, optional | How a write the store failed to take is made again: 250 milliseconds at first, 10 seconds at most, by default. |
| `pace`, optional | The paces of the process among the others that reach the store: `DEFAULT_PACE` by default. |

A host calls `start()` when it starts, or lets `open()` do it. The revision in force is read (a first file that is not valid is left to the runs to report), and the project the store keeps is named after the test repository, with the applications of the revision in force. The host calls `stop(withinMs)` before it closes its store.

The two presentations:

- [the API](../api/sessions.md) starts with its server, and stays;
- [`oqas --brief`](../use/command.md) hosts the session it opens.

Both receive the stores of the sessions, of the configuration, of the documents, of the memories of the agents and of the executions from `InstanceDatabase` of [`@open-qa-stack/store`](database.md#the-database-of-an-instance-assembled), which assembles the database of an instance once for every process.

## The operations on the configuration

The configuration of an instance lives in its database, as revisions. Each revision holds the whole document, as `oqas.json` holds it, with its date, its origin and the digest of the file that holds it. The revision in force is the last.

The database is the one source. `oqas.json` is a copy, kept with the tests in git or given to the continuous integration. It is read to give an instance its first revision, or when a person asks for it, and written when a person asks for it.

`Configuration` holds these operations, on the `ConfigurationStorePort` of `@open-qa-stack/domain`, which `@open-qa-stack/store` implements:

```ts
import { Configuration } from "@open-qa-stack/engine";

const configuration = new Configuration(instance.configuration, "/srv/tests");
const { revision, file } = await configuration.view();
```

| Operation | What it does |
| --- | --- |
| `view()` | The revision in force, and how `oqas.json` stands against it: `in_step` when it holds it, `changed` when it differs, `missing`. Nothing is written. |
| `revisions()` | Every revision without its document, the latest first. |
| `check(document)` | Every error the schema of `oqas.json` and its rules find in a configuration, each where it is, without recording anything. |
| `current()` | The revision in force; an instance that keeps none takes `oqas.json` as its first, of origin `file`. `inForce()` gives it the same way, and `undefined` where there is none to take. |
| `synchronise()` | Takes `oqas.json` as the revision in force when it differs from it: a revision of origin `file`. A file that cannot be read leaves the revision in force as it is. |
| `save(document, basedOn, origin)` | A change made in the console, or by a command such as `oqas model set`: a revision of origin `console`, or `command` when the command says so. No file is written. |
| `restore()` | Writes the revision in force to `oqas.json`, over what it holds. The revision in force does not change. |

Their rules:

- **When the file is read.** When the instance keeps no revision yet, as a first launch or the continuous integration finds it; and when a person asks for it, with `synchronise()`. Otherwise never: a file changed in an editor is taken by `oqas config import`, or from the console.
- **A file that is not valid** is refused with `InvalidConfigurationError`, which holds every error found. The revision in force stays as it is, and a run that has none stops on the errors.
- **A change saved** is validated first, and refused with `InvalidConfigurationError` when it is not valid. It is made from the revision in force, whose number it names: a change made from a revision that another has replaced since is refused with `StaleRevisionError`.
- **The file written** is the document in the order the schema declares its keys, indented by two spaces. The same document is always the same text, and the diff of the file shows what changed. A file that holds the revision in force is `in_step`, whatever the layout of the file it was taken from.
- **Validation is that of the file**: the schema of `oqas.json` and the rules that span the document, the environment left out. Whether a variable the configuration names is set is reported by the run, on the machine that runs it. A revision holds no secret, as the file holds none: only the names of the variables.
- **A host without a test repository** keeps its configuration all the same, and has no file: `restore` raises `NoRepositoryError`. With neither a revision nor a file, `current`, `synchronise` and `restore` raise `NoConfigurationError`.

`CharterRules.list()` gives the rules of the default test charter, each with its identifier, its statement, its rationale and its source. A team reads them before it sets one aside, or adds one of its own, under `charter` of the configuration.

`AgentPrompts.list()` gives the prompt of each agent as the code writes it, with its variables and the SHA-256 of its text. A team reads it before it writes a prompt of its own in its place, under `agents` of the configuration; the digest tells the team when the prompt it replaced has changed since. The runs follow what the team asks of an agent through `TeamRuntime`: a prompt of the team is written with the values of the variables the session gives, in place of the prompt of the agent its instructions start with, and the instructions of the team end them.

### Testing the connection to the model

`ModelConnection` tests a connection to the model before anything is saved, so that a person sees whether it answers and chooses the model among those it offers. `check(model, key)` takes the section `model` as it is drafted, with the key the person typed and did not save yet, and answers a `ModelConnectionCheck`:

- for a model of GitHub Copilot, what the GitHub account of the machine answers (`checkGitHubAccount` of the harness);
- for a provider key, `key-missing` without asking the server when no key was typed and the variable that holds it has no value in the environment it was given; otherwise, what the server answers (`checkProviderModels`).

### The values of the variables

`Secrets` holds the operations on the values of the variables the configuration names: the key of the model, the connection strings, the accounts of the tests. Whatever asks for them (the console, a command, the conversation) calls these, and holds no rule of its own.

- `list()` gives each variable the configuration in force names, once, with what it holds and where its value comes from: the environment of the process, a value saved, or none.
- `save(name, value)` saves the value of one of them in place of the one saved. It raises `UnknownSecretError` for a variable the configuration does not name; `SecretRefusedError` for an empty value, or for a variable the environment of the process sets, which wins; and `NoRepositoryError` on a host without a test repository.
- `current()` gives the environment the runs read: that of the process, completed with the values saved. `Secrets` is an `EnvironmentSource`: a host gives it to the operations on sessions and to `ModelConnection` in place of an environment. They read it as each run, each test, starts, so a value saved by another process is read by the next one.

A `SecretStore` keeps the values. `FileSecretStore` keeps them in `secrets/values.json` of the state folder of the test repository: a file only its owner reads, in a folder whose own `.gitignore` leaves it out of git, whatever the `.gitignore` of the repository says. No operation gives a value back. The [route of the API](../api/configuration.md#testing-the-connection-to-the-model) lists the states.

## Testing a knowledge source

`KnowledgeSources` tests that a knowledge source answers before anything is saved or indexed, so that a person corrects a path, an address or a connection string as they declare it.

`check(source, typed)` takes the source as it is drafted, with the connection string the person typed for a database and did not save yet. It reads the source as the cartography first reads it (`knowledgeInventory` of the tools) and answers:

- `ok`, with the number of items the source holds;
- `failed`, with why;
- `unchecked`, for logs, which are read while a session runs.

The documents the instance keeps are counted in its store. Nothing calls the model, nothing is written, and a host without a test repository tests no source read in one. The [route of the API](../api/knowledge.md#testing-a-source) and `oqas knowledge check` call it.

## Where the cartography stands

`KnowledgeMapping.state()` tells where the cartography of the knowledge stands, by the configuration in force:

- each source the cartography reads in the first environment: `mapped` or `truncated` according to its card, `mapping` while a session of purpose `map` runs, `waiting` otherwise;
- the knowledge base, when one is written.

A card or a knowledge base that cannot be read counts as none. The [route of the API](../api/knowledge.md#where-the-cartography-stands), the knowledge screen of the console and `oqas knowledge mapping` call it.

## The operations on documents

A knowledge source of `type` `document` declared `"stored": true` holds documents uploaded to the instance, rather than files of the test repository: the database of the instance keeps them, and only it. `KnowledgeDocuments` holds the operations on them, on the `DocumentStorePort` of `@open-qa-stack/domain`, which `@open-qa-stack/store` implements, and on the revisions of the configuration, which declare the sources:

```ts
import { KnowledgeDocuments } from "@open-qa-stack/engine";

const documents = new KnowledgeDocuments(instance.documents, instance.configuration);
await documents.upload("specs", [{ name: "quotes.md", bytes: content.length, content }]);
```

| Operation | What it does |
| --- | --- |
| `list(source)` | The documents of a source, without their texts, in the order of their names. |
| `read(source, name)` | A document, with its text. |
| `upload(source, files)` | Keeps the files of an upload as documents of the source, all of them or none: a document whose name the source already holds replaces it. |
| `remove(source, name)` | Removes a document of the source. |

Their rules:

- **A source takes documents once the revision in force declares it `stored`.** Any other identifier (no source, a source of another type, or documents of the repository) is refused with `UnknownDocumentSourceError`: a revision declares a source, then documents are uploaded to it. A document the source does not hold is refused with `UnknownDocumentError`.
- **An upload is checked whole before anything is kept**, by `readUpload` of `@open-qa-stack/domain`:
  - one document at least, and 20 at most;
  - each a Markdown file of 1,000,000 bytes at most (the largest file the tools of the agents read), in UTF-8 text;
  - each name given once, without a slash, a control character or a leading dot.

  An upload that breaks a rule is refused with `InvalidDocumentsError`, which holds every error, each at its document.
- **A run reads them from the state folder.** When its cartography starts, it writes the documents of each such source to `<stateDir>/documents/<id>/`, which it empties first, and the agents read that folder as a source of documents of the repository. The folder is a copy for the run: nothing reads it back, and the next run replaces it.

## Setting the test repository up

`RepositorySetup` makes a Playwright project of the test repository from the revision in force of the configuration, as `oqas --init` and the « Get started » of the console do. It takes the root of the repository, or none, and what tells the revision in force.

| Operation | What it does |
| --- | --- |
| `state()` | Whether the folder is a git repository (`none`, `empty` without a commit, `ready` with one) and whether it holds a `playwright.config.ts`. |
| `prepare()` | Writes the files of the project that are missing and keeps the others, and creates the folder of each application. In a folder that was no git repository, it runs `git init` and commits `oqas.json` with what it created (`SETUP_COMMIT`), signed `Open QA Stack <oqas@localhost>` when the machine has no git identity. It throws `NoRepositoryError` without a root. |

`START_ADVICE` is the sentence every presentation says when there is no configuration: start with `oqas --ui`, or write an `oqas.json`.

## The operations on the tests of the repository

`RepositoryTests` lists the Playwright tests of the test repository, whoever wrote them, as the database of the instance keeps them.

They are read from their files once, under the folder of the applications the revision in force names (`repository.appsDir`, `apps` by default), then kept with the text of each file (`TestCatalogStorePort`). They are read again:

- when the host starts;
- when a session ends, since it may have written tests, or left its branch checked out;
- when `TestSources` changes a test;
- when `TestReviews` validates one;
- by `RepositorySync`.

Each reading keeps each test that bears an identifier under that identifier.

```ts
import { RepositoryTests } from "@open-qa-stack/engine";

const tests = new RepositoryTests({ repository: repositoryRoot, configuration, identities: instance.tests, catalogs: instance.testCatalog });
const listed = await tests.list();
```

| Operation | What it does |
| --- | --- |
| `list()` | The tests of the repository, in the order of their paths, each with its title, its steps, its tags and what they say of it: its applications, level, domain, functionality, kind, case and data, by `testFacets` of `@open-qa-stack/domain`. None for a host without a repository, or before a revision is in force. |
| `listed()` | The same, with what keeps some files from being listed as they are. |
| `source(path)` | The text of a file of tests, as the tests were last read with it. |
| `refresh()` | Reads the tests from their files again, and keeps them in place of the earlier ones. |

[The API](../api/tests.md) says it in HTTP.

### Blocks

`RepositoryBlocks` gives the catalogue of the blocks of the test repository, as the database of the instance keeps it. A block is an exported function of the blocks folder of an application that returns its step. Each block comes with how it last ended.

The catalogue is read from the files once, then kept. It is read again when the host starts, when `ExecutionRecorder` keeps an execution (the run may have written blocks), and by `RepositorySync`. The TypeScript compiler reads the blocks, for their inputs, what they give back and their documentation comment; the files of tests and of journeys are read for what they import. The rules of the catalogue are `blockCatalog` of `@open-qa-stack/domain`.

```ts
import { RepositoryBlocks } from "@open-qa-stack/engine";

const blocks = new RepositoryBlocks({ repository: repositoryRoot, configuration: instance.configuration, executions: instance.executions, catalogs: instance.blockCatalog });
const { items, anomalies } = await blocks.catalog();
```

| Operation | What it does |
| --- | --- |
| `catalog()` | The blocks kept, in the order of their files, each with its application, its name, the title of its step, its inputs, its output, its description, the tests and journeys that import it, and its state; then what keeps some apart. Read from the files when none is kept yet. None for a host without a repository, or before a revision is in force. |
| `refresh()` | Reads the blocks from the files as they are now, and keeps them in place of the earlier catalogue. A host calls it, not a person. |

`RecordingBlocks` makes a block from a recording. `make(id, title)` writes it to the blocks folder of the application of the recording, commits that file alone to the branch the test repository is on, reads the catalogue again and gives the block from it. The text of the block is `recordingBlock` of `@open-qa-stack/domain`, and the rules that refuse it are described in [the browsers](../api/browsers.md#blocks).

### Bringing the database back in step

`RepositorySync` brings the database back in step with the test repository, for when they drifted apart. `sync()`:

- reads again the tests, those the designs wrote, and the catalogue of the blocks;
- keeps the runs `PastRuns` finds;
- gives the executions kept without their tests in steps what their report tells;
- says how many of each.

A person asks for it: `POST /api/repository/sync`, `oqas repository sync`, and the card of the test repository in the console.

### Tests to review

`DesignedTests` gives the tests the designs wrote, for a person to review, as the database of the instance keeps them (`ReviewCatalogStorePort`). Each comes with its scenario, its runs, the remarks of the agents that reviewed it, and the files its design wrote for it.

They are read once from the state of the designs, their plans and their branches, then kept. They are read again when the host starts, when a session ends, and by `RepositorySync`. `TestReviews` lists them with what a person decided of each, and takes a validated test into the working branch: no request reads the test repository, and only a decision writes in it.

[The API](../api/blocks.md) says it in HTTP.

## The operations on the executions of tests

`Executions` reads the executions of tests the instance keeps, from the store the host gives it. The operations on sessions keep the execution of the tests each session ran (see [the end of a session](#the-end-of-a-session)).

Each test is named by the path of its file and its titles, with the version it ran at:

- the commit of the test repository;
- the SHA-256 of its file;
- the SHA-256 of the test itself, without its comments or its layout, with whether the test was the same in the commit.

The store numbers the versions of each test by the latter, which `versions` reads for the tests of a file.

```ts
import { Executions } from "@open-qa-stack/engine";

const page = await new Executions(instance.executions).page({ limit: 25 });
```

| Operation | What it does |
| --- | --- |
| `page(query)` | A page of the executions, the latest first, each with what came of each of its tests: at most `limit`, after the execution `before` names, and, by `outcome`, only those where a test failed, or where none did. `next` names the last one when a page comes after it. |
| `get(id)` | One execution, with what came of each of its tests; `UnknownExecutionError` when the store keeps none under the identifier. |
| `ofFile(path)` | What came of the tests of a file in the latest 100 executions that ran them, the latest first, each with its execution. |

### Reading a test in steps

`TestReadings` reads a test in steps, from the latest execution that ran it or from the execution named, as the store kept it:

- `read(path, execution?)`;
- `capture(path, step, execution?)`;
- `trace(path, execution?)`: the archive that the latest attempt of the test that kept a trace wrote in the test repository. The reading says it has one with `traced`.

No report is read here. `ExecutionRecorder`, `PastRuns` and `RepositorySync` read the report of an execution once, as they keep it, with `readReport`: how each step ended, and each test in steps, with the captures the report holds written to files beside it.

Among the steps of the reading, the step of a block of the catalogue, as it stood then, is told by its title as `{ kind: "block", application, name }`, and the step that checks a relay as `{ kind: "relay", from, to }`.

### Launching tests

`Sessions` also launches tests of the repository as they are, with no agent to design them.

- `launch(request)` runs the files it names, or every test, against an environment the configuration declares, and keeps their execution with the origin `manual`.
- `launches()` tells the launch that runs and the last one that ended.

A launch takes the turn of the sessions. It is refused with `LaunchRefusedError` while a session or another launch runs, or while the host stops (which waits for it as for an execution). A session opened meanwhile waits until the launch ended.

The launch is made ready before it runs: a configuration that is missing or not valid, or an environment it does not declare, refuses it at once. Once ready, `LaunchRun` never fails: what the runner could not do, and a store that refuses the execution, end it with no execution, and say why. The launch that runs and the last one are kept in the memory of the process.

### The failure analyst

Once the execution of a launch is kept, the failure analyst of `@open-qa-stack/agents` (`analyseFailures`) reads the tests that failed in it, in one session under the limits of a task. Each failed test is given with:

- where and why it failed;
- what came of it in the 10 executions before (`HISTORY_LENGTH`);
- the text of its file;
- the screenshot of its failure, to a model that reads images.

For each test, the analyst gives a qualification (`probable_regression`, `flaky_test`, `missing_data`, `external_dependency` or `intended_change`), a confidence from 0 to 1, and its sources, kept with the execution. A test left without a reading is kept with why.

The readings change no verdict, and an analysis that fails leaves the launch as it ended. The tests read as `intended_change`, which no person has qualified otherwise since, are then brought up to date by a session of their own, opened behind the launch.

### Runs from before the instance

`PastRuns` takes into the store the runs the test repository ran before the instance kept its executions. `take()` keeps each folder `<stateDir>/runs/run-<date>/` whose report the store does not hold, the earliest first, dated by the start of its run, without a session or a version, and says how many. The API calls it when it starts.

[The API](../api/executions.md) says it in HTTP.

## The browsers of the instance

`SharedBrowsers` holds the browsers a person drives from the console. It works over the configuration in force, which declares the user interface of each application; the store of the recordings; and the environment that holds the credentials of the test accounts. One Chromium of the process holds every page, each in a context of its own; it starts with the first page.

| Operation | What it does |
| --- | --- |
| `open(application, environment)` | Opens a browser on the user interface of the application in the environment. |
| `list()` | The browsers open, the first opened first. |
| `follow(id, listener)` | Tells the follower each event of the browser (what rrweb records of its page, where it moved, the steps of its recording, its closing), starting from its page whole again. |
| `act(id, gesture)` | Does a gesture on the page with Playwright, and adds its step to the recording that runs. |
| `designate(id, generation, node)` | Tells how a test finds the element of a node, as the console designates what the agents are forbidden, without acting on it. |
| `context(id, element?)` | Tells what the agents are shown of a browser a session is asked from: its application and environment, where its page is, the element designated when there is one (as a test finds it), and what the page shows, as the accessibility tree the agents read. |
| `capture(id)` | A screenshot of what the page of a browser shows, a PNG image, with the password fields masked: the agents of a session asked from it see it when they read it again. |
| `startRecording(id)`, `stopRecording(id)` | Starts a recording, whose first step opens the page where it is; stops it and keeps it, with the Playwright trace of the page while it ran. |
| `close(id)`, `closeAll()` | Closes a browser, or every one as the process stops, keeping the recording that runs. |
| `recordings()`, `recording(id)`, `trace(id)` | The recordings kept, one with its steps, and its trace. |
| `markStep(id, number, mark?)` | Marks the value of a step of a recording kept (a secret a variable gives, or data the tests vary), or takes its mark away. |
| `replay(id, recording)` | Replays a recording on a browser of its application, step by step, by the locators of the elements, a secret read from its variable. Tells the steps done, until the first that cannot be done, with why. |
| `cutStep(id, number)` | Cuts a step out of a recording kept: those after it move up a number. Its only step is refused. |

The rules (what a gesture is, the code of a step, the steps merged, the marks of their values) are functions of the domain: `gestureOf`, `stepOf`, `withStep` and `markedSteps`. A refusal is `BrowsingRefusedError`, a browser not open `UnknownBrowserError`, a recording not kept `UnknownRecordingError`. The page itself, recorded by rrweb and driven by Playwright, is `SharedPage` of `@open-qa-stack/tools`.

[The API](../api/browsers.md) says it in HTTP.

## The operations on campaigns

`Campaigns` plans the campaigns of the instance and follows them. It works over the store of the campaigns, that of the executions, the tests of the repository, and what launches tests: the operations on sessions, whose turn a launch takes.

| Operation | What it does |
| --- | --- |
| `plan(plan)` | Keeps a campaign `planned`, under a new identifier, with no test. |
| `choose(id, tests)` | Chooses the tests of a planned campaign, in place of the earlier ones, each a test the repository lists; refused once it is no longer planned. |
| `list()` | Every campaign, the latest planned first. |
| `progress(id)` | The campaign, with what came of each of its tests. For a planned one, the tests chosen, none run. For the others, the verdict of each fixed test in the latest execution of the campaign that ran its file, or `not_run`. |
| `ready(id)` | Fixes the tests chosen and makes it `ready`; refused when it is not planned, or no test is chosen. |
| `launch(id)` | Launches the files of its tests against its environment, for the campaign; its first launch makes it `in_progress`. Refused when it is planned or closed. |
| `close(id)` | Makes a campaign in progress `closed`, for good. |

The rules (the changes a state allows, the order of the tests chosen, what came of each test) are functions of the domain: `campaignTransition`, `chosenTests` and `campaignResults`. A refusal is `CampaignRefusedError`, a campaign the store does not keep `UnknownCampaignError`.

[The API](../api/campaigns.md) says it in HTTP.

## Tests

The tests of the operations run the engine in a test repository made for each of them, with:

- a store kept in memory;
- a model server that answers as scripted, so no test calls a model;
- doubles of npm and Playwright.

The tests of several processes put two hosts on one store, whose clock the test holds, so that a silence lasts exactly as long as the test says. The writer of a session takes the wait before a retried write (`RetryWait`), the timers of the process by default: its test holds that wait too, and checks the delays asked, whatever the load of the machine.

`pnpm exec vitest run --project engine` runs them alone.
