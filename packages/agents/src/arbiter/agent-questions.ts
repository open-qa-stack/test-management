import type { ToolDefinition } from "@open-qa-stack/domain";
import type { Inbox } from "../common/inbox.ts";
import type { Journal } from "../common/journal.ts";
import type { Arbiter } from "./arbiter.ts";

/** Name of the tool an agent asks a question with. */
export const ASK_TOOL = "ask_question";

/** Most questions the agents of one design may ask. */
export const MAX_QUESTIONS = 5;

/** What comes between a question and the answers its agent proposes, in the journal, which the thread reads them by. */
export const CHOICES = " — choices: ";

/** Most answers an agent may propose with its question. */
const MAX_CHOICES = 4;

/** What the questions of a design need. */
export interface AgentQuestionsOptions {
  /** The agent that answers when no person does. */
  readonly arbiter: Arbiter;
  /** What the person asked of the work, when they asked something. */
  readonly brief?: string;
  /** Where the questions and their answers are written. */
  readonly journal: Journal;
  /**
   * For a design a person follows, which asked to be questioned: the inbox the answer of the person comes in, and how
   * long it is waited for, in milliseconds; none when the arbiter answers at once.
   */
  readonly person?: { readonly inbox: Inbox; readonly waitMs: number };
  /** Waits for some milliseconds; a timer by default. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** The clock, in milliseconds since the epoch. */
  readonly now?: () => number;
}

/** The answer a question was given, and who gave it. */
interface Answered {
  readonly answer: string;
  readonly by: "person" | "arbiter";
}

/**
 * The questions the agents of a design ask while they work, and the answers they are given.
 *
 * @remarks
 * An agent that doubts asks rather than guesses: a question with the answers it sees, when it sees some. A person who
 * asked to be questioned is asked first — the next message they send is the answer —; when none comes within the wait,
 * or when no person asked to be, the arbiter answers in their place. Each question and each answer is written to the
 * journal, with who answered. A design asks `MAX_QUESTIONS` at most: past them, the agent is told to decide.
 */
export class AgentQuestions {
  private readonly options: AgentQuestionsOptions;
  private asked = 0;

  /** @param options - The arbiter, the brief, the journal, and the person who answers first when there is one. */
  public constructor(options: AgentQuestionsOptions) {
    this.options = options;
  }

  /**
   * The tool an agent asks with.
   *
   * @param role - The agent that asks, such as `planner` or `writer`.
   * @param context - What it works on, which the arbiter is told, such as the scenario it writes the test of.
   * @returns The tool.
   */
  public tool(role: string, context?: string): ToolDefinition {
    return {
      name: ASK_TOOL,
      description: `Asks a question when you hesitate between choices the knowledge and the screens do not settle, instead of guessing. Look first: read the sources and try the screens. Give the answers you see, ${MAX_CHOICES} at most. ${MAX_QUESTIONS} questions at most per design.`,
      parameters: {
        type: "object",
        properties: {
          question: { type: "string", minLength: 1, description: "The question, with what you saw that leaves it open." },
          choices: { type: "array", maxItems: MAX_CHOICES, items: { type: "string", minLength: 1 }, description: "The answers you see, when you see some." },
        },
        required: ["question"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const { question, choices = [] } = args as { question: string; choices?: string[] };
        if (this.asked >= MAX_QUESTIONS)
          return { error: `The ${MAX_QUESTIONS} questions of this design are asked already: decide with what you read and saw, and say why in your work.` };
        this.asked += 1;
        const { journal } = this.options;
        journal.record("info", `The ${role} asks: ${oneLine(question)}${choices.length === 0 ? "" : `${CHOICES}${choices.map(oneLine).join(" / ")}`}`);
        const { answer, by } = await this.answered(role, question, choices, context);
        journal.record("info", `${by === "person" ? "The person" : "The arbiter"} answers the ${role}: ${oneLine(answer)}`);
        return { answer, by };
      },
    };
  }

  /** The answer of the person, when one comes within the wait; else that of the arbiter. */
  private async answered(role: string, question: string, choices: readonly string[], context: string | undefined): Promise<Answered> {
    const heard = await this.heard();
    if (heard !== undefined) return { answer: heard, by: "person" };
    const { arbiter, brief } = this.options;
    const answer = await arbiter
      .answer({
        role,
        question,
        ...(choices.length === 0 ? {} : { choices }),
        ...(brief === undefined ? {} : { brief }),
        ...(context === undefined ? {} : { context }),
      })
      .catch(
        (failure: unknown) =>
          `No answer could be had (${failure instanceof Error ? failure.message : String(failure)}): decide with what you read and saw, and say why.`,
      );
    return { answer, by: "arbiter" };
  }

  /** The next message of the person, taken as the answer, when one comes within the wait; none without a person. */
  private async heard(): Promise<string | undefined> {
    const { person, sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)), now = Date.now } = this.options;
    if (person === undefined) return undefined;
    const until = now() + person.waitMs;
    for (;;) {
      const [message] = person.inbox.pending();
      if (message !== undefined) {
        person.inbox.delivered(message.number);
        return message.text;
      }
      if (now() >= until) return undefined;
      await sleep(Math.min(1000, until - now()));
    }
  }
}

/** A text on one line, as the journal keeps it. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
