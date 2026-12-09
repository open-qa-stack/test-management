# Tests

[English](../../en/api/tests.md) · **Français**

Les tests d'une instance sont les tests Playwright de son dépôt de tests, quel qu'en soit l'auteur : une conception des agents, ou une personne. Ces routes les listent, montrent leur code, leurs étapes, captures et traces, leurs exécutions et leurs versions, et vous permettent de renommer un test ou de reformuler une étape. Elles portent aussi la relecture, où une personne décide du sort des tests écrits par les agents. La console web liste les tests par elles.

Par exemple, `GET /api/tests` renvoie chaque test du dépôt avec son titre, ses étapes et ses tags, et `PATCH /api/tests` reformule une étape dans son fichier puis committe ce fichier seul.

## Les routes

| Route | Réponse |
|---|---|
| `GET /api/tests` | Les tests du dépôt de tests, dans l'ordre de leurs chemins. |
| `PATCH /api/tests` | Modifie le titre d'un test, ou le texte d'une de ses étapes, dans son fichier. |
| `GET /api/tests/source?path=<path>` | Le code du fichier d'un test, tel que les tests ont été lus la dernière fois. |
| `GET /api/tests/reading?path=<path>[&execution=<id>]` | Un test en étapes, d'après la dernière exécution qui l'a lancé, ou d'après l'exécution nommée. |
| `GET /api/tests/capture?path=<path>&step=<number>[&execution=<id>]` | La capture que cette exécution a gardée d'une étape. |
| `GET /api/tests/trace?path=<path>[&execution=<id>]` | La trace que cette exécution a gardée du test. |
| `POST /api/tests/recording?path=<path>[&execution=<id>]` | Garde comme [enregistrement](browsers.md#enregistrements) ce qu'a fait le passage du test, d'après cette trace. |
| `GET /api/tests/executions?path=<path>` | Ce qu'ont donné les tests du fichier dans ses dernières exécutions, la plus récente d'abord. |
| `GET /api/tests/verdicts` | Ce qu'a donné chaque test la dernière fois qu'une exécution l'a lancé sans le sauter, quel que soit l'environnement : `{ "items": [{ "path", "title", "verdict" }] }`. |
| `GET /api/tests/versions?path=<path>` | Les versions des tests du fichier, la plus récente d'abord. |

Bon à savoir avant de les appeler :

- `<path>` est le chemin d'un test, relatif à la racine du dépôt de tests, tel que le donne `GET /api/tests`.
- Chaque réponse est servie avec `cache-control: no-store`. Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).
- La forme du corps est le type `RepositoryTestList` de `@open-qa-stack/domain/sessions`. Un client ignore un champ qu'il ne connaît pas.
- La route est l'opération du moteur qui lit les tests, traduite en HTTP.

**D'où vient la liste.** L'API lit les tests tels que leurs fichiers les décrivent, sous le dossier des applications de la configuration en vigueur (`repository.appsDir`, `apps` par défaut). Elle les garde ensuite dans la base de données de l'instance avec le texte de chaque fichier, et une requête les lit là. Ils sont relus quand les fichiers ont pu changer :

- au démarrage de l'API ;
- à la fin d'une session ;
- quand une personne modifie un test ou en valide un ;
- quand le dépôt de tests est [relu](blocks.md#relire-le-dépôt-de-tests).

Un test ajouté, modifié ou supprimé à la main pendant que l'instance tourne apparaît donc dans la liste une fois le dépôt relu.

## Les tests du dépôt

```http
GET /api/tests
```

```json
{
  "items": [
    {
      "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
      "title": "Display the detail of a policy",
      "steps": ["1. Open the policy of the customer"],
      "tags": ["@level-functional", "@domain-policies", "@feature-policy-detail", "@app-policy-management", "@kind-functional", "@case-nominal", "@data-read"],
      "applications": ["policy-management"],
      "level": "functional",
      "domain": "policies",
      "feature": "policy-detail",
      "kind": "functional",
      "case": "nominal",
      "data": "read"
    }
  ],
  "anomalies": [{ "kind": "duplicate", "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts", "title": "Display the detail of a policy" }]
}
```

Les tests sont lus dans chaque fichier dont le nom finit par `.spec.ts` ou `.test.ts` sous le dossier des applications, sauf ceux de `node_modules`, dans l'ordre de leurs chemins. Chaque test d'un fichier est un élément :

- son `title` est fait de ses titres tels que le runner les rapporte : ceux des groupes `test.describe` qui le contiennent, puis le sien, sous la forme `<describe>… › <title>` ;
- ses `tags` sont ceux de ses détails ;
- ses `steps` sont les titres de ses `test.step(…)`, dans l'ordre.

Un fichier dont les tests ne peuvent pas être lus, ou qui n'en nomme aucun par un titre littéral — comme des tests construits dans une boucle — forme un seul élément, intitulé par son chemin, avec ce que son texte donne de tags et d'étapes.

`anomalies` dit ce qui empêche de lister un fichier tel qu'il est :

| `kind` | Quand | Avec |
|---|---|---|
| `duplicate` | Deux tests du fichier ont le même titre : le runner et les résultats les prennent pour un seul test, le premier du fichier. | `path`, `title` |
| `unreadable` | Le fichier contient une erreur de syntaxe : aucun de ses tests n'est lu. | `path` |

Au-delà de son fichier, ce qu'est un test vient de ses tags, chacun de la forme `@<prefix>-<value>`, tels que le harnais les écrit d'après le scénario du test :

| Champ | Tag | Valeurs qu'écrit le harnais |
|---|---|---|
| `applications` | `@app-…`, chacune une fois | les applications sur lesquelles agit le test ; plusieurs pour un test qui les traverse |
| `level` | `@level-…` | `smoke`, `functional`, `business`, `cross-application`, `end-to-end` |
| `domain` | `@domain-…` | un domaine de la connaissance des applications |
| `feature` | `@feature-…` | une fonctionnalité de ce domaine |
| `kind` | `@kind-…` | `functional`, `visual`, … |
| `case` | `@case-…` | `nominal`, `negative` |
| `data` | `@data-…` | `read`, `write` |

Le premier tag d'un préfixe compte. Un test sans tag d'un préfixe n'a pas le champ correspondant ; un test écrit à la main peut n'en avoir aucun. `tags` donne chaque tag tel que le fichier l'écrit, ceux des autres préfixes compris.

Une instance sans dépôt de tests, ou avant qu'une révision de sa configuration soit en vigueur, ne liste aucun test.

### L'identifiant d'un test

`id` est l'identifiant d'un test : l'UUID de son tag `@oqas-id-<uuid>`, comme `@oqas-id-3f0c2b9e-8d4a-4f1e-9b7a-2c5d6e7f8a90`. Il reste attaché au test quand son titre, ses étapes ou son fichier changent, et un passage sélectionne le test par lui :

```sh
npx playwright test --grep @oqas-id-3f0c2b9e-8d4a-4f1e-9b7a-2c5d6e7f8a90
```

Le harnais l'écrit sur chaque test qu'écrit une conception, et une réparation le garde. Un test écrit à la main en reçoit un la première fois qu'il est [modifié](#modifier-un-test). Lister les tests n'écrit jamais de fichier.

L'instance garde chaque test qui porte un identifiant sous celui-ci, avec l'endroit où le dépôt l'a placé la dernière fois : le chemin de son fichier et ses titres. Les [versions](#les-versions-dun-test) et les [exécutions](#les-exécutions-dun-test) d'un test sont gardées sous cet endroit.

Quand un test garde son identifiant et change d'endroit — renommé, ou déplacé dans un autre fichier, depuis la console ou à la main — ses versions, ses résultats et les campagnes qui l'ont choisi le suivent au nouvel endroit lors du listage suivant. Ils restent où ils étaient quand le nouvel endroit a déjà ses propres versions. Un identifiant que portent deux tests, comme celui d'un test copié en entier, ne déplace rien.

## Le code d'un test

```http
GET /api/tests/source?path=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail-nominal.spec.ts
```

```json
{
  "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
  "content": "import { expect, test } from \"../../../../shared/fixtures.ts\";\n\ntest(\"Display the detail of a policy\", …"
}
```

Seuls les fichiers d'où les tests sont listés sont servis, tels qu'ils étaient à la dernière lecture des tests. La forme du corps est le type `TestSource` de `@open-qa-stack/domain/sessions`.

## Modifier un test

```http
PATCH /api/tests
content-type: application/json

{
  "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
  "title": "Display the detail of a policy",
  "change": { "step": 2, "text": "Read the amounts of the policy" }
}
```

`path` et `title` nomment le test tel que le donne `GET /api/tests`. `change` prend l'une de ces formes :

| `change` | Ce qui change |
|---|---|
| `{ "title": "…" }` | Le titre propre du test : les titres des groupes `test.describe` qui le contiennent restent. |
| `{ "step": <number>, "text": "…" }` | Le titre de son étape de ce numéro, à partir de 1, tel que le donnent ses `steps`. Un numéro que le harnais a écrit devant, comme `2. `, reste. |

Le corps est le type `TestChange` de `@open-qa-stack/domain/sessions`. La réponse est le test tel que son fichier le décrit désormais, avec son `id` : un élément tel que le liste `GET /api/tests`.

Ce qui arrive au fichier :

1. **Le texte est vérifié.** Il est débarrassé de ses espaces de bord, et doit tenir sur une ligne de 300 caractères au plus.
2. **Le fichier est modifié à partir de son arbre syntaxique.** Le littéral du titre ou de l'étape est remplacé là où il est, dans ses propres guillemets ; le reste du fichier est gardé tel quel, au caractère près. Un test qui ne porte pas d'[identifiant](#lidentifiant-dun-test) en reçoit un dans la même écriture, ajouté à ses tags.
3. **Le fichier est committé seul** sur la branche extraite, avec l'identité que git connaît dans le dépôt de tests, sous la forme `test: rename "<title>" to "<new title>"` ou `test: reword step <number> of "<title>"`. Tout ce que le dépôt a d'autre de modifié ou d'indexé reste tel quel.

Une modification est refusée avant toute écriture quand le fichier ne peut pas être committé ainsi — pas de dépôt git avec un commit, pas de branche extraite, un merge, un rebase, un cherry-pick ou un revert en cours, des modifications du fichier non committées — et le détail dit quoi faire d'abord. Un commit que git refuse, faute d'identité ou à cause d'un hook, remet le fichier tel qu'il était.

## Un test en étapes

```http
GET /api/tests/reading?path=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail-nominal.spec.ts
```

```json
{
  "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
  "run": "run-2026-11-19T00-29-03-488Z",
  "ranAt": "2026-11-19T00:29:03.488Z",
  "view": {
    "id": "policy-management › policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts:3 › Display the detail of a policy",
    "status": "unexpected",
    "steps": [
      { "number": 1, "title": "1. Open the policy of the customer", "state": "passed", "duration": 224, "capture": { "name": "1", "contentType": "image/png" }, "steps": [] },
      { "number": 2, "title": "2. Read its amounts", "state": "failed", "duration": 5012, "steps": [] }
    ],
    "failedStep": 2,
    "uncaptured": [2],
    "details": { "error": "Error: expect(locator).toBeVisible() failed…", "stdout": [], "stderr": [], "trace": "/work/tests/.oqas/test-results/…/trace.zip", "screenshots": [] }
  },
  "traced": true
}
```

Les tests en étapes sont ceux que la base de données de l'instance garde avec chaque [exécution](executions.md). Ils sont lus une fois dans son rapport, quand l'exécution a été gardée : quand une session ou un lancement a fait tourner des tests, quand l'instance a repris au démarrage les passages antérieurs du dépôt de tests, ou quand le dépôt a été [relu](blocks.md#relire-le-dépôt-de-tests). Aucun rapport n'est lu pour répondre. C'est la dernière exécution qui a lancé le test qui compte.

| Champ | Valeur |
|---|---|
| `view` | Ce test lu en étapes par `qaViews` de `@open-qa-stack/domain`, qui en porte les règles : les `test.step` qu'il appelle, numérotés, leurs états et leurs durées ; la capture de chaque étape — celle que le test a jointe sous le numéro de l'étape, ou, à l'étape qui a échoué sans capture à elle, la page que le runner a capturée à l'échec ; la première étape qui a échoué ; ce que l'assertion en échec attendait, `expected`, et a reçu, `received`, quand son message dit les deux ; et les détails. Les étapes d'un bloc et l'étape qui vérifie un relais sont décrites selon l'état du catalogue des blocs au moment où l'exécution a été gardée. |
| `run` | Le dossier du rapport de l'exécution. |
| `ranAt` | La date de l'exécution. |
| `traced` | Si cette exécution a gardé une trace du test dans le dépôt de tests, que sert [sa trace](#la-trace-dun-test). |

Un test qu'aucune exécution gardée n'a lancé n'a ni `run`, ni `ranAt`, ni `view`, ni `traced`.

Avec `execution`, le test est lu d'après cette exécution-là, quoi qu'il ait tourné ensuite. Une exécution qui n'a pas lancé le test n'en donne aucun, pas plus qu'une exécution gardée sans ses tests en étapes — gardée avant que l'instance ne les garde, jusqu'à ce que le dépôt soit relu. Une exécution que l'instance ne garde pas est refusée.

`status` est celui que donne le reporter. Il ne change jamais le verdict du harnais, que donne la session qui a lancé le test.

## La capture d'une étape

```http
GET /api/tests/capture?path=…&step=1
```

La réponse est la capture elle-même, du type de média avec lequel le passage l'a jointe, comme `image/png`. Elle est servie depuis son fichier, seulement quand ce fichier est dans le dépôt de tests. Une capture que le runner a écrite dans un fichier y reste. Une capture que le rapport contenait lui-même est écrite une fois, quand l'exécution est gardée, à côté du rapport dans `captures/<rang du test dans le rapport>/<numéro de l'étape>` : la base garde son emplacement, jamais ses octets.

## La trace d'un test

```http
GET /api/tests/trace?path=…&execution=5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44
```

La réponse est l'archive qu'a écrite le runner, `application/zip` : la trace de la dernière tentative du test qui en a gardé une.

- Une exécution que lance l'instance garde la trace de chaque test, réussi ou non (`--trace=on`).
- Un passage antérieur du dépôt de tests garde celles que demande sa configuration Playwright (`trace: "retain-on-failure"`, par exemple).

Elle n'est servie que quand son fichier est dans le dépôt de tests. Une trace contient ce que le test a saisi et les pages qu'il a vues, y compris les valeurs de test avec lesquelles il s'est connecté : seule l'instance la sert, comme le reste de l'API.

Là où l'API sert la console, elle sert aussi à côté le visualiseur de traces de Playwright, tel que le construit `playwright-core`, sous `/trace-viewer/`. `/trace-viewer/index.html?trace=<adresse d'une trace>` ouvre une trace sur la même origine, que demande son service worker. Un visualiseur plus ancien que le Playwright du dépôt de tests peut refuser une trace enregistrée par cette version.

## Un passage gardé comme enregistrement

```http
POST /api/tests/recording?path=…&execution=5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44
```

La réponse est un [enregistrement](browsers.md#enregistrements), `201`, fait de ce qu'a fait le passage, tel que sa trace le raconte. Vous pouvez ensuite le rejouer, demander aux agents d'en partir et en faire un bloc, comme pour une navigation qu'une personne a enregistrée. Sa trace est la trace du passage.

**Applications et pages.**

- Son application et son environnement sont ceux dont la première page sur laquelle le passage a agi a ouvert l'interface.
- Ce que le passage a fait sur une page d'une autre application est gardé comme étapes sur l'onglet de cette application — `customerDeskPage` pour `customer-desk` — ouvert à une adresse que complète son URL de base, `OQAS_BASE_URL_CUSTOMER_DESK`, comme le fait un test de plusieurs applications. Les agents à qui l'on demande de partir de l'enregistrement en sont informés.
- Un rejeu fait les étapes d'un autre onglet sur un onglet du navigateur ouvert sur l'interface de cette application, dans l'environnement du navigateur, comme l'expliquent [les navigateurs](browsers.md#enregistrements).
- Un bloc appartient à une seule application : en faire un est refusé pour un tel enregistrement, avec un détail qui dit de demander aux agents un test du parcours.
- Ce que le passage a fait sur une autre page de la même application, ou sur une page d'aucune application, est omis.

**Ce que gardent les étapes.**

- Les déplacements de la page, les clics, les valeurs saisies et choisies, et les touches que connaît un enregistrement.
- Ce que le passage attendait : visible ou caché, contenir exactement un texte ou une valeur, contenir un texte, ou trouver tant d'éléments — ou non. Un texte est comparé sans tenir compte de la casse, ou par un motif (`toHaveText("lyon", { ignoreCase: true })`, `toContainText(/ly/i)`). Une attente d'une autre sorte est omise.

**Locators.** Un locator est gardé quand un enregistrement l'écrit :

- par rôle et nom, label, identifiant de test, texte ou sélecteur CSS (`page.locator(".row")`), à l'intérieur d'une partie de la page désignée par son rôle ;
- chacun restreint ou non au premier, au dernier ou au n-ième trouvé, à ceux qui contiennent un texte ou un motif ou non, à ceux qui contiennent un élément ou non, ou à ceux qui sont visibles ou non (`.first()`, `.last()`, `.nth(2)`, `.filter({ hasText: /lyon/i })`, `.filter({ hasNotText: "Paris" })`, `.filter({ has: page.getByRole("button") })`, `.filter({ visible: true })`), qu'un rejeu restreint de la même façon.

Un label ou un texte est cherché en entier. Un sélecteur d'un autre moteur, comme XPath, ou un nom ou un texte cherché par motif, ne garde aucun locator.

**Secrets.** Une valeur qui est un identifiant de connexion d'un compte de test de l'application, telle que la contiennent les variables de ses comptes, est saisie depuis sa variable, comme un identifiant saisi sur un navigateur. La valeur d'un autre champ dont le label ou le nom indique un secret — un mot de passe, un jeton — n'est pas gardée.

| Statut | Code | Quand |
|---|---|---|
| `404` | `unknown_trace` | L'exécution n'a gardé aucune trace du test. |
| `422` | `browsing_refused` | La trace ne peut pas être lue, une page n'appartient à aucune application que déclare la configuration en vigueur, le passage n'a rien fait qu'un enregistrement garde, ou l'instance a démarré sans dépôt de tests. Le détail dit quoi faire. |

## Les exécutions d'un test

```http
GET /api/tests/executions?path=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail-nominal.spec.ts
```

```json
{
  "items": [
    {
      "id": "5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44",
      "origin": "design",
      "sessionId": "8d3f1a52-0c4e-4b8a-9e61-7f2a5c9d0b13",
      "ranAt": "2026-11-19T10:00:05.000Z",
      "commit": "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2",
      "result": { "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts", "title": "Display the detail of a policy", "project": "policy-management", "verdict": "passed", "durationMs": 2140 }
    }
  ]
}
```

Chaque élément est une exécution qui a lancé un test du fichier, avec ce qu'a donné ce test mais pas les autres tests du fichier : un fichier de plusieurs tests donne un élément pour chacun d'eux dans chaque exécution. Les 100 dernières sont données, la plus récente d'abord. La forme du corps est le type `TestExecutionList` de `@open-qa-stack/domain/sessions`.

## Les versions d'un test

```http
GET /api/tests/versions?path=apps%2Fpolicy-management%2Ftests%2Fpolicies%2Fpolicy-detail%2Fpolicy-detail-nominal.spec.ts
```

```json
{
  "items": [
    {
      "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
      "title": "Display the detail of a policy",
      "number": 2,
      "digest": "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
      "since": "2026-11-20T09:12:40.000Z",
      "executions": 1
    },
    {
      "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
      "title": "Display the detail of a policy",
      "number": 1,
      "digest": "fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9",
      "commit": "4f2a9c01d3b6e8a7f5c2d1e0b9a8c7d6e5f4a3b2",
      "since": "2026-11-19T10:00:05.000Z",
      "executions": 3
    }
  ]
}
```

Une version est numérotée à partir de 1, et une nouvelle commence chaque fois qu'une exécution lance le test modifié depuis sa dernière version.

- **Ce qui compte comme modification.** Un test est dit modifié d'après le SHA-256 de son appel à `test` — son titre, ses détails et son corps — lu comme du code, sans ses commentaires ni sa mise en forme. Un commentaire, une mise en forme, ou une modification d'un autre test du fichier ne crée pas de nouvelle version.
- Un test qui revient à ce qu'il était dans une version antérieure fait quand même une nouvelle version.
- Un test dont les titres ne sont pas des textes littéraux, comme un test construit dans une boucle, n'a pas de version.

| Champ | Valeur |
|---|---|
| `commit` | Le commit où était le dépôt de tests quand une exécution a lancé pour la première fois la version committée. Une version qu'une session de conception a lancée avant de committer le test le prend à l'exécution suivante ; une version jamais lancée une fois committée n'en a pas. |
| `since` | Quand une exécution a lancé la version pour la première fois. |
| `executions` | Combien d'exécutions l'ont lancée. |

Les éléments viennent du plus récent au plus ancien, puis par titre des tests. La forme du corps est le type `TestVersionList` de `@open-qa-stack/domain/sessions`.

## La relecture des tests écrits par les agents

Les tests écrits par les agents attendent qu'une personne décide de leur sort. La file de relecture liste ceux qu'une conception a gardés comme réussis, ou comme en échec à cause de l'application, et dont la branche de la conception a toujours le fichier.

- **D'où ils viennent.** L'état de chaque conception, dans le dossier d'état du dépôt de tests (`repository.stateDir`), les nomme ; son plan donne leurs scénarios ; le tag `@oqas-id-…` de chaque fichier donne son identifiant. Un test qu'une conception ultérieure a réécrit est celui de cette conception ultérieure.
- **Où ils sont lus.** Ils sont lus une fois dans le dépôt, puis gardés dans la base de données de l'instance avec ce que la relecture en montre, fichiers compris : aucune requête ne lit le dépôt. Ils sont relus au démarrage de l'API, à la fin d'une session — elle a pu écrire ou corriger une conception — et quand le dépôt de tests est [relu](blocks.md#relire-le-dépôt-de-tests).
- **Décisions.** Ce qu'une personne a décidé d'un test est gardé aussi dans la base, sous son identifiant. Un test validé est entré dans la branche de travail et quitte la file ; un test écarté reste listé, avec la raison.

| Route | Réponse |
|---|---|
| `GET /api/reviews` | Les tests à relire et ceux écartés, la conception la plus ancienne d'abord, et le nombre de chacun : le type `ReviewQueue`. |
| `GET /api/reviews/<id>` | Ce qu'une personne lit pour décider d'un test : le brief de sa conception, pourquoi il a été écrit, ses sources, ses étapes et ce que chacune attend, pourquoi il en est là, les remarques des agents qui ont relu sa cohérence et son code, les fichiers que sa conception a écrits pour lui — le sien, puis ceux dont il dépend, comme des page objects, avec les lignes que chacun a ajoutées — et la décision prise à son sujet : le type `TestProposal`. |
| `PUT /api/reviews/<id>/decision` | Garde ce qu'une personne décide d'un test à relire, et renvoie le type `DecidedTest`. Voir [Décider](#décider). |
| `DELETE /api/reviews/<id>/decision` | Remet en relecture un test écarté, tel qu'il était : la décision prise à son sujet est oubliée, et il en attend une nouvelle. Répond `204`. Un test en relecture ou validé est refusé. |
| `POST /api/reviews/<id>/correction` | Demande à la session qui a écrit un test à relire de le corriger, et renvoie le type `CorrectedTest`. Voir [Demander une correction](#demander-une-correction). |

`<id>` est l'identifiant d'un test, l'UUID de son tag. Les deux réponses sont servies avec `cache-control: no-store`.

### Décider

`PUT /api/reviews/<id>/decision` accepte l'un de deux corps :

- `{ "status": "validated" }` ;
- `{ "status": "set_aside", "reason", "coveredBy"?, "note"?, "remember"? }`, où :
  - `reason` est l'une des valeurs `covered`, `out_of_scope`, `wrong_oracle` et `wrong_level` ;
  - `coveredBy` est le chemin du test qui couvre un test écarté comme `covered` ;
  - `note` est une note de 500 caractères au plus ;
  - `remember: true` garde une leçon de sorte `refusal` — ne plus proposer le scénario, avec la raison — pour la conception des tests de son application.

La réponse, `DecidedTest`, est la décision gardée et, pour un test validé, la branche de travail où il est entré et si un commit l'y a amené. Un test validé est committé sur la branche de travail, dans l'extraction du dépôt, qui reste sur cette branche. Rien n'est poussé.

### Demander une correction

`POST /api/reviews/<id>/correction` accepte `{ "instruction" }` : ce qu'il faut changer, dans les mots de la personne, 2000 caractères au plus. La réponse, `CorrectedTest`, est la décision qui garde le test en correction, et la session, reprise avec ce que demande la personne.

- Les agents de cette session réparent le test dans son propre fichier sur la branche de sa conception, en s'en tenant à son scénario, et le relancent.
- Le test est en correction tant que la session est en cours, et de nouveau à relire une fois qu'elle est terminée, avec l'instruction gardée.
- La session qui a écrit le test est celle dont le résultat nomme la branche de sa conception. Pour une session qui a ensuite écrit d'autres conceptions, c'est celle qui tournait quand sa conception a été produite.
- Un test qui n'est pas en relecture, un test qu'aucune session de l'instance n'a écrit, ou un test dont la session est encore en cours est refusé.

### Mises à jour et blocs

Un test qui réécrit un test que le dépôt avait est une mise à jour, `update: true`.

- **Blocs modifiés par une mise à jour.** Quand ce qui a échoué était dans un bloc qu'importe le test, sa conception modifie les fichiers de blocs, et chaque test qui utilise le bloc suit alors. Une telle mise à jour donne chaque fichier modifié dans `blocks` : son `path`, son `application`, les noms de ses blocs, `names`, et `tests`, le nombre de fichiers de tests et de parcours qui les utilisent, lu dans le [catalogue des blocs](blocks.md). Une mise à jour qui ne modifie aucun bloc n'en a pas.
- **Rejeux.** Une fois finie une conception qui a modifié des blocs, chaque test qui les utilise est relancé, sans agent. La proposition donne chacun dans `replayed`, avec son `path`, son `verdict` et l'étape où il a échoué, `failedStep` : l'effet qu'une personne lit avant d'accepter la modification.

Un test qui agit sur plusieurs applications, comme un parcours, les donne dans `applications`, dans l'ordre où il les traverse.

- **Nouveaux blocs.** Les blocs que sa conception a créés pour un test sont donnés dans `newBlocks`, dans la file aussi — chacun avec son `application`, son `name`, le `title` de son étape, son `path` et la raison, `reason`, de sa création — et entrent dans le dépôt avec lui.
- **Blocs réutilisés.** Les blocs qu'il utilise et que sa conception n'a pas créés pour lui sont dans `reusedBlocks`, chacun sous la forme `<application>/<name>`. Parmi eux, ceux créés pour un autre test de la même conception sont dans `borrowed`, avec ce test (`proposal`, `title`) et où il en est (`status`).
- **Ordre de validation.** Un test se valide après les tests dont il emprunte les blocs : le valider avant est refusé (`review_refused`), et le problème nomme chaque bloc et le test à valider d'abord.
- **Écarter.** Écarter un test écarte aussi chaque test de sa conception encore à relire qui utilise l'un de ses blocs, avec la même raison et une note qui nomme le bloc.

### Versions d'une décision

Chaque test à relire est donné avec sa `version` : 0 tant que rien n'est décidé à son sujet, 1 une fois une première décision prise, et un de plus pour chaque décision suivante. Un test remis en relecture revient à 0.

Une décision, une correction et une remise en relecture peuvent donner la version à partir de laquelle elles ont été faites — `"version"` dans le corps, ou `?version=` pour `DELETE`. Elles sont alors refusées avec `stale_version`, et rien n'est appliqué, quand une autre décision a remplacé cette version entre-temps. Ainsi, deux décisions envoyées en même temps depuis la même version, depuis deux onglets ou depuis la console et la ligne de commande, gardent la première. Sans version, une décision est prise sur l'état du moment.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le corps d'une décision manque, `path` manque ou est vide, `step` n'est pas un nombre à partir de 1, `execution` est vide, ou le corps d'une modification n'est pas `{ path, title, change }` avec `change` sous l'une de ses deux formes, ou la version d'une décision n'est pas un nombre entier à partir de 0. |
| `unknown_test` | `404` | Le dépôt ne liste aucun fichier de tests à ce chemin, ou le fichier ne déclare aucun test de ce titre. |
| `test_change_refused` | `422` | La modification ne peut pas être écrite : le texte est vide, sur plusieurs lignes ou trop long, un autre test du fichier a ce titre, le test n'a pas d'étape de ce numéro, ses tags ne sont pas écrits comme un texte ou une liste de textes, le fichier contient une erreur de syntaxe, ou il ne peut pas être committé seul. Le détail dit lequel, et quoi faire. |
| `unknown_execution` | `404` | La requête nomme une exécution que l'instance ne garde pas. |
| `unknown_capture` | `404` | Le passage du test qui a été lu n'a joint aucune capture lisible pour l'étape : aucun passage n'a lancé le test, il n'en a joint aucune pour l'étape, ou son fichier a disparu ou est hors du dépôt. Le détail dit de relire le test, dont les étapes disent lesquelles ont une capture. |
| `unknown_trace` | `404` | Le passage du test qui a été lu n'en a gardé aucune trace lisible : aucun passage n'a lancé le test, il n'en a gardé aucune, ou son fichier a disparu ou est hors du dépôt. |
| `unknown_proposal` | `404` | Aucune conception du dépôt de tests ne donne de test de cet identifiant à relire. Le détail dit de les lister avec `GET /reviews`. |
| `stale_version` | `409` | La décision a été prise depuis une version du test qu'une autre décision a remplacée entre-temps. Le détail dit où en est le test maintenant et sa version : relisez-le, puis décidez. |
| `review_refused` | `409` | La décision ne peut pas être prise maintenant : il a déjà été décidé du test, ou il n'est pas écarté alors qu'on le remet en relecture, ou il est en correction, ou sa correction ne trouve aucune session de l'instance qui l'a écrit ou la trouve encore en cours, une session tourne ou attend, un fichier suivi du dépôt est modifié, aucune branche de la personne ne peut être désignée pour prendre le test, ou git refuse le commit. Le détail dit lequel, et quoi faire. |
