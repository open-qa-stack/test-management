# Sessions

**English** · [Français](../../fr/api/sessions.md)

A session is one request made to the agents, and the work that request starts. These routes let you open a session, follow what its agents do as they do it, talk to them while they work, and pause, resume or interrupt the work. The web console follows the agents through these same routes.

A typical exchange looks like this:

1. `POST /api/sessions` with `{"request":"cover the search of a customer"}` opens a session.
2. `GET /api/sessions/:id/events` streams what the agents do, live.
3. `POST /api/sessions/:id/messages` corrects their direction while they work.
4. Once the session ended, `POST /api/sessions/:id/resumption` starts a new turn with what you have to add.

## The routes

| Route | Answer |
|---|---|
| `GET /api/project` | The project. |
| `GET /api/sessions` | The list of the sessions, the latest first. |
| `GET /api/sessions/:id` | One session. |
| `GET /api/sessions/:id/events` | The events of a session, as a stream of server-sent events. |
| `GET /api/sessions/:id/screen` | The pages the agents of a session drive, live, as a stream of server-sent events. |
| `POST /api/sessions/:id/screen/designation` | Tells how a test finds an element of a page the agents drive, to comment on it. |
| `POST /api/sessions` | Asks for a session. |
| `POST /api/sessions/:id/messages` | Sends a message to a session that goes on. |
| `POST /api/sessions/:id/resumption` | Resumes a session that ended, for a new turn on a message. |
| `POST /api/sessions/:id/interruption` | Interrupts a session that goes on. |
| `PUT /api/sessions/:id/pause` | Holds the agents of a session that goes on before their next action. |
| `DELETE /api/sessions/:id/pause` | Lets them act again. |
| `PUT /api/sessions/:id/skips/:step` | Skips a step of a session that goes on: `reference`, the run of the existing tests before the design. |

A session *goes on* while it is `queued` or `running`, and has *ended* once it is `completed` or `interrupted`.

Good to know before you call them:

- Every route of the API is under `/api`, wherever the API runs. Everything under that path is REST, and nothing else is: the rest of the address is [the console](running.md#the-console), when the API serves it.
- Each route is one of [the operations on sessions](../contributing/engine.md#the-operations-on-sessions) of the engine, said in HTTP. The API runs the sessions it is asked for, in its own process.
- The shapes of every body are the types of `@open-qa-stack/domain/sessions`. Fields, types of event and values are added over time, so a client ignores a field, a type of event or a value it does not know.
- The configuration of the instance has routes of its own, under `/api/configuration`: see [the configuration](configuration.md).
- The project, the list and a session are answered with `cache-control: no-store`: you read them as they are now.
- Every answer that is not a success is [a problem](#problems).

## Project

```http
GET /api/project

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"name":"shop-tests","applications":[{"id":"shop","name":"Shop"}]}
```

| Field | Value |
|---|---|
| `name` | The name of the project: the name of the folder of the test repository the API was started with. Left out on an instance that never had one. |
| `applications` | Its applications, each with its `id` and its `name`. |

## Session

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"id":"session-2026-11-14T09-00-00-000Z-9f3a1c2b","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-14T09:00:00.000Z","lastEventAt":"2026-11-14T09:01:53.612Z","state":"completed","result":{"outcome":"passed","durationMs":113600,"modelRequests":50,"branch":"oqas/design-20261114T090002Z","tests":[{"id":"shop › customers.spec.ts:3 › Search a customer","verdict":"passed","reason":"Every attempt passed."}]}}
```

| Field | Value |
|---|---|
| `id` | The identifier of the session. |
| `purpose` | `map` for a session that only maps the knowledge. The instance opens one itself when a source has no card yet: it writes no test, asks nothing of a person, and ends `passed` once the knowledge base is written. Left out for a session that tests. |
| `request` | What was asked, in the person's own words. Left out of a session nothing was asked of. |
| `environment` | The environment the work targets, when the person named one. |
| `scope` | The part of the project the session keeps its work to — `applications`, `domains` and `levels` — when it was [opened](#opening-a-session) with one. Left out for the whole project. |
| `interactive` | `true` when the person asked the agents to question them first when they are in doubt. Left out otherwise. |
| `browser` | The identifier of the browser of the instance the session was asked from; its agents read that browser's page again as they work. Left out of a session asked otherwise. |
| `openedAt` | When the session was opened, as an ISO 8601 date. |
| `lastEventAt` | When its last event happened. |
| `state` | See the table below. |
| `paused` | `true` while a person holds the agents of a session that goes on. Left out otherwise. |
| `skipped` | The steps a person skipped while the session goes on, such as `["reference"]`. Left out otherwise. |
| `result` | What the last turn of the session came to. Present once it is `completed`. |

| State | Meaning |
|---|---|
| `queued` | The session was asked for, or resumed, and waits its turn: one session runs at a time, in the order they were asked for. |
| `running` | The agents work. |
| `completed` | The work ended; `result` tells how. |
| `interrupted` | The work stopped without ending: its run stopped before it had a result, the session was interrupted, or the API stopped or died. |

A client reads a state it does not know as a session that no longer goes on. A `completed` or `interrupted` session goes on again once [it is resumed](#resuming-a-session): it is `queued`, then `running`, and ends anew.

| Field of `result` | Value |
|---|---|
| `outcome` | `answered` when the agents answered what was asked and no test was needed, `passed` when every test passed, `failed` when one failed, `inconclusive` when one has no verdict of success or failure, `stopped` when the work did not go to its end. |
| `durationMs` | How long the work took, in milliseconds. |
| `modelRequests` | How many requests it sent to the model. |
| `branch` | The branch of the test repository its tests were written on, when they were. |
| `tests` | The verdict of each test: its `id`, its `verdict` and the `reason`. The verdict is `passed`, `failed`, `blocked`, `indeterminate`, `skipped` or `not_run`; anything else a session came to is told as `indeterminate`. |

`GET /api/sessions` answers the sessions, the latest first, as the `items` of an object. The object leaves room for what a list will carry besides them:

```http
GET /api/sessions

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"items":[{"id":"session-2026-11-14T09-00-00-000Z-9f3a1c2b","openedAt":"2026-11-14T09:00:00.000Z","lastEventAt":"2026-11-14T09:01:53.612Z","state":"interrupted"}]}
```

## Events

`GET /api/sessions/:id/events` answers `text/event-stream`, a stream of server-sent events: a response the server keeps writing to. You get every event of the session in the order of their identifiers, then each new one as it happens. Each event is one message: its `id` is the identifier of the event, and its data is the event as JSON.

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events

HTTP/1.1 200 OK
content-type: text/event-stream

id: 0
retry: 3000

id: 1
data: {"id":1,"at":"2026-11-14T09:00:00.000Z","type":"user_message","text":"cover the search of a customer"}

id: 2
data: {"id":2,"at":"2026-11-14T09:00:00.412Z","type":"state_changed","state":"running"}

id: 3
data: {"id":3,"at":"2026-11-14T09:00:00.420Z","type":"phase_started","phase":"configuration"}
```

Every event has an `id` (its rank in the session, from 1), the date `at` it happened, and a `type`:

| Type | Meaning |
|---|---|
| `user_message` | The person said something: `text`. What opened the session, its first event, has no `number`, and has a `context` when the agents were told more after the words of the person — the navigation recorded, or the browser the session was asked from. A message sent while the session went on has its `number`, from 1. |
| `message_delivered` | A message sent while the session was going on reached an `agent`: `message` is the number of the message. |
| `agent_message` | An agent wrote something, or reasoned when `reasoning` is true: `agent`, `text`. |
| `scope_resolved` | The configuration of the run was resolved: what the session works on, its `environment`, the identifiers of its `applications`, and the `levels` of the pyramid of tests its design is asked for, from the base. No other level is designed. Each turn of a resumed session tells it again; the console and the terminal show it once, and again only when it changed. A thread told before it existed has none. |
| `harness_message` | The harness asked something of an agent, `to`: its request, then each reminder; `level` when it asks for the plan of one level of the test pyramid. |
| `phase_started` | A `phase` of the work started, on a knowledge `source` or for the test of a `scenario` when it has one. |
| `action_started` | An agent called a `tool` with `arguments`; `action` identifies the call. The `look` of the file the agent handed the tool, such as the test it runs, when it handed one: it can be read while the tool works. |
| `action_finished` | The tool answered: the `action`, its `outcome` (`passed`, `failed`, or `done` when the answer says neither), the `result`, `durationMs`, the `look` of the page it rendered, and the `tests` a run of a file of tests ran, each with its `id` and its `verdict`. A session told before the start of an action carried its file tells that file here. |
| `plan_accepted` | The harness accepted a plan: its `scenarios`, [each whole](#the-scenarios-of-a-plan). |
| `refusal` | The harness refused what an agent handed in, or the work hit an error: `phase`, `text`, the `code` of the gate when one refused, and the `scenario` it is about when the thread knows it. |
| `note` | The harness noted something it did or saw: `phase`, `text`. |
| `question_asked` | An agent, `role`, asked the person a `question` rather than guess, with the `choices` it proposes, none when it proposes none. |
| `question_answered` | The question of the agent `role` was answered, `answer`, `by` the `person` or by the `arbiter` in their place. |
| `scenario_closed` | The harness closed a `scenario` with a `verdict`, at the `level` of its plan when known. |
| `state_changed` | The session changed `state`: `running` once it started, then `completed` or `interrupted`. The change to `completed` carries the `result` of the session, which closes its thread on the verdict of each test. |

| Kind | Values |
|---|---|
| Agents | `receptionist`, `cartographer`, `planner`, `plan_reviewer`, `writer`, `coherence_reviewer`, `code_reviewer` |
| Phases | `configuration`, `prerequisites`, `reception`, `survey`, `card`, `consolidation`, `knowledge-base`, `reference`, `plan`, `review`, `write`, `execution`, `summary` |

A client ignores an event whose type it does not know, and reads a value it does not know — a phase, an agent, an outcome — as it would an absent one.

The texts of the events are those the agents and the harness wrote, never reworded, and whole: a message, a note, a refusal, every text the `arguments` of an action hold, its `result`, every line of its `look`. A person reads them to the end, and the end of a refusal says what to do. Only a runaway text is cut, such as a tool that answers with a dump, so that an event every follower receives stays of a reasonable size: a text longer than 1 048 576 characters keeps that many, and ends on `…`.

### The scenarios of a plan

A scenario of a `plan_accepted` always has its `id`, its `title` and its `level`. The rest is what the plan said of it: each field is present when the plan gave it, and absent from a thread told before the field existed.

| Field | Meaning |
|---|---|
| `application`, `case` | The application it tests; `nominal`, or `negative` when the input matches nothing, is wrong or is forbidden. |
| `intent` | What it verifies, and why, in a sentence. |
| `kind` | What it checks: `functional`, `visual`, `accessibility` or `other`. |
| `effect` | `read` when its test only reads the data of the environment, `write` when it changes some. |
| `domain`, `feature` | The domain of the knowledge base it comes from, and the functionality of that domain it verifies. |
| `sources` | The sources it relies on: each a `source`, and the `item` of it the plan names. |
| `data` | The values its test enters: each a `value`, and `from`, the source or application that showed it, or `made-up`. |
| `steps` | Its steps, in order: each an `action` of the user, the `expects` it is checked by — a `result`, the texts the screen `shows` and those it no longer shows, `absent` — and `restores`, true for the step that puts back what the scenario changed. |

The numbers of the browser actions a step cites are left out: only the harness reads them.

### Following and resuming

The stream opens on a message without data. Its `retry` tells the client how long to wait, in milliseconds, before it opens a cut stream again. Its `id` repeats the identifier the stream resumes after, `0` from the start.

While the session has nothing to say, the stream carries a comment every 15 seconds. It keeps a proxy from cutting a connection it believes idle during a long call to a model. `EventSource` ignores comments:

```text
: heartbeat
```

When the stream ends:

- **The session ended.** After the `state_changed` event that tells it is `completed` or `interrupted`, the server closes the stream, and the session then carries its result.
- **A resumed session** did not end at an end that a later `state_changed` follows: a stream opened on it goes on through that end, and ends with the last.
- **A session that waits its turn** has not ended: its stream stays open, and carries its events once it started.

The client closes its side when it gets the event that ends the session: an `EventSource` left open would reconnect, and get a stream that ends at once. A client that closed it on an end the session was since resumed from — it reads the session, `queued` or `running` — opens a new stream after the last event it got.

To reconnect, a client names the last event it got, and gets only the events after it. `EventSource` does so by itself, in the `Last-Event-ID` header. A client that opens a new stream and cannot set a header names it in the address instead; the header wins when both are present:

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events
Last-Event-ID: 2
```

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events?after=2
```

An identifier that is not a whole number is refused with `400` and the code `invalid_request`, in the header as in the address.

The server also ends the stream when the events can no longer be read, which it logs as a warning, and when the API stops. The client opens it again, and resumes after the last event it got.

### The screen of the agents

`GET /api/sessions/:id/screen` answers `text/event-stream` too. It carries what rrweb records of the page of each application the agents of the session drive:

- `{ "kind": "page", "application", "generation", "event" }` for each recorded event. The open pages are first recorded whole again, so that a person who comes late sees them.
- `{ "kind": "ended" }` once the run ended, after which the stream closes.

A session that waits its turn tells nothing until it starts, and one that ended tells `ended` at once. Only the process that runs a session sees its pages: a session another process runs tells `{ "kind": "elsewhere" }` alone. Nothing of the screen is kept: a person who was not watching sees nothing of it afterwards. A comment line keeps the connection open while nothing happens.

`POST /api/sessions/:id/screen/designation` tells how a test finds an element a person designates on a page the agents drive, without acting on it. The person designates it by its node, as the screen gives them: `{ "application": "web", "generation": 2, "node": 42 }`. The answer is `{ "page": …, "element": …, "code": "page.getByRole(…)" }`, without `element` or `code` when no locator tells the element apart. The console then sends what the person says about it as a message, with the locator.

| Status | Code | When |
|---|---|---|
| `400` | `invalid_request` | The body lacks `application`, `generation` or `node`. |
| `422` | `browsing_refused` | The agents have no page of that application open in this process, the generation is past, or the node is no longer on the page. The detail says to designate it again. |

## Opening a session

```http
POST /api/sessions
content-type: application/json

{"request":"cover the search of a customer","environment":"local"}

HTTP/1.1 201 Created
content-type: application/json; charset=utf-8
location: sessions/session-2026-11-16T08-12-45-120Z-4be07d1a

{"id":"session-2026-11-16T08-12-45-120Z-4be07d1a","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-16T08:12:45.120Z","lastEventAt":"2026-11-16T08:12:45.131Z","state":"running"}
```

| Field | Value |
|---|---|
| `request` | What to test, in the person's own words: a text that is not empty, of 4000 characters at most, that does not start with `--`. |
| `environment` | The environment to work against: when given, a text that is not empty and does not start with `--`. When left out, the only one the project declares. |
| `scope` | When given, the part of the project to keep the work to: `applications`, `domains` and `levels`, each a list of at most 50 — identifiers of the applications of the configuration and of [the domains of the knowledge](knowledge.md#the-domains-of-the-knowledge), and levels among `smoke`, `functional`, `business`, `cross-application`, `end-to-end`. A list left out or empty takes every one. The session keeps its scope for each of its turns. |
| `interactive` | `true` for the agents to question the person first when they are in doubt: a question waits ten minutes for the next message the person sends, then the arbiter answers in their place. Left out, the arbiter answers at once. The session keeps it for each of its turns. |
| `recording` | The identifier of a navigation recorded on a browser of the instance (`GET /recordings`), to start from. The agents are told its steps after the request, as the lines of a Playwright test, to take as the preamble of the tests and as context. The first `user_message` of the session keeps them in its `context`, apart from the person's words, which alone are its `request`. A recording the instance does not keep is refused, `404 unknown_recording`. |
| `step` | With `recording`, the number of the step the person points at, from 1: the agents are told, after the navigation, that what the person asks is about that step first, its page and its element. A step the recording does not have is refused, `422 browsing_refused`. |
| `browser` | A browser of the instance the person asks from (`GET /browsers`): `id`, and `element`, the element they designated on its page, by its `generation` and its `node`, as `POST /browsers/:id/designation` takes them. The agents are told, after the request, the page, the element as a test finds it, and what the page shows, as its accessibility tree. The first `user_message` of the session keeps them in its `context`, apart from the request, and the session works in the environment of the browser unless `environment` names another. The agents that plan and write may read it again as they work, with the tool `read_shared_browser`, while the browser stays open. A browser the instance does not have open is refused, `404 unknown_browser`; an element no longer on the page, `422 browsing_refused`. |

Any other field is refused.

The answer is the session: `running` when it started at once, `queued` when another session runs and it waits its turn. `Location` is where to read it, as a reference relative to the address of the request, so it resolves to the session behind a proxy that serves the API under a prefix.

How the API handles what it is asked:

- **Every session is taken**, whatever already runs. One session runs at a time, in the test repository the API was started with. The next starts when it ended, in the order they were asked for.
- **A scope narrows the run.** The run of a session with a scope works on the applications and the levels it names alone, as if the configuration declared no other. Its plan may hold scenarios of the domains it names alone: the agent that plans is told those, and the harness refuses a scenario of another.
- **A request the run cannot go through is taken all the same** — an environment the project does not declare, an application or a level of the scope the configuration does not declare, a domain the knowledge does not have, a prerequisite the machine lacks. Its session tells why in its events, and ends `interrupted`.

| Status | Code | When |
|---|---|---|
| `400` | `invalid_request` | The body is not valid; the detail names the field at fault. |
| `503` | `unavailable` | The API was started without a test repository, and the detail says to set `OQAS_REPOSITORY`; or the database of the instance cannot be reached. |

## Sending a message

While a session goes on, a person corrects its direction by sending it a message:

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/messages
content-type: application/json

{"text":"not the admin pages: only what a customer sees"}

HTTP/1.1 202 Accepted
content-type: application/json; charset=utf-8

{"number":1}
```

| Field | Value |
|---|---|
| `text` | What the person says to the agents: a text that is not empty, of 4000 characters at most. |

Any other field is refused. The answer is `202`: the message is taken, not delivered yet. `number` is its number in the session, from 1, which the events repeat.

The stream of the session then tells what becomes of the message:

1. A `user_message` with that `number`, once the message is taken.
2. A `message_delivered` whose `message` is that number, once it reached an `agent`. A message reaches the agent at work at its next action. When no agent that can receive it is at work — while the session still waits its turn, for one — it waits for the next agent that can, and is delivered then.
3. No `message_delivered` when no agent is at work any more: the session then says so, before it ends, with a `note` of the `summary` phase that names the message.

A message is given to one agent, once. Where it conflicts with the request that opened the session, or with the plan, the agents follow the message.

| Status | Code | When |
|---|---|---|
| `400` | `invalid_request` | The body is not valid; the detail names the field at fault. |
| `404` | `unknown_session` | The session does not exist. |
| `409` | `session_ended` | The session is `completed` or `interrupted`: it takes no message. [Resume it](#resuming-a-session) with the message to go on. |
| `503` | `unavailable` | The database of the instance cannot be reached. |

## Resuming a session

A person who has more to say to a session that ended — one test of eleven failed, a scenario is missing — resumes it with what they say. This opens a new turn of its work:

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/resumption
content-type: application/json

{"text":"fix the test that failed"}
```

```http
HTTP/1.1 202 Accepted
content-type: application/json; charset=utf-8

{"id":"session-2026-11-16T08-12-45-120Z-4be07d1a","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-16T08:12:45.120Z","lastEventAt":"2026-11-16T09:30:02.017Z","state":"running"}
```

The body is that of [a message](#sending-a-message), and is validated the same way. The answer is `202` with the session: `running` when its turn started at once, `queued` when it waits behind another, as for a session that is opened. It no longer carries the result of the turn before; the event that completed that turn keeps it.

The stream of the session tells the new turn after the turns before, in the same thread:

1. A `user_message` without a `number`: what the person asks of the turn.
2. A `state_changed` to `queued`.
3. The work of the turn, which ends with a `state_changed` of its own.

The run of the turn is told what was asked first and since, the messages that reached an agent, and the verdicts of the last turn that completed. It goes on with the branch the tests of the turns before are on: its agents read those tests, set aside what they already cover, and commit their own on the same branch.

| Status | Code | When |
|---|---|---|
| `400` | `invalid_request` | The body is not valid; the detail names the field at fault. |
| `404` | `unknown_session` | The session does not exist. |
| `409` | `session_running` | The session goes on, `queued` or `running`: it takes [a message](#sending-a-message) instead. |
| `503` | `unavailable` | The API was started without a test repository, and the detail says to set `OQAS_REPOSITORY`; or the database of the instance cannot be reached. |

## Interrupting a session

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/interruption

HTTP/1.1 202 Accepted
```

The request has no body, and neither has the answer.

- **A session that waits its turn** is interrupted at once, and never runs.
- **A session that runs** is asked to stop. Nothing is killed: its agents refuse to go on — in the middle of a call to the model too — and its run ends by itself. That takes a moment longer when an installation or the tests are under way.

The stream of the session tells what the run still said, then a `state_changed` to `interrupted`, which ends it. What the run wrote in the test repository stays there, and the session has no result.

| Status | Code | When |
|---|---|---|
| `404` | `unknown_session` | The session does not exist. |
| `409` | `session_ended` | The session is `completed` or `interrupted` already. |
| `503` | `unavailable` | The database of the instance cannot be reached. |

## Pausing a session

```http
PUT /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/pause

HTTP/1.1 200 OK
Cache-Control: no-store
```

The request has no body; the answer is the session, `paused`. Its agents finish what they are doing — a call to the model, a tool under way — and hold before their next action, whichever process runs the session: another process reads the pause at its next beat.

Meanwhile a person can read the page, answer, or interrupt the session: a question the agents ask is answered whatever the pause, and an interruption ends it. `DELETE` on the same address lets the agents act again, and answers the session without `paused`. A session that waits its turn starts held when it is paused; one that ends is no longer paused.

| Status | Code | When |
|---|---|---|
| `404` | `unknown_session` | The session does not exist. |
| `409` | `session_ended` | The session is `completed` or `interrupted` already. |

## Skipping a step

```http
PUT /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/skips/reference

HTTP/1.1 200 OK
Cache-Control: no-store
```

The request has no body; the answer is the session, with the step among those `skipped`.

The only step a person may skip is `reference`, the run of the tests the repository has before the design. Its tests are stopped while they run, and the step is left out when it has not started. The run goes on without that reference, and the last verdict the instance keeps of each test tells whether it passed before.

Whichever process runs the session obeys: another process reads it at its next beat. A session that waits its turn starts with the step skipped; one that ends, or is resumed, has no step skipped any more.

| Status | Code | When |
|---|---|---|
| `400` | `invalid_request` | The step cannot be skipped. |
| `404` | `unknown_session` | The session does not exist. |
| `409` | `session_ended` | The session no longer goes on. |

## Problems

Every answer of the API that is not a success is a problem, as [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) describes one, served as `application/problem+json`. That holds for these routes, for a route that does not exist, and for a body that cannot be read. Only the readiness route keeps [a body of its own](running.md#readiness).

```http
HTTP/1.1 404 Not Found
content-type: application/problem+json; charset=utf-8

{"type":"/problems/unknown-session","title":"Unknown session","status":404,"detail":"No session session-2026-11-14T09-00-00-000Z-9f3a1c2b.","code":"unknown_session"}
```

| Field | Value |
|---|---|
| `type` | A reference that names the kind of problem, relative to the root of the API; the same for every problem of one code. |
| `title` | The kind of problem, in a few words; the same for every problem of one code. |
| `status` | The HTTP status of the answer. |
| `detail` | What went wrong this time, and what to do about it. |
| `code` | What a client decides on. |

| Code | Status | Type | When |
|---|---|---|---|
| `unknown_session` | `404` | `/problems/unknown-session` | The session does not exist. |
| `invalid_request` | `400` | `/problems/invalid-request` | The request is not valid: a body that is not JSON, a field of `POST /api/sessions` or of a message at fault, an identifier of event that is none. The detail names what is at fault. |
| `session_running` | `409` | `/problems/session-running` | The session goes on: it takes a message, not a resumption. |
| `session_ended` | `409` | `/problems/session-ended` | The session no longer goes on: it takes no message, and no interruption, until it is resumed. |
| `unavailable` | `503` | `/problems/unavailable` | The database of the instance cannot be reached: neither the project nor a session can be read, asked for or sent a message; try again once [the instance reports itself ready](running.md#readiness). Or a session, or a change of the configuration, is asked of an API that was started without a test repository: the detail says what to set. |
| `stale_revision`, `invalid_configuration`, `no_configuration` | `409`, `422`, `404` | `/problems/stale-revision`, … | The refusals of [the configuration](configuration.md#problems). |
| `unknown_document_source`, `unknown_document`, `invalid_documents` | `404`, `404`, `422` | `/problems/unknown-document-source`, … | The refusals of [the documents of the knowledge sources](knowledge.md#problems). |
| `unknown_capture` | `404` | `/problems/unknown-capture` | A capture the run of a test that was read did not attach: see [the tests](tests.md#problems). |
| `unknown_trace` | `404` | `/problems/unknown-trace` | A trace the run of a test that was read did not keep: see [the tests](tests.md#problems). |
| `unknown_journey` | `404` | `/problems/unknown-journey` | A journey the catalogue of the blocks does not hold: see [the blocks](blocks.md#a-journey). |
| `unknown_test`, `test_change_refused` | `404`, `422` | `/problems/unknown-test`, … | A test the repository does not hold, and a change to a test that cannot be written: see [the tests](tests.md#problems). |
| `unknown_execution`, `qualification_refused` | `404`, `422` | `/problems/unknown-execution`, … | An execution the instance does not keep, and a qualification of a failure that cannot be kept: see [the executions](executions.md#problems). |
| `unknown_proposal`, `review_refused`, `stale_version` | `404`, `409`, `409` | `/problems/unknown-proposal`, … | The refusals of [the review of the tests](tests.md#problems). |
| `unknown_defect`, `defect_refused` | `404`, `409` | `/problems/unknown-defect`, … | The refusals of [the defects](defects.md#problems); `stale_version` too, for a move made from a version replaced since. |
| `unknown_memory`, `memory_refused` | `404`, `409` | `/problems/unknown-memory`, … | The refusals of [the memory of the agents](memory.md#problems). |
| `unknown_secret`, `secret_refused` | `404`, `409` | `/problems/unknown-secret`, … | The refusals of [the values of the variables](configuration.md#secrets). |
| `unknown_browser`, `unknown_recording`, `browsing_refused` | `404`, `404`, `422` | `/problems/unknown-browser`, … | The refusals of [the browsers and their recordings](browsers.md#problems). |
| `launch_refused` | `409` | `/problems/launch-refused` | Tests that cannot be launched now: see [launching tests](executions.md#launching-tests). |
| `unknown_domain`, `domain_refused` | `404`, `422` | `/problems/unknown-domain`, … | The refusals of [the domains of the knowledge](knowledge.md#the-domains-of-the-knowledge): among them, a session kept to a domain that is excluded. |
| `unknown_campaign`, `campaign_refused` | `404`, `409` | `/problems/unknown-campaign`, … | The refusals of [the campaigns](campaigns.md#problems). |
| `unknown_schedule`, `schedule_refused` | `404`, `422` | `/problems/unknown-schedule`, … | The refusals of [the schedules](schedules.md#problems). |
| `error` | any other | `/problems/error` | Anything else: a route that does not exist (`404`), a media type the API does not read (`415`), or a failure of the API (`500`). |

A failure of the API is logged on the instance and answered `500` with a detail that says nothing of it: the message of such an error may name a file or an address of the machine.

The contract of the problems, in `@open-qa-stack/domain/sessions`, still names two codes the API no longer answers, `not_opened` and `opening_timed_out`. A client written for an earlier version reads them, and neither is sent.

## Where sessions are kept, and what runs them

The routes hold no rule of the sessions. Each calls one operation of `Sessions`, of `@open-qa-stack/engine`, which this process hosts. The API adds only what HTTP needs: the pipes that validate a body, the problems and the stream of server-sent events.

| Route | Operation |
|---|---|
| `GET /api/project` | `project()` |
| `GET /api/sessions` | `sessions()` |
| `GET /api/sessions/:id` | `session(id)` |
| `GET /api/sessions/:id/events` | `events(id, after)`, whose events the API sends as they are told |
| `GET /api/sessions/:id/screen` | `screen(id, listener)`, whose events the API sends as they are told |
| `POST /api/sessions/:id/screen/designation` | `designate(id, application, generation, node)` |
| `POST /api/sessions` | `open(opening)` |
| `POST /api/sessions/:id/messages` | `say(id, message)` |
| `POST /api/sessions/:id/resumption` | `resume(id, message)` |
| `POST /api/sessions/:id/interruption` | `interrupt(id)` |
| `PUT` and `DELETE /api/sessions/:id/pause` | `pause(id, paused)` |
| `PUT /api/sessions/:id/skips/:step` | `skip(id, step)` |

The operations keep the sessions in [the database](../contributing/database.md#tables) of the instance: each change is one command of [the life of a session](../contributing/database.md#the-life-of-a-session). They run each session opened here with the engine, in the test repository the API [was started with](running.md#configuration).

What a session tells is written to the database, then the streams open on it are woken in the memory of the process. Nothing listens to the database, and nothing polls it for a session the API runs. The identifier of an event is its rank in its session, given once when the event is written and never changed: a client that resumes a stream after an identifier gets the same events whatever happened since.

When it starts, the API:

1. saves the project of its test repository: the name of its folder, and the applications its `oqas.json` declares;
2. interrupts the sessions a process that died left `running`;
3. takes over those it left waiting, and starts them in order.

[The engine](../contributing/engine.md#the-operations-on-sessions) tells how a message and an event travel, and how a session ends.

[The `oqas` command](../use/command.md) says the same operations in a terminal, on the same database. A session `oqas --brief` opens is a session of the instance, which runs in the process of that terminal:

- the API lists it and gives it by its identifier like any other;
- its stream follows it by reading the database again, twice a second;
- a message sent to it is taken, numbered and answered `202`, and the terminal that runs it hands it to its agents within a second;
- an interruption is answered `202`, and that terminal interrupts the session within a second — at once when the terminal died.

[The engine](../contributing/engine.md#several-processes-on-one-store) tells how the processes meet in the database.

### Without the database

An instance [starts all the same](running.md#startup) when its database cannot be reached, and reports itself not ready. It then has nothing to serve: every route of the project and of the sessions answers `503` with the code `unavailable`, a stream included, and a stream that was open ends, which the instance logs as a warning. Once the database answers, the same routes serve it: nothing needs to be started again. An API whose database did not answer when it started puts it in order — the project, the sessions left running — when a session is next opened.

### What a session tells

What a run says — the entries of its journal and the lines of the traces of its agents — and how it reads as the events of a session are declared in `@open-qa-stack/domain`: `RunThread` writes the thread, the same for every host of the engine. The operations give it each entry and each line as the run tells it, and append what comes out. The store tells itself what the person says, and the delivery of each message.

What the agents do comes from the traces; what the run does around them comes from its journal.

- **Errors of the journal.** Once a step is over, the journal also relays what the harness journaled in the traces of the cartography and of the design. Those entries are left out, but not the errors no trace tells, which are what the run says itself — why a design stopped before any agent worked, for one. Such an error is a `refusal`, under the phase `survey` for the cartography and `plan` for the design, since the journal names the step and not the phase. An error is the same as one a trace tells when it bears the same message, after the name of its source when the trace gives one; the same message journaled twice is two errors.
- **The scenario of a refusal** is the first scenario its text names that the plan being built holds, as `scenario search` in a refusal of the plan. While the test of a scenario is written or reviewed, a refusal that names none is about that one.
- **The scenarios of an accepted plan.** An agent builds its plan over several calls of `propose_plan`, and closes it with a call that proposes nothing: the call the harness accepts does not carry the plan. The `scenarios` of a `plan_accepted` are those the agent proposed since its plan phase started, a later one replacing an earlier one of the same identifier. When the harness journals which scenarios it accepted, `The plan was accepted: a, b.`, they are those it names, in that order: it may have refused or set aside others in between.

What the thread does not tell:

- A scenario of an accepted plan that names no level, in a pass that names none, is left out of `plan_accepted`: the contract requires the level of a scenario.
- A scenario the harness accepted and the agent did not propose in the same plan phase is left out of `plan_accepted` too: only its identifier is known.
- An error of the journal of the cartography is told under `survey` whatever phase it happened in.
- The end of a phase, the counts of the harness and the end of a turn of an agent are not told: the events have no type for them.
- A message taken at the very moment its run ends may be neither delivered nor told as not delivered: the run had already read its messages for the last time.
