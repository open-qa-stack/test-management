# Inside a session

**English** · [Français](../fr/how-it-works.md)

<p align="center">
  <img src="../assets/whole-flow.svg" width="100%" alt="The whole flow of Open QA Stack: what you know of your applications, your request and the memory of the agents go in. Agents map each source once. Then, level by level — smoke, functional, business, cross-application, end-to-end, visual — a planner explores the application, a plan reviewer sets aside what is already tested, a writer writes and runs each Playwright test, and two reviewers check it, inside a harness that accepts on evidence. The result is a Playwright project in your repository, on a branch. People review each test, report defects and run campaigns; a correction goes back to the writer and can become an instruction in the memory.">
</p>

First, agents map what you know: each source once, kept until it changes, grouped by business domain. Then, for each level, a planner explores your application and proposes scenarios, a reviewer sets aside what is already tested, a writer writes each Playwright test and runs it, and two more reviewers check it against its plan and for code quality.

Then your team decides. Each test waits for review: validate it, set it aside, or ask for a correction, which the writer makes. A correction can be kept as an instruction the agents read before every task.

## In detail

<p align="center">
  <img src="../assets/inside-a-session.svg" width="100%" alt="A session of Open QA Stack in detail: configuration, prerequisites, cartography, design by rounds, execution and summary; the agents of each step; the rules of the harness; what is kept; and what people decide.">
</p>

A session is what one request starts. It runs these steps in order, and the console shows each one live.

## 0. Reception

A **receptionist** reads the request first. A question about the tests the repository already has, it answers itself, from those tests; a request for tests, it hands to the design with the levels it calls for.

## 1. Cartography

The first time, and then only for the sources that changed, agents map what you know of your applications:

- the **source cartographer** reads an API, a database or source code and writes its card;
- the **document cartographer** reads specifications section by section;
- the **application explorer** opens every screen and follows every link;
- a **grouping agent** places the elements of each source into business domains, and the **domain writer** writes each domain;
- the **orchestrator** puts the sources together, and says why it sets anything aside.

The result is a knowledge base: domains, screens, endpoints and tables, each with where it was seen. A screen nobody opened or linked to is refused.

## 2. Design, by rounds

The design goes level by level — the levels you choose among smoke, functional, business, cross-application and end-to-end, the first three by default, then visual — and starts again for a new round, until 3 rounds bring nothing new, or the time guardrail is reached, or the batch holds as many tests as you allowed, when you set a limit. A level that wrote no test in a round is not designed again in the next ones. The visual tests are designed once the first round is over, and again at the end when later rounds wrote tests.

- **The reference.** When the configuration asks for it, the tests the repository already has run before the design: those that pass must still pass after it. The person can skip it.
- **The API.** Where an application has an API, each of the smoke, functional and business levels of its screens is followed by a pass of its API, whose tests call it and open no browser.
- **Questions.** An agent that hesitates asks rather than guesses: the person, when they asked to be questioned, and otherwise the **arbiter**, which answers in their place.
- **The plan.** The **planner** explores the application and proposes scenarios. The harness checks every step against what was really seen: a value no screen showed, a locator that matches nothing or several elements, a sign-in the scenario does not make, a change of data said to be a read. A refused plan goes back to the planner with the reason. The **plan reviewer** then sets aside what an existing test already verifies.
- **The writing.** For each scenario, the **writer** writes the test and its page objects, and runs it until it gets a verdict: the test can be blamed only after three failed runs. The harness checks how it closes: a failure is blamed on the application or on the test with evidence, and a test is not given up before it has been repaired. The **coherence reviewer** checks the test does what its plan says, and the **code reviewer** checks it against your charter.
- Every test, its plan and the state of the design are committed on a branch `oqas/design-…`. Nothing is pushed.

## 3. Execution

Once the design is over, Playwright runs the whole suite, and each test gets a verdict: passed, or failing because of the application or of the test. The summary tells what was asked, what came of it, what is left and what it cost.

A journey across applications is a test like the others. When one of its applications does not answer before the run, it is not run and is blocked. When it stops answering during the run, the journey is blocked, or indeterminate if it answers again afterwards; it never fails for that. When what was done on one application never shows on the next, the journey fails, and its verdict names that relay. Its result shows each block it called and each relay it checked, with how each ended and how long it took. A person adds a block to a journey from its screen: they pick the block, its place, where each of its inputs comes from — what a block before gives back, or the test data — and what to check after it; the agents change the journey, and the change waits in the review like any other.

What is kept:

- **your test repository**, in git: tests, page objects, fixtures, tags by level and by domain, and the plan;
- **the instance**, in SQLite by default: the sessions and every event, the reviews, the defects, the memory, the campaigns, the schedules, the executions and the configuration;
- **the traces**: every request, every refusal and every token.

## 4. People decide

The same operations exist in the console, in the terminal and through the API.

- **Review.** Each test waits to be validated or set aside; a test the agents rewrote, such as one the application changed under, waits among the updates, with the text it replaces, and takes its place once validated. One set aside can be restored. A correction goes back to the session that wrote the test, and the writer repairs it.
- **Defects.** A test that fails can report a defect, which is then fixed, closed, or opened again. An open defect tells the campaigns not closed it keeps from passing: those whose last run of its test failed.
- **Failures.** Once tests launched as they are kept their execution, the failure analyst reads each test that failed — where and why it failed, what came of it in the ten runs before, its file, and, with a model that reads images, the screenshot the runner took as it failed — and gives a reading: a probable regression, a flaky test, missing data, an external dependency or an intended change, with its confidence, its sources and why. A state the screenshot alone suggests, such as a button that looks disabled, is a hypothesis unless the failure confirms it. It is a diagnosis, never a fact: it changes no verdict, and a failure left unread says why. The person confirms the reading, or qualifies the failure otherwise with why, on the card of the test or with `oqas executions qualify`; their qualification takes the place of the reading, which stays, and each one is kept. A failure read as an intended change, unless the person qualified it otherwise, opens a session that repairs the test to follow the change; the test it rewrites waits in the review as an update.
- **Campaigns.** A campaign is planned against an environment, gets its tests, is made ready, launched, then closed. What keeps it from passing is told on its screen: each test whose last run failed, how it stands qualified — by a person, or else by the reading of the analyst, with the cause it shares with others — and how many of each.
- **Schedules.** A schedule launches a campaign, or files of tests against an environment, every day or one day of the week at a time, in the process of the instance. An occurrence a session or another launch keeps from running launches nothing, and the schedule says why; one that came while the instance was stopped is not made up for.
- **Memory.** The agents read it before every task: your instructions, corrections kept as lessons, and what they noted while working. Each line can be reworded or set aside, never lost.
