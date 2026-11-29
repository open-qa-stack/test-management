import assert from "node:assert/strict";
import type { SessionScript, Step } from "@open-qa-stack/domain/sessions";
import { describe, it } from "vitest";
import { liveFacts } from "../../src/agent/live-facts.ts";
import type { PhaseView } from "../../src/agent/session-phases.ts";

/** A thread of these steps. */
const script = (...steps: readonly Step[]): SessionScript => ({ id: "s", title: "t", sources: [], stage: "live", steps });
/** The scope of a run that asks for three levels within two hours. */
const SCOPE = {
  kind: "scope",
  at: "09:00:00",
  title: "scope",
  environment: "local",
  applications: ["shop"],
  levels: ["smoke", "functional", "business"],
  guardrailMinutes: 120,
} as Step;
/** A plan of two scenarios of a level. */
const plan = (level: string) =>
  ({ kind: "plan", at: "09:01:00", title: "plan", scenarios: ["a", "b"].map((id) => ({ id, level, refusals: [] })) }) as unknown as Step;
/** The phase under way, which wrote one test. */
const PHASE = { written: 1 } as PhaseView;

describe("what is known of a session that goes on", () => {
  it("is the guardrail of its run, the tests its pass closed of those its plan holds, and its level among those asked", () => {
    assert.deepEqual(liveFacts(script(SCOPE, plan("functional")), [PHASE]), {
      guardrailMinutes: 120,
      tests: { closed: 1, planned: 2 },
      level: { rank: 2, count: 3, name: "functional" },
    });
  });

  it("is nothing of the tests nor of the level before a plan, nor of the guardrail a scope did not tell", () => {
    const { guardrailMinutes: _, ...told } = SCOPE as Step & { guardrailMinutes?: number };
    assert.deepEqual(liveFacts(script(told as Step), []), {});
    assert.deepEqual(liveFacts(script(), []), {});
  });

  it("counts nothing closed before a phase, and tells no level the scope does not ask for", () => {
    assert.deepEqual(liveFacts(script(SCOPE, plan("end-to-end")), []), { guardrailMinutes: 120, tests: { closed: 0, planned: 2 } });
    const empty = { kind: "plan", at: "09:01:00", title: "plan", scenarios: [] } as unknown as Step;
    assert.deepEqual(liveFacts(script(SCOPE, empty), [PHASE]), { guardrailMinutes: 120, tests: { closed: 1, planned: 0 } });
  });
});
