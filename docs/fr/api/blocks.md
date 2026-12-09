# Blocs

[English](../../en/api/blocks.md) · **Français**

Un bloc est une action métier d'un dépôt de tests, comme demander un devis. Les tests composent des blocs et des assertions : quand un écran change, vous corrigez un seul bloc, et chaque test qui l'utilise suit. Ces routes donnent le catalogue des blocs, et les parcours qui les enchaînent d'une application à l'autre.

Dans le code, un bloc est une fonction exportée du dossier des blocs d'une application, dont le corps renvoie son étape, `test.step`, avec un titre écrit en dur. Le dossier est `<repository.appsDir>/<application>/<repository.blocksDir>/`, soit `apps/<application>/blocks/` par défaut.

**D'où vient le catalogue.** L'instance garde le catalogue dans sa base, et une requête ne lit que la base. Le catalogue est lu dans les fichiers :

- au démarrage de l'API ;
- à chaque fois qu'une exécution est gardée, puisque l'exécution a pu écrire des blocs ;
- quand le dépôt de tests est [relu](#relire-le-dépôt-de-tests).

Les routes sont les opérations du moteur, exprimées en HTTP.

| Route | Réponse |
|---|---|
| `GET /api/blocks` | Les blocs du dépôt de tests, dans l'ordre de leurs fichiers, avec ce qui en écarte certains, et les parcours qui les enchaînent. |
| `GET /api/blocks/journey?path=<path>` | Un parcours entre applications, ses blocs et ses relais chacun avec le déroulé de son dernier passage, et les applications qu'il traverse. |
| `POST /api/repository/sync` | Relit le dépôt de tests dans la base de l'instance, et dit ce que cela a apporté. |

La forme du corps est le type `BlockCatalog` de `@open-qa-stack/domain/sessions`. Un client ignore un champ qu'il ne connaît pas. La réponse est servie avec `cache-control: no-store` ; une réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Le catalogue

```http
GET /api/blocks
```

```json
{
  "items": [
    {
      "id": "0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40",
      "application": "customer-self-service",
      "name": "requestQuote",
      "title": "Request a quote",
      "signature": "(page: Page, { type, deductible }: { type: \"car\" | \"home\"; deductible: number; }) => Promise<string>",
      "inputs": [
        { "name": "type", "type": "\"car\" | \"home\"", "parameter": 1, "destructured": true },
        { "name": "deductible", "type": "number", "parameter": 1, "destructured": true }
      ],
      "output": "string",
      "description": "Requests a quote for an insurance.",
      "path": "apps/customer-self-service/blocks/quote.ts",
      "usedBy": { "tests": ["apps/customer-self-service/tests/quotes/car.spec.ts"], "journeys": ["journeys/claim.spec.ts"] },
      "requires": [
        { "application": "customer-self-service", "name": "signIn", "title": "Sign in", "path": "apps/customer-self-service/blocks/session.ts", "input": "session", "data": "session" }
      ],
      "state": { "result": "passed", "execution": "0135e6ed-c915-4346-88fb-9f25e6602534", "ranAt": "2026-12-04T10:00:00.000Z" }
    }
  ],
  "anomalies": [{ "kind": "not_a_step", "path": "apps/customer-self-service/blocks/quote.ts", "name": "formatAmount" }],
  "journeys": []
}
```

Cet élément décrit le bloc écrit ainsi :

```ts
/**
 * Requests a quote for an insurance.
 *
 * @oqas-id 0b5f3c6e-2d4a-4c1e-9f7a-6b8d2e1c3a40
 */
export function requestQuote(page: Page, { type, deductible }: { type: "car" | "home"; deductible: number }): Promise<string> {
  return test.step("Request a quote", async () => {
    // …
  });
}
```

Le compilateur TypeScript lit les blocs, avec le `tsconfig.json` du dépôt s'il en a un. Les types sont ceux que donne le compilateur, que le code les écrive ou non.

### Les champs d'un bloc

| Champ | Ce que c'est |
|---|---|
| `id` | Nomme le bloc pour de bon : l'UUID de l'étiquette `@oqas-id <uuid>` de son commentaire de documentation, que le code porte comme un test porte son étiquette `@oqas-id-<uuid>`. Voir [l'identifiant](#lidentifiant). |
| `signature` | Comment un test appelle le bloc : chaque paramètre tel que la fonction le déclare, la page comprise, avec son type, puis ce qu'il renvoie. |
| `inputs` | Les paramètres du bloc, sauf la page, son contexte, le navigateur, le client d'une API et les informations sur le test avec lesquels il agit (`Page`, `BrowserContext`, `Browser`, `APIRequestContext`, `TestInfo`). Un paramètre que le bloc déstructure donne une entrée par propriété, `destructured`. `parameter` est la position du paramètre, à partir de 0, la page et les autres comptés : un parcours y rapporte chaque argument d'un appel. |
| `output` | Le type de ce que le bloc renvoie une fois son étape terminée, sa promesse déballée. Un bloc qui ne renvoie rien n'en a pas. |
| `description` | Le commentaire de documentation de la fonction. Un bloc sans commentaire n'en a pas. |
| `state` | Comment le bloc s'est terminé la dernière fois. Voir [l'état](#létat). |
| `requires` | Les blocs dont le bloc a besoin avant lui. Voir [ce dont un bloc a besoin](#ce-dont-un-bloc-a-besoin). |
| `usedBy` | Les fichiers de tests (`*.spec.ts`, `*.test.ts`) du dossier des applications, puis ceux du dossier des parcours (`repository.journeysDir`, `journeys` par défaut), qui importent le fichier du bloc. Un fichier qui l'importe sans l'appeler est listé. |

### L'identifiant

`id` reste attaché au bloc quand son nom, le titre de son étape ou son fichier changent.

- Une conception l'écrit dans chaque bloc qu'elle crée.
- Un bloc écrit à la main en porte un quand une personne écrit l'étiquette.
- Un bloc sans l'étiquette n'a pas d'`id`, pas plus que chacun de deux blocs de même identifiant, comme un bloc copié en entier.

### L'état

`state` dit comment le bloc s'est terminé la dernière fois :

- `result` vaut `failed` quand son étape a échoué dans un test de la dernière exécution gardée par l'instance qui l'a exécuté, et `passed` sinon ;
- `execution` est cette exécution, et `ranAt` le moment où elle a eu lieu.

Un bloc qu'aucune exécution gardée n'a exécuté n'a pas de `state`, pas plus que chacun de deux blocs de même titre.

Un bloc doté d'un identifiant garde son état quand le titre de son étape change. L'instance garde chaque titre qu'elle a lu pour l'identifiant, et le dernier résultat sous l'un d'eux compte, sauf pour un ancien titre qu'un autre bloc porte maintenant, ou qui a aussi été lu avec un autre identifiant.

Les étapes d'une exécution sont gardées avec elle quand elle est gardée, d'après son rapport lu une seule fois : aucun rapport n'est lu pour répondre. Les exécutions gardées avant que l'instance ne garde leurs étapes ne disent rien.

### Ce dont un bloc a besoin

`requires` liste, pour chaque entrée du bloc, le bloc d'avant dont un test ou un parcours qui l'appelle lui passe la sortie. Chaque entrée a l'`input` alimentée, et `data`, le nom auquel la sortie est liée.

Ce dont un bloc a besoin arrive par ses entrées, lues dans le code des tests et des parcours ; aucune autre déclaration n'est lue. Un bloc qui ne reçoit la sortie d'aucun autre n'a pas de `requires`.

## Parcours

Un parcours est un fichier de tests du dossier des parcours qui enchaîne des blocs d'une application à l'autre. `journeys` liste ces fichiers, dans l'ordre de leurs chemins. Chacun est lu dans son code, sans l'exécuter : les blocs qu'il appelle et les relais qu'il vérifie, dans l'ordre du texte. Il est lu avec le catalogue, et gardé avec lui.

```ts
import { requestQuote } from "../../apps/customer-self-service/blocks/quote.ts";
import { acceptQuote } from "../../apps/policy-management/blocks/policies.ts";

test("Quote to policy", async ({ page, desk }) => {
  const quoteId = await requestQuote(page, { type: "car", deductible: customers.max.deductible });
  await test.step("Relay from customer-self-service to policy-management", async () => {
    // …
  });
  await acceptQuote(desk, quoteId);
});
```

```json
{
  "path": "journeys/customer-self-service/quotes/quote-to-policy.spec.ts",
  "chain": [
    {
      "kind": "block", "number": 1, "application": "customer-self-service", "name": "requestQuote", "title": "Request a quote", "path": "apps/customer-self-service/blocks/quote.ts",
      "inputs": [
        { "name": "type", "source": { "value": "\"car\"" } },
        { "name": "deductible", "source": { "data": "customers.max.deductible" } }
      ],
      "outputs": ["quoteId"]
    },
    { "kind": "relay", "from": "customer-self-service", "to": "policy-management", "after": 1 },
    {
      "kind": "block", "number": 2, "application": "policy-management", "name": "acceptQuote", "title": "Accept a quote", "path": "apps/policy-management/blocks/policies.ts",
      "inputs": [{ "name": "quoteId", "source": { "block": 1, "data": "quoteId" } }],
      "outputs": []
    }
  ],
  "applications": ["customer-self-service", "policy-management"],
  "data": [
    { "name": "customers.max.deductible", "readers": [1] },
    { "name": "quoteId", "producer": 1, "readers": [2] }
  ]
}
```

- **`chain`** contient les blocs, numérotés à partir de 1 dans l'ordre des appels, chacun avec le `path` de son fichier, et les relais.
  - Un appel compte comme un bloc quand il appelle, sous le nom sous lequel il est exporté, un bloc du fichier dont il l'importe par son nom. Les autres appels sont ignorés.
  - Un relais est une étape intitulée `Relay from <application> to <application>`, placée après le bloc qui la précède dans le code (`after`, 0 avant le premier).
- **Chaque entrée** d'un bloc dit d'où vient sa valeur :
  - `block` et `data` : ce qu'un bloc d'avant a renvoyé, et le nom auquel c'est lié ;
  - `data` seul : un objet des données du test, par le code qui le nomme ;
  - `value` : une valeur écrite en dur.

  Un argument est rapporté au paramètre de même position. Un argument avec lequel le bloc agit, comme la page, ne donne aucune entrée ; un objet écrit en dur donne une entrée par propriété.
- **`outputs`** sont les noms auxquels est lié ce que renvoie un bloc : une variable, ou chaque nom qu'un motif d'objet déstructure.
- **`applications`** sont celles que traverse le parcours, dans l'ordre où il les atteint pour la première fois, par ses blocs et ses relais.
- **`data`** liste chaque donnée passée à un bloc, venant d'un bloc d'avant ou des données du test, avec le bloc qui l'a renvoyée (`producer`) et les blocs qui la reçoivent (`readers`).
- Un parcours qu'une erreur de syntaxe empêche de lire a `unreadable` et une chaîne vide.

## Un parcours

```http
GET /api/blocks/journey?path=journeys/customer-self-service/quotes/quote-to-policy.spec.ts
```

La réponse est le parcours du chemin, tel que le catalogue le contient, avec ce que dit son dernier passage, dans la forme du type `JourneyReading` :

```json
{
  "path": "journeys/customer-self-service/quotes/quote-to-policy.spec.ts",
  "chain": [
    { "kind": "block", "number": 1, "application": "customer-self-service", "name": "requestQuote", "title": "Request a quote", "path": "apps/customer-self-service/blocks/quote.ts", "inputs": [], "outputs": ["quoteId"], "passage": { "state": "passed", "duration": 1840 } },
    { "kind": "relay", "from": "customer-self-service", "to": "policy-management", "after": 1, "passage": { "state": "failed", "duration": 30000 } },
    { "kind": "block", "number": 2, "application": "policy-management", "name": "acceptQuote", "title": "Accept a quote", "path": "apps/policy-management/blocks/policies.ts", "inputs": [], "outputs": [], "passage": { "state": "not_run" } }
  ],
  "passage": { "execution": "0135e6ed-c915-4346-88fb-9f25e6602534", "ranAt": "2026-12-05T10:00:00.000Z", "environment": "local", "status": "unexpected" },
  "applications": [
    { "id": "customer-self-service", "name": "Customer Self-Service", "addresses": [{ "environment": "local", "url": "http://localhost:3000" }] },
    { "id": "policy-management", "name": "Policy Management", "addresses": [{ "environment": "local", "url": "http://localhost:3010" }] }
  ],
  "data": []
}
```

- **`passage`** est la dernière exécution gardée par l'instance qui a exécuté le parcours : son identifiant, quand elle a eu lieu, l'environnement visé quand l'exécution le dit, et le statut que le reporter a donné au test. Un parcours qu'aucune exécution gardée n'a exécuté n'a pas de `passage`, pas plus que ses maillons.
- **Chaque bloc et relais** a le `passage` de son étape dans cette exécution : `passed` ou `failed`, avec sa `duration` en millisecondes. Les étapes sont rapprochées dans l'ordre. Dès qu'une a échoué, ou que l'exécution ne contient pas d'étape pour l'une d'elles, celles d'après sont `not_run`.
- **`applications`** donne à chaque application traversée par le parcours son nom, et l'adresse de chacun de ses environnements dans la configuration en vigueur : l'adresse de son interface, ou de sa première API. Une application que la configuration ne contient pas a son identifiant pour nom, et aucune adresse. Pour savoir si une adresse répond, demandez à `POST /api/configuration/address-check`.

Un chemin où le catalogue ne contient aucun parcours reçoit le problème `unknown_journey`, `404` ; une requête sans chemin, `400`.

## Anomalies

`anomalies` liste ce qui écarte une fonction ou un fichier du catalogue, ou le rend ambigu :

| `kind` | Ce que c'est |
|---|---|
| `not_a_step` | Une fonction exportée d'un dossier de blocs dont le corps ne renvoie pas `test.step` avec un titre écrit en dur, dans sa dernière instruction. Ce n'est pas un bloc. |
| `duplicate_title` | Chacun de deux blocs de même titre : les rapports donnent l'étape de l'un comme de l'autre sous le même titre, qu'aucun résultat ne peut départager. Les deux restent dans `items`. |
| `duplicate_id` | Chacun de deux blocs de même identifiant, comme un bloc copié en entier avec son commentaire : l'identifiant ne nomme ni l'un ni l'autre. Les deux restent dans `items`, sans `id`. |
| `imports_test` | Un fichier de blocs qui importe un fichier de tests : un bloc est composé par des tests, jamais l'inverse. |
| `unreadable` | Un fichier de blocs qu'une erreur de syntaxe empêche de lire. |

## Relire le dépôt de tests

```http
POST /api/repository/sync
```

```json
{ "runs": 0, "executions": 12, "blocks": 9, "tests": 48 }
```

Il arrive que la base ne dise plus ce que contiennent les fichiers du dépôt de tests : des fichiers ont changé pendant que l'instance était arrêtée, ou des exécutions ont été gardées avant que leurs tests en étapes le soient. Une personne demande alors que le dépôt soit relu. La console le propose sur la carte du dépôt de tests de la configuration.

La relecture reprend, et la réponse compte :

| Champ | Ce qui a été lu |
|---|---|
| `tests` | Les tests, et ceux que les conceptions ont écrits pour la relecture : combien le dépôt en liste. |
| `blocks` | Le catalogue des blocs : combien il en contient. |
| `runs` | Les exécutions que l'instance n'avait pas encore gardées, désormais gardées. |
| `executions` | Les exécutions gardées sans leurs tests en étapes, désormais complétées par ce que dit leur rapport : comment leurs étapes se sont terminées, et leurs tests en étapes. |

La forme du corps est le type `RepositorySyncReport` de `@open-qa-stack/domain/sessions`.
