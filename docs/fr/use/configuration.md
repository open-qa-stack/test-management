# Fichier de configuration

[English](../../en/use/configuration.md) · **Français**

`oqas.json` dit à Open QA Stack quoi tester et comment. Il se trouve à la racine de votre dépôt de tests et décrit les applications à tester, ce que l'on sait d'elles, où vont les tests, quel modèle utiliser et jusqu'où les agents peuvent aller seuls. Vous l'écrivez une fois, et chaque run, en mode solo ou sur une instance, part de lui.

Une instance garde sa propre configuration dans sa base de données ; ce fichier lui donne sa première révision, et il est relu ou écrit quand une personne le demande (voir [la configuration d'une instance](#la-configuration-dune-instance)). Une instance peut aussi importer ce même fichier.

## Un premier exemple

Une application web avec son API, son contrat OpenAPI et sa base de données, et un modèle servi sur votre machine :

```json
{
  "formatVersion": 1,
  "applications": [
    {
      "id": "customer-self-service",
      "name": "Customer Self-Service",
      "type": "web-and-api",
      "authentication": {
        "method": "form",
        "accounts": [{ "name": "demo", "usernameEnv": "CSS_DEMO_USERNAME", "passwordEnv": "CSS_DEMO_PASSWORD" }]
      },
      "environments": [
        {
          "name": "local",
          "uiUrl": "http://localhost:3000",
          "apis": [{ "name": "customer-self-service-backend", "baseUrl": "http://localhost:8080" }]
        }
      ]
    }
  ],
  "knowledge": [
    {
      "id": "customer-self-service-api",
      "type": "openapi",
      "url": "http://localhost:8080/v3/api-docs",
      "attachments": [{ "application": "customer-self-service", "environment": "local", "api": "customer-self-service-backend" }]
    },
    {
      "id": "customer-self-service-db",
      "type": "postgresql",
      "connectionStringEnv": "CUSTOMER_SELF_SERVICE_DB_URL",
      "attachments": [{ "application": "customer-self-service", "environment": "local" }]
    }
  ],
  "model": {
    "mode": "provider-key",
    "provider": "openai",
    "baseUrl": "http://localhost:1234/v1",
    "model": "local-model",
    "apiKeyEnv": "OQAS_MODEL_API_KEY"
  },
  "autonomy": { "level": "autonomous" }
}
```

L'identifiant du modèle dans les exemples est provisoire, en attendant le choix d'un modèle local. Un exemple complet pour une cible de trois applications se trouve dans [`examples/lakeside-mutual/oqas.json`](../../../packages/domain/examples/lakeside-mutual/oqas.json) de `@open-qa-stack/domain`.

## Le format du fichier

- Le fichier est du JSON, éventuellement précédé d'une marque d'ordre des octets (BOM).
- Son schéma JSON (draft 2020-12) est [`schema/oqas.schema.json`](../../../packages/domain/schema/oqas.schema.json) de `@open-qa-stack/domain`. Faites-y pointer la clé facultative `$schema` pour profiter de la complétion dans votre éditeur.

## Les secrets restent hors du fichier

Le fichier ne contient jamais de mot de passe, de jeton, de clé ni de chaîne de connexion. Partout où il en faut un, le fichier nomme une variable d'environnement, et la commande lit la valeur au moment du run.

- Un nom de variable doit correspondre à `^[A-Z_][A-Z0-9_]*$`. Tout le reste est refusé, et la valeur refusée n'est jamais répétée dans une erreur.
- La règle ne vérifie que la forme du nom. Un secret qui ressemble par hasard à un nom de variable (par exemple `ABC123`) ne peut pas être distingué : gardez les valeurs hors du fichier.
- Une clé écrite deux fois dans le même objet est refusée, pour que rien ne puisse se cacher derrière une occurrence ultérieure.

## Validation

`validateConfig(content, env)` prend le contenu du fichier et l'environnement, et renvoie soit la configuration résolue, soit une liste d'erreurs. Elle ne lit aucun fichier et n'ouvre aucune connexion réseau ni base de données ; vérifier qu'une source de connaissance répond est une étape à part.

Chaque erreur porte :

- un `kind` ;
- un `path` : un JSON Pointer vers l'endroit fautif, `""` pour le document entier ;
- une `rule` ;
- un `message`. Les messages ne répètent jamais une valeur lue dans le fichier ou dans l'environnement. Ils peuvent nommer une clé que le schéma définit, ou une variable d'environnement que le fichier référence.

| Kind | Rules |
|---|---|
| `syntax` | `json` |
| `structure` | `required`, `unknown-key`, `duplicate-key`, `wrong-type`, `empty-value`, `too-few-items`, `too-few-keys`, `below-minimum`, `unknown-variant`, `retired-level`, `retired-key`, `format-version`, `slug`, `env-var-name`, `charter-rule-id`, `container-name`, `page-path`, `digest`, `openapi-source`, `document-source`, `logs-source`, `duplicate`, `ui-url-required`, `url-absolute`, `url-scheme`, `url-credentials`, `path-absolute`, `path-outside-root`, `path-invalid` |
| `reference` | `unknown-reference`, `api-without-environment` |
| `environment` | `env-var-missing` |

`resolvedConfig(document)` donne une configuration que la validation a acceptée, avec toutes les valeurs par défaut appliquées, comme le fait `validateConfig`.

## La configuration d'une instance

Une instance garde sa configuration dans sa base de données, sa seule source, sous forme de révisions. Chaque révision contient :

- le document entier, tel que ce fichier le contient ;
- sa date ;
- son origine : `file`, `console` ou `command` ;
- l'empreinte SHA-256 du fichier qui la contient, qui dit si ce fichier en diffère.

Ce fichier est une copie : il donne à une instance sa première révision, et il est relu ou écrit quand une personne le demande. Les types et le port du magasin qui garde les révisions sont dans `src/configuration-life/` de `@open-qa-stack/domain` ; les opérations sur elles sont dans [le moteur](../contributing/engine.md#les-opérations-sur-la-configuration).

Les documents des sources déclarées `stored` sont gardés dans la même base, à part des révisions : une révision déclare une source, et ses documents y sont téléversés. Leurs types, les règles d'un téléversement, les refus et le port du magasin qui les garde sont dans `src/knowledge-documents/`.

| Fonction ou type | Ce qu'il fait |
|---|---|
| `revisionDocument(content)` | Lit un fichier destiné à devenir une révision, validé comme ci-dessus sauf pour l'environnement : une révision nomme les variables que ses runs lisent, et c'est le run qui dit si elles sont définies. |
| `configurationText(document)` | Écrit une configuration comme elle s'écrit dans ce fichier : ses clés dans l'ordre où le schéma les déclare, indentées de deux espaces, avec un saut de ligne final. Le même document donne toujours le même texte, pour que le diff du fichier montre ce qui a changé. |
| `fileStateOf(revision, digest)` | Dit où en est le fichier par rapport à la révision en vigueur : `in_step`, `changed` quand il en diffère, ou `missing`. |
| `StaleRevisionError`, `InvalidConfigurationError`, `NoConfigurationError` | Les refus de la configuration, que chaque présentation formule à sa façon. |

## Clés

Types utilisés ci-dessous :

- un *slug* correspond à `^[a-z0-9]+(-[a-z0-9]+)*$` ;
- une *variable* est le nom d'une variable d'environnement ;
- une *URL* est absolue, utilise `http` ou `https`, et ne porte ni nom d'utilisateur ni mot de passe ;
- un *chemin* est relatif à la racine du dépôt de tests, ne peut pas en sortir, et ne contient aucun caractère de contrôle.

### Racine

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `$schema` | chaîne : un chemin relatif, ou une URL | non | `"./node_modules/@open-qa-stack/domain/schema/oqas.schema.json"` |
| `formatVersion` | `1` | oui | `1` |
| `language` | `en` ou `fr` | non, `en` par défaut | `"fr"` |
| `applications` | tableau d'[applications](#application), au moins une | oui | voir plus bas |
| `knowledge` | tableau de [sources de connaissance](#connaissances), éventuellement vide | oui | `[]` |
| `repository` | [organisation du dépôt](#dépôt) | non | `{ "journeysDir": "journeys" }` |
| `charter` | [modifications de la charte de tests](#charte) | non | voir plus bas |
| `cartography` | [comment les sources sont cartographiées](#cartographie) | non | `{ "concurrency": 2 }` |
| `design` | [comment les tests sont conçus](#conception) | non | `{ "reviewPlan": false }` |
| `model` | [connexion au modèle](#modèle) | oui | voir plus bas |
| `agents` | [ce que l'équipe demande à chaque agent](#agents) | non | `{ "writer": { "instructions": "Name the pages as the business does." } }` |
| `autonomy` | [niveau d'autonomie](#autonomie) | non, `bounded` avec dix minutes par tâche par défaut | `{ "level": "autonomous" }` |

`formatVersion` est la version du format de fichier, indépendante de la version du produit.

`language` est la langue dans laquelle le produit vous parle, sous forme d'étiquette BCP 47. Elle couvre :

- la console, et la conversation de la ligne de commande ;
- ce que disent les agents : leurs messages, les raisons qu'ils donnent, les remarques des relecteurs ;
- ce que la cartographie écrit des connaissances : les libellés et descriptions des domaines, les rôles des éléments et les fichiers des domaines. Leurs identifiants restent des slugs anglais.

Les instructions données aux agents, ainsi que les notes et refus du harnais, restent en anglais. La langue des tests est réglée à part, par [`testLanguage`](#conception).

### Application

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `id` | slug, unique | oui | `"policy-management"` |
| `name` | chaîne non vide | oui | `"Policy Management"` |
| `type` | `web`, `api` ou `web-and-api` | oui | `"web-and-api"` |
| `authentication.method` | `none` ou `form` | oui | `"form"` |
| `authentication.accounts` | tableau de [comptes](#compte) | non | voir plus bas |
| `resetCommand` | chaîne non vide | non | `"npm run reset-data"` |
| `resetInstructions` | chaîne non vide, 2000 caractères au plus | non | `"The page /admin/reset puts the demo data back with its button Reset."` |
| `environments` | tableau d'[environnements](#environnement), au moins un | oui | voir plus bas |
| `forbidden` | tableau de [zones interdites](#zone-interdite) | non | voir plus bas |

`resetCommand` est une commande shell qui remet les données de l'application dans leur état de départ.

- Avant chaque run des tests, le `global-setup.ts` du dépôt de tests la lance, pour l'environnement visé par les tests, sauf si cet environnement donne sa propre commande. Les tests peuvent alors modifier les données librement.
- Une commande qui échoue arrête le run avant son premier test, avec ce qu'elle a écrit.
- Donnez-la par environnement quand l'un d'eux est partagé et ne peut pas être réinitialisé.

`resetInstructions` explique, avec vos propres mots, comment les données sont remises en place là où aucune commande ne le fait : une page, un appel de l'API, un bouton. L'agent qui planifie la reçoit, et un scénario qui modifie des données les remet en place comme elle le dit, dans son étape de restauration. Là où `resetCommand` s'applique, elle n'est pas transmise : la réinitialisation s'en charge.

### Zone interdite

Ce que les personnes du projet interdisent aux agents dans une application :

- les pages d'un chemin ;
- un élément de toutes les pages ;
- ou une zone (un élément dont tous les éléments sont interdits) des pages d'un chemin.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `name` | chaîne non vide | oui | `"The deletion of an account"` |
| `page` | chemin depuis la racine de l'interface, `*` pour n'importe quels caractères | `page` ou `element` | `"/admin/*"` |
| `element` | l'un de `role` (avec `name`), `label`, `placeholder`, `testId` ou `text`, et `within` | `page` ou `element` | `{ "role": "button", "name": "Delete the account" }` |
| `environment` | nom d'un environnement de l'application | non, tous les environnements par défaut | `"staging"` |

Comment elles se combinent :

- `page` couvre les chemins que son motif prend en entier, sans la requête : `/admin/*` couvre `/admin/users`, pas `/admin`.
- Sans `element`, les pages couvertes sont interdites en entier. Sans `page`, l'élément est interdit sur toutes les pages.
- `element` désigne l'élément comme un test le trouve, avec les localisateurs que recommande la charte de tests : par rôle et nom accessible, par libellé, par placeholder, par test id ou par texte. Quand il se répète, `within` nomme la partie de la page où il se trouve (un rôle, et une partie de son nom).

Le harnais y tient les agents :

- Les outils de navigateur d'un agent n'ouvrent aucune page interdite. Ils n'agissent sur aucun élément d'une page interdite, ni sur un élément interdit, ni sur un élément situé dans une zone interdite. L'outil répond ce qui est interdit et que l'agent doit s'en passer, et rien n'est fait.
- Un test écrit par le concepteur est refusé quand il ouvre une page interdite ou utilise le localisateur d'un élément interdit. Ce qu'il fait à l'intérieur d'une zone ne se voit pas dans son code.

### Compte

Les comptes de test utilisés pour se connecter. Le format les range avec l'authentification de l'application ; les autres jeux de données de test ne sont pas pris en charge par cette version du format.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `name` | chaîne non vide | oui | `"demo"` |
| `usernameEnv` | variable | oui | `"CSS_DEMO_USERNAME"` |
| `passwordEnv` | variable | oui | `"CSS_DEMO_PASSWORD"` |

### Environnement

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `name` | chaîne non vide, unique dans l'application | oui | `"local"` |
| `uiUrl` | URL | pour `web` et `web-and-api` | `"http://localhost:3010"` |
| `exploration` | `read-only` ou `read-write` | non, `read-only` par défaut | `"read-write"` |
| `leftData` | `allowed`, `preferably-restored` ou `restored` | non, `preferably-restored` par défaut | `"restored"` |
| `allow` | `design` et `run`, chacun `true` ou `false` | non, les deux autorisés par défaut | `{ "design": false }` |
| `resetInstructions` | chaîne non vide, 2000 caractères au plus | non, celle de l'application par défaut | `"Remove the customers whose name starts with Oqas."` |
| `resetCommand` | chaîne non vide | non, celle de l'application par défaut | `"docker compose down -v && docker compose up -d --wait"` |
| `apis` | tableau d'[API nommées](#api-nommée) | non | voir plus bas |

`exploration` dit ce que l'agent qui explore l'interface peut faire dans cet environnement :

| Valeur | Ce que l'agent peut faire |
|---|---|
| `read-only` | Naviguer, chercher, filtrer et ouvrir des formulaires pour lire leurs champs. Le harnais refuse tout clic qui créerait, modifierait ou supprimerait des données. |
| `read-write` | Pour un environnement dont les données peuvent être modifiées : soumettre aussi les formulaires qui créent ou modifient des données, pour voir ce que répond l'application. Un clic qui supprimerait des données reste refusé. |

`leftData` dit ce que les tests peuvent laisser des données qu'ils écrivent dans cet environnement, quand aucune commande ne les réinitialise :

| Valeur | Ce que les tests peuvent laisser |
|---|---|
| `allowed` | N'importe quoi. |
| `preferably-restored` | Ce qu'ils peuvent remettre en place l'est ; sinon, ils écrivent sur des données à eux, comme un client qu'ils inscrivent eux-mêmes. |
| `restored` | Rien : chaque scénario qui écrit remet en place tout ce qu'il a modifié, ses propres données comprises. |

`allow` dit ce que les agents peuvent faire dans cet environnement : `design`, y écrire des tests ; `run`, y lancer des tests. Chacun est autorisé quand il est omis.

Open QA Stack n'est pas fait pour travailler contre la production. Un environnement contre lequel on ne doit pas écrire ni lancer de tests le dit. Une session qui écrit des tests, ou un lancement ou une campagne qui les exécute, est alors refusé avant de démarrer, avec un message qui nomme les applications qui l'interdisent et ce qu'il faut faire. Rien n'est refusé d'après l'adresse elle-même : c'est vous qui décidez.

`resetCommand` réinitialise les données de l'application dans cet environnement avant chaque run des tests, à la place de la [commande de l'application](#application). `resetInstructions` explique comment elles y sont remises en place, à la place de l'[explication de l'application](#application).

### API nommée

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `name` | chaîne non vide, unique dans l'environnement | oui | `"policy-management-backend"` |
| `baseUrl` | URL | oui | `"http://localhost:8090"` |
| `key` | [clé d'API](#clé-dapi) | non | voir plus bas |

### Clé d'API

La clé qu'une API de l'environnement demande à chaque appel. Elle appartient à l'environnement, comme un compte de test : le fichier nomme la variable qui la contient, jamais sa valeur.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `header` | nom d'en-tête | oui | `"Authorization"` |
| `prefix` | chaîne | non | `"Bearer "` |
| `valueEnv` | variable | oui | `"CUSTOMER_CORE_API_KEY"` |

L'agent qui explore l'API envoie l'en-tête à chaque appel, sans recevoir la clé, et une réponse qu'il lit ne la montre jamais. Les tests de l'API la reçoivent de leur projet Playwright, comme en-tête supplémentaire de la fixture `request`, pour qu'aucun test ne l'écrive.

### Connaissances

Une source de connaissance est ce que lisent les agents pour apprendre les applications : un contrat, une base de données, un document, du code source ou des journaux. Chaque source a un `id`, un `type`, les clés que son type exige, et ses `attachments` quand elle décrit des applications précises.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `id` | slug, unique | oui | `"policy-management-api"` |
| `type` | `openapi`, `postgresql`, `document`, `source-code` ou `logs` | oui | `"openapi"` |
| `attachments` | tableau de [rattachements](#rattachement) | non : omis, ou vide, pour une source de tout le projet | `[{ "application": "policy-management" }]` |
| `url` | URL, pour `openapi` ; exactement un de `url` et `path` | selon le type | `"http://localhost:8090/v3/api-docs"` |
| `path` | chemin, pour `openapi`, `document`, `source-code` et `logs` | selon le type | `"contracts/policy-management.json"`, `"specs/quotes.md"`, `"../policy-management"` |
| `stored` | `true`, pour `document` ; exactement un de `path` et `stored` | selon le type | `true` |
| `connectionStringEnv` | variable, pour `postgresql` | selon le type | `"POLICY_MANAGEMENT_DB_URL"` |
| `writes` | `none` ou `cleanup`, pour `postgresql` : si les agents peuvent essayer le SQL qui supprime ce qu'un test écrit, voir [le nettoyage d'un test](../agents/designer.md#le-nettoyage-dun-test-qui-écrit) | non, `none` par défaut | `"cleanup"` |
| `commands` | `none`, `git` ou `shell`, pour `source-code` | non, `git` par défaut | `"none"` |
| `container` | nom de conteneur, pour `logs` ; exactement un de `path` et `container` | selon le type | `"policy-management-backend"` |
| `engine` | `podman` ou `docker`, pour `logs` avec un `container` | avec `container` | `"podman"` |

Les autres types de connaissance prévus par le produit (contrats SOAP, tickets, jeux de données de test) ne sont pas pris en charge par cette version du format.

#### Chemins

- Le chemin d'un contrat ou d'un document reste dans le dépôt de tests.
- Le chemin d'un `document` est un fichier, lu comme du Markdown, ou un dossier, dont tous les fichiers Markdown sont lus : `"specs"`.
- Le chemin d'un dossier `source-code`, ou d'un fichier de journaux, peut sortir du dépôt de tests, puisque le code d'une application vit souvent dans un autre dépôt : `"../policy-management"`. Les outils de lecture et git des agents ne quittent jamais ce dossier.

#### Documents stockés

Une source `document` déclarée `"stored": true` contient des documents téléversés sur l'instance plutôt que des fichiers du dépôt de tests. La base de l'instance les garde, et elle seule.

- Chacun est un fichier Markdown de 1 000 000 octets au plus, du texte en UTF-8, nommé une seule fois dans sa source.
- Un téléversement en contient 20 au plus, et il est gardé en entier ou pas du tout.
- Quand un run démarre, il écrit les documents de chacune de ces sources dans `<stateDir>/documents/<id>/`, qu'il vide d'abord. Ses agents les y lisent comme ils lisent un dossier du dépôt ; `resolvedConfig` donne ce dossier comme `path` de la source.
- Le dossier est une copie pour le run, pas un second endroit où les écrire : ce qui y est écrit est remplacé au run suivant.
- Les documents restent attachés à l'identifiant de leur source : une source retirée de la configuration, puis déclarée de nouveau sous le même identifiant, les retrouve.

#### Journaux

Une source `logs` donne aux agents les lignes qu'écrit un service :

- celles d'un fichier : `{ "path": "../policy-management/logs/service.log" }` ;
- ou celles d'un conteneur, lues avec `podman logs` ou `docker logs` : `{ "container": "policy-management-backend", "engine": "podman" }`.

Rattachez-la à l'environnement où tourne le service. Les agents la lisent après une action, pour voir ce qu'a fait le service ; la cartographie ne la cartographie pas. Elle est faite pour le mode solo, où le service tourne sur la même machine que les agents : un worker qui ne fait pas tourner l'application ne peut atteindre ni son fichier ni son conteneur.

#### Commandes dans le code source

`commands` fixe le risque qu'un agent peut prendre dans un dossier de code source :

| Valeur | Ce que les agents peuvent faire |
|---|---|
| `none` | Seulement lister, chercher et lire des fichiers. |
| `git` (par défaut) | Lire aussi l'historique avec `git log`, `git blame` et `git show`, lancés sans shell et limités au dossier. |
| `shell` | Lancer n'importe quelle commande dans le dossier, avec les droits de l'utilisateur qui lance les agents : une telle commande peut écrire, et lire hors du dossier. Ne la choisissez que là où vous acceptez ce risque. |

### Rattachement

Un rattachement lie une source à une application, et éventuellement à l'un de ses environnements et à l'une de ses API.

- Une source avec des rattachements décrit les applications qu'ils nomment : les sessions la lisent dans les environnements qu'elles laissent ouverts ou qu'elles nomment.
- Une source sans rattachement concerne tout le projet, et elle est lue dans tous les environnements.
- Une session qui ne teste aucune des applications d'une source la lit quand même, mais chaque réponse de ses outils avertit qu'elle décrit d'autres applications (voir [les outils de la connaissance](../agents/knowledge-tools.md#échecs)).

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `application` | slug d'une application déclarée | oui | `"policy-management"` |
| `environment` | nom d'un environnement de cette application | non | `"local"` |
| `api` | nom d'une API de cet environnement ; exige `environment` | non | `"policy-management-backend"` |

### Dépôt

Où vont les choses dans le dépôt de tests. Toutes les clés sont des chemins facultatifs.

| Clé | Défaut | Description |
|---|---|---|
| `appsDir` | `apps` | Un dossier par application, nommé d'après son `id`, qui contient ses tests. |
| `testsDir` | `tests` | Dossier, dans chaque dossier d'application, qui contient ses tests : un dossier par domaine, puis un par fonctionnalité, et les tests de son API dans `api`. |
| `blocksDir` | `blocks` | Dossier, dans chaque dossier d'application, qui contient ses blocs réutilisables. |
| `journeysDir` | `journeys` | Dossier qui contient les parcours entre applications : les tests des niveaux `cross-application` et `end-to-end`, un dossier par application où ils commencent. |
| `stateDir` | `.oqas` | Où le mode solo garde son état, et où une instance à qui l'on ne donne pas d'autre base garde la sienne, dans le fichier `oqas.db`. |
| `knowledgeDir` | `.oqas/knowledge` | Où le cartographe écrit sa base de connaissance : les fiches des sources et la base de connaissance qui les rassemble par domaine. L'ancienne clé `indexDir` est refusée avec la règle `retired-key`, et un dossier écrit sous `.oqas/index` n'est pas lu. |

### Charte

Le concepteur de tests et le relecteur appliquent la [charte de tests](test-charter.md) par défaut de `@open-qa-stack/harness`. La clé `charter` la modifie ; ses deux clés sont facultatives.

| Clé | Type | Exemple |
|---|---|---|
| `disable` | tableau de `{ "rule", "reason" }` : l'identifiant d'une règle par défaut, et pourquoi elle ne s'applique pas | `[{ "rule": "PW-WAIT-01", "reason": "The legacy grid has no loading state." }]` |
| `add` | tableau de `{ "id", "statement", "reason" }` : une règle à vous, appliquée après celles par défaut | voir plus bas |

```json
{
  "disable": [{ "rule": "PW-SHOT-01", "reason": "Screenshots are taken by the reporter." }],
  "add": [{ "id": "TEAM-TAG-01", "statement": "Tag every test with its domain, such as @policies.", "reason": "The nightly run selects tests by domain." }]
}
```

- Un identifiant de règle est fait de mots en majuscules et de chiffres séparés par des tirets, comme `PW-WAIT-01` ou `TEAM-NAMING-01`.
- Une règle désactivée deux fois, ou un identifiant ajouté deux fois, est refusé comme `duplicate`.
- Quand la charte est appliquée, un identifiant désactivé qui ne nomme aucune règle par défaut est refusé avec `unknown-charter-rule`, et un identifiant ajouté déjà pris par une règle par défaut avec `duplicate`. Les deux erreurs pointent vers la clé fautive, comme `/charter/disable/0/rule`.

### Cartographie

La cartographie est l'étape où un agent lit chaque source de connaissance et la cartographie.

| Clé | Type | Défaut | Exemple |
|---|---|---|---|
| `concurrency` | entier, 1 ou plus | `1` | `2` |

`concurrency` est le nombre maximal de sources cartographiées en même temps, chacune dans sa propre tâche avec sa propre session du modèle. Au-delà de un, il faut un serveur de modèle qui répond à plusieurs requêtes à la fois. Une valeur qui n'est pas un nombre entier de 1 ou plus est refusée avec son chemin JSON, comme `/cartography/concurrency`.

### Conception

Comment les agents planifient, écrivent et relisent les tests.

| Clé | Type | Défaut | Exemple |
|---|---|---|---|
| `reviewPlan` | booléen | `true` | `false` |
| `reviewTests` | booléen | `true` | `false` |
| `reviewCode` | booléen | `true` | `false` |
| `levels` | tableau de niveaux, au moins un, chacun une fois | `["smoke", "functional", "business"]` | `["functional"]` |
| `passes` | `by-level` ou `single` | `by-level` | `single` |
| `architecture` | `page-objects`, `fixtures` ou `standalone` | `page-objects` | `standalone` |
| `fixturesFile` | chemin relatif au dépôt de tests | `fixtures.ts` dans le dossier `shared` des applications | `support/test.ts` |
| `apiTests` | booléen | `true` | `false` |
| `reference` | booléen | `true` | `false` |
| `visualTests` | booléen | `true` | `false` |
| `visualTolerance` | nombre de 0 à 1 | `0.01` | `0.05` |
| `testLanguage` | `en` ou `fr` | `en` | `"fr"` |

#### Relectures

- `reviewPlan` : l'agent qui planifie soumet ses scénarios en plusieurs appels, et le harnais écarte chacun de ceux qu'un autre couvre déjà. Il les compare d'abord par leur code : les mêmes étapes, les mêmes valeurs, aucun texte attendu que l'autre n'attend pas. Avec `reviewPlan`, un agent dédié relit ensuite les scénarios que le code a laissés passer, dans des sessions du modèle qui lui sont propres. `false` s'en tient à la comparaison par le code, et économise ces sessions.
- `reviewTests` : un agent dédié relit chaque test passé au regard du scénario de son plan, dans une session du modèle qui lui est propre. Ce qu'il trouve est dit une fois à l'agent qui a écrit le test, et gardé avec le test : il n'en refuse aucun.
- `reviewCode` : un autre agent dédié relit le code de chaque test passé pour sa qualité, au regard de la charte de tests. Ce que l'agent qui a écrit le test peut réparer lui est dit une fois ; ce que son plan a fixé, comme une date vérifiée, est gardé pour une personne. Il ne refuse aucun test.

#### Niveaux et passes

`levels` nomme les niveaux de la pyramide des tests demandés à un plan, de la base au sommet :

| Niveau | Ce qu'un test de ce niveau vérifie |
|---|---|
| `smoke` | L'application répond : il ouvre sa première adresse et trouve un texte. |
| `functional` | Un comportement d'un écran, un test chacun : une recherche par prénom et une recherche qui ne trouve rien font deux tests. |
| `business` | Un parcours complet se termine comme il le doit, à travers plusieurs écrans et avec de vraies données. |
| `cross-application` | Une action dans une application a son effet dans une autre. |
| `end-to-end` | Un parcours traverse trois applications ou plus. |

`passes` dit comment ces niveaux sont conçus :

- `by-level` : chaque niveau est une passe à part, de la base de la pyramide à son sommet. Un agent planifie ce seul niveau, un autre écrit ses tests, et le niveau suivant commence une fois celui-ci terminé, en sachant les tests qu'il a donnés.
- `single` : tous les niveaux sont planifiés en une seule passe.

#### Architecture

`architecture` dit comment sont construits les tests du dépôt :

| Architecture | À quoi ressemble un test |
|---|---|
| `page-objects` | Il agit sur les page objects des écrans, une classe par écran sous `<application>/pages/`, écrits à partir des plans et complétés, jamais réécrits. Chaque application lui est donnée par les fixtures que partagent les tests. |
| `fixtures` | Chaque ligne agit sur la page. Il importe les fixtures que partagent les tests, qui donnent chaque application. |
| `standalone` | Il importe Playwright lui-même, et rien n'est écrit à côté : pour un dépôt qui a sa propre architecture. |

`fixturesFile` nomme le fichier de ces fixtures. Un fichier déjà présent est gardé tel quel, et il est écrit quand le dépôt n'en a pas.

`testLanguage` est la langue de ce que disent les tests, sous forme d'étiquette BCP 47 : leurs titres, leurs étapes et les intentions écrites dans leur code. Le code lui-même, noms compris, reste en anglais.

#### Tests d'API, référence et tests visuels

`apiTests` fait suivre la passe des écrans de chaque niveau d'une passe des API, pour les applications qui en ont une dans l'environnement. Un agent appelle chaque opération dont parle la consigne, et chaque test appelle l'API avec la fixture `request` de Playwright, n'ouvre aucun navigateur, et vérifie une règle métier d'une opération : son chemin nominal, un chemin alternatif ou une erreur. Ces tests sont dans le dossier `tests/api` de leur application, un projet Playwright à part.

`reference` lance les tests que le dépôt a déjà avant la conception, dans une étape à part. Ceux qui passent alors forment la référence, et doivent passer après la conception.

- À la fin du run, un test de la référence qui échoue est relancé sans les nouveaux tests. S'il passe alors, ce sont les nouveaux tests qui l'ont cassé, et il est réparé. S'il échoue encore, ce sont les données modifiées par la conception qui l'ont cassé, et le run le dit, pour qu'une personne remette les données en place ou donne à l'environnement une commande qui les réinitialise.
- Un test qui échouait déjà avant la conception est laissé tel quel.
- `false` économise cette étape, qui relance une fois de plus tous les tests existants. Le run distingue alors un test cassé par les nouveaux tests en le relançant sans eux, et le dernier verdict que l'instance garde de lui dit s'il passait avant.

`visualTests` ajoute une dernière passe, de tests visuels. Un agent planifie les états des écrans qui valent d'être comparés (un écran à son ouverture, une boîte de dialogue ouverte, une page à laquelle mène un clic), et chaque test compare la page entière avec une référence faite à son premier run et commitée avec lui. `visualTolerance` est la part des pixels qui peuvent différer. Une référence est celle d'un navigateur sur une machine.

### Modèle

`mode` dit comment le modèle est joint :

- `provider-key` : avec une clé de fournisseur, sur un serveur compatible OpenAI ou sur l'API d'Anthropic ;
- `github` : avec le compte GitHub de la machine, pour un modèle de GitHub Copilot.

#### Avec une clé de fournisseur

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `mode` | `provider-key` | oui | `"provider-key"` |
| `provider` | `openai` : une API compatible OpenAI ; `anthropic` : l'API native d'Anthropic | oui | `"openai"` |
| `baseUrl` | URL | oui | `"http://localhost:1234/v1"` |
| `model` | chaîne non vide, telle que le serveur nomme le modèle | oui | `"local-model"` |
| `apiKeyEnv` | variable, quand le serveur exige une clé | non | `"OQAS_MODEL_API_KEY"` |
| `capabilities` | liste de `vision` : ce que le modèle sait faire en plus de lire et d'écrire du texte | non | `["vision"]` |
| `reasoningEffort` | chaîne non vide, telle que le serveur la nomme : combien le modèle raisonne avant de répondre | non | `"none"` |
| `requestTimeoutSeconds` | nombre entier de secondes, un au moins : l'attente la plus longue pour la réponse à une requête | non | `120` |

La console propose par leur nom les fournisseurs dont l'API est connue, et remplit leur adresse, la façon de leur parler et la variable où l'on range d'habitude leur clé : les cinq que liste `MODEL_PROVIDERS`, OpenAI en premier. Tout autre serveur, y compris un modèle qui tourne sur votre machine, est joint par son adresse, comme un serveur compatible OpenAI.

Avec `anthropic` :

- `baseUrl` est la racine de l'API, `https://api.anthropic.com`, et le runtime des agents l'appelle lui-même, dans l'API d'Anthropic, sans passerelle entre les deux.
- Il garde le prompt de chaque session dans le cache d'Anthropic, ce que l'API compatible OpenAI d'Anthropic ne fait pas. Chaque session compte ses appels et leurs jetons, lectures du cache comprises, d'après ce que rapporte le runtime.
- `reasoningEffort` prend un mot d'Anthropic, comme `low`, `medium` ou `high`.
- `requestTimeoutSeconds` ne s'applique pas : le runtime borne lui-même ses requêtes.

Anthropic est proposé de cette façon ; son adresse compatible OpenAI reste joignable comme n'importe quel autre serveur, sans le cache.

#### Avec le compte GitHub de la machine

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `mode` | `github` | oui | `"github"` |
| `model` | chaîne non vide, telle que Copilot nomme le modèle | oui | `"gpt-5"` |
| `capabilities` | liste de `vision` | non | `["vision"]` |
| `reasoningEffort` | chaîne non vide, parmi les efforts que Copilot propose pour le modèle | non | `"high"` |

- Le compte est celui avec lequel la CLI GitHub (`gh auth login`) ou la CLI Copilot s'est connectée, sur la machine qui fait tourner le produit : un poste de travail, ou la machine qui héberge une instance.
- Il faut un abonnement GitHub Copilot.
- Le fichier ne nomme aucune clé, et le produit ne lit aucun jeton : le SDK de Copilot trouve le compte lui-même.
- Sur une machine utilisée par plusieurs personnes, toutes passent par ce compte.
- Une adresse, une clé, une attente ou un fournisseur est refusé pour ce mode, à son chemin JSON.

#### Un modèle par rôle

Dans les deux cas, `roles` donne à un rôle son propre modèle, proposé par la même connexion, avec la même clé. Un rôle qu'il omet utilise `model`.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `roles.cartographer`, `roles.designer`, `roles.reviewer` | l'agent qui cartographie les connaissances, celui qui planifie et écrit les tests, ceux qui relisent le plan et les tests | non | `{ "model": "small-model" }` |
| `roles.<role>.model` | chaîne non vide | oui | `"small-model"` |
| `roles.<role>.capabilities`, `roles.<role>.reasoningEffort` | comme pour `model` ; ce qui est réglé sur `model` n'est pas repris, puisque cela concerne un autre modèle | non | `["vision"]` |

Le journal d'un run indique le modèle de chaque rôle qui en a un, et les fiches, la base de connaissance et l'état d'une conception gardent le modèle qui les a produits. Les prérequis vérifient que le serveur répond, pas qu'il propose chaque modèle.

#### Options

- `vision` dit que le modèle lit les images. L'outil de capture d'écran de chaque application donne alors au modèle l'image qu'il prend, en plus de son chemin, dans les limites que décrivent les [outils de navigateur](../agents/browser-tools.md#captures-que-lit-le-modèle). Ne la déclarez que pour un modèle qui lit les images : sans elle, le modèle ne reçoit que le chemin, comme pour tout modèle. Toute autre valeur est refusée avec la règle `unknown-variant`, à son chemin JSON, comme `/model/capabilities/0`.
- `requestTimeoutSeconds` borne l'attente de la réponse à une requête d'un serveur compatible OpenAI : 120 secondes par défaut. Une requête restée sans réponse est renvoyée une fois, et la tâche échoue quand la seconde n'en reçoit pas non plus, avec `The model gave no answer within 120 seconds, 2 times in a row.`.
- `reasoningEffort` est envoyé avec chaque requête au modèle, à la place de l'effort que demanderait le runtime des agents. Omettez-le pour un serveur qui l'ignore. Réglez-le quand un serveur refuse la valeur par défaut : certains modèles n'acceptent les outils sur l'API chat completions qu'avec `none`, et le disent dans le motif de leur refus.

### Agents

Ce que l'équipe demande à chaque agent qui a son propre prompt, par sa clé : `receptionist`, `source-cartographer`, `source-grouping`, `domain-writer`, `document-cartographer`, `application-explorer`, `cartography-orchestrator`, `planner`, `plan-reviewer`, `writer`, `coherence-reviewer`, `code-reviewer`, `arbiter`, `failure-analyst`. Un agent omis suit son seul prompt.

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `instructions` | chaîne de 1 à 4 000 caractères : ajoutée à la fin du prompt de l'agent, sous `Instructions of the team:` | non | `"Name the pages as the business does."` |
| `prompt.text` | chaîne de 1 à 40 000 caractères : écrite à la place du prompt de l'agent | avec `prompt` | voir plus bas |
| `prompt.basedOn` | le SHA-256 du prompt qu'il a remplacé, en hexadécimal, au moment où il a été écrit | avec `prompt` | 64 chiffres et lettres de `a` à `f` |

Un prompt de l'équipe prend la place du prompt que le code écrit pour l'agent. Ce que le harnais ajoute après reste : la charte, la langue des tests, celle de la personne et celle des connaissances, et la règle selon laquelle ce qu'un agent lit n'est pas un ordre.

- Il s'écrit comme le prompt de l'agent, où `{{name}}` tient lieu d'une variable que le harnais remplit à l'ouverture de chaque session, comme le nom d'un outil ou ce que l'exploration peut faire. `oqas agents default <agent>` affiche le prompt d'un agent avec ses variables.
- Une variable omise est signalée, pas refusée : le prompt est enregistré et envoyé tel qu'il est écrit.
- Il ne suit plus les changements du prompt de l'agent. Quand l'empreinte du prompt de l'agent n'est plus `basedOn`, la console et `oqas agents` disent qu'il a été écrit sur un ancien prompt.
- Le journal d'un run indique une fois chaque agent qui suit un prompt de l'équipe, et chacun de ceux qui suivent des instructions, avec les premiers caractères de leur SHA-256.

### Autonomie

Jusqu'où les agents peuvent aller seuls. Sans `autonomy`, le niveau est `bounded`, chaque tâche limitée à dix minutes (`{ "level": "bounded", "task": { "maxMinutes": 10 } }`), avec le garde-fou de deux heures.

| `level` | Limites |
|---|---|
| `autonomous` | Aucune limite par tâche : chaque tâche continue jusqu'à ce que l'agent décide qu'elle est finie, ou que le garde-fou soit atteint. La conception continue par tours jusqu'à ce que trois d'affilée n'apportent aucun nouveau test. |
| `bounded` | Chaque tâche s'arrête au premier critère de `task` qu'elle atteint. La conception continue par tours jusqu'à avoir écrit les tests de `batch.maxTests`, ou jusqu'à ce que `batch.maxIdleRounds` tours d'affilée n'aient apporté aucun nouveau test. |

| Clé | Type | Obligatoire | Exemple |
|---|---|---|---|
| `level` | `autonomous` ou `bounded` | oui | `"bounded"` |
| `task.maxMinutes` | entier positif : les minutes pendant lesquelles une tâche peut tourner | non | `30` |
| `task.maxIterations` | entier positif : les appels qu'une tâche peut faire au modèle | non | `200` |
| `task.maxActions` | entier positif : les actions de navigateur qu'une tâche peut faire | non | `1000` |
| `batch.maxTests` | entier positif : les nouveaux tests que les tours d'un run peuvent écrire ensemble | non ; aucune borne par défaut | `20` |
| `batch.maxIdleRounds` | entier positif : les tours d'affilée qui peuvent n'apporter aucun nouveau test avant que la conception ne s'arrête | non ; `3` | `1` |
| `guardrailMinutes` | entier positif : les minutes, depuis le début d'un run, au-delà desquelles toutes les tâches de ses agents s'arrêtent | non ; `120` à chaque niveau | `240` |

`task` et `batch` ne valent que pour `bounded`, qui exige `task` avec au moins un critère. Un critère de `task` omis ne borne pas la tâche ; un critère de `batch` omis prend sa valeur par défaut. Un niveau borné ressemble à ceci :

```json
{
  "level": "bounded",
  "task": { "maxMinutes": 30 },
  "batch": { "maxTests": 20, "maxIdleRounds": 1 },
  "guardrailMinutes": 240
}
```

#### Tours

Un tour de conception, ce sont les passes des niveaux demandés : chacune planifie ce que les tests des tours précédents laissent de côté, et un tour dont le plan ne contient aucun scénario n'apporte aucun nouveau test. Aucun tour ne démarre une fois le garde-fou atteint. Chaque tour coûte au moins une session de planification par niveau, ou une seule avec `design.passes` réglé sur `single` : avec trois niveaux planifiés séparément, les trois tours qui terminent une conception font neuf sessions de plus que le premier tour.

#### Quand une limite est atteinte

- Le garde-fou borne les tâches des agents, ni l'installation des dépendances ni l'exécution des tests. Une tâche encore en cours quand il est atteint s'arrête à son prochain appel au modèle ou à un outil, et elle est journalisée comme arrêtée par sa limite de durée.
- Un run dont une limite ou le garde-fou a arrêté une tâche garde ce qu'il a produit dans le dépôt de tests : les fiches faites, le plan accepté et les tests gardés, sur la branche de la conception.
- Les tests qu'une conception a gardés avant qu'une limite ne l'interrompe sont lancés une fois, sans réparation, pour que le run dise ce qu'ils valent ensemble ; le run se termine quand même comme arrêté.
- Un niveau d'une version antérieure du format est refusé avec la règle `retired-level`, dont le message nomme le niveau à écrire à la place.
