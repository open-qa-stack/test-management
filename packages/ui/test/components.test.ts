import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "vitest";
import { STORIES, storyHtml } from "./stories.tsx";

describe("the catalogue of the design system", () => {
  it("renders every story", () => {
    assert.ok(STORIES.length > 60, `only ${STORIES.length} stories`);
    for (const { name, html } of STORIES) assert.ok(html.length > 0, `${name} renders nothing`);
  });

  it("shows every component the package exports in a story", () => {
    const exported = [...readFileSync(new URL("../src/index.ts", import.meta.url), "utf8").matchAll(/export \{([^}]*)\}/g)]
      .flatMap((match) => match[1]!.split(","))
      .map((name) => name.trim())
      .filter((name) => /^[A-Z]/.test(name));
    const sources = Object.values(import.meta.glob<string>("../stories/*.stories.tsx", { query: "?raw", import: "default", eager: true })).join("\n");
    for (const name of exported) assert.match(sources, new RegExp(`<${name}\\b|component: ${name}\\b`), `${name} has no story`);
  });
});

describe("a button", () => {
  it("is a button that acts, of the kind a form asks for", () => {
    assert.match(storyHtml("button / Primary"), /^<button class="oq-button oq-button-primary" type="button"><svg/);
    assert.match(storyHtml("button / Submit"), /type="submit"/);
    assert.match(storyHtml("button / SubmitFromOutside"), /type="submit" form="defect-report"/);
    assert.match(storyHtml("button / Disabled"), /disabled=""/);
    assert.match(storyHtml("button / Small"), /oq-button-sm/);
    assert.match(storyHtml("button / Block"), /oq-button-block/);
  });

  it("is a link when it leads somewhere, opening a new tab when asked", () => {
    assert.match(
      storyHtml("button / Link"),
      /^<a class="oq-button oq-button-secondary" href="#\/executions"><span class="oq-button-label">Voir l’exécution<\/span><svg/,
    );
    assert.match(storyHtml("button / NewTab"), /target="_blank" rel="noreferrer"/);
  });

  it("drawn with its icon alone, is named by its label", () => {
    assert.match(storyHtml("button / IconOnly"), /aria-label="Fermer" title="Fermer"/);
    assert.match(storyHtml("button / IconOnly"), /oq-icon-button oq-icon-button-framed/);
    assert.match(
      storyHtml("button / IconOnly"),
      /<a class="oq-icon-button oq-icon-button-framed" href="#trace" aria-label="Ouvrir dans un onglet" title="Ouvrir dans un onglet" target="_blank" rel="noreferrer">/,
    );
  });
});

describe("a field", () => {
  it("points its label to its control and describes the control by its hint or its error", () => {
    const hinted = storyHtml("field / WithHint");
    const id = /<label class="oq-field-label" for="([^"]+)"/.exec(hinted)![1]!;
    assert.match(hinted, new RegExp(`id="${id}" aria-describedby="${id}-note"`));
    assert.match(storyHtml("field / Invalid"), /oq-field oq-field-invalid/);
    assert.doesNotMatch(storyHtml("field / Text"), /aria-describedby/);
  });

  it("asks for a text the form needs, and bounds what a text takes", () => {
    assert.match(storyHtml("field / Required"), /<input class="oq-input" type="text" required="" maxLength="200" id="[^"]+" name="name"\/>/);
    assert.match(storyHtml("field / Required"), /<textarea class="oq-input oq-textarea" rows="3" maxLength="500"/);
  });

  it("holds a text, lines of text, a choice, a box or a card to choose", () => {
    assert.match(storyHtml("field / WithHint"), /class="oq-input oq-input-code" type="url"/);
    assert.match(storyHtml("field / Area"), /<textarea class="oq-input oq-textarea" rows="3"/);
    assert.match(storyHtml("field / Choice"), /<option value="local" selected="">local<\/option>/);
    assert.match(storyHtml("field / Boxes"), /type="checkbox" name="levels" checked=""/);
    assert.match(storyHtml("field / Cards"), /type="radio" name="autonomy" value="guided" checked=""|name="autonomy" checked="" value="guided"/);
    assert.match(
      storyHtml("field / CompactCards"),
      /<label class="oq-radio-card oq-radio-card-compact"><input type="radio" name="severity" checked="" value="S2"\/>/,
    );
    assert.doesNotMatch(storyHtml("field / Cards"), /oq-radio-card-compact/);
  });
});

describe("the mark", () => {
  it("stacks a card for each task at work, three at most, only while the agents work", () => {
    const cards = (html: string): number => html.split('class="oq-mark-card').length - 1;
    assert.equal(cards(storyHtml("mark / Idle")), 0);
    assert.equal(cards(storyHtml("mark / Busy")), 3);
    assert.match(storyHtml("mark / Waiting"), /oq-mark-card oq-mark-card-waiting/);
    assert.match(storyHtml("mark / Sizes"), /oq-mark-xl oq-mark-busy/);
  });

  it("is named when its words are not beside it, and hidden when they are", () => {
    assert.match(storyHtml("mark / Busy"), /role="img" aria-label="3 sessions des agents en cours"/);
    assert.match(storyHtml("mark / Empty"), /aria-hidden="true"/);
    assert.doesNotMatch(storyHtml("mark / Empty"), /oq-mark-light/);
  });

  it("gives an agent the hue of its role, and an application one of the categories", () => {
    const monograms = storyHtml("mark / Monograms");
    assert.match(monograms, /oq-monogram-role-planner/);
    assert.match(monograms, /oq-monogram-category-3/);
    assert.match(monograms, /aria-label="Customer Core"><span class="oq-monogram-face" data-initials="CC">/);
    assert.match(monograms, /aria-label="Claims  Desk"><span class="oq-monogram-face" data-initials="CD">/);
    assert.match(monograms, /oq-monogram-person/);
    // The harness is no agent: it wears the neutral grey.
    assert.match(monograms, /oq-monogram-role-harness/);
  });
});

describe("a row of a list", () => {
  it("ends on a chevron when it leads somewhere, unless told not to, and stands without inset in a list of its own", () => {
    assert.match(storyHtml("rows / Leading"), /class="oq-row-chevron"/);
    const flush = storyHtml("rows / Flush");
    assert.match(flush, /<a class="oq-row oq-row-flush oq-row-link" href="#\/agent\/sessions\/1">/);
    assert.doesNotMatch(flush, /oq-row-chevron/);
    assert.doesNotMatch(storyHtml("rows / Static"), /oq-row-flush/);
  });
});

describe("what leads elsewhere", () => {
  it("marks the filter, the tab and the step in force", () => {
    assert.match(storyHtml("navigation / FilterRow"), /href="#\/watch" aria-current="true">À regarder<span class="oq-filter-count">3/);
    assert.match(storyHtml("navigation / TabRow"), /aria-current="page"/);
    assert.match(storyHtml("navigation / StepsAcross"), /oq-steps oq-steps-across/);
    assert.match(storyHtml("navigation / StepsTiles"), /<ol class="oq-steps oq-steps-tiles" aria-label="Comment se fait une campagne">/);
    assert.match(storyHtml("navigation / StepsDown"), /aria-current="step"/);
    assert.match(storyHtml("navigation / Segments"), /name="group" checked="" value="apps"/);
  });

  it("narrows a list further with lists drawn as filters, after a rule, named for assistive technologies", () => {
    const row = storyHtml("navigation / FilterRowWithLists");
    assert.match(row, /<span class="oq-filters-rule" aria-hidden="true"><\/span><span class="oq-filter oq-filter-select"><select aria-label="Origine">/);
    assert.match(row, /<option value="" selected="">Toutes les origines<\/option>/);
  });

  it("inks a list once it narrows, and a filter on or off while it is on", () => {
    const row = storyHtml("navigation / FilterRowNarrowed");
    assert.match(row, /<span class="oq-filter oq-filter-select oq-filter-on"><select aria-label="Domaine">/);
    assert.match(row, /<button type="button" class="oq-filter" aria-pressed="false">Seulement la sélection<\/button>/);
    assert.match(row, /<button type="button" class="oq-filter" aria-pressed="true">Seulement les échecs<\/button>/);
  });

  it("leads a figure or a row to what it counts", () => {
    assert.match(storyHtml("figures / Linked"), /^<a class="oq-stat oq-stat-link" href="#\/failed" aria-current="true">/);
    assert.match(storyHtml("figures / Plain"), /^<div class="oq-stat">/);
    assert.match(storyHtml("rows / Leading"), /<a class="oq-row oq-row-link"/);
    assert.match(storyHtml("rows / Static"), /<div class="oq-row">/);
  });

  it("opens a view of another tool in full, in a new tab", () => {
    const embedded = storyHtml("overlays / Embedded");
    assert.match(embedded, /href="about:blank" target="_blank"/);
    assert.match(embedded, /href="#\/browser\/live" target="_blank"/);
    assert.match(embedded, /<iframe class="oq-embedded-frame" title="Trace Playwright"/);
  });
});

describe("facts", () => {
  it("run down by default, and across when asked, each value under its term", () => {
    assert.match(storyHtml("rows / FactList"), /<dl class="oq-facts"><div class="oq-fact"><dt>Application<\/dt><dd>Policy Management<\/dd>/);
    assert.match(storyHtml("rows / FactsAcross"), /<dl class="oq-facts oq-facts-across"><div class="oq-fact"><dt>Environnement<\/dt><dd>local<\/dd>/);
  });
});

describe("the figures", () => {
  it("say in words what a bar draws, leaving out what counts nothing", () => {
    const bars = storyHtml("figures / Outcomes");
    assert.match(bars, /role="img" aria-label="31 réussis, 3 en échec"/);
    assert.doesNotMatch(bars.split("</span></span>")[0]!, /oq-outcome-bar-none/);
    assert.match(storyHtml("figures / Progresses"), /aria-valuenow="35"/);
    assert.match(storyHtml("figures / Progresses"), /oq-progress-running/);
  });

  it("fill the icon of a failure, and name an icon alone for assistive technologies", () => {
    const icons = storyHtml("status / OutcomeIcons");
    assert.match(
      icons,
      /<span class="oq-outcome-icon oq-outcome-icon-ko" role="img" aria-label="Échec"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle/,
    );
    assert.match(icons, /<span class="oq-outcome-icon oq-outcome-icon-ok" role="img" aria-label="Réussi"><svg/);
    assert.match(storyHtml("status / Outcomes"), /<span class="oq-outcome-icon oq-outcome-icon-ko" aria-hidden="true">/);
  });

  it("lead the name of what belongs to a category with the colour of the category", () => {
    assert.match(storyHtml("status / Categories"), /<span class="oq-category-label oq-category-label-3">Policy Management<\/span>/);
  });

  it("set a score large, with what it counts after it", () => {
    assert.equal(
      storyHtml("figures / Scores"),
      '<span class="oq-score"><span class="oq-score-value">31</span><span class="oq-score-note">/ 34 réussis</span></span>',
    );
  });
});

describe("a panel and a dialog", () => {
  it("are native dialogs with a title, a button that closes them and their actions", () => {
    const panel = storyHtml("overlays / Panel");
    assert.match(panel, /<dialog class="oq-side-panel" open=""/);
    assert.match(panel, /aria-label="Fermer"/);
    assert.match(panel, /<footer class="oq-overlay-foot">/);
    assert.doesNotMatch(storyHtml("overlays / PanelBare"), /oq-overlay-foot|oq-overlay-description/);
    assert.match(storyHtml("overlays / Confirmation"), /<dialog class="oq-dialog" open=""/);
  });
});

describe("a notice", () => {
  it("is an alert when something failed, a status otherwise", () => {
    const notices = storyHtml("states / Notices");
    assert.match(notices, /oq-notice oq-notice-ko" role="alert"><span class="oq-outcome-icon oq-outcome-icon-ko" aria-hidden="true">/);
    assert.match(notices, /oq-notice oq-notice-warn" role="status"/);
  });
});
