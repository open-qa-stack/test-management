import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ConfiguredInstance } from "./configuration/configured-instance.ts";
import { DocumentedInstance } from "./knowledge/documented-instance.ts";
import { DETAIL, EXECUTIONS } from "./executions/executions-fixture.ts";
import type { Api } from "./built-console.ts";
import { builtConsole, overflowOf, settled, tooSmallOf } from "./in-browser.ts";
import { ListedInstance } from "./tests/listed-instance.ts";
import { ReviewedInstance } from "./review/reviewed-instance.ts";
import { POLICY } from "./review/review-fixture.ts";
import { DEFECTS } from "./defects/defects-fixture.ts";
import { CATALOG } from "./blocks/blocks-fixture.ts";
import { JOURNEY, JOURNEY_PATH } from "./journeys/journey-fixture.ts";
import { MemorizedInstance } from "./memory/memorized-instance.ts";
import { DETAIL as DETAIL_TEST } from "./tests/tests-fixture.ts";

const app = builtConsole();

describe("the code of the console is covered in full", () => {
  it("runs every line of the screen of the other entries in the browser: what the instance tells, and what it cannot", async () => {
    const listed = new ListedInstance();
    const configured = new ConfiguredInstance();
    const read = ["/api/knowledge/domains", "/api/campaigns", "/api/defects", "/api/configuration"];
    // The instance cannot tell where the entries stand, then it tells it: the domains, the campaigns, the defects and the configuration.
    let down = true;
    const api: Api = (request) => {
      if (down && read.includes(request.path)) return { status: 503, body: JSON.stringify({ code: "unavailable" }) };
      if (request.path === "/api/knowledge/domains") return { status: 200, body: JSON.stringify({ items: [] }) };
      return request.path === "/api/configuration" ? configured.api(request) : listed.api(request);
    };
    const [screen] = await app().measure(
      ["src/shell/more-page.tsx"],
      async (page) => {
        const refused = page.waitForResponse((response) => response.url().endsWith("/api/configuration") && response.status() === 503);
        await page.goto("http://console.test/#/more");
        await refused;
        assert.equal(await page.locator(".more-link small").count(), 0);
        down = false;
        await page.getByText("Aucun domaine cartographié").waitFor();
        await page.getByText(/campagnes? planifiées?$/).waitFor();
        await page.getByText(/anomalies? ouvertes?$/).waitFor();
        await page.locator(".more-link", { hasText: "Connaissances" }).locator("small").waitFor();
      },
      api,
    );
    assert.ok(screen!.lines.length > 0, "the module is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the screen of the blocks in the browser, from the menu, and narrows them to the words searched", async () => {
    const listed = new ListedInstance();
    // The instance cannot tell the blocks at first, then it tells them.
    let down = true;
    // A test to review proposes a block the catalogue does not hold yet.
    const queue = {
      tests: [
        {
          id: "t1",
          title: "Pay an order",
          status: "in_review",
          newBlocks: [{ application: "billing", name: "payOrder", title: "Pay", path: "apps/billing/blocks/pay.ts", reason: "None pays." }],
        },
      ],
      counts: { inReview: 1, setAside: 0, updates: 0 },
    };
    const api: Api = (request) => {
      if (request.path === "/api/reviews") return { status: 200, body: JSON.stringify(queue) };
      if (request.path !== "/api/blocks") return listed.api(request);
      return down ? { status: 503, body: JSON.stringify({ code: "unavailable" }) } : { status: 200, body: JSON.stringify(CATALOG) };
    };
    const [screen] = await app().measure(
      ["src/blocks/blocks-page.tsx"],
      async (page) => {
        await page.goto("http://console.test/#/agent");
        const refused = page.waitForResponse((response) => response.url().endsWith("/api/blocks") && response.status() === 503);
        await page.getByRole("link", { name: "Blocs" }).first().click();
        await page.waitForURL(/#\/blocks$/);
        await refused;
        down = false;
        await page.getByText("Request a quote").waitFor();
        await page
          .getByRole("navigation", { name: "Vues des blocs" })
          .getByRole("link", { name: /^À relire/ })
          .click();
        await page.getByText("proposé par l’agent").waitFor();
        await page.getByRole("link", { name: /^policy-management/ }).click();
        await page.waitForURL(/#\/blocks\?app=policy-management$/);
        await page.getByRole("searchbox", { name: "Filtrer les blocs…" }).fill("open");
        await page.getByRole("searchbox", { name: "Filtrer les blocs…" }).press("Enter");
        await page.waitForURL(/#\/blocks\?app=policy-management&q=open$/);
        await page.getByRole("link", { name: "Open a policy" }).click();
        await page.getByRole("dialog", { name: "Open a policy" }).waitFor();
        // On a phone the blocks read as cards, and the panel as a sheet: nothing overflows, every target takes a thumb.
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(await overflowOf(page), 0);
        await page.goto("http://console.test/#/blocks");
        await page.getByText("Request a quote").waitFor();
        assert.equal(await overflowOf(page), 0);
        assert.deepEqual(await tooSmallOf(page), []);
      },
      api,
    );
    assert.ok(screen!.lines.length > 0, "the module is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the screen of a journey in the browser: read again when refused, its addresses asked, and run again", async () => {
    const listed = new ListedInstance();
    // The catalogue of the tests gives the journey its title.
    listed.tests = [...listed.tests, { ...listed.tests[0]!, path: JOURNEY_PATH, title: "Quote to policy" }];
    // The instance cannot tell the journey at first, then it tells it; one address answers, the other cannot be asked.
    let down = true;
    const api: Api = (request) => {
      if (request.path === "/api/configuration/address-check") {
        const { address } = JSON.parse(request.body!) as { address: string };
        return address.endsWith(":3000")
          ? { status: 200, body: JSON.stringify({ state: "answers", url: address, status: 200 }) }
          : { status: 500, body: JSON.stringify({ code: "internal" }) };
      }
      if (request.path !== "/api/blocks/journey") return listed.api(request);
      return down ? { status: 503, body: JSON.stringify({ code: "unavailable" }) } : { status: 200, body: JSON.stringify(JOURNEY) };
    };
    const [screen] = await app().measure(
      ["src/journeys/journey-page.tsx"],
      async (page) => {
        const refused = page.waitForResponse((response) => response.url().includes("/api/blocks/journey") && response.status() === 503);
        await page.goto(`http://console.test/#/blocks/journey?path=${encodeURIComponent(JOURNEY_PATH)}`);
        await refused;
        down = false;
        await page.getByRole("button", { name: "Réessayer" }).click();
        await page.getByText("Accept a quote").waitFor();
        await page.getByRole("heading", { name: "Quote to policy" }).waitFor();
        await page.getByText("joignable", { exact: true }).waitFor();
        await page.getByText("injoignable", { exact: true }).waitFor();
        await page.getByText("bloqué", { exact: true }).waitFor();
        // Run again, the journey is read again once the launch ends.
        await page.getByRole("button", { name: "Exécuter" }).click();
        await page.getByText("Relance en cours").waitFor();
        const again = page.waitForResponse((response) => response.url().includes("/api/blocks/journey") && response.status() === 200);
        listed.launches = { last: { ...listed.launches.running!, endedAt: "2026-11-20T10:02:00.000Z", execution: "e1" } };
        await again;
        // A block is added in a panel over the journey.
        await page.getByRole("link", { name: "Ajouter un bloc" }).click();
        await page.getByRole("dialog", { name: "Ajouter un bloc au parcours" }).waitFor();
        await page.goto(`http://console.test/#/blocks/journey?path=${encodeURIComponent(JOURNEY_PATH)}`);
        // On a phone the chain reads in one column: nothing overflows, every target takes a thumb.
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(await overflowOf(page), 0);
        assert.deepEqual(await tooSmallOf(page), []);
      },
      api,
    );
    assert.ok(screen!.lines.length > 0, "the module is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the panel that adds a block to a journey in the browser: refused once, then asked of the agents", async () => {
    const listed = new ListedInstance();
    const openings: { request: string }[] = [];
    const api: Api = (request) => {
      if (request.path === "/api/blocks/journey") return { status: 200, body: JSON.stringify(JOURNEY) };
      if (request.path === "/api/blocks") return { status: 200, body: JSON.stringify(CATALOG) };
      if (request.path === "/api/sessions" && request.method === "POST") {
        openings.push(JSON.parse(request.body!) as { request: string });
        return openings.length === 1
          ? { status: 409, body: JSON.stringify({ code: "conflict", detail: "A design runs already." }) }
          : { status: 200, body: JSON.stringify({ id: "s-add" }) };
      }
      return listed.api(request);
    };
    const [panel] = await app().measure(
      ["src/journeys/journey-addition-panel.tsx"],
      async (page) => {
        await page.goto(`http://console.test/#/blocks/journey?path=${encodeURIComponent(JOURNEY_PATH)}`);
        await page.getByRole("link", { name: "Ajouter un bloc" }).click();
        const dialog = page.getByRole("dialog", { name: "Ajouter un bloc au parcours" });
        await dialog.getByText("déjà au rang 2").waitFor();
        // On a phone the panel takes the whole screen: nothing overflows, every target takes a thumb.
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(await overflowOf(page), 0);
        assert.deepEqual(await tooSmallOf(page), []);
        const submit = dialog.getByRole("button", { name: "Demander l’ajout" });
        assert.equal(await submit.isDisabled(), true);
        await dialog.getByRole("searchbox", { name: "Chercher un bloc" }).fill("nothing of the kind");
        await dialog.getByText("Aucun bloc ne correspond.").waitFor();
        await dialog.getByRole("searchbox", { name: "Chercher un bloc" }).fill("sign");
        await dialog.getByRole("radio", { name: /Sign in/ }).check();
        // The output of block 2 is offered after it, and taken back at the start, where only the test data is.
        await dialog.getByRole("combobox", { name: /email/ }).selectOption("2:quoteRequestId");
        await dialog.getByRole("combobox", { name: "Position" }).selectOption("0");
        await dialog.getByText("Cette source n’existe plus").waitFor();
        await dialog.getByRole("combobox", { name: /email/ }).selectOption(":customers.max");
        await dialog.getByRole("textbox", { name: "Vérification après le bloc" }).fill("The customer is signed in");
        await submit.click();
        await dialog.getByRole("alert").getByText("A design runs already.").waitFor();
        await submit.click();
        await page.waitForURL(/#\/agent\/sessions\/s-add$/);
        assert.match(openings[1]!.request, /add the block signIn \("Sign in"\) of apps\/customer-self-service\/blocks\/session\.ts, at the start/);
        assert.match(openings[1]!.request, /email ← the test data customers\.max/);
      },
      api,
    );
    assert.ok(panel!.lines.length > 0, "the module is in the build");
    assert.deepEqual(panel!.uncovered, []);
  });

  it("runs every line of the screen of the defects in the browser, from the menu, and moves a defect as the person asks", async () => {
    const instance = new ListedInstance();
    instance.defects = [...DEFECTS.items];
    // No test failed until the instance kept an execution.
    const executions = instance.executions;
    instance.executions = [];
    const [screen] = await app().measure(
      ["src/defects/defects-page.tsx"],
      async (page) => {
        await page.goto("http://console.test/#/agent");
        const latest = page.waitForResponse((response) => response.url().endsWith("/api/executions?limit=1"));
        await page.getByRole("link", { name: "Anomalies" }).first().click();
        await page.waitForURL(/#\/defects$/);
        await page.getByText("The premium shows 0").waitFor();
        await latest;
        instance.executions = executions;
        await page.getByRole("button", { name: "Marquer corrigée" }).click();
        await page.getByText("Aucune anomalie ouverte").waitFor();
        await page.getByRole("link", { name: /^Voir (le test échoué|les \d+ tests échoués)$/ }).waitFor();
        assert.deepEqual(instance.defects.find(({ id }) => id === "D-3")?.status, "fixed");
        // A move the instance refuses says why, and leaves the defect where it is.
        await page.getByRole("link", { name: /À rejouer/ }).click();
        instance.defectRefusal = "unknown_defect";
        await page.getByRole("button", { name: "Rouvrir" }).first().click();
        await page.getByText("L’instance ne garde plus cette anomalie.").waitFor();
        // A move made from a version another replaced says so, and the defects are read again.
        instance.defectRefusal = "stale_version";
        await page.getByRole("button", { name: "Rouvrir" }).first().click();
        await page.getByText("Quelqu’un d’autre a décidé entre-temps").waitFor();
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 0, "the module is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the screen of the memory in the browser, from the menu: adds an instruction and adjusts a lesson and what an agent noted", async () => {
    const instance = new MemorizedInstance();
    const [screen] = await app().measure(
      ["src/memory/memory-page.tsx"],
      async (page) => {
        await page.goto("http://console.test/#/agent");
        await page.getByRole("link", { name: "Mémoire" }).first().click();
        await page.waitForURL(/#\/memory$/);
        await page.getByText("Create the customers by the API, never by the screens.").waitFor();
        // An instruction of blanks is refused by the console, one the instance refuses says why, and one taken closes the panel.
        await page.getByRole("link", { name: "Ajouter une consigne" }).click();
        const panel = page.getByRole("dialog");
        await panel.getByLabel("Ce que les agents doivent retenir").fill("   ");
        await panel.getByRole("button", { name: "Enregistrer" }).click();
        await panel.getByText("Écrivez ce que les agents doivent retenir, en 600 caractères au plus.").waitFor();
        await panel.getByLabel("Ce que les agents doivent retenir").fill("Never test the risk report.");
        await panel.getByLabel("Tout").check();
        instance.refusal = "invalid_request";
        await panel.getByRole("button", { name: "Enregistrer" }).click();
        await panel.getByRole("alert").waitFor();
        await panel.getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByText("Never test the risk report.").waitFor();
        // A lesson is moved to the whole project; what an agent noted is set aside, and only that is sent.
        await page.getByRole("link", { name: "Ajuster « Create the customers by the API, never by the screens. »" }).click();
        await page.getByRole("dialog").getByLabel("Portée").selectOption("");
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Ajuster « The quote screens bear data-testid in quote-*. »" }).click();
        await page.getByRole("dialog").getByLabel("Active").uncheck();
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        // Words typed narrow the view to the lines that hold them, and keep it narrowed once a type is chosen.
        await page.getByLabel("Chercher").fill("risk");
        await page.waitForURL(/#\/memory\?q=risk$/);
        await page.getByText("Create the customers by the API, never by the screens.").waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Consignes" }).click();
        await page.waitForURL(/#\/memory\?type=instruction&q=risk$/);
        await page.getByLabel("Chercher").fill("");
        await page.waitForURL(/#\/memory\?type=instruction$/);
        await page.getByRole("link", { name: "Tous les types" }).click();
        await page.waitForURL(/#\/memory$/);
        // From a view narrowed to a type, a lesson is kept to an application, and the panel closes on that view.
        await page.getByRole("link", { name: "Consignes" }).click();
        await page.waitForURL(/#\/memory\?type=instruction$/);
        await page.getByRole("link", { name: "Ajuster « Never test the risk report. »" }).click();
        await page.getByRole("dialog").getByLabel("Portée").selectOption("customer-management");
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForURL(/#\/memory\?type=instruction$/);
        await page.getByRole("dialog").waitFor({ state: "detached" });
        // A line is set aside from its card: a refusal says why, and once taken the line leaves the view.
        instance.refusal = "invalid_request";
        await page.getByRole("button", { name: "Mettre de côté « Never test the risk report. »" }).click();
        await page.getByRole("alert").waitFor();
        await page.getByRole("button", { name: "Mettre de côté « Never test the risk report. »" }).click();
        await page.getByText("Never test the risk report.").waitFor({ state: "detached" });
        assert.deepEqual(instance.sent, [
          { text: "Never test the risk report.", target: "all", active: true },
          { id: "l1", change: { text: "Create the customers by the API, never by the screens.", application: null, target: "design", active: true } },
          { id: "m1", change: { text: "The quote screens bear data-testid in quote-*.", active: false } },
          { id: "l4", change: { text: "Never test the risk report.", application: "customer-management", target: "all", active: true } },
          { id: "l4", change: { active: false } },
        ]);
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 0, "the module is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the screen of the review in the browser, from the menu, and goes through its tests with J and K", async () => {
    const instance = new ReviewedInstance();
    const [screen, correct] = await app().measure(
      ["src/review/review-page.tsx", "src/review/review-correct.tsx"],
      async (page) => {
        await page.goto("http://console.test/#/agent");
        await page.getByRole("link", { name: "À relire" }).first().click();
        await page.waitForURL(/#\/review$/);
        await page.getByRole("heading", { name: "A quote expires after thirty days" }).waitFor();
        // J goes to the next test, K back; neither goes past the ends of the list.
        await page.keyboard.press("j");
        await page.waitForURL(new RegExp(`#/review\\?id=${POLICY.id}$`));
        await page.getByRole("heading", { name: "Edit the dates of a policy" }).waitFor();
        await page.keyboard.press("j");
        await page.keyboard.press("k");
        await page.getByRole("heading", { name: "A quote expires after thirty days" }).waitFor();
        await page.keyboard.press("k");
        // C asks for the correction of the test shown, in its panel: a starter begins what the person writes; refused, the
        // panel says why; taken, the session that corrects the test is followed.
        await page.keyboard.press("c");
        const correcting = page.getByRole("dialog");
        await correcting.getByRole("button", { name: "+ ajouter un cas limite" }).click();
        await page.keyboard.type("the quote is a day old.");
        assert.equal(await correcting.getByLabel("Consigne", { exact: true }).inputValue(), "Ajoute le cas limite où the quote is a day old.");
        instance.refusal = "review_refused";
        await correcting.getByRole("button", { name: "Envoyer au concepteur" }).click();
        await page.locator(".review-refusal").waitFor({ state: "attached" });
        await correcting.getByRole("button", { name: "Envoyer au concepteur" }).click();
        await page.waitForURL(/#\/agent\/sessions\/s9$/);
        await page.goBack();
        await page.goBack();
        assert.deepEqual(
          instance.corrections.map(({ instruction }) => instruction),
          ["Ajoute le cas limite où the quote is a day old."],
        );
        // A test no design gives any more says so on its card.
        instance.queue = { ...instance.queue, tests: [...instance.queue.tests, { ...POLICY, id: "44444444-4444-4444-8444-444444444444", title: "Gone" }] };
        await page.goto("http://console.test/#/review?id=44444444-4444-4444-8444-444444444444");
        await page.getByText("Aucun test écrit par les agents ne porte plus cet identifiant.").waitFor();
        // An empty view has no test to go through.
        await page.goto("http://console.test/#/review?view=updates");
        await page.getByText("Aucune mise à jour").waitFor();
        await page.keyboard.press("j");
        // V validates the test shown; the next one is shown, and the screen says where it went.
        await page.goto("http://console.test/#/review");
        await page.getByRole("heading", { name: "A quote expires after thirty days" }).waitFor();
        await page.keyboard.press("v");
        await page.getByText("Validé : le test est entré dans main, commité ; rien n’a été poussé.").waitFor();
        await page.getByRole("heading", { name: "Edit the dates of a policy" }).waitFor();
        // A test the branch had already is validated without a commit, from a view narrowed to the tests without remarks.
        instance.committed = false;
        const closing = { ...POLICY, id: "55555555-5555-4555-8555-555555555555", title: "Close a policy" };
        instance.queue = { ...instance.queue, tests: [...instance.queue.tests, closing] };
        instance.proposals.set(closing.id, { ...instance.proposals.get(POLICY.id)!, ...closing });
        await page.goto("http://console.test/#/review?remarks=without");
        await page.getByRole("link", { name: /Close a policy/ }).click();
        await page.getByRole("heading", { name: "Close a policy" }).waitFor();
        await page.keyboard.press("v");
        await page.getByText("Validé : main l’avait déjà tel que la conception l’a écrit.").waitFor();
        await page.waitForURL(new RegExp(`#/review\\?remarks=without&id=${POLICY.id}$`));
        // A decision the instance refuses says why, and leaves the test where it is.
        instance.refusal = "review_refused";
        await page.getByRole("button", { name: "Valider" }).click();
        await page.getByText("Ce test ne peut pas recevoir cette décision").waitFor();
        // A decision made from a version another replaced says so, and the test is read again rather than decided.
        instance.refusal = "stale_version";
        await page.getByRole("button", { name: "Valider" }).click();
        await page.getByText("Quelqu’un d’autre a décidé entre-temps").waitFor();
        // Set aside asks why in its panel: covered names the test that covers it.
        await page.getByRole("link", { name: "Écarter" }).click();
        await page.getByRole("dialog").getByLabel("Déjà couvert par un autre test").check();
        await page.getByRole("dialog").getByRole("button", { name: "Écarter ce test" }).click();
        await page.getByText("Choisissez un motif").waitFor();
        await page.getByRole("dialog").getByLabel("Le test qui le couvre déjà").fill("apps/policy-management/tests/x.spec.ts");
        await page.getByRole("dialog").getByLabel("Précision").fill("Same steps.");
        await page.getByRole("dialog").getByRole("button", { name: "Écarter ce test" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByText("Écarté : le test reste consultable dans « Écartés ».").waitFor();
        assert.deepEqual(instance.decisions, [
          { id: "11111111-1111-4111-8111-111111111111", decision: { status: "validated" }, version: 0 },
          { id: "55555555-5555-4555-8555-555555555555", decision: { status: "validated" }, version: 0 },
          {
            id: POLICY.id,
            decision: { status: "set_aside", reason: "covered", coveredBy: "apps/policy-management/tests/x.spec.ts", note: "Same steps." },
            version: 0,
          },
        ]);
        // V does nothing on a test set aside.
        await page.goto("http://console.test/#/review?view=set_aside");
        await page.getByText("Écarté : déjà couvert — apps/policy-management/tests/x.spec.ts · Same steps.").waitFor();
        await page.keyboard.press("v");
        assert.equal(instance.decisions.length, 3);
        // A test set aside goes back in review, once the instance takes it; a refusal says why.
        instance.refusal = "review_refused";
        await page.getByRole("button", { name: "Remettre en relecture" }).click();
        await page.locator(".review-refusal").waitFor();
        await page.getByRole("button", { name: "Remettre en relecture" }).click();
        await page.getByText("Remis en relecture : le test attend de nouveau votre décision dans « Nouveaux tests ».").waitFor();
        assert.deepEqual(instance.restored, [POLICY.id]);
        // A queue the instance no longer gives stays shown, with why.
        instance.unread = true;
        await page.getByRole("alert").waitFor();
      },
      instance.api,
    );
    for (const measured of [screen, correct]) {
      assert.ok(measured!.lines.length > 0, "the module is in the build");
      assert.deepEqual(measured!.uncovered, []);
    }
  });

  it("lets the review fit the width of a small phone: its list alone, then the test chosen under a link back to it", async () => {
    const instance = new ReviewedInstance();
    const page = await app().open(360, "#/review", instance.api);
    try {
      await page.getByRole("link", { name: /Edit the dates of a policy/ }).click();
      await page.getByRole("heading", { name: "Edit the dates of a policy" }).waitFor();
      assert.equal(await overflowOf(page), 0);
      assert.deepEqual(await tooSmallOf(page), []);
      await page.getByRole("link", { name: "2 tests", exact: true }).click();
      await page.getByRole("link", { name: /A quote expires after thirty days/ }).waitFor();
      assert.equal(await overflowOf(page), 0);
      assert.deepEqual(await tooSmallOf(page), []);
    } finally {
      await page.close();
    }
  });

  it("lets the screen of the tests, its long paths and its filter, fit the width of a small phone", async () => {
    const page = await app().open(360, "#/tests", new ListedInstance().api);
    try {
      await page.locator(".tests-nav-list .oq-row").first().waitFor();
      assert.equal(await overflowOf(page), 0);
    } finally {
      await page.close();
    }
  });

  it("runs every line of the card of a test when it is used in the browser, from the list of the tests, and leads to its latest result", async () => {
    const instance = new ListedInstance();
    const [screen, relaunch] = await app().measure(
      ["src/tests/test-page.tsx", "src/tests/use-relaunch.ts"],
      async (page) => {
        await page.goto("http://console.test/#/tests");
        // A test of the list opens its preview, which leads to its page.
        await page.getByRole("link", { name: /Display the detail of a policy/ }).click();
        await page.getByRole("link", { name: "Fiche", exact: true }).click();
        await page.waitForURL(/#\/tests\/view\?path=apps%2Fpolicy-management%2F/);
        await page.getByText("Open the policy of the customer", { exact: true }).waitFor();
        // A title saved closes its panel; a change the instance refuses keeps it open, with why.
        await page.getByRole("link", { name: "Modifier le titre" }).click();
        await page.getByRole("dialog").getByLabel("Titre", { exact: true }).fill("Show the detail of a policy");
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        instance.changeRefusal = "unknown_test";
        await page.getByRole("link", { name: "Modifier l’étape 1" }).click();
        await page.getByRole("dialog").getByLabel("Ce que fait l’étape").fill("Open the policy");
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByText("Le dépôt ne contient plus ce test").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
        instance.refusal = "launch_refused";
        await page.getByRole("button", { name: "Exécuter", exact: true }).click();
        await page.getByText("Les tests ne peuvent pas être lancés maintenant").waitFor();
        await page.getByRole("button", { name: "Exécuter", exact: true }).click();
        await page.getByText("Relance en cours").waitFor();
        instance.launches = { last: { ...instance.launches.running!, endedAt: "2026-11-20T10:02:00.000Z", execution: "e1" } };
        await page.getByRole("button", { name: "Exécuter", exact: true }).and(page.locator(":enabled")).waitFor();
        // The key R presses the button, but not while the person types in a panel nor with a modifier.
        instance.launches = {};
        await page.getByRole("link", { name: "Modifier le titre" }).click();
        await page.getByRole("dialog").getByLabel("Titre", { exact: true }).press("r");
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.keyboard.press("Shift+R");
        assert.equal(instance.launches.running, undefined);
        await page.keyboard.press("r");
        await page.getByText("Relance en cours").waitFor();
        instance.launches = {};
        // Without a configuration, the test runs again in the environment of the project.
        instance.unconfigured = true;
        await page.goto("http://console.test/#/tests");
        await page.goBack();
        await page.getByRole("button", { name: "Exécuter", exact: true }).waitFor();
        instance.unconfigured = false;
        // A test whose last run failed reports a defect, written from its failure; the defects then list it.
        const executions = instance.executions;
        const [latest] = executions;
        const reading = {
          qualification: "probable_regression",
          confidence: 0.7,
          sources: [{ kind: "history", reference: "passed before" }],
          text: "It passed before.",
        } as const;
        instance.executions = [{ ...latest!, results: [{ ...latest!.results[1]!, title: DETAIL_TEST.title, reading }] }, ...executions.slice(1)];
        // What to do is folded under the failure; the person confirms the reading of the agent in one press; then qualifies it otherwise, with why, once refused.
        await page.getByText("Que faire ?").click();
        await page.getByRole("button", { name: "Confirmer la lecture de l’agent" }).click();
        await page.getByText("Qualifié par la personne : Régression probable").waitFor();
        await page.getByRole("status").filter({ hasText: "Qualification enregistrée." }).waitFor();
        instance.qualificationRefusal = "qualification_refused";
        await page.getByLabel("Ou choisir la qualification").selectOption("missing_data");
        await page.getByLabel("Pourquoi (facultatif)").fill("No policy on that day.");
        await page.getByRole("button", { name: "Qualifier l’échec" }).click();
        await page.getByRole("status").filter({ hasText: "Cet échec ne peut pas être qualifié" }).waitFor();
        await page.getByRole("button", { name: "Qualifier l’échec" }).click();
        await page.getByText("Qualifié par la personne : Données absentes").waitFor();
        await page.getByLabel("Ou choisir la qualification").selectOption("flaky_test");
        await page.getByLabel("Pourquoi (facultatif)").fill(" ");
        await page.getByRole("button", { name: "Qualifier l’échec" }).click();
        await page.getByText("Qualifié par la personne : Test fragile").waitFor();
        assert.deepEqual(
          instance.executions[0]!.results[0]!.qualifications?.map(({ qualification, comment }) => [qualification, comment]),
          [
            ["probable_regression", undefined],
            ["missing_data", "No policy on that day."],
            ["flaky_test", undefined],
          ],
        );
        // The card reads the executions again at its pace, and shows the failure.
        await page.getByRole("link", { name: "Signaler l’anomalie" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Titre", { exact: true }).fill(" ");
        await dialog.getByRole("button", { name: "Créer l’anomalie" }).click();
        await dialog.getByText("Donnez un titre à l’anomalie.").waitFor();
        await dialog.getByLabel("Titre", { exact: true }).fill("The policy is refused");
        instance.defectRefusal = "invalid_request";
        await dialog.getByRole("button", { name: "Créer l’anomalie" }).click();
        await dialog.getByRole("alert").waitFor();
        await dialog.getByRole("button", { name: "Créer l’anomalie" }).click();
        await page.waitForURL(/#\/defects$/);
        assert.deepEqual(
          instance.defects.map(({ title, severity, test, execution }) => [title, severity, test.title, execution]),
          // The test was renamed earlier in this run.
          [["The policy is refused", "S2", "Show the detail of a policy", latest!.id]],
        );
        instance.executions = executions;
        await page.goBack();
        await page.getByRole("link", { name: /Voir le dernier résultat/ }).click();
        await page.waitForURL(/#\/executions\/result\?id=/);
      },
      instance.api,
    );
    for (const measured of [screen, relaunch]) {
      assert.ok(measured!.lines.length > 0, "the module is in the build");
      assert.deepEqual(measured!.uncovered, []);
    }
  });

  it("changes the title and a step of a test in a panel, the whole screen of a phone and a drawer on a wide one, and shows its code", async () => {
    const instance = new ListedInstance();
    const sources = ["src/tests/test-text-panel.tsx"];
    const measured = await app().measure(
      sources,
      async (page) => {
        await page.setViewportSize({ width: 390, height: 800 });
        await page.goto(`http://console.test/#/tests/view?path=${encodeURIComponent(DETAIL_TEST.path)}`);
        await page.getByText("Read its amounts", { exact: true }).waitFor();
        assert.equal(await overflowOf(page), 0, "the card fits a phone");
        assert.deepEqual(await tooSmallOf(page), [], "a finger reaches each action of the card");
        // The technical details of the test, its code among them, are folded until the person opens them.
        await page.getByText("Détails techniques").click();
        await page.getByText('await expect(page.getByText("CHF 1,200.00")).toBeVisible();').waitFor();
        // On a phone, the panel of the title takes the whole screen; Enter saves the title, and the panel closes on the card read again.
        await page.getByRole("link", { name: "Modifier le titre" }).click();
        const dialog = page.getByRole("dialog", { name: "Titre du test" });
        await settled(dialog);
        assert.deepEqual(await dialog.boundingBox(), { x: 0, y: 0, width: 390, height: 800 });
        assert.deepEqual(await tooSmallOf(page), [], "a finger reaches each action of the panel");
        const field = dialog.getByLabel("Titre", { exact: true });
        assert.equal(await field.inputValue(), DETAIL_TEST.title);
        await field.fill("Show the detail of a policy");
        await field.press("Enter");
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("heading", { name: "Show the detail of a policy" }).waitFor();
        // A step is changed without the number the list gives it: an empty text is refused, and so is a change the instance refuses, once.
        await page.getByRole("link", { name: "Modifier l’étape 2" }).click();
        const step = page.getByRole("dialog", { name: "Étape 2" });
        const text = step.getByLabel("Ce que fait l’étape");
        assert.equal(await text.inputValue(), "Read its amounts");
        await text.fill("  ");
        await step.getByRole("button", { name: "Enregistrer" }).click();
        await step.getByText("Écrivez un texte.").waitFor();
        await text.fill("x".repeat(301));
        await step.getByRole("button", { name: "Enregistrer" }).click();
        await step.getByText("Le texte dépasse 300 caractères.").waitFor();
        await text.fill("Read the amounts\nof the policy");
        assert.equal(await text.inputValue(), "Read the amounts of the policy", "a step is one line");
        instance.changeRefusal = "test_change_refused";
        await step.getByRole("button", { name: "Enregistrer" }).click();
        await step.getByText("Ce changement ne peut pas être écrit").waitFor();
        await step.getByRole("button", { name: "Enregistrer" }).click();
        await step.waitFor({ state: "detached" });
        await page.getByText("Read the amounts of the policy", { exact: true }).waitFor();
        // On a wide screen, the panel is a drawer that floats at the right, off the edges, which Cancel closes without a change.
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByRole("link", { name: "Modifier l’étape 1" }).click();
        const first = page.getByRole("dialog", { name: "Étape 1" });
        await settled(first);
        const drawer = (await first.boundingBox())!;
        assert.ok(drawer.x > 720 && drawer.x + drawer.width === 1432 && drawer.y === 8 && drawer.height === 884, `the drawer is at ${JSON.stringify(drawer)}`);
        await first.getByRole("link", { name: "Annuler" }).click();
        await first.waitFor({ state: "detached" });
        assert.deepEqual(instance.changes, [
          { path: DETAIL_TEST.path, title: DETAIL_TEST.title, change: { title: "Show the detail of a policy" } },
          { path: DETAIL_TEST.path, title: "Show the detail of a policy", change: { step: 2, text: "Read the amounts of the policy" } },
        ]);
      },
      instance.api,
    );
    for (const [rank, source] of sources.entries()) {
      assert.ok(measured[rank]!.lines.length > 0, `${source} is in the build`);
      assert.deepEqual(measured[rank]!.uncovered, [], source);
    }
  });

  it("runs every line of the screen of a trace when it is used in the browser, from the result of a test, over the whole window", async () => {
    const [screen] = await app().measure(
      ["src/executions/trace-page.tsx"],
      async (page) => {
        await page.goto(`http://console.test/#/executions/result?id=${EXECUTIONS[0]!.id}&path=${encodeURIComponent(DETAIL)}`);
        await page.getByRole("link", { name: "Ouvrir en grand", exact: true }).click();
        await page.waitForURL(/#\/executions\/trace\?id=/);
        await page.locator("iframe.trace-frame").waitFor();
        assert.equal(await page.locator(".shell-sidebar").count(), 0, "a trace has no menu");
        await page.getByRole("link", { name: "Contexte du test" }).click();
        await page.waitForURL(/context=shown/);
        await page.locator(".trace-context").waitFor();
        await page.getByRole("link", { name: "Contexte du test" }).click();
        await page.locator(".trace-context").waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Revenir au résultat" }).click();
        await page.getByRole("link", { name: "Ouvrir en grand", exact: true }).waitFor();
      },
      new ListedInstance().api,
    );
    assert.ok(screen!.lines.length > 0, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the pages of the campaigns when they are used in the browser: plan one, fix its tests, launch them, close it", async () => {
    const instance = new ListedInstance();
    // A defect keeps another campaign from passing: none of this one's.
    instance.defects = [{ ...DEFECTS.items[0]!, blocks: [{ id: "c1", name: "Recette 4.2" }] }];
    const [list, one] = await app().measure(
      ["src/campaigns/campaigns-page.tsx", "src/campaigns/campaign-page.tsx"],
      async (page) => {
        // The console speaks the language of the configuration it read first; the page of the campaigns then reads none.
        await page.goto("http://console.test/#/agent");
        await page.getByRole("heading", { name: "Que doivent tester les agents ?" }).waitFor();
        instance.unconfigured = true;
        instance.untested = true;
        await page.evaluate(() => (window.location.hash = "#/campaigns"));
        await page.getByRole("link", { name: /Recette 4\.2/ }).waitFor();
        instance.untested = false;
        // Once a campaign exists, another is planned in a panel the head of the page opens.
        await page.getByRole("link", { name: "Planifier une campagne" }).click();
        await page.getByRole("dialog", { name: "Planifier une campagne" }).waitFor();
        await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Recette 4.3");
        await page.getByRole("textbox", { name: "Environnement", exact: true }).fill("local");
        await page.getByText("En dire plus").click();
        await page.getByLabel("Version visée").fill("4.3");
        await page.getByLabel("Dernier jour").fill("2026-12-05");
        instance.refusal = "invalid_request";
        await page.getByRole("button", { name: "Planifier, puis choisir les tests" }).click();
        await page.getByRole("alert").waitFor();
        await page.getByRole("button", { name: "Planifier, puis choisir les tests" }).click();
        await page.waitForURL(/#\/campaigns\/view\?id=c2/);
        // Its tests are chosen among those of the repository, narrowed, then kept: once refused, then taken.
        await page.getByRole("searchbox", { name: "Filtrer par mots" }).fill("zzz");
        await page.getByText("Aucun test ne correspond à ces filtres.").waitFor();
        await page.getByRole("searchbox", { name: "Filtrer par mots" }).fill("");
        await page.getByRole("button", { name: /^Cocher (les \d+|le test) affichés?$/ }).click();
        await page.getByRole("checkbox", { name: /Display the detail of a policy/ }).uncheck();
        await page.getByRole("checkbox", { name: /Display the detail of a policy/ }).check();
        instance.refusal = "campaign_refused";
        await page.getByRole("button", { name: /^Enregistrer la sélection/ }).click();
        await page.getByText("La campagne refuse ce changement").waitFor();
        await page.getByRole("button", { name: /^Enregistrer la sélection/ }).click();
        await page.getByText("Sélection enregistrée.").waitFor();
        await page.getByRole("button", { name: "Figer les tests" }).click();
        await page.getByRole("button", { name: "Lancer les tests" }).click();
        await page.getByText(/Lancement en cours : 1 \/ \d+ tests finis/).waitFor();
        // The launch ends: the campaign is read again.
        instance.launches = { last: { ...instance.launches.running!, endedAt: "2026-11-20T10:02:00.000Z", execution: "e1" } };
        await page.getByRole("button", { name: "Clôturer", exact: true }).click();
        await page.getByRole("button", { name: "Annuler" }).click();
        await page.getByRole("button", { name: "Tout relancer" }).click();
        await page.getByText(/Lancement en cours : 1 \/ \d+ tests finis/).waitFor();
        instance.launches = {};
        await page.getByRole("button", { name: "Clôturer", exact: true }).click();
        instance.refusal = "campaign_refused";
        await page.getByRole("button", { name: "Clôturer la campagne" }).click();
        await page.getByText("La campagne refuse ce changement").waitFor();
        await page.getByRole("button", { name: "Clôturer", exact: true }).click();
        await page.getByRole("button", { name: "Clôturer la campagne" }).click();
        await page.locator(".campaign-said").getByText("Clôturée").waitFor();
        // Once the configuration is read again, the form offers the environments it declares.
        instance.unconfigured = false;
        await page.evaluate(() => (window.location.hash = "#/campaigns?panel=plan"));
        await page.locator('.campaign-plan select[name="environment"]').waitFor();
      },
      instance.api,
    );
    assert.ok(list!.lines.length > 0 && one!.lines.length > 0, "the pages are in the build");
    assert.deepEqual([list!.uncovered, one!.uncovered], [[], []]);
  });

  it("runs every line of the scheduled launches when they are used in the browser: schedule one, refused then taken, pause it, resume it, remove it", async () => {
    const instance = new ListedInstance();
    const [section] = await app().measure(
      ["src/campaigns/schedules-page.tsx"],
      async (page) => {
        await page.goto("http://console.test/#/campaigns");
        await page.getByText("Aucun lancement planifié").waitFor();
        // The form waits in a panel the head of the section opens, and closes once the launch is scheduled.
        await page.getByRole("link", { name: "Planifier un lancement" }).click();
        await page.getByRole("dialog", { name: "Planifier un lancement" }).waitFor();
        await page.getByRole("textbox", { name: "Nom du lancement" }).fill("Nuit");
        await page.locator('.schedule-plan select[name="day"]').selectOption("monday");
        instance.scheduleRefusal = "schedule_refused";
        await page.getByRole("button", { name: "Planifier", exact: true }).click();
        await page.getByText("La planification est refusée").waitFor();
        await page.getByRole("button", { name: "Planifier", exact: true }).click();
        await page.getByText("Le lundi à 03:00").waitFor();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Planifier un lancement" }).click();
        await page.getByRole("textbox", { name: "Nom du lancement" }).fill("Recette");
        await page.getByRole("radio", { name: /Campagne Recette 4\.2/ }).check();
        await page.getByRole("button", { name: "Planifier", exact: true }).click();
        await page.locator(".oq-row", { hasText: "Campagne Recette 4.2" }).waitFor();
        await page.getByRole("button", { name: "Mettre en pause" }).first().click();
        await page.getByRole("button", { name: "Reprendre" }).waitFor();
        await page.getByRole("button", { name: "Reprendre" }).click();
        await page.getByRole("button", { name: "Supprimer" }).first().click();
        await page.locator(".oq-row", { hasText: "Campagne Recette 4.2" }).waitFor({ state: "detached" });
        // The environment is typed while the configuration cannot be read.
        instance.unconfigured = true;
        await page.evaluate(() => (window.location.hash = "#/agent"));
        await page.evaluate(() => (window.location.hash = "#/campaigns?panel=schedule"));
        await page.locator('.schedule-plan input[name="environment"]').fill("");
        await page.getByRole("textbox", { name: "Nom du lancement" }).fill("Tout");
        await page.getByRole("button", { name: "Planifier", exact: true }).click();
        await page.getByText("Tous les jours à 03:00 · Tous les tests").waitFor();
      },
      instance.api,
    );
    assert.ok(section!.lines.length > 0, "the page is in the build");
    assert.deepEqual(section!.uncovered, []);
    assert.deepEqual(
      instance.schedules.map(({ name, timing, environment, campaign }) => [name, timing, environment, campaign]),
      [
        ["Tout", { time: "03:00" }, undefined, undefined],
        ["Nuit", { time: "03:00", day: "monday" }, "local", undefined],
      ],
    );
  });

  it("lets the screens of the campaigns fit the width of a small phone", async () => {
    for (const hash of ["#/campaigns", "#/campaigns/view?id=c1"]) {
      const page = await app().open(360, hash, new ListedInstance().api);
      try {
        await page.locator(".campaign-row, .campaign-result").first().waitFor();
        assert.equal(await overflowOf(page), 0, hash);
      } finally {
        await page.close();
      }
    }
  });

  it("shows a small phone no trace viewer, but the way back to the result and the link of the trace, within its width", async () => {
    const page = await app().open(360, `#/executions/trace?id=${EXECUTIONS[0]!.id}&path=${encodeURIComponent(DETAIL)}`, new ListedInstance().api);
    try {
      await page.getByRole("heading", { name: "La trace Playwright s’ouvre mieux sur un grand écran" }).waitFor();
      assert.equal(await page.locator("iframe.trace-frame").isVisible(), false);
      assert.equal(await page.locator(".trace-context").isVisible(), false);
      assert.equal(await overflowOf(page), 0);
      assert.deepEqual(await tooSmallOf(page), []);
    } finally {
      await page.close();
    }
  });

  it("gives the viewer and the context of the test the window under the bar, from a tablet", async () => {
    const page = await app().open(
      1280,
      `#/executions/trace?id=${EXECUTIONS[0]!.id}&path=${encodeURIComponent(DETAIL)}&context=shown`,
      new ListedInstance().api,
    );
    try {
      const frame = page.locator("iframe.trace-frame");
      await frame.waitFor();
      const [viewer, context, bar] = await Promise.all([
        frame.boundingBox(),
        page.locator(".trace-context").boundingBox(),
        page.locator(".trace-bar").boundingBox(),
      ]);
      // From a desktop the page is a sheet, 8 px within the window: the viewer and the context fill the sheet.
      const sheet = await page.locator(".shell-page").boundingBox();
      assert.ok(viewer !== null && context !== null && bar !== null && sheet !== null);
      assert.deepEqual([viewer.x, viewer.y, Math.round(viewer.x + viewer.width)], [0, bar.y + bar.height, Math.round(context.x)]);
      assert.equal(Math.round(context.x + context.width), Math.round(sheet.x + sheet.width));
      assert.equal(Math.round(viewer.y + viewer.height), Math.round(sheet.y + sheet.height));
      assert.equal(await page.locator(".trace-phone").isVisible(), false);
      assert.equal(await overflowOf(page), 0);
    } finally {
      await page.close();
    }
  });

  it("lets the card of a test, its tags, its steps, its versions and its executions, fit the width of a small phone", async () => {
    const instance = new ListedInstance();
    const since = "2026-11-19T10:00:05.000Z";
    instance.versions = [
      { path: DETAIL, title: "Policies › Display the detail of a policy with a long title", number: 12, digest: "d12", since, executions: 140 },
      {
        path: DETAIL,
        title: "Display the detail of a policy",
        number: 11,
        digest: "d11",
        commit: "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2",
        since,
        executions: 3,
      },
    ];
    const page = await app().open(360, `#/tests/view?path=${encodeURIComponent(DETAIL)}`, instance.api);
    try {
      await page.locator(".oq-steps-ruled").waitFor();
      await page.getByText("Version 12").waitFor();
      assert.equal(await overflowOf(page), 0);
    } finally {
      await page.close();
    }
  });

  it("runs every line of the screen of a result when it is used in the browser, shows the page at the step chosen, and keeps the run as a recording", async () => {
    const recorded = new ListedInstance();
    recorded.recordRefusal = "The trace of the run cannot be read.";
    const [screen] = await app().measure(
      ["src/executions/result-page.tsx"],
      async (page) => {
        await page.goto(`http://console.test/#/executions/result?id=${EXECUTIONS[0]!.id}&path=${encodeURIComponent(DETAIL)}`);
        await page.getByText("Échoue à l’étape 2 sur 2.").waitFor();
        // A step chosen in the list shows its page, and the address keeps it.
        await page.getByRole("link", { name: /Open the policy of the customer/ }).click();
        await page.waitForURL(/&step=1$/);
        await page.getByRole("img", { name: "Capture de l’étape 1" }).waitFor({ state: "attached" });
        // The arrows go from a step to the next, which takes the focus, and stay at the last and at the first.
        const entries = await page.evaluate(() => history.length);
        await page.keyboard.press("ArrowRight");
        await page.waitForURL(/&step=2$/);
        await page.locator(".test-step.on:focus", { hasText: "Read its amounts" }).waitFor();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowLeft");
        await page.waitForURL(/&step=1$/);
        await page.locator(".test-step.on:focus", { hasText: "Open the policy of the customer" }).waitFor();
        assert.equal(await page.evaluate(() => history.length), entries, "the steps gone through leave one entry of the history");
        // The run is kept as a recording, which opens; a refusal says why first.
        await page.getByRole("button", { name: "En partir comme d’un enregistrement" }).click();
        await page.getByRole("alert").getByText("The trace of the run cannot be read.").waitFor();
        await page.getByRole("button", { name: "En partir comme d’un enregistrement" }).click();
        await page.waitForURL(/#\/browser\?recording=r1$/);
      },
      recorded.api,
    );
    assert.ok(screen!.lines.length > 5, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("lets the screen of a result, its steps, its captures and its details, fit the width of a small phone", async () => {
    const page = await app().open(360, `#/executions/result?id=${EXECUTIONS[0]!.id}&path=${encodeURIComponent(DETAIL)}`, new ListedInstance().api);
    try {
      await page.locator(".test-step").first().waitFor();
      await page.getByText("Détails techniques").click();
      assert.equal(await overflowOf(page), 0);
      // The page at a step takes the whole width of the card.
      await page.goto(`${page.url()}&step=1`);
      const capture = await page.getByRole("img", { name: "Capture de l’étape 1" }).boundingBox();
      assert.ok(capture !== null && capture.width > 300, JSON.stringify(capture));
      assert.equal(await overflowOf(page), 0);
    } finally {
      await page.close();
    }
  });

  it("lets the executions, a card each, and the screen of one, fit the width of a small phone", async () => {
    const page = await app().open(360, "#/executions", new ListedInstance().api);
    try {
      await page.locator(".exec-card").first().waitFor();
      assert.equal(await overflowOf(page), 0);
      await page.goto(`http://console.test/#/executions/view?id=${EXECUTIONS[0]!.id}`);
      await page.locator(".exec-result-line:not(.exec-result-head)").first().waitFor();
      assert.equal(await overflowOf(page), 0);
    } finally {
      await page.close();
    }
  });

  it("shows what came of an execution at the right of its card on a wide screen, and under it on a phone", async () => {
    for (const [width, beside] of [
      [1280, true],
      [390, false],
    ] as const) {
      const page = await app().open(width, "#/executions", new ListedInstance().api);
      try {
        const card = page.locator(".exec-card", { has: page.locator(".exec-card-score") }).first();
        await card.waitFor();
        // Both boxes read at once, again until laid out, as the list may draw its cards anew while what it shows comes in.
        const boxesOf = (): Promise<DOMRect[]> =>
          card.evaluate((element) =>
            [".exec-card-head", ".exec-card-score"].map((part) => element.querySelector(part)!.getBoundingClientRect().toJSON() as DOMRect),
          );
        let boxes = await boxesOf();
        while (boxes.some(({ width }) => width === 0)) boxes = await boxesOf();
        const [what, result] = boxes as [DOMRect, DOMRect];
        assert.equal(result.x >= what.x + what.width && result.y < what.y + what.height, beside, `${width} ${JSON.stringify({ what, result })}`);
        assert.equal(await overflowOf(page), 0);
      } finally {
        await page.close();
      }
    }
  });

  it("runs every line of the screens of the executions when they are used in the browser, from a page to an execution and to a result", async () => {
    const instance = new ListedInstance();
    const [list, one, followed, polled] = await app().measure(
      ["src/executions/executions-page.tsx", "src/executions/execution-page.tsx", "src/executions/launch-page.tsx", "src/api/use-polled.ts"],
      async (page) => {
        // An execution the instance does not keep is said so, in the words of the console.
        await page.goto("http://console.test/#/executions/view?id=gone");
        await page.getByText("L’instance ne garde plus cette exécution.").waitFor();
        await page.goto("http://console.test/#/executions");
        const period = page.getByLabel("Période");
        await page.getByRole("link", { name: "Avec un échec" }).click();
        await page.waitForURL(/#\/executions\?outcome=failing$/);
        // A filter that is a link is in force once the page is drawn again from its address.
        await page.locator('a[aria-current="true"]', { hasText: "Avec un échec" }).waitFor();
        await period.selectOption("week");
        await page.waitForURL(/#\/executions\?outcome=failing&period=week$/);
        await page.getByRole("link", { name: /Plus anciennes/ }).click();
        await page.waitForURL(/#\/executions\?outcome=failing&period=week&before=older$/);
        await page.getByRole("link", { name: /Les plus récentes/ }).waitFor();
        await page.getByLabel("Origine").selectOption("manual");
        await page.waitForURL(/#\/executions\?outcome=failing&origin=manual&period=week$/);
        await page.getByLabel("Origine").selectOption("");
        await page.waitForURL(/#\/executions\?outcome=failing&period=week$/);
        // Choosing a filter opens its first page; the first choice of a list keeps every execution.
        await page.getByRole("link", { name: "Toutes", exact: true }).click();
        await page.waitForURL(/#\/executions\?period=week$/);
        await page.locator('a[aria-current="true"]', { hasText: "Toutes" }).waitFor();
        await period.selectOption("");
        await page.waitForURL(/#\/executions$/);
        await page.getByLabel(/^Campagne/).selectOption({ index: 1 });
        await page.waitForURL(/#\/executions\?campaign=/);
        await page.getByLabel(/^Campagne/).selectOption("");
        await page.getByLabel("Par page").selectOption("50");
        await page.waitForURL(/#\/executions\?size=50$/);
        await page.getByLabel("Par page").selectOption("");
        await page.waitForURL(/#\/executions$/);
        // Tests are launched as they are: a view, the applications ticked, an environment; once refused, then followed to the execution they kept.
        // Without a configuration, no environment is offered; once it is read, its environments are.
        instance.unconfigured = true;
        await page.getByRole("link", { name: "Lancer une exécution" }).click();
        await page.waitForURL(/#\/executions\/running$/);
        const launcher = page.locator(".launch-layout");
        await launcher
          .getByText("Aucun test à lancer")
          .or(launcher.getByRole("button", { name: /^Lancer/ }))
          .first()
          .waitFor();
        instance.unconfigured = false;
        await page.evaluate(() => (window.location.hash = "#/executions"));
        await page.getByRole("link", { name: "Lancer une exécution" }).click();
        await launcher.getByRole("radio").first().waitFor();
        await launcher.getByRole("checkbox").first().uncheck();
        await launcher.getByRole("checkbox").first().check();
        await launcher.getByRole("link", { name: /^En échec/ }).click();
        await page.waitForURL(/#\/executions\/running\?scope=failing$/);
        await launcher.getByRole("link", { name: /^Tous/ }).click();
        await page.waitForURL(/#\/executions\/running$/);
        await launcher.getByRole("radio").first().check();
        instance.refusal = "launch_refused";
        await launcher.getByRole("button", { name: /^Lancer (les \d+ tests|le test)$/ }).click();
        await launcher.getByRole("alert").waitFor();
        await launcher.getByRole("button", { name: /^Lancer (les \d+ tests|le test)$/ }).click();
        await page.getByText(/^depuis \d\d:\d\d/).waitFor();
        instance.launches = { last: { ...instance.launches.running!, endedAt: "2026-11-20T10:02:00.000Z", execution: EXECUTIONS[0]!.id } };
        await page.waitForURL(`**/#/executions/view?id=${EXECUTIONS[0]!.id}`);
        await page.goto("http://console.test/#/executions");
        // The launch that runs is followed to the execution it kept, which opens in its place.
        const running = { startedAt: "2026-11-20T09:01:00.000Z", environment: "local", paths: [DETAIL] };
        instance.launches = { running };
        await page.getByRole("link", { name: /En cours/ }).click();
        await page.getByText(/^depuis \d\d:\d\d/).waitFor();
        instance.launches = { last: { ...running, endedAt: "2026-11-20T09:02:00.000Z", execution: EXECUTIONS[0]!.id } };
        await page.waitForURL(`**/#/executions/view?id=${EXECUTIONS[0]!.id}`);
        await page.goto("http://console.test/#/executions");
        await page.locator(".exec-date").first().click();
        await page.waitForURL(/#\/executions\/view\?id=/);
        // A view shows its tests, and the address keeps it.
        await page.getByRole("link", { name: "Tous · 5" }).click();
        await page.waitForURL(/&view=all$/);
        await page.getByRole("link", { name: /Print a policy/ }).waitFor();
        // A search narrows them, and the address keeps it with the view.
        await page.getByRole("searchbox").fill("edit");
        await page.getByRole("searchbox").press("Enter");
        await page.waitForURL(/&view=all&q=edit$/);
        await page.getByRole("link", { name: /Edit a policy/ }).waitFor();
        // Its failures run again: a refusal is said, then the launch is followed to the execution it kept.
        instance.refusal = "launch_refused";
        await page.getByRole("button", { name: "Relancer l’échec" }).click();
        await page.getByText("Les tests ne peuvent pas être lancés maintenant").waitFor();
        await page.getByRole("button", { name: "Relancer l’échec" }).click();
        await page.getByText("Relance en cours").waitFor();
        assert.deepEqual(instance.launches.running!.paths, [DETAIL]);
        instance.launches = { last: { ...instance.launches.running!, endedAt: "2026-11-20T10:02:00.000Z", execution: EXECUTIONS[1]!.id } };
        await page.getByRole("link", { name: /Voir le résultat/ }).click();
        await page.waitForURL(`**/#/executions/view?id=${EXECUTIONS[1]!.id}`);
        await page.goBack();
        await page.getByRole("link", { name: /Policies › Edit a policy/ }).click();
        await page.waitForURL(/#\/executions\/result\?id=/);
      },
      instance.api,
    );
    for (const measured of [list, one, followed, polled]) {
      assert.ok(measured!.lines.length > 0, "the module is in the build");
      assert.deepEqual(measured!.uncovered, []);
    }
  });

  it("runs every line of the screen of the tests when it is used in the browser", async () => {
    const instance = new ListedInstance();
    const [screen] = await app().measure(
      ["src/tests/tests-page.tsx"],
      async (page) => {
        const search = page.getByRole("searchbox", { name: "Chercher un titre, un chemin ou un tag" });
        const grouping = page.getByRole("dialog").getByRole("combobox");
        // The filters stand in a panel: the words searched narrow the list, which keeps its level.
        await page.goto("http://console.test/#/tests?level=functional&panel=levels");
        await page.getByText("Display the detail of a policy").first().waitFor();
        await search.fill("  edit  ");
        await search.press("Enter");
        await page.waitForURL(/#\/tests\?level=functional&q=edit$/);
        // The search narrows the list: the test it does not match goes, the one it matches stays.
        await page.getByText("Display the detail of a policy").waitFor({ state: "detached" });
        await page.getByText("Compare the edit form of a policy").first().waitFor();
        // What failed last is a view of the tree away, and runs again from the head of the screen.
        const [latest] = EXECUTIONS;
        instance.executions = [{ ...latest!, results: [{ ...latest!.results[0]!, verdict: "failed" }] }];
        await page.goto("http://console.test/#/tests");
        await page
          .locator(".tests-nav-tree")
          .getByRole("link", { name: /^Échoués/ })
          .click();
        await page.waitForURL(/#\/tests\?outcome=failed$/);
        await page.locator(".tests-main .oq-outcome-icon-failed").first().waitFor();
        await page
          .getByRole("button", { name: /^Rejouer/ })
          .first()
          .waitFor();
        // The tests are grouped by domain, then by application again, which the address leaves out.
        await page.goto("http://console.test/#/tests?outcome=failed&panel=levels");
        await grouping.selectOption("domain");
        await page.waitForURL(/#\/tests\?outcome=failed&group=domain$/);
        await page.goto("http://console.test/#/tests?outcome=failed&group=domain&panel=levels");
        await grouping.selectOption("application");
        await page.waitForURL(/#\/tests\?outcome=failed$/);
        // Within an application, the tests are grouped by domain unless told otherwise, and the search keeps the application.
        await page.goto("http://console.test/#/tests?app=policy-management&panel=levels");
        await grouping.selectOption("application");
        await page.waitForURL(/#\/tests\?app=policy-management&group=application$/);
        await page.goto("http://console.test/#/tests?app=policy-management&group=application&panel=levels");
        await grouping.selectOption("domain");
        await page.waitForURL(/#\/tests\?app=policy-management$/);
        // Within a domain, by functionality.
        await page.goto("http://console.test/#/tests?app=policy-management&domain=policies&panel=levels");
        await grouping.selectOption("level");
        await page.waitForURL(/#\/tests\?app=policy-management&domain=policies&group=level$/);
        await page.goto("http://console.test/#/tests?app=policy-management&panel=levels");
        await search.fill("edit");
        await search.press("Enter");
        await page.waitForURL(/#\/tests\?app=policy-management&q=edit$/);
        // A test previewed runs again on its own, and the folder the tree chose as a whole.
        await page.goto(`http://console.test/#/tests?app=policy-management&test=${encodeURIComponent(DETAIL_TEST.path)}`);
        await page.getByRole("button", { name: "Exécuter le dossier" }).waitFor();
        await page.getByRole("button", { name: "Rejouer", exact: true }).waitFor();
        await page.goto("http://console.test/#/tests?outcome=failed");
        // Every test runs again from the head of the screen.
        await page.getByRole("button", { name: "Tout rejouer" }).click();
        await page.getByText("Relance en cours").first().waitFor();
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 10, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
  });

  it("runs every line of the screens of the knowledge when they are used in the browser", async () => {
    const instance = new DocumentedInstance();
    const [screen, pages, panels] = await app().measure(
      ["src/knowledge/knowledge-page.tsx", "src/configuration/use-item-pages.ts", "src/configuration/use-panel-controls.ts"],
      async (page) => {
        await page.goto("http://console.test/#/knowledge/manuals?document=quotes.md");
        await page.getByText("A quote is priced.").waitFor();
        await page.getByLabel("Fichiers Markdown").setInputFiles([{ name: "claims.md", mimeType: "text/markdown", buffer: Buffer.from("# Claims\n") }]);
        await page.getByRole("button", { name: "Déposer", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "1 document déposé" }).waitFor();
        await page.getByRole("link", { name: "Retirer claims.md" }).click();
        await page.getByRole("button", { name: "Retirer le document" }).click();
        await page.getByRole("status").filter({ hasText: "Document retiré." }).waitFor();
        await page.waitForURL(/#\/knowledge\/manuals$/);
        // A source is added, tested and saved alone, then followed under the identifier it is saved with.
        await page.goto("http://console.test/#/knowledge");
        // The knowledge is mapped again on demand: a session that maps it already says so.
        await page.getByRole("button", { name: "Tout cartographier à nouveau" }).click();
        await page.getByRole("status").filter({ hasText: "Une session cartographie déjà les connaissances" }).waitFor();
        await page.getByRole("link", { name: "Ajouter une connaissance" }).click();
        await page.getByRole("button", { name: "Ajouter la documentation d’une API" }).click();
        await page.getByLabel("Identifiant", { exact: true }).fill("pricing");
        await page.getByLabel("Adresse du contrat").fill("http://127.0.0.1:3001/pricing.json");
        await page.getByLabel("Pour", { exact: true }).selectOption("applications");
        const dialog = page.locator("dialog:not(.form-sheet)");
        await page.getByRole("link", { name: /^Modifier Sert à/ }).click();
        await dialog.getByLabel("Application", { exact: true }).selectOption("shop");
        await page.keyboard.press("Escape");
        await page.waitForURL(/#\/knowledge\?add=source$/);
        await page.getByRole("button", { name: "Tester la connexion" }).click();
        await page.getByRole("status").filter({ hasText: "Connexion réussie · 3 éléments trouvés." }).waitFor();
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForURL(/#\/knowledge\/pricing$/);
        // An attachment is added in a panel, which its removal closes, as dropping the change does; Escape closes the panel of another.
        await page.getByRole("button", { name: "Ajouter un rattachement" }).click();
        await page.waitForURL(/#\/knowledge\/pricing\?panel=attachment%3A1$/);
        await dialog.getByRole("button", { name: "Retirer ce rattachement" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("button", { name: "Ajouter un rattachement" }).click();
        await dialog.getByLabel("Application", { exact: true }).selectOption("shop");
        await dialog.getByRole("button", { name: "Annuler les modifications" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Modifier Sert à : Shop, tous les environnements" }).click();
        await dialog.getByLabel("Environnement", { exact: true }).waitFor();
        await page.keyboard.press("Escape");
        await page.waitForURL(/#\/knowledge\/pricing$/);
        // An attachment saved from its panel closes it.
        await page.getByRole("button", { name: "Ajouter un rattachement" }).click();
        await dialog.getByLabel("Application", { exact: true }).selectOption("shop");
        await dialog.getByLabel("Environnement", { exact: true }).selectOption("local");
        await dialog.getByRole("button", { name: "Enregistrer" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Modifier Sert à : Shop, local" }).waitFor();
        await page.getByLabel("Identifiant", { exact: true }).fill("prices");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForURL(/#\/knowledge\/prices$/);
        assert.deepEqual(
          instance.configured.saved.map(({ document }) => document.knowledge.at(-1)?.id),
          ["pricing", "pricing", "prices"],
        );
        // A source removed once the person confirmed it leads back to the knowledge.
        await page.getByRole("link", { name: "Retirer la source" }).click();
        await page.getByRole("button", { name: "Retirer la source" }).click();
        await page.waitForURL(/#\/knowledge$/);
        assert.equal(instance.configured.saved.at(-1)?.document.knowledge.length, 8);
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 10, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
    assert.deepEqual(pages!.uncovered, []);
    assert.deepEqual(panels!.uncovered, []);
  });

  it("criterion 3 — tests an address from the panel of an environment, the wait then what it found told, on a phone and on a wide screen", async () => {
    for (const width of [390, 1440]) {
      const page = await app().open(width, "#/applications/shop?panel=environment%3A0", new ConfiguredInstance().api);
      try {
        const dialog = page.getByRole("dialog", { name: "Environnement local" });
        await dialog.getByLabel("Adresse de l’interface").fill("http://127.0.0.1:1/");
        await dialog.getByRole("button", { name: "Tester http://127.0.0.1:1/" }).click();
        await dialog.getByRole("status").filter({ hasText: "La connexion est refusée" }).waitFor();
        assert.equal(await overflowOf(page), 0, `${width}`);
      } finally {
        await page.close();
      }
    }
  });

  it("invites to add an application under what the page is for on a phone, at the right of its title from a tablet", async () => {
    for (const [width, under] of [
      [390, true],
      [1280, false],
    ] as const) {
      const page = await app().open(width, "#/applications", new ConfiguredInstance().api);
      try {
        const add = (await page.getByRole("link", { name: "Ajouter une application" }).boundingBox())!;
        const hint = (await page.locator(".page-hint").boundingBox())!;
        const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
        assert.equal(add.y >= hint.y + hint.height, under, `${width} ${JSON.stringify({ add, hint })}`);
        assert.equal(add.x > title.x + title.width && add.y < hint.y, !under, `${width} ${JSON.stringify({ add, title })}`);
        assert.ok(add.height >= 44, `${width} ${add.height}`);
        assert.equal(await overflowOf(page), 0, `${width}`);
      } finally {
        await page.close();
      }
    }
  });

  it("runs every line of the screens of the applications when they are used in the browser", async () => {
    const instance = new ConfiguredInstance();
    const [screen, panel, panels, accountsTest] = await app().measure(
      ["src/applications/applications-page.tsx", "src/ui/side-panel.tsx", "src/configuration/use-panel-controls.ts", "src/configuration/accounts-test.tsx"],
      async (page) => {
        // A panel of an application opened with its sheet comes above it, and Escape closes the panel alone.
        await page.goto("http://console.test/#/applications");
        await page.getByRole("link", { name: "Ajouter une application" }).waitFor();
        await page.goto("http://console.test/#/applications/shop?panel=environment%3A0");
        await page.getByRole("dialog", { name: "Environnement local" }).getByLabel("Nom", { exact: true }).click();
        await page.keyboard.press("Escape");
        await page.waitForURL(/#\/applications\/shop$/);
        await page.getByRole("dialog", { name: "Shop" }).waitFor();
        // The accounts of an application are tested at once: their variables, and the address of each environment.
        await page.getByRole("button", { name: "Tester les comptes" }).click();
        await page.getByRole("status").filter({ hasText: "clerk identifiant manquant, mot de passe manquant" }).waitFor();
        await page.getByRole("status").filter({ hasText: "local Répond (200)." }).waitFor();
        await page.goto("http://console.test/#/applications");
        // An application is added in a sheet of its own and saved alone, followed under the identifier it is saved with, then removed.
        await page.getByRole("link", { name: "Ajouter une application" }).click();
        // The identifier of an application added follows its name.
        await page.getByLabel("Nom", { exact: true }).first().fill("Back office");
        await page.getByLabel("Ce qu’elle expose").selectOption("web");
        // An environment is added in a panel, which its removal closes; Escape closes the panel of another.
        const dialog = page.locator("dialog:not(.application-sheet)");
        await page.getByRole("button", { name: "Ajouter un environnement" }).click();
        await page.waitForURL(/#\/applications\?add=application&panel=environment%3A1$/);
        await dialog.getByRole("button", { name: "Retirer cet environnement" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Modifier Environnement 1" }).click();
        await dialog.getByLabel("Nom", { exact: true }).waitFor();
        await page.keyboard.press("Escape");
        await page.waitForURL(/#\/applications\?add=application$/);
        await dialog.waitFor({ state: "detached" });
        // A panel at the centre, as the palette is, gives its field the focus.
        await page.evaluate(() => (window.location.hash = "#/applications?add=application&find=open"));
        await page.getByRole("dialog", { name: "Rechercher ou demander" }).getByRole("searchbox").waitFor();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForURL(/#\/applications\/back-office$/);
        // A test account added and then dropped closes its panel; one saved from its panel closes it too.
        await page.getByRole("button", { name: "Ajouter un compte" }).click();
        await dialog.getByLabel("Nom du compte").fill("tester");
        await dialog.getByRole("button", { name: "Annuler les modifications" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("button", { name: "Ajouter un compte" }).click();
        await dialog.getByLabel("Nom du compte").fill("tester");
        await dialog.getByRole("button", { name: "Enregistrer" }).click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("link", { name: "Modifier tester" }).waitFor();
        // The identifier of an application in force is set under « Avancé ».
        await page.getByText("Avancé", { exact: true }).first().click();
        await page.getByLabel("Identifiant", { exact: true }).fill("office");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.waitForURL(/#\/applications\/office$/);
        assert.deepEqual(
          instance.saved.slice(-3).map(({ document }) => document.applications.at(-1)?.id),
          ["back-office", "back-office", "office"],
        );
        await page.getByRole("link", { name: "Retirer l’application" }).click();
        await page.getByRole("button", { name: "Retirer l’application" }).click();
        await page.waitForURL(/#\/applications$/);
        assert.equal(instance.saved.at(-1)?.document.applications.length, 1);
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 10, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
    assert.deepEqual(panel!.uncovered, []);
    assert.deepEqual(panels!.uncovered, []);
    assert.deepEqual(accountsTest!.uncovered, []);
  });

  it("runs every line of the screen of the configuration when it is used in the browser", async () => {
    const instance = new ConfiguredInstance();
    const [screen, editor, fold] = await app().measure(
      ["src/configuration/configuration-page.tsx", "src/configuration/use-configuration-editor.ts", "src/configuration/use-model-fold.ts"],
      async (page) => {
        await page.goto("http://console.test/#/configuration");
        await page.getByRole("navigation", { name: "Parties des réglages" }).waitFor();
        // The head of the screen leads to a part, which comes into sight.
        await page.getByRole("link", { name: "Dépôt de tests" }).click();
        await page.waitForURL(/#\/configuration\?part=repository$/);
        await page.waitForFunction(() => document.getElementById("config-repository")!.getBoundingClientRect().top < window.innerHeight / 2);
        // The test repository is read again into the instance, which tells what it brought.
        await page.getByRole("button", { name: "Relire le dépôt de tests" }).click();
        await page.getByRole("status").filter({ hasText: "Dépôt de tests relu" }).waitFor();
        // The settings of an expert open under the buttons of the card of the model: a model for each role, then what an expert tunes.
        await page.getByRole("button", { name: "Un modèle par rôle…" }).click();
        await page.locator("#config-model-roles").waitFor();
        await page.getByRole("button", { name: "Réglages avancés…" }).click();
        await page.getByLabel("Attente d’une réponse, en secondes").fill("90");
        await page.getByRole("button", { name: "Tester la connexion" }).last().click();
        await page.getByRole("status").filter({ hasText: "Choisissez un modèle dans la liste" }).waitFor();
        await page.getByLabel("Autre serveur (adresse à saisir)").check();
        await page.getByLabel("Compte GitHub de cette machine (Copilot)").check();
        await page.getByRole("button", { name: "Réglages avancés…" }).click();
        await page.getByLabel(/^Autonome/).check();
        await page.getByLabel("Entre applications").check();
        await page.getByRole("button", { name: "Annuler les modifications" }).click();
        // Once dropped, nothing waits to be saved: the button waits too.
        await page.locator("button:disabled", { hasText: "Enregistrer" }).waitFor();
        await page.getByLabel("Modèle", { exact: true }).fill("saved-model");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("status").filter({ hasText: "Révision 3 enregistrée" }).waitFor();
        // A change saved writes no file: the file is written, or taken, when the person asks for it, under the history folded.
        await page.getByRole("heading", { name: "Historique et copies des réglages" }).click();
        await page.getByRole("button", { name: "Écrire oqas.json" }).click();
        await page.getByText("oqas.json contient la révision en vigueur.").waitFor();
        await page.getByLabel("Modèle", { exact: true }).fill("kept-model");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("status").filter({ hasText: "Révision 4 enregistrée" }).waitFor();
        await page.getByRole("button", { name: "Prendre oqas.json" }).click();
        await page.getByRole("status").filter({ hasText: "Révision 5 enregistrée" }).waitFor();
        // What the team asks of an agent is written in its panel, which closes once it is saved.
        await page.getByRole("link", { name: "Modifier Rédacteur d’un test" }).click();
        await page.getByRole("dialog").getByLabel("Consignes de l’équipe").fill("Say policy.");
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByRole("status").filter({ hasText: "Révision 6 enregistrée" }).waitFor();
        // The whole prompt of an agent is replaced from a copy of its own, saved though it leaves a variable out, then given back.
        await page.getByRole("link", { name: "Modifier Rédacteur d’un test" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Remplacer tout le prompt" }).click();
        await page.getByRole("dialog").getByLabel("Prompt de l’équipe").fill("Write with {{run_tool}}.");
        await page.getByRole("dialog").getByRole("status").filter({ hasText: "Il manque {{propose_tool}}" }).waitFor();
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("status").filter({ hasText: "Révision 7 enregistrée" }).waitFor();
        assert.deepEqual(instance.saved.at(-1)?.document.agents?.writer?.prompt, { text: "Write with {{run_tool}}.", basedOn: "b".repeat(64) });
        await page.getByRole("link", { name: "Modifier Rédacteur d’un test" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Revenir au prompt par défaut" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("status").filter({ hasText: "Révision 8 enregistrée" }).waitFor();
        assert.equal(instance.saved.at(-1)?.document.agents?.writer?.prompt, undefined);
        // A value typed is saved alone, out of the configuration, which does not change.
        await page.getByLabel("Clé", { exact: true }).fill("typed-key");
        await page.getByRole("button", { name: "Tester la connexion" }).last().click();
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await page.getByRole("status").filter({ hasText: "Les valeurs tapées sont enregistrées sur cet ordinateur." }).waitFor();
        assert.equal(instance.values.get("MODEL_KEY"), "typed-key");
        assert.equal(instance.revisions[0]?.number, 8, "the configuration did not change");
        // An instance with no configuration yet is set up step by step, then its repository prepared.
        instance.view = { file: "missing" };
        instance.revisions = [];
        instance.fileChanged = false;
        // An instance that cannot give the prompts of the agents, nor the rules of the charter, leaves them unread.
        instance.prompts = undefined;
        instance.rules = undefined;
        await page.goto("http://console.test/#/agent");
        // The screen of the configuration is left, and its draft with it, before it opens again.
        await page.getByRole("navigation", { name: "Parties des réglages" }).waitFor({ state: "detached" });
        await page.goto("http://console.test/#/configuration");
        await page.getByRole("button", { name: "Commencer" }).click();
        for (const step of ["Vos applications", "Ce que les agents peuvent lire", "Le modèle"]) {
          await page.getByRole("heading", { name: step }).waitFor();
          if (step === "Vos applications") {
            // An address is tested as it is typed; changing it clears what the test found.
            await page.getByLabel("Adresse de l’interface").first().fill("http://shop.test/");
            await page.getByRole("button", { name: "Tester http://shop.test/" }).click();
            await page.getByRole("status").filter({ hasText: "Répond (200)." }).waitFor();
            await page.getByLabel("Adresse de l’interface").first().fill("http://shop.test/home");
            await page.getByRole("status").filter({ hasText: "Répond (200)." }).waitFor({ state: "detached" });
          }
          if (step === "Ce que les agents peuvent lire") {
            // A source is tested as it is drafted.
            await page.getByRole("button", { name: "Ajouter la documentation d’une API" }).click();
            await page.getByRole("button", { name: "Tester la connexion" }).click();
            await page.getByRole("status").filter({ hasText: "Connexion réussie · 3 éléments trouvés." }).waitFor();
          }
          await page.getByRole("button", { name: "Suivant" }).click();
        }
        await page.getByText("Ce dossier deviendra un dépôt git").waitFor();
        // A step left is found again as it was.
        await page.getByRole("button", { name: "Retour" }).click();
        await page.getByRole("heading", { name: "Le modèle" }).waitFor();
        await page.getByRole("button", { name: "Suivant" }).click();
        await page.getByRole("button", { name: "Créer le projet" }).click();
        await page.getByText("Le projet est prêt").waitFor();
        assert.equal(instance.saved.at(-1)?.document.language, "fr", "the configuration speaks the language it was set up in");
      },
      instance.api,
    );
    assert.ok(screen!.lines.length > 10, "the screen is in the build");
    assert.deepEqual(screen!.uncovered, []);
    assert.deepEqual(editor!.uncovered, []);
    assert.deepEqual(fold!.uncovered, []);
  });
});
