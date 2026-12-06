import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import { isPaletteOpen, paletteWords, withPalette } from "../../src/shell/palette.ts";
import { PaletteResults } from "../../src/shell/palette-results.tsx";
import { Shell } from "../../src/shell/shell.tsx";
import { at, linksOf, render, textOf } from "../render.ts";

describe("the palette", () => {
  it("is opened, on words, and closed by its address, which keeps the rest of the screen", () => {
    assert.equal(withPalette(at("#/tests?level=smoke"), true), "#/tests?level=smoke&find=open");
    assert.equal(withPalette(at("#/tests?level=smoke"), true, "  campagnes  "), "#/tests?level=smoke&find=open&words=campagnes");
    assert.equal(withPalette(at("#/tests?level=smoke&find=open&words=a"), false), "#/tests?level=smoke");
    assert.equal(isPaletteOpen(at("#/tests?find=open")), true);
    assert.equal(isPaletteOpen(at("#/tests")), false);
    assert.equal(paletteWords(at("#/tests?find=open&words=a+b")), "a b");
    assert.equal(paletteWords(at("#/tests?find=open")), "");
  });

  it("lists every screen while nothing is written, and asks the agents first once words are", () => {
    const all = render(createElement(PaletteResults, { words: "" }));
    assert.deepEqual(linksOf(all), [
      "#/agent",
      "#/browser",
      "#/discovery",
      "#/review",
      "#/tests",
      "#/blocks",
      "#/executions",
      "#/campaigns",
      "#/defects",
      "#/applications",
      "#/knowledge",
      "#/memory",
      "#/configuration",
    ]);
    const found = render(createElement(PaletteResults, { words: "EXECUTIONS" }));
    assert.equal(textOf(found), "Demander aux agents « EXECUTIONS » comme demande aux agents Ouvre une session avec ce texte ↵ Écrans Exécutions");
    assert.deepEqual(linksOf(found), ["#/agent?request=EXECUTIONS", "#/executions"]);
    assert.match(
      textOf(render(createElement(PaletteResults, { words: "rien du tout" }))),
      /Écrans Aucun écran ne correspond : Entrée en fait une demande aux agents\.$/,
    );
  });

  it("opens over the screen at the centre, from the button under the project, its field first", () => {
    const closed = render(createElement(Shell, { route: at("#/tests") }));
    assert.match(closed, /<a class="side-search" href="#\/tests\?find=open" aria-haspopup="dialog" aria-keyshortcuts="Control\+K Meta\+K">/);
    assert.doesNotMatch(closed, /<dialog/);
    const open = render(createElement(Shell, { route: at("#/tests?find=open&words=tests") }));
    assert.match(open, /<dialog class="side-panel centred" aria-labelledby="shell-palette">/);
    assert.match(open, /<a class="side-panel-close" href="#\/tests"/);
    // From a tablet, the head gives way to the key that closes, at the end of the field, and the keys stand at the foot.
    assert.match(open, /<a class="palette-escape" href="#\/tests" aria-label="Fermer"><kbd class="oq-kbd">Échap<\/kbd><\/a>/);
    assert.match(textOf(open), /↵ rechercher ↵ ↵ demander aux agents Échap fermer$/);
    assert.match(
      open,
      /<input type="search" aria-label="Un écran, ou une demande aux agents" placeholder="[^"]+" data-autofocus="" name="words" value="tests"\/>/,
    );
  });
});
