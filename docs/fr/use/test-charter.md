# Charte de tests

[English](../../en/use/test-charter.md) · **Français**

La charte de tests est la liste des règles que suit chaque test généré. Le concepteur de tests écrit des tests Playwright en la respectant, et le relecteur les vérifie au regard des mêmes règles : comment un test localise les éléments, attend, vérifie, prépare ses données, rend compte de ses étapes et où il se range. La charte est livrée avec `@open-qa-stack/harness` et évolue avec sa version : les tests que propose un agent ne dépendent donc pas de ce que le modèle sait, ou croit savoir, de Playwright.

Chaque règle a :

- un identifiant stable, comme `PW-WAIT-01` ;
- un énoncé ;
- une justification tirée de la documentation de Playwright ;
- un exemple conforme.

Le relecteur cite l'identifiant de chaque règle qu'un test enfreint. Un identifiant n'est jamais réattribué à une autre règle. La liste complète se trouve plus bas, dans [Règles](#règles).

## Ajuster la charte

La clé `charter` de `oqas.json` (voir [le fichier de configuration](configuration.md#charte)) désactive des règles par défaut et ajoute vos propres règles, chacune avec un motif :

```json
{
  "charter": {
    "disable": [{ "rule": "PW-SHOT-01", "reason": "Screenshots are taken by the reporter." }],
    "add": [{ "id": "TEAM-TAG-01", "statement": "Tag every test with its domain, such as @policies.", "reason": "The nightly run selects tests by domain." }]
  }
}
```

- Les règles ajoutées viennent après celles par défaut, dans l'ordre du fichier. Leur motif est donné aux agents comme justification.
- Désactiver un identifiant qui ne nomme aucune règle par défaut est une erreur de configuration (`unknown-charter-rule`).
- Ajouter un identifiant qu'une règle par défaut porte déjà en est une aussi (`duplicate`).
- Chaque erreur pointe vers la clé fautive, comme `/charter/disable/0/rule`.

## Instructions

Trois fonctions transforment la charte en ce qui est dit aux agents :

```ts
const charter = resolveCharter(config.charter);
if (!charter.ok) throw new Error(charter.errors.map((e) => `${e.path}: ${e.message}`).join("\n"));
const said = writerCharter(charter.rules, config.repository);
```

- `resolveCharter(config.charter)` applique les modifications et renvoie les règles à suivre, ou les erreurs.
- `writerCharter(rules, config.repository)` et `reviewerCharter(rules, config.repository)` écrivent ce que les instructions système de chaque agent disent de la charte. Ce texte vient après le prompt de l'agent, que contient le paquet des agents.

Les trois sont pures : elles ne lisent aucun fichier et n'appellent ni modèle ni réseau.

### Ce que reçoit le relecteur

Le relecteur est l'agent qui relit la qualité du code d'un test passé. Il reçoit, dans l'ordre :

1. ce qu'il relit et ce que le plan a fixé ;
2. comment il rend compte, avec `report_quality`, et pour chaque constat s'il concerne le test ou son plan ;
3. chaque règle par son identifiant, avec sa justification et son exemple ;
4. les dossiers de l'organisation du dépôt.

Savoir si un test fait ce que dit son plan n'est pas son affaire : un autre agent le relit, sans la charte.

### Ce que reçoit le rédacteur

Le rédacteur est l'agent qui écrit le test d'un scénario d'un plan accepté, à partir de sa fiche. Il reçoit, dans l'ordre :

1. Comment il travaille avec le harnais :
   - son test est vérifié au regard du plan et de la charte, puis lancé ;
   - un refus dit quoi corriger ;
   - chaque résultat de ses outils de lancement et de clôture nomme l'appel suivant ;
   - un avertissement dit ce qu'un autre agent a trouvé dans le test, et les trois façons dont il peut réparer un constat ;
   - `playwright_read` donne la référence de Playwright dans la version installée ;
   - le plan est fixé, et il ne regarde un écran ou une source que quand la fiche ne suffit pas.
2. Sa méthode, quatre étapes qui disent chacune quand elles sont terminées : écrire le fichier à partir du squelette ; le lancer ; après un run en échec, réparer un localisateur, une attente ou la forme d'une assertion ; clore le scénario.
3. Trois choses qu'il fait toujours : recopier les lignes de code et les localisateurs de la fiche ; vérifier avec `await expect(locator)` ; ne saisir que des valeurs des données de la fiche.
4. Trois choses qu'il ne fait jamais : changer un texte attendu, ou affaiblir, inverser ou sauter une assertion, pour faire passer un test ; écrire un hôte ou un identifiant de connexion ; localiser par CSS, XPath ou position, ou attendre un temps fixe.
5. Chaque règle en une ligne, son identifiant et son énoncé.
6. Le dossier des tests.

L'exemple d'une règle accompagne chaque constat qui la cite.

L'agent qui planifie les tests a ses propres instructions, qui ne contiennent aucune règle de la charte : voir [le concepteur](../agents/designer.md) de `@open-qa-stack/agents`.

## Vérifier un test proposé

Avant qu'un test proposé ne soit écrit dans le dépôt de tests, `CharterCheck` le vérifie avec le compilateur TypeScript et le linter au regard de la charte, sans réseau et sans le lancer. Il renvoie les constats, par ligne et colonne, pour que l'agent corrige son test :

```ts
const check: TestCheck = new CharterCheck({ repository: "/path/to/tests", rules: charter.rules });
const findings = await check.check({ path: "apps/policies/renew-policy.spec.ts", content });
if (findings.length > 0) {
  // rendre les constats à l'agent, par exemple "PW-WAIT-01 at 12:9: Unexpected use of page.waitForTimeout()."
}
```

Il y a deux sortes de constats :

- un constat `compiler` porte le code de l'erreur TypeScript, comme `TS2322`, ou `syntax` quand le fichier ne se lit pas ;
- un constat `charter` porte l'identifiant de la règle qu'il enfreint, comme `PW-WAIT-01`, et l'exemple de cette règle quand elle en a un.

Aucun constat signifie que le test peut être écrit. La vérification filtre ; la relecture de la branche décide toujours.

`TestCheck`, `ProposedTest` et `TestFinding` sont des types de `@open-qa-stack/domain` : un rôle ne dépend ainsi de la vérification qu'à travers le domaine.

### Comment se déroule la vérification

- Le test est copié dans un dossier temporaire qui voit les fichiers du dépôt et ses paquets installés. Le dépôt de tests doit donc avoir ses dépendances installées, `@playwright/test` en premier.
- Un import relatif se résout par rapport au dépôt, comme si le test était déjà en place.
- Le compilateur tourne en mode strict, avec la résolution de modules d'un bundler et des imports qui finissent par `.ts`, quelle que soit la configuration TypeScript du dépôt.
- Un chemin absolu, qui sort du dépôt, entre dans `node_modules` ou ne finit pas par `.ts` est refusé avec une `RangeError`.

### Ce que vérifie le linter

Le linter est oxlint, avec son mode qui tient compte des types et les règles de `eslint-plugin-playwright`.

- Une règle désactivée dans la configuration coupe ses contrôles.
- Une règle ajoutée par la configuration n'est pas vérifiée.

Le tableau ci-dessous, généré par `pnpm charter:doc`, dit comment chaque règle de la charte par défaut est vérifiée. Il est généré en anglais.

<!-- controls:start -->

| Rule | Lint rules | What is checked |
|---|---|---|
| PW-LOC-01 | `playwright/prefer-native-locators`, `playwright/no-get-by-title` | Flags a locator that a getBy method replaces, and getByTitle. Whether getByRole came first is left to review. |
| PW-LOC-02 | `playwright/no-raw-locators`, `playwright/no-element-handle`, `playwright/no-nth-methods` | Flags CSS and XPath locators but the whole page, body, that a visual test compares; element handles; and first, last and nth. |
| PW-ASSERT-01 | `playwright/expect-expect`, `playwright/prefer-web-first-assertions`, `playwright/missing-playwright-await` | Flags a test without assertion, an assertion on a value read once from the page, and an assertion that is not awaited. |
| PW-KEEP-01 | `playwright/no-skipped-test`, `playwright/no-focused-test`, `playwright/no-conditional-expect`, `playwright/no-conditional-in-test`, `playwright/no-force-option`, `no-restricted-properties` | Flags skipped and focused tests, test.fixme, test.fail, expect.soft, a condition in a test or around an assertion, and the force option of an action. |
| PW-WAIT-01 | `playwright/no-wait-for-timeout`, `playwright/no-wait-for-selector`, `no-restricted-globals` | Flags page.waitForTimeout, page.waitForSelector, setTimeout and setInterval. |
| PW-ISO-01 | `playwright/no-export` | Flags an export from a test file, which another test could import. Shared state, order and serial mode are left to review. |
| PW-DATA-01 | none | Not checked: how a test prepares and removes its data is left to review. |
| PW-STEP-01 | none | Not checked: which actions are business actions is left to review. |
| PW-SHOT-01 | none | Not checked: no lint rule ties a screenshot to the end of a step. |
| PW-ENV-01 | none | Not checked: no lint rule knows the addresses of the environments. |
| PW-FACT-01 | none | Not checked: whether a value comes from the sources or the screens is left to review. |
| PW-ORG-01 | none | Not checked: the path of a test is chosen before it is checked. |

<!-- controls:end -->

## Règles

La liste ci-dessous est générée à partir de la charte par `pnpm charter:doc`, en anglais.

<!-- rules:start -->

### PW-LOC-01

Locate elements by role, label, placeholder, text or test id: getByRole first, then getByLabel, getByPlaceholder for a field with neither a name nor a label, getByText or getByTestId.

Why: These locators follow what the user perceives and survive changes to markup and styling. See the [Playwright documentation](https://playwright.dev/docs/locators).

```ts
await page.getByRole("button", { name: "Save" }).click();
```

### PW-LOC-02

Never locate an element by a CSS class, an XPath expression or its position in the page structure.

Why: Selectors tied to the structure of the page break whenever its markup changes, without any change for the user. See the [Playwright documentation](https://playwright.dev/docs/other-locators).

```ts
await page.getByTestId("policy-summary").getByRole("link", { name: "Details" }).click();
```

### PW-ASSERT-01

Assert with web-first assertions on a locator, await expect(locator), never on a value read once from the page.

Why: Web-first assertions retry until the condition holds or the timeout expires, so they wait for the application instead of racing it. See the [Playwright documentation](https://playwright.dev/docs/best-practices#use-web-first-assertions).

```ts
await expect(page.getByRole("status")).toHaveText("Policy saved");
```

### PW-KEEP-01

Never neutralise a test: no skip, fixme, expected failure, focused test, soft assertion, condition around an assertion, nor forced action.

Why: A test that cannot fail verifies nothing; a failing test is reported, not silenced. See the [Playwright documentation](https://playwright.dev/docs/test-annotations).

```ts
await page.getByRole("button", { name: "Renew" }).click();
await expect(page.getByRole("status")).toHaveText("Policy renewed");
```

### PW-WAIT-01

Never wait for a fixed time: no page.waitForTimeout, no timer.

Why: Tests that wait for a fixed time are inherently flaky; locators and assertions already wait for the page. See the [Playwright documentation](https://playwright.dev/docs/api/class-page#page-wait-for-timeout).

```ts
await expect(page.getByRole("table", { name: "Policies" })).toBeVisible();
```

### PW-ISO-01

Make every test independent: no state shared with another test, no reliance on the order of tests, no serial mode, and never call a test from another; share steps through exported functions or fixtures.

Why: Isolated tests can run alone, in any order and in parallel, and a failure points at one test instead of a chain. See the [Playwright documentation](https://playwright.dev/docs/best-practices#make-tests-as-isolated-as-possible).

```ts
test("renews a policy", async ({ page, policy }) => {
  await openPolicy(page, policy.id);
});
```

### PW-DATA-01

Prepare the data a test needs through the API or a fixture, never through the screens of another feature, and remove it once the test is over.

Why: Preparing data through the API is fast and reliable, and a fixture that cleans up after itself leaves nothing for the next test to trip on. See the [Playwright documentation](https://playwright.dev/docs/api-testing#establish-preconditions).

```ts
const test = base.extend<{ customer: Customer }>({
  customer: async ({ request }, use) => {
    const customer = await createCustomer(request);
    await use(customer);
    await deleteCustomer(request, customer.id);
  },
});
```

### PW-STEP-01

Wrap each business action of a test in test.step, titled in the words of the business.

Why: Steps structure the report and the trace, so a reader sees which action failed without reading the code. See the [Playwright documentation](https://playwright.dev/docs/api/class-test#test-step).

```ts
await test.step("Change the delivery address", async () => {
  await page.getByLabel("Street").fill(address.street);
  await page.getByRole("button", { name: "Save" }).click();
});
```

### PW-SHOT-01

End every step with a screenshot attached to the report with testInfo.attach.

Why: Attachments are shown with the step in the report, so a reviewer sees what the application displayed at each step. See the [Playwright documentation](https://playwright.dev/docs/api/class-testinfo#test-info-attach).

```ts
await testInfo.attach("address changed", { body: await page.screenshot(), contentType: "image/png" });
```

### PW-ENV-01

Never use production data or a production URL: reach the application through the base URL of the configured environment, with relative paths, and never write a host in a test.

Why: With the base URL in the configuration, the same test runs against each test environment, and never against one it was not meant for. See the [Playwright documentation](https://playwright.dev/docs/api/class-testoptions#test-options-base-url).

```ts
await page.goto("/policies");
```

### PW-FACT-01

Never invent a value: every label, message, field and value a test enters or checks comes from the knowledge base, the knowledge sources or the screens of the application; leave out what they do not give.

Why: A test checks the behaviour users see; a value guessed instead of read from the application tests nothing but the guess. See the [Playwright documentation](https://playwright.dev/docs/best-practices#test-user-visible-behavior).

```ts
// The contract documents the message "Policy saved".
await expect(page.getByRole("status")).toHaveText("Policy saved");
```

### PW-ORG-01

Name and place files after the repository layout: tests in the folder of their application, in files ending with .spec.ts, reusable blocks as exported functions in the blocks folder of the application, journeys across applications in the journeys folder.

Why: Playwright finds test files by name and folder, and a fixed layout lets a reader find a test, a block or a journey without searching. See the [Playwright documentation](https://playwright.dev/docs/test-configuration).

```ts
// With the default layout, in apps/policy-management/renew-policy.spec.ts:
import { openPolicy } from "./blocks/open-policy.ts";
```

<!-- rules:end -->
