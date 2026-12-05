import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { browserBrief } from "../src/index.ts";

const SHOWN = { application: "shop", environment: "local", page: { url: "http://localhost:3000/quotes", title: "Quotes" }, snapshot: '- button "Ask"' };

describe("what a session asked from a browser of the instance asks", () => {
  it("is the page, the element designated, and what the page shows, told after the words of the person", () => {
    const shown =
      "The person shows the agents a page of the application shop, in the environment local, on a browser of the instance: Quotes (http://localhost:3000/quotes).";
    const tree = 'What the page shows, as its accessibility tree, with the locator of each element one acts on:\n- button "Ask"';
    assert.equal(browserBrief(SHOWN), [shown, tree].join("\n\n"));
    assert.equal(
      browserBrief({
        ...SHOWN,
        designated: { element: { role: "button", name: "Ask" }, code: 'page.getByRole("button", { name: "Ask", exact: true })' },
      }),
      [`${shown} The person designates on it the element page.getByRole("button", { name: "Ask", exact: true }): what they ask is about it.`, tree].join(
        "\n\n",
      ),
    );
    assert.equal(
      browserBrief({ ...SHOWN, designated: {} }),
      [`${shown} The person designates on it an element no locator tells apart: what they ask is about it.`, tree].join("\n\n"),
    );
  });
});
