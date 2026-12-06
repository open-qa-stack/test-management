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
    assert.match(storyHtml("button / SubmitFromOutside"), /type="submit" form="defect-report" id="defect-send"/);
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
    assert.match(storyHtml("button / IconOnly"), /<a class="oq-icon-button" href="#\/tests" aria-label="Revenir" title="Revenir"><svg/);
    assert.match(storyHtml("button / IconOnly"), /<button class="oq-icon-button oq-icon-button-primary" type="submit" aria-label="Envoyer"/);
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

describe("the search of a list", () => {
  it("is a search named by its label, a magnifier before it", () => {
    assert.match(
      storyHtml("field / SearchList"),
      /^<label class="oq-search"><svg[^>]*>.*<\/svg><input type="search" aria-label="Chercher" placeholder="Chercher" value="quote"\/><\/label>$/,
    );
    assert.match(storyHtml("field / SearchAtRest"), /<input type="search" aria-label="Chercher" placeholder="Chercher" readOnly=""\/>/i);
  });
});

describe("a card to tick", () => {
  it("is ticked from its title and description, its foot apart, and framed once ticked", () => {
    const cards = storyHtml("field / ChoiceCards");
    assert.match(
      cards,
      /^<div[^>]*><div class="oq-choice-card oq-choice-card-on"><label class="oq-choice-pick" for="([^"]+)">.*<input id="\1" class="oq-choice-input" type="checkbox" name="domain" checked=""/,
    );
    assert.match(cards, /<\/label><div class="oq-choice-foot"><span class="oq-tag">2 applications<\/span>/);
    assert.match(cards, /<div class="oq-choice-card"><label/);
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

describe("a tile of an icon", () => {
  it("holds its icon on a neutral tile, hidden from assistive technologies as the words beside it name it", () => {
    assert.match(storyHtml("mark / IconTiles"), /^<div[^>]*><span class="oq-icon-tile oq-icon-tile-neutral" aria-hidden="true"><svg/);
    assert.equal(storyHtml("mark / IconTiles").split('class="oq-icon-tile oq-icon-tile-neutral"').length - 1, 4);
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

  it("stands set in on a sheet, the one shown beside the list marked current", () => {
    const inset = storyHtml("rows / Inset");
    assert.match(inset, /<a class="oq-row oq-row-inset oq-row-link" href="#\/tests\?test=1" aria-current="true">/);
    assert.match(inset, /<a class="oq-row oq-row-inset oq-row-link" href="#\/tests\?test=2">/);
    assert.doesNotMatch(inset, /oq-row-chevron/);
  });
});

describe("a tree", () => {
  it("nests its entries, turns the chevron of a folder that shows what it holds, and marks the entry shown", () => {
    const tree = storyHtml("tree / Folders");
    assert.match(tree, /<nav class="oq-tree" aria-label="Applications et domaines">/);
    assert.match(tree, /<a class="oq-tree-item oq-tree-item-open" href="#\/tests\?app=pm"><span class="oq-tree-toggle"><svg/);
    assert.match(tree, /<a class="oq-tree-item oq-tree-item-nested" href="#\/tests\?app=pm&amp;domain=iqr" aria-current="page">/);
    assert.match(tree, /<a class="oq-tree-item" href="#\/tests"><span class="oq-tree-toggle"><\/span><span class="oq-tree-label">Tous les tests/);
    assert.match(tree, /<h2 class="oq-tree-heading">Vues<\/h2>/);
  });
});

describe("the colour of a category", () => {
  it("is a square hidden from assistive technologies, before the name it stands for when given one", () => {
    assert.match(
      storyHtml("swatch / Named"),
      /^<span class="oq-swatch-named"><span class="oq-swatch oq-swatch-category-3" aria-hidden="true"><\/span>Policy Management<\/span>$/,
    );
    assert.equal(storyHtml("swatch / Alone"), '<span class="oq-swatch oq-swatch-category-3" aria-hidden="true"></span>');
  });
});

describe("the icon of an outcome", () => {
  it("is named, and drawn as a pass for a flaky test", () => {
    assert.match(storyHtml("outcome-icon / Failed"), /^<span class="oq-outcome-icon oq-outcome-icon-failed" role="img" aria-label="Échoué"><svg/);
    const flaky = /oq-outcome-icon-flaky" role="img" aria-label="Instable">(<svg.*?<\/svg>)/.exec(storyHtml("outcome-icon / Outcomes"))![1]!;
    const passed = /oq-outcome-icon-passed" role="img" aria-label="Réussi">(<svg.*?<\/svg>)/.exec(storyHtml("outcome-icon / Outcomes"))![1]!;
    assert.equal(flaky, passed);
  });
});

describe("a card", () => {
  it("is a region its label names when it has no title", () => {
    assert.match(storyHtml("card / Labelled"), /^<section class="oq-card oq-card-md" aria-label="Bilan de la session">/);
    assert.doesNotMatch(storyHtml("card / Plain"), /aria-label/);
  });
});

describe("what leads elsewhere", () => {
  it("makes a whole card a link when it leads somewhere, and a section otherwise", () => {
    assert.match(storyHtml("card / Link"), /^<a class="oq-card oq-card-md oq-card-link" href="#\/applications\/policy-management"><header/);
    assert.match(storyHtml("card / TitleOnly"), /^<section class="oq-card oq-card-md">/);
  });

  it("marks the filter, the tab and the step in force", () => {
    assert.match(storyHtml("navigation / FilterRow"), /href="#\/watch" aria-current="true">À regarder<span class="oq-filter-count">3/);
    assert.match(storyHtml("navigation / TabRow"), /aria-current="page"/);
    assert.match(storyHtml("navigation / StepsAcross"), /oq-steps oq-steps-across/);
    assert.match(storyHtml("navigation / StepsDown"), /aria-current="step"/);
    assert.match(storyHtml("navigation / Segments"), /name="group" checked="" value="apps"/);
    assert.match(storyHtml("navigation / Switches"), /role="group" aria-label="Afficher aussi"/);
    assert.match(storyHtml("navigation / Switches"), /href="#\/session\?verdicts=off" role="switch" aria-checked="true">Verdicts/);
    assert.match(
      storyHtml("navigation / FilterSegments"),
      /^<nav class="oq-filters oq-filters-segmented" aria-label="Ranger les tests par"><a class="oq-filter" href="#\/tests" aria-current="true">/,
    );
    assert.doesNotMatch(storyHtml("navigation / FilterRow"), /oq-filters-segmented/);
    const ruled = storyHtml("navigation / StepsRuled");
    assert.match(ruled, /<ol class="oq-steps oq-steps-down oq-steps-ruled" aria-label="Ce que vérifie le test"><li class="oq-step oq-step-failed">/);
    assert.match(ruled, /<span class="oq-step-trailing"><a class="btn ghost sm" href="#\/tests\/view\?step=1"/);
    assert.doesNotMatch(storyHtml("navigation / StepsDown"), /oq-steps-ruled|oq-step-trailing/);
    assert.match(
      storyHtml("disclosure / Folded"),
      /^<details class="oq-disclosure"><summary class="oq-disclosure-summary">.*<span class="oq-disclosure-title">Détails techniques<\/span><span class="oq-disclosure-hint">code, étiquettes, fichier<\/span><\/summary>/,
    );
    assert.match(storyHtml("disclosure / Open"), /^<details class="oq-disclosure" open="">/);
    assert.match(
      storyHtml("navigation / StepsCards"),
      /^<ol class="oq-steps oq-steps-cards" aria-label="Comment fonctionnent les blocs"><li class="oq-step oq-step-todo">/,
    );
  });

  it("lays a table out on a card, a line that leads somewhere a link as a whole from its first cell", () => {
    const html = storyHtml("table / Lines");
    assert.match(
      html,
      /^<div class="oq-table-frame"><table class="oq-table" aria-label="Blocs"><thead><tr><th scope="col">Bloc<\/th><th scope="col" class="oq-table-fit">Application<\/th>/,
    );
    assert.match(html, /<tr class="oq-table-link"><td><a href="#\/blocks\?block=open"><span [^>]*><span class="oq-icon-tile" aria-hidden="true"><svg/);
    assert.match(html, /<tr><td>Sign in<\/td>/);
    assert.match(storyHtml("table / Current"), /<a href="#\/blocks\?block=open" aria-current="true">/);
  });

  it("runs the title of a row set in on several lines when asked", () => {
    assert.match(storyHtml("rows / Wrapped"), /<a class="oq-row oq-row-inset oq-row-wrap oq-row-link" href="#\/review\?id=t1">/);
    assert.doesNotMatch(storyHtml("rows / Inset"), /oq-row-wrap/);
  });

  it("narrows a list further with lists drawn as filters, after a rule, named for assistive technologies", () => {
    const row = storyHtml("navigation / FilterRowWithLists");
    assert.match(row, /<span class="oq-filters-rule" aria-hidden="true"><\/span><span class="oq-filter oq-filter-select"><select aria-label="Origine">/);
    assert.match(row, /<option value="" selected="">Toutes les origines<\/option>/);
  });

  it("inks a list once it narrows, and a filter on or off while it is on", () => {
    const row = storyHtml("navigation / FilterRowNarrowed");
    assert.match(row, /<span class="oq-filter oq-filter-select oq-filter-on"><select aria-label="Domaine">/);
    assert.match(row, /<button type="button" class="oq-filter oq-filter-sm" role="switch" aria-checked="false">Seulement la sélection<\/button>/);
    assert.match(row, /<button type="button" class="oq-filter oq-filter-sm" role="switch" aria-checked="true">Seulement les échecs<\/button>/);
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

  it("draws the window of a browser with its moves and its address, to use or to read only", () => {
    const [used, read] = storyHtml("overlays / Browser").split('<section class="oq-browser">').slice(1);
    assert.match(used!, /aria-label="Précédente"/);
    assert.match(used!, /<\/form><button class="oq-icon-button" type="button" aria-label="Plein écran"/);
    assert.match(used!, /<input aria-label="Adresse" name="address" value="http:\/\/localhost:3000\/quotes"\/>/);
    assert.match(read!, /<button class="oq-icon-button" type="button" disabled="" aria-label="Recharger"/);
    assert.match(read!, /readOnly="" disabled=""/);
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

  it("lead an outcome with its icon, hidden from assistive technologies as the words say it", () => {
    assert.match(storyHtml("status / Outcomes"), /<span class="oq-outcome-icon oq-outcome-icon-failed" aria-hidden="true"><svg width="13" height="13"/);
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

  it("stand flush in a row, a bar beside the figure and the note in the tone it tells", () => {
    const row = storyHtml("figures / FlushRow");
    assert.match(row, /^<div style="[^"]*"><div class="oq-stat oq-stat-flush">/);
    assert.match(row, /<span class="oq-stat-line"><span class="oq-stat-value">34<\/span><span class="oq-stat-beside"><span class="oq-outcome-bar/);
    assert.match(row, /<span class="oq-stat-note oq-text-ko">3 échoués<\/span>/);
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
    const question = storyHtml("overlays / Question");
    assert.match(
      question,
      /^<div [^>]*><dialog class="oq-dialog oq-overlay-plain" open="" aria-labelledby="stop-title"><header class="oq-overlay-head"><span class="oq-overlay-leading"><span class="oq-mark /,
    );
    assert.match(question, /<a class="oq-button oq-button-secondary" href="#\/agent\/sessions\/s" id="stop-cancel">/);
    assert.doesNotMatch(question, /oq-icon-button|aria-label="Fermer"/);
    assert.match(question, /<h2 class="oq-overlay-title" id="stop-title">Arrêter cette session \?<\/h2>/);
  });
});

describe("the bar of a selection", () => {
  it("says what is selected in strong words, then its note, before its actions", () => {
    assert.match(
      storyHtml("overlays / Selection"),
      /<span class="oq-selection-text"><strong>Sélection modifiée<\/strong><span class="oq-selection-note"> pas encore enregistrée<\/span><\/span><span class="oq-selection-actions">/,
    );
  });
});

describe("a notice", () => {
  it("is an alert when something failed, a status otherwise", () => {
    const notices = storyHtml("states / Notices");
    assert.match(notices, /oq-notice oq-notice-ko" role="alert"><span class="oq-outcome-icon oq-outcome-icon-failed" aria-hidden="true">/);
    assert.match(notices, /oq-notice oq-notice-warn" role="status"/);
    assert.doesNotMatch(notices, /oq-notice-title/);
  });

  it("says its title first, in its tone, over its words", () => {
    assert.match(
      storyHtml("states / TitledNotice"),
      /^<div class="oq-notice oq-notice-ko oq-notice-titled" role="alert"><span class="oq-notice-title">La demande de devis .*?<\/span><span class="oq-notice-text">L’agent relecteur/,
    );
  });
});
