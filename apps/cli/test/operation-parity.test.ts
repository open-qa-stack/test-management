import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { operationIds, SCREEN_OPERATIONS, type OperationId } from "@open-qa-stack/domain";
import { parseArguments } from "../src/arguments/parse-arguments.ts";
import { initialState } from "../src/conversation/state/conversation-state.ts";
import { requestOf } from "../src/conversation/state/request.ts";
import { SLASH_COMMANDS, type SlashCommand } from "../src/conversation/state/slash-commands.ts";

/** What a client does not offer yet, and why: each is a gap still to close. */
interface Missing {
  readonly missing: string;
}

/** What only a client with a screen offers — a page shown live and acted on —, and why a terminal does not. */
interface OnScreen {
  readonly screen: string;
}

/** Why a terminal does not offer the operations on a browser of the instance. */
const ON_SCREEN: OnScreen = { screen: "a page is shown live and acted on in the screen of the console, which a terminal has not" };

/**
 * How the command offers each operation of the engine: the arguments that ask for it, or why it does not yet. Typed on
 * the operations, it does not compile while an operation of the engine is not said here.
 */
const COMMANDS: Readonly<Record<OperationId, readonly string[] | Missing | OnScreen>> = {
  "Sessions.project": ["project"],
  "Sessions.sessions": ["sessions"],
  "Sessions.session": ["show", "s"],
  "Sessions.open": ["--brief", "Orders."],
  "Sessions.resume": ["say", "s", "Go on."],
  "Sessions.say": ["say", "s", "Look at refunds."],
  "Sessions.interrupt": ["stop", "s"],
  "Sessions.pause": ["pause", "s"],
  "Sessions.skip": { missing: "a step is skipped from the button on its row in the console; no command asks for it yet" },
  "Sessions.events": ["attach", "s"],
  "Sessions.thread": ["show", "s"],
  "Sessions.launch": ["launch", "--environment", "local"],
  "Sessions.launches": ["launch", "--environment", "local"],
  "Sessions.remap": ["knowledge", "remap", "order-specs"],
  "Configuration.view": ["config", "show"],
  "Configuration.revisions": ["config", "history"],
  "Configuration.check": ["config", "check"],
  "Configuration.synchronise": ["config", "import"],
  "Configuration.save": ["model", "set", "--github", "--model", "gpt-5"],
  "Configuration.restore": ["config", "export"],
  "ModelConnection.check": ["model", "status"],
  "EnvironmentAddresses.check": ["applications", "check"],
  "Secrets.list": ["secrets"],
  "Secrets.save": ["secrets", "set", "MODEL_KEY"],
  "RepositorySetup.state": ["repository"],
  "RepositorySetup.prepare": ["--init"],
  "KnowledgeDocuments.list": ["knowledge", "list"],
  "KnowledgeDocuments.read": ["knowledge", "read", "manuals", "quotes.md"],
  "KnowledgeDocuments.upload": ["knowledge", "add-document", "manuals", "quotes.md"],
  "KnowledgeDocuments.remove": ["knowledge", "remove", "manuals", "quotes.md"],
  "KnowledgeDomains.list": ["knowledge", "domains"],
  "KnowledgeDomains.change": ["knowledge", "exclude", "orders"],
  "KnowledgeSources.check": ["knowledge", "check"],
  "KnowledgeMapping.state": ["knowledge", "mapping"],
  "RepositoryTests.listed": ["tests"],
  "RepositoryBlocks.catalog": ["blocks"],
  "JourneyReadings.read": ["blocks", "journeys/order.spec.ts"],
  "RecordingBlocks.make": ["recordings", "block", "r", "Ask a quote"],
  "RepositorySync.sync": ["repository", "sync"],
  "TestReviews.queue": ["reviews"],
  "TestReviews.proposal": ["reviews", "show", "r"],
  "TestReviews.decide": ["reviews", "validate", "r"],
  "TestReviews.restore": ["reviews", "restore", "r"],
  "TestReviews.correct": ["reviews", "correct", "r", "Use", "Max."],
  "Defects.list": ["defects"],
  "Defects.report": ["defects", "report", "a.spec.ts", "Orders", "S2", "Wrong total"],
  "Defects.change": ["defects", "fix", "D-1"],
  "AgentMemory.list": ["memory"],
  "AgentMemory.add": ["memory", "add", "design", "project", "Create", "customers", "by", "the", "API."],
  "AgentMemory.change": ["memory", "off", "m"],
  "TestReadings.read": ["tests", "read", "orders.spec.ts"],
  "TestReadings.trace": ["tests", "trace", "orders.spec.ts", "trace.zip"],
  "TestReadings.capture": ["tests", "capture", "orders.spec.ts", "2", "step-2.png"],
  "TestSources.read": ["tests", "source", "orders.spec.ts"],
  "TestSources.change": ["tests", "rename", "orders.spec.ts", "Search an order", "Find an order"],
  "Executions.page": ["executions", "--outcome", "failing"],
  "Executions.get": ["executions", "show", "e"],
  "Executions.ofFile": ["tests", "executions", "orders.spec.ts"],
  "Executions.verdicts": ["tests", "verdicts"],
  "Executions.versions": ["tests", "versions", "orders.spec.ts"],
  "Executions.qualify": ["executions", "qualify", "e", "orders.spec.ts", "Search", "flaky_test"],
  "Campaigns.plan": ["campaigns", "plan", "Release", "--environment", "local"],
  "Campaigns.list": ["campaigns"],
  "Campaigns.progress": ["campaigns", "show", "c"],
  "Campaigns.choose": ["campaigns", "choose", "c", "orders.spec.ts"],
  "Campaigns.ready": ["campaigns", "ready", "c"],
  "Campaigns.launch": ["campaigns", "launch", "c", "failed"],
  "Campaigns.close": ["campaigns", "close", "c"],
  "Schedules.plan": ["schedules", "add", "Nightly", "03:12", "monday", "--campaign", "c"],
  "Schedules.list": ["schedules"],
  "Schedules.pause": ["schedules", "pause", "s"],
  "Schedules.resume": ["schedules", "resume", "s"],
  "Schedules.remove": ["schedules", "remove", "s"],
  "AgentPrompts.list": ["agents", "default", "writer"],
  "CharterRules.list": ["charter"],
  "Sessions.screen": ON_SCREEN,
  "Sessions.designate": ON_SCREEN,
  "SharedBrowsers.open": ON_SCREEN,
  "SharedBrowsers.list": ON_SCREEN,
  "SharedBrowsers.follow": ON_SCREEN,
  "SharedBrowsers.act": ON_SCREEN,
  "SharedBrowsers.designate": ON_SCREEN,
  "SharedBrowsers.startRecording": ON_SCREEN,
  "SharedBrowsers.stopRecording": ON_SCREEN,
  "SharedBrowsers.close": ON_SCREEN,
  "SharedBrowsers.recordings": ["recordings"],
  "SharedBrowsers.recording": ["recordings", "show", "r"],
  "SharedBrowsers.markStep": ["recordings", "mark", "r", "2", "varied"],
  "SharedBrowsers.replay": ON_SCREEN,
  "SharedBrowsers.cutStep": ["recordings", "cut", "r", "2"],
  "SharedBrowsers.trace": ["recordings", "trace", "r", "trace.zip"],
  "SharedBrowsers.recordRun": ["recordings", "record", "apps/shop/tests/a.spec.ts"],
};

/**
 * How the conversation offers an operation: a command of its own typed after a slash, what is typed to run what `oqas`
 * runs, what the conversation does on its own, or nothing yet.
 */
type InConversation = { readonly slash: SlashCommand["name"] } | { readonly typed: string } | { readonly itself: string } | Missing | OnScreen;

/**
 * How the conversation offers each operation of the engine. Typed on the operations, it does not compile while an
 * operation of the engine is not said here.
 */
const CONVERSATION: Readonly<Record<OperationId, InConversation>> = {
  "Sessions.project": { itself: "its banner names the project" },
  "Sessions.sessions": { slash: "sessions" },
  "Sessions.session": { slash: "sessions" },
  "Sessions.open": { itself: "what is typed with no session followed opens one" },
  "Sessions.resume": { itself: "what is typed to a session that ended goes on with it" },
  "Sessions.say": { itself: "what is typed to a session that goes on is said to its agents" },
  "Sessions.interrupt": { slash: "stop" },
  "Sessions.pause": { slash: "pause" },
  "Sessions.skip": { missing: "a step is skipped from the button on its row in the console; no slash command asks for it yet" },
  "Sessions.events": { itself: "the session followed is shown live" },
  "Sessions.thread": { itself: "a session reopened shows its thread so far" },
  "Sessions.launch": { typed: "/launch --environment local" },
  "Sessions.launches": { typed: "/launch --environment local" },
  "Sessions.remap": { typed: "/knowledge remap" },
  "Configuration.view": { typed: "/config show" },
  "Configuration.revisions": { typed: "/config history" },
  "Configuration.check": { typed: "/config check" },
  "Configuration.synchronise": { typed: "/config import" },
  "Configuration.save": { typed: "/model set --github --model gpt-5" },
  "Configuration.restore": { typed: "/config export" },
  "ModelConnection.check": { slash: "model" },
  "EnvironmentAddresses.check": { typed: "/applications check" },
  "Secrets.list": { typed: "/secrets" },
  "Secrets.save": { typed: "/secrets set MODEL_KEY" },
  "RepositorySetup.state": { typed: "/repository" },
  "RepositorySetup.prepare": { typed: "/init" },
  "KnowledgeDocuments.list": { typed: "/knowledge list" },
  "KnowledgeDocuments.read": { typed: "/knowledge read manuals quotes.md" },
  "KnowledgeDocuments.upload": { typed: "/knowledge add-document manuals quotes.md" },
  "KnowledgeDocuments.remove": { typed: "/knowledge remove manuals quotes.md" },
  "KnowledgeDomains.list": { typed: "/knowledge domains" },
  "KnowledgeDomains.change": { typed: "/knowledge rename orders Sales" },
  "KnowledgeSources.check": { typed: "/knowledge check" },
  "KnowledgeMapping.state": { typed: "/knowledge mapping" },
  "RepositoryTests.listed": { typed: "/tests" },
  "RepositoryBlocks.catalog": { typed: "/blocks" },
  "JourneyReadings.read": { typed: "/blocks journeys/order.spec.ts" },
  "RecordingBlocks.make": { typed: "/recordings block r Ask a quote" },
  "RepositorySync.sync": { typed: "/repository sync" },
  "TestReviews.queue": { typed: "/reviews" },
  "TestReviews.proposal": { typed: "/reviews show r" },
  "TestReviews.decide": { typed: "/reviews validate r" },
  "TestReviews.restore": { typed: "/reviews restore r" },
  "TestReviews.correct": { typed: "/reviews correct r Use Max." },
  "Defects.list": { typed: "/defects" },
  "Defects.report": { typed: "/defects report a.spec.ts Orders S2 Total" },
  "Defects.change": { typed: "/defects fix D-1" },
  "AgentMemory.list": { typed: "/memory" },
  "AgentMemory.add": { typed: "/memory add design project Create customers by the API." },
  "AgentMemory.change": { typed: "/memory off m" },
  "TestReadings.read": { typed: "/tests read orders.spec.ts" },
  "TestReadings.trace": { typed: "/tests trace orders.spec.ts trace.zip" },
  "TestReadings.capture": { typed: "/tests capture orders.spec.ts 2 step-2.png" },
  "TestSources.read": { typed: "/tests source orders.spec.ts" },
  "TestSources.change": { typed: "/tests rename orders.spec.ts Orders Listing" },
  "Executions.page": { typed: "/executions --outcome failing" },
  "Executions.get": { typed: "/executions show e" },
  "Executions.ofFile": { typed: "/tests executions orders.spec.ts" },
  "Executions.verdicts": { typed: "/tests verdicts" },
  "Executions.versions": { typed: "/tests versions orders.spec.ts" },
  "Executions.qualify": { typed: "/executions qualify e orders.spec.ts Search flaky_test" },
  "Campaigns.plan": { typed: "/campaigns plan Release --environment local" },
  "Campaigns.list": { typed: "/campaigns" },
  "Campaigns.progress": { typed: "/campaigns show c" },
  "Campaigns.choose": { typed: "/campaigns choose c orders.spec.ts" },
  "Campaigns.ready": { typed: "/campaigns ready c" },
  "Campaigns.launch": { typed: "/campaigns launch c failed" },
  "Campaigns.close": { typed: "/campaigns close c" },
  "Schedules.plan": { typed: "/schedules add Nightly 03:12 orders.spec.ts --environment local" },
  "Schedules.list": { typed: "/schedules" },
  "Schedules.pause": { typed: "/schedules pause s" },
  "Schedules.resume": { typed: "/schedules resume s" },
  "Schedules.remove": { typed: "/schedules remove s" },
  "AgentPrompts.list": { typed: "/agents default writer" },
  "CharterRules.list": { typed: "/charter" },
  "Sessions.screen": ON_SCREEN,
  "Sessions.designate": ON_SCREEN,
  "SharedBrowsers.open": ON_SCREEN,
  "SharedBrowsers.list": ON_SCREEN,
  "SharedBrowsers.follow": ON_SCREEN,
  "SharedBrowsers.act": ON_SCREEN,
  "SharedBrowsers.designate": ON_SCREEN,
  "SharedBrowsers.startRecording": ON_SCREEN,
  "SharedBrowsers.stopRecording": ON_SCREEN,
  "SharedBrowsers.close": ON_SCREEN,
  "SharedBrowsers.recordings": { typed: "/recordings" },
  "SharedBrowsers.recording": { typed: "/recordings show r" },
  "SharedBrowsers.markStep": { typed: "/recordings mark r 2 secret SHOP_QUERY" },
  "SharedBrowsers.replay": ON_SCREEN,
  "SharedBrowsers.cutStep": { typed: "/recordings cut r 2" },
  "SharedBrowsers.trace": { typed: "/recordings trace r trace.zip" },
  "SharedBrowsers.recordRun": { typed: "/recordings record apps/shop/tests/a.spec.ts" },
};

/** Whether an offer says a screen is needed, which only the operations on a browser of the instance may say. */
function onScreen<Offer extends object>(id: OperationId, offer: Offer | OnScreen): offer is OnScreen {
  const screen = "screen" in offer;
  assert.equal(screen, SCREEN_OPERATIONS.includes(id), `${id}: only an operation on a browser of the instance is offered on a screen alone`);
  return screen;
}

/** The operations a client does not offer yet. */
const missingIn = (offers: Readonly<Record<OperationId, unknown>>): OperationId[] =>
  operationIds().filter((id) => typeof offers[id] === "object" && offers[id] !== null && "missing" in (offers[id] as object));

describe("the operations of the engine, as the command offers them", () => {
  it("each are asked for by arguments the command takes, or said missing with why", () => {
    for (const id of operationIds()) {
      const offer = COMMANDS[id];
      if (onScreen(id, offer)) continue;
      if ("missing" in offer) assert.ok(offer.missing.length > 0, id);
      else assert.ok(parseArguments(offer).ok, `${id}: oqas ${offer.join(" ")} is refused`);
    }
  });

  // A gap closed lowers this count, and a gap opened is refused: it only goes down.
  it("are missing no more than they were", () => {
    assert.equal(missingIn(COMMANDS).length, 0);
  });
});

describe("the operations of the engine, as the conversation offers them", () => {
  it("each are a command of the conversation, what runs the command, something it does on its own, or said missing with why", () => {
    const names = new Set(SLASH_COMMANDS.map(({ name }) => name));
    for (const id of operationIds()) {
      const offer = CONVERSATION[id];
      if (onScreen(id, offer)) continue;
      if ("slash" in offer) assert.ok(names.has(offer.slash), `${id}: /${offer.slash} is no command of the conversation`);
      else if ("typed" in offer)
        assert.ok(
          ["command", "secret", "remap"].includes(requestOf({ ...initialState([], 0), input: offer.typed }).kind),
          `${id}: ${offer.typed} runs nothing`,
        );
      else assert.ok(("itself" in offer ? offer.itself : offer.missing).length > 0, id);
    }
  });

  // A gap closed lowers this count, and a gap opened is refused: it only goes down.
  it("are missing no more than they were", () => {
    assert.equal(missingIn(CONVERSATION).length, 0);
  });
});
