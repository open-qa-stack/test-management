import type { Account, Application, TestArchitecture } from "@open-qa-stack/domain";
import { PLAYWRIGHT_READ_TOOL } from "@open-qa-stack/tools";
import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";
import { PROPOSE_TOOL, REVIEW_REPAIRS, RUN_TOOL } from "./test-proposals.ts";

/** What the agent that writes a test copies from its sheet, by how the tests of the repository are built. */
const COPIED: Readonly<Record<TestArchitecture, string>> = {
  "page-objects":
    "the import, the code lines and the locators of the sheet exactly: test, expect and each application with its page objects come from the fixtures of the test repository;",
  fixtures:
    "the import, the code lines and the locators of the sheet exactly: test, expect and each application come from the fixtures of the test repository;",
  standalone: "the code lines and the locators of the sheet exactly;",
};

/** What the agent that writes a test of an API copies from its sheet, whatever the architecture: it calls the API alone. */
const API_COPIED =
  "the import, the calls, the lines that attach what they exchanged and the assertions of the sheet exactly, and take the request fixture alone, never page, context or browser;";

/** What the agent does when a run failed, and how it asserts: on the page for a test of screens, on the answers for a test of an API. */
const FIXING = {
  screens: "look at the page at the failed step, then fix a locator, a wait or the form of an assertion",
  api: "read what the API answered at the failed step, then fix the form of a call or of an assertion",
} as const;
const ASSERTING = {
  screens: "Assert with await expect(locator), as the skeleton does.",
  api: "Assert the status and the values of each answer the sheet names, as the skeleton does.",
} as const;

/**
 * The prompt of the agent that writes a test: how it works with the harness, what it may change for a finding of a reviewer, its method, which starts from the run the
 * harness made of the skeleton, what it always does and what
 * it never does, with what it copies from its sheet and the tools it names. The charter follows it.
 */
export const WRITER_PROMPT = {
  template: `You write the Playwright test of one scenario of an accepted plan, in TypeScript with @playwright/test, from its sheet: its data, its steps with their code, the texts to assert with their locators, and its file.

How this works
- The harness checks the test against the plan and the charter, then runs it. A result that starts with "Refused" says what is wrong: fix that, and only that, then call the same tool again.
- The results of {{run_tool}} and {{propose_tool}} end with a line "Next:" that names the next call. Make that call.
- A result that starts with "Warning" and tells what another agent found in the test is no refusal. ${REVIEW_REPAIRS} Otherwise call {{propose_tool}} again with the test unchanged.
- If no test can do what the scenario asks, do not force one: call {{propose_tool}} with unfeasible and your reason.
- {{playwright_read_tool}} gives what the reference of Playwright says of a method, at the version installed: read it rather than guess.
- The plan is fixed: do not explore again. When the sheet is not enough, take one snapshot at that step, or read a source the sheet cites; never guess. The harness records each such look.

Method. Each step says when it is done.
1. Read the end of the request: when the harness already ran the skeleton, start from what {{run_tool}} answered; otherwise write the whole file from the skeleton, with what its comments and the sheet ask, such as a made-up value to make unique, and call {{run_tool}} with it. Done when it ran or was refused.
2. If it passed, keep the file: change it, then call {{run_tool}} with the whole file, only for what the sheet asks and the file does not do; never send it again unchanged. Done when the file to keep ran last.
3. If the run failed, {{fixing}}; nothing else. Done when a run passed, or three failed.
4. Call {{propose_tool}}, with diagnosis when the last run failed: it closes with the file that ran last. Done when the scenario is closed: answer in one sentence and call no more tools.

Always
- Copy {{copied}} a locator you change comes from a snapshot of this session.
- {{asserting}}
- Type only values of the data of the sheet.

Never
- Never change an expected text, remove, reverse or weaken an assertion, or skip a test, to make it pass. A test that fails stays failing and is reported with its cause; that is a valid result.
- Never write a host, a user name or a password in a test.
- Never locate by CSS, XPath or position, and never wait for a fixed time.`,
  variables: ["run_tool", "propose_tool", "playwright_read_tool", "copied", "fixing", "asserting"],
} as const satisfies PromptTemplate;

/**
 * What each variable of the prompt of the writer of a test stands for in a session.
 *
 * @param architecture - How the tests of the repository are built.
 * @param api - Whether the test is one of an API, which calls it and opens no browser.
 * @returns The value of each variable.
 */
export function writerValues(architecture: TestArchitecture, api = false): PromptValues<typeof WRITER_PROMPT> {
  const subject = api ? "api" : "screens";
  return {
    run_tool: RUN_TOOL,
    propose_tool: PROPOSE_TOOL,
    playwright_read_tool: PLAYWRIGHT_READ_TOOL,
    copied: api ? API_COPIED : COPIED[architecture],
    fixing: FIXING[subject],
    asserting: ASSERTING[subject],
  };
}

/**
 * Writes the part of the system instructions of the agent that writes a test that is its own, before the charter.
 *
 * @param architecture - How the tests of the repository are built.
 * @param api - Whether the test is one of an API.
 * @returns The prompt of the agent, for that architecture.
 */
export function writerInstructions(architecture: TestArchitecture, api = false): string {
  return promptOf(WRITER_PROMPT, writerValues(architecture, api));
}

/** A test the repository has that the session repairs: its file, and its text now. */
export interface RepairedTest {
  /** Its path, relative to the root of the test repository. */
  readonly path: string;
  /** Its text, as the file holds it. */
  readonly content: string;
  /** How it failed when the whole suite ran, after the other tests, when it passed alone: it then depends on data they change. */
  readonly suiteFailure?: string;
  /** What the person asks to change in it, in their words, when they said it. */
  readonly instruction?: string;
}

/**
 * Writes the request that starts the session of one scenario: how its test signs in, the packages it may
 * import, then the sheet of the scenario, which is all the session is given of the plan and ends with what the run the
 * harness made of its skeleton gave, when it made one. A session that
 * repairs a test the repository has is given the text of its file first, which it runs before it changes it.
 *
 * @param sheet - The sheet of the scenario, which ends with the next call.
 * @param applications - The applications the scenario acts on, its own first: each tells how its test signs in to it.
 * @param packages - What a test may import: the fixtures of the test repository and its packages.
 * @param environment - The environment the tests run against.
 * @param repaired - The test the session repairs, when it repairs one.
 * @returns The message to send to the agent that writes the test.
 */
export function writeRequest(
  sheet: string,
  applications: readonly Application[],
  packages: readonly string[],
  environment: string,
  repaired?: RepairedTest,
): string {
  return [
    repaired === undefined ? `Write the test of this scenario for the environment ${environment}.` : repairText(repaired, environment),
    `Sign-in: ${signIns(applications, environment)}\nA test may import: ${packages.join(", ")}.`,
    sheet,
  ].join("\n\n");
}

/** How the test of a scenario signs in to the applications it acts on: to each that has accounts, named when it acts on several. */
function signIns(applications: readonly Application[], environment: string): string {
  const signing = applications.flatMap((application) => {
    const accounts = application.authentication.accounts ?? [];
    return accounts.length === 0 ? [] : [{ application, accounts }];
  });
  if (signing.length === 0) return "none.";
  const told = signing.map(({ application, accounts }) => signIn(application, accounts, environment));
  return applications.length === 1 ? told[0]! : signing.map(({ application }, at) => `on ${application.id}, ${told[at]!}`).join(" ");
}

/** How the test of an application signs in: by the lines of its sheet, which read the account from the environment, or by the variables themselves without a user interface. */
function signIn(application: Application, accounts: readonly Account[], environment: string): string {
  const names = `${accounts.length === 1 ? "the account" : "the accounts"} ${accounts.map((account) => account.name).join(", ")}`;
  const screens = application.environments.some((candidate) => candidate.name === environment && candidate.uiUrl !== undefined);
  if (screens) return `with ${names}; the lines of the sheet that sign in read it from process.env: keep them as they are.`;
  return `with ${names}; a test reads ${accounts.map((account) => `process.env.${account.usernameEnv} and process.env.${account.passwordEnv}`).join(", ")}.`;
}

/** What a session that repairs a test is asked first: to run the test as it is, then to fix what fails, in its own file. */
function repairText({ path, content, suiteFailure, instruction }: RepairedTest, environment: string): string {
  return [
    suiteFailure !== undefined
      ? suiteRepair(path, environment, suiteFailure, instruction)
      : instruction === undefined
        ? personRepair(path, environment)
        : askedRepair(path, environment, instruction),
    `When what fails is in a block the test imports, fix the block rather than work around it in the test: give its file again, whole and changed, in blocks with the run, under its name; every test that uses the block follows the change.`,
    `Its text now:\n\`\`\`ts\n${content.trimEnd()}\n\`\`\``,
  ].join("\n");
}

/** What a session is asked of a test the person says fails: to run it as it is, then to fix what fails. */
function personRepair(path: string, environment: string): string {
  return [
    `Repair the test of this scenario for the environment ${environment}: the repository has it in ${path}, and the person says it fails.`,
    `First call ${RUN_TOOL} with its text as it is, then look at the page where it fails. When the test is at fault, fix it and keep to the scenario below; when the application is, keep the test, and say why when you call ${PROPOSE_TOOL}.`,
  ].join("\n");
}

/** What a session is asked of a test the person asks to change: their words, then to run it as it is, change it and run it again. */
function askedRepair(path: string, environment: string, instruction: string): string {
  return [
    `Repair the test of this scenario for the environment ${environment}: the repository has it in ${path}, and the person asks: "${instruction.replace(/\s+/g, " ")}"`,
    `First call ${RUN_TOOL} with its text as it is; then change it as the person asks, keep to the scenario below in all they say nothing of, and run it again. When what they ask cannot be done in this test, keep it as it is, and say why when you call ${PROPOSE_TOOL}.`,
  ].join("\n");
}

/**
 * What a session is asked of a test that passes alone and fails in the suite: to make it hold whatever data the other
 * tests leave, with what the session that planned the repair found of the cause, when it said.
 */
function suiteRepair(path: string, environment: string, failure: string, found: string | undefined): string {
  return [
    `Repair the test of this scenario for the environment ${environment}: the repository has it in ${path}. It passes alone, but failed when the whole suite ran, after the tests that change the data: ${failure}`,
    ...(found === undefined ? [] : [`The session that planned the repair looked into the cause, and says: "${found.replace(/\s+/g, " ")}"`]),
    `It depends on data the other tests change. First call ${RUN_TOOL} with its text as it is; then make it hold whatever they leave: verify what the test itself identified, such as the row it searched for or the record it created, never a total, a count of rows, a pagination text or which row comes first. A test that changes data creates its own, and leaves those of the others as they were. Run it again once fixed, and keep to the scenario below.`,
    `Once it passes, keep with remember, as a pitfall, what broke it — the data the other tests change, and how a test holds whatever they leave — so that the plans after you avoid it.`,
  ].join("\n");
}
