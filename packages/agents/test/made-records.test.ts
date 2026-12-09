import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { MadeRecords, PLAN_RUN_DATA, type MakingCall, type RelyingScenario } from "../src/designer/made-records.ts";

/** Two sessions of one run. */
const FIRST = {};
const SECOND = {};

/** A call that created the policy p7 of a customer, the third action of the first session. */
const created = (changes: Partial<MakingCall> = {}): MakingCall => ({
  session: FIRST,
  action: 3,
  method: "POST",
  path: "/customers/c1/policies?notify=false",
  status: 201,
  sent: [{ notify: "false" }, { customerId: "c1", premium: 40 }],
  body: { policyId: "p7", customerId: "c1", premium: 40, lines: [{ id: "l1" }] },
  ...changes,
});

/** A scenario of the screens of the first session, which opens the page of the policy p7 with its fifth action. */
const scenario = (changes: Partial<RelyingScenario> = {}): RelyingScenario => ({
  id: "policy-detail",
  session: FIRST,
  actions: [{ number: 5, told: 'cites the action 5 (await page.goto("/policies/p7");),', texts: ["/policies/p7"] }],
  data: [],
  api: false,
  tool: "desk_call_api",
  ...changes,
});

/** The records after the calls given. */
function records(...calls: MakingCall[]): MadeRecords {
  const made = new MadeRecords();
  for (const call of calls) made.note(call);
  return made;
}

describe("the records a run created", () => {
  it("refuse a scenario that names one its session created without citing the call that did, and say how it creates its own", () => {
    assert.deepEqual(records(created()).refusals(scenario()), [
      {
        code: PLAN_RUN_DATA,
        message:
          'scenario policy-detail cites the action 5 (await page.goto("/policies/p7");), that names policies/p7, a record the call 3 created while you explored: the application did not hold it before this run, and a later run does not find it. Make the scenario create its own: cite the call 3 in a step before, so that its test creates the record it then opens or reads; or rely on a record the application held before the run.',
      },
    ]);
  });

  it("let a scenario of the screens that cites the call that created the record open it", () => {
    const own = scenario({ actions: [{ number: 3, told: "cites the call 3 (POST /customers/c1/policies),", texts: [] }, ...scenario().actions] });
    assert.deepEqual(records(created()).refusals(own), []);
  });

  it("refuse a scenario of an API that names by its identifier the record it created, which a value of the answer names", () => {
    const read = { number: 4, told: "cites the call 4 (GET /policies/p7),", texts: ["/policies/p7"] };
    const [refusal] = records(created()).refusals(scenario({ api: true, actions: [{ number: 3, told: "", texts: [] }, read] }));
    assert.match(
      refusal!.message,
      /^scenario policy-detail cites the call 4 \(GET \/policies\/p7\), that names policies\/p7, .*: cite the call 3 in a step before, then make the call again with a path that names the record by a value of that answer, such as policies\/\{\{3\.policyId\}\}; or rely/,
    );
  });

  it("refuse a scenario that names a record an earlier session of the run created, which only a call of its own creates again", () => {
    const later = scenario({ session: SECOND, actions: [{ number: 3, told: "cites the call 3 (GET /policies/p7),", texts: ["/policies/p7"] }] });
    const made = records(created());
    assert.match(
      made.refusals(later)[0]!.message,
      /a record an earlier session of this run created: .* create one with desk_call_api, and cite that call in a step before, so that its test creates/,
    );
    assert.match(made.refusals({ ...later, api: true })[0]!.message, /such as policies\/\{\{N\.policyId\}\}; or rely/);
  });

  it("find a record named by a value typed or sent, or by a value of the data, when its identifier is no number alone", () => {
    const made = records(created(), created({ action: 6, path: "/quotes", sent: [], body: { id: 26 } }));
    const typed = scenario({ actions: [{ number: 8, told: "cites the action 8,", texts: ["Oqas", "p7"] }] });
    assert.match(made.refusals(typed)[0]!.message, /cites the action 8, that names policies\/p7/);
    assert.match(made.refusals(scenario({ actions: [], data: ["p7"] }))[0]!.message, /gives in its data a value that names policies\/p7/);
    // A number alone names a record in a path only: 26 is also a price, an age, a count.
    assert.deepEqual(made.refusals(scenario({ actions: [], data: ["26", "p70"] })), []);
    const paths = ["/quotes/26?expand=all", "quotes/26/history", "/quotes/260", "/requests/26", "/quotes"];
    const refused = paths.map((path) => made.refusals(scenario({ actions: [{ number: 9, told: "opens", texts: [path] }] })).length);
    assert.deepEqual(refused, [1, 1, 0, 0, 0]);
  });

  it("keep one record for each identifier a call was answered that it did not give itself", () => {
    const made = records(created());
    // The customer was there before the call, which named it; the line is no record of its own.
    const named = (text: string) => made.refusals(scenario({ actions: [], data: [text] })).length;
    assert.deepEqual([named("p7"), named("c1"), named("l1")], [1, 0, 0]);
    // The customer named in the path alone was there too.
    assert.equal(records(created({ sent: [] })).refusals(scenario({ actions: [], data: ["c1"] })).length, 0);
  });

  it("keep nothing of a call that created no record", () => {
    const none = [
      created({ method: "PATCH" }),
      created({ status: 409 }),
      created({ body: "created" }),
      created({ body: null }),
      created({ body: [{ policyId: "p7" }] }),
      created({ body: { policyId: "" } }),
      created({ body: { policyId: { value: "p7" } } }),
      created({ path: "/{{2.id}}" }),
    ];
    assert.deepEqual(records(...none).refusals(scenario()), []);
  });
});
