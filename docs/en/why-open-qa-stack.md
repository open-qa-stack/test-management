# Why Open QA Stack

**English** · [Français](../fr/why-open-qa-stack.md)

Teams that want end-to-end tests from AI today usually choose one of three roads. Each solves part of the problem. Open QA Stack takes what works in each and adds what is missing: **evidence before a test is kept, and people before a test is merged.**

<p align="center">
  <img src="../assets/three-roads.svg" width="100%" alt="A comparison of a coding agent with a browser, an intent-based platform, tests written by hand and Open QA Stack on seven points: fast to write, checked on evidence before a test is kept, runs in your pipeline with no model, no regression hidden by self-healing, no duplicates and no data left behind, tests you own, and why each test exists kept. Only Open QA Stack has all seven.">
</p>

## The three usual roads

### A coding agent with a browser

You give a general-purpose coding agent a browser — through a browser tool server, or the test agents that ship with Playwright — and ask it for tests. It is fast, it writes real Playwright code, and the first tests are often good.

But the agent is the only judge of its own work. Over a whole suite, the same failures come back:

- a locator guessed from the name of a button rather than read from the page;
- an assertion weakened until it passes, or one that can only pass — it expects the very text the element was found by;
- a test that fails because of the application, "fixed" by expecting the error;
- the same journey written five times under five names;
- records created during the run and never removed, so that the second run fails;
- nothing kept of why a test exists, what was set aside, or who decided.

A prompt can ask for none of this to happen. Nothing checks that it did not.

### An intent-based platform

You write tests as intents in plain language — *"log in, search a customer, check the profile opens"* — and a model interprets each step at every run, healing what changed in the page.

There is no code to maintain, and anyone can write a test. The price is paid at every run:

- the model is in the loop each time: each run costs tokens and time, and two runs of the same test may not do the same thing;
- a step that heals itself can hide a regression: when the button moved because the application broke, the test still passes;
- the tests live in the format of the platform: you cannot read them in a pull request, run them in your own pipeline without it, or leave.

### Tests written by hand

A QA engineer writes Playwright tests. They are reviewable, deterministic, and yours. They are also slow to write and to keep up — which is why there are never enough of them.

## What Open QA Stack does instead

**Agents write the code once. A harness checks it against what was really seen. People decide. The result is plain Playwright, run without any model.**

<p align="center">
  <img src="../assets/harness.svg" width="100%" alt="An agent submits a plan or a test. The harness checks it against what was really seen in the application. When it refuses, the agent gets a code and a reason, such as TEST-TAUT: the assertion can only pass, and tries again. When it accepts, the test, its plan and its verdict go to your repository, on a branch.">
</p>

- **Agents do the work a QA team does**, each with one job: map your applications, plan scenarios level by level of the test pyramid, write each test and its page objects, review the test against its plan and against your charter. [Inside a session](how-it-works.md) shows them all.
- **A harness sits between the agents and your repository.** Every plan and every test goes through it, and it refuses on evidence, with a code and a reason the agent must act on. A few of its ninety-odd checks:

  | Code | What it refuses |
  |---|---|
  | `PLAN-LOCATOR` | A step that cites no action a browser tool really did in the session. |
  | `PLAN-EXISTING` | A scenario an existing test already verifies, with the same steps and values. |
  | `TEST-TAUT` | An assertion that can only pass: it expects the text its own locator found the element by. |
  | `TEST-STALE` | A test that writes data and expects a fixed text a second run would find twice. |
  | `PROPOSE-CAUSE` | A failure blamed on the application without a failed check of the application to show for it. |
  | `PROPOSE-EARLY` | A failure blamed on the test before it was repaired and failed three runs. |
  | `TEST-SECRET` | A test that holds a key or a connection string. |

  The full list is in [how the tests are designed](../../packages/agents/docs/designer.md#refusals) and [the test charter](../../packages/harness/docs/test-charter.md).
- **Every test is run before it is kept**, until it gets a verdict: passed, or failing because of the application — a defect, with the evidence — or because of the test.
- **Data is accounted for.** A test that writes cleans up after itself, even when it fails; a ledger tracks every record a run created or changed, and warns an agent before it touches data another test relies on.
- **People decide.** Each test waits in a review: validate it, set it aside, or ask for a correction the writer makes. A correction can become an instruction every agent reads before its next task. Nothing is pushed: every run is a branch.
- **Repairs are proposals, not silent healing.** When a test fails, an analyst reads the failure and says whether it looks like a regression, a flaky test, missing data or an intended change. Only an intended change opens a repair, and the rewritten test waits in the review like any other.

## Side by side

| | Coding agent with a browser | Intent-based platform | By hand | **Open QA Stack** |
|---|---|---|---|---|
| Speed of writing | fast | fast | slow | fast |
| What is checked before a test is kept | what the agent decides | what the platform runs | the reviewer | **a harness, on evidence, then a person** |
| What runs in your pipeline | Playwright | the platform | Playwright | **Playwright, with no model** |
| Model in the run | no | at every run | no | **no** — a model writes, repairs, and reads failures |
| Same test, same result | yes | not guaranteed | yes | **yes** |
| A regression hidden by healing | no | possible | no | **no** — a repair is reviewed |
| Duplicates | common | common | rare | **set aside, with the reason** |
| Data left behind | common | depends | rare | **cleaned up and tracked** |
| Why each test exists, who decided | lost | partly | in the review | **kept: plan, refusals, verdicts, decisions** |
| Tests you can read in a pull request and keep if you leave | yes | no | yes | **yes** |
| Fits your architecture and rules | if you prompt it | no | yes | **yes: pyramid, page objects, fixtures, charter by configuration** |

## When another road fits better

- **You want no code at all**, and nobody will ever read a test: an intent-based platform asks less of you.
- **You need one quick script** for a single page, once: a coding agent with a browser is enough.
- **You have no test environment** the agents may open and write to: Open QA Stack needs one, as a QA engineer would.

## What it asks of you

- A test environment of your applications, and what you know of them: their addresses, the contract of an API, a database, the source code, documents — whatever you have.
- A model you bring, and its key, which stays on your machine. Tokens are spent to write tests, to repair them and to read their failures — never to run them.
- Time to review. The agents propose; nothing reaches your main branch until a person merges it.

Ready? [Get started](getting-started.md).
