# Campagnes

[English](../../en/api/campaigns.md) · **Français**

Une campagne est un ensemble de tests du dépôt, choisis un par un, que vous exécutez contre un seul environnement entre le moment où vous les figez et celui où vous fermez la campagne. Elle répond à la question « tout ce qu'on avait prévu de vérifier est-il passé ? » avant une livraison.

Un scénario court :

1. `POST /api/campaigns` planifie la campagne « Recette 4.2 » sur `local`.
2. `PUT /api/campaigns/<id>/tests` choisit ses tests.
3. `POST /api/campaigns/<id>/readiness` les fige.
4. `POST /api/campaigns/<id>/launches` les exécute ; relancez avec `{ "only": "failed" }` après une correction.
5. `POST /api/campaigns/<id>/closure` la ferme quand vous avez fini.

## Où vivent les choses

- Les tests et leurs étiquettes vivent dans le dépôt de tests, où la console les filtre pour que vous puissiez choisir.
- La campagne elle-même, son état, ses tests et ses exécutions, vit dans la base de l'instance.
- Le résultat d'un test dans une campagne n'est pas conservé à part : il est lu dans les exécutions de la campagne.

## Routes

| Route | Réponse |
|---|---|
| `GET /api/campaigns` | Toutes les campagnes, la plus récemment planifiée d'abord, avec le nombre de ses tests arrivés à chaque verdict. |
| `POST /api/campaigns` | Planifie une campagne ; `201` avec elle. |
| `GET /api/campaigns/<id>` | La campagne, avec le résultat de chacun de ses tests. |
| `PUT /api/campaigns/<id>/tests` | Choisit ses tests, à la place de ceux choisis avant, tant qu'elle est planifiée. |
| `POST /api/campaigns/<id>/readiness` | Fige ses tests : elle devient `ready`. |
| `POST /api/campaigns/<id>/launches` | Lance ses tests : tous, ou seulement ceux en échec ou pas encore exécutés ; `202` avec le lancement. Son premier lancement la passe `in_progress`. |
| `POST /api/campaigns/<id>/closure` | La ferme, définitivement. |

- Chaque lecture est servie avec `cache-control: no-store`.
- Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).
- Les formes des corps sont les types `CampaignList`, `Campaign`, `CampaignProgress` et `TestLaunch` de `@open-qa-stack/domain/sessions`.

## La vie d'une campagne

```
planned ──readiness──▶ ready ──first launch──▶ in_progress ──closure──▶ closed
```

| État | Ce qu'il veut dire |
|---|---|
| `planned` | Ses tests sont choisis, et peuvent l'être à nouveau. `GET /api/campaigns/<id>` les liste, aucun exécuté. |
| `ready` | Ses tests sont figés : un test retiré du dépôt ensuite reste dans la campagne. Une campagne sans aucun test choisi est refusée. |
| `in_progress` | Dès son premier lancement. Vous pouvez la relancer autant de fois que vous voulez. |
| `closed` | Définitif. Une campagne n'est jamais rouverte : planifiez-en une autre. |

Une campagne n'est fermée qu'une fois qu'aucun de ses lancements ne tourne, pour que ses résultats soient figés : une fermeture demandée pendant qu'un lancement tourne est refusée, tout comme la seconde de deux fermetures simultanées.

Tout autre changement est refusé avec `campaign_refused`, dont le détail nomme les deux états.

## Planifier une campagne

```http
POST /api/campaigns
content-type: application/json

{ "name": "Recette 4.2", "environment": "local" }
```

| Champ | |
|---|---|
| `name` | Le nom que lui donne une personne ; 200 caractères au plus, espaces autour retirés. |
| `environment` | L'environnement contre lequel ses tests tournent. Il est vérifié au lancement de ses tests. |
| `objective` | À quoi elle sert. Absent quand rien n'est dit, comme chaque champ ci-dessous. |
| `targetVersion` | La version de l'application qu'elle teste. La console l'affiche à côté de l'environnement de ses exécutions. |
| `startsOn`, `endsOn` | Le premier et le dernier jour où elle est censée tourner, comme `2026-12-01`. Rien ne la démarre ni ne l'arrête ces jours-là. Un jour qui n'existe pas au calendrier, ou un dernier jour avant le premier, est refusé avec `campaign_refused`. |
| `owner` | Qui en répond, en texte libre. |

- Chacun de ces détails fait 500 caractères au plus.
- Ils sont donnés une fois, quand la campagne est planifiée.
- La campagne est planifiée sans test : vous les choisissez ensuite.

## Choisir ses tests

```http
PUT /api/campaigns/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44/tests
content-type: application/json

{ "tests": [{ "path": "apps/policy-management/tests/policies/policy-view.spec.ts", "title": "View an existing policy" }] }
```

- `tests` liste les tests de la campagne, 2000 au plus, chacun par le chemin de son fichier et son titre, comme les liste [les tests du dépôt](tests.md).
- Ils remplacent ceux choisis avant.
- La réponse est la campagne, ses tests triés par chemin puis par titre, chacun une fois.
- Une campagne qui n'est plus planifiée, ou un test que le dépôt ne contient pas, est refusé avec `campaign_refused`, dont le détail nomme le test.

## Le résultat de chaque test

```http
GET /api/campaigns/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44
```

| Champ | |
|---|---|
| `campaign` | La campagne : `id`, `name`, `environment`, les détails donnés à sa planification, `status`, `createdAt`, `readyAt`, `closedAt`, et ses `tests`. |
| `results[]` | Chaque test, par `path` et `title`, avec son `verdict` dans la dernière exécution de la campagne qui l'a fait tourner (`passed`, `failed`, `flaky` ou `skipped`), avec cette exécution et sa date ; ou `not_run` quand aucune ne l'a fait tourner. |

Un lancement exécute les fichiers des tests de la campagne, comme le fait [le lancement de tests](executions.md#lancer-des-tests), à son tour avec les sessions. Son exécution a l'origine `campaign` et nomme la campagne.

Un test est retrouvé dans une exécution par le chemin de son fichier et ses titres, tels que le runner les rapporte. Un lancement exécute des fichiers entiers : les autres tests d'un fichier, à côté de ceux de la campagne, ne comptent pas.

## Lancer ses tests

```http
POST /api/campaigns/5b0c8f2e-6a51-4d1e-9a3f-2c7d1e0b9a44/launches
content-type: application/json

{ "only": "failed" }
```

- Sans corps, ou avec `{}`, tous les tests de la campagne tournent.
- `only` limite le lancement aux tests dont le verdict dans la campagne est `failed`, ou `not_run`.
- Un lancement qui n'exécuterait aucun test est refusé avec `campaign_refused`.
- Pendant qu'il tourne, [`GET /api/launches`](executions.md#lancer-des-tests) dit où il en est, test par test.

## Si une campagne passe

Une campagne n'a pas de critère propre :

- elle **passe** quand chacun de ses tests est passé dans sa dernière exécution, du premier coup ou à une nouvelle tentative (un lancement relance une fois un test en échec, et celui qui passe alors est `flaky`) ;
- elle **ne passe pas** dès qu'un test a échoué, a été ignoré, ou n'a pas été exécuté.

Le verdict n'est pas conservé à part. Il est lu à partir du résultat de ses tests, par `campaignVerdict` de `@open-qa-stack/domain/sessions`. Une campagne fermée, qui n'est plus jamais lancée, le garde.

## La liste des campagnes

Chaque élément de `GET /api/campaigns` est une campagne avec `counts` : combien de ses tests sont `passed`, `failed`, `flaky`, `skipped` ou `not_run`. Pour une campagne encore planifiée, ce sont les tests choisis, aucun exécuté.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le plan n'est pas valide : le détail nomme le champ en cause. |
| `unknown_campaign` | `404` | L'instance ne garde aucune campagne sous cet identifiant. |
| `campaign_refused` | `409` | Un changement que son état n'autorise pas, un test que le dépôt ne contient pas, ou aucun test choisi quand elle devient prête. |
| `launch_refused` | `409` | Impossible de lancer ses tests maintenant : une session ou un autre lancement tourne, ou son environnement n'est pas déclaré. |
