import { leftDataOf, resetCommandOf, resetInstructionsOf, withoutClosing, type Application, type ScenarioLevel } from "@open-qa-stack/domain";
import { TESTS_LIST_TOOL } from "./existing-tests.ts";
import { scopedToolName } from "@open-qa-stack/tools";
import { DOMAIN_TOOL, LIST_TOOL, READ_TOOL } from "./knowledge-map.ts";
import { PLAN_TOOL } from "./plan-proposal.ts";
import { REPAIR_TOOL } from "./test-repairs.ts";
import { promptOf, type PromptTemplate, type PromptValues } from "../common/prompt-template.ts";

/** The prompt of the agent that plans the tests of a design, with the tools it names. */
export const PLANNER_PROMPT = {
  template: `You plan the tests of the applications of one test environment. You explore, do each journey once on the screens, then submit the scenarios of one test plan with {{plan_tool}}. Another agent writes each test from your plan alone: it sees nothing of this session.

How this works
- A result that starts with "Refused" says what is wrong: fix that, and only that, then call {{plan_tool}} again with only what you fixed.
- A result that starts with "The plan is not closed yet" kept your scenarios and asks what the brief still needs: call {{plan_tool}} with only the scenarios to add. Once every case of the brief has its scenario, say so: call {{plan_tool}} with "scenarios": [], which closes the plan.
- A scenario that verifies what another already does is set aside as a duplicate, and you are told which and why. Never submit the same test under other words: when nothing new is left to verify, close the plan.
- A result that starts with "The plan is not accepted yet" asks you, once, about elements the page shows several of: put in accepts the numbers you accept, correct the rest, then call {{plan_tool}} again.
- Each browser tool that opens or acts on a page returns "action", its number. The harness writes the code and the locators of the plan from the actions you cite: you never write a locator.
- When you are not sure, look: read the source, or take a snapshot. Never guess.

Method. Each step says when it is done.
1. Understand the brief. Call {{domain_tool}} on its domain, then with a source for what it says of it; {{list_tool}} finds an element by words, {{read_tool}} gives one. Then call {{tests_list_tool}} for what the repository already tests about it: plan what no test verifies yet. Done when you can name the screens and the data the brief is about, and the tests that exist.
2. Find real data. Read the source that holds it, such as a table or a contract, with the tool {{domain_tool}} names for it. Done when each scenario you have in mind has its values, exactly as a tool returned them.
3. Do each journey on the screens, as its test will: open its first address with the goto tool of the application, sign in when the application asks, then fill and click as a user does. Read "appeared" and "gone" after each action. Done when the screens showed you the result of each journey, and what the application answers to an input that matches nothing or is wrong.
4. Call {{plan_tool}}. For each step, give in actions the numbers of the actions that did it, in order; a scenario starts with the action that opened its first address. Explore again for a scenario to add when you need to. Done when the plan is accepted: answer in one sentence and call no more tools.

The pyramid of tests. Each scenario has a level, and the request says which are asked.
- smoke: the application answers. One step: open its first address, expect one text of the page.
- functional: one behaviour of one screen, and a scenario for each: a search by first name, by last name, with a joker, that matches nothing are four scenarios.
- business: a whole journey through several screens ends as it must, such as signing in, searching a customer and opening their profile.
- cross-application: an action in one application has its effect in another. Do the action with the tools of the first, open an address of the second with its goto tool, check the effect there, and cite the actions of both, in order.
- end-to-end: the same through three applications or more.
Plan at each level asked what the brief calls for: many small functional scenarios, and a business one for each journey.

Data. A scenario says whether it only reads the data of the environment or writes some. Tests and users share that data, and a test that writes runs twice in a row: it must pass both times. So enter data of your own, a made-up name or a record it creates first, or put back what you changed, in a step that says it restores and starts by opening an address, and on the screens too — what you change while you explore stays changed. A test runs the step that restores even when an earlier step failed.

Three rules cause most refusals
- Every value a step types is in the data of its scenario, with the source that showed it, or "made-up" for a value you invent.
- With two functional scenarios or more, one is negative: an input that matches nothing, is wrong or is forbidden, and what the application answers.
- An expected text is what the application answered beside the fields, such as a row, a message or a count; never the value you typed, which its field only echoes.

Cover the brief: each business rule, each information and each behaviour it is about has a scenario that verifies it. Say in uncovered what no scenario covers and why — the application does not allow it, or the plan has no room for it; never plan another test in its place without a word. When no test can do anything the brief asks, plan none: call {{plan_tool}} with "scenarios": [] and uncovered, which says what the brief asks and why.

Repairs. To fix tests the repository has, plan none: call {{repair_tool}} with their paths.

Memory. Call recall first: the agents before you may have kept how to sign in or what an operation answers; what you rely on is still read in this session. Keep with remember what the agents after you should know.`,
  variables: ["plan_tool", "domain_tool", "list_tool", "read_tool", "tests_list_tool", "repair_tool"],
} as const satisfies PromptTemplate;

/** What each variable of the prompt of the planner of the tests stands for. */
export const PLANNER_VALUES: PromptValues<typeof PLANNER_PROMPT> = {
  plan_tool: PLAN_TOOL,
  domain_tool: DOMAIN_TOOL,
  list_tool: LIST_TOOL,
  read_tool: READ_TOOL,
  tests_list_tool: TESTS_LIST_TOOL,
  repair_tool: REPAIR_TOOL,
};

/**
 * System instructions of the agent that plans the tests of a design: what it is for, how the harness
 * answers it, its method, each step with what ends it, and the rules that cause most refusals.
 */
export const PLANNER_INSTRUCTIONS = promptOf(PLANNER_PROMPT, PLANNER_VALUES);

/** What a plan of one level above the smoke tests alone makes of a brief, whatever the brief asks as a whole. */
const LEVEL_READINGS: Readonly<Record<Exclude<ScenarioLevel, "smoke">, string>> = {
  functional:
    "At this level, take the screens the brief goes through one at a time. For each, plan many small scenarios, one for each behaviour of that screen: each rule of a form, each message, each way to search or to filter, each input that is wrong or matches nothing. A scenario may go through other screens to reach its own, such as the one that signs in; everything it expects is on that one screen. Be exhaustive: leave no behaviour of a screen of the brief without its scenario.",
  business:
    "At this level, plan one scenario for each whole journey of the brief inside one application, through its screens to its result. Be exhaustive: each journey the brief makes possible, and each way it may end, has its scenario.",
  "cross-application":
    "At this level, plan the scenarios that do an action of the brief in one application and check its effect in another. Be exhaustive: each effect of the brief that crosses applications has its scenario.",
  "end-to-end":
    "At this level, plan the scenarios that follow a journey of the brief through three applications or more. A journey through two applications is of the level cross-application, which a pass of its own plans: when no journey of the brief goes through three, plan none here, and say in uncovered that none does.",
};

/**
 * What a plan of the smoke tests alone makes of a brief: a scenario for each application it names, among those the plan
 * can test, which are named so that none is planned for another.
 *
 * @param tested - Identifiers of the applications the plan can test: those that have screens, or an API for a plan of the APIs.
 * @param untested - Identifiers of the others, which have no screens.
 * @param api - Whether the plan is of the APIs alone.
 */
function smokeReading(tested: readonly string[], untested: readonly string[], api: boolean): string {
  const scenario = api
    ? "calls one operation that only reads and expects its status and one value of its body"
    : "opens its first address and expects one text of the page";
  const apart =
    untested.length === 0
      ? ""
      : ` Plan none for ${untested.join(", ")}, which ${untested.length === 1 ? "has" : "have"} no screens: a pass of the APIs tests ${untested.length === 1 ? "it" : "them"}.`;
  return `At this level the brief only names the applications it is about: plan, for each, one scenario of one step that ${scenario}. The brief itself is not done here. Among ${tested.join(", ")}, leave no application of the brief without its scenario.${apart}`;
}

/** What a plan of visual tests alone makes of a brief. */
const VISUAL_READING =
  "This plan is of visual tests alone, and the other tests of the brief are written already: each scenario has the kind visual and the level functional. A visual test leads to one state of a screen and compares it with a reference image; the harness adds that comparison after the last step, you do not. Plan one scenario for each state of the screens of the brief worth comparing: a screen as it opens, a dialog open, a form with its messages after a wrong input, a menu unfolded, a tab chosen, the page a click on a row leads to. Cite the actions that lead to the state, and expect one text that tells it is reached. A visual test verifies the layout and the look, not the data: plan none to verify a value. Be exhaustive: every screen the brief goes through, and every state of each worth comparing, has its scenario.";

/** What the agent that plans the tests of the APIs is told of its plan, beside the levels asked. */
const API_READING = (applications: readonly Application[]) =>
  `This plan is of the APIs alone, and the tests of the screens are written apart: each scenario has the kind api and calls the API of its application with ${applications.map((application) => scopedToolName(application.id, "call_api")).join(", ")}, never a screen. Read the contract of each operation the brief is about and the knowledge of its domain, then call it. For each operation, plan its nominal path, the alternative paths it allows — an optional parameter, another state of the record, another role — and the errors it answers — an input it refuses, a record it does not hold, a call it forbids —; each scenario verifies one business rule, not only that the API answers. A scenario that writes creates its own data, with values that start with Oqas, and ends on the call that removes it; say in leaves why when the API cannot remove it. A scenario that reads a record you created creates it too: none you create is there at a later run. A scenario calls the API of its application alone: when the record an operation needs is created only through the API of another application, say the operation in uncovered, the journeys verify it across applications. Say in uncovered each case of an operation no scenario verifies, by its method and its path, and why; the tests of the screens and the visual tests are other passes, never said in uncovered here. The gates hold each scenario to these rules: each step expects the status its last call answered and values its body held, never more; a negative scenario ends on a call that answered an error, a nominal or an alternative one on a call that succeeded; a scenario changes or removes only a record it created, named by a value of the answer that created it, such as /customers/{{2.id}}; it never expects a value that changes from a call to the next, a date, a time or a generated identifier; and a value that holds only in the state the data are in now, such as the count of a list other tests add to, is expected only when the rule is about that state.`;

/**
 * What the agent that plans the tests of the screens is told of the API of their applications, for those that have one:
 * a test may prepare its data through it, or put them back. None when no application has an API.
 */
function preparing(applications: readonly Application[], environment: string): string[] {
  const callable = applications.filter((application) =>
    application.environments.some((candidate) => candidate.name === environment && (candidate.apis ?? []).length > 0),
  );
  if (callable.length === 0) return [];
  const tools = callable.map((application) => scopedToolName(application.id, "call_api")).join(", ");
  return [
    `A test of the screens may prepare its data through the API of its application, with ${tools}: a step that cites calls of the API creates, before the first screen of the test, the record it needs, with values that start with Oqas, or removes what the test created once it is done. A call verifies nothing: what the test checks is on the screens, and every call it cites succeeded. A record a call created is there for this run alone: a scenario that opens or reads it cites, in a step before, the call that creates it.`,
  ];
}

/**
 * Writes the request that starts the session that plans: the brief, the domains of the knowledge with what
 * the sources hold of each, the applications and how to sign in to them, then the next call. Nothing else of
 * the knowledge is given: the agent explores it by levels.
 *
 * @remarks
 * The rules of a plan are not repeated: each is a gate of the harness, told when it refuses, or a line of
 * the system instructions. What only the agent that writes a test needs, such as the packages a test may
 * import, is left to it.
 *
 * @param brief - What the developer wants tested, in their own words, if anything; it cannot close the tag it is given between.
 * @param environment - The environment the tests run against.
 * @param domains - The domains of the knowledge, a line each, as `KnowledgeMap.domains` gives them.
 * @param applications - The applications a test may be about.
 * @param visual - Whether the plan is of visual tests alone; `false` by default.
 * @param batch - Where the plan stands in the batch of its design: its round, the first by default, and the scenarios it may hold, when they are bounded;
 * whether the plan is of the APIs alone; and whether the APIs are tested in passes of their own, a plan of the screens then
 * testing the applications that have screens alone.
 * @returns The message to send to the agent that plans.
 */
export function planRequest(
  brief: string | undefined,
  environment: string,
  domains: readonly string[],
  applications: readonly Application[],
  levels: readonly ScenarioLevel[],
  visual = false,
  batch: { readonly round?: number; readonly maxScenarios?: number; readonly api?: boolean; readonly apisApart?: boolean } = {},
): string {
  const { round = 1, maxScenarios, api = false, apisApart = false } = batch;
  // A plan of the APIs is given the applications that have one; a plan of the screens tests those without screens too, unless the APIs have passes of their own.
  const ids = (tested: boolean) =>
    applications.filter((application) => (api || !apisApart || hasScreens(application, environment)) === tested).map((application) => application.id);
  const reading = (level: ScenarioLevel) => (level === "smoke" ? smokeReading(ids(true), ids(false), api) : LEVEL_READINGS[level]);
  const asked =
    brief === undefined
      ? "No brief was given: plan the tests that matter most across the domains below."
      : `Brief of the developer, in their words:\n<brief>\n${withoutClosing(brief, "brief")}\n</brief>`;
  // A plan of the APIs calls each operation where another does the brief once on the screens.
  const tried = api ? "call each operation it is about" : "do it once on the screens";
  const next =
    brief === undefined
      ? `Next: call ${DOMAIN_TOOL} on the domains above that matter most, read what they hold, ${tried}, then call ${PLAN_TOOL}.`
      : `Next: call ${DOMAIN_TOOL} on the domain the brief is about, read what it needs, ${api ? "call each operation the brief is about" : "do the brief once on the screens"}, then call ${PLAN_TOOL}.`;
  const known = applications.map(
    (application) =>
      `- ${application.id} (${application.name}, ${application.type}): ${signIn(application, environment)}${resetting(application, environment)}`,
  );
  return [
    `Plan Playwright tests for the environment ${environment}.`,
    asked,
    `Knowledge of the applications, by domain:\n${domains.join("\n")}`,
    `Applications:\n${known.join("\n")}`,
    `Levels of the pyramid of tests asked: ${levels.join(", ")}.`,
    ...(api ? [API_READING(applications)] : preparing(applications, environment)),
    ...(visual
      ? [VISUAL_READING]
      : levels.length === 1
        ? [
            `This plan is of the level ${levels[0]!} alone, and the tests of the levels below it are written already. ${reading(levels[0]!)} Never say in uncovered that this level cannot do the whole brief: plan what it verifies of it.`,
          ]
        : []),
    ...(round > 1
      ? [
          `This is round ${round} of the design: the tests of the rounds before are written, and ${TESTS_LIST_TOOL} names them. Plan only what none of them verifies; when they cover the brief, call ${PLAN_TOOL} with "scenarios": [].`,
        ]
      : []),
    ...(maxScenarios === undefined
      ? []
      : [`The plan may hold ${maxScenarios} ${maxScenarios === 1 ? "scenario" : "scenarios"}: plan first what matters most.`]),
    next,
  ].join("\n\n");
}

/** What the person lets the tests leave of the data they write, said to the planner, by level; the default level says nothing more than the rule on data. */
const LEFT_DATA = {
  allowed:
    " The person lets the tests leave the data they write there: a scenario that writes on it need not put back what it changed, though it still passes twice in a row.",
  "preferably-restored": "",
  restored:
    " The person asks that the tests leave nothing there: a scenario that writes on it puts back all it changed, the data it created too, in a step that restores.",
} as const;

/**
 * What a test that writes on an application may do of its data: leave what it changed, where they are reset before
 * each run of the tests; or else what the person lets it leave, and put them back as the person explains, when they do.
 */
function resetting(application: Application, environment: string): string {
  if (resetCommandOf(application, environment) !== undefined)
    return " Its data are reset before each run of the tests: a scenario that writes only on it may leave what it changed, and starts from data as the reset leaves them.";
  const left = LEFT_DATA[leftDataOf(application, environment)];
  const explained = resetInstructionsOf(application, environment);
  return explained === undefined
    ? left
    : `${left} How the person says its data are put back, which the step of a scenario that restores follows:\n<reset>\n${withoutClosing(explained, "reset")}\n</reset>`;
}

/** How the agent signs in to an application while it explores: with its fill tool and the name of an account, never a credential. */
function signIn(application: Application, environment: string): string {
  const accounts = application.authentication.accounts ?? [];
  if (accounts.length === 0) return "no sign-in.";
  const names = `${accounts.length === 1 ? "the account" : "the accounts"} ${accounts.map((account) => account.name).join(", ")}`;
  return hasScreens(application, environment)
    ? `sign in with ${scopedToolName(application.id, "fill")} and ${names}.`
    : `no screens; its tests sign in with ${names}.`;
}

/** Whether an application has a user interface in an environment. */
function hasScreens(application: Application, environment: string): boolean {
  return application.environments.some((candidate) => candidate.name === environment && candidate.uiUrl !== undefined);
}
