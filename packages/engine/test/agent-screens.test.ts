import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { AgentScreenEvent } from "@open-qa-stack/domain";
import { AgentScreens } from "../src/sessions/agent-screens.ts";

describe("the pages the agents of a session drive, as a person follows them", () => {
  it("are told to each follower, the pages open recorded whole again for one who comes, until the run ends", async () => {
    const screens = new AgentScreens();
    const watch = screens.watcher("s-1");
    // Events no one follows are dropped.
    watch.told("shop", { type: 4 }, 1);
    const again: string[] = [];
    watch.opened(
      "shop",
      async () => void again.push("shop"),
      async (generation, node) => ({ page: { url: `/${generation}/${node}`, title: "Shop" } }),
    );
    watch.opened(
      "desk",
      () => Promise.reject(new Error("The page is closed.")),
      () => Promise.reject(new Error("The page is closed.")),
    );
    const told: AgentScreenEvent[] = [];
    const leave = await screens.follow("s-1", (event) => told.push(event));
    // A follower that fails keeps no other from what comes.
    await screens.follow("s-1", () => {
      throw new Error("Gone.");
    });
    assert.deepEqual(again, ["shop", "shop"]);
    // A person who follows designates an element of a page the agents drive, by its node.
    assert.deepEqual(await screens.designate("s-1", "shop", 2, 7), { page: { url: "/2/7", title: "Shop" } });
    await assert.rejects(screens.designate("s-1", "back", 2, 7), /The agents have no page of back open here/);
    await assert.rejects(screens.designate("s-9", "shop", 2, 7), /The agents have no page of shop open here/);
    watch.told("shop", { type: 2 }, 2);
    leave();
    watch.told("shop", { type: 3 }, 2);
    const late: AgentScreenEvent[] = [];
    await screens.follow("s-1", (event) => late.push(event));
    screens.end("s-1");
    screens.end("s-1");
    assert.deepEqual(told, [{ kind: "page", application: "shop", generation: 2, event: { type: 2 } }]);
    assert.deepEqual(late, [{ kind: "ended" }]);
  });

  it("forget a session no one follows any more and whose run opened no page", async () => {
    const screens = new AgentScreens();
    const leave = await screens.follow("s-2", () => undefined);
    leave();
    // The run that starts afterwards has a screen anew, which its followers are told the end of.
    const watch = screens.watcher("s-2");
    const told: AgentScreenEvent[] = [];
    const again = await screens.follow("s-2", (event) => told.push(event));
    watch.told("shop", { type: 4 }, 1);
    screens.end("s-2");
    // Leaving a screen once its run ended forgets nothing that came after.
    const next = screens.watcher("s-2");
    again();
    const after: AgentScreenEvent[] = [];
    await screens.follow("s-2", (event) => after.push(event));
    next.told("shop", { type: 4 }, 1);
    assert.deepEqual(told, [{ kind: "page", application: "shop", generation: 1, event: { type: 4 } }, { kind: "ended" }]);
    assert.deepEqual(after, [{ kind: "page", application: "shop", generation: 1, event: { type: 4 } }]);
  });
});
