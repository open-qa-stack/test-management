# The engine

The engine is the application core of Open QA Stack. `Run` is one run on a test repository: every step, in one place, whatever starts it. `Sessions` is [the operations on the sessions of an instance](#the-operations-on-sessions) — open one, speak to it, resume it once it ended, interrupt it, read them, follow one — which run each session with a `Run`, in the process that hosts them. `Configuration` is [the operations on the configuration of an instance](#the-operations-on-the-configuration) — read it, check a change, save one, take or write `oqas.json` — which keep its revisions in the database. The other operations — on the documents of the knowledge sources, the tests of the repository, the executions, the browsers of the instance and the campaigns — follow below. No rule of the product lives outside: [the `oqas` command](../../../apps/cli/docs/oqas-command.md) says the operations in a terminal, and [the API](../../../apps/api/docs/sessions.md) says them in HTTP, both on the database of the instance.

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

Each step starts only when the one before succeeded; once the prerequisites passed, the summary runs whatever the end of the others.

1. **Configuration.** The revision in force of the configuration is read through the `configuration` port — an instance that keeps none yet takes `oqas.json` at the root of the test repository as its first —; it is validated against the environment, the environment to run against is chosen, and the test charter is resolved.
2. **Prerequisites.** The folder is the root of a git repository with a commit, the model server answers its list of models with the key — one that does not answer, or refuses the key, is told with the variable of the key and never its value; a model of GitHub Copilot has no server of its own to ask, and its session tells whether it answers —, `npm` can be run, and the repository is a Playwright project. The role each database of the environment is connected with is read too, once: one that can reach its server stops nothing, but the journal says that the agents are given no free query on that database, naming it, its applications and the role to declare, and no session of the run is given the tool that runs one.
3. **Reception.** In a run given a `reception` — where the tests the instance keeps are read — and a brief, the receptionist of `@open-qa-stack/agents` reads the brief first. It answers a question itself, from the tests it finds and reads, and the run then goes to its summary with nothing mapped or designed: its state says it `answered`, and it ends as `passed`. When tests are asked for, it chooses the levels of the pyramid they belong to among those of the configuration, and the run goes on with the design of those levels alone. A receptionist that fails or reaches a limit stops the run as `interrupted`. A session's run is given the catalogue of its host; a run without one, or without a brief, skips this step.
4. **Cartography.** The documents of the sources the instance keeps are written to the state folder, where the agents read them; then the sources without an up-to-date card are mapped, then consolidated into the knowledge base, by the cartographer of `@open-qa-stack/agents`.
5. **Reference.** With `design.reference`, the tests the repository already has run before the design: those that pass must pass after it. A person may skip the step, before it starts or while it runs; the last verdict the instance keeps of each test then tells whether it passed before.
6. **Design.** The dependencies of the test repository are installed, then the tests are designed in passes on a new local branch, by the designer of `@open-qa-stack/agents`, each test checked against the charter and run against the application before it is kept. A run given the `branch` of an earlier one goes on with it instead: the design checks it out, reads the tests it holds as those of the repository, and commits its own on it.
7. **Execution.** The tests designed run together, with those the repository already had, and the harness pronounces a verdict per test. A test designed that passed alone and fails in the suite, or a test the repository had that passed before the run and fails after its tests, is repaired by the designer, and the suite runs again, as long as each repair leaves fewer tests failing.
8. **Summary.** The messages no agent received are told, the runtime of the agents is closed, and the state of the run is written.

[The page of the command](../../../apps/cli/docs/oqas-command.md#steps) says what each step does for the person who asks for the tests.

`run()` resolves with the code the run ends with, one of the `ExitCode` of `@open-qa-stack/domain`: `passed` (0), `failed` (1), `unsettled` (2), `configuration` (3), `prerequisite` (4) or `interrupted` (5). A step that stops on an unexpected error is told in the journal and ends the run with `interrupted`. `run()` rejects only when a port does: the journal refuses an entry outside a step, or the state cannot be written.

## What stays in the test repository

The test repository is a folder the engine works in, in every host: the branch of the design and its commits, the test files, the cards and the knowledge base, the design state and the traces of the agents under the state folder, and the result of the run of the tests. A host gives the engine a folder that is the root of a git repository; it does not abstract the file system. Nothing is pushed, and the git configuration of the repository is left as it is.

## Ports

A port is what differs from a host to another. The engine declares it; the host gives its adapter in the options of the run.

| Option | Port | What the engine does with it |
| --- | --- | --- |
| `configuration` | `ConfigurationSource` | Gives the revision in force of the configuration, `current()`; a first file that is not valid, or no configuration at all, stops the run with `configuration` (3), its errors in the journal. A variable the configuration names that is not set where the instance runs is told as `[CONFIG-VARIABLE]`: which variable, what the configuration reads it as — the key of an API, a credential of an account, the connection string of a source, the key of the model — and what to do. |
| `journal` | `JournalOutput` | Tells what the run does, an entry at a time, and has the journal kept once the prerequisites passed. |
| `follow` | `(line: TraceLine) => void`, optional | Shows each line of the trace of the agents as it is written. |
| `watch` | `PageWatcher` of `@open-qa-stack/tools`, optional | Records the pages the agents drive, as a person who follows the run sees them. |
| `openInbox` | `(run: RunReference) => Inbox` | Gives the agents what a person says while the run is going. |
| `questionWaitMs` | `number` | How long the agents wait for the person to answer a question before the arbiter answers in their place; the arbiter answers at once when left out. A session whose person asked to be questioned is run with ten minutes. |
| `documents` | `DocumentStorePort` of `@open-qa-stack/domain` | Gives the documents of the knowledge sources the instance keeps, which the cartography writes to the state folder first. |
| `memory` | `MemoryStorePort` of `@open-qa-stack/domain` | Keeps the [memories of the agents](../../agents/docs/cartographer.md#memory), which they recall and add to. |
| `lessons` | `readonly Lesson[]` of `@open-qa-stack/domain`, optional | The lessons the people of the project gave the agents, each given to the agent it is for. |
| `dataRecords` | `DataRecordStorePort` of `@open-qa-stack/domain`, optional | Keeps, from a run to the next, the records the agents called an API on, with the tests that rely on them: the [ledger of the records](../../agents/docs/designer.md#the-ledger-of-the-records). |
| `domainSettings` | `readonly DomainSetting[]` of `@open-qa-stack/domain`, optional | What a person set of the domains of the knowledge, which the design follows. |
| `sharedBrowser` | `SharedBrowserReader` of `@open-qa-stack/domain`, optional | Reads again, as it is now, the browser of the instance the session was asked from. |
| `store` | `RunStore` | Writes the state of the run at its end. |
| `lastVerdicts` | `() => Promise<readonly LastVerdict[]>`, optional | What came of each test the last time the instance ran it: without the step of reference, it tells whether a test the repository had passed before the run. |
| `openRuntime` | `(config: ResolvedConfig) => Promise<OpenRuntime>` | Opens the runtime of the agents when the first step that calls the model starts, and closes it in the summary. |
| `runner` | `CommandRunner` of `@open-qa-stack/domain`, optional | Runs `npm` and the tests. |
| `sqlClient` | `(connectionString: string) => SqlClient` of `@open-qa-stack/tools`, optional | Reads the role each database is connected with, in the prerequisites; PostgreSQL by default. |
| `now` | `() => Date`, optional | Dates the run, its entries and its steps, and counts the guardrail of the autonomy. |
| `stop` | `AbortSignal`, optional | Asks the run to stop, when its host aborts it: see [stopping a run](#stopping-a-run). |
| `skips` | `StepSkips`, optional | The steps a person skips while the run goes on: the step of reference. |

One host plugs a run into these ports, [the operations on sessions](#the-operations-on-sessions), for every presentation — a terminal and a server alike:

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

What a run says is the same in every host, and is declared in `@open-qa-stack/domain`, under `src/run/`, where whoever reads a run finds it without depending on the engine: `RunEntry` and its steps, `TraceLine` with its phases and its events, `RunState` and `ExitCode`, `PersonMessage`, and the folders of the state folder the agents and the tests write to — `RUNS_FOLDER`, `TRACES_FOLDER`. The engine declares its ports and none of these.

A `RunReference` names a run for a port: its identifier, `oqas-` and the date it started at, and the state folder of the test repository as the configuration names it, for a host that keeps a run beside the tests.

### `JournalOutput`

```ts
interface JournalOutput {
  location(run: RunReference): string;
  keep(run: RunReference, earlier: readonly RunEntry[]): void;
  entry(entry: RunEntry): void;
}
```

`entry` receives each entry as it is written: when, the step, whether it starts or ends the step, informs or tells an error, the message, and for the end of a step how long it took and how many requests it sent to the model; the end of the configuration also gives the `scope` of the run: the environment it targets, the identifiers of the applications the configuration declares, and the levels of the pyramid of tests its design is asked for. `entryLine` writes an entry as the line a person reads, the same in every host. The engine masks every value the configuration declares as a secret before an entry leaves it.

`keep` is called once, when the prerequisites passed: a run the configuration or the prerequisites stop keeps no journal. It is given the entries written so far, to be kept before those to come. The entries of the configuration were written before the secrets were known; `keep` gives them masked, so that the journal kept holds none. `location` names the journal kept, and the state of the run holds that name under `journal`.

An output that throws stops the step under way, which the journal then tells if it still can.

### `Inbox`

```ts
interface Inbox {
  pending(): readonly PersonMessage[];
  heard(): readonly PersonMessage[];
  delivered(through: number): void;
}
```

The inbox of a run is the `Inbox` of `@open-qa-stack/agents`, which the sessions that lead a step read: `pending` gives the messages no session received yet, numbered from 1 in the order they were sent, `delivered` marks them as received, and `heard` gives those received since the run started, which later sessions are recalled. Reading waits for nothing: an inbox reads what it holds and returns, which is why a host that takes the messages from elsewhere — a database — fetches them on its own and drops them in. The summary tells each message still pending, which no agent received.

`openInbox` is called once per run, after the configuration.

### `RunStore`

```ts
interface RunStore {
  write(run: RunReference, state: RunState): Promise<void>;
}
```

`write` is called once, in the summary, with the `RunState` of the run: what it targeted, each step with its duration and its requests to the model, what the cartography and the design produced, the verdict of each test, and the step a limit stopped when one did. A store that cannot write rejects, and `run()` rejects with it. A run a limit stopped is not resumed: what it produced stays in the test repository, and the next run maps only the sources without an up-to-date card. A next run on the same branch, such as the next turn of its session, goes on with the design the limit stopped: the scenarios its accepted plan left without a test are written without planning again; a run on a branch of its own designs anew.

## The language of the person

The runtime of the agents is wrapped in a `SpokenRuntime`, so that every session of a run, those of the cartography, of the design and of the reviews alike, ends its instructions with `languageRule` of `@open-qa-stack/agents` for the `language` of the configuration, English by default: what an agent says to the person, the reasons it gives and the findings it reports are written in it. The instructions themselves, and the messages of the harness to the agents, stay in English.

## The scope of a run

A run may be given a scope, as a session keeps it: some applications, some domains of the knowledge, some levels. The configuration is kept to it first, by `scopedConfig` of the domain: the run works on the applications and the levels it names alone, as if the configuration declared no other, and stops at its configuration on an application or a level the configuration does not declare. Its domains go to the design: the knowledge base the agent that plans is told holds those alone, and the plan may only cite them; a domain the knowledge does not have designs nothing, and says which. The journal tells the scope at the end of the configuration.

## Stopping a run

A host stops a run by aborting the `AbortSignal` it gave as `stop`. Nothing is killed: the run stops itself, where it already holds its guards.

- The runtime of the agents is wrapped in a `StoppableRuntime`, next to the guardrail of the autonomy and the count of the requests. Once the stop is asked, it opens no session, and the turn under way of every session ends at once on a `RunStoppedError` — in the middle of a call to the model, which no one waits for.
- The step that led the session stops on that refusal, and the journal tells it: `The cartography stopped: the run was asked to stop.`
- No other step of the chain starts — the cartography, the design, the execution — and the one that would have started tells so. What runs outside the agents and is under way, an installation or the tests, goes to its end first.
- The summary closes the run as it closes any other: the runtime is closed, the state is written, and `run()` resolves with `interrupted` (5).

## What a host of a run provides

To run the engine, a host:

1. Gives it a test repository as a folder, the root of a git repository with a commit, and the environment variables the configuration names: an environment, or what reads it as each run starts, such as `Secrets`.
2. Implements `JournalOutput`, to show the entries to whoever follows the run and to keep them; `RunStore`, to keep the state of each run; and `Inbox`, to hand the agents what a person says while the run is going.
3. Takes the lines of the trace of the agents with `follow`, to show them at work.
4. Opens the runtime of the agents: `liveRuntime` opens it on the model of the configuration, through a gateway of its own for a provider key, with the GitHub account of the machine for a model of GitHub Copilot, and is what every host uses unless it brings another `AgentRuntime`.
5. Turns the end of `run()` into what it reports: the operations on sessions end a session with the result read from the state the run wrote, and interrupt a session whose run wrote none, or was asked to stop.

A host must also expect that `keep` is never called for a run the configuration or the prerequisites stopped: a host that waits for it to tell the entries tells those it holds when `run()` returns.

A host holds no step of a run. It imports `@open-qa-stack/engine`; the engine imports no host.

## The operations and their clients

The operations of the engine are listed in `OPERATIONS` of `@open-qa-stack/domain`, by the class that holds them: the contract every client fulfils. A person reaches each one in three clients — the console, through the API; the command; the conversation — and each client says, in a test of parity typed on that list, how it offers each operation, or why it does not yet:

| Client | Its test of parity | What the test checks |
|---|---|---|
| The API, and the console through it | `apps/api/test/operation-parity.test.ts`, `apps/web/test/operation-parity.test.ts` | The route answers, not as a route the framework does not know; the client of the console has the method, and a screen calls it. |
| The command | `apps/cli/test/operation-parity.test.ts` | The arguments are ones the command takes. |
| The conversation | the same file | The command after a slash is one of the conversation. |

An operation added to the list does not compile in these tests until each client says how it offers it, or names it missing with why; the count of the operations missing in a client only goes down. The operations that show a page live and act on it, `SCREEN_OPERATIONS`, need a screen: the command and the conversation say why they do not offer them, which is no gap. The engine checks the other way: `packages/engine/test/operations.test.ts` refuses a class it exports that it does not name, and a public method of its classes that is neither in the list nor in `HOST_METHODS`, the methods a host calls as it starts or stops, with why each is one.

## The operations on sessions

`Sessions` is what an instance does with its sessions, with no HTTP, no terminal and no SQL in it. A presentation calls these operations and adds nothing to them: [the API](../../../apps/api/docs/sessions.md) in HTTP, [the `oqas` command](../../../apps/cli/docs/oqas-command.md) in a terminal.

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
| `start()` | Starts hosting: reads the revision in force, taking `oqas.json` as the first on an instance that keeps none, saves the project it names to the store, interrupts the sessions a process that died left `running`, takes over those it left waiting when the host stays, starts the first, and beats from then on. Done once; one that failed is done again when a session is next opened. |
| `stop(withinMs)` | Stops hosting: no other session starts, the one that runs is asked to stop, and its end is awaited for the time given. Resolves with `false` when it did not end in time: the execution is then left to end by itself, and gives up what the store, which its host closes, no longer takes. The beats end, and those the process gave are withdrawn: what it still hosts reads as left at once. No timer outlives it. |
| `open(opening)` | Asks the store for the session, then starts it at once when none runs: it is returned `running`, or `queued` when it waits its turn. An opening asked from a browser of the instance (`browser`) asks its request followed by the page, the element designated and what the page shows, as `browserBrief` of the domain writes it from `SharedBrowsers.context` of the host, and works in the environment of the browser unless it names another; the session keeps the identifier of the browser, which its agents read again as they work, with `context` of the host; `UnknownBrowserError` when the host has no such browser open. An opening that names a recording (`recording`) asks its request followed by the navigation, as `navigationBrief` of the domain writes it, from the store of the recordings of the host; `UnknownRecordingError` when it keeps none under that identifier. Raises `NoRepositoryError` on a host without a test repository. |
| `say(id, message)` | Has the store take the message, which numbers it and tells it in the thread, then drops it in the inbox of the execution of the session when it runs here. |
| `resume(id, message)` | Has the store resume a session that ended for a new turn on what the person says, then starts it at once when none runs, as `open` does: it is returned `running`, or `queued`. Raises `SessionStateError` for a session that goes on, which takes a message instead, and `NoRepositoryError` on a host without a test repository. |
| `interrupt(id)` | Asks a session that runs here to stop; interrupts at once one that waits; leaves in the store the interruption of one another process runs. |
| `pause(id, paused)` | Has the store keep that a person holds the agents of a session that goes on, or no longer does, and holds or releases them at once when it runs here: they finish the action under way and wait before the next one. |
| `skip(id, step)` | Has the store keep that a person skips a step of a session that goes on, the step of reference, and skips it at once when it runs here: the run stops the step while it runs, or leaves it out when it comes. |
| `remap(source?)` | Maps the knowledge again: drops the card of the source named, or of every source of the first environment, with the domains it found, then opens a session of purpose `map`; unless one waits or runs already, which it says, dropping nothing. A source the configuration does not declare is told so. Raises `NoRepositoryError` on a host without a test repository. |
| `project()` | The project: named after the test repository, with the applications of the revision in force of the configuration, so that a change saved names them at once; for a host without a test repository, as the store keeps it. |
| `sessions()`, `session(id)` | Read what the store keeps. |
| `thread(id)` | Reads the events of a session so far. |
| `events(id, after)` | Gives the events of a session to follow, from a rank on, to its end. |

A session that does not exist raises `UnknownSessionError`, and one that ended refuses a message or an interruption with `SessionEndedError`: the errors of `@open-qa-stack/domain`, which a presentation words for its client.

### The turns of a session

A session is worked on in turns: the first on what opened it, and one more each time a person resumes it once it ended. The run of a turn that resumes a session is asked what the person says now, after what its agents need of the turns before — what was asked first and since, the messages that reached an agent, what the receptionist answered, the verdicts of the last turn that completed — and is given the branch the tests of those turns are on, which it goes on with: its design reads them as the tests of the repository, sets aside what they already cover, and commits its own tests beside them. A message no agent received in a turn before is handed to the agents of this one, as any message the session holds. The result of the session is that of its last turn, which the completion of the turn tells in the thread.

### In the process that hosts

Whoever hosts the operations calls the engine directly, as an asynchronous function, in its own process. There is no separate process that executes and no queue between processes. The store keeps the truth — the sessions, their events, the messages — and three small things live in the memory of the process.

**The registry of the running executions.** `RunningExecutions` holds one entry per session that runs in the process, which is how an operation that names a session finds its execution again. An entry holds three things: the `inbox` the agents read at each of their steps, the `Inbox` of the run; a `stop`, an `AbortController` whose signal the run was given; and `ended`, the promise of the execution, which settles once the session has its end written and never rejects. The registry decides nothing and keeps no state of a session: an execution is added before its first step and removed after its last.

**The line of the sessions that wait.** One session runs at a time in a process: two runs in the same test repository would write on each other's branch. `WaitingSessions` is the order they are started in, the order they were asked for. When an execution ends, the next session starts.

**The notifications of the events.** `EventNotifications` wakes whoever follows a session this process hosts, once the store took what the session gained. Nothing listens to the database.

### Several processes on one store

Several processes may reach the same store: a server, and commands in terminals. The registry of one is out of reach of the others, so **the store is where they meet**, and three rules keep them out of each other's way.

**A process hosts the sessions it opened, and no other.** `Sessions` names itself when it is made, `host-` and a random identifier, and the store keeps that name on each session it asks for and starts. Only `start()` and `open()` make a process a host. One that calls neither — it reads, says, interrupts, follows — hosts nothing, beats on nothing, and never touches a session but the one it is asked about.

**A host beats.** Every `beatMs`, a second by default, a host:

1. tells the store it is alive: each session it hosts that goes on bears the date of the beat;
2. sees to what a dead host left: the sessions whose host has not beaten for `silentAfterMs`, 15 seconds by default, are interrupted when they ran, and taken over — lined up here, then run — when they waited and this host is one that stays (`takesOver`). A host that runs the session it opens and leaves, such as `oqas --brief`, takes none over: they wait for a host that stays;
3. reads the messages each session it runs was sent, and drops them in the inbox of its execution, which takes a message once;
4. reads the interruptions asked for its sessions, and aborts the `stop` of each.

A beat is a handful of short statements. One the store does not answer is reported once and made again at the next.

**What crosses processes goes through the store, and is read at the next beat.**

| From another process | What the store keeps | When the host acts |
| --- | --- | --- |
| `say(id, message)` | The message, numbered and told in the thread, pending. | At its next beat: within `beatMs`, the message is in the inbox, and the agent at work finds it at its next step. |
| `interrupt(id)` of a session that runs | The date the interruption was asked, on the session. | At its next beat: within `beatMs`, the run is asked to stop, and the session is told interrupted once it did. |
| `pause(id, paused)` | The date the pause was asked, on the session, or none. | At its next beat: within `beatMs`, the agents hold before their next action, or act again; a session that waits starts held. A question asked of a person releases them while it waits for its answer. |
| `interrupt(id)` of a session that waits, or whose host is silent | The session, interrupted at once. | Its host finds it ended when its turn comes, and passes over it. |
| `events(id, after)` | Nothing. | The follower reads the store again every `followMs`, half a second by default, until the session ended. |

The paces are a `SessionsPace`, which a host gives as `pace`; `DEFAULT_PACE` is the one above. The silence that tells a death is long against the beat on purpose: a host that is only slow — a machine under load, a write that waits for another process — is never taken for dead. What these rules do not do: they do not keep two hosts from running a session each in the same test repository at the same time, which a person who starts a second host on a repository takes on.

### How a message travels

1. `say` has the store take the message: the store numbers it, keeps it as pending, and appends the `user_message` event that tells it.
2. The registry is asked for the execution of the session. When there is one, the message is dropped in its inbox, where the agent at work finds it at its next step; whoever follows the session is woken.
3. When there is none, the session waits, or another process runs it: the message stays pending in the store. An execution reads the pending messages of its session when it starts, and its host reads them again at each beat.
4. The run hands the message to an agent, and the trace line that tells so becomes the command of the store that marks it delivered, which appends `message_delivered`.

A message may reach the inbox more than once — dropped by `say`, it is also among those the store keeps until an agent received it — and enters it once, by its number.

### How an event travels

1. The run writes an entry of its journal or a line of the trace of its agents.
2. `RunThread` of `@open-qa-stack/domain` turns it into the events of the session, as it does for every host.
3. `SessionWriter` writes them to the store, in the order they were told, one write at a time; what is told meanwhile goes together in the next write. A write that fails is made again, after a delay that doubles up to a bound, until the store takes it.
4. Once the store took a write, the session is notified in memory, and each `SessionEventStream` subscribed to it in this process reads the store from the last event it told. A stream on a session another process hosts is notified by no one, and reads the store again at the pace of its process.

`events(id, after)` gives a `SessionEventStream`: `subscribe` tells the listener the events the store holds after the rank, then each new one as the session is notified, and ends after the event that tells the session ended — at once when that event is at or before the rank. The function `subscribe` returns stops following; a stream that ended or failed releases itself.

### The screen of the agents

`screen(id, listener)` tells the person who follows a session what its agents see: the browser tools of each application record its page with rrweb as they open it, and `AgentScreens` hands each event to the listeners of the session, in the memory of the process, as it comes — nothing is written to the store. A listener that comes while a page is open has it recorded whole again first. A session that waits its turn tells nothing until it runs, and one that ended tells `{ kind: "ended" }` at once; one another process hosts tells nothing, since its pages are in that process; the end of the run tells it to each listener, which then hears nothing more. The function `screen` returns stops following.

`designate(id, application, generation, node)` tells how a test finds an element of the page of an application the agents drive, by the node rrweb gave it in a generation of that page, without acting on it, so that a person comments on it: it is refused when the agents have no page of that application open in this process, when the page changed since that generation, and when the element is no longer on it.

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
| The store ended the session under its execution — its host went silent for longer than the pace allows, and another took it for dead. | The execution is told to stop, and writes nothing more. |

A process that is killed leaves its session `running` in the store, and beats no more: once its silence lasted, the next host to beat interrupts the session, and an interruption asked meanwhile does so at once.

### The knowledge mapped as it is added

A host that maps the knowledge opens a session of purpose `map` once it started, and once it recorded a revision of the configuration, when a source the cartography reads — a knowledge source but logs, the interface of an application — has no card yet in the test repository, or no knowledge base puts the cards together; unless such a session waits or runs already. The session maps the first environment the configuration declares: its run is that of a session that tests, ended once the knowledge base is written, with no brief and no design, and its result is `passed` with no test. A card or a knowledge base that is there is kept: whether it is up to date is the cartography's to tell, at the next session. What keeps the host from asking — a store that does not answer — is logged, and the next revision or start tries again. A revision another process recorded is seen at the next start.

### Hosting the operations

A host gives `Sessions` a `SessionsHost`:

| Field | What the host provides |
| --- | --- |
| `store` | The `SessionStorePort` of `@open-qa-stack/domain`: where the sessions are kept. `@open-qa-stack/store` implements it on the database of the instance, a SQLite file or a PostgreSQL server. |
| `configuration` | The [`Configuration`](#the-operations-on-the-configuration) of the instance, on the same test repository: the runs and the host read the revision in force through it. |
| `documents` | The `DocumentStorePort` of `@open-qa-stack/domain`: where the documents of the knowledge sources the instance keeps are, which the runs write to the state folder. |
| `memory` | The `MemoryStorePort` of `@open-qa-stack/domain`: where the [memories of the agents](../../agents/docs/cartographer.md#memory) are kept, which the agents of every run recall and add to. |
| `domainSettings` | The `DomainSettingStorePort` of `@open-qa-stack/domain`: what a person set of the domains of the knowledge, which the sessions follow. |
| `lessons` | The `LessonStorePort` of `@open-qa-stack/domain`, to `list` the lessons the people of the project gave the agents, which each run reads as it starts. |
| `dataRecords`, optional | The `DataRecordStorePort` of `@open-qa-stack/domain`: the records the agents call an API on, which each run reads as it designs and keeps. |
| `executions` | The `ExecutionStorePort` of `@open-qa-stack/domain`: where the execution of the tests each session or launch ran is kept. |
| `blockCatalog`, optional | The store of the catalogue of the blocks, read again each time an execution is kept. |
| `testCatalog`, optional | The store of the catalogue of the tests, and what keeps the tests under their identifiers: the tests are read again once a session ended. |
| `reviewCatalog`, optional | The store of the tests the designs wrote, read again once a session ended. |
| `recordings`, optional | The store of the navigations recorded, which a session may start from. |
| `browsers`, optional | The browsers of the instance a session may be asked from: `context` and `capture` of `SharedBrowsers`. |
| `repository` | The absolute path of the test repository the sessions run in, a folder that holds `oqas.json`; `undefined` for a host that only serves what the store keeps. |
| `takesOver` | Whether the host stays to run whatever waits, as a server does, and so takes over the sessions that wait for a host that died; `false` for a host that runs the session it opens and leaves. |
| `mapsKnowledge`, optional | Whether the host [maps the knowledge that waits](#the-knowledge-mapped-as-it-is-added), as a server and the conversation do; `false` by default, for a command that runs the session it opens and leaves. |
| `env` | The environment of the runs: the variables the configuration of the repository names — the key of the model, the test accounts —, or an `EnvironmentSource` read again as each run starts. |
| `logger` | A `SessionsLogger`: where a session that starts, one that is over and what goes wrong around them are reported. |
| `openRuntime`, optional | Opens the runtime of the agents of a run; `liveRuntime` on the model of the configuration by default. |
| `runner`, optional | The `CommandRunner` that runs npm and the tests; the machine, in the test repository, by default. |
| `now`, optional | The clock of the runs; that of the machine by default. |
| `writerPace`, optional | How a write the store failed to take is made again: 250 milliseconds at first, 10 seconds at most, by default. |
| `pace`, optional | The paces of the process among the others that reach the store: `DEFAULT_PACE` by default. |

A host calls `start()` when it starts, or lets `open()` do it: the revision in force is read, a first file that is not valid left to the runs to report, and the project the store keeps is named after the test repository, with the applications of the revision in force. It calls `stop(withinMs)` before it closes its store. The two presentations: [the API](../../../apps/api/docs/sessions.md) starts with its server and stays; [`oqas --brief`](../../../apps/cli/docs/oqas-command.md) hosts the session it opens. Both are given the stores of the sessions, of the configuration, of the documents, of the memories of the agents and of the executions by `InstanceDatabase` of [`@open-qa-stack/store`](../../store/docs/database.md#the-database-of-an-instance-assembled), which assembles the database of an instance once for every process.

## The operations on the configuration

The configuration of an instance lives in its database, as revisions: each holds the whole document, as `oqas.json` holds it, its date, its origin and the digest of the file that holds it. The revision in force is the last. The database is its one source: `oqas.json` is a copy, kept with the tests in git or given to the continuous integration, which is read to give an instance its first revision or when a person asks for it, and written when a person asks for it. `Configuration` holds these operations, on the `ConfigurationStorePort` of `@open-qa-stack/domain`, which `@open-qa-stack/store` implements:

```ts
import { Configuration } from "@open-qa-stack/engine";

const configuration = new Configuration(instance.configuration, "/srv/tests");
const { revision, file } = await configuration.view();
```

| Operation | What it does |
| --- | --- |
| `view()` | The revision in force, and how `oqas.json` stands to it: `in_step` when it holds it, `changed` when it differs, `missing`. Nothing is written. |
| `revisions()` | Every revision without its document, the latest first. |
| `check(document)` | Every error the schema of `oqas.json` and its rules find in a configuration, each where it is, without anything recorded. |
| `current()` | The revision in force; an instance that keeps none takes `oqas.json` as its first, of origin `file`. `inForce()` gives it the same way, and `undefined` where there is none to take. |
| `synchronise()` | Takes `oqas.json` as the revision in force when it differs from it: a revision of origin `file`. A file that cannot be read leaves the revision in force as it is. |
| `save(document, basedOn, origin)` | A change made in the console, or by a command such as `oqas model set`: a revision of origin `console`, or `command` when the command says so. No file is written. |
| `restore()` | Writes the revision in force to `oqas.json`, over what it holds. The revision in force does not change. |

Their rules:

- **When the file is read.** When the instance keeps no revision yet, as a first launch or the continuous integration finds it; and when a person asks for it, with `synchronise()`. Otherwise never: a file changed in an editor is taken by `oqas config import`, or from the console.
- **A file that is not valid** is refused with `InvalidConfigurationError`, which holds every error found: the revision in force stays as it is, and a run that has none stops on the errors.
- **A change saved** is validated first, and refused with `InvalidConfigurationError` when it is not valid. It is made from the revision in force, whose number it names: one made from a revision another replaced since is refused with `StaleRevisionError`.
- **The file written** is the document in the order the schema declares its keys, indented by two spaces: the same document is always the same text, and the diff of the file shows what changed. A file that holds the revision in force is `in_step`, whatever the layout of the file it was taken from.
- **Validation is that of the file**: the schema of `oqas.json` and the rules that span the document, the environment left out. Whether a variable the configuration names is set is told by the run, on the machine that runs it. A revision holds no secret, as the file holds none: only the names of the variables.
- **A host without a test repository** keeps its configuration all the same, and has no file: `restore` raises `NoRepositoryError`. With neither a revision nor a file, `current`, `synchronise` and `restore` raise `NoConfigurationError`.

`CharterRules.list()` gives the rules of the default test charter, each with its identifier, its statement, its rationale and its source: what a team reads before it sets one aside or adds one of its own, under `charter` of the configuration.

`AgentPrompts.list()` gives the prompt of each agent as the code writes it, with its variables and the SHA-256 of its text: what a team reads before it writes a prompt of its own in its place, under `agents` of the configuration, and what tells it the prompt it replaced has changed since. The runs follow what the team asks of an agent through `TeamRuntime`: a prompt of the team is written with the values of the variables the session gives, in place of the prompt of the agent its instructions start with, and the instructions of the team end them.

### Testing the connection to the model

`ModelConnection` tests a connection to the model before anything is saved, so that a person sees whether it answers and chooses the model in what it offers. `check(model, key)` takes the section `model` as it is drafted, with the key the person typed and did not save yet, and answers a `ModelConnectionCheck`: for a model of GitHub Copilot, what the GitHub account of the machine answers (`checkGitHubAccount` of the harness); for a provider key, `key-missing` without asking the server when no key was typed and the variable that holds it has no value in the environment it was given, and what the server answers otherwise (`checkProviderModels`).

### The values of the variables

`Secrets` holds the operations on the values of the variables the configuration names — the key of the model, the connection strings, the accounts of the tests. Whatever asks for them — the console, a command, the conversation — calls these, and holds no rule of its own:

- `list()` gives each variable the configuration in force names, once, with what it holds and where its value comes from: the environment of the process, a value saved, or none.
- `save(name, value)` saves the value of one of them in place of the one saved. It raises `UnknownSecretError` for a variable the configuration does not name, `SecretRefusedError` for an empty value or a variable the environment of the process sets, which wins, and `NoRepositoryError` on a host without a test repository.
- `current()` gives the environment the runs read: that of the process, completed with the values saved. `Secrets` is an `EnvironmentSource`: a host gives it to the operations on sessions and to `ModelConnection` in place of an environment, and they read it as each run, each test, starts, so that a value saved by another process is read by the next one.

The values are kept by a `SecretStore`: `FileSecretStore` keeps them in `secrets/values.json` of the state folder of the test repository, a file only its owner reads, in a folder whose own `.gitignore` leaves it out of git, whatever the `.gitignore` of the repository says. No operation gives a value back. The [route of the API](../../../apps/api/docs/configuration.md#testing-the-connection-to-the-model) lists the states.

## Testing a knowledge source

`KnowledgeSources` tests that a knowledge source answers before anything is saved or indexed, so that a person corrects a path, an address or a connection string as they declare it. `check(source, typed)` takes the source as it is drafted, with the connection string the person typed for a database and did not save yet, and reads it as the cartography reads it first (`knowledgeInventory` of the tools): it answers `ok` with the number of items the source holds, `failed` with why, or `unchecked` for logs, read while a session runs. The documents the instance keeps are counted in its store. Nothing calls the model, nothing is written, and a host without a test repository tests no source read in one. The [route of the API](../../../apps/api/docs/knowledge.md#testing-a-source) and `oqas knowledge check` call it.

## Where the cartography stands

`KnowledgeMapping.state()` tells where the cartography of the knowledge stands, by the configuration in force: each source the cartography reads in the first environment, `mapped` or `truncated` by its card, `mapping` while a session of purpose `map` runs, `waiting` otherwise; and the knowledge base, when one is written. A card or a knowledge base that cannot be read is none. The [route of the API](../../../apps/api/docs/knowledge.md#where-the-cartography-stands), the screen of the knowledge of the console and `oqas knowledge mapping` call it.

## The operations on documents

A knowledge source of `type` `document` declared `"stored": true` holds documents uploaded to the instance rather than files of the test repository: its database keeps them, and only it. `KnowledgeDocuments` holds the operations on them, on the `DocumentStorePort` of `@open-qa-stack/domain`, which `@open-qa-stack/store` implements, and on the revisions of the configuration, which declare the sources:

```ts
import { KnowledgeDocuments } from "@open-qa-stack/engine";

const documents = new KnowledgeDocuments(instance.documents, instance.configuration);
await documents.upload("specs", [{ name: "quotes.md", bytes: content.length, content }]);
```

| Operation | What it does |
| --- | --- |
| `list(source)` | The documents of a source, without their texts, in the order of their names. |
| `read(source, name)` | A document, with its text. |
| `upload(source, files)` | Keeps the files of an upload as documents of the source, all of them or none: a document of a name the source holds replaces it. |
| `remove(source, name)` | Removes a document of the source. |

Their rules:

- **A source takes documents once the revision in force declares it `stored`.** Any other identifier — no source, or one of another type, or documents of the repository — is refused with `UnknownDocumentSourceError`: a revision declares a source, then documents are uploaded to it. A document the source does not hold is refused with `UnknownDocumentError`.
- **An upload is checked whole before anything is kept**, by `readUpload` of `@open-qa-stack/domain`: one document at least and 20 at most, each a Markdown file of 1,000,000 bytes at most — the largest file the tools of the agents read — text in UTF-8, its name given once, without a slash, a control character or a leading dot. An upload that breaks a rule is refused with `InvalidDocumentsError`, which holds every error, each at its document.
- **A run reads them from the state folder.** When its cartography starts, it writes the documents of each such source to `<stateDir>/documents/<id>/`, which it empties first, and the agents read that folder as a source of documents of the repository. The folder is a copy for the run: nothing reads it back, and the next run replaces it.

## Setting the test repository up

`RepositorySetup` makes a Playwright project of the test repository from the revision in force of the configuration, as `oqas --init` and the « Get started » of the console do. It takes the root of the repository, or none, and what tells the revision in force.

| Operation | What it does |
| --- | --- |
| `state()` | Whether the folder is a git repository — `none`, `empty` without a commit, `ready` with one — and whether it holds a `playwright.config.ts`. |
| `prepare()` | Writes the files of the project that are missing and keeps the others, creates the folder of each application, and, in a folder that was no git repository, runs `git init` and commits `oqas.json` with what it created (`SETUP_COMMIT`), signed `Open QA Stack <oqas@localhost>` when the machine has no git identity. It throws `NoRepositoryError` without a root. |

`START_ADVICE` is the sentence every presentation says when there is no configuration: start with `oqas --ui`, or write an `oqas.json`.

## The operations on the tests of the repository

`RepositoryTests` lists the Playwright tests of the test repository, whoever wrote them, as the database of the instance keeps them. They are read from their files once, under the folder of the applications the revision in force names (`repository.appsDir`, `apps` by default), then kept with the text of each file (`TestCatalogStorePort`): they are read again when the host starts, when a session ends — it may have written tests, or left its branch checked out —, when `TestSources` changes a test, when `TestReviews` validates one, and by `RepositorySync`. Each reading keeps each test that bears an identifier under it.

```ts
import { RepositoryTests } from "@open-qa-stack/engine";

const tests = new RepositoryTests({ repository: repositoryRoot, configuration, identities: instance.tests, catalogs: instance.testCatalog });
const listed = await tests.list();
```

| Operation | What it does |
| --- | --- |
| `list()` | The tests of the repository, in the order of their paths, each with its title, its steps, its tags and what they say of it — its applications, level, domain, functionality, kind, case and data, by `testFacets` of `@open-qa-stack/domain`. None for a host without a repository, or before a revision is in force. |
| `listed()` | The same, with what keeps some files from being listed as they are. |
| `source(path)` | The text of a file of tests, as the tests were last read with it. |
| `refresh()` | Reads the tests from their files again, and keeps them in place of those before. |

[The API](../../../apps/api/docs/tests.md) says it in HTTP.

`RepositoryBlocks` gives the catalogue of the blocks of the test repository — the exported functions of the blocks folder of each application that return their step — as the database of the instance keeps it, each block with how it last ended. The catalogue is read from the files once, then kept: it is read again when the host starts, when `ExecutionRecorder` keeps an execution — the run may have written blocks — and by `RepositorySync`. The compiler of TypeScript reads the blocks, for their inputs, what they give back and their documentation comment; the files of tests and of journeys are read for what they import. The rules of the catalogue are `blockCatalog` of `@open-qa-stack/domain`.

```ts
import { RepositoryBlocks } from "@open-qa-stack/engine";

const blocks = new RepositoryBlocks({ repository: repositoryRoot, configuration: instance.configuration, executions: instance.executions, catalogs: instance.blockCatalog });
const { items, anomalies } = await blocks.catalog();
```

| Operation | What it does |
| --- | --- |
| `catalog()` | The blocks kept, in the order of their files, each with its application, its name, the title of its step, its inputs, its output, its description, the tests and journeys that import it and its state; then what keeps some apart. Read from the files when none is kept yet. None for a host without a repository, or before a revision is in force. |
| `refresh()` | Reads the blocks from the files as they are now, and keeps them in place of the catalogue before. A host calls it, not a person. |

`RecordingBlocks` makes a block of a recording: `make(id, title)` writes it to the blocks folder of the application of the recording, commits that file alone to the branch the test repository is on, reads the catalogue again and gives the block from it. The text of the block is `recordingBlock` of `@open-qa-stack/domain`, and the rules it is refused by are said in [the browsers](../../../apps/api/docs/browsers.md#blocks).

`RepositorySync` brings the database back in step with the test repository, for when they drifted apart: `sync()` reads the tests, those the designs wrote and the catalogue of the blocks again, keeps the runs `PastRuns` finds, and gives the executions kept without their tests in steps what their report tells; it says how many of each. A person asks for it: `POST /api/repository/sync`, `oqas repository sync`, and the card of the test repository in the console.

`DesignedTests` gives the tests the designs wrote for a person to review, as the database of the instance keeps them (`ReviewCatalogStorePort`): each with its scenario, its runs, the remarks of the agents that reviewed it, and the files its design wrote for it. They are read from the state of the designs, their plans and their branches once, then kept: they are read again when the host starts, when a session ends, and by `RepositorySync`. `TestReviews` lists them with what a person decided of each, and takes a test validated into the working branch: no request reads the test repository, and only a decision writes in it.

[The API](../../../apps/api/docs/blocks.md) says it in HTTP.

## The operations on the executions of tests

`Executions` reads the executions of tests the instance keeps, from the store the host gives it. The operations on sessions keep the execution of the tests each session ran (see [the end of a session](#the-end-of-a-session)): each test is named by the path of its file and its titles, with the version it ran at: the commit of the test repository, the SHA-256 of its file, and that of the test itself without its comments nor its layout, with whether the test was the same in the commit. The store numbers the versions of each test by the latter, which `versions` reads for the tests of a file.

```ts
import { Executions } from "@open-qa-stack/engine";

const page = await new Executions(instance.executions).page({ limit: 25 });
```

| Operation | What it does |
| --- | --- |
| `page(query)` | A page of the executions, the latest first, each with what came of each of its tests: at most `limit`, after the execution `before` names, and only those where a test failed, or none did, by `outcome`. `next` names the last one when a page comes after it. |
| `get(id)` | One execution, with what came of each of its tests; `UnknownExecutionError` when the store keeps none under the identifier. |
| `ofFile(path)` | What came of the tests of a file in the latest 100 executions that ran them, the latest first, each with its execution. |

`TestReadings` reads a test in steps from the latest execution that ran it, or from the execution named, as the store kept it: `read(path, execution?)`, `capture(path, step, execution?)` and `trace(path, execution?)`, the archive the latest attempt of the test that kept a trace wrote in the test repository, which the reading says it has with `traced`. No report is read: `ExecutionRecorder`, `PastRuns` and `RepositorySync` read the report of an execution once, as they keep it, with `readReport` — how each step ended, and each test in steps, the captures the report holds written to files beside it. Among the steps of the reading, the step of a block of the catalogue, as it stood then, is told by its title as `{ kind: "block", application, name }`, and the step that checks a relay as `{ kind: "relay", from, to }`.

`Sessions` also launches tests of the repository as they are, with no agent to design them: `launch(request)` runs the files it names, or every test, against an environment the configuration declares, and keeps their execution with the origin `manual`; `launches()` tells the launch that runs and the last one that ended. A launch takes the turn of the sessions: it is refused with `LaunchRefusedError` while a session or another launch runs, or while the host stops, which waits for it as for an execution; a session opened meanwhile waits until it ended. The launch is made ready before it runs — a configuration that is missing or not valid, or an environment it does not declare, refuses it at once — and, once ready, `LaunchRun` never fails: what the runner could not do and a store that refuses the execution end it with no execution, and say why. The launch that runs and the last one are kept in the memory of the process.

Once the execution of a launch is kept, the tests that failed in it are read by the failure analyst of `@open-qa-stack/agents` (`analyseFailures`), in one session under the limits of a task: each failed test is given with where and why it failed, what came of it in the 10 executions before (`HISTORY_LENGTH`) and the text of its file, and the screenshot of its failure to a model that reads images. The analyst gives for each a qualification — `probable_regression`, `flaky_test`, `missing_data`, `external_dependency` or `intended_change` —, a confidence from 0 to 1 and its sources, kept with the execution; a test left without a reading is kept with why. The readings change no verdict, and an analysis that fails leaves the launch as it ended. The tests read as `intended_change`, which no person qualified otherwise since, are then brought up to date by a session of their own, opened behind the launch.

`PastRuns` takes into the store the runs the test repository ran before the instance kept its executions: `take()` keeps each folder `<stateDir>/runs/run-<date>/` whose report the store does not hold, the earliest first, dated by the start of its run, without a session nor a version, and says how many. The API calls it when it starts.

[The API](../../../apps/api/docs/executions.md) says it in HTTP.

## The browsers of the instance

`SharedBrowsers` holds the browsers a person drives from the console, over the configuration in force, which declares the user interface of each application, the store of the recordings, and the environment that holds the credentials of the test accounts. One Chromium of the process holds every page, each in a context of its own; it starts with the first page.

| Operation | What it does |
| --- | --- |
| `open(application, environment)` | Opens a browser on the user interface of the application in the environment. |
| `list()` | The browsers open, the first opened first. |
| `follow(id, listener)` | Tells the follower each event of the browser — what rrweb records of its page, where it moved, the steps of its recording, its closing — from its page whole again. |
| `act(id, gesture)` | Does a gesture on the page with Playwright, and adds its step to the recording that runs. |
| `designate(id, generation, node)` | Tells how a test finds the element of a node, as the console designates what the agents are forbidden, without acting on it. |
| `context(id, element?)` | Tells what the agents are shown of a browser a session is asked from: its application and environment, where its page is, the element designated, when one is, as a test finds it, and what the page shows, as the accessibility tree the agents read. |
| `capture(id)` | A screenshot of what the page of a browser shows, a PNG image, the fields of passwords masked: the agents of a session asked from it see it when they read it again. |
| `startRecording(id)`, `stopRecording(id)` | Starts a recording, whose first step opens the page where it is; stops it and keeps it, with the Playwright trace of the page while it ran. |
| `close(id)`, `closeAll()` | Closes a browser, or every one as the process stops, keeping the recording that runs. |
| `recordings()`, `recording(id)`, `trace(id)` | The recordings kept, one with its steps, and its trace. |
| `markStep(id, number, mark?)` | Marks the value of a step of a recording kept — a secret a variable gives, or data the tests vary —, or takes its mark away. |
| `replay(id, recording)` | Replays a recording on a browser of its application, step by step, by the locators of the elements, a secret read from its variable; tells the steps done, until the first that cannot be, with why. |
| `cutStep(id, number)` | Cuts a step out of a recording kept: those after it move up a number. Its only step is refused. |

The rules — what a gesture is, the code of a step, the steps merged, the marks of their values — are functions of the domain: `gestureOf`, `stepOf`, `withStep` and `markedSteps`. A refusal is `BrowsingRefusedError`, a browser not open `UnknownBrowserError`, a recording not kept `UnknownRecordingError`. The page itself, recorded by rrweb and driven by Playwright, is `SharedPage` of `@open-qa-stack/tools`.

[The API](../../../apps/api/docs/browsers.md) says it in HTTP.

## The operations on campaigns

`Campaigns` plans the campaigns of the instance and follows them, over the store of the campaigns, that of the executions, the tests of the repository and what launches tests — the operations on sessions, whose turn a launch takes.

| Operation | What it does |
| --- | --- |
| `plan(plan)` | Keeps a campaign `planned`, under a new identifier, with no test. |
| `choose(id, tests)` | Chooses the tests of a planned campaign, in place of those before, each a test the repository lists; refused once it is no longer planned. |
| `list()` | Every campaign, the latest planned first. |
| `progress(id)` | The campaign with what came of each of its tests: for one planned, the tests chosen, none run; for the others, the verdict of each fixed test in the latest execution of the campaign that ran its file, or `not_run`. |
| `ready(id)` | Fixes the tests chosen and makes it `ready`; refused when it is not planned, or no test is chosen. |
| `launch(id)` | Launches the files of its tests against its environment, for the campaign; its first launch makes it `in_progress`. Refused when it is planned or closed. |
| `close(id)` | Makes a campaign in progress `closed`, for good. |

The rules — the changes a state allows, the order of the tests chosen, what came of each test — are functions of the domain: `campaignTransition`, `chosenTests` and `campaignResults`. A refusal is `CampaignRefusedError`, a campaign the store does not keep `UnknownCampaignError`.

[The API](../../../apps/api/docs/campaigns.md) says it in HTTP.

## Tests

The tests of the operations run the engine in a test repository made for each of them, with a store kept in memory, a model server that answers as scripted and doubles of npm and Playwright: no test calls a model. Those of several processes put two hosts on one store, whose clock the test holds, so that a silence lasts exactly as long as the test says. The writer of a session takes the wait before a write made again (`RetryWait`), the timers of the process by default: its test holds that wait too, and checks the delays asked, whatever the load of the machine. `pnpm exec vitest run --project engine` runs them alone.
