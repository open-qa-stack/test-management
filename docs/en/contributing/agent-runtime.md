# Agent runtime

**English** · [Français](../../fr/contributing/agent-runtime.md)

The agent runtime is how the harness talks to a model. The harness only knows the `AgentRuntime` interface of `@open-qa-stack/domain`, so it never depends on how the model is reached: a local server, a hosted provider or GitHub Copilot all look the same to it.

A runtime opens sessions; a session receives messages and yields events:

```ts
const runtime: AgentRuntime = new CopilotAgentRuntime({ endpoint: gateway, model: "qwen/qwen3-coder-30b", homeDirectory });
const session = await runtime.openSession({ instructions, tools });
for await (const event of session.send("Map the application.")) {
  // reasoning, text, tool-call, tool-result, tool-error, then end or error
}
await session.close();
await runtime.close();
```

## Events

| Event | Meaning |
|---|---|
| `reasoning` | What the model thought before it answered or called a tool, when the model gives it. |
| `text` | Text the model produced. |
| `tool-call` | The model called a tool, with these arguments. |
| `tool-result` | The tool ran and returned this result. A result with an image is reported as the model reads it: the image by its type and size only, or the reason it was not shown. |
| `tool-error` | The call produced no result. The model is told and may try again. See [tool errors](#tool-errors). |
| `end` | The agent has answered the message. A session with limits gives the counters it used: see [counters](#counters). |
| `stopped` | The harness stopped the task at a limit. The reason names the limit (`iterations`, `duration` or `actions`) and gives its counters: see [counters](#counters). |
| `error` | The turn cannot go on. See [errors](#errors). The session can take another message after a model error. A session with limits gives its counters here too, as `stopped` does. |

### Tool errors

| Kind | When |
|---|---|
| `unknown-tool` | The session offers no such tool. |
| `invalid-arguments` | The arguments did not match the tool's schema, so the tool did not run. |
| `limit-reached` | A limit of the task refused the call: `The task reached its <limit> limit; the call did not run.` |
| `failed` | The tool threw. |

### Errors

| Error | When |
|---|---|
| `ModelUnreachableError` | The model server did not answer. The error names the address tried. |
| `ReplayMissError` | A replayed session sent a request its recording lacks. |
| `ModelKeyRefusedError` | The server refused the key, with status `401` or `403`. |
| `ModelResponseError` | The server answered with an error, or with something that is not JSON. |
| `SessionClosedError` | The session was closed during the turn. |

### Counters

`end` gives:

- iterations, actions and elapsed time;
- the tokens sent and received (`inputTokens`, `outputTokens`), once the model reported some;
- among the tokens sent, those its server read from its cache (`cachedTokens`, from `usage.prompt_tokens_details.cached_tokens`, or `cacheReadTokens` of the SDK) and those it wrote to it (`cacheWriteTokens`, which the SDK reports for a provider called in its own API), once it reported some;
- the tokens of the images (`imageTokens`), once one was sent.

`stopped` gives iterations, actions, elapsed time and, once the model reported some, `inputTokens` and `outputTokens`, and `imageTokens` once an image was sent.

## Limits

A session may carry `limits`: model calls (iterations), duration and browser actions.

- **Model calls**: its gateway channel counts each model call and serves none once the task is stopped.
- **Browser actions**: the Copilot pre-tool hook counts each call of a tool declared with `browserAction: true`, and refuses calls once the task is stopped.
- **Duration**: checked before each model call and each tool call.

A call that reaches a limit exactly runs; the next one does not. A stopped turn ends with `stopped`, and its verdict is `indeterminate`, whatever the model says.

The channel also adds up tokens:

- the tokens each answer of the model reports in its `usage` (`prompt_tokens` and `completion_tokens`); a model that reports none leaves the counters without tokens;
- the images, which it counts itself, since models leave them out of `usage`: each image costs `imageTokens`, its width times its height over 1024, rounded up, in each call that carries it.

## Tools

A tool has a `name`, a `description` for the model, a JSON Schema of its `parameters`, and an `execute` function.

### Arguments

Arguments are checked against the schema before `execute` runs; arguments that do not match never reach it. The model is told what is wrong in sentences it can act on, such as `arguments/items holds more than 40 items: give 40 at most` or `arguments/domains/0 needs the property label`:

- six problems at most;
- for a field that accepts several shapes, against the shape its value is closest to.

### Images

A tool gives the model images by returning an `ImageToolResult`: what the model reads, and one PNG image, or two (`MAX_RESULT_IMAGES`) to compare a screen before and after an action. The images of one result are shown together or not at all, and its result tells them under `image`, or `images` for two.

A runtime created with `vision: true` declares that the model reads images. It then shows the model the images of a session, within these limits:

| Limit | Constant | Why |
|---|---|---|
| Three images per session at most | `MAX_SESSION_IMAGES` | An image stays in the conversation and goes again with each later call. |
| 2000 pixels a side at most | `MAX_IMAGE_SIDE` | The SDK would reduce a larger one before sending it. |
| 3 MiB at most | `MAX_IMAGE_BYTES` | The same. |

For any other image, or without `vision`, the model reads the result alone, with the reason under `imageNotShown`.

The Copilot SDK sends the result in the tool message, then the image in a user message of its own, as a data URL. Without the declaration, it would leave the image out.

### Order of the calls

The calls of a session run one after the other, in the order the model wrote them, even when a model writes several in one turn. Each starts once the one before it settled, whatever that gave. So a click never lands before the text typed for it, and each call reports the application as the model left it. Two sessions never wait on each other.

### Ending a turn from a tool

A tool ends the turn by returning a `FinalToolResult`: the agent handed in what the session was for, and one more call to the model would only have it say so.

- The runtime reports the value as the result of the call, then aborts the turn in the SDK before the result goes back to the model.
- The turn ends with `end` and its counters, like one the agent ended itself.
- The session stays open. In a later turn, the model reads that the call was interrupted, as it does for the other calls it made beside it.
- The calls of the same turn still waiting behind it do not run.

## The Copilot implementation

`CopilotAgentRuntime` drives the GitHub Copilot SDK, in one of two ways:

| Given | How it reaches the model |
|---|---|
| An `endpoint` | It reaches a provider key on an OpenAI-compatible server (chat completions) through the gateway. No GitHub account is used. |
| No `endpoint` | It reaches a model of GitHub Copilot with the account the GitHub CLI or the Copilot CLI signed in with on the machine, and reads no token. Since no gateway sees its requests, each session counts its calls to the model and their tokens from the events of the SDK (`assistant.turn_start`, `assistant.usage`), and stops once a limit stopped its task. A failure is reported as the SDK words it. |

In both cases:

- Sessions offer their own tools only: the built-in tools of the Copilot runtime are off.
- The runtime process gets only the environment variables it needs to start (`PATH`, `HOME`, the locale and the temporary folders), never a key.
- Tool calls are reported in the order the model listed them, and run one after the other, as [Tools](#tools) says.
- The SDK ships the Copilot runtime for each platform as an optional dependency of `@github/copilot-sdk`; installing the package installs it.

## The model gateway

The runtime never calls the model server directly. It calls a `ModelGateway`, a local HTTP server, which works in one of three modes:

| Mode | What it does |
|---|---|
| `live` | Forwards each request to the model server. |
| `record` | Forwards each request and keeps every successful exchange as a [recording](recording-format.md). |
| `replay` | Answers from a recording and never contacts a model. |

What it handles for the runtime:

- **Typed errors.** Because the gateway makes the call, it knows why one fails, and the runtime turns that into a typed error. When the model server answers with an error status, the error gives the reason its answer states, on one line and cut to 300 characters, such as `The model answered with status 400: Unsupported parameter.`
- **Fast failure.** A failure is answered with status 400, which the Copilot runtime reports at once; it would otherwise retry an unreachable server for about twenty seconds.
- **The key.** An API key is given to the gateway only. It is sent to the model server as a bearer token and never reaches the Copilot runtime, a recording, a log or an error.
- **One channel per session.** Each session talks to its own channel of the gateway (`createChannel`), which keeps its own limits and its own latest failure: sessions never see each other's.
- **Waiting.** The gateway waits up to two minutes for the model to answer one call, or the wait its upstream gives (`timeoutMs`). A call left without an answer is sent once more, since a hosted model sometimes leaves one hanging. When the second gets none either, the error says so: `The model gave no answer within 120 seconds, 2 times in a row.`

## Checking a model

`TOOL_CALLING_CHECK` is a session with two tools, one without arguments and one with structured arguments, and a message that asks for both and for their results in the answer. A model handles tool calls for this check when it:

- calls both tools, with arguments that match their schemas;
- calls no other tool;
- quotes both results.

To run it against a model server and write the recording:

```sh
pnpm record:tool-calling --model <id> --server "<name and version>" --out <file>
```

## Checking a connection to the model

`checkGitHubAccount(env)` tells who is signed in to GitHub on the machine, and the models Copilot offers them, those it disables left out. The client of the SDK starts in a folder of its own, removed afterwards.

| Answer | When |
|---|---|
| `connected` | With the account and its models. |
| `no-models` | Copilot offers the account no model. |
| `signed-out` | No account is signed in. |

`checkProviderModels(baseUrl, apiKey)` lists the models of an OpenAI-compatible server, `GET <baseUrl>/models`, with the key when there is one.

| Answer | When |
|---|---|
| `connected` | With the models it names, sorted, or without a list when it gives none. |
| `key-refused` | On `401` or `403`. |
| `unreachable` | Nothing answers within 10 seconds. |
