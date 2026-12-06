import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Block, BrowsingEvent, Gesture, Recording, SharedBrowser, StepMark } from "@open-qa-stack/domain/sessions";
import type { Api, ApiAnswer } from "./built-console.ts";
import { BROWSER, IDLE, RECORDING } from "./browser/browser-fixture.ts";
import { builtConsole } from "./in-browser.ts";

const app = builtConsole();

/** The configuration in force: the shop, with a user interface in its local environment and a test account, and an API without one. */
const CONFIGURATION = {
  revision: {
    number: 1,
    document: {
      language: "fr",
      applications: [
        {
          id: "shop",
          name: "Shop",
          environments: [{ name: "local", uiUrl: "http://localhost:3000/" }],
          authentication: { accounts: [{ name: "agent", usernameEnv: "AGENT_USER", passwordEnv: "AGENT_PASSWORD" }] },
        },
        { id: "api", name: "Api", environments: [{ name: "local" }], authentication: {} },
      ],
    },
  },
};

/** The page as rrweb records it whole: a form with a field and a button. */
const PAGE: readonly BrowsingEvent[] = [
  { kind: "page", generation: 1, event: { type: 4, data: { href: "http://localhost:3000/quotes", width: 1280, height: 800 }, timestamp: 1 } },
  {
    kind: "page",
    generation: 1,
    event: {
      type: 2,
      timestamp: 2,
      data: {
        initialOffset: { left: 0, top: 0 },
        node: {
          type: 0,
          id: 1,
          childNodes: [
            { type: 1, id: 2, name: "html", publicId: "", systemId: "" },
            {
              type: 2,
              id: 3,
              tagName: "html",
              attributes: {},
              childNodes: [
                { type: 2, id: 4, tagName: "head", attributes: {}, childNodes: [] },
                {
                  type: 2,
                  id: 5,
                  tagName: "body",
                  attributes: {},
                  childNodes: [
                    {
                      type: 2,
                      id: 6,
                      tagName: "form",
                      attributes: {},
                      childNodes: [
                        { type: 2, id: 7, tagName: "input", attributes: { name: "who" }, childNodes: [] },
                        { type: 2, id: 8, tagName: "button", attributes: {}, childNodes: [{ type: 3, id: 9, textContent: "Ask" }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  },
];

/** The recording kept, with a step whose value a person marks. */
const TYPED: Recording = {
  ...RECORDING,
  steps: [
    ...RECORDING.steps,
    { number: 3, kind: "type", at: "2026-12-05T01:02:30.000Z", page: RECORDING.steps[0]!.page, value: "Lyon", code: 'await page.keyboard.type("Lyon");' },
  ],
};

/** A stream of events, as the instance sends them. */
function stream(events: readonly BrowsingEvent[]): ApiAnswer {
  return { contentType: "text/event-stream", body: `: events\n\n${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")}` };
}

/** The block a recording makes, as the catalogue gives it. */
const BLOCK: Block = {
  application: "shop",
  name: "demanderUnDevis",
  title: "Demander un devis",
  signature: "(page: Page) => Promise<void>",
  inputs: [],
  path: "apps/shop/blocks/demander-un-devis.ts",
  code: "export const block = () => {};",
  usedBy: { tests: [], journeys: [] },
};

/** A refusal of the browser, with why. */
function refused(detail: string): ApiAnswer {
  return { status: 422, body: JSON.stringify({ code: "browsing_refused", detail }) };
}

describe("the screens of the browser are covered in full", () => {
  it("runs every line of the browser pages in Chromium: open one, act on its page, record, close it", async () => {
    let open: SharedBrowser[] = [];
    let events: readonly BrowsingEvent[] = PAGE;
    let refusal: string | undefined = "The user interface at http://localhost:3000/ cannot be loaded.";
    let listing: ApiAnswer | undefined;
    const gestures: Gesture[] = [];
    let configuration: unknown = CONFIGURATION;
    let saveRefusal: string | undefined;
    const openings: unknown[] = [];
    const marks: unknown[] = [];
    const replays: unknown[] = [];
    let cuts = 0;
    let closings = 0;
    const titles: string[] = [];
    const api: Api = (request) => {
      const answer = (value: unknown): ApiAnswer => ({ body: JSON.stringify(value) });
      if (request.path === "/api/sessions" && request.method === "POST") {
        const opening = JSON.parse(request.body!) as object;
        openings.push(opening);
        // Each first opening of a screen is refused, and the next opens.
        if (openings.length % 2 === 1)
          return "recording" in opening
            ? { status: 404, body: JSON.stringify({ code: "unknown_recording", detail: "No such recording." }) }
            : refused("The page changed since it was shown.");
        return answer({ id: "s-1" });
      }
      if (request.path === "/api/configuration") return answer(configuration);
      if (request.path === "/api/configuration/revisions") {
        if (saveRefusal !== undefined) {
          const why = { status: 409, body: JSON.stringify({ code: "conflict", detail: saveRefusal }) };
          saveRefusal = undefined;
          return why;
        }
        const { basedOn, document } = JSON.parse(request.body!) as { basedOn: number; document: unknown };
        configuration = { revision: { number: basedOn + 1, document } };
        return answer(configuration);
      }
      if (request.path === "/api/browsers/b-1/designation")
        return answer({ page: BROWSER.page, element: { role: "button", name: "Ask" }, code: 'page.getByRole("button", { name: "Ask", exact: true })' });
      if (request.path === "/api/recordings") return answer([{ ...RECORDING, steps: undefined, stepCount: RECORDING.steps.length }]);
      if (request.path === "/api/recordings/r-1") return answer(TYPED);
      if (request.path === "/api/recordings/r-1/steps/2" && request.method === "DELETE") {
        cuts += 1;
        if (cuts === 1) return refused("The recording has no step 2.");
        return answer({ ...TYPED, steps: TYPED.steps.filter(({ number }) => number !== 2).map((step, rank) => ({ ...step, number: rank + 1 })) });
      }
      if (request.path === "/api/recordings/r-1/block") {
        titles.push((JSON.parse(request.body!) as { title: string }).title);
        if (titles.length === 1) return refused("The block askQuote of apps/shop/blocks/quote.ts already has that name or that title.");
        return answer({ ...BLOCK, title: titles.at(-1) });
      }
      if (request.path === "/api/recordings/r-1/steps/3/marking") {
        marks.push(request.method === "PUT" ? JSON.parse(request.body!) : request.method);
        if (marks.length === 1) return refused("Step 3 keeps no value to vary: mark it a secret to name its variable.");
        const mark = request.method === "PUT" ? (JSON.parse(request.body!) as StepMark) : undefined;
        return answer({ ...TYPED, steps: TYPED.steps.map((step) => (step.number === 3 && mark !== undefined ? { ...step, mark } : step)) });
      }
      if (request.path === "/api/browsers" && request.method === "GET") return listing ?? answer(open);
      if (request.path === "/api/browsers") {
        if (refusal !== undefined) {
          const why = refused(refusal);
          refusal = undefined;
          return why;
        }
        open = [IDLE];
        return answer(IDLE);
      }
      if (request.path === "/api/browsers/b-1/events") return stream(events);
      if (request.path === "/api/browsers/b-1/gestures") {
        const gesture = JSON.parse(request.body!) as Gesture;
        gestures.push(gesture);
        if (gesture.kind === "forward") return refused("There is no page forward.");
        return answer(BROWSER);
      }
      if (request.path === "/api/browsers/b-1/replay") {
        replays.push(JSON.parse(request.body!));
        // The first replay is refused, the next goes to the end, and the last stops at a step.
        if (replays.length === 1) return refused("The recording is of shop, and this browser shows api.");
        if (replays.length === 2) return answer({ browser: BROWSER, replayed: 3, of: 3 });
        return answer({ browser: BROWSER, replayed: 1, of: 3, failure: { step: 2, reason: "No element matches." } });
      }
      if (request.path === "/api/browsers/b-1/recording") return answer(request.method === "POST" ? BROWSER : RECORDING);
      if (request.path === "/api/browsers/b-1") {
        closings += 1;
        open = [];
        return { status: 204, body: "" };
      }
      return undefined;
    };
    const sources = [
      "src/browser/browser-page.tsx",
      "src/browser/live-page.tsx",
      "src/browser/live-view.tsx",
      "src/browser/use-browsable.ts",
      "src/browser/use-forbidden.ts",
    ];
    const measured = await app().measure(
      sources,
      async (page) => {
        // A browser the instance cannot open says why; one it opens shows its page live.
        await page.goto("http://console.test/#/browser");
        await page.getByText("Voir les étapes").first().waitFor();
        await page.getByRole("button", { name: "Ouvrir" }).click();
        await page.getByText("cannot be loaded").waitFor();
        await page.getByRole("button", { name: "Ouvrir" }).click();
        await page.waitForURL(/#\/browser\?id=b-1$/);

        // The page shows live; the person acts on it.
        const frame = page.frameLocator(".browser-frame iframe");
        await frame.getByRole("button", { name: "Ask" }).waitFor();
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("button", { name: "Arrêter l’enregistrement" }).waitFor();
        await frame.getByRole("button", { name: "Ask" }).click();
        await assertEventually(() => gestures.some(({ kind }) => kind === "click"));
        // While it records, the person has it expect what an element shows.
        await page.getByRole("button", { name: "Vérifier une valeur" }).click();
        await page.getByText("Cliquez l’élément dont la valeur ou le texte est attendu").waitFor();
        await frame.getByRole("button", { name: "Ask" }).click();
        await assertEventually(() => gestures.some(({ kind }) => kind === "expect"));
        // An element rrweb did not rebuild names no node of the page: a click on it sends nothing.
        const sent = gestures.length;
        await page.evaluate(() => {
          const shown = document.querySelector<HTMLIFrameElement>(".browser-frame iframe")!.contentDocument!;
          shown.body.append(shown.createElement("i"));
          shown.querySelector<HTMLElement>("i")!.click();
        });
        await page.getByLabel("Insérer un identifiant…").selectOption({ label: "agent · identifiant" });
        await frame.locator("input").click();
        await frame.locator("input").pressSequentially("ann");
        await frame.locator("input").press("Enter");
        await frame.locator("body").hover();
        await page.mouse.wheel(0, 120);
        // The turns of the wheel are sent at a pause: the answer to that scroll would take away the refusal that comes next.
        await assertEventually(() => gestures.some(({ kind }) => kind === "scroll"));
        await page.getByRole("button", { name: "Précédente" }).click();
        await page.getByRole("button", { name: "Suivante" }).click();
        await page.getByText("There is no page forward.").waitFor();
        await page.getByLabel("Adresse").fill("/claims");
        await page.getByLabel("Adresse").press("Enter");
        const kinds = (): string[] => gestures.map(({ kind }) => kind);
        assert.ok(
          gestures.slice(sent).every(({ kind }) => kind !== "click"),
          "a click on no node of the page sends nothing",
        );
        await assertEventually(() => ["click", "credential", "type", "press", "scroll", "back", "forward", "goto"].every((kind) => kinds().includes(kind)));
        // Another application opens in place of the one shown, whose browser closes first.
        await page.getByRole("button", { name: "Changer d’application" }).click();
        await assertEventually(() => closings === 1 && open.length === 1);
        // The window of the browser goes full screen.
        await page.getByRole("button", { name: "Plein écran" }).click();
        await page.waitForFunction(() => document.fullscreenElement?.className === "oq-browser");
        await page.evaluate(() => document.exitFullscreen());

        // Where the page moved, a step recorded and the closing come with the events of the browser.
        events = [
          ...PAGE,
          { kind: "moved", page: { url: "http://localhost:3000/claims", title: "Claims" } },
          { kind: "step", step: RECORDING.steps[0]! },
          { kind: "step", step: RECORDING.steps[1]! },
        ];
        await page.getByText('await page.getByRole("button", { name: "Ask", exact: true }).click();').waitFor({ timeout: 10_000 });
        await page.getByRole("button", { name: "Arrêter l’enregistrement" }).click();
        await page.waitForURL(/#\/browser\?recording=r-1$/);
        await page.getByText("Enregistrement").first().waitFor();

        // The person marks the value of a step to vary, which a refusal may stop, then takes the mark away.
        await page.getByRole("button", { name: "À varier" }).click();
        await page.getByText("Step 3 keeps no value to vary").waitFor();
        await page.getByRole("button", { name: "À varier" }).click();
        await page.getByRole("button", { name: "Ne plus varier" }).click();
        await page.getByLabel("Variable du secret").fill("SHOP_CITY");
        await page.getByRole("button", { name: "Rendre secret" }).click();
        await page.getByText("Secret · SHOP_CITY").waitFor();
        assert.deepEqual(marks, [{ kind: "varied" }, { kind: "varied" }, "DELETE", { kind: "secret", variable: "SHOP_CITY" }]);

        // The person replays the recording on a browser of its application: a refusal to open one or to replay says why.
        refusal = "No user interface in local.";
        await page.getByRole("button", { name: "Rejouer" }).click();
        await page.getByText("No user interface in local.").waitFor();
        await page.getByRole("button", { name: "Rejouer" }).click();
        await page.getByText("The recording is of shop, and this browser shows api.").waitFor();
        await page.goto("http://console.test/#/browser?recording=r-1");
        await page.getByRole("button", { name: "Rejouer" }).click();
        await page.getByText("Enregistrement rejoué jusqu’au bout : 3 étapes.").waitFor();
        assert.match(page.url(), /#\/browser\?id=b-1$/);
        assert.deepEqual(replays, [{ recording: "r-1" }, { recording: "r-1" }]);
        // A replay that stops at a step leads to the recording, where the agents are asked for a test of that step.
        await page.goto("http://console.test/#/browser?recording=r-1");
        await page.getByRole("button", { name: "Rejouer" }).click();
        await page.getByRole("link", { name: "Demander aux agents un test de cette étape" }).click();
        await page.waitForURL(/#\/browser\?recording=r-1&step=2&stopped=/);
        assert.match(
          await page.getByPlaceholder(/Par exemple : fais-en un test/).inputValue(),
          /^Le rejeu de cet enregistrement s’arrête à l’étape 2 : No element matches\./,
        );
        assert.equal(await page.getByLabel("Étape visée").inputValue(), "2");
        await page.goto("http://console.test/#/browser?recording=r-1");
        // The person cuts a step out, which a refusal may stop: the next ones move up a number.
        await page.getByRole("button", { name: "Retirer l’étape 2" }).click();
        await page.getByText("The recording has no step 2.").waitFor();
        await page.getByRole("button", { name: "Retirer l’étape 2" }).click();
        await page.getByRole("button", { name: "Retirer l’étape 3" }).waitFor({ state: "detached" });
        // The person makes a block of the recording: a refusal says why, a block made says where it is written.
        await page.getByLabel("Titre du bloc").fill("Demander un devis");
        await page.getByRole("button", { name: "Faire le bloc" }).click();
        await page.getByText("already has that name or that title").waitFor();
        await page.getByRole("button", { name: "Faire le bloc" }).click();
        await page.getByText("Bloc « Demander un devis » écrit dans apps/shop/blocks/demander-un-devis.ts et commité.").waitFor();
        assert.deepEqual(titles, ["Demander un devis", "Demander un devis"]);

        // From the recording, the person asks the agents something: a refusal says why, an opening leads to the session.
        await page.getByLabel("Consigne").fill("Fais-en un test de non-régression.");
        await page.getByRole("button", { name: "Lancer" }).click();
        await page.getByText("No such recording.").waitFor();
        await page.getByLabel("Étape visée").selectOption("2");
        await page.getByRole("button", { name: "Lancer" }).click();
        await page.waitForURL(/#\/agent\/sessions\/s-1$/);
        assert.deepEqual(openings[1], { request: "Fais-en un test de non-régression.", environment: "local", recording: "r-1", step: 2 });

        // The person designates an element of the page and forbids it the agents, then takes it away, once refused.
        events = PAGE;
        await page.goto("http://console.test/#/browser?id=b-1&panel=forbidden");
        await page.getByText("Choisissez « Interdire aux agents »").waitFor();
        await page.goto("http://console.test/#/browser?id=b-1");
        await page.getByRole("button", { name: "Interdire aux agents" }).click();
        await page.getByText("Cliquez l’élément ou la zone à interdire aux agents.").waitFor();
        await frame.getByRole("button", { name: "Ask" }).click();
        await page.waitForURL(/panel=forbidden$/);
        await page.getByText("Élément désigné :").waitFor();
        await page.getByRole("button", { name: "Interdire", exact: true }).click();
        await page.getByText("1 interdiction").waitFor();
        saveRefusal = "Someone saved another revision.";
        await page.getByRole("button", { name: "Retirer" }).click();
        await page.getByText("Someone saved another revision.").waitFor();
        await page.getByRole("button", { name: "Retirer" }).click();
        await page.getByText("Rien n’est interdit aux agents dans cette application.").waitFor();

        // The person asks the agents something of an element, once refused, then of the page whole.
        await page.goto("http://console.test/#/browser?id=b-1");
        await page.getByRole("button", { name: "Demander aux agents" }).click();
        await page.getByText("Cliquez l’élément ou la zone sur lequel porte votre demande.").waitFor();
        await frame.getByRole("button", { name: "Ask" }).click();
        await page.waitForURL(/panel=ask$/);
        await page.getByText("Élément désigné :").waitFor();
        await page.getByLabel("Votre demande").fill("Pourquoi ce bouton ?");
        await page.getByRole("button", { name: "Lancer" }).click();
        await page.getByText("The page changed since it was shown.").waitFor();
        await page.goto("http://console.test/#/browser?id=b-1");
        await page.getByRole("button", { name: "Demander aux agents" }).click();
        await page.getByRole("button", { name: "Toute la page" }).click();
        await page.waitForURL(/panel=ask$/);
        await page.getByText("Page :").waitFor();
        await page.getByLabel("Votre demande").fill("Teste cette page.");
        await page.getByRole("button", { name: "Lancer" }).click();
        await page.waitForURL(/#\/agent\/sessions\/s-1$/);
        assert.deepEqual(openings.slice(2), [
          { request: "Pourquoi ce bouton ?", browser: { id: "b-1", element: { generation: 1, node: 8 } } },
          { request: "Teste cette page.", browser: { id: "b-1" } },
        ]);

        // Back on the browser, which the person closes; then one closed elsewhere.
        await page.goto("http://console.test/#/browser?id=b-1");
        await page.getByRole("button", { name: "Fermer le navigateur" }).click();
        await page.waitForURL(/#\/browser$/);
        open = [IDLE];
        await page.goto("http://console.test/#/browser?id=b-1");
        await frame.getByRole("button", { name: "Ask" }).waitFor();
        events = [{ kind: "closed" }];
        await page.getByText("Ce navigateur n’est plus ouvert").waitFor({ timeout: 10_000 });
        await page.goto("http://console.test/#/browser?id=nope");
        await page.getByText("Ce navigateur n’est plus ouvert").waitFor();
        listing = { status: 503, body: JSON.stringify({ code: "unavailable" }) };
        await page.goto("http://console.test/#/browser?id=other");
        await page.locator(".browser-refusal").waitFor();
      },
      api,
    );
    measured.forEach((file, index) => {
      assert.ok(file.lines.length > 0, `${sources[index]} is in the build`);
      assert.deepEqual(file.uncovered, [], sources[index]);
    });
  });
});

/** Waits until a condition holds, for some seconds. */
async function assertEventually(holds: () => boolean): Promise<void> {
  for (let tries = 0; tries < 100 && !holds(); tries++) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(holds());
}
