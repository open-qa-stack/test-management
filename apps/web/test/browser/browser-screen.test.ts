import assert from "node:assert/strict";
import { createElement, type ReactElement, type ReactNode } from "react";
import { describe, it } from "vitest";
import type { OqasConfig, RecordedStep, SharedBrowser, StepMark } from "@open-qa-stack/domain/sessions";
import { askHref, browsableApplications, browserHref, forbiddenHref, recordingHref, recordingTraceSrc, replayHref } from "../../src/browser/browser-paths.ts";
import { BrowserScreen, Opening, type BrowserScreenProps } from "../../src/browser/browser-screen.tsx";
import { ForbiddenPanel, type ForbiddenPanelProps } from "../../src/browser/forbidden-panel.tsx";
import { LiveScreen, type Designating, type LiveScreenProps } from "../../src/browser/live-screen.tsx";
import { AskPanel, type AskPanelProps } from "../../src/browser/ask-panel.tsx";
import { RecordingScreen, type ReplayControls, type StartControls } from "../../src/browser/recording-screen.tsx";
import { RecordedSteps } from "../../src/browser/recorded-steps.tsx";
import { StepCut } from "../../src/browser/step-cut.tsx";
import { BlockMaking } from "../../src/browser/block-making.tsx";
import { StepMarking } from "../../src/browser/step-marking.tsx";
import { elementsOf, linksOf, render, textOf } from "../render.ts";
import { APPLICATIONS, BROWSER, IDLE, RECORDING } from "./browser-fixture.ts";

const SUMMARY = { ...RECORDING, steps: undefined, stepCount: 2 };

/** The screen of the browsers, with what the instance told. */
const home = (props: Partial<BrowserScreenProps> = {}): string =>
  render(
    createElement(BrowserScreen, { project: "lakeside", applications: { value: APPLICATIONS }, browsers: { value: [] }, recordings: { value: [] }, ...props }),
  );

/** The screen of a browser, of none when `browser` is `null`. */
const live = ({ browser = BROWSER, ...props }: Partial<Omit<LiveScreenProps, "browser">> & { readonly browser?: SharedBrowser | null } = {}): string =>
  render(
    createElement(LiveScreen, { project: "lakeside", ...(browser === null ? {} : { browser }), state: "open", steps: [], accounts: [], stage: null, ...props }),
  );

describe("the addresses of the browsers", () => {
  it("lead to their list, to one, to a recording, and to its trace in the trace viewer", () => {
    assert.deepEqual(
      [browserHref(), browserHref("b 1"), recordingHref("r 1"), replayHref("b 1", "r 1"), recordingHref("r 1", { step: 2, reason: "Gone." })],
      ["#/browser", "#/browser?id=b+1", "#/browser?recording=r+1", "#/browser?id=b+1&replay=r+1", "#/browser?recording=r+1&step=2&stopped=Gone."],
    );
    assert.equal(recordingTraceSrc("r 1"), "/trace-viewer/index.html?trace=%2Fapi%2Frecordings%2Fr%25201%2Ftrace");
  });

  it("open on the applications whose environments have a user interface, with their test accounts", () => {
    const document = {
      applications: [
        {
          id: "shop",
          name: "Shop",
          authentication: { method: "form", accounts: [{ name: "agent", usernameEnv: "U", passwordEnv: "P" }] },
          environments: [{ name: "local", uiUrl: "http://localhost:3000/" }, { name: "api" }],
        },
        { id: "api", name: "Api", authentication: { method: "none" }, environments: [{ name: "local" }] },
        { id: "desk", name: "Desk", authentication: { method: "none" }, environments: [{ name: "local", uiUrl: "http://localhost:3001/" }] },
      ],
    } as unknown as OqasConfig;
    assert.deepEqual(browsableApplications(document), [
      { id: "shop", name: "Shop", environments: ["local"], accounts: ["agent"] },
      { id: "desk", name: "Desk", environments: ["local"], accounts: [] },
    ]);
    assert.deepEqual(browsableApplications(undefined), []);
  });
});

describe("the screen of the browsers", () => {
  it("says they are read until the instance told them all, and why it could not", () => {
    assert.equal(textOf(home({ recordings: {} })), "Navigateur Lecture des navigateurs Ils apparaissent dès que l’instance a répondu.");
    assert.match(textOf(home({ browsers: { unread: "L’instance ne répond pas." } })), /Lecture des navigateurs L’instance ne répond pas\.$/);
    assert.match(textOf(home({ recordings: { value: [], unread: "Plus de réponse." } })), /Plus de réponse\. Ouvrir un navigateur/);
  });

  it("opens a browser on an application and one of its environments, and says why an opening was refused", () => {
    const html = home({ controls: { open: () => assert.fail("nothing is opened"), refusal: "The page did not load." } });
    assert.match(
      textOf(html),
      /Ouvrir un navigateur Sur l’interface d’une application, dans un de ses environnements\. Application et environnement Shop local Shop staging Ouvrir The page did not load\. .* Aucun navigateur ouvert Choisissez une application/,
    );
    assert.match(html, /<input type="radio" name="target" checked="" value="shop\nlocal"\/>/);
    assert.match(html, /<input type="radio" name="target" value="shop\nstaging"\/>/);
    assert.match(textOf(home({ controls: { open: () => undefined, pending: true } })), /Ouverture…/);
    assert.match(home(), /<button type="submit" class="btn primary" disabled="">/);
  });

  it("beside a browser open, opens another in its place, the one shown chosen", () => {
    const html = render(
      createElement(Opening, { applications: APPLICATIONS, controls: { open: () => undefined }, shown: { application: "shop", environment: "staging" } }),
    );
    assert.match(html, /<input type="radio" name="target" value="shop\nlocal"\/>/);
    assert.match(html, /<input type="radio" name="target" checked="" value="shop\nstaging"\/>/);
    assert.match(textOf(html), /Changer d’application$/);
  });

  it("says what to do first when no application has a user interface", () => {
    const html = home({ applications: { value: [] } });
    assert.match(textOf(html), /Aucune application n’a d’interface déclarée Donnez l’adresse/);
    assert.ok(linksOf(html).includes("#/applications"));
  });

  it("lists the browsers open, to resume, and the recordings with their steps and their trace", () => {
    const html = home({
      browsers: { value: [BROWSER, { ...IDLE, id: "b-2", page: { url: "http://x/", title: "" } }] },
      recordings: { value: [SUMMARY] },
    });
    assert.match(textOf(html), /Navigateurs ouverts shop · local Quotes — ouvert .* enregistre Reprendre shop · local http:\/\/x\/ — ouvert .* Reprendre/);
    assert.match(
      textOf(html),
      /Enregistrements · Chaque geste devient une étape avec son code Playwright Enregistré le Application Étapes .* shop · local 2 étapes Voir les étapes Ouvrir la trace Navigateurs ouverts/,
    );
    assert.deepEqual(
      linksOf(html).filter((link) => link.includes("?id=")),
      ["#/browser?id=b-1", "#/browser?id=b-2"],
    );
    assert.ok(linksOf(html).includes("#/browser?recording=r-1"));
    assert.match(
      textOf(home()),
      /Enregistrements Chaque geste devient une étape avec son code Playwright Aucun enregistrement pour l’instant Ouvrez un navigateur puis « Enregistrer »\./,
    );
  });
});

describe("the screen of a recording", () => {
  it("says it is read, then tells its steps with their code, and leads to its trace", () => {
    assert.match(
      textOf(render(createElement(RecordingScreen, { project: "lakeside", recording: { unread: "Absent." } }))),
      /Lecture de l’enregistrement Absent\.$/,
    );
    assert.match(textOf(render(createElement(RecordingScreen, { project: "lakeside", recording: {} }))), /Ils apparaissent/);
    const html = render(createElement(RecordingScreen, { project: "lakeside", recording: { value: RECORDING } }));
    assert.match(
      textOf(html),
      /Enregistrement Rejouer Ouvrir la trace shop · local, du .* au .* Demander aux agents · Ils partent de cette navigation .* Consigne Étape visée Toute la navigation 1\. Quotes 2\. http:\/\/localhost:3000\/quotes Lancer Faire un bloc .* Titre du bloc Faire le bloc 2 étapes 1\. Quotes await page\.goto\("\/quotes"\); 2\. http:\/\/localhost:3000\/quotes await page\.getByRole/,
    );
    assert.ok(linksOf(html).includes(recordingTraceSrc("r-1")));
  });

  it("starts a session from it with what the person asks, and says it starts, or why the instance refused", () => {
    const started: unknown[][] = [];
    const screen = (controls: StartControls) => createElement(RecordingScreen, { project: "lakeside", recording: { value: RECORDING }, controls });
    assert.match(textOf(render(screen({ start: () => undefined, pending: true }))), /Lancement…/);
    assert.match(textOf(render(screen({ start: () => undefined, refusal: "No such recording." }))), /Lancer No such recording\./);
    // Steps are drawn by a component with a state: the form is read on a recording without them.
    const [form] = elementsOf(
      createElement(RecordingScreen, {
        project: "lakeside",
        recording: { value: { ...RECORDING, steps: [] } },
        controls: { start: (...asked) => started.push(asked) },
      }),
      "form",
    );
    const asked = (fields: Readonly<Record<string, string>>) => ({
      preventDefault: () => undefined,
      currentTarget: { elements: { namedItem: (name: string) => ({ value: fields[name] }) } },
    });
    (form!["onSubmit"] as (event: unknown) => void)(asked({ request: "  Vary the amounts. ", step: "0" }));
    (form!["onSubmit"] as (event: unknown) => void)(asked({ request: "Why this button?", step: "2" }));
    assert.deepEqual(started, [["Vary the amounts."], ["Why this button?", 2]]);
  });

  it("asks, when the person comes from a replay that stopped, for a test of the step where it did", () => {
    const html = render(createElement(RecordingScreen, { project: "lakeside", recording: { value: RECORDING }, stop: { step: 2, reason: "No such button." } }));
    assert.match(html, /Le rejeu de cet enregistrement s’arrête à l’étape 2 : No such button\. Écris un test qui reproduit ce parcours/);
    assert.match(html, /<option value="2" selected="">/);
  });

  it("replays it on a browser of its application, and says the browser opens, or why the instance refused", () => {
    let replayed = 0;
    const screen = (replaying?: ReplayControls) =>
      createElement(RecordingScreen, {
        project: "lakeside",
        recording: { value: { ...RECORDING, steps: [] } },
        ...(replaying === undefined ? {} : { replaying }),
      });
    assert.match(render(screen()), /<button type="button" class="btn primary" disabled="">/);
    assert.match(textOf(render(screen({ replay: () => undefined, pending: true }))), /Enregistrement Ouverture d’un navigateur… Ouvrir la trace/);
    assert.match(textOf(render(screen({ replay: () => undefined, refusal: "No user interface." }))), /du .* No user interface\. Demander aux agents/);
    const [button] = elementsOf(screen({ replay: () => void replayed++ }), "button");
    (button!["onClick"] as () => void)();
    const [idle] = elementsOf(screen(), "button");
    (idle!["onClick"] as () => void)();
    assert.equal(replayed, 1);
  });
});

describe("the marks of the values of the steps of a recording", () => {
  const TYPED: RecordedStep = { ...RECORDING.steps[0]!, number: 3, kind: "type", value: "Lyon", code: 'await page.keyboard.type("Lyon");' };
  const { value: _value, ...PASSWORD } = TYPED;
  const marks: [number, StepMark | undefined][] = [];
  const controls = { mark: (number: number, mark?: StepMark) => void marks.push([number, mark]) };
  const marking = (step: RecordedStep, pending = false) => createElement(StepMarking, { step, controls: { ...controls, pending } });

  it("are offered on a step that gives a value, as data to vary or a secret, and drawn once made", () => {
    assert.equal(render(marking(RECORDING.steps[0]!)), "");
    assert.equal(textOf(render(marking(TYPED))), "À varier Rendre secret");
    // A password typed keeps no value: only a secret names it; an option chosen is no secret.
    assert.equal(textOf(render(marking({ ...PASSWORD, kind: "fill" }))), "Rendre secret");
    assert.equal(textOf(render(marking({ ...TYPED, kind: "select", value: "car" }))), "À varier");
    assert.equal(textOf(render(marking({ ...TYPED, mark: { kind: "varied" } }))), "À varier Ne plus varier");
    assert.equal(textOf(render(marking({ ...TYPED, mark: { kind: "secret", variable: "SHOP_CITY" } }))), "Secret · SHOP_CITY");
    assert.match(render(marking(TYPED, true)), /disabled/);
  });

  it("mark the step as the person asks, or take its mark away", () => {
    const [vary] = elementsOf(marking(TYPED), "button");
    (vary!["onClick"] as () => void)();
    const [form] = elementsOf(marking(TYPED), "form");
    (form!["onSubmit"] as (event: unknown) => void)(submitted(" SHOP_CITY "));
    const [unvary] = elementsOf(marking({ ...TYPED, mark: { kind: "varied" } }), "button");
    (unvary!["onClick"] as () => void)();
    assert.deepEqual(marks, [
      [3, { kind: "varied" }],
      [3, { kind: "secret", variable: "SHOP_CITY" }],
      [3, undefined],
    ]);
  });

  it("come with what cuts each step out, unless steps are not cut", () => {
    const cuts: number[] = [];
    const steps = createElement(RecordedSteps, {
      steps: [RECORDING.steps[0]!, TYPED],
      marking: { ...controls, cut: (number: number) => void cuts.push(number) },
    });
    assert.match(render(steps), /<button type="button" class="btn ghost sm" aria-label="Retirer l’étape 3">Retirer<\/button>/);
    (elementsOf(createElement(StepCut, { number: 3, cut: (number: number) => void cuts.push(number) }), "button")[0]!["onClick"] as () => void)();
    assert.deepEqual(cuts, [3]);
    assert.doesNotMatch(render(createElement(RecordedSteps, { steps: [TYPED], marking: controls })), /Retirer/);
    assert.match(
      render(createElement(RecordedSteps, { steps: [TYPED], marking: { ...controls, cut: () => undefined, pending: true } })),
      /disabled="" aria-label="Retirer l’étape 3"/,
    );
  });

  it("are offered on the screen of a recording, which says why the instance refused the last", () => {
    const html = render(
      createElement(RecordingScreen, {
        project: "lakeside",
        recording: { value: { ...RECORDING, steps: [...RECORDING.steps, TYPED] } },
        marking: { ...controls, refusal: "Step 3 keeps no value." },
      }),
    );
    assert.match(
      textOf(html),
      /secrète, le test la lit d’une variable .* Step 3 keeps no value\. 1\. Quotes .* 3\. Quotes À varier Rendre secret await page\.keyboard/,
    );
  });
});

describe("the block a person makes of a recording", () => {
  const made: string[] = [];
  const making = (controls: Omit<Parameters<typeof BlockMaking>[0]["controls"] & object, "make"> = {}) =>
    createElement(BlockMaking, { controls: { make: (title: string) => void made.push(title), ...controls } });

  it("is asked under a title, says it is written or why it is refused, and waits while it is made", () => {
    assert.match(textOf(render(createElement(BlockMaking, { controls: undefined }))), /^Faire un bloc .* Titre du bloc Faire le bloc$/);
    assert.match(render(createElement(BlockMaking, { controls: undefined })), /<button type="submit" class="btn" disabled="">/);
    assert.match(render(making({ pending: true })), /disabled="">Écriture…<\/button>/);
    const block = {
      application: "shop",
      name: "askAQuote",
      title: "Ask a quote",
      signature: "(page: Page) => Promise<void>",
      inputs: [],
      path: "apps/shop/blocks/ask-a-quote.ts",
      code: "export const block = () => {};",
      usedBy: { tests: [], journeys: [] },
    };
    assert.match(
      render(making({ made: block })),
      /<p class="small" role="status">Bloc « Ask a quote » écrit dans apps\/shop\/blocks\/ask-a-quote\.ts et commité\.<\/p>/,
    );
    assert.match(render(making({ refusal: "No configuration." })), /<p class="browser-refusal small" role="alert">No configuration\.<\/p>/);
    const [form] = elementsOf(making(), "form");
    (form!["onSubmit"] as (event: unknown) => void)(submitted("  Ask a quote "));
    assert.deepEqual(made, ["Ask a quote"]);
  });

  it("is offered on the screen of a recording", () => {
    assert.match(textOf(render(createElement(RecordingScreen, { project: "lakeside", recording: { value: RECORDING } }))), /Lancer Faire un bloc/);
  });
});

describe("the screen of a browser open", () => {
  it("says it is read, why it cannot be, or that it is no longer open", () => {
    assert.match(textOf(live({ browser: null })), /Lecture des navigateurs/);
    assert.match(textOf(live({ browser: null, gone: true })), /Ce navigateur n’est plus ouvert Il a été fermé, ou l’instance a redémarré\. Navigateur$/);
    assert.match(textOf(live({ browser: null, refusal: "The instance is unavailable." })), /Lecture des navigateurs .* The instance is unavailable.$/);
  });

  it("shows its bar, where its stream is, its page, and the steps recorded", () => {
    const html = live({ accounts: ["agent"], steps: RECORDING.steps, stage: createElement("div", { id: "stage" }), side: createElement("p", { id: "side" }) });
    assert.match(html, /<div class="browser-side"><p id="side"><\/p>/);
    assert.match(html, /href="#\/browser\?id=b-1" target="_blank"/);
    assert.match(textOf(live({ name: "Shop" })), /En direct Shop · local/);
    assert.match(
      textOf(html),
      /Navigateur Fermer le navigateur .* Étapes enregistrées 1\. Quotes .* En direct shop · local Insérer un identifiant… agent · identifiant agent · mot de passe Arrêter l’enregistrement Vérifier une valeur Demander aux agents Interdire aux agents Interdictions Ouvrir dans un nouvel onglet$/,
    );
    assert.match(html, /value="http:\/\/localhost:3000\/quotes"/);
    assert.match(html, /<div id="stage"><\/div>/);
    assert.match(html, /disabled=""/);
  });

  it("invites to record, says a gesture is under way, the credential chosen, and why a gesture was refused", () => {
    const html = live({ browser: IDLE, state: "reconnecting" });
    assert.match(
      textOf(html),
      /Étapes enregistrées Lancez « Enregistrer » .* Connexion perdue, nouvelle tentative… shop · local Enregistrer Demander aux agents Interdire aux agents Interdictions Ouvrir dans un nouvel onglet$/,
    );
    assert.doesNotMatch(textOf(html), /Insérer un identifiant/);
    assert.match(
      textOf(live({ pending: true, armed: { account: "agent", field: "password" }, refusal: "The page changed." })),
      /Geste en cours… shop · local .* Interdictions Cliquez le champ à remplir avec agent · mot de passe\. Annuler The page changed\. Ouvrir dans un nouvel onglet$/,
    );
    assert.match(textOf(live()), /Étapes enregistrées Geste en cours… En direct/);
  });

  it("says a replay is under way, that it went to the end, or at which step it stopped and why, with a link to ask the agents for a test of it", () => {
    assert.match(textOf(live({ replay: { pending: true } })), /Interdictions Rejeu de l’enregistrement… Ouvrir dans un nouvel onglet$/);
    assert.match(
      textOf(live({ replay: { browser: BROWSER, replayed: 3, of: 3, recording: "r-1" } })),
      /Interdictions Enregistrement rejoué jusqu’au bout : 3 étapes\. Ouvrir dans un nouvel onglet$/,
    );
    const stopped = live({ replay: { browser: BROWSER, replayed: 1, of: 3, failure: { step: 2, reason: "No such button." }, recording: "r-1" } });
    assert.match(
      textOf(stopped),
      /Interdictions Rejeu arrêté à l’étape 2 sur 3 : No such button\. Demander aux agents un test de cette étape Ouvrir dans un nouvel onglet$/,
    );
    assert.match(stopped, /href="#\/browser\?recording=r-1&amp;step=2&amp;stopped=No\+such\+button\."/);
    assert.match(stopped, /role="alert"/);
  });
});

/** A form submitted, whose field of the name given holds a value. */
const submitted = (value: string) => ({ preventDefault: () => undefined, currentTarget: { elements: { namedItem: () => ({ value }) } } });

describe("what the person does on the screens of the browsers", () => {
  it("opens a browser on the application and the environment chosen", () => {
    const opened: string[][] = [];
    const node = createElement(BrowserScreen, {
      project: "lakeside",
      applications: { value: APPLICATIONS },
      browsers: { value: [] },
      recordings: { value: [] },
      controls: { open: (application, environment) => opened.push([application, environment]) },
    });
    const [form] = elementsOf(node, "form");
    (form!["onSubmit"] as (event: unknown) => void)(submitted("shop\nlocal"));
    (form!["onSubmit"] as (event: unknown) => void)(submitted("shop"));
    assert.deepEqual(opened, [
      ["shop", "local"],
      ["shop", ""],
    ]);
  });

  it("moves in the history, opens an address, chooses a credential, records, stops, closes, and lets the credential go", () => {
    const done: unknown[] = [];
    const controls: LiveScreenProps["controls"] = {
      goto: (url) => done.push(["goto", url]),
      history: (move) => done.push(move),
      record: () => done.push("record"),
      stop: () => done.push("stop"),
      arm: (credential) => done.push(["arm", credential]),
      close: () => done.push("close"),
      designate: (designating) => done.push(["designate", designating]),
      askPage: () => done.push("askPage"),
      fullScreen: () => done.push("fullScreen"),
    };
    const screen = (browser: SharedBrowser, designating: Designating = "forbid") =>
      createElement(LiveScreen, {
        project: "lakeside",
        browser,
        state: "open",
        steps: [],
        accounts: ["agent"],
        armed: { account: "agent", field: "username" },
        designating,
        stage: null,
        controls,
      });
    for (const button of [...elementsOf(screen(IDLE, "ask"), "button"), ...elementsOf(screen(BROWSER), "button")])
      if (button["type"] === "button") (button["onClick"] as () => void)();
    const node = screen(BROWSER);
    (elementsOf(node, "form")[0]!["onSubmit"] as (event: unknown) => void)(submitted("/second"));
    const choose = elementsOf(node, "select")[0]!["onChange"] as (event: unknown) => void;
    for (const value of ["agent\npassword", "agent\nusername", ""]) {
      const target = { value };
      choose({ currentTarget: target });
      assert.equal(target.value, "");
    }
    assert.deepEqual(done, [
      "close",
      "record",
      ["designate", "ask"],
      ["designate", "forbid"],
      "askPage",
      ["designate", undefined],
      ["arm", undefined],
      "back",
      "forward",
      "reload",
      "fullScreen",
      "close",
      "stop",
      ["designate", "expect"],
      ["designate", "ask"],
      ["designate", "forbid"],
      ["designate", undefined],
      ["arm", undefined],
      "back",
      "forward",
      "reload",
      "fullScreen",
      ["goto", "/second"],
      ["arm", { account: "agent", field: "password" }],
      ["arm", { account: "agent", field: "username" }],
    ]);
  });
});

describe("what the agents are forbidden, from the screen of a browser", () => {
  const panel = (props: Partial<ForbiddenPanelProps> = {}): string =>
    render(createElement(ForbiddenPanel, { close: "#/browser?id=b-1", environment: "local", path: "/quotes", ...props }));

  it("counts the areas of the application in the bar, leads to their panel, and asks for the element while the person designates it", () => {
    const html = live({ forbidden: 2, designating: "forbid", panel: createElement("aside", { id: "panel" }) });
    assert.match(textOf(html), /Demander aux agents Interdire aux agents 2 interdictions Cliquez l’élément ou la zone à interdire aux agents\. Annuler/);
    assert.ok(linksOf(html).includes(forbiddenHref("b-1")));
    assert.equal(askHref("b 1"), "#/browser?id=b+1&panel=ask");
    assert.match(html, /<aside id="panel"><\/aside>/);
  });

  it("offers to forbid the page shown, or the element designated on its pages, on every page, or the page whole", () => {
    assert.match(
      textOf(panel({ areas: [] })),
      /Interdit aux agents .* Choisissez « Interdire aux agents », .* Nom Chemin des pages .* Seulement dans local Interdire Interdictions de l’application Rien n’est interdit/,
    );
    assert.match(panel({ areas: [] }), /name="name" value="\/quotes"/);
    const designated = panel({
      designation: { page: BROWSER.page, element: { role: "button", name: "Delete" }, code: 'page.getByRole("button", { name: "Delete", exact: true })' },
    });
    assert.match(textOf(designated), /Élément désigné : page\.getByRole\("button", \{ name: "Delete", exact: true \}\) Portée .* Lecture de la configuration…/);
    assert.match(designated, /name="name" value="Delete"/);
    assert.match(textOf(panel({ designation: { page: BROWSER.page } })), /Aucun localisateur ne distingue l’élément désigné/);
  });

  it("names an element by its name, its label, its placeholder, its text, its test id or its role, and lists the areas with their pages and environment", () => {
    const html = panel({
      areas: [
        { name: "Admin", page: "/admin/*", environment: "staging" },
        { name: "Email", element: { label: "Email" } },
        { name: "Terms", element: { text: "I accept" } },
        { name: "Pay", element: { testId: "pay" } },
        { name: "Dialogs", element: { role: "dialog" } },
      ],
      refusal: "Someone saved another revision.",
      pending: true,
    });
    assert.match(
      textOf(html),
      /Someone saved another revision\. Interdictions de l’application Admin \/admin\/\* · staging Retirer Email toutes les pages Email Retirer Terms toutes les pages I accept Retirer Pay toutes les pages pay Retirer Dialogs toutes les pages dialog Retirer/,
    );
    for (const [element, name] of [
      [{ label: "Email" }, "Email"],
      [{ placeholder: "Date of Birth" }, "Date of Birth"],
      [{ text: "I accept" }, "I accept"],
      [{ testId: "pay" }, "pay"],
      [{ role: "dialog" }, "dialog"],
    ] as const)
      assert.match(panel({ designation: { page: BROWSER.page, element, code: "x" } }), new RegExp(`name="name" value="${name}"`));
  });

  it("forbids the page shown, the element designated on its pages, on every page, or its pages whole, in every environment or one, and takes an area away", () => {
    const done: unknown[] = [];
    const controls = { add: (area: unknown) => done.push(area), remove: (index: number) => done.push(index) };
    const form = (reach: string, environment: boolean) => ({
      preventDefault: () => undefined,
      currentTarget: {
        elements: {
          namedItem: (name: string) =>
            ({ reach: { value: reach }, name: { value: " Delete " }, page: { value: " /quotes/* " }, environment: { checked: environment } })[name],
        },
      },
    });
    const element = { role: "button", name: "Delete" } as const;
    // The side panel holds its dialog in a hook: what it shows is read without it.
    const inside = (props: ForbiddenPanelProps) => (ForbiddenPanel(props) as ReactElement<{ children: ReactNode }>).props.children;
    const submitOf = (designation?: ForbiddenPanelProps["designation"]) =>
      elementsOf(
        inside({
          close: "#/browser?id=b-1",
          environment: "local",
          path: "/quotes",
          areas: [{ name: "Admin", page: "/admin" }],
          ...(designation === undefined ? {} : { designation }),
          controls,
        }),
        "form",
      )[0]!["onSubmit"] as (event: unknown) => void;
    const designated = submitOf({ page: BROWSER.page, element, code: "x" });
    designated(form("element-page", false));
    designated(form("element", true));
    designated(form("page", false));
    submitOf()(form("element", false));
    const panel = inside({ close: "#", environment: "local", path: "/", areas: [{ name: "Admin", page: "/admin" }], controls });
    for (const button of elementsOf(panel, "button")) if (button["type"] === "button") (button["onClick"] as () => void)();
    assert.deepEqual(done, [
      { name: "Delete", page: "/quotes/*", element },
      { name: "Delete", element, environment: "local" },
      { name: "Delete", page: "/quotes/*" },
      { name: "Delete", page: "/quotes/*" },
      0,
    ]);
  });
});

describe("what the agents are asked, from the screen of a browser", () => {
  /** The inside of the panel: the side panel holds its dialog in a hook, so what it shows is read without it. */
  const inside = (props: Partial<AskPanelProps> = {}) =>
    (AskPanel({ close: "#/browser?id=b-1", page: BROWSER.page, ...props }) as ReactElement<{ children: ReactNode }>).props.children;

  it("says what the request is about: the page, the element designated, or one no locator tells apart, and whether it starts, or why it was refused", () => {
    assert.match(
      textOf(render(createElement("div", null, inside()))),
      /Les agents voient la page.* Page : http:\/\/localhost:3000\/quotes Votre demande Lancer$/,
    );
    const element = { page: BROWSER.page, element: { role: "button", name: "Ask" }, code: 'page.getByRole("button", { name: "Ask", exact: true })' } as const;
    assert.match(
      textOf(render(createElement("div", null, inside({ designation: element, pending: true })))),
      /Élément désigné : page\.getByRole.* Lancement…$/,
    );
    assert.match(
      textOf(render(createElement("div", null, inside({ designation: { page: BROWSER.page }, refusal: "The page changed." })))),
      /Aucun localisateur ne distingue .* Lancer The page changed\.$/,
    );
  });

  it("starts a session with what the person writes", () => {
    const started: string[] = [];
    const [form] = elementsOf(inside({ controls: { start: (request) => started.push(request) } }), "form");
    (form!["onSubmit"] as (event: unknown) => void)(submitted("  Why is it grey? "));
    assert.deepEqual(started, ["Why is it grey?"]);
  });
});
