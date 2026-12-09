# Inside a session

**English** · [Français](../fr/how-it-works.md)

A session is what one request starts: you ask for tests, and agents map your applications, design the tests, write them and run them. This page follows a session from start to finish, so you know what happens and where you have a say.

<p align="center">
  <img src="../assets/whole-flow.svg" width="100%" alt="The whole flow of Open QA Stack: what you know of your applications, your request and the memory of the agents go in. Agents map each source once. Then, level by level — smoke, functional, business, cross-application, end-to-end, visual — a planner explores the application, a plan reviewer sets aside what is already tested, a writer writes and runs each Playwright test, and two reviewers check it, inside a harness that accepts on evidence. The result is a Playwright project in your repository, on a branch. People review each test, report defects and run campaigns; a correction goes back to the writer and can become an instruction in the memory.">
</p>

In short:

1. **Agents map what you know.** Each source is mapped once and kept until it changes, grouped by business domain.
2. **Agents design and write the tests, level by level.** A planner explores your application and proposes scenarios. A reviewer sets aside what is already tested. A writer writes each Playwright test and runs it. Two more reviewers check it: against its plan, and for code quality.
3. **Your team decides.** Each test waits for review: validate it, set it aside, or ask for a correction, which the writer makes. A correction can be kept as an instruction the agents read before every task.

## In detail

<p align="center">
  <img src="../assets/inside-a-session.svg" width="100%" alt="A session of Open QA Stack in detail: configuration, prerequisites, cartography, design by rounds, execution and summary; the agents of each step; the rules of the harness; what is kept; and what people decide.">
</p>

A session runs the steps below in order, and the console shows each one live.

## 0. Reception

A **receptionist** reads the request first.

- **A question about the tests the repository already has**: it answers itself, from those tests.
- **A request for tests**: it hands it to the design, with the levels the request calls for.

## 1. Cartography

The first time, and then only for the sources that changed, agents map what you know of your applications:

| Agent | What it does |
|---|---|
| **Source cartographer** | Reads an API, a database or source code, and writes its card. |
| **Document cartographer** | Reads specifications, section by section. |
| **Application explorer** | Opens every screen and follows every link. |
| **Grouping agent** | Places the elements of each source into business domains. |
| **Domain writer** | Writes each domain. |
| **Orchestrator** | Puts the sources together, and says why it sets anything aside. |

The result is a knowledge base: domains, screens, endpoints and tables, each with where it was seen. A screen nobody opened or linked to is refused.

## 2. Design, by rounds

### Levels and rounds

The design goes level by level. You choose the levels among smoke, functional, business, cross-application and end-to-end; the first three are the default. Visual comes after them.

When all levels are done, a new round starts. The design stops when one of these happens:

- 3 rounds bring nothing new;
- the time guardrail is reached;
- the batch holds as many tests as you allowed, when you set a limit.

A level that wrote no test in a round is not designed again in the next ones. The visual tests are designed once the first round is over, and again at the end when later rounds wrote tests.

### What happens in a round

- **The reference.** When the configuration asks for it, the tests the repository already has run before the design. Those that pass must still pass after it. The person can skip this.
- **The API.** Where an application has an API, each of the smoke, functional and business levels of its screens is followed by a pass on its API. Those tests call the API and open no browser.
- **Questions.** An agent that hesitates asks rather than guesses. It asks the person, when they asked to be questioned, and otherwise the **arbiter**, which answers in their place.
- **The plan.** The **planner** explores the application and proposes scenarios. The harness checks every step against what was really seen, and refuses:
  - a value no screen showed;
  - a locator that matches nothing, or several elements;
  - a sign-in the scenario does not make;
  - a change of data presented as a read.

  A refused plan goes back to the planner with the reason. The **plan reviewer** then sets aside what an existing test already verifies.
- **The writing.** For each scenario, the **writer** writes the test and its page objects, and runs it until it gets a verdict. The test itself can be blamed only after three failed runs. The harness checks how the writer closes the test: a failure is blamed on the application or on the test with evidence, and a test is not given up before it has been repaired. Then the **coherence reviewer** checks the test does what its plan says, and the **code reviewer** checks it against your charter.
- **The branch.** Every test, its plan and the state of the design are committed on a branch `oqas/design-…`. Nothing is pushed.

## 3. Execution

Once the design is over, Playwright runs the whole suite. Each test gets a verdict: passed, or failing because of the application, or failing because of the test. The summary tells what was asked, what came of it, what is left and what it cost.

### Journeys across applications

A journey across applications is a test like the others, with a few rules of its own:

| What happens | Verdict |
|---|---|
| One of its applications does not answer before the run | Not run, and blocked. |
| An application stops answering during the run | Blocked, or indeterminate if it answers again afterwards. It never fails for that. |
| What was done on one application never shows on the next | Fails, and the verdict names that relay. |

Its result shows each block it called and each relay it checked, with how each ended and how long it took.

A person can add a block to a journey from its screen. They pick:

- the block, and its place;
- where each of its inputs comes from: what a block before gives back, or the test data;
- what to check after it.

The agents then change the journey, and the change waits in the review like any other.

### What is kept

- **Your test repository**, in git: tests, page objects, fixtures, tags by level and by domain, and the plan.
- **The instance**, in SQLite by default: the sessions and every event, the reviews, the defects, the memory, the campaigns, the schedules, the executions and the configuration.
- **The traces**: every request, every refusal and every token.

## 4. People decide

You can do all of this in the console, in the terminal or through the API.

### Review

Each test waits to be validated or set aside.

- A test the agents rewrote, for example because the application changed under it, waits among the updates, with the text it replaces. It takes that text's place once validated.
- A test set aside can be restored.
- A correction goes back to the session that wrote the test, and the writer repairs it.

### Defects

A test that fails can report a defect, which is then fixed, closed, or opened again. An open defect shows which campaigns, not yet closed, it keeps from passing: those whose last run of its test failed.

### Failures

Once tests launched as they are have kept their execution, the **failure analyst** reads each test that failed. It looks at:

- where and why it failed;
- what came of it in the ten runs before;
- its file;
- with a model that reads images, the screenshot the runner took as it failed.

It then gives a reading: a probable regression, a flaky test, missing data, an external dependency or an intended change, with its confidence, its sources and why. A state the screenshot alone suggests, such as a button that looks disabled, stays a hypothesis unless the failure confirms it.

The reading is a diagnosis, never a fact. It changes no verdict, and a failure left unread says why.

The person confirms the reading, or qualifies the failure otherwise and says why, on the card of the test or with `oqas executions qualify`. Their qualification takes the place of the reading; the reading stays, and each one is kept.

A failure read as an intended change, unless the person qualified it otherwise, opens a session that repairs the test to follow the change. The rewritten test waits in the review as an update.

### Campaigns

A campaign is planned against an environment, gets its tests, is made ready, launched, then closed. Its screen tells what keeps it from passing:

- each test whose last run failed;
- how it stands qualified: by a person, or else by the analyst's reading, with the cause it shares with others;
- how many of each.

### Schedules

A schedule launches a campaign, or files of tests against an environment, every day or on one day of the week, at a set time, in the process of the instance.

- An occurrence that a session or another launch keeps from running launches nothing, and the schedule says why.
- An occurrence that fell while the instance was stopped is not made up for.

### Memory

The agents read it before every task. It holds your instructions, corrections kept as lessons, and what the agents noted while working. Each line can be reworded or set aside, never lost.
