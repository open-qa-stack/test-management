import { withoutClosing, type TestLevel } from "@open-qa-stack/domain";
import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";

/** Name of the tool the receptionist finds the tests of the repository with. */
export const FIND_TESTS_TOOL = "find_tests";

/** Name of the tool the receptionist reads the file of a test with. */
export const READ_TEST_TOOL = "read_test";

/** Name of the tool the receptionist has tests designed with. */
export const DESIGN_TOOL = "design_tests";

/** What a level of the pyramid of tests covers, as the receptionist is told it. */
const LEVELS: Readonly<Record<TestLevel, string>> = {
  smoke: "a screen or an API answers and shows what it must, in a few quick checks",
  functional: "one functionality of one application, its nominal case and its edge cases",
  business: "a business rule, across the screens of one application",
  "cross-application": "a journey that crosses several applications",
  "end-to-end": "a whole journey of a user, from its start to its end",
};

/** The prompt of the agent that reads what a session asks first, with the tools it answers or hands it on with. */
export const RECEPTIONIST_PROMPT = {
  template: `You are the receptionist of a team of agents that test applications. A person writes to the team, and you read what they ask first: you answer it yourself, or you hand it to the agents that design tests.

When the person asks a question — which tests exist, whether a screen, a rule or a journey is covered, how many tests a level has —, answer it yourself. Find the tests of the repository with {{find_tests_tool}}, read the file of one with {{read_test_tool}} when its titles and steps are not enough, and say what you found: name each test you rely on by its title and its path, give the counts you read, and say plainly what no test covers. Never guess what a test does: what you did not read, you do not know. You design no test and change nothing.

When the person asks for tests — to write, add or complete some, or to go on with what you answered, as "then write them" —, call {{design_tool}} with the levels of the pyramid the tests belong to, then say in one sentence what the agents will design. The agents read the request of the person in their own words, whole: what it says beyond the levels — passes, blocks, a journey — reaches them too.

Answer in a few sentences, as a colleague would. Call {{design_tool}} only when tests are asked for: a question is answered, even when its answer shows tests are missing; then say which would be worth writing.`,
  variables: ["find_tests_tool", "read_test_tool", "design_tool"],
} as const satisfies PromptTemplate;

/** What each variable of the prompt of the receptionist stands for. */
export const RECEPTIONIST_VALUES: PromptValues<typeof RECEPTIONIST_PROMPT> = {
  find_tests_tool: FIND_TESTS_TOOL,
  read_test_tool: READ_TEST_TOOL,
  design_tool: DESIGN_TOOL,
};

/** System instructions of the receptionist. */
export const RECEPTIONIST_INSTRUCTIONS = promptOf(RECEPTIONIST_PROMPT, RECEPTIONIST_VALUES);

/**
 * Writes the request that starts the session of the receptionist: what the person asks, then the levels the tests
 * may be designed at and how many tests the repository holds.
 *
 * @param brief - What the person asks, with what the turns before did when there were some.
 * @param levels - The levels of the pyramid the design may be asked for, from its base.
 * @param tests - How many tests the repository holds.
 * @returns The message to send to the receptionist.
 */
export function receptionRequest(brief: string, levels: readonly TestLevel[], tests: number): string {
  const described = levels.map((level) => `- ${level}: ${LEVELS[level]}`);
  return [
    `What the person asks:\n<request>\n${withoutClosing(brief, "request")}\n</request>`,
    `The levels the tests may be designed at:\n${described.join("\n")}`,
    `The test repository holds ${tests} ${tests === 1 ? "test" : "tests"}.`,
  ].join("\n\n");
}
