import { approveAll, CopilotClient, type SessionConfig, type Tool } from "@github/copilot-sdk";
import type { AgentRuntime, AgentSession, SessionOptions, ToolDefinition } from "@open-qa-stack/domain";
import { SYSTEM_CLOCK, type Clock } from "../guardrails/clock.ts";
import { TaskBudget } from "../guardrails/task-budget.ts";
import type { ModelChannel } from "../model-gateway/model-channel.ts";
import type { ModelEndpoint } from "../model-gateway/model-endpoint.ts";
import type { RequestGate } from "../model-gateway/request-gate.ts";
import { CallQueue } from "../tools/call-queue.ts";
import { guardTool, type ToolReply } from "../tools/guard-tool.ts";
import { SessionImages } from "../tools/session-images.ts";
import { CopilotAgentSession } from "./copilot-agent-session.ts";
import { DIRECT_PROVIDER_NAMES, type DirectProvider } from "./direct-provider.ts";
import { EventRelay } from "./event-relay.ts";
import { preToolUse, type RefusedCall } from "./pre-tool-use.ts";
import { runtimeEnvironment } from "./runtime-environment.ts";

/** How a Copilot runtime reaches the model. */
export interface CopilotRuntimeOptions {
  /**
   * Where each session gets its channel to the model; usually a `ModelGateway`. Absent, the sessions reach a
   * model of GitHub Copilot with the GitHub account the machine signed in with.
   */
  readonly endpoint?: ModelEndpoint;
  /**
   * A server the SDK calls itself, without a gateway: the API of Anthropic, for its prompt cache. Ignored when an
   * endpoint is given.
   */
  readonly provider?: DirectProvider;
  /** Model identifier, as the model server names it. */
  readonly model: string;
  /** How much the model reasons, in a word the SDK offers for it, for a model of GitHub Copilot or of a direct provider; a server behind a gateway is told by the gateway. */
  readonly reasoningEffort?: string;
  /** Directory where the Copilot runtime keeps its state, apart from any user installation. */
  readonly homeDirectory: string;
  /** Where task durations are measured; the system clock when absent. */
  readonly clock?: Clock;
  /** Whether the model reads images, which the tools then give it; `false` when absent. */
  readonly vision?: boolean;
}

/**
 * AgentRuntime backed by the GitHub Copilot SDK: with a provider key on an OpenAI-compatible server, behind a
 * gateway; with a provider key on the API of Anthropic, which the SDK calls itself; or with the GitHub account of
 * the machine.
 *
 * @remarks
 * Behind a gateway, requests use the chat completions API, and no GitHub account is used. A direct provider is
 * called by the SDK in its own API, which keeps its prompt cache, with the key the runtime is given for it. With
 * neither, the runtime signs in as the GitHub CLI or the Copilot CLI did on the machine, and reads no token itself.
 * Without a gateway, each session counts its calls to the model and their tokens from the events of the SDK, since
 * no gateway sees them. Sessions offer their own tools only: the built-in tools of the runtime are off. The runtime
 * process gets the few environment variables it needs, never a key: the key of a direct provider goes with the
 * configuration of each session.
 *
 * Each session talks to its own gateway channel. A session with limits carries a task budget: its
 * channel counts each model call as an iteration and serves none once the task is stopped, and the SDK's pre-tool hook counts browser actions and refuses
 * calls once the task is stopped. Duration is checked at each of these checkpoints.
 *
 * With `vision`, the sessions declare that the model reads images, and the images the tools return go to
 * the model within the bounds of `SessionImages`; the SDK sends each one in a user message of its own,
 * after the result of its tool. Without it, the sessions declare nothing, and no image goes to the model.
 */
export class CopilotAgentRuntime implements AgentRuntime {
  private readonly options: CopilotRuntimeOptions;
  private readonly client: CopilotClient;
  private readonly sessions = new Set<CopilotAgentSession>();
  private started: Promise<void> | undefined;

  /** @param options - How the runtime reaches the model. */
  public constructor(options: CopilotRuntimeOptions) {
    this.options = options;
    this.client = new CopilotClient({
      useLoggedInUser: options.endpoint === undefined && options.provider === undefined,
      baseDirectory: options.homeDirectory,
      // The runtime works in its own folder: the agents reach the test repository through their tools alone, and the
      // runtime reads nothing of the folder the process runs in, such as its git repository.
      workingDirectory: options.homeDirectory,
      logLevel: "error",
      env: runtimeEnvironment(process.env),
    });
  }

  /** {@inheritDoc @open-qa-stack/domain#AgentRuntime.openSession} */
  public async openSession(options: SessionOptions): Promise<AgentSession> {
    this.started ??= this.client.start();
    await this.started;
    const relay = new EventRelay();
    const budget = options.limits === undefined ? undefined : new TaskBudget(options.limits, this.options.clock ?? SYSTEM_CLOCK);
    const refused = new Map<string, RefusedCall>();
    const browserTools = new Set(options.tools.filter((t) => t.browserAction === true).map((t) => t.name));
    const images = new SessionImages(this.options.vision === true);
    const reach = modelReach(this.options.endpoint, budget, this.options.reasoningEffort, this.options.provider);
    // The tools are given to the session before it exists: the one that ends its turn reaches it through this.
    const turn: { end?: () => Promise<void> } = {};
    const calls = new CallQueue();
    const sdkSession = await this.client.createSession({
      model: this.options.model,
      ...reach.config,
      onPermissionRequest: approveAll,
      availableTools: options.tools.map((t) => t.name),
      systemMessage: { mode: "replace", content: options.instructions },
      tools: options.tools.map((tool) => sdkTool(tool, relay, images, calls, () => turn.end!())),
      hooks: { onPreToolUse: (input) => preToolUse(input, { budget, browserTools, refused }) },
      ...visionCapability(this.options.vision === true),
    });
    turn.end = () => {
      calls.halt();
      return sdkSession.abort();
    };
    const wiring = { ...reach.wiring, toolNames: new Set(options.tools.map((t) => t.name)), budget, refused };
    const session = new CopilotAgentSession(sdkSession, relay, wiring, () => this.sessions.delete(session));
    this.sessions.add(session);
    return session;
  }

  /** {@inheritDoc @open-qa-stack/domain#AgentRuntime.close} */
  public async close(): Promise<void> {
    await Promise.all([...this.sessions].map((s) => s.close()));
    if (this.started === undefined) return;
    await this.started;
    await this.client.stop();
  }
}

/** How a session reaches its model: what its configuration tells the SDK, and the channel it wires, when it has one. */
export interface SessionReach {
  readonly config: Pick<SessionConfig, "provider" | "reasoningEffort">;
  readonly wiring: { readonly channel?: ModelChannel; readonly source?: string };
}

/**
 * How a session reaches its model: through a channel of the gateway, as an OpenAI-compatible server; or, with no
 * gateway, straight to a direct provider, or through the GitHub account of the machine, with the effort of
 * reasoning asked for.
 *
 * @param endpoint - The gateway, or `undefined` when the SDK calls the model itself.
 * @param gate - What decides whether a request of the channel is served.
 * @param reasoningEffort - How much the model reasons when the SDK calls it itself; a gateway tells its server itself.
 * @param provider - The server the SDK calls itself, or `undefined` for a model of GitHub Copilot.
 * @returns The part of the configuration of the session that says it, the channel of the session, and who a failure names without one.
 */
export function modelReach(
  endpoint: ModelEndpoint | undefined,
  gate: RequestGate | undefined,
  reasoningEffort: string | undefined,
  provider?: DirectProvider,
): SessionReach {
  if (endpoint !== undefined) {
    const channel = endpoint.createChannel(gate);
    return { config: { provider: { type: "openai", wireApi: "completions", baseUrl: channel.baseUrl } }, wiring: { channel } };
  }
  const effort = reasoningEffort === undefined ? {} : { reasoningEffort };
  if (provider === undefined) return { config: effort, wiring: {} };
  return { config: { provider: { ...provider }, ...effort }, wiring: { source: DIRECT_PROVIDER_NAMES[provider.type] } };
}

/**
 * What a session declares of the model: that it reads images, when it does; nothing otherwise, so that the
 * SDK removes any image from what it sends.
 *
 * @param vision - Whether the model reads images.
 * @returns The part of the configuration of the session that declares it.
 */
export function visionCapability(vision: boolean): Pick<SessionConfig, "modelCapabilities"> {
  return vision ? { modelCapabilities: { supports: { vision: true } } } : {};
}

/** What a call gives when the turn ended before it could run: the model reads it, if at all, in a later turn. */
const TURN_ENDED: ToolReply = { error: "The turn ended before this call ran." };

/**
 * The SDK form of a tool, guarded, reporting to the session's relay, giving the model the images it is shown, and
 * ending the turn once it returned a final result. Its calls run in the queue of the session: one after the other,
 * in the order the model wrote them.
 */
function sdkTool(tool: ToolDefinition, relay: EventRelay, images: SessionImages, calls: CallQueue, endTurn: () => Promise<void>): Tool {
  const run = guardTool(tool, (event) => relay.push(event), images, endTurn);
  return {
    name: tool.name,
    description: tool.description,
    parameters: { ...tool.parameters },
    handler: async (args, invocation) => {
      const reply = await calls.run(() => run(args, invocation.toolCallId), TURN_ENDED);
      if (!("images" in reply)) return JSON.stringify(reply);
      const { images, ...text } = reply;
      return { textResultForLlm: JSON.stringify(text), binaryResultsForLlm: images.map((image) => ({ type: "image", ...image })), resultType: "success" };
    },
  };
}
