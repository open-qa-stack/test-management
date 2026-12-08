# Designer

`new Designer(options).run()` writes the Playwright tests a brief needs, as many as it takes, from a brief and the [knowledge base](../../domain/docs/knowledge-base.md) of the test repository, on a new local branch, after a test plan. It needs the resolved configuration, the path of the test repository, the environment variables the configuration names, an `AgentRuntime`, a `TestRunner` that runs each test against the application (such as the `TrialRunner` of the harness), and the system instructions of the agent that writes the tests, which the caller composes from the test charter:

```ts
const charter = resolveCharter(config.charter);
const said = writerCharter(charter.rules, config.repository);
const outcome = await new Designer({
  config,
  repositoryRoot,
  env,
  runtime,
  writerCharter: said,
  runner,
  brief: "Test the search of a customer and their profile.",
}).run();
```

`brief` says what to test in the developer's words: a domain, a ticket, a rule, a journey. Without it, the designer works on the whole knowledge base. It is given to the agent between `<brief>` tags its own text cannot close. `inbox`, the `Inbox` of the run, lets a person speak to the session that plans and to that of each scenario while they are open, never to a session that reviews for them; what they said is recalled to each of these sessions that opens later, in this design and in the next passes of the run: see [the messages of the person](./cartographer.md#the-messages-of-the-person). `reviewPlan`, `false` by default, has the agent that reviews plans asked about duplicates, in sessions of its own. `planReview`, a `PlanReview` of `@open-qa-stack/domain`, decides whether the test plan may be carried out; by default every plan is accepted as it is.

Two agents share a design, each with its own system instructions, its own tools and its own sessions: one **plans**, with `PLANNER_INSTRUCTIONS`, which hold its method, each step with what ends it, and the rules that cause most refusals of a plan, and nothing of the charter; the other **writes** each test from the sheet of its scenario, with the prompt of the writer, which holds its method, followed by `writerCharter`, what the harness says of the charter. They may be given different models once the runtime allows it: each session is opened on its own.

The instructions of both end with the language of the tests, `design.testLanguage` of the configuration, English by default: the titles of the scenarios and of the tests, their steps and the intents written in their code are written in it, by `testLanguageRule`. The code, its names included, stays in English, and a text the application shows is quoted as it shows it. The agents that review are not told it: they write no test.

## A run

1. **Test repository.** The path must be the root of a git repository with a commit. No tracked file may be changed, no untracked file may lie outside the state folder (`repository.stateDir`) and the knowledge base folder (`repository.knowledgeDir`), and the branch to create must not exist. Otherwise the journal names each problem, no session starts, and nothing is written. The untracked knowledge base the cartographer leaves does not stop the run.
2. **Knowledge base.** `<knowledgeDir>/knowledge-base.json` must match its schema. The request of the session that plans gives the agent the brief, then one line per domain of the knowledge, whatever the brief: its identifier, its label, what it is, and how many elements of each kind the sources hold of it, such as `- customers (Customers): The customers of the shop. 2 tables, 1 screen.`. Nothing else of the knowledge is given: the agent explores it by levels (see [The knowledge base as a map](#the-index-as-a-map)). Then come the applications, each with how the agent signs in while it explores — with its `fill` tool and the account named, never a credential — and the next call. The rules of a plan are not repeated in it: each is a gate of the harness, told when it refuses, or a line of the system instructions.
3. **Sessions.** A design runs in several sessions, each with tools, watches and limits of its own, and a browser that starts only if the session uses it:
   - **the session that plans.** The agent that plans gets the knowledge base tools, the browser tools of the applications of the environment of the knowledge base, watched (see [The screens](#the-screens)); the tools of every knowledge source of the whole project or attached to that environment or to none — documents, contracts, bases, source code and logs —, those of a source attached only to applications the session does not test warning of it with each answer, the bases read in a read-only transaction, the logs masking the value of every variable the configuration names; the [memory](./cartographer.md#memory), to keep (`remember`) and to read (`recall`); and `propose_plan`. It explores, then submits a test plan (see [The plan](#the-plan)). Once the plan is accepted, the agent is told so, and that its session is over: every later call of a tool is refused with `The plan is accepted, and this session is over. Answer with one sentence; call no more tools.` The session has neither `run_test` nor `propose_test`: no test is run before a plan is accepted;
   - **the session of each scenario**, in the order of the plan (see [Writing each test](#writing-each-test)). It is given the sheet of its scenario and nothing else of the plan, nor anything of the session that planned: its browser opens on the user interface, signed out, and its watches start empty. The agent that writes gets the browser tools of the application of its scenario alone, the tools of the knowledge sources its scenario cites and of those that tell why a run failed, logs and source code, `recall`, `run_test` and `propose_test`; it has neither the knowledge base tools, nor `remember`, nor `propose_plan`. Its request says how its test signs in — by the lines of its sheet, which read the account from `process.env`, or, without a user interface, by the variables named — and the packages a test may import, then gives the sheet; it runs the test of the scenario against the application, fixes it, and closes the scenario, every run counting against the limits of the session.

   The limits of the configured autonomy apply to each session, counted afresh. An agent that stops while no plan is accepted, or while its scenario is open, is reminded up to three times, with where it stands — `No plan is accepted yet.`, `The plan was last refused for: <codes>.`, or the scenario open, such as `Scenario 1 of 3, list-orders: its last run failed (1 of 3).`, its test having otherwise `not run` or `passed and is not closed` — and the next call. The search of each base says in its description that a value of the data of a plan comes from a result such as its own.

4. **Branch.** Once the sessions are over, a branch is created from the revision checked out, and stays checked out. The kept tests, the design state and the file of the plan are committed on it with the identity and the hooks of the repository. The message is `test: add <n> generated Playwright tests`, with one line per test: its path and the title of its scenario, or, for a test kept failing, `- <path>: failing (<cause>) at step <n>`, the number of the step its last run failed at, or, for an unfinished one, `- <path>: unfinished (<check>)`. Nothing contacts a remote, and no existing branch nor the git configuration is changed.

The branch is `oqas/design-<date>` by default, such as `oqas/design-20261113T100000Z`; `branch` gives another name. The date also names the design, its state and its plan; a design that starts in the same second as another one, whose branch or state is already there, as the rounds of a batch may, is numbered after it: `design-20261113T100000Z-2`.

A design that goes on with an earlier one, such as the next turn of a session, is given its branch as `continuedBranch`: that branch must exist, and no other is created. The design checks it out before it reads anything, when it is not checked out already, so that the agent that plans finds the tests it holds among those of the repository and sets aside what they cover; its tests are then committed on that branch. When the last design on that branch was stopped by a limit before it closed every scenario of its accepted plan, the design goes on with it: it opens no session to plan, and writes the scenarios that plan left without a test, as they were accepted, which the journal names. Only a pass of their kind — of an API, visual or of the screens — and of their level takes them; the others plan as usual. With page objects, a stopped design that wrote no test committed none of its page objects either: it is planned again.

## The loops at a glance

Each diagram gives, for a state, the events that may come next, and where each loop ends. The sections below give the rules; the bounds named here are theirs.

### A design

```mermaid
stateDiagram-v2
    [*] --> Checked: the test repository and the knowledge base are in order
    [*] --> Unstarted: one of them is not, the journal names each problem
    Checked --> Planning: the session that plans opens
    Planning --> Writing: the plan is accepted with scenarios
    Planning --> Succeeded: the plan is closed without a scenario (none)
    Planning --> Failed: no plan is accepted — sixth plan refused or session over with no scenario kept, or refused by the review
    Planning --> Stopped: a limit of the autonomy ends the session
    Writing --> Writing: a scenario is closed, the session of the next opens
    Writing --> Stopped: a limit of the autonomy ends a session
    Writing --> Counted: the last scenario is closed
    Counted --> Succeeded: every scenario has a test that counts, a duplicate or a reason
    Counted --> Failed: a scenario has none of the three
    Succeeded --> [*]: the tests, the state and the plan are committed on the branch
    Failed --> [*]
    Stopped --> [*]
    Unstarted --> [*]
```

With `design.passes`, a design is one pass among several (see [The passes of a design](#the-passes-of-a-design)): the next pass starts once this one is over, and none starts after one that was stopped or could not start.

### The plan

```mermaid
stateDiagram-v2
    [*] --> Exploring
    Exploring --> Submitted: propose_plan
    Exploring --> Reminded: the agent stops with no plan accepted
    Reminded --> Exploring: reminded, three times at most
    Reminded --> Closed: fourth stop, with the scenarios kept (session-end)
    Submitted --> Refused: a gate refuses the call
    Refused --> Exploring: the agent fixes what was refused
    Refused --> Closed: sixth call refused in a row (refused)
    Submitted --> Asked: the scenarios pass, are kept or set aside as duplicates
    Asked --> Submitted: propose_plan with the scenarios to add
    Asked --> Closed: propose_plan with no scenario (covered, or none with uncovered)
    Asked --> Closed: third duplicate in a row (exhausted)
    Asked --> Closed: the plan holds as many scenarios as it may (full)
    Asked --> Closed: the session ends (session-end)
    Closed --> Reviewed: the plan holds scenarios
    Closed --> [*]: it holds none
    Reviewed --> [*]: accepted and frozen, or refused by the review
```

A call the gates let through starts the count of refused calls again, and a scenario kept that of the duplicates.

### The test of a scenario

```mermaid
stateDiagram-v2
    [*] --> Open: the session is given the sheet of the scenario
    Open --> Checked: run_test with the whole file
    Open --> Reminded: the agent stops while the scenario is open
    Reminded --> Open: reminded, three times at most
    Reminded --> Closed: fourth stop (SESSION-END), kept as passed when its last run passed, as unfinished otherwise
    Checked --> Open: a check refuses the text (TEST-…)
    Checked --> Ran: the checks accept it, the runner runs it
    Ran --> Passed: the run passed, twice for a test that writes
    Ran --> FailedRun: the run failed, or gave no verdict
    FailedRun --> Open: fewer than three failed runs, the agent repairs
    FailedRun --> Proposed: propose_test with a diagnosis
    Passed --> Proposed: propose_test
    Open --> Proposed: propose_test with unfeasible, confirmed by the same call again
    Proposed --> Open: refused (PROPOSE-…)
    Proposed --> Closed: accepted
    Checked --> Closed: fifth refusal of one code
    Proposed --> Closed: fifth refusal of one code
    Closed --> [*]: passed, failing with its cause, unfinished, duplicate or unfeasible
```

After `Closed`, every call of `run_test` and `propose_test` is refused with `SCENARIO-CLOSED`, and the next scenario is written in a session of its own.

## The knowledge base as a map

The knowledge base tells where to look, without limiting where the agent may look:

- `knowledge_domain` takes a domain. With the domain alone, it gives the sources that hold it, each with its type, the tools of the agent that read it — such as `shop_guide_read_section` for a document — or that no tool of the agent reads it, and how many elements of each kind it holds of the domain, such as `2 tables, 1 view`. With a source too, it gives what that source says of the domain: for a source whose workflow wrote the files of its domains, such as a database, the markdown file of each of its own domains that holds an element of the domain — the role of each table, its columns, its links — cut after 8,000 characters; for any other source, a line per element its card places in the domain. A tool belongs to the knowledge source or the application whose scoped prefix is the longest start of its name.
- `knowledge_list` gives the elements of the knowledge, a line each — its source, its name, the summary of its card and its kind — narrowed by a `kind` (`screen`, `table`, `view`, `operations`, `section`, `folder`), a `domain` or `words`, forty at most, those that echo most words first. An element echoes by its name, the summary of its card and its key fields. Words match without regard to case or accents, a word matching another it begins, or that begins it, when the shorter of the two has four letters or more. When nothing matches, it says so with the kinds of the knowledge: the knowledge is a map, not a limit.
- `knowledge_read` takes a source and one of its elements, and gives the source with the tools that read it, the element with its key fields and the facts of its card, for a table the call that finds one of its rows, the domains it belongs to, and, for a source whose workflow wrote an export, the definition of the element from that export, cut after 8,000 characters.

The tools of a source read the whole source, not only what the knowledge base places in it.

## The screens

A test relies on screens the agent saw. The browser tools are those of `@open-qa-stack/tools`, with what the agent needs to see added to their results:

- opening an address returns the snapshot of the page, each element with the locator a test uses for it, without the reference of each element nor the address of each link, which a test has no use for;
- `click`, `fill`, `select_option` and `check` return the lines of the snapshot that appeared after the action (`appeared`), sixty at most, and those that went (`gone`), twenty at most, with a `note` for each value a field holds that the page does not show beside the fields after the action though a line that went showed it, or, for a value the agent typed, though a screen before showed it beside the fields and the action removed a line beside them, the focus aside, as a search filters a list — such as a full name shown on one screen and searched on another whose search matches a first or a last name only; an action that only adds lines, such as one that tells a field is missing, filtered nothing — unless an action before found it, changing what the page showed beside the fields, the focus aside, while a line there showed it — what was searched matched nothing, and a part of it, such as a first or a last name, may, while a row the search found and an action then removed, such as one deleted, is no such value; the note reads `Nothing beside the fields shows "Ada Brennick" now, though a screen showed it: if you searched it, it matched nothing. Try a part of it, such as a first or a last name.`, and the value, exactly as the field held it, since a search may tell the case, counts as searched in vain until an action finds it; a snapshot of a part of the page, taken with `within`, is not what the next action is compared with;
- a `click` that wrote to the environment — the page sent a request of the method `POST`, `PUT`, `PATCH` or `DELETE` — returns in `wrote` that what it changed stays changed for every run after, and to put it back on the screens or start from data of one's own;
- each of these tools returns in `code` the line a test writes to do the same, as the [browser tools](../../tools/docs/browser-tools.md) give it;
- `goto` and each of these actions return in `action` their number, from 1, in the order they were done, whatever their application, such as `{ "url": "…", "title": "…", "code": "await page.goto(\"/orders\");", "action": 1, "page": "…", "truncated": false }`. The harness keeps each action with its number, its tool, its line of code and the value it typed or chose, when it was given as a text: a plan cites the actions that do its steps (see [The plan](#the-plan));
- each time a snapshot is read, the harness checks on the page, with the browser of the session and without the model, the locator of each element the snapshot gives no locator of its own, for the lines the page did not show before, two hundred at most — by role and exact name for an element with a name, such as a heading or a cell, and by its exact text for an element without one that shows a text, such as a paragraph —: how many elements it designates, and whether the page shows the one it designates. For several, it looks for one of them alone inside the parts of the page that hold the first, the three closest: a part with a name, such as its row or its region, or one told by its role alone, such as its table, a dialog or a form. An element whose locator could not be checked — past that number, or on a page that could not be looked at — is never the element of an expected text;
- the descriptions of `goto` and of the actions say what they return: what the page shows, or what appeared and what went, the line of code, and `"action", its number: a plan cites it in the steps the action does.`

An application without a user interface has no browser tools, and none of what follows that reads the screens applies to it.

### Steps planned before, done again

The harness keeps each action with the call of the tool that did it, its name and its arguments. Once a plan is accepted, the calls of the steps of each of its scenarios are kept for the rest of the design, shared by its passes, its rounds and its repair (`routes` of the options of the designer). A later session that plans is given `replay_steps` when it has the tool of every call of one of them: `{ "scenario": "sign-in", "steps": 2 }` makes again, through the tools of the session, the calls of the first two steps of that scenario, in order, now. Each call is numbered and watched as an action of the agent, so a plan cites the numbers it gives, and what the screens show is read again: the data may have changed since. It answers the steps done, each with the numbers of its actions, and the result of the last call, such as `{ "replayed": [{ "step": 1, "action": "Open the sign-in page", "actions": [12] }], "last": { … } }`, or stops at the first call that fails, and says which in `stopped`. Its description names the scenarios it knows, forty at most, the last planned first. The agent reaches where a journey starts in one call, rather than doing again each action an earlier session did.

## The sources

A plan relies on what the agent read. The tools of the knowledge sources return what they always do; the harness keeps, for each source, every text and number of what its tools returned, each value of the variables the configuration names masked first, up to 200,000 characters, the oldest going first. A call whose result is an error reads nothing. A call of a tool of a source of logs or of source code counts as a look at what a failed run did, and so does a call of a tool of any source for an application without a user interface (see `TEST-LOOK`).

## The browser the person showed

A session asked from a browser of the instance gives the agent that plans and the agent that writes `read_shared_browser`: it reads that browser again, as it is now — its application, its environment, the address and the title of its page, and what the page shows, as its accessibility tree with the locator of each element one acts on, and a screenshot of the page, its passwords masked, for a model that reads images — since the person may have moved on after the request. A screenshot that cannot be taken leaves the text alone, with why. A browser closed since is answered with an error that says to work from what the request tells of it.

## Questions

The agent that plans and the agent that writes may ask a question when the knowledge and the screens leave them between choices, with `ask_question`: the question, and the answers they see, four at most. A design asks five questions at most: past them, the agent is told to decide and say why. A person who asked to be questioned — the option `questionWaitMs` of the design, with an inbox — is asked first: the next message they send within the wait is the answer. Otherwise, or once the wait is over, the **arbiter** answers in their place: an agent of its own, in a session of its own with `give_answer` as its only tool, told what the person asked of the work, what the agent works on and its question. It decides as a demanding tester would, or sends the agent to look where the answer is — the screen, the specification, the data — rather than let it guess. An arbiter that gives no answer leaves the agent to decide. Each question and each answer is written to the journal, with who answered.

## Refusals

Every refusal of `propose_plan`, `run_test` and `propose_test` gives each reason on a line of its own, which starts with `Refused (<code>):`, then ends with `Nothing else was refused.`: the agent fixes all of them at once. The journal gives each reason with its code first, such as `[PLAN-ID] The plan was refused by the harness: …`, so that a trial is scored by counting codes.

The harness counts, for the plan and for each scenario, how many calls each code refused; the count of a scenario starts again when its test runs. From the third refusal of one code, the agent is told only what that gate would accept, after `Third refusal for the same reason. Do this:` (then `Fourth`, `Fifth`): the skeleton of the scenario for `TEST-ONE` and `TEST-STEPS`; for `TEST-VALUE` and `TEST-POLARITY`, every assertion of each step refused, not only of the texts it misses, so that a model does not drop the others, written as the skeleton writes it (see [Writing each test](#writing-each-test)), such as `Step 2 must hold all of these, with its actions:` then `await expect(page.getByRole("row", { name: "ORD-1042 Mira Veldane" })).toBeVisible();`; for `TEST-ACTION`, the lines of code the plan gives for the step, or, when it gives none, those the browser tools last returned; for `TEST-LOCATOR`, the closest elements the screens showed; for `PLAN-DATA`, the tool that reads the source and the last five texts it returned; for `PLAN-SHOWN` of a value the scenario invents that no field held, to type it and expect what the screen answered, with the last line of code that filled a field; for any other code, its first refusal alone. The fifth refusal of one code closes the scenario, and the journal records it as an error. When a run of its test gave a verdict, the text of the last such run is kept as it ended: passed, or failing with the cause `test` and the evidence `closed by the harness after 5 refusals for <code>`, the state giving the code in `closedBy`; the agent is told `Scenario <id> was closed by the harness after 5 refusals for <code>, with the test of its last run: <outcome>.` Otherwise its test is kept as unfinished (see [Design state](#design-state)): the agent is told `Scenario <id> was closed by the harness after 5 refusals for <code>; its test is kept as unfinished.` Either way its session is over. The sixth plan the gates refuse stops the design, as a plan the review refuses does. A plan refused that comes again with the same scenarios and no browser action since is told so once, before its refusals: the same refusals hold, and the agent does what they name or leaves the scenarios out in `uncovered`. Texts a scenario makes go at the same step are told in one refusal.

A text is observed in what the tools returned when, its spaces collapsed and its case aside, it is part of one of their texts; a text shorter than three characters is not checked.

## The plan

No test is run before a plan is accepted: the session that plans has neither `run_test` nor `propose_test`. `propose_plan` takes as many scenarios as the brief needs, each verifying something the others do not — one per business rule, information or behaviour the brief is about; each test carries out one of them. The scenarios are submitted in several calls, and the harness sets aside the duplicates: see [the scenarios of a plan, asked until the brief is covered](#the-scenarios-of-a-plan-asked-until-the-brief-is-covered). A scenario has:

- a slug of its own (`id`), which names the file of its test, a `title` and its `intent`;
- its `kind` — `functional`, `visual`, `accessibility` or `other` — and its `case`: `negative` when the input matches nothing, is wrong or is forbidden, `nominal` otherwise;
- the one `application` it is about, and the `domain` of the knowledge base it comes from;
- the `sources` it relies on, each a source and, when one is named, an element of it; a source is a knowledge source of the environment or an application, whether the knowledge base lists it or not;
- its `data`: each value its test enters, with the source or the application whose tool showed it, or `made-up` for a value it invents;
- its `steps`, one to eight, each an `action` of the user, in `actions` the numbers of the actions of the exploration that did it, in the order a test does them, as the results of the browser tools gave them — none for an application without a user interface; scenarios may cite the same actions, such as those that sign in — and zero to four `expects`, each a `result` in one sentence with the exact texts the screen then `shows` and those it no longer shows (`absent`).

The agent writes neither a line of code nor a locator. Once the gates passed, the harness inscribes the plan: each step gets in `code`, in place of `actions`, the lines of code of the actions it cites, in the order cited; each expect gets in `elements` the element the screens showed each of its texts in — its `text`, its `locator`, and whether it is a `field`, which holds the text as its value — as the skeleton of a test found it before (see [Writing each test](#writing-each-test)). A text no screen showed in an element has no entry: its test finds it by its text. So has a part of the text of an element, which a snapshot gives on a line of the role `text`, such as a sentence of a paragraph that also holds a button: no element shows it whole, and a locator by its exact text would find none. The plan reviewed, kept and written to its file is the inscribed one.

The element of a text comes from the screen of its step alone: for a text expected shown, what the page showed between the last action the step cites and the next action; for a text expected gone, what the actions of the step removed, then any screen seen. A text another screen showed in an element — the same name in a row of a list and in the heading of a profile — is never given the element of that other screen. The locator of each element was checked on the page while the screen showed its line (see [The screens](#the-screens)). The harness takes first an element whose locator designated it alone. Failing one:

- an element whose locator designated nothing the page showed is an error, `PLAN-ELEMENT`;
- an element several share the locator of is asked about, once, in a result of `propose_plan` that is no refusal and starts with `The plan is not accepted yet.`: a **proposal**, numbered, when the harness found the locator of one of them alone, which the agent checks, such as `Proposal 2: "Due" (scenario list-orders, expect 1.1) is shown by 2 elements of shop. The harness proposes to assert it on one of them alone: page.getByRole("region", { name: "Late orders" }).getByRole("heading", { name: "Due", exact: true }). Check that it is the element you mean: if it is, put 2 in accepts. Otherwise expect a more precise text, such as the text of the whole row.`; a **warning**, numbered, when it found none, which the agent confirms when any of the elements will do.

The agent submits the plan again with, in `accepts`, the numbers it accepts. A proposal accepted is inscribed with the locator proposed. A warning accepted, and whatever was left unanswered, is inscribed with the locator they share and their number, `count`: its assertion holds for any of them. Nothing is asked twice, the journal records each question and how it was settled, and a result that asks counts as no refused plan. The actions a scenario of an application without a user interface cites are left out.

The harness numbers the steps from 1, and the expects of step `n` from `n.1`. A source without any tool is held to none of the gates that read it, and a text or a value shorter than three characters is not checked.

Before its gates, the harness takes out of a functional scenario of an application with a user interface what a field only echoes: in a step whose action types — as `PLAN-INPUT` reads it — without joining another action with `and` or `then`, and that another step follows, each text it `shows` that is, spaces and case aside, a value of the data of the scenario that no screen showed beside the fields. The field holds the value whatever the application answers, so that the result is what a later step expects. A text a line beside the fields showed, such as the cell of the row a search found, is what the application answered, and stays. The gates number the expects as the agent wrote them, and pass over one the harness left without a text; the plan reviewed and kept goes without it. The harness does not do it behind the back of the agent: once the plan is accepted, the result of `propose_plan` tells each text taken out, and the journal records it, such as `The harness took "Quill Zed" out of expect 2.1 of scenario search-unknown-customer: the field echoes what the step types.` The last step, and one that types and sends, keep what they show: the application may answer with the value, such as the row of a customer it saved.

A plan is refused, and the agent may submit another, when:

| Code            | Cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PLAN-ID`       | Two scenarios share a slug.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `PLAN-SECRET`   | The plan holds a secret of the configuration — a connection string or the key of the model — in what the agent wrote, in a line of code of an action it cites or in what that action typed: it is written to a file of the test repository. The credentials of the test accounts are no secrets: a plan and a test may hold them. |
| `PLAN-ADDRESS`  | A text a scenario expects, shown or gone, holds an address of the configuration, such as a line of a page that prints the URL of a service: no test may hold a host, and no text of an accepted plan is dropped later, so that the plan is refused while the agent can still leave the text out. Or a step cites an action whose line of code holds such an address — the agent left the screens of its application, for the documentation of an API for one: the test could not be written, so the plan is refused, and the agent told to do the step on the screens of the application or to say in `uncovered` what only another address offers. | `scenario a, expect 1.1, names "BACKEND: http://localhost:8090", which holds http://localhost:8090, an address of the configuration: no test may hold a host. Leave this text out, and expect another text the screen showed after the step, such as a heading, a row or a message.` |
| `PLAN-NEGATIVE` | The plan holds two functional scenarios or more, and none of them is negative; a plan of a later round is not asked one, the rounds before having held them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `PLAN-EXPECT`   | A functional scenario has no expect, or an expect names no text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PLAN-RESULT`   | A functional scenario of an application with a user interface names no text that the agent saw appear on a screen after one of its actions, among those it `shows`, nor go, among those that are `absent`. What the page shows once an address is opened is a result of that action, as what a click made appear is: a scenario that opens a page by its address and expects what it shows passes. The line of a field is no result, whether it appeared or went, empty or not: neither the name of the field nor the value typed counts, and the line changes when the field only gains or loses the focus.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `PLAN-READ`     | A scenario cites a source nothing was read of: no call of one of its tools succeeded, or, for an application with a user interface, no page of it was opened, read or acted on. The refusal names the tool to call.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `PLAN-DATA`     | A value of the data comes from a source or an application, and was observed in nothing its tools returned, or in no snapshot of the application but in a field that holds a value the agent typed: what the agent typed is no value the application gave. The address a click led the application to counts as what it gave, so that the identifier of a record no line of a screen shows may be a value of the data; an address the agent opened itself does not. A value that is the name of a test account is told as such: the actions that sign in give the account by its reference. |
| `PLAN-MADE-UP`  | A value of the data is said `made-up`, and the first line of the screens of an application that held it whole — no letter nor digit right before or after it, so that 300 is not read in 3000 Bern — was no field, or a tool of a knowledge source returned it before a field of a screen held it: the agent read it before it typed it, if it ever did. A source that returns it afterwards, such as a base that holds the row the test saved, read what the test made. The refusal names the source to give instead, such as `{ "value": "Mira Veldane", "from": "shop" }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `PLAN-SHOWN`    | A text a scenario `shows`, or one that is `absent`, was observed on no screen of its application, even a value its test types, which the screen shows once the agent typed it in a field: the refusal names the step and the tool that does it, as its action reads — the one that types for a step that types, enters or searches for a value, the one that opens an address for a step that navigates, goes to or visits a page, the one that clicks for a step that clicks, presses, opens or taps, the browser tools otherwise, such as for a step that selects an option — and says to copy a text that appeared after it, or, for a text that is `absent`, one that went, such as `Do step 2, "Open the order ORD-1042", with shop_click, then copy a text that appeared after it, as the screen gives it.`; for a text it `shows` that is a value it invents (`made-up`), the refusal says to type it and do the step, then to expect what the screen answered, the field only echoing the value. For an application without a user interface, it was observed in nothing any tool returned, and is no part of a value the scenario invents (`made-up`) for a text it `shows`, nor of a value of its data for one that is `absent`. A test finds a text as the screen gives it, which a base may give otherwise. A text that is `absent` and that the screens of the application showed only in a field is refused too: the field keeps what the agent typed whatever the application answers, and the refusal says to expect gone a text the action removed, such as a row the search filtered out.                                                                                                                                                                                                        |
| `PLAN-SHOWN`    | Told once nothing else is refused: a text a step expects shown that the screen did not show after the last action the step cites, while it showed it after another: a test asserts what a step expects once its last action is done. A field shows its value when the agent did not type it, such as an amount the application filled a form with. The step and its expect are of two screens, and a test written from the cited actions would not find the text: the refusal names the action after which the screen showed it, such as `it showed it after the action 6`. |
| `PLAN-INPUT`    | For an application with a user interface, a functional scenario has no data, and the action of a step types a value — it says to type, enter, fill in or search for something, the key Enter aside — which its test could type none of: the refusal says to put the value in data, from the application for one its screens showed or `made-up` for one the test invents, such as `{ "value": "zqxw", "from": "made-up" }`, and that a step that types nothing, such as one that leaves a field empty, says what it clicks instead. A negative scenario that types nothing needs no data. A text a scenario `shows` that the screens showed only in fields is refused too, with or without data: in a value the agent typed, which the field echoes whatever the application answers — the refusal says to expect what the application answered beside the fields — or in the name of a field, which no text of the page holds — the refusal says to expect a text beside the fields, such as a heading, a row or a count. A value a field held that the agent did not type, such as one of a form the application filled, is what the application shows. Whatever the kind of the scenario, an action a step cites that typed or chose a value given as a text — the credential of an account is none — is refused too when the value is neither a value of the data, nor a part of one long enough to be checked, nor empty: the line of code of the action would type what its test may not. The refusal says to put the value in data, or to do the step again with a value of the data and to cite that action; for a value that is the user name or the password of an account, typed as a text, it says to do the step again with the reference of the account in the `fill` tool, and to cite that action. |
| `PLAN-NOMINAL`  | A nominal scenario of an application with a user interface expects `absent` a text that holds a value of its data the agent typed in a field, and that a screen showed beside the fields, while no step before expects the value in `shows`: what it searches for would find nothing. A step before that shows it makes the scenario remove what it made or found. The refusal says to put the text in `shows`, to make the scenario negative, or, when a step removes it, to show it in the step before, and, when the screens found nothing, to try a part of the value, such as a first or a last name. A nominal scenario whose steps type is refused too when a value it types is one the screens searched in vain, as the `note` of an action told it: a nominal scenario finds what it searches. A scenario types the values of its data that the actions of its typing steps name, or, when they name none, each value of its data a field held; a value it only clicks, such as the name of the row it opens, is not typed. The refusal says to replace the value, in data and in the step that types it, by a part of it, such as a first or a last name, that the `fill` tool of the application searched and found, and to expect what it found, or to make the scenario negative.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `PLAN-LEVEL`    | The level of a scenario does not fit what its cited actions went through, or is none of those asked: a `smoke` test that does more than open an address, a `functional` one whose actions went through several screens, a `business` one that stayed on one. The refusal names the screens, by their route, and the level that fits when the plan is asked for it; when it is not, the refusal asks to leave the scenario out and to say in `uncovered` the level it needs, and never suggests a level the plan is not asked for. |
| `PLAN-VISUAL`   | In the pass of the visual tests, a scenario has another kind than `visual`: the other tests of the brief are written already. The refusal says to give it the kind `visual` when it leads to a state of a screen worth comparing with its reference, or to leave it out.                                                                                                                                                                                                                                                          |
| `PLAN-RESTORE`  | A step that `restores` is not one a test can run whatever came before it, see [What a test does to the data](#what-a-test-does-to-the-data): a scenario said to only read has one; a scenario makes a text go and brings it back, and no step says it restores; the step that restores starts with an action that opens no address; or it expects a text the scenario wrote itself, which puts nothing back.                                                                                                                      |
| `PLAN-CALL` | A scenario of the screens cites a call of the API that did not answer a status from 200 to 299, see [Preparing the data through the API](#preparing-the-data-through-the-api): a call prepares the data of a test or puts them back, and succeeds. What an API answers to a wrong call is for a test of the API. |
| `PLAN-LOCATOR`  | For an application with a user interface, a step cites no action, an action no browser tool returned in the session, or one done on another application: the harness could write no code for it. The refusal names the step and says to do it with the browser tools of the application and to give the numbers their results return in `action`, such as `"actions": [3, 4]`; from the third, it lists the last ten actions done on the application, each after its number, such as `2: await page.goto("/orders");`, An application nothing was done on is told once, whatever the number of its scenarios and of their steps: `you did nothing on the screens of shop in this session, and the scenarios a, b, c are about it: …`, with what to do.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `PLAN-START` | For an application with a user interface, the first action a scenario does on a screen, after the calls of the API that prepare its data, opens no address: its test starts on an empty page. The refusal gives that action and says to open the first address of the scenario with the `goto` tool, to do the steps from there, and to cite that action first, with the last action that opened an address as an example. |
| `PLAN-SIGNIN`   | A scenario of a level above smoke acts on an application after the agent signed in to it, and none of its steps cites the actions that signed in: a test starts signed out. The refusal names those actions — the address opened before the credentials, the credentials, and the action that sent them — and says to cite them first in the first step that acts on the application, as the list `"actions"` is written, or to do the steps again signed out for a scenario that verifies what a person who is not signed in sees. Credentials typed then left — an address opened in place of an action that sends them — signed nobody in, and a click or an address that signs out — log out, sign out, se déconnecter, déconnexion — ends the sign-in before it. A scenario that cites more than once an action that types a credential, or the click that sends it, is refused too: its test signs in once, then stays signed in, and would find no form to sign in with again. |
| `PLAN-ELEMENT`  | The only element the screens showed an expected text in has a locator that designated nothing the page showed when the harness looked for it: no element, or one the page hid. The refusal names the text and the locator, and says to take a snapshot of the screen that shows the text and to expect a text as one of its lines gives it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

The sixth plan the gates refuse stops the design (see [Refusals](#refusals)). A plan that keeps these rules goes to `planReview`, one plan at a time. Accepted, it is frozen and kept in a file the design state names (see [The file of the plan](#the-file-of-the-plan)), no other may be submitted, and the agent is told `The plan was accepted.`, what the harness took out of it, then `Next: answer with one sentence. Call no more tools.`: the session that plans is over. Refused, the journal gives the reason, every later call of the agent, whatever its tool, is refused, the agent is not reminded, and the design fails without writing any test or creating any branch. The brief is written to the state and to the file of the plan as it was given.

### The plan of an API

A pass of the API (`api` of the rules of the plan) plans tests that call the API of their application, without a browser. Its agent calls the API with the tool `<application>_call_api` (see the [tool that calls an API](../../tools/docs/api-tools.md)), whose calls the watch numbers among the actions of the session, as it numbers those of the browser, and whose answers it keeps.

Each scenario has the kind `api` and names the `operation` of the contract it verifies, by its method and its path, and the business `rule` it keeps, in one sentence: what the operation does for the business, not only that it answers. Its `case` is `nominal` for the path the operation is for, `alternative` for another path it allows — an optional parameter, another state of the record, another role —, `negative` for the error it answers. Each step cites in `actions` the calls that did it, and each of its expects gives the `status` and the `values` of the body — each a `path` from its root, such as `customer.name` or `items.0.id`, and a `value` — the last call of the step answered. The gates of a screen do not apply; those of an API do:

| Gate | Refused |
|---|---|
| `API-CALLS` | A step cites no call, or a number no call of the API of its application returned. |
| `API-ANSWER` | A status, or a value at a path, the last call of the step did not answer; the refusal says what it answered there, or that the body holds nothing there. |
| `API-OPERATION` | None of the calls the scenario cites was made on its operation, by its method and its path read against its parameters. |
| `API-CASE` | A negative scenario whose last call did not answer an error, a status of 400 or more, or a nominal or alternative one whose last call did. |
| `API-RULE` | A scenario that names no business rule, or a nominal or alternative one that expects no value of a body: it would check only that the API answers. A negative scenario may keep its rule by its status alone: an error body often holds nothing stable, a date and a trace. |
| `API-VOLATILE` | A value the call answered that changed when the tool made it again at once (`changing`), or a value that holds or lies within one that did: a date, a time, a generated identifier. A test that expects it fails at its next run. |
| `API-EFFECT` | A call that writes — `POST`, `PUT`, `PATCH` or `DELETE` — in a scenario said to read, or none in a scenario said to write. |
| `API-DATA` | A `PATCH` or a `DELETE` of a record the scenario did not create: its path does not name it by a value of the answer of the call that created it, such as `/customers/{{2.id}}`. Another test may read that record. |
| `API-CLEANUP` | A record the scenario created — by a `POST`, or a `PUT` on a path of its own — that none of its calls removes, unless it says in `leaves` why it cannot: the API offers no operation that removes it, or forbids it. Such a test is kept apart, as one that leaves data. |

Once a plan passes the gates, a result that holds only in the state the data are in is asked about, once, in a result that starts with `Warning (PLAN-STATE)`: a value of a body taken at a position in a list of records, an array whose items hold an identifier such as `0.id`, and on the screens a text that counts what a list holds, a pager such as `1 - 10 of 42` or a count such as `3 results`. Other tests and runs change them, and a test that expects them fails at a later run though the application did nothing wrong. The agent may confirm one by submitting it again: a test may need it, as when the rule is the order a list is sorted in. What it confirms is then judged once by the agent that reviews the plan, in a session of its own with `report_state` as its only tool (`StateReviewer`), when `design.reviewPlan` is not `false`: what the scenario does not need is refused (`PLAN-STATE`), with its reason; the rest is kept, as the journal says. Without that agent, or when its session fails, each result confirmed is kept.

What a plan of the APIs leaves `uncovered` is the cases of its operations: an entry that names no path of an operation, such as a visual comparison of the screens, is what the other passes cover, and is set aside, as the journal says.

The code of each step is that of the calls it cites, as the tool gave it; the status and the values of its expects are kept on the plan for the test to assert.

## Writing each test

The scenarios are opened one at a time, in the order of the plan; the agent never names one, nor a file. The test of a scenario goes to `<appsDir>/<application>/tests/<domain>/<feature>/<id>.spec.ts`, or `<id>-2.spec.ts`, `<id>-3.spec.ts`… when a file of the repository already has that path. A scenario of the level `cross-application` or `end-to-end` on screens is a journey across applications: its test goes to `<journeysDir>/<application>/<domain>/<feature>/<id>.spec.ts`, under the application it starts in, which the Playwright project `<application>-journeys` runs with the address of that application; where the Playwright configuration is one a team wrote without such a project, it goes with the tests of its application. A journey of APIs goes with the tests of the API it starts in, whose project calls it with its headers. A test reuses the blocks the repository has, and may create those it lacks (see [The blocks](#the-blocks)).

Each scenario is written in a session of its own. Until its session begins, and once the scenario is closed, `run_test` and `propose_test` are refused with `SCENARIO-CLOSED`: `the scenario of this session is closed. Answer with one sentence; call no more tools.`

The sheet of a scenario, which the request of its session ends with, gives its rank in the plan, its id, title, kind, case and application, its intent, its data — for a scenario that writes, the values it invents, which the plan entered already when it explored, with the advice to make one the application keeps unique, such as an email, unique to the run —, the elements of the sources it cites, its file, the blocks it may import, then the skeleton of its test, then the next call:

```text
Scenario 1 of 3: search-order-by-customer — Search an order by customer name (functional, nominal), application shop.
Intent: Verifies that a search by last name finds the orders of the customer.
Data: "Veldane" (shop-db).
Cited: shop-db: public.orders.
File: apps/shop/search-order-by-customer.spec.ts

import { expect, test } from "@playwright/test";

test("Search an order by customer name", async ({ page }, testInfo) => {
  await test.step("1. Search the orders of Veldane", async () => {
    await page.goto("/orders");
    await page.getByRole("textbox", { name: "Search orders", exact: true }).fill("Veldane");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    // Expect 1.1: The search lists the order of Mira Veldane only.
    await expect(page.getByRole("textbox", { name: "Search orders", exact: true })).toHaveValue("Veldane");
    await expect(page.getByRole("cell", { name: "ORD-1042", exact: true })).toBeVisible();
    await expect(page.getByText("ORD-1057")).toBeHidden();
    await testInfo.attach("1", { body: await page.screenshot(), contentType: "image/png" });
  });
});

Next: check the skeleton of search-order-by-customer against its steps, complete what a comment asks, then call run_test with the whole file.
```

The skeleton parses and keeps the default charter and the gates below as it is: one `test.step` per step of the plan, titled by its number then its action, with the lines of code the plan gives for it — or, for a step the plan gives no code for, such as one of an application without a user interface, the comment `// Do: <action>. Copy the code lines the browser tools returned.` — and an assertion of each text of its expects, on the element the plan gives for it. The harness found that element when it inscribed the plan, on the screen of the step, the last seen first: the element named by the text, by its locator in the snapshot or by its role and name, or the element without a name that shows the text and nothing else, such as a paragraph, by its exact text (`toBeVisible`); else an element whose line holds the text and gives its locator (`toBeVisible` when the locator names the text, `toContainText` otherwise); else the field whose value is the text (`toHaveValue`), a field holding what the agent typed whatever the application answers; else the text itself (`getByText`), which the harness could count nowhere and the page may hold in several places: one a user sees is enough, `await expect(page.getByText(<text>).filter({ visible: true })).not.toHaveCount(0);`. That last form is the weakest, kept for what nothing else finds: an element the page holds hidden is none. A text expected gone is looked for first in the lines the actions of its step removed, never in a field, and asserted `toBeHidden()`. A text on an element several share the locator of is asserted by their number, without any position: `await expect(<locator>.filter({ visible: true })).not.toHaveCount(0);` for one the screen shows, `await expect(<locator>).toHaveCount(0);` for one it no longer shows. The agent may find its element better, never change the text. The screenshot of each step is there when the `screenshots` option says so, as the solo command does while the rule `PW-SHOT-01` of the charter is active.

A step that arrives on another application than the step before it — the first step, on another than that of the test — and expects a text to show there checks a relay before its assertions: a `test.step` titled `Relay from <application> to <application>`, which the report then names, polls with `expect.poll` until that application shows the first such text, a field holding it as its value. When the step ends by opening an address, each try opens it again, for what was done on the first application may take a while to reach the second. The poll waits as long as the assertions of the repository do, `expect.timeout` of its Playwright configuration:

```ts
await customerDeskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_CUSTOMER_DESK).href);
await test.step("Relay from shop to customer-desk", async () => {
  // What was done on shop reached customer-desk: poll until it shows it.
  await expect.poll(async () => {
    await customerDeskPage.reload();
    return customerDeskPage.getByRole("link", { name: "Ticket 12", exact: true }).filter({ visible: true }).count();
  }).toBeGreaterThan(0);
});
```

When the run comes, a test that failed in that step is `failed`, and its verdict names the relay: `The relay from shop to customer-desk did not hold: …`. A network error towards an application that a check after the run finds unreachable is `blocked`, and `indeterminate` when it answers again: a relay never fails for an application that does not answer. Read in steps, the test tells the relay it checks and each block it calls, with its state and its duration.

`run_test` takes the whole text of the file, checks it, then runs it against the application. The checks come in tiers; the first tier that refuses gives all its reasons, and a text refused is not run:

| Tier | Code              | Cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | `SCENARIO-CLOSED` | No session is writing a scenario: its session has not begun, or the scenario is closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 1    | `TEST-STOP`       | The test of the scenario already failed three runs: it is closed with a diagnosis.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 1    | `TEST-SAME`       | This very text already ran and did not pass. The refusal names both ways out: `diagnosis` when the application is at fault, `unfeasible` when nothing in the test can get past the failure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 1    | `TEST-LOOK`       | The last run failed, and since then the agent called no browser tool of the application, nor any tool of a source of logs or of source code; for an application without a user interface, no tool of any source. The refusal names the tools there are to look with; with none, the gate does not apply.                                                                                                                                                                                                                                                                                               |
| 2    | `TEST-SYNTAX`     | The text does not parse as TypeScript; the first syntax error, with its line and column.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2    | `TEST-IMPORT`     | The file imports a package the `package.json` of the test repository does not declare, a platform package included, a module whose name is computed, a relative path that leaves the repository, or another `.spec` or `.test` file. The team chooses the tools its tests may use, such as `@axe-core/playwright` for accessibility, by declaring them; without any declared, only `@playwright/test`.                                                                                                                                                                                                 |
| 2    | `TEST-FILE`       | The test writes a file: `saveAs`, `storageState`, `pdf` or any `path` option. What the runner keeps goes to its own folder.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2    | `TEST-ADDRESS`    | The test holds a user interface, an API or a contract URL the configuration declares, written in full or by its host. Tests reach an application by paths relative to the base URL that the Playwright configuration gives.                                                                                                                                                                                                                                                                                                                                                                            |
| 2    | `TEST-VARIABLE`   | The test reads an environment variable no run sets, such as a credential the agent made up, which would be `undefined` at every run. A test reads only the name of the environment, the base addresses of the applications and of their APIs, the credentials of the test accounts and the keys of the APIs, as the configuration names them; the refusal lists them. |
| 1    | `TEST-SECRET`     | The test holds a secret of the configuration, a connection string or the key of the model. It is refused for it before anything else is read of it, so that no later refusal quotes a part of the secret. The credentials of the test accounts are no secrets. |
| 3    | `TEST-ONE`        | The file does not hold exactly one `test(…)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 3    | `TEST-STEPS`      | The `test.step` calls that no other step holds are not one per step of the plan, in its order, each titled by its number, a dot and a space, such as `2. Search the orders of Veldane`; the rest of a title is free.                                                                                                                                                                                                                                                                                                                                                                                   |
| 3    | `TEST-RELAY`      | A step that arrives on another application holds no `test.step` titled `Relay from <application> to <application>` with an `await expect.poll(…)` statement whose subject holds the text the skeleton polls for. The refusal gives the step to hold. |
| 3    | `TEST-VISUAL`     | A step of a visual scenario does not compare the whole page with its references as the skeleton does: its image at the tolerance of the plan, `await expect(page).toHaveScreenshot({ fullPage: true, …, maxDiffPixelRatio: … })`, then its accessibility tree, `await expect(page.locator("body")).toMatchAriaSnapshot()`. A zone that changes is added to `mask`; the comparison is never held to one element nor to what the window shows, and the tolerance never raised.                                                                                                                                                                                                                               |
| 3    | `TEST-ACTION`     | A step of the test acts on nothing: none of its calls navigates, clicks, types, presses, checks, chooses, hovers, drags or gives files, calls the client of the API (`request`), nor gives the page or that client to a function other than `expect`, such as a block that signs in. The refusal names the action of the plan and gives the lines of code the plan holds for the step, or, when it holds none, those the browser tools last returned, five at most, the last first, such as `await page.getByRole("button", { name: "Search", exact: true }).click();`.                                |
| 3    | `TEST-VALUE`      | A text an expect of step `n` names, in `shows` or `absent`, is observed in no string of an `expect` statement of the step `n` of the test: neither in its subject, the first argument of `expect`, such as the name of a locator, nor in what its matcher is given. The message of an `expect` holds no text, nor does a statement whose subject chains `.or(…)`, which may pass on the other element.                                                                                                                                                                                                 |
| 3    | `TEST-POLARITY`   | A text the screen `shows` is held only by negative statements — `.not`, `toBeHidden`, `toHaveCount(0)` — or a text it no longer shows only by affirmative ones.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3    | `TEST-TAUT`       | A text matcher — `toHaveText`, `toContainText`, `toHaveValue` — expects a text that the locator of its own subject finds the element by: it can only pass.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3    | `TEST-TYPED`      | A string given to `fill`, `type`, `pressSequentially` or `selectOption` is neither empty, nor a value of the data of the scenario, nor a part of one of three characters or more. A scenario without data types nothing: the refusal says to remove the line rather than ask for a value the frozen plan cannot give, and, when it is the only action of its step, to click the same field in its place, such as `await page.getByRole("textbox", { name: "Search", exact: true }).click();`.                                                                                                          |
| 3    | `TEST-LOCATOR`    | The test uses a locator by role, text, label, placeholder, test id, title or alternative text that is none of the skeleton of its scenario — the same role and the same name or text, which the plan gives — and that no snapshot of the session showed: the role at the start of a line, and the name or the text observed in a line, the same or another — the name of a row is that of its cells. A name or a text given as a regular expression or a variable is not checked. The refusal gives the lines of the screens closest to those locators, five at most: the same role, or a shared word. |
| 4    | `TEST-CHECK`      | A finding of the `check` option, a `TestCheck` such as the `CharterCheck` of the harness, with its line, its column and the rule of the charter or the code of the compiler, then the example of the rule when it has one: `Line 12, column 9 (rule PW-WAIT-01): Unexpected use of page.waitForTimeout(). Example: …`.                                                                                                                                                                                                                                                                                 |

A text the checks accept is run with the `runner` option, a `TestRunner` such as the `TrialRunner` of the harness. The agent is told the verdict of each of its tests and, for one that did not pass, its error, cut past 1,500 characters, the `test.step` that failed, the path of its trace, and the instant from which the logs of the services tell what happened; then one hint, picked by what the run stopped on, after, for a test that types no credential of an account and failed on a page that asks for a password, that it starts signed out and must sign in at its first step; when the runner gave the page at the failure, the elements of that page that held each text the step that failed expects shown, beside the fields, three at most, and the texts it showed nowhere; and how many runs of the scenario failed, out of three; then the next call. The lines of the page at the failure count as lines the screens showed, so that a test may find an element of it. A run that could not happen, or gave no verdict, counts as failed.

| Class        | Read from the error                                                                                                                                                      | Hint                                                                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `strict`     | `strict mode violation`                                                                                                                                                  | Start from the parent the snapshot shows, or use the full name.                                                                                                                                                                                              |
| `navigation` | `net::ERR_`, `page.goto:`, a navigation timeout                                                                                                                          | Check the path; a test uses a path relative to the base URL.                                                                                                                                                                                                 |
| `assertion`  | A matcher of `expect(locator)` or `expect(page)` that failed, whether the element was found or not, or another `expect` whose error gives what was expected and received | What the application shows, cut past 200 characters, and what the plan expects, which stays: check the locator and the wait, or diagnose; when the locator found no element, that it found none, to point it at the element of the page that shows the text. |
| `locator`    | A timeout waiting for an element, on an action                                                                                                                           | The element is not on the screen at that step: redo the steps before it with the browser tools.                                                                                                                                                              |
| `other`      | Anything else                                                                                                                                                            | Read it, and look at the page at that step.                                                                                                                                                                                                                  |

A test writes no file. A visual test compares a page with its references: its image with `toHaveScreenshot`, at the tolerance of the plan, and its accessibility tree with `toMatchAriaSnapshot`, a `.aria.yml` file beside the image. Its references are made at its first run, committed with the test, and listed in the design state.

`propose_test` closes the scenario open with the text of its last run that gave a verdict, which is not run again; the agent is told how it ended, such as `Scenario list-orders closed: passed.`, then `Next: answer with one sentence. Call no more tools.`: its session is over, and the next scenario is written in another. The calls of `run_test` and `propose_test` run one after the other, even those of one turn, each seeing the run the previous one recorded. It is refused when:

| Code             | Cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROPOSE-RUN`    | The test of the scenario has not run, or its last run gave no verdict — it could not run, or was `not_run`, `skipped` or `blocked` — and fewer than three of its runs failed. With three, the scenario is closed with its last run that gave a verdict, under the rules below, or, when none did, with its test kept as unfinished (`TEST-STOP`), which the journal says.                                                                                                                                                                                                                    |
| `PROPOSE-DIAG`   | The last run failed, and no `diagnosis` is given.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `PROPOSE-EARLY`  | The cause is `test`, and fewer than three runs failed: the test is repaired first, or closed `unfeasible` when nothing in it can get past the failure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `PROPOSE-CAUSE`  | The cause is `application` or `plan`, and the last run did not fail on an assertion: it stopped before any check of the application; or its assertion found no element, and the page at the failure showed, beside the fields, each text the step that failed expects shown that the error names, and none that the step expects gone: the assertion looked in another element, and the refusal gives an assertion on the element that held the first. A matcher of the page, such as `toHaveURL`, or one that found its element, such as a negative one, says nothing of where the text is. |
| `PROPOSE-SECRET` | The evidence of the diagnosis holds a secret of the configuration, a connection string or the key of the model. |
| `PROPOSE-UNFEASIBLE` | The agent gives the scenario up with `unfeasible` and its reason: no test can do what the scenario asks. A warning the first time, since the scenario then has no test — the same call again confirms it; a refusal when its test passed. |
| `PROPOSE-CONFIRM` | A warning, told once per scenario: the cause is `application` or `plan` while runs are left. The plan was accepted on what the application showed when its steps were done, so the agent is asked to compare the test with the plan and repair it; the same call again confirms the diagnosis. |
| `PROPOSE-CLEANUP` | `cleanup` is given, and the scenario tried no cleanup that touched a row and undid what its test wrote, or its last run does not run the cleanup kept, which the refusal gives: see [the cleanup of a test that writes](#the-cleanup-of-a-test-that-writes). |

Every refusal leaves a way out: a run that fails again counts, a scenario with three failed runs may be closed with the cause `test`, or is closed with its test kept as unfinished when none of its runs gave a verdict, and a scenario refused five times for one reason is closed by the harness, its test kept as its last run that gave a verdict ended, or as unfinished.

### The cleanup of a test that writes

A test that writes leaves data behind. Best, it makes data of its own, such as a name no other run uses, which it may leave; else it removes them at its end through the API or the screens; and only when neither can, with SQL. A PostgreSQL source with `writes: "cleanup"` lets the agent that writes a test that writes try that SQL. Before the first run of such a test, the harness reads, for each such base, how many rows were inserted, updated and deleted in each table, from the statistics PostgreSQL keeps (`pg_stat_user_tables`): they cost the same whatever the size of the tables, and nothing counts their rows. A server publishes them a few seconds late, so they are read again, a second apart, until eleven readings agree, thirty readings at most. When they cannot be read, the journal says why, as an error. The session of the scenario then has `try_cleanup`, with the identifier of the source and the statements, in order. Each statement is one `DELETE FROM` or `UPDATE` of one table, with a `WHERE`, without a semicolon, and none of `DROP`, `TRUNCATE`, `ALTER`, `CREATE`, `GRANT`, `REVOKE`, `COPY`, `INSERT`, `MERGE`, `CALL`, `DO`, `EXECUTE`, `VACUUM`, `LOCK` or `RETURNING` outside literal strings, quoted names and comments; one that is not is refused before it reaches the base. The statements then run in a transaction that is always rolled back, each waiting two seconds at most for a lock. The agent is told how many rows each touched, with the first ten, every value cut at 80 characters; what the transaction did to each table, cascades included (`pg_stat_xact_user_tables`); and what the test wrote since before its first run: the statistics read again, less what they were before and what the trials of the scenario did, which they count though they were rolled back. A cleanup that removes from a table more rows than the test added takes rows it did not create; one that removes fewer leaves some; one that updates more rows than the test changed changes rows it did not. Each is said, table by table. Nothing is kept in the base.

The last trial of the scenario that touched rows and undid what the test wrote, table by table — or that could not be compared, when the statistics could not be read before — is the cleanup kept for the scenario; the journal says each trial kept. The test runs it itself, at its end, so that it plays with Playwright alone, in a pipeline as on a desk: `propose_test` with `cleanup: true` first makes the test repository ready — it writes `database-cleanup.ts` at its root, and, when its `package.json` names no `pg`, installs `pg` and `@types/pg` at exact versions as development dependencies, the manifest and the lockfile kept to be put back if the design commits nothing — then, while the last run of the test does not run the statements kept, it is refused with the post-script to add, as the test writes it:

```ts
import { cleanDatabase } from "../../../../database-cleanup.ts";

test.afterAll(async () => {
  await cleanDatabase("SHOP_DB_URL", [
    { sql: "DELETE FROM orders WHERE reference = 'place-order-7f3a'", rows: 1 },
  ]);
});
```

`cleanDatabase` reads the connection string from the variable of the source, runs the statements in one transaction, each waiting two seconds at most for a lock, and commits only when none touched more rows than its trial; else it rolls back and fails the hook. Once the test runs it and passes, `propose_test` keeps the cleanup with the test, in `cleanup` of the state: the source, its variable, the statements, what the trial told and its date. Without a trial kept, `propose_test` with `cleanup` is refused (`PROPOSE-CLEANUP`); without `cleanup`, the test is kept without one. A run of a test that calls `cleanDatabase` is refused before it starts (`TEST-CLEANUP`) when its statements are not those of a trial kept, let one touch more rows than its trial, or are written otherwise than the harness gives them: a test never runs SQL the harness did not try.

Only PostgreSQL is tried this way: another engine has no post-script in SQL until its source has a type.

The harness journals what the session of a scenario looks at beyond its sheet: each call of a browser tool or of a tool of a source is an entry `[SHEET-BEYOND] Scenario <id>, before any failed run: <tool>.` or `… after failed run <n>: <tool>.`, and the session ends with `Scenario <id>: <n> calls beyond its sheet.`, even for none. Doing again an action of the sheet — the tool returns a line of code the sheet gives — is no such look. A look before any failed run is a gap of the plan, which left the writer something to find; a look after a failed run is the one a repair needs.

A plan covers its brief: each business rule, each information and each behaviour the brief is about has a scenario that verifies it, and the instructions of the agent that plans say so. What no scenario covers is said, never left out in silence. A brief may ask what the application does not let a test do, such as an action no screen offers. The agent that plans says so in `uncovered` of `propose_plan`, each entry with what the brief `asked` and the `reason` — what it saw of the application or read of its sources, or that the plan has no room for it — in as many words as it takes, rather than plan a neighbouring test in its place without a word. The harness keeps it with the plan, writes it in the file of the plan under the heading `Not covered`, journals it as an error — `The plan does not cover what the brief asks: …` — and gives it in the outcome of the design, so that the command prints it. It holds no secret, as the rest of the plan.

### The test of an API

The test of a scenario of the kind `api` goes to the folder `api` of the tests of its application, `<appsDir>/<application>/tests/api/<domain>/<feature>/<id>.spec.ts`: the Playwright project `<application>-api` of the test repository, whose `baseURL` is the address of the first API of the application ending with a slash — `OQAS_API_URL_<APPLICATION ID>`, or else that of `oqas.json` —, and which opens no browser. The project of the application leaves that folder out. The path of each call is relative to that address, without its leading slash, so that the path of the address, such as `/api/`, is kept.

A test repository whose `playwright.config.ts` has no such project — one made before the projects of the APIs — would run a test of an API with the address of the screens. When the harness wrote that configuration, as its opening comment tells, the pass brings it up to date on the branch of the design, committed with its tests, for the person to see when they review the branch; the journal says so. A configuration a team wrote is theirs: the pass then writes no test, and its journal says what to add to it.

Its sheet names the operation and the business rule, and why the scenario leaves its data when it does. Its skeleton takes the `request` fixture alone; each step makes its calls as the tool gave them, then asserts the status and each value its expects name on the last of them:

```ts
test("Create a customer", { tag: ["@level-functional", "@kind-api", "@case-nominal", "@data-write"] }, async ({ request }, testInfo) => {
  const { body1 } = await test.step("1. Create the customer", async () => {
    const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });
    const body1 = await response1.json().catch(() => undefined);
    await testInfo.attach("1", { body: JSON.stringify({ method: "POST", url: response1.url(), status: response1.status(), body: body1 }), contentType: "application/json" });
    // Expect 1.1: The customer is created active.
    expect(response1.status()).toBe(201);
    expect(body1.customer.active).toBe(true);
    return { body1 };
  });
  try {
    await test.step("2. Read the customer", async () => { /* … */ });
  } finally {
    await test.step("3. Remove the customer", async () => {
      const response3 = await request.delete(`customers/${body1.id}`);
      await testInfo.attach("3", { body: JSON.stringify({ method: "DELETE", url: response3.url(), status: response3.status() }), contentType: "application/json" });
      // Expect 3.1: It is removed.
      expect(response3.status()).toBe(204);
    });
  }
});
```

Before its assertions, each step attaches to the report, under its number, what its last call exchanged — the method, the address, the status and the body answered —, so that a step that fails still tells what the API answered; the console shows it in place of the page. A step returns the bodies a later step reads. The steps from the one that removes what the scenario created run in a `finally` once the step that created it is over, so that a test that fails after it still removes its record; a test that fails at the step that creates may leave it. A scenario that says in `leaves` why it cannot remove what it creates bears the tag `@data-leaves`, beside `@data-write`: `npm run test:leaves-data` runs those tests, `npm run test:api` every test of an API.

The gates of every test apply — one test, its steps in order, a call in each step, the charter, the compiler —; those that read a screen find nothing to read. Two are its own:

| Gate | Refused |
|---|---|
| `TEST-BROWSER` | A function of the test takes `page`, `context` or `browser`: a test of an API opens no browser. |
| `TEST-ANSWER` | A status or a value an expect of the plan names that no assertion of its step holds, with `toBe`, `toEqual` or `toStrictEqual`. In a scenario that writes, a made-up value may be expected through a name or a template, since the test makes it unique to its run. The refusal gives every assertion of the step. |

When a run fails, the agent is told to read what the API answered at the failed step, and to fix the form of a call or of an assertion; an expected status or value is never changed.

### The blocks

The blocks of the test repository are read at the start of each design, as `GET /api/blocks` gives them (see the [catalogue of the blocks](../../../apps/api/docs/blocks.md)). The sheet of a scenario tells, after its file, those of the applications it acts on: for each, how a test calls it, the title of its step, the module the test imports it from and its description; neither its code nor what the catalogue keeps apart. A step that does what a block does imports it and calls it, rather than write its actions again:

```text
Blocks of these applications: a step that does what one does imports it and calls it, rather than write its actions again.
- openOrders(page: Page) => Promise<void>, step "Open the orders", from "../../../blocks/orders.ts": Opens the orders.
```

The design state gives, in `blocks`, the blocks each test reuses, as `<application>/<name>`: those of the files of blocks it imports, as the catalogue counts them. The journal names them once the tests are written: `Blocks the tests reuse: apps/shop/tests/orders/listing/list-orders.spec.ts (shop/openOrders).`

A journey across applications, a scenario of the level `cross-application` or `end-to-end`, is told first on its sheet that it is written with blocks: each step that does a business action of one application calls a block of that application, and one no block does is created. A test creates blocks with `blocks` of `run_test`, given again with each run: for each file, the application whose blocks folder it goes to, its name, its whole text and why it is created, what no block of the sheet does. The files are written at `<appsDir>/<application>/<blocksDir>/<file>` before the test runs, and checked first:

| Code           | Cause                                                                                                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BLOCK-PLACE`  | The file is for an application the scenario does not act on, its name is not a slug then `.ts`, or it is given twice.                                                                  |
| `BLOCK-FILE`   | The file is in the repository already: a design never changes a block file it did not create.                                                                                         |
| `BLOCK-CODE`   | Its text holds what the text of a test may not: a secret, an address of the configuration, a variable no run sets, a file written, an import out of the repository or of another test. |
| `BLOCK-SYNTAX` | It does not parse.                                                                                                                                                                     |
| `BLOCK-STEP`   | It exports no function, or a function whose body does not return its step, `test.step`, with a written title.                                                                        |
| `BLOCK-IMPORT` | It imports a file of tests.                                                                                                                                                            |
| `BLOCK-ID`     | One of its blocks bears the identifier, the tag `@oqas-id`, of another block: a block created is given its own.                                                                         |
| `BLOCK-NAME`   | One of its blocks has the name of another block of its application; the refusal names that one, to import when it does the same.                                                     |
| `BLOCK-TITLE`  | One of its blocks has the title of another block of the repository, which reports could not tell apart; the refusal names that one.                                                    |
| `BLOCK-UNUSED` | The test does not import it; the refusal gives the module to import it from.                                                                                                          |

Once its blocks pass, a journey across applications that imports no block, of the repository or given with the run, is refused with `JOURNEY-BLOCKS`: the agent is told to make each business action of an application a block of that application.

Each block of a file given bears its identifier before the file is written: the tag `@oqas-id <uuid>` of its documentation comment, added to the comment it has or written for it, which keeps its state when its title, its name or its file change. A file refused is put back as it was, and the test does not run. The files an earlier run of the scenario gave and a later one does not are put back too. Once the scenario is closed, the blocks of the run of the text kept stay, and are told to the next scenarios with those of the repository; the files of the other runs are put back, as are all of them when the scenario keeps no text it ran. The design state gives, in `createdBlocks` of its test, each block it created, with its application, name, title, file and why; the journal names them: `Blocks the tests create: <test> (<application>/<name> in <file>: <reason>).` They are committed with the tests. What a block does on the screens is checked by the run of the test that calls it, not by the gate of the locators.

### The review of a test for coherence

A rule of the harness measures the steps of a test, their titles, the texts expected and the locators. Whether the test verifies what its scenario means is a matter of meaning, asked of an agent of its own: the coherence reviewer, in a session of its own, with the scenario, the test and `report_findings` as its only tool. It sees nothing of the session of the agent that wrote the test, reviews neither duplicates nor the quality of the code, and is told that a doubt is no finding. Its report ends its session: once the harness recorded it, the model is not called again to say so. The same holds for the code reviewer and for the reviews of a plan.

With the option `reviewTests` (the key `design.reviewTests` of the configuration, `true` by default), a test that passed is reviewed when its scenario is closed:

| What the reviewer says | What the harness does |
|---|---|
| Nothing | The test is kept, with its review. |
| Findings, five at most, each a place and a sentence | They are told once to the agent that wrote the test, as the warning `TEST-COHERENCE`. It repairs the test and runs it again, or proposes it again as it is. |
| Findings again, on a text repaired or kept | The test is kept as passed, with the findings, for a person to decide: nothing is told twice. |
| No answer: its session failed, reached a limit or ended without a report | The journal says so, and the test is kept without a review. |

The reviewer refuses no test alone. Its last review is kept with the test in the design state, as `review`: its date and its findings, none when the test is coherent with its scenario. A text is reviewed once: proposed again unchanged, it is not read again.

### The reference of Playwright

The agent that writes a test and the agent that reviews its code are held to the Playwright the tests run with, not to the one they remember. Both get `playwright_search` and `playwright_read`, the [tools that read the reference](../../tools/docs/knowledge-tools.md#the-reference-of-playwright) of its API in the packages the test repository installs: what a method does, how it is declared and each of its options, at that very version. A member the reference does not have does not exist there. The reviewer is told to read a method before it says one does not exist or names one to write instead; the agent that plans writes no code, and has neither tool.

### The review of the code of a test

A third agent reviews the quality of the code, whatever the plan: the code reviewer, in a session of its own, with the test and `report_quality` as its only tool. Its instructions are its prompt followed by what the caller says of the test charter, as those of the agent that writes are — `reviewerCharter` of the harness —, and the review is done when the option `reviewCode` of the designer asks for it: the command asks unless the key `design.reviewCode` of the configuration is `false`.

It is told what is fixed and is no finding — what the harness writes from the plan: the title and the tags, the steps and their titles, the comments of the expects, the screenshots, the locators, the texts asserted and the values typed — and what it reviews: a rule of the charter the test breaks, which it cites, code that hides a failure, code that does nothing or twice, code a person reads badly. Each finding says what it concerns:

| A finding concerns | What the harness does with it |
|---|---|
| `test` | It is told once to the agent that wrote the test, as the warning `TEST-QUALITY`, with the rule it breaks when it names one. The agent repairs the test and runs it again, or proposes it again as it is. |
| `plan` | It is not told to that agent, which cannot change what its plan fixed: a value asserted that changes with time or with the data of the environment, such as a date or a count of rows. It is kept for a person. |

The two reviews of a test run one after the other when its scenario is closed, coherence first, and what both found is told in one warning. The last review of the code is kept with the test in the design state, as `quality`: its date and every finding, those of the plan included. As the review of coherence, it refuses no test alone, reviews a text once, and is left out, the journal saying so, when its session fails.

### Every scenario accounted for

The agent that writes a test may find that no test can do what its scenario asks: a step the application does not offer once tried, an environment that does not allow it. It says so with `propose_test` and `unfeasible`, with its reason, rather than force a test. The scenario is then classed `unfeasible`, by the agent, with the reason and the date, and its last text is kept in the state; it is not run.

The harness, not an agent, counts once the sessions are over: each scenario of the plan has a test that counts — passed, or failing because of the application —, or is a duplicate of another test, or was given up with its reason. A design succeeds when the count is right, and the journal names each scenario given up with why. A scenario left without any of the three — its session ended, its runs gave no verdict, its test fails by its own fault — makes the design fail, as before.

### The pyramid of tests

Each scenario has a `level`, its place in the pyramid of tests, and the request of the session that plans names the levels asked, those of the key `design.levels` of the configuration:

| Level | What a test of it verifies | What the harness holds it to |
|---|---|---|
| `smoke` | The application answers. | Its actions only open an address. |
| `functional` | One behaviour of one screen, a scenario each. | Its actions stay on one screen. |
| `business` | A whole journey ends as it must. | Its actions go through two screens or more. |
| `cross-application` | An action in one application has its effect in another. | Its actions were done on two applications. |
| `end-to-end` | A journey goes through three applications or more. | Its actions were done on three applications or more. |

A screen is told by its route, as the browser tools say where the page is after an action: `/customers/:id` for the page of any customer. When the harness asks what the brief still needs, it names the levels asked that no scenario kept is of.

A test of one of the two upper levels acts on several applications. Its scenario still names one `application`, that of its folder and of its base address; the harness reads the others from the actions it cites and writes them in the plan as `applications`. Such a test opens a tab for each other application, in the same browser context, as the exploration has a page for each: what is under way on one stays as it is while the test acts on another. The skeleton opens the tabs (`const deskPage = await context.newPage();`), the lines of code of the actions done on another application act on its tab, and an address is opened there on the base address the runner gives for the application, such as `await deskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_DESK).href);`. A tab is empty until an address is opened on it: the first action cited on another application opens one (`PLAN-START` otherwise), and the test comes back to a tab without opening it again. A step is of the application its last cited action was done on, and its expects are asserted on that tab. The screens of all its applications are taken as one: an expected text may come from any of them, and the session that writes its test has the browser tools of each. A scenario of a lower level that cites an action of another application is refused as before.

### The passes of a design

`DesignPasses` designs the tests of a brief in passes, one after the other, as `design.passes` of the configuration says. A pass is a whole design: a plan, then the test of each of its scenarios.

| `design.passes` | The passes |
|---|---|
| `by-level` | One for each level asked, from the base of the pyramid to its top: the agent that plans is asked for that level alone. |
| `single` | One for every level asked. |

With `design.apiTests`, each pass of the screens is followed by a pass of the APIs of the same levels (`api` of the options of the designer), save those across applications, `cross-application` and `end-to-end`, whose scenarios no API holds alone: its agent is given `<application>_call_api` for each application that has an API in the environment, and no tool of the browser; it plans the [plan of an API](#the-plan-of-an-api), whose tests the [request fixture](#the-test-of-an-api) writes. It reads, and is compared with, the tests of the APIs the repository has alone, in the folders `tests/api`: a test of an API never stands for a test of the screens of the same rule, nor the other way round. Where no application has an API in the environment, the pass does nothing, and says so; so does a pass of the screens where none has a user interface (`apisApart` of the options of the designer), such as a run scoped to an application that is an API alone. The journal names it `Pass api functional: 2 tests.`

With `design.visualTests`, a last pass plans visual tests alone: a scenario of another kind is refused there with `PLAN-VISUAL`, and each of its tests is held to `TEST-VISUAL`.

Each pass commits its tests before the next one starts, on a branch made from that of the pass before, so that a pass reads what those before it wrote. The passes stop at the first one a limit cut short, or that could not start: it leaves nothing the next could build on. The journal ends each pass with a line such as `Pass functional: 4 tests.`, and what the passes gave is told together: their tests in the order of the passes, the branch of the last one that wrote a test, and what each left `uncovered`.

### The tests the repository already has

The agent that plans is told of the tests the repository already has, whoever wrote them, by two tools:

| Tool | What it gives |
|---|---|
| `tests_list` | Each test: its path, its title, its tags and the titles of its steps. With `about`, those whose path or tags hold that word, such as an application or a domain. |
| `tests_read` | The text of one of them, by its path, cut at 6000 characters and then said `truncated`. |

A scenario is compared with the tests earlier designs wrote, as it is with the scenarios of its own plan: by the code, then by the agent that reviews the plan. One a test already covers — the same steps with the same values, and nothing expected that the test does not expect — is set aside with the check `PLAN-EXISTING`, and `setAside` names the file of that test. Only a test that passed, whose file is still there and whose plan can be read covers anything.

### The rounds of one design

A design may be made in several rounds, each a design of its own that plans what the tests of the rounds before leave out. `new DesignRounds(options, limits, round, visual).run()` makes them, one after the other, and gives what they gave together, with `batch`: the new tests of each round, those of the batch, and why it made no more rounds.

| `batch.endedBy` | When |
| --- | --- |
| `tests` | The batch wrote the tests it may: `limits.maxTests`, or no bound when it is `null`. |
| `idle-rounds` | `limits.maxIdleRounds` rounds in a row brought no new test. A new test is one that passed, or fails because of the application, at a path no round before gave; a round that brings one starts the count again. |
| `guardrail` | `limits.deadline` passed once a round was over: no other is started, and the tests of the rounds before are kept. |
| `stopped` | A round was cut short by a limit, could not start, or repaired tests: the outcome says which, as that of a design does. |

The first round is always made. The visual tests, when the design makes some, are one design after the last round, within what the batch may still write, and only for a batch its idle rounds ended before the deadline. Within a round, the passes share the scenarios the batch may still write: each may plan what the tests of the passes before left, and no pass starts once nothing is left.

Three options of the designer say where a design stands in its batch, which the rounds and the passes set:

| Option | What it does |
| --- | --- |
| `round` | The round this design is, `1` by default. From the second, the request says the tests of the rounds before are written and asks only for what none of them verifies. A plan with no scenario then says the brief is covered: it is closed as `covered`, without `uncovered`, without a refusal and without an error in the journal, no test is written, and the design succeeds. |
| `maxScenarios` | The scenarios the plan may hold; no bound by default. The request names the count. A plan that reaches it is closed as `full`: the scenarios of the call it has no room for are left out, in the order of the call, and the agent and the journal are told which. |
| `planned` | The scenarios the rounds before planned, as `planned` of their outcome gives them. A scenario that does the same steps with the same values as one of them, and expects nothing more, is set aside with the check `PLAN-EARLIER`, whatever became of the test of that scenario: a test that fails, was left unfinished or could not be written is not planned again in the same design. The agent that reviews the plan is told of them as it is of the tests of the repository. |

### What a test does to the data

Each scenario says its `effect`: `read` when its test only reads the data of the environment, `write` when it creates, changes or removes some. Every test and every user share that data, so a test that writes must pass again right after it passed: it enters data of its own, such as a made-up name no other run uses, or its last step puts back what it changed.

- **In the plan.** A scenario said to only read that cites a click that writes is refused with `PLAN-EFFECT`. A click that signs in writes nothing, although its page sends a request: the one that sends the credentials typed just before it, or one on an element whose name says it signs in — log in, sign in, se connecter, connexion. Another click writes when the page sent, while it was done, a request of the method `POST`, `PUT`, `PATCH` or `DELETE`, as the network tool of the application lists them: a click that only opens a dialog, such as one on *Respond*, writes nothing, and one that sends a form writes whatever its name. For an application whose requests cannot be read, the harness falls back on the guess from the words of the name that guards an exploration.
- **In the plan, again.** A scenario that writes, finds a text before it writes anything, expects it gone at a later step and never expects it shown again removes what it starts from: it is refused with `PLAN-EFFECT`, and asked for a last step that puts the text back, done on the screens too, or for data of its own.
- **On the screens.** Before it keeps a scenario that writes, the harness looks by itself: it opens again the address the scenario starts on and reads the page, without the look counting as one of the agent. When the page no longer shows a text the first step finds there, the exploration changed the environment and did not put it back: the plan is refused with `PLAN-EFFECT`, the journal says what the harness saw, and the agent is told to put it back on the screens, or to start the scenario from what the page shows now. Only a first step that opens addresses and nothing else is looked at; a page that cannot be read holds the plan to nothing, and so does an application the agent signed in to: the harness reads the page in the browser of the agent, signed in, and a test starts signed out.
- **In the steps.** A scenario that makes a text go and brings it back says which step puts it back, with `"restores": true`: its test runs that step, and those after it, even when an earlier step failed, so that a test that fails leaves the data as it found it. Such a step starts by opening an address, since the page may then be anywhere, and expects what the scenario started from. A plan that does not keep to it is refused with `PLAN-RESTORE`. When that step fails too, what is told of the test is the error it failed on first, which the report keeps on its step, then the one it ended on.
- **In the run.** A test that writes is run a second time once it passed. When the second run fails or cannot run, the test is held to have failed, and the agent is told why: it relies on data its own run changed.
- **In the tags.** `@data-read` or `@data-write`, so that a run of the tests that only read is one command away, such as `--grep @data-read`.

### Preparing the data through the API

A session of the screens has, beside the browser tools, `<application>_call_api` for each application that has an API in the environment, on its first API alone: the one the Playwright configuration gives a test the address of. A test of the screens calls it to prepare its data — the record it needs, created before its first screen with values that start with `Oqas` — or to put them back once it is done; a call verifies nothing, what the test checks is on the screens. A step cites the calls that did it in `actions`, as it cites the actions of the browser, and the harness keeps each of their lines in the plan with `"api": true`; the file of the plan says of such a step that it calls the API.

- **In the plan.** A call cited that did not succeed is refused with `PLAN-CALL`. A scenario said to only read that cites a call of `POST`, `PUT`, `PATCH` or `DELETE` is refused with `PLAN-EFFECT`. The first action on a screen opens an address, whatever calls come before it (`PLAN-START`); a step that restores through the API alone opens none. A value a call sent before any screen showed it is one the test made up, as a value it typed is. The tool removes only what the session created: an exploration destroys nothing.
- **In the test.** The skeleton takes the `playwright` fixture and opens, for each application whose API the test calls, a request context of its own, named after the application, such as `deskApi`: its `baseURL` is `OQAS_API_URL_<APPLICATION ID>`, and it sends the key the API asks in `extraHTTPHeaders`, which the browser never sends. Each call is sent with that context and followed by `await expect(response).toBeOK();`, so that a test whose data could not be prepared fails where they could not. The context is disposed of in a `finally`. A step returns the bodies a later step reads, such as the identifier of the record it created; the steps up to the last one whose answer a step that restores reads run before its `try`, as a preparation that failed has nothing to put back.
- **In the configuration.** The Playwright configuration the harness writes sets `OQAS_API_URL_<APPLICATION ID>` for each application that has an API, from the environment or `oqas.json`, so that a test of the screens reads it wherever it runs. A configuration an earlier version of the harness wrote is brought up to date on the branch of the design; one a team wrote is theirs to change.

The harness writes on each test the tags of its scenario, after its title: `@level-functional`, `@domain-customers`, `@app-policy-management`, `@kind-functional`, `@case-negative`, `@data-read`, with one `@app-…` for each application a test of several acts on. They are in the skeleton, and the harness writes them again on every text the agent submits, in place of any it gave: a run selects tests by them, such as `--grep @level-smoke`. They say nothing of what a test does, and two tests that differ by them alone are one test.

### The scenarios of a plan, asked until the brief is covered

A plan is not closed by its first call. Once the scenarios of a call pass the gates, the harness keeps them and answers with a result that is no refusal: the scenarios kept, and the question of what the brief still needs. The agent then calls `propose_plan` with only the scenarios to add — one that bears the slug of a scenario kept replaces it — or with `"scenarios": []` once every case of the brief has its scenario, which closes the plan. Its instructions say so from the start.

Each scenario submitted passes two guards against duplicates, in order:

1. **By the code.** The harness compares what the test of the scenario would do with each scenario kept, whatever their titles and intents: the same application, the same values entered, the same steps — the lines of code of the actions each cites, or its sentence when it cites none — and no text expected that the other does not expect at the same step. Such a scenario is set aside with the check `PLAN-DUPLICATE`.
2. **By the agent that reviews the plan**, when `design.reviewPlan` of the configuration is not `false`. It is an agent of its own, `PlanReviewer`: each review runs in a session of its own, with its own instructions and `report_duplicates` as its only tool, given the scenarios as the harness describes them and nothing of the session that plans. It is asked about the scenarios the code let through. The harness keeps of its report only what names a scenario submitted and a scenario before it, and goes on without it when its session fails. The report ends the session. Its lines of the trace bear the phase `review`.

A scenario set aside is never lost: the plan keeps it in `setAside`, with the scenario that covers it, who decided — `{ "by": "harness", "check": "PLAN-DUPLICATE" }` or `{ "by": "agent", "role": "plan-reviewer" }` — why and when; the journal says it, the agent is told it, and the file of the plan lists it under `Set aside`.

The harness stops asking, and the plan records why in `ended`:

| `ended` | When |
| --- | --- |
| `covered` | The agent called `propose_plan` with no scenario: it says the brief is covered. A plan whose functional scenarios are all of what works is asked once, before it is closed, what the application answers to an input that matches nothing, is wrong or is forbidden, and what else a user does on the same screens; the same call again confirms that the brief asks nothing of the kind. |
| `exhausted` | Three scenarios submitted in a row were duplicates. The first is only told to the agent; at the second, the agent is reminded that it may say the brief is covered; the third closes the plan. A scenario kept in between starts the count again. |
| `session-end` | The session of the agent ended once it was asked for more: the plan is closed with the scenarios kept. |
| `full` | The plan holds as many scenarios as `maxScenarios` allows: see [the rounds of one design](#the-rounds-of-one-design). |
| `refused` | Six calls in a row were refused by the gates while the plan held scenarios: it is closed with them, and the journal says so. A call the gates let through starts the count again. With no scenario kept, the design stops, as before. |
| `none` | The first calls gave no scenario, and said in `uncovered` why no test can do what the brief asks. The first such call is asked, once, to plan the applications one at a time — a brief about several of them is often too broad to plan at once —, and the same call again confirms it: the plan is closed without a scenario, no test is written, and the design succeeds. Without `uncovered`, such a call is refused with `PLAN-COUNT`. |

The plan closed is then inscribed and goes to the review that accepts or refuses it.

Whether a test does what its plan says is another matter, for another agent, which reviews code. The session that writes a test only gets a reminder: a test that passes and runs what the test of a scenario closed before runs — the same body once its titles, its comments and its layout are taken out — is asked about once, in a result that starts with `Warning (TEST-DUPLICATE)`; the agent checks it against its sheet. Closed again as it is, it is kept, classed `duplicate`, with the path of the test it duplicates in `duplicates`: it stays on the branch, is not run with the others, and its scenario is no longer one the design must give a test for.

No test is lost. A session that ends while its scenario is open — the agent stopped, and was reminded three times in vain — makes the harness close the scenario (`SESSION-END`): its test is kept as passed when its last run passed, the agent having only left it open, and as unfinished otherwise. An unfinished test is a file like the others, at the path of its scenario: the text of its last run, or the skeleton of the scenario when none ran. A text the gates refused, such as one the compiler or the charter refused, is never kept: every file of the test repository passes them, so that its own type check passes too. A scenario the agent gives up as unfeasible keeps its file the same way. It does not count towards the three tests a design expects.

A test whose last run passed is kept as passed, whatever the diagnosis says. One whose last run failed is kept unchanged, as failing, with the `cause` of the diagnosis — `application` when the application does not do what the plan expects, `plan` when an expected text of the plan is wrong, `test` when the test could not be made to work — its `evidence`: what the run showed and what the agent checked, and the step and the class its last run failed on. The verdict is always the harness's. A test kept failing counts towards the three a design expects only when the application is at fault.

Every value of the variables the configuration names is masked in the journal and in what the agent is told.

## Repairing tests

A brief that asks to fix tests the repository has is a repair, not a plan. The agent that plans calls `repair_tests` with their paths instead of `propose_plan` — and, in `instruction`, what the person asks to change, in their words, when they say it —, and its session is over. The session that repairs a test is told that instruction, to change the test as the person asks and keep to its scenario in all they say nothing of. A test that passed alone and failed in the whole suite is repaired with how it failed there, and so is a test the repository already had that passed when the suite ran without the tests of the run and failed after them: the tests of the run broke it, and the brief asks to repair whichever test is at fault. A test the repository had that did not pass before the run — at the step that runs the existing tests before the design, or else at its last execution — is left as it is; one that passed before and fails even without the new tests was broken by the data the design changed, and the run says so, for a person to put them back. The run says both. A test that compares a screen is told to mask only the values that change, never a whole table or page, and to get data of its own when other tests add rows to what it shows. The suite runs again after each repair, and the repairs go on as long as each leaves fewer tests failing. An API that answered the suite 429, too many requests, stops them: the run says the failures may come from the limit of rate rather than from the data, and repairs none. The session that repairs a test is told how it failed, with the instruction, when there is one, as what the agent that plans found of the cause. Only a test a design wrote can be repaired: the plan of that design gives the scenario its repair keeps to. The harness refuses a path that is no test of the repository (`REPAIR-UNKNOWN`), a test no plan records, such as one written by hand (`REPAIR-UNPLANNED`), two tests of scenarios of the same name from different plans (`REPAIR-SAME-SCENARIO`), and a repair once scenarios of a plan were submitted (`REPAIR-PLANNED`): a design plans new tests or repairs those that exist, not both.

Each test is then written as the test of a scenario is, in a session of its own, with one difference: its file is the one it has, and the session is first given its text, to run as it is before it changes anything. The harness holds to it: until that text is submitted, `run_test` refuses any other (`REPAIR-AS-IS`), so that the agent sees how the test fails rather than leave out what fails. The run replaces the file for its time, then puts it back. The session is given no skeleton: the test of the repository is its starting point, and what the plan of its scenario gives is told beside it. A repair that does not pass — set aside as unfeasible, or closed by the harness — leaves the file as the repository has it; what was tried is in its runs. The gates, the runs, the diagnosis and the verdict are those of any test; the test is committed on the branch in its own file, and the state of the design records it. A repair is the whole design: no pass follows it, visual or of another level.

## Design state

The state is written to `<stateDir>/designs/design-<date>.json`, and committed with the tests unless git ignores it. It holds the brief, when one was given, the path of the file of the plan accepted, and the test of each scenario closed, in the order of the plan, with the scenario it carries out, the `verdict` of the run of its text — `not_run` for an unfinished test whose text gave no verdict — and each of its runs, with its verdict and, for one that failed, its class and its step. `closedBy` gives the check the harness closed its scenario on, when it did: the code that refused it five times, `TEST-STOP`, or `SESSION-END`. The application, the domain and the reason of a test are those of its scenario.

Each test is classed, in `classes`, a list of dated entries whose last one is how the test stands. An entry gives when (`at`), the `class`, who classed it (`origin`) and why (`reason`):

| Class                                                 | When                                                             | Origin                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passed`                                              | Its last run passed.                                             | The harness, with the check that decided: `run_test`, the code that refused five times after it, or `SESSION-END`.                                                                                                                    |
| `failing-application`, `failing-plan`, `failing-test` | Its last run failed, and it is kept failing, by who is at fault. | The agent that wrote it (`{ "by": "agent", "role": "writer" }`), the reason being its evidence; or the harness, for `failing-test`, with the code that refused five times.                                                            |
| `duplicate`                                           | It passes, and runs what the test of another scenario runs.      | The harness, with the check `TEST-DUPLICATE`, once the agent that wrote it was warned and kept it as it is. |
| `unfinished`                                          | Its scenario was closed before its test was made to end.         | The harness, with the check: the code that refused five times, `TEST-STOP` or `SESSION-END`. The reason says why, then what was tried: the runs, each with how it ended, and the codes that refused a call, each with how many times. |

```json
{
  "formatVersion": 4,
  "producedAt": "2026-11-13T10:00:00.000Z",
  "environment": "local",
  "brief": "Test the search of an order by customer.",
  "plan": ".oqas/designs/design-20261113T100000Z.plan.md",
  "branch": "oqas/design-20261113T100000Z",
  "base": "<commit the branch was created from>",
  "model": { "provider": "openai", "baseUrl": "http://localhost:1234/v1", "model": "<model>" },
  "run": { "iterations": 6, "actions": 3, "durationMs": 81234 },
  "tests": [
    {
      "path": "apps/shop/search-order-by-customer.spec.ts",
      "scenario": "search-order-by-customer",
      "verdict": "passed",
      "runs": [{ "verdict": "failed", "errorClass": "strict", "failedStep": "1. Search the orders of Veldane" }, { "verdict": "passed" }]
    },
    {
      "path": "apps/shop/order-total.spec.ts",
      "scenario": "order-total",
      "verdict": "failed",
      "runs": [{ "verdict": "failed", "errorClass": "assertion", "failedStep": "2. Open the order" }],
      "quarantine": {
        "cause": "application",
        "evidence": "The total stays empty although the order has two lines.",
        "failedStep": "2. Open the order",
        "errorClass": "assertion"
      }
    },
    {
      "path": "apps/shop/orders-look.spec.ts",
      "scenario": "orders-look",
      "verdict": "passed",
      "runs": [{ "verdict": "passed" }],
      "references": ["apps/shop/orders-look.spec.ts-snapshots/orders-look-1-shop.png"]
    }
  ],
  "unwritten": [{ "scenario": "search-nothing", "code": "TEST-VALUE" }]
}
```

## The file of the plan

The plan accepted is written with the state, to `<stateDir>/designs/design-<date>.plan.md`, and committed with it unless git ignores it. It is a Markdown page a person reads, then, under the heading `Record`, a `json` block the harness reads again: `formatVersion`, the identifier of the `design`, its `environment`, its `brief` when one was given, and the `scenarios` as the plan keeps them, with the `code` of each step and the `elements` of each expect. The page gives the same plan, each text on one line: the scenarios in their order, each with its intent, its sources and its data, then its steps, each with the lines of code that do it, the results it expects and the texts the screen shows or no longer shows, each with where a test finds it: `in` the element the plan gives, `in any of the <n>` elements that share its locator, `as the value of` a field, or `by its text` when the plan gives no element:

````markdown
# Test plan design-20261113T100000Z

- Environment: local
- Brief: Test the search of an order by customer.

The harness wrote this file from the plan it accepted, and reads its last part again. Edit neither part by hand: a file whose two parts differ is not read.

## 1. search-order-by-customer

Search an order by customer name (functional, nominal). Application shop, domain orders.

- Intent: Verifies that a search by last name finds the orders of the customer.
- Sources: shop-db: public.orders
- Data: "Veldane" (shop-db)

### Step 1. Search the orders of Veldane

```ts
await page.goto("/orders");
await page.getByRole("textbox", { name: "Search orders", exact: true }).fill("Veldane");
await page.getByRole("button", { name: "Search", exact: true }).click();
```

Expect 1.1: The table lists the order of Mira Veldane only.

- shows "Veldane" as the value of `page.getByRole("textbox", { name: "Search orders", exact: true })`
- shows "ORD-1042" in `page.getByRole("cell", { name: "ORD-1042", exact: true })`
- no longer shows "ORD-1057" by its text

## Record

```json
{
  "formatVersion": 2,
  "design": "design-20261113T100000Z",
  "environment": "local",
  "brief": "Test the search of an order by customer.",
  "scenarios": [
    {
      "id": "search-order-by-customer",
      "title": "Search an order by customer name",
      "intent": "Verifies that a search by last name finds the orders of the customer.",
      "kind": "functional",
      "case": "nominal",
      "application": "shop",
      "domain": "orders",
      "sources": [{ "source": "shop-db", "item": "public.orders" }],
      "data": [{ "value": "Veldane", "from": "shop-db" }],
      "steps": [
        {
          "action": "Search the orders of Veldane",
          "code": [
            "await page.goto(\"/orders\");",
            "await page.getByRole(\"textbox\", { name: \"Search orders\", exact: true }).fill(\"Veldane\");",
            "await page.getByRole(\"button\", { name: \"Search\", exact: true }).click();"
          ],
          "expects": [
            {
              "result": "The table lists the order of Mira Veldane only",
              "shows": ["Veldane", "ORD-1042"],
              "absent": ["ORD-1057"],
              "elements": [
                { "text": "Veldane", "locator": "page.getByRole(\"textbox\", { name: \"Search orders\", exact: true })", "field": true },
                { "text": "ORD-1042", "locator": "page.getByRole(\"cell\", { name: \"ORD-1042\", exact: true })", "field": false }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```
````

The record is written with two spaces of indentation, one value per line; it is shortened here. `readPlanFile` reads a file only when it is, to the character, what `planFileText` writes for its record: a file without a record, with a record that is no JSON or of another format version, or whose page or record a hand changed, is not read.

## Outcome

The sessions are traced in `<stateDir>/traces/design-<environment>-<date>.jsonl`, in the format of the [trace of a cartography](./cartographer.md), with one phase per session: `plan`, then `write` once for each scenario written; the sessions of the agent that reviews the plan write their lines under `review`. A phase holds the request and each reminder, every reasoning, text and tool call of the agent with its result, each entry of the journal written meanwhile, what the session asked of the model (`usage`), and how it ended — `done` when the session gave what it was for, a plan accepted or a scenario the agent closed, `truncated` when a limit cut it, `failed` otherwise. A `person` line is a message of the person delivered to the session of the phase, written once: a message recalled to a later session is read in its request, and has no line of its own. Each line is handed to `observe` as it is written. A design stopped before its first session writes no trace.

`run()` returns `ok`, true when each scenario of the plan has a test that passed or fails because of the application, those whose test is classed `duplicate` set apart; the path of the trace, when a session started; the branch, when tests were written, and the paths of the state and of the file of the plan, when they were written; the tests; `stoppedBy`, the limit that cut the design short, when one stopped the session that plans before its plan, or the session of a scenario while it was open; and the journal, as `{ level, message }` entries.

- With fewer such tests than scenarios, those kept are written and committed all the same, the unfinished ones included, and the journal gives their number.
- With none, nothing is written and no branch is created, unless a limit stopped the design after its plan was accepted: the state and the file of the plan are then written, and nothing is committed.
- When the plan is refused, by the review or six times by the gates, nothing is written and no branch is created; the journal gives the reason.
- When a limit of the autonomy stops the session of a scenario while it is open, the journal names the limit, and the design stops there: the tests of the scenarios closed before it are written, and the scenario under way is not. A limit that stops a session once its scenario is closed, or the session that plans once its plan is accepted, stops nothing: the design goes on with the next session.
- When a session fails, the design stops, and what was kept is written.

The designer runs each test with `runner`, which gives the verdict; the review of the branch judges them.
