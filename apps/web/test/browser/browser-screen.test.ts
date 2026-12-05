import assert from "node:assert/strict";
import { createElement } from "react";
import { describe, it } from "vitest";
import type { OqasConfig, SharedBrowser } from "@open-qa-stack/domain/sessions";
import { browsableApplications, browserHref, recordingHref, recordingTraceSrc } from "../../src/browser/browser-paths.ts";
import { BrowserScreen, type BrowserScreenProps } from "../../src/browser/browser-screen.tsx";
import { LiveScreen, type LiveScreenProps } from "../../src/browser/live-screen.tsx";
import { RecordingScreen, type RecordingScreenProps } from "../../src/browser/recording-screen.tsx";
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
    assert.deepEqual([browserHref(), browserHref("b 1"), recordingHref("r 1")], ["#/browser", "#/browser?id=b+1", "#/browser?recording=r+1"]);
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
      /Ouvrir un navigateur · Sur l’interface d’une application, dans un de ses environnements\. Application et environnement Shop · local Shop · staging Ouvrir The page did not load\./,
    );
    assert.match(html, /<option value="shop\nlocal">/);
    assert.match(textOf(home({ controls: { open: () => undefined, pending: true } })), /Ouverture…/);
    assert.match(home(), /<button type="submit" class="btn primary" disabled="">/);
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
    assert.match(textOf(html), /Enregistrements Enregistré le Application Étapes .* shop · local 2 étapes Voir les étapes Ouvrir la trace$/);
    assert.deepEqual(linksOf(html).slice(0, 2), ["#/browser?id=b-1", "#/browser?id=b-2"]);
    assert.ok(linksOf(html).includes("#/browser?recording=r-1"));
    assert.match(textOf(home()), /Enregistrements Aucun enregistrement pour l’instant — Ouvrez un navigateur/);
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
      /Enregistrement Ouvrir la trace shop · local, du .* au .* Demander aux agents · Ils partent de cette navigation .* Consigne Lancer 2 étapes 1\. Quotes await page\.goto\("\/quotes"\); 2\. http:\/\/localhost:3000\/quotes await page\.getByRole/,
    );
    assert.ok(linksOf(html).includes(recordingTraceSrc("r-1")));
  });

  it("starts a session from it with what the person asks, and says it starts, or why the instance refused", () => {
    const started: string[] = [];
    const screen = (controls: RecordingScreenProps["controls"]) =>
      createElement(RecordingScreen, { project: "lakeside", recording: { value: RECORDING }, controls });
    assert.match(textOf(render(screen({ start: () => undefined, pending: true }))), /Lancement…/);
    assert.match(textOf(render(screen({ start: () => undefined, refusal: "No such recording." }))), /Lancer No such recording\./);
    // Steps are drawn by a component with a state: the form is read on a recording without them.
    const [form] = elementsOf(
      createElement(RecordingScreen, {
        project: "lakeside",
        recording: { value: { ...RECORDING, steps: [] } },
        controls: { start: (request) => started.push(request) },
      }),
      "form",
    );
    (form!["onSubmit"] as (event: unknown) => void)(submitted("  Vary the amounts. "));
    assert.deepEqual(started, ["Vary the amounts."]);
  });
});

describe("the screen of a browser open", () => {
  it("says it is read, why it cannot be, or that it is no longer open", () => {
    assert.match(textOf(live({ browser: null })), /Lecture des navigateurs/);
    assert.match(textOf(live({ browser: null, gone: true })), /Ce navigateur n’est plus ouvert Il a été fermé, ou l’instance a redémarré\. Navigateur$/);
    assert.match(textOf(live({ browser: null, refusal: "The instance is unavailable." })), /Lecture des navigateurs .* The instance is unavailable.$/);
  });

  it("shows its bar, where its stream is, its page, and the steps recorded", () => {
    const html = live({ accounts: ["agent"], steps: RECORDING.steps, stage: createElement("div", { id: "stage" }) });
    assert.match(
      textOf(html),
      /shop · local Précédente Suivante Recharger Aller Insérer un identifiant… agent · identifiant agent · mot de passe Arrêter l’enregistrement Fermer le navigateur En direct Étapes enregistrées 1\. Quotes/,
    );
    assert.match(html, /value="http:\/\/localhost:3000\/quotes"/);
    assert.match(html, /<div id="stage"><\/div>/);
    assert.match(html, /disabled=""/);
  });

  it("invites to record, says a gesture is under way, the credential chosen, and why a gesture was refused", () => {
    const html = live({ browser: IDLE, state: "reconnecting" });
    assert.match(textOf(html), /Enregistrer Fermer le navigateur Connexion perdue, nouvelle tentative… Étapes enregistrées Lancez « Enregistrer »/);
    assert.doesNotMatch(textOf(html), /Insérer un identifiant/);
    assert.match(
      textOf(live({ pending: true, armed: { account: "agent", field: "password" }, refusal: "The page changed." })),
      /Geste en cours… Cliquez le champ à remplir avec agent · mot de passe\. Annuler The page changed\./,
    );
    assert.match(textOf(live()), /Étapes enregistrées Geste en cours…$/);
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
    };
    const screen = (browser: SharedBrowser) =>
      createElement(LiveScreen, {
        project: "lakeside",
        browser,
        state: "open",
        steps: [],
        accounts: ["agent"],
        armed: { account: "agent", field: "username" },
        stage: null,
        controls,
      });
    for (const button of [...elementsOf(screen(IDLE), "button"), ...elementsOf(screen(BROWSER), "button")])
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
      "back",
      "forward",
      "reload",
      "record",
      "close",
      ["arm", undefined],
      "back",
      "forward",
      "reload",
      "stop",
      "close",
      ["arm", undefined],
      ["goto", "/second"],
      ["arm", { account: "agent", field: "password" }],
      ["arm", { account: "agent", field: "username" }],
    ]);
  });
});
