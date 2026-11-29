import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { SourceCard } from "@open-qa-stack/domain";
import { mappedFeatures, mappedScreens } from "../src/designer/mapped-features.ts";

/** A card of a source, of the type given, whose one domain holds the elements named. */
const card = (id: string, type: SourceCard["source"]["type"], names: readonly string[]): SourceCard =>
  ({
    source: { id, type },
    domains: [{ id: "orders", label: "Orders", description: "", items: names.map((name) => ({ name, summary: "" })) }],
  }) as unknown as SourceCard;

describe("what the cartography noted a user does on the screens of an application", () => {
  it("is each element of the card of its interface that names a screen and a thing done there, its route apart", () => {
    const cards = new Map([
      ["shop", card("shop", "web", ["/orders", "/orders § Search an order", "/orders/:id § Cancel an order"])],
      ["orders-db", card("orders-db", "postgresql", ["orders § not a screen"])],
    ]);
    assert.deepEqual(mappedFeatures(cards, ["shop", "orders-db", "desk"]), [
      { application: "shop", item: "/orders § Search an order", screen: "/orders" },
      { application: "shop", item: "/orders/:id § Cancel an order", screen: "/orders/:id" },
    ]);
  });

  it("names each screen mapped once, by its application then its route, whether the card names it alone or with what a user does there", () => {
    const cards = new Map([
      ["shop", card("shop", "web", ["/orders", "/orders § Search an order", "/orders/:id § Cancel an order"])],
      ["orders-db", card("orders-db", "postgresql", ["orders"])],
    ]);
    assert.deepEqual(mappedScreens(cards, ["shop", "orders-db", "desk"]), ["shop /orders", "shop /orders/:id"]);
  });
});
