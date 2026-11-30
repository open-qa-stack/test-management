import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import type { ScheduleList } from "@open-qa-stack/domain";
import { chain, Terminal } from "../support/terminal.ts";

const BRIEF = ["--environment", "local", "--brief", "Test the listing of the orders."];
const FIRST = "apps/shop/tests/orders/listing/test-1.spec.ts";

let terminal: Terminal;
afterEach(() => terminal.close());

describe("oqas schedules", () => {
  it("makes a schedule of tests or of a campaign, lists them with when they run next, pauses, resumes and removes one", async () => {
    terminal = await Terminal.open(chain());
    await terminal.oqas(BRIEF);
    assert.equal((await terminal.oqas(["schedules"])).out, "The instance keeps no schedule.\n");

    const made = await terminal.oqas(["schedules", "add", "Nightly", "03:12", FIRST, "--environment", "local"]);
    const [id = ""] = made.out.split(" ");
    assert.equal(made.out, `${id}  Nightly  every day 03:12  ${FIRST} on local  active\n`);
    const [campaign = ""] = (await terminal.oqas(["campaigns", "plan", "Release 1", "--environment", "local"])).out.split(" ");
    const weekly = await terminal.oqas(["schedules", "add", "Release", "05:00", "monday", "--campaign", campaign]);
    const [other = ""] = weekly.out.split(" ");
    assert.equal(weekly.out, `${other}  Release  monday 05:00  campaign ${campaign}  active\n`);
    const every = await terminal.oqas(["schedules", "add", "All", "04:00"]);
    assert.match(every.out, / {2}All {2}every day 04:00 {2}every test {2}active\n$/);

    assert.match((await terminal.oqas(["schedules"])).out, new RegExp(`${id} {2}Nightly {2}every day 03:12 {2}${FIRST} on local {2}active, next at \\S+Z`));
    assert.equal((await terminal.oqas(["schedules", "pause", id])).out, `${id}  Nightly  every day 03:12  ${FIRST} on local  paused\n`);
    const listed = JSON.parse((await terminal.oqas(["schedules", "--output", "json"])).out) as ScheduleList;
    assert.deepEqual(
      listed.items.map(({ name, next }) => [name, next === undefined]),
      [
        ["All", false],
        ["Release", false],
        ["Nightly", true],
      ],
    );
    assert.equal((await terminal.oqas(["schedules", "resume", id])).out, `${id}  Nightly  every day 03:12  ${FIRST} on local  active\n`);
    assert.equal((await terminal.oqas(["schedules", "remove", id])).out, `The schedule ${id} is removed: the executions it launched stay.\n`);
    assert.doesNotMatch((await terminal.oqas(["schedules"])).out, new RegExp(id));
  });

  it("is refused with 3 for a schedule the instance does not keep, a plan it cannot make, and words it does not take", async () => {
    terminal = await Terminal.open([]);
    const refused = async (argv: readonly string[], err: string | RegExp): Promise<void> => {
      const told = await terminal.oqas(argv);
      assert.deepEqual([told.code, told.out], [3, ""]);
      if (typeof err === "string") assert.equal(told.err, `${err}\n`);
      else assert.match(told.err, err);
    };
    await refused(["schedules", "pause", "nope"], "The instance keeps no schedule nope.");
    await refused(["schedules", "add", "N", "25:00"], "25:00 is not a time of the day: write it as 03:12, on 24 hours.");
    await refused(["schedules", "add", "N", "03:00", "--campaign", "nope"], /keeps no campaign nope/);
    const takes =
      "oqas schedules takes nothing, add then a name, a time such as 03:12, a day of the week when it runs on one only and the tests to launch, or pause, resume or remove then a schedule.";
    for (const argv of [
      ["schedules", "bogus"],
      ["schedules", "add", "N"],
      ["schedules", "pause"],
      ["schedules", "remove", "a", "b"],
    ])
      await refused(argv, takes);
    await refused(["schedules", "--campaign", "c"], "--environment and --campaign say what a schedule launches: they go with oqas schedules add alone.");
    await refused(["schedules", "--follow"], "oqas schedules acts on the schedules: it takes no --brief nor --follow.");
    await refused(["campaigns", "--campaign", "c"], "--campaign names the campaign a schedule launches: it goes with oqas schedules add alone.");
  });
});
