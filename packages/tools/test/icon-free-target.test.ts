import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { iconFree } from "../src/browser/icon-free-target.ts";
import { holdsIcon, readablePart, withoutIcons } from "../src/browser/icon-text.ts";
import type { Target } from "../src/browser/target.ts";

/** An icon of the basic plane, as an icon font draws it before a text, and one of the last planes. */
const PEN = "";
const FAR = "\u{f0001}";

describe("a character of an icon font", () => {
  it("is one of the private-use areas, in the basic plane or the last two, and no other mark", () => {
    assert.deepEqual([holdsIcon(`${PEN} Edit`), holdsIcon(`Edit ${FAR}`), holdsIcon("\u{10fffd}")], [true, true, true]);
    assert.deepEqual([holdsIcon("Edit"), holdsIcon("✕ Close"), holdsIcon("😀 Smile"), holdsIcon("")], [false, false, false, false]);
  });

  it("is read as a space, and cuts a text into parts the longest of which is the one a person reads", () => {
    assert.equal(withoutIcons(`${PEN}Edit${FAR}the quote`), " Edit the quote");
    assert.equal(readablePart(`${PEN} Edit\n  the quote ${FAR} now`), "Edit the quote");
    assert.equal(readablePart(`Next ${PEN} Previous page`), "Previous page");
    assert.deepEqual([readablePart(`${PEN} ${FAR}`), readablePart("  Edit  it ")], ["", "Edit it"]);
  });
});

describe("a target written without the characters of an icon font", () => {
  it("is the target itself when it holds none", () => {
    const targets: Target[] = [
      { role: "button", name: "Save", exact: true },
      { role: "listbox", hasText: "Country" },
      { label: "Email", within: { role: "row", name: "Lena Veldane" } },
      { testId: "save" },
      { text: "✕" },
    ];
    for (const target of targets) assert.equal(iconFree(target), target);
  });

  it("finds an element by its role and the text a person reads in its name, or by its role alone when its name is an icon", () => {
    assert.deepEqual(iconFree({ role: "link", name: `${PEN} Quotes`, exact: true }), { role: "link", hasText: "Quotes", exact: true });
    assert.deepEqual(iconFree({ role: "button", name: `${PEN}${FAR}` }), { role: "button" });
    // A text the element holds is kept, without its icons; the name beside it too, when it has none.
    assert.deepEqual(iconFree({ role: "link", name: `${PEN} Quotes`, hasText: "Open" }), { role: "link", hasText: "Open" });
    assert.deepEqual(iconFree({ role: "link", name: "Quotes", hasText: `${PEN} Open` }), { role: "link", name: "Quotes", hasText: "Open" });
    assert.deepEqual(iconFree({ role: "link", hasText: PEN }), { role: "link" });
  });

  it("names the part of the page that holds the element by the readable part of its name, or by its role alone", () => {
    const row = { role: "row", name: "Lena Veldane" };
    assert.deepEqual(iconFree({ role: "button", name: "Edit", within: { role: "row", name: `${PEN} Lena Veldane` } }), {
      role: "button",
      name: "Edit",
      within: row,
    });
    assert.deepEqual(iconFree({ testId: "edit", within: { role: "row", name: PEN } }), { testId: "edit", within: { role: "row" } });
    assert.deepEqual(iconFree({ role: "button", name: PEN, within: row }), { role: "button", within: row });
    assert.deepEqual(iconFree({ role: "button", name: PEN, within: { role: "dialog" } }), { role: "button", within: { role: "dialog" } });
  });

  it("keeps the readable part of a label and of a text, and leaves as given one that has none", () => {
    assert.deepEqual(iconFree({ label: `${PEN} Close` }), { label: "Close" });
    assert.deepEqual(iconFree({ text: `Draft saved ${PEN}`, exact: true }), { text: "Draft saved", exact: true });
    assert.deepEqual([iconFree({ label: PEN }), iconFree({ text: `${PEN} ${PEN}` })], [{ label: PEN }, { text: `${PEN} ${PEN}` }]);
    // A label and a text without an icon, in a part whose name holds one.
    const within = { role: "row", name: `${FAR} Lena` };
    assert.deepEqual(
      [iconFree({ label: "Share", within }), iconFree({ text: "Paid", within })],
      [
        { label: "Share", within: { role: "row", name: "Lena" } },
        { text: "Paid", within: { role: "row", name: "Lena" } },
      ],
    );
  });
});
