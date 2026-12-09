# Exécutions

[English](../../en/api/executions.md) · **Français**

Une exécution est un passage des tests Playwright du dépôt de tests, avec le résultat de chaque test. L'instance garde chaque exécution dans sa base : vous voyez ce qui est passé, ce qui a échoué et pourquoi, et vous comparez un test avec son passage précédent. Ces routes sont les opérations du moteur sur les exécutions, traduites en HTTP.

```http
GET /api/executions?outcome=failing&limit=10
```

Cette requête liste les dix dernières exécutions où au moins un test a échoué.

## D'où vient une exécution

Son `origin` dit d'où elle vient :

| `origin` | D'où elle vient |
|---|---|
| `design` | Une session de conception a exécuté les tests qu'elle a écrits. L'exécution est tirée du rapport du runner, avant la fin de la session. |
| `manual` | Une personne a [lancé des tests](#lancer-des-tests) : des tests du dépôt rejoués tels quels, sans agent. |
| `campaign` | Une [campagne](campaigns.md) a lancé ses tests. |
| `schedule` | Une [planification](schedules.md) les a lancés. |

Les passages que le dépôt de tests a faits avant que l'instance ne garde ses exécutions, les dossiers `<stateDir>/runs/run-<date>/`, sont repris au démarrage de l'API, une fois chacun. Ils sont datés du début de leur passage, n'appartiennent à aucune session et ne gardent aucune version, puisque le commit et les fichiers de l'époque ont disparu.

## Comment un test est nommé et versionné

Un test est nommé par le chemin de son fichier, relatif à la racine du dépôt de tests, et par ses titres : ceux des blocs `describe` qui le contiennent, puis le sien.

Chaque résultat garde aussi la version à laquelle le test a tourné :

- le commit où en était le dépôt de tests ;
- le SHA-256 du fichier du test, qui révèle une modification pas encore commitée ;
- le SHA-256 du test lui-même, lu comme du code sans ses commentaires ni sa mise en forme, et si le test était le même dans le commit ;
- la [version du test](tests.md#les-versions-dun-test) à laquelle il a tourné, que l'instance numérote d'après cette empreinte.

## Routes

| Route | Réponse |
|---|---|
| `GET /api/executions[?limit=<n>&before=<id>&outcome=<outcome>&origin=<origin>&campaign=<id>&since=<date>]` | Une page des exécutions, la plus récente d'abord, chacune avec le résultat de chacun de ses tests. |
| `GET /api/executions/<id>` | Une exécution, avec le résultat de chacun de ses tests. |
| `POST /api/executions/<id>/qualifications` | [Qualifie l'échec](#qualifier-un-échec) d'un test de l'exécution ; `201` avec l'exécution. |
| `POST /api/launches` | Lance des tests du dépôt tels quels ; `202` avec le lancement, qui tourne. |
| `GET /api/launches` | Le lancement en cours, et le dernier terminé, avec l'exécution qu'il a gardée. |

- Chaque lecture, et une qualification, est servie avec `cache-control: no-store`.
- Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).
- Les formes des corps sont les types `ExecutionList` et `Execution` de `@open-qa-stack/domain/sessions`. Un client ignore un champ qu'il ne connaît pas.
- Le résultat des tests d'un fichier dans chaque exécution est sur la page [des tests](tests.md#les-exécutions-dun-test).

## Les exécutions

```http
GET /api/executions?limit=25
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
      "report": ".oqas/runs/run-2026-11-19T10-00-00-000Z/report.json",
      "results": [
        {
          "path": "apps/policy-management/tests/policies/policy-detail/policy-detail-nominal.spec.ts",
          "title": "Display the detail of a policy",
          "project": "policy-management",
          "verdict": "passed",
          "durationMs": 2140,
          "fileDigest": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
        },
        {
          "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts",
          "title": "List the policies of a customer",
          "project": "policy-management",
          "verdict": "failed",
          "durationMs": 5320,
          "failure": {
            "step": { "number": 3, "title": "Filter the policies by state" },
            "message": "Error: expect(locator).toHaveCount(expected) failed",
            "expected": "2",
            "received": "0"
          }
        }
      ]
    }
  ],
  "total": 132,
  "start": 0,
  "next": "5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44"
}
```

### Pagination

- Une page contient `limit` exécutions : 25 quand la requête ne le précise pas, 100 au plus.
- Les exécutions sont triées par date, puis par identifiant à date égale.
- `next` nomme la dernière exécution de la page. Demandez la page suivante avec `before=<next>`. Une page commence après cette exécution, quoi qu'on ait gardé depuis : aucune exécution n'est donc listée deux fois ni sautée. La dernière page n'a pas de `next`.
- `total` est le nombre d'exécutions que retient la requête, toutes pages confondues. `start` est le rang de la première de la page parmi elles, à partir de 0. Une page montre donc les exécutions `start + 1` à `start + items.length` sur `total`.

### Filtres

| Requête | Retient |
|---|---|
| `outcome=failing` | Les exécutions où un test a échoué. |
| `outcome=passing` | Les exécutions où aucun n'a échoué. |
| `origin=<origin>` | Les exécutions d'une origine. |
| `campaign=<id>` | Les exécutions lancées pour une campagne. |
| `since=<date>` | Les exécutions gardées à partir de cette date. Une date ISO 8601, comme `2026-11-20` ou `2026-11-20T08:00:00Z`. |

### Champs

| Champ | Ce qu'il dit |
|---|---|
| `origin` | D'où vient l'exécution : `design` pour les tests qu'une session de conception a exécutés, `manual` pour des tests lancés par une personne, `campaign` pour ceux d'une campagne, `schedule` pour ceux qu'une [planification](schedules.md) a lancés, qu'elle nomme alors dans `scheduleId`. |
| `sessionId` | La session qui l'a exécutée. Absent une fois cette session disparue, ou pour une exécution qu'aucune session n'a lancée. |
| `campaignId` | La campagne pour laquelle elle a été lancée. Absent pour une exécution lancée pour aucune. |
| `environment` | L'environnement contre lequel ses tests ont tourné. Absent pour une exécution gardée avant que l'instance ne le garde. |
| `commit` | Le commit où en était le dépôt de tests. Absent pour un dossier qui n'en a pas. |
| `report` | Le rapport du runner, relatif au dépôt de tests. |
| `results[].verdict` | `passed`, `failed`, `flaky` quand le test n'est passé qu'à une nouvelle tentative, ou `skipped`. |
| `results[].durationMs` | La durée de ses tentatives, cumulée. |
| `results[].fileDigest` | Le SHA-256 de son fichier au moment où l'exécution a été gardée. Absent quand le fichier n'a pas pu être lu. |
| `results[].testDigest` | Le SHA-256 du test lui-même : son appel de `test`, lu sans ses commentaires ni sa mise en forme. Absent quand son fichier n'a pas pu être lu, ou n'écrit pas ses titres en chaînes simples. |
| `results[].committed` | Si le test était le même dans le commit. Absent avec `testDigest`, ou sans commit. |
| `results[].version` | La [version du test](tests.md#les-versions-dun-test) à laquelle il a tourné, à partir de 1. Absent avec `testDigest`. |
| `results[].failure` | Où et pourquoi un test en échec a échoué, d'après sa dernière tentative : son premier `test.step` en échec, la première ligne de son erreur, et ce que son assertion attendait et a reçu quand le message dit les deux. Chaque partie est absente quand le rapport ne la dit pas, et l'ensemble pour un test gardé avant que l'instance ne les garde. |
| `results[].reading` | Ce que l'analyste a lu de l'échec, ou pourquoi il n'a rien lu, pour un test en échec une fois l'analyse terminée. Absent avant, ou pour un autre verdict. |
| `results[].qualifications` | Comment des personnes ont [qualifié l'échec](#qualifier-un-échec), la plus ancienne d'abord. Absent tant que personne ne l'a fait. |

## Une exécution

```http
GET /api/executions/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44
```

La réponse est l'exécution telle qu'une page la montre, avec un champ de plus : `results[].previous`. C'est le verdict du test dans la dernière exécution précédente qui l'a fait tourner, contre le même environnement et dans le même projet du runner : `passed`, `failed` ou `flaky`. Il est absent quand aucune exécution ne l'a fait tourner avant.

Un test est comparé avec son propre dernier passage : une exécution de quelques fichiers se compare donc aussi bien qu'une exécution de tous.

## Qualifier un échec

Quand un test échoue, une personne peut dire ce qui, selon elle, l'a causé.

```http
POST /api/executions/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44/qualifications
content-type: application/json

{ "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts", "title": "List the policies of a customer", "qualification": "probable_regression" }
```

| Champ | |
|---|---|
| `path`, `title` | Le test. Il doit avoir échoué dans l'exécution. |
| `qualification` | L'une de `probable_regression`, `flaky_test`, `missing_data`, `external_dependency` et `intended_change`. |
| `comment` | Facultatif : pourquoi, en 600 caractères au plus. |

La qualification s'ajoute après les précédentes, qui sont conservées. Elle prend la place de la lecture de l'analyste, qui reste. Le verdict ne change pas. La réponse, `201`, est l'exécution avec la qualification.

## Lancer des tests

Un lancement exécute des tests du dépôt tels quels, sans agent ni modèle.

```http
POST /api/launches
content-type: application/json

{ "paths": ["apps/shop/tests/search.spec.ts"], "environment": "local" }
```

| Champ | |
|---|---|
| `paths` | Les fichiers de tests, relatifs à la racine du dépôt de tests et à l'intérieur ; 500 au plus. Tous les tests du dépôt quand le champ est absent ou vide. |
| `environment` | L'environnement contre lequel les tests tournent. Peut être omis quand la configuration n'en déclare qu'un. |

Comment il se déroule :

- Le runner du dépôt de tests, à la version qu'installe son lockfile, exécute les tests contre un environnement que déclare la configuration, après avoir vérifié que ses adresses répondent, comme à la fin d'une session.
- Un test qui échoue est relancé une fois (`--retries=1`, quoi qu'en dise la configuration Playwright du dépôt). S'il passe alors, il est `flaky`.
- Tous les tests d'un fichier tournent : un fichier de plusieurs tests les garde donc tous.
- L'exécution est gardée avec l'origine `manual`, sans session.
- Le lancement tourne dans le processus de l'API, qui héberge les sessions, et passe à son tour avec elles : il est refusé pendant qu'une session tourne, et une session ouverte pendant qu'il tourne attend qu'il ait fini.

La réponse, `202`, est le lancement tel qu'il a démarré : `startedAt`, `environment` et `paths`.

### Suivre un lancement

```http
GET /api/launches
```

La réponse dit deux choses :

- `running` : le lancement en cours, avec sa progression `progress` une fois le runner démarré. C'est le `total` des tests qu'il exécute, une fois que le runner les a listés, puis chaque test terminé, `finished` (`path`, `title`, `verdict`), dans l'ordre où ils ont fini. Un reporter que l'instance donne au runner les écrit dans `<stateDir>/launches/launch-<date>/progress.jsonl`.
- `last` : le dernier lancement terminé dans ce processus, avec `endedAt` et soit l'identifiant de l'exécution gardée, `execution`, soit l'échec, `failure`, qui dit pourquoi il n'en a gardé aucune : les dépendances ou les navigateurs n'ont pas pu être installés, une adresse de l'environnement n'a pas répondu, le runner n'a écrit aucun rapport, ou la base a refusé l'exécution.

Ni l'un ni l'autre n'est conservé : l'API les oublie à son arrêt, et l'exécution reste.

Les formes des corps sont les types `LaunchRequest`, `TestLaunch` et `LaunchState` de `@open-qa-stack/domain/sessions`.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | `limit` n'est pas un nombre de 1 à 100, `before` est vide, `outcome` n'est ni `failing` ni `passing`, `origin` n'est aucune des quatre, `campaign` est vide, ou `since` n'est pas une date ISO 8601 ; pour un lancement, `paths` n'est pas une liste d'au plus 500 fichiers à l'intérieur du dépôt de tests, ou `environment` n'est pas une chaîne. |
| `unknown_execution` | `404` | L'exécution de la route, ou celle que nomme `before`, n'est pas gardée par l'instance. |
| `qualification_refused` | `422` | Le corps d'une qualification ne nomme aucun test, ou aucune des cinq qualifications, ou un commentaire vide ou de plus de 600 caractères ; ou l'exécution n'a aucun test en échec de ce chemin et de ce titre. Le détail dit quoi fournir. |
| `launch_refused` | `409` | Impossible de lancer des tests maintenant : une session ou un autre lancement tourne, l'instance s'arrête, ou l'environnement n'est pas l'un de ceux que déclare la configuration, ou est omis alors qu'elle en déclare plusieurs. Le détail dit lequel, et quoi faire. |
| `invalid_configuration`, `no_configuration` | `422`, `404` | La configuration en vigueur n'est pas valide, ou il n'y en a pas : voir [la configuration](configuration.md#problèmes). |
| `unavailable` | `503` | L'API a démarré sans dépôt de tests : elle ne lance aucun test. |
