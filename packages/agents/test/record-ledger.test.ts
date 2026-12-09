import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { DataRecord } from "@open-qa-stack/domain";
import { RecordLedger, recordsOf } from "../src/designer/record-ledger.ts";

const NOW = () => new Date("2026-12-09T10:00:00.000Z");
const AT = "2026-12-09T10:00:00.000Z";

/** A customer of the ledger an earlier run kept, which a test reads. */
const KEPT: DataRecord = {
  application: "ledger",
  collection: "customers",
  identifier: "c1",
  state: "native",
  users: [{ scenario: "read-customer", title: "Read a customer" }],
  seenAt: "2026-12-01T10:00:00.000Z",
};

/** A call of the ledger that succeeded and created nothing. */
const call = (method: string, path: string, status = 200, created: { collection: string; identifier: string }[] = []) => ({
  application: "ledger",
  method,
  path,
  status,
  created,
});

describe("the records a path names", () => {
  it("are the parts that hold a digit after a part that holds none, the address and the query aside", () => {
    assert.deepEqual(recordsOf("/customers/c1/policies/p-12?limit=5"), [
      { collection: "customers", identifier: "c1" },
      { collection: "policies", identifier: "p-12" },
    ]);
    assert.deepEqual(recordsOf("http://desk.test:8080/customers/rg%2F7"), [{ collection: "customers", identifier: "rg/7" }]);
    // A placeholder names the record of another call, a part of letters no record, and a number after a number is none.
    assert.deepEqual(recordsOf("/customers/{{3.id}}/v2/7/search"), []);
    assert.deepEqual(recordsOf("4/5"), []);
  });
});

describe("the ledger of the records the agents called", () => {
  it("notes a record read as native, one created as such, and keeps what the run saw", () => {
    const ledger = new RecordLedger([], NOW);
    assert.equal(ledger.observe(call("GET", "/customers/c1")), undefined);
    assert.equal(ledger.observe(call("POST", "/customers", 201, [{ collection: "customers", identifier: "c2" }])), undefined);
    // A call refused did nothing.
    assert.equal(ledger.observe(call("GET", "/customers/c3", 404)), undefined);
    assert.deepEqual(ledger.changes(), [
      { application: "ledger", collection: "customers", identifier: "c1", state: "native", users: [], seenAt: AT },
      { application: "ledger", collection: "customers", identifier: "c2", state: "created", changedBy: "POST /customers", users: [], seenAt: AT },
    ]);
  });

  it("warns of a change, a removal or an addition under a record tests rely on, and notes where it stands", () => {
    const ledger = new RecordLedger([KEPT, { ...KEPT, identifier: "c4", users: [...KEPT.users, { scenario: "list", title: "List the customers" }] }], NOW);
    assert.equal(
      ledger.observe(call("PATCH", "/customers/c1?notify=no")),
      'PATCH /customers/c1 changes customers/c1, which the test "Read a customer" relies on: it may fail at the next run. Put the record back as it was before your session ends, or work on a record you create.',
    );
    assert.match(ledger.observe(call("POST", "/customers/c1/notes", 201))!, /^POST \/customers\/c1\/notes adds a record under customers\/c1, which the test/);
    assert.match(
      ledger.observe(call("DELETE", "/customers/c4"))!,
      /^DELETE \/customers\/c4 removes customers\/c4, which the tests "Read a customer", "List the customers" rely on: they may fail/,
    );
    assert.deepEqual(
      ledger.changes().map(({ identifier, state, changedBy }) => [identifier, state, changedBy]),
      [
        ["c1", "changed", "PATCH /customers/c1"],
        ["c4", "removed", "DELETE /customers/c4"],
      ],
    );
  });

  it("keeps a record an agent created as created when it changes it, and warns of nothing no test relies on", () => {
    const ledger = new RecordLedger([], NOW);
    ledger.observe(call("POST", "/customers", 201, [{ collection: "customers", identifier: "c2" }]));
    assert.equal(ledger.observe(call("PUT", "/customers/c2")), undefined);
    assert.equal(ledger.observe(call("POST", "/customers/c2/notes", 201)), undefined);
    assert.equal(ledger.observe(call("HEAD", "/customers/c2")), undefined);
    assert.deepEqual(
      ledger.changes().map(({ identifier, state, changedBy }) => [identifier, state, changedBy]),
      [["c2", "created", "PUT /customers/c2"]],
    );
  });

  it("notes the tests of a plan on the records their actions name, those of their last plan alone, none created by an agent", () => {
    const ledger = new RecordLedger([KEPT], NOW);
    ledger.observe(call("POST", "/customers", 201, [{ collection: "customers", identifier: "c2" }]));
    const cited = [
      { application: "ledger", path: "/customers/c1" },
      { application: "ledger", path: "/customers/c1/orders/o7" },
      { application: "ledger", path: "/customers/c2" },
      { application: "desk", path: "http://desk.test/customers/c1" },
    ];
    ledger.use({ id: "read-orders", title: "Read the orders", cited });
    ledger.use({ id: "read-orders", title: "Read the orders", cited });
    const users = (application: string, identifier: string) =>
      ledger
        .changes()
        .find((record) => record.application === application && record.identifier === identifier)!
        .users.map((user) => user.scenario);
    assert.deepEqual(users("ledger", "c1"), ["read-customer", "read-orders"]);
    assert.deepEqual(users("ledger", "o7"), ["read-orders"]);
    assert.deepEqual(users("ledger", "c2"), []);
    assert.deepEqual(users("desk", "c1"), ["read-orders"]);
    // Planned again without the record, the test no longer relies on it.
    ledger.use({ id: "read-customer", title: "Read a customer", cited: [] });
    assert.deepEqual(users("ledger", "c1"), ["read-orders"]);
  });

  it("keeps nothing of a run that saw no record", () => {
    assert.deepEqual(new RecordLedger([KEPT]).changes(), []);
    assert.deepEqual(new RecordLedger().changes(), []);
    // The system clock tells when a record was seen, by default.
    const ledger = new RecordLedger();
    ledger.observe(call("GET", "/customers/c1"));
    assert.ok(Date.parse(ledger.changes()[0]!.seenAt) <= Date.now());
  });
});
