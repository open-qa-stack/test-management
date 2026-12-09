# Configuration

[English](../../en/api/configuration.md) · **Français**

Ces routes lisent et modifient la configuration d'une instance : ses applications et leurs environnements, ce qu'on sait d'elles, le modèle, l'autonomie des agents, la façon dont les tests sont conçus et où ils vont. C'est ce que contient `oqas.json`. La console web modifie la configuration par ces routes.

```http
GET /api/configuration

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"revision":{"number":3,"recordedAt":"2026-11-18T09:12:45.120Z","origin":"console","fileDigest":"9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08","document":{"formatVersion":1,"applications":[…],"knowledge":[],"model":{…}}},"file":"in_step"}
```

## Comment elle est gardée

- **La base est la seule source.** L'instance y garde la configuration sous forme de révisions. Chaque révision est le document entier, avec sa date et son origine.
- **`oqas.json` est une copie.** Le `oqas.json` du dépôt de tests donné à l'API fournit à l'instance sa première révision. Ensuite, il n'est repris ou écrit que lorsqu'un client le demande.

Avec ces routes, vous lisez la configuration en vigueur et son historique, vérifiez une modification sans l'enregistrer, en enregistrez une, et reprenez ou écrivez le fichier. Chaque route est l'une des [opérations sur la configuration](../contributing/engine.md#les-opérations-sur-la-configuration) du moteur, exprimée en HTTP.

Les formes de tous les corps sont les types de `@open-qa-stack/domain/sessions` ; le document est la configuration [telle que la contient `oqas.json`](../use/configuration.md). Un client ignore un champ ou une valeur qu'il ne connaît pas.

| Route | Réponse |
|---|---|
| `GET /api/configuration` | La révision en vigueur, et l'état de `oqas.json` par rapport à elle. |
| `GET /api/configuration/revisions` | Les révisions, la plus récente d'abord, sans leurs documents. |
| `POST /api/configuration/validation` | Les erreurs d'une configuration, sans rien enregistrer. |
| `POST /api/configuration/revisions` | Enregistre une modification comme révision en vigueur ; aucun fichier n'est écrit. |
| `POST /api/configuration/synchronisation` | Reprend `oqas.json` tel qu'il est comme révision en vigueur. |
| `PUT /api/configuration/file` | Écrit la révision en vigueur dans `oqas.json`. |
| `GET /api/configuration/agents` | Le prompt de chaque agent tel que le code l'écrit, avec ses variables et son SHA-256, qu'un prompt de l'équipe remplace. |
| `GET /api/configuration/charter` | Les règles de la charte de test par défaut — identifiant, énoncé, justification, source — que `charter` de la configuration écarte ou complète. |
| `POST /api/configuration/model-connection` | Teste une connexion au modèle telle qu'elle est en brouillon, sans rien enregistrer. |
| `POST /api/configuration/address-check` | Teste qu'une adresse d'environnement répond, telle qu'elle est saisie, sans rien enregistrer. |
| `GET /api/repository` | L'état du dépôt de tests : son dossier, un dépôt git, avec un commit, et un projet Playwright. |
| `POST /api/repository/preparation` | Prépare le dépôt de tests à partir de la configuration en vigueur. |
| `GET /api/secrets` | Les variables que nomme la configuration en vigueur, et d'où vient la valeur de chacune ; jamais une valeur. |
| `PUT /api/secrets/{name}` | Enregistre la valeur de l'une d'elles, sur la machine de l'instance, hors du dépôt de tests. |

Les lectures, les prompts des agents, les variables, et les tests d'une connexion et d'une adresse sont servis avec `cache-control: no-store`. Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Secrets

Ni le fichier ni la base ne contiennent de secret. Un mot de passe, une clé ou une chaîne de connexion est désigné par la variable qui le contient (`usernameEnv`, `passwordEnv`, `apiKeyEnv`, `connectionStringEnv`), et seul le nom est gardé dans la configuration. Une configuration qui nomme une variable sans valeur est valide, et enregistrée ; une exécution dit ce qui manque.

La valeur d'une variable vient de l'un de deux endroits :

1. **L'environnement du processus**, qui l'emporte, comme dans une CI.
2. **Sinon, la valeur qu'une personne a saisie** dans la console ou dans un terminal. L'instance la garde sur sa machine, dans le dossier d'état du dépôt de tests : `.oqas/secrets/values.json`, que seul son propriétaire lit, dans un dossier dont le propre `.gitignore` l'exclut de git.

Les exécutions lisent l'environnement, complété par ces valeurs, au début de chaque exécution. Une valeur enregistrée par un autre processus (une commande dans un autre terminal) est donc lue par l'exécution suivante. Aucune route ne rend une valeur.

```http
GET /api/secrets

HTTP/1.1 200 OK
cache-control: no-store

{"secrets":[{"name":"SHOP_DB_URL","kind":"connection_string","paths":["/knowledge/1/connectionStringEnv"],"source":"missing"}]}
```

Chaque variable est listée une fois, dans l'ordre du fichier, avec :

- `kind` : `model_key`, `connection_string`, `account_username`, `account_password` ou `api_key` ;
- `paths` : chaque clé qui la nomme ;
- `source` : `environment`, `saved` ou `missing`.

Une instance sans configuration n'en liste aucune.

```http
PUT /api/secrets/SHOP_DB_URL
content-type: application/json

{"value":"postgres://…"}

HTTP/1.1 204 No Content
```

Une valeur enregistrée remplace celle enregistrée avant. Elle est refusée :

- pour une variable que la configuration en vigueur ne nomme pas : `404 unknown_secret` ;
- quand elle est vide, ou que l'environnement de l'instance définit la variable : `409 secret_refused` ;
- par une API démarrée sans dépôt de tests : `503 unavailable`.

## La configuration en vigueur

`GET /api/configuration`, montré en haut de cette page, répond :

| Champ | Valeur |
|---|---|
| `revision` | La révision en vigueur, la dernière enregistrée ; absente sur une instance qui n'en a pas encore. |
| `revision.number` | Son numéro, à partir de 1. Une modification part de lui. |
| `revision.recordedAt` | Quand elle a été enregistrée, en date ISO 8601. |
| `revision.origin` | `file`, reprise de `oqas.json` ; `console`, une modification enregistrée par cette API ; `command`, une modification enregistrée par une commande du terminal, comme `oqas model set`. |
| `revision.fileDigest` | L'empreinte SHA-256 du `oqas.json` qui la contient. |
| `revision.document` | La configuration. |
| `file` | `in_step` quand `oqas.json` contient la révision en vigueur ; `changed` quand il en diffère, ou n'a jamais été repris ; `missing` quand il ne peut pas être lu, ou que l'API n'a reçu aucun dépôt de tests. |

Lire ne change rien. Le fichier n'est lu que :

- quand l'instance ne garde encore aucune révision (l'API démarre dessus, ou une session démarre) ;
- quand un client le demande avec `POST /api/configuration/synchronisation`.

L'historique liste les révisions, la plus récente d'abord, sans leurs documents :

```http
GET /api/configuration/revisions

HTTP/1.1 200 OK
cache-control: no-store

{"items":[{"number":3,"recordedAt":"2026-11-18T09:12:45.120Z","origin":"console","fileDigest":"9f86…"},{"number":2,"recordedAt":"2026-11-18T08:40:02.008Z","origin":"file","fileDigest":"e3b0…"}]}
```

## Vérifier une modification

```http
POST /api/configuration/validation
content-type: application/json

{"formatVersion":1,"applications":[],"knowledge":[],"model":{…}}

HTTP/1.1 200 OK

{"errors":[{"kind":"structure","path":"/applications","rule":"too-few-items","message":"Too few items."}]}
```

Le corps est la configuration elle-même. La réponse liste toutes les erreurs que trouvent le schéma de `oqas.json` et ses règles, l'environnement mis à part. Chaque erreur a :

- son `kind` ;
- son `path` : un JSON Pointer vers le champ en faute, `""` pour le document entier ;
- sa `rule` et son `message`, tels que [le fichier de configuration](../use/configuration.md#validation) les décrit.

Un client affiche chaque erreur à côté de son champ. Une liste vide signifie une configuration valide. Rien n'est enregistré.

## Tester la connexion au modèle

```http
POST /api/configuration/model-connection
content-type: application/json

{"mode":"github","model":""}

HTTP/1.1 200 OK

{"state":"connected","account":"octo","models":[{"id":"gpt-5","name":"GPT-5","vision":true,"reasoningEfforts":["low","high"]}]}
```

Le corps est la section `model` d'une configuration telle que la personne la rédige. Le nom du modèle peut encore être vide, puisque c'est le test qui permet de le choisir. À côté de ses clés, `key` porte une clé que la personne a saisie sans l'enregistrer encore, essayée à la place de celle que contient la variable.

La réponse dit ce que le test a trouvé, dans `state` :

| `state` | Quand | Avec |
|---|---|---|
| `connected` | Le modèle répond. | `account`, le compte GitHub, pour un modèle de GitHub Copilot ; `models`, ce que propose la connexion, chacun avec son `id`, son `name`, s'il lit les images (`vision`) quand la connexion le dit, et les efforts de raisonnement qu'il accepte. Sans `models`, le serveur ne donne pas de liste : la personne saisit le nom. |
| `signed-out` | Aucun compte GitHub n'est connecté sur la machine qui exécute l'API, ni par la GitHub CLI ni par la Copilot CLI. | — |
| `no-models` | Le compte GitHub est connecté, et Copilot ne lui propose aucun modèle : il n'a pas d'abonnement Copilot, ou son organisation ne lui en autorise aucun. | `account` |
| `key-missing` | Aucune clé n'a été saisie, et la variable qui contient la clé d'un fournisseur n'a pas de valeur, ni dans l'environnement des exécutions ni enregistrée ; le serveur n'est pas interrogé. | `variable` |
| `key-refused` | Le serveur a répondu `401` ou `403` à la liste de ses modèles. | `status` |
| `unreachable` | Rien n'a répondu à l'adresse du serveur dans les 10 secondes. | `url` |

Comment chaque sorte de modèle est vérifiée :

- **Un modèle de GitHub Copilot** est vérifié avec le compte connecté sur la machine. L'API ne lit aucun jeton : le SDK de Copilot trouve le compte lui-même.
- **Une clé de fournisseur** est vérifiée en listant les modèles du serveur, `GET <baseUrl>/models`, avec la clé que contient la variable.

Rien n'est enregistré.

## Tester une adresse d'environnement

```http
POST /api/configuration/address-check
content-type: application/json

{"address":"https://shop.test/login"}

HTTP/1.1 200 OK

{"state":"answers","url":"https://shop.test/login","status":500}
```

Le corps contient l'adresse telle que la personne l'a saisie : l'adresse de l'interface d'un environnement, ou de l'une de ses API, enregistrée ou non.

- Toute réponse HTTP dans les dix secondes, quel que soit son statut, signifie que l'adresse répond. Une redirection n'est pas suivie.
- Le test n'écrit rien, ne cartographie rien et n'appelle aucun modèle.
- L'adresse est renvoyée sans le nom et le mot de passe qu'elle peut porter.

La réponse dit ce que le test a trouvé, dans `state` :

| `state` | Quand |
|---|---|
| `answers` | Une réponse HTTP est arrivée à temps, avec son `status`. |
| `malformed` | Le texte n'est pas une adresse `http` ou `https`. |
| `unknown-host` | Aucune machine ne porte le nom de l'adresse : souvent une faute de frappe. |
| `refused` | La machine a refusé la connexion : rien n'écoute sur ce port. |
| `timeout` | Rien n'a répondu dans les dix secondes. |
| `unreachable` | La connexion a échoué autrement, ce que `code` nomme quand le système le dit. |

## Enregistrer une modification

```http
POST /api/configuration/revisions
content-type: application/json

{"basedOn":3,"document":{"formatVersion":1,…}}

HTTP/1.1 201 Created

{"revision":{"number":4,"origin":"console",…},"file":"changed"}
```

| Champ | Valeur |
|---|---|
| `basedOn` | Le numéro de la révision dont part la modification : la révision en vigueur que le client a lue ; `0` sur une instance qui n'en a pas. |
| `document` | La configuration telle qu'elle doit être. |

La modification devient une révision d'origine `console`, et aucun fichier n'est écrit : `oqas.json` en diffère alors, jusqu'à ce qu'un client l'écrive. La réponse est la configuration telle qu'elle est maintenant.

**La concurrence est optimiste.** Une modification partie d'une révision qu'une autre a remplacée depuis (une autre personne a enregistré, ou le fichier a été repris) est refusée avec `409` `stale_revision`. Le client relit alors la configuration.

## Reprendre et écrire le fichier

`oqas.json` est la configuration gardée avec les tests dans git, ou donnée à l'intégration continue. Une personne peut la modifier dans un éditeur, ou par un checkout. L'instance ne la relit pas d'elle-même ; un client demande l'une de deux choses, chacune en une requête :

- **Reprendre le fichier** : `POST /api/configuration/synchronisation` reprend `oqas.json` comme révision en vigueur, d'origine `file`, quand il en diffère.
- **Écrire le fichier** : `PUT /api/configuration/file` écrit la révision en vigueur par-dessus ce que contient `oqas.json`, ses clés dans l'ordre que déclare le schéma et indentées de deux espaces. Le même document donne toujours le même texte, donc le diff du fichier dans git montre ce qui a changé. La révision en vigueur ne change pas.

```http
POST /api/configuration/synchronisation

HTTP/1.1 200 OK

{"revision":{"number":4,"origin":"file",…},"file":"in_step"}
```

Chacune répond la configuration telle qu'elle est maintenant.

- La synchronisation enregistre une nouvelle révision quand le fichier diffère. Elle laisse la révision en vigueur telle quelle quand le fichier ne diffère pas, ou ne peut pas être lu.
- Un fichier qui n'est pas une configuration valide est refusé avec `422` `invalid_configuration` et ses erreurs, et la révision en vigueur reste telle quelle. Corrigez le fichier, puis reprenez-le.
- Écrire le fichier sur une instance qui n'a pas de révision reçoit `404` `no_configuration`, et sur une API sans dépôt de tests `503` `unavailable`.

## Préparer le dépôt de tests

D'abord, voyez où en est le dépôt de tests :

```http
GET /api/repository
```

```json
{ "folder": "/work/shop-tests", "git": "none", "playwright": false }
```

| Champ | Valeur |
|---|---|
| `folder` | Le chemin absolu du dépôt de tests sur la machine de l'instance, là où le projet est écrit. |
| `git` | `none` quand le dossier n'est pas un dépôt git, `empty` quand c'en est un sans commit, `ready` quand il en a un. |
| `playwright` | S'il contient un `playwright.config.ts`. |

Une API sans dépôt de tests répond `503` `unavailable`.

Puis préparez-le :

```http
POST /api/repository/preparation
```

```json
{ "created": ["package.json", "playwright.config.ts"], "kept": [], "committed": true }
```

Elle fait ce que fait [`oqas --init`](../use/command.md#initialiser-un-dépôt-de-tests), à partir de la révision en vigueur :

- elle écrit les fichiers d'un projet Playwright qui manquent, et garde ceux que le dépôt a déjà ;
- dans un dossier qui n'était pas un dépôt git, elle en crée un et commite ce qu'elle a créé, avec `oqas.json` quand le dépôt en contient un. `committed` l'indique.

La console l'appelle une fois la première révision enregistrée. Une instance sans configuration reçoit `404` `no_configuration`, et une sans dépôt de tests `503` `unavailable`.

## Problèmes

| Code | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le corps n'est pas un corps que la route lit : un champ que la route ne connaît pas, `basedOn` qui n'est pas un entier à partir de 0, `document` ou le corps d'une validation qui n'est pas un objet JSON, le corps d'un test de connexion qui n'est pas une section `model` que la configuration accepte, ou dont la `key` n'est pas un texte ; le corps d'une valeur qui n'est pas un objet dont `value` est un texte. |
| `stale_revision` | `409` | La modification part d'une révision qu'une autre a remplacée depuis, ou d'une révision qui n'existe pas. |
| `invalid_configuration` | `422` | La modification, ou le fichier à reprendre, n'est pas une configuration valide. Le problème porte `errors`, chaque erreur à sa place, comme une validation les liste. |
| `no_configuration` | `404` | Une synchronisation sur une instance qui n'a pas de révision, ni de `oqas.json` d'où en reprendre une ; l'écriture du fichier sur une instance qui n'a pas de révision. |
| `unknown_secret` | `404` | Une valeur donnée pour une variable que la configuration en vigueur ne nomme pas. |
| `secret_refused` | `409` | Une valeur vide, ou pour une variable que l'environnement de l'instance définit. |
| `unavailable` | `503` | Le fichier demandé à une API démarrée sans dépôt de tests ; ou la base est injoignable. |

## Ce qu'appellent les routes

| Route | Opération |
|---|---|
| `GET /api/configuration` | `view()` |
| `GET /api/configuration/revisions` | `revisions()` |
| `POST /api/configuration/validation` | `check(document)` |
| `POST /api/configuration/revisions` | `save(document, basedOn)`, puis `view()` |
| `POST /api/configuration/synchronisation` | `synchronise()`, puis `view()` |
| `PUT /api/configuration/file` | `restore()`, puis `view()` |
| `POST /api/configuration/model-connection` | `check(model, key)` de `ModelConnection` |
| `GET /api/secrets` | `list()` de `Secrets` |
| `PUT /api/secrets/{name}` | `save(name, value)` de `Secrets` |
