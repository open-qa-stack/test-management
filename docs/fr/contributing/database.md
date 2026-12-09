# La base de données

[English](../../en/contributing/database.md) · **Français**

Une instance garde tout son état dans une seule base de données. L'API et la commande `oqas` la lisent et l'écrivent toutes les deux, et c'est le seul endroit où elles se retrouvent quand elles travaillent sur le même dépôt de tests. Lisez cette page si vous changez le schéma, ajoutez un store, ou voulez savoir ce que contient une colonne et pourquoi.

Par défaut, rien à installer : la base est un fichier SQLite dans le dépôt de tests. Pour travailler plutôt sur PostgreSQL, démarrez le serveur de développement, construisez l'API et appliquez les migrations :

```sh
docker compose up --detach   # ou : podman compose up --detach
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

## Ce qu'elle garde, et qui y accède

La base garde :

- le projet, les sessions, leurs événements et les messages qui leur sont envoyés ;
- les révisions de la configuration ;
- les documents déposés dans les sources de connaissance ;
- les exécutions de tests ;
- les catalogues des tests et des blocs ;
- les décisions de la revue ;
- les campagnes, les planifications et les anomalies ;
- les enregistrements ;
- ce qu'une personne a réglé des domaines de la connaissance ;
- les données que les agents ont appelées ;
- les leçons et les mémoires des agents.

Deux sortes de processus y accèdent : l'API, et la commande `oqas` dans un terminal. Les deux portent [les opérations sur les sessions](engine.md#les-opérations-sur-les-sessions). Chacun exécute les sessions qu'il a ouvertes, et [retrouve les autres dans la base](#plusieurs-processus-sur-une-même-base).

Ils passent par un seul paquet, `@open-qa-stack/store`. Il contient le schéma, les migrations, les connexions, [les commandes de la vie d'une session](#la-vie-dune-session), et [l'assemblage unique de tout cela](#la-base-dune-instance-assemblée) que chaque processus utilise.

## Un schéma, deux bases

La base utilisée est un réglage, pas un mode. Le store a un seul schéma, une seule série de migrations et un seul jeu de requêtes, tous écrits avec [Kysely](https://kysely.dev), un constructeur de requêtes SQL typé. L'URL de connexion suffit à dire quelle base les exécute :

| URL | Base | Quand |
|---|---|---|
| aucune | SQLite, dans le fichier `oqas.db` du dossier d'état du dépôt de tests, `.oqas` sauf si `oqas.json` en nomme un autre | Par défaut : rien à installer, rien à configurer. |
| `sqlite:<path>` | SQLite, dans le fichier nommé | Pareil, avec le fichier rangé ailleurs. `sqlite::memory:` la garde en mémoire, pour un test. |
| `postgres://…`, `postgresql://…` | Un serveur PostgreSQL | Une instance dont la base est gardée sur un serveur : partagée, sauvegardée et surveillée comme les autres bases de son hôte. |

Chaque processus de l'instance lit l'URL dans `OQAS_DATABASE_URL`, un secret lu dans l'environnement seulement. C'est vrai pour l'API (voir [faire tourner l'API](../api/running.md#configuration)) comme pour la commande `oqas`. `instanceDatabaseUrl` la résout pour les deux : l'URL donnée ou, sans elle, le fichier dans le dossier d'état du dépôt de tests.

**Pris en charge veut dire testé.** Chaque test du store et de l'API qui passe par une base est écrit une fois et tourne sur les deux, à chaque commit. Les versions prises en charge sont celles sur lesquelles tournent les tests :

- SQLite : celle que contient le better-sqlite3 épinglé par l'espace de travail ;
- PostgreSQL 18 : l'image nommée dans `compose.yaml` à la racine du dépôt, `postgres:18.7-alpine3.24`.

`openKysely`, dans `packages/store/src/database/open-kysely.ts`, est le seul endroit qui transforme une URL en base. Le reste du store ne sait pas sur quelle base il tourne, à deux exceptions près : [les migrations](#migrations), qui nomment chaque type une fois pour les deux, et `stored-values.ts`, où se rejoint [ce que les deux gardent différemment](#comment-chaque-type-est-gardé).

### SQLite

Le store fait tourner SQLite avec le dialecte SQLite de Kysely sur [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), qui contient SQLite lui-même. Une instance n'a donc aucune base à installer.

- **Une connexion par processus.** Cette connexion est prêtée à une unité de travail à la fois : une requête seule ou toute une transaction. Une lecture attend pendant ce temps, et ne tombe jamais au milieu de ce qu'une autre unité écrit.
- **Plusieurs processus sur un fichier.** Les processus d'une instance sur une même machine (un serveur, des commandes dans des terminaux) ouvrent le même fichier. Un seul écrit à la fois :
  - une écriture qui trouve un autre processus en train d'écrire l'attend, jusqu'à 5 secondes, au lieu d'échouer ; une écriture du store prend quelques millisecondes ;
  - chaque transaction du store commence par écrire, pour qu'aucune ne lise d'abord et ne découvre, au moment d'écrire, qu'un autre processus a écrit entre-temps.

  Le fichier n'est pas fait pour des processus sur plusieurs machines : un fichier partagé par le réseau ne tient pas ces verrous. Une instance répartie sur plusieurs machines garde sa base sur un serveur PostgreSQL.
- **Le fichier est créé au besoin**, avec son dossier. Il est tenu avec un journal d'écriture anticipée (write-ahead log) : qui le lit (un autre processus, une sauvegarde, un shell) n'empêche jamais un processus d'écrire.
  - Tant qu'il est ouvert, SQLite garde deux fichiers à côté, `oqas.db-wal` et `oqas.db-shm`. Copiez les trois ensemble, ou copiez le fichier une fois l'instance arrêtée.
  - `oqas --init` les fait ignorer par git dans un dépôt de tests.
- **better-sqlite3 est un module natif.** Son paquet contient le binaire de chaque plateforme qu'il prend en charge : Linux (avec glibc ou musl), macOS et Windows, sur x64 et arm64. `pnpm install` ne télécharge donc rien de plus et n'a besoin d'aucun compilateur : `pnpm-workspace.yaml` range le module sous `ignoredBuiltDependencies`, pour que sa compilation depuis les sources ne tourne pas. Sur une autre plateforme, déplacez-le dans `onlyBuiltDependencies` et réinstallez, avec ce que demande [node-gyp](https://github.com/nodejs/node-gyp#installation) : Python et un compilateur C++.

### PostgreSQL

Une base de développement tourne dans un conteneur. Le seul prérequis est [Docker](https://docs.docker.com/get-started/get-docker/) ou [Podman](https://podman.io/docs/installation) avec son fournisseur compose. Depuis la racine du dépôt :

```sh
docker compose up --detach   # ou : podman compose up --detach
```

| Quoi | Valeur |
|---|---|
| Adresse | `127.0.0.1:5432`, ou le port réglé dans `OQAS_DATABASE_PORT` |
| Utilisateur | `oqas`, sans mot de passe |
| URL | `postgres://oqas@127.0.0.1:5432/oqas` |
| Données | le volume `oqas_database` |

Elle n'accepte que les connexions de cette machine et ne sert qu'au développement. `docker compose down --volumes` la supprime avec ses données.

### Une autre base plus tard

Pour prendre en charge une autre base plus tard :

1. Ajoutez un dialecte pour Kysely, nommé dans `openKysely` sous le schéma de son URL, et apprenez à `DatabaseUrl` à lire cette URL.
2. Les migrations et les requêtes restent telles quelles, tant que la base a ce qu'elles utilisent : les transactions, `returning`, `on conflict`.
3. Mettez ce qu'elle garde différemment dans `stored-values.ts`.
4. Donnez aux tests écrits pour toutes les bases une troisième exécution : une entrée dans `packages/store/test/support/database-engine.ts`, et un projet dans `vitest.config.ts`.

Elle est prise en charge dès que ces tests passent.

## Migrations

Le schéma est le type `StoreSchema`, dans `packages/store/src/database/schema.ts`. Chaque requête du store est vérifiée contre lui.

Le schéma change par les migrations versionnées de `packages/store/src/database/migrations`. Elles sont écrites avec le constructeur de schéma de Kysely, pour que chacune tourne telle quelle sur les deux bases. Elles s'appliquent dans l'ordre de leurs noms, chacune une fois. La base note celles qu'elle a appliquées dans la table `kysely_migration`.

### Qui les applique

Cela dépend de qui possède la base :

- **Un fichier SQLite** appartient aux processus d'une instance sur une machine. Le premier qui l'ouvre applique lui-même les migrations en attente : l'API au démarrage, avant d'écouter, ou la commande `oqas`.
- **Un serveur PostgreSQL** peut être partagé, donc changer son schéma est une étape explicite : avant que l'API ou une commande démarre, et après chaque mise à jour. D'ici là, les deux refusent de continuer, et le disent :

```sh
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

La commande appartient à l'API, qui lit l'URL dans sa configuration. Ce qu'elle exécute, `runMigrations`, appartient au store.

- Elle applique toutes les migrations en attente, puis dit combien elle en a appliqué. Relancée, elle ne change rien et dit que le schéma est à jour.
- **Sur PostgreSQL**, la série est une seule transaction : une migration qui échoue défait celles appliquées avant elle dans la même exécution, et deux exécutions simultanées sur le même serveur appliquent chaque migration une fois.
- **Sur SQLite**, chaque migration est appliquée et notée à son tour : celle qui échoue reste en attente, avec celles qui suivent, et son erreur est levée.
- Quand la base est injoignable, la commande sort avec le code `1`, sans afficher l'URL ni son mot de passe.

### Changer le schéma

1. Changez le type.
2. Ajoutez une migration qui amène une base jusqu'à lui, sous le numéro suivant, dans `packages/store/src/database/migrations/index.ts`.

Une migration publiée n'est jamais modifiée : une correction est une nouvelle migration. Les tests échouent sur les deux bases quand une base migrée et le type diffèrent : une table ou une colonne que l'un a et pas l'autre, ce que garde une colonne, ou si elle peut être vide.

### Les migrations à ce jour

| Migration | Ce qu'elle apporte |
|---|---|
| `0001_sessions` | Les tables du projet, des sessions, de leurs événements et des messages qui leur sont envoyés. |
| `0002_session_hosts` | L'hôte d'une session, la date de son dernier battement, et l'interruption demandée par un autre processus : ce par quoi [plusieurs processus sur une même base](#plusieurs-processus-sur-une-même-base) se retrouvent. Les trois colonnes sont vides sur les sessions déjà là, qui se lisent comme laissées par un hôte mort. |
| `0003_configuration_revisions` | La table [des révisions de la configuration](#les-révisions-de-la-configuration). Une instance qui n'en avait aucune synchronise son `oqas.json` en une première révision au prochain démarrage d'un processus sur elle. |
| `0004_knowledge_documents` | La table [des documents des sources de connaissance](#les-documents-des-sources-de-connaissance), vide jusqu'au dépôt d'un document. |
| `0005_executions` | Les tables [des exécutions de tests](#les-exécutions-de-tests) et de leurs résultats, vides jusqu'à ce qu'une session exécute ses tests. |
| `0006_execution_failures` | Où chaque test en échec dans une exécution a échoué, et pourquoi. Les résultats gardés avant restent sans. |
| `0007_test_versions` | La table [des versions des tests](#les-versions-des-tests), et, dans chaque résultat, l'empreinte du test, s'il était commité et sa version. Les résultats gardés avant restent sans. |
| `0008_campaigns` | Les tables [des campagnes](#les-campagnes) et des tests que chacune a figés, et la campagne d'une exécution. Les exécutions gardées avant n'appartiennent à aucune. |
| `0009_session_scopes` | Le périmètre d'une session : la partie du projet à laquelle elle limite son travail. Les sessions demandées avant gardent tout le projet. |
| `0010_campaign_selections` | Abandonne les étiquettes des campagnes : une campagne est faite des tests choisis pour elle. Une campagne encore planifiée ne garde aucun test, et ses tests sont choisis à nouveau. |
| `0011_memories` | La table [des mémoires des agents](#les-mémoires-des-agents). Les notes qu'une version antérieure gardait dans `<stateDir>/memory/notes.jsonl` ne sont pas reprises : le fichier n'est ni lu ni supprimé. |
| `0012_session_purposes` | L'objet d'une session : `map` pour une session qui cartographie seulement la connaissance. Les sessions demandées avant testent. |
| `0013_tests` | La table des tests par identifiant, l'UUID de leur étiquette `@oqas-id-…`, avec le chemin de leur fichier et leurs titres tels que le dépôt les a donnés en dernier. |
| `0014_execution_environments` | L'environnement d'une exécution. Les exécutions gardées avant restent sans. |
| `0015_campaign_details` | Ce qu'une personne dit d'une campagne : à quoi elle sert, la version qu'elle teste, ses jours et qui en répond. Les campagnes gardées avant n'en disent rien. |
| `0016_domain_settings` | La table de ce qu'une personne a réglé des domaines de la connaissance : le nom qui remplace celui donné par la cartographie, et si le domaine est exclu. |
| `0017_test_decisions` | La table de ce qu'une personne a décidé des tests écrits par les agents, sous l'identifiant de leur étiquette `@oqas-id-…` : validé ou écarté, quand, et pour un test écarté, sa raison, le test qui le couvre déjà et les mots de la personne. |
| `0018_defects` | La table des anomalies qu'une personne a signalées depuis un test en échec, chacune sous son numéro : son titre, sa gravité, sa description, le test et l'exécution d'où elle vient, et où elle en est (ouverte, corrigée ou fermée), avec quand elle a été signalée, corrigée et fermée. |
| `0019_test_corrections` | La session qui corrige un test qu'une personne a demandé de corriger, à côté de la décision de revue qui le garde en correction ; les mots de la personne sont sa note. |
| `0020_lessons` | La table des leçons que les personnes du projet donnent aux agents : ce qu'ils doivent garder en tête, l'application à laquelle elle se limite ou aucune pour tout le projet, le travail qu'elle vise (conception, découverte ou tout), si elle s'applique, quand elle a été écrite, et pour une leçon née d'une correction, le test pour lequel elle a été demandée. Sur les mémoires des agents, si une personne en a écarté une, que les agents ne rappellent alors plus. |
| `0021_decision_versions` | La version de chaque décision sur un test à relire et de chaque anomalie, 1 pour celles gardées avant, une de plus à chaque transition : une décision prise depuis une version remplacée entre-temps est refusée. |
| `0022_interactive_sessions` | Si la personne d'une session a demandé à être questionnée par ses agents, `1`, ou non, rien : les sessions gardées avant ne l'étaient pas. |
| `0023_failure_readings` | Ce que l'analyste a lu de chaque échec, sur `execution_results`. Les résultats gardés avant restent sans. |
| `0024_failure_qualifications` | Comment des personnes ont qualifié chaque échec, sur `execution_results`. Les résultats gardés avant restent sans. |
| `0025_schedules` | La table [des planifications](#les-planifications), et la planification qui a lancé une exécution. Les exécutions gardées avant n'ont été lancées par aucune. |
| `0026_execution_steps` | La table de l'issue de chaque étape d'une exécution. Les exécutions gardées avant n'en ont aucune jusqu'à la prochaine lecture du dépôt de tests. |
| `0027_block_catalog` | La table [du catalogue des blocs](#le-catalogue-des-blocs), en une ligne, écrite à la prochaine lecture du dépôt de tests. |
| `0028_execution_views` | La table de chaque test d'une exécution en étapes. Les exécutions gardées avant n'en ont aucun jusqu'à la prochaine lecture du dépôt de tests. |
| `0029_test_catalog` | Les tables [du catalogue des tests](#le-catalogue-des-tests) et du texte de leurs fichiers. |
| `0030_review_catalog` | La table [des tests écrits par les conceptions](#les-tests-écrits-par-les-conceptions) pour qu'une personne les relise, en une ligne. |
| `0031_block_titles` | La table des titres avec lesquels les blocs de chaque identifiant ont été lus. |
| `0032_recordings` | La table [des navigations enregistrées](#les-enregistrements) sur un navigateur de l'instance. |
| `0033_session_pauses` | Quand une personne a retenu les agents d'une session, ce que son hôte lit à chaque battement. |
| `0034_session_browsers` | Le navigateur de l'instance depuis lequel une session a été demandée, que ses agents relisent : les sessions gardées avant n'ont été demandées depuis aucun. |
| `0035_journey_chains` | Les parcours du catalogue des blocs. Un catalogue gardé avant n'en a aucun jusqu'à la prochaine lecture du dépôt de tests. |
| `0036_session_skips` | Les étapes qu'une personne a sautées dans une session en cours, que son hôte lit à chaque battement. |
| `0037_data_records` | Les données des applications sur l'API desquelles les agents ont fait des appels : où chacune en est, l'appel qui l'a modifiée en dernier, et les tests qui s'appuient dessus, gardées d'une exécution à la suivante. |

## La base d'une instance, assemblée

`InstanceDatabase` est la base d'une instance telle qu'un processus la reçoit, assemblée une fois pour tous. Vous lui donnez l'URL résolue par `instanceDatabaseUrl` et le logger du processus. Elle n'ouvre rien tant qu'aucune requête n'en a besoin, et contient :

| Partie | Ce que c'est |
|---|---|
| `database` | La connexion. |
| `migrations` | Les migrations. |
| `status` | Leur statut. |
| `sessions` | Le store des sessions. |
| `configuration` | Le store de la configuration. |
| `documents` | Le store des documents. |
| `executions` | Le store des exécutions. |
| `blockCatalog`, `testCatalog` | Les stores des catalogues des blocs et des tests. |
| `tests` | Le store des tests par identifiant. |
| `reviewCatalog`, `testDecisions` | Les stores de la revue. |
| `campaigns` | Le store des campagnes. |
| `schedules` | Le store des planifications. |
| `defects` | Le store des anomalies. |
| `recordings` | Le store des enregistrements. |
| `domainSettings` | Le store des domaines. |
| `dataRecords` | Le store des données appelées par les agents. |
| `lessons` | Le store des leçons. |
| `memory` | Le store des mémoires des agents. |

L'API fournit ses parties à ses modules ; la commande `oqas` passe son store aux opérations.

`prepare()` est la seule règle qui met le schéma en ordre avant qu'un processus lise quoi que ce soit :

- **Sur un fichier SQLite**, elle applique les migrations en attente.
- **Sur un serveur**, elle n'en applique aucune, et lève `PendingMigrationsError` s'il y en a en attente : `The database schema is not up to date: 2 migrations are pending. Apply them with the migration command, then start again.`
- **Un serveur injoignable n'est pas refusé à ce stade.** Son statut le signale, et ce qui lit la base ensuite lève `DatabaseUnavailableError`. Ainsi, un serveur qui démarre avant sa base démarre quand même.

Ni l'API ni la commande ne dépend de l'autre. Les deux dépendent du store pour la base, et du moteur pour les opérations auxquelles elles passent ce store.

## Comment chaque type est gardé

Une migration nomme un type une fois. PostgreSQL les a tous. SQLite garde le nom mais ne donne à la colonne aucun type propre : il stocke ce qu'on lui donne. Il accepte aussi une clé vide sauf indication contraire ; une migration dit donc `notNull` d'une clé primaire aussi.

| Ce que garde une colonne | Nommé dans une migration | PostgreSQL | SQLite |
|---|---|---|---|
| Un texte | `text` | `text` | Le texte. |
| Un nombre entier | `integer` | `integer` | L'entier. |
| Une date | `timestamptz(3)` | `timestamp (3) with time zone` | Le texte de la date en ISO 8601, en UTC, à la milliseconde, comme `2026-11-16T08:12:45.120Z` : ces textes se trient comme les dates. |
| Une valeur JSON | `json` | `json`, qui garde le texte tel qu'il a été écrit | Le texte JSON. |
| Un booléen | `boolean` | `boolean` | L'entier `0` ou `1`. |

Le store écrit une date et une valeur JSON sous le même texte dans les deux bases, et relit ce que chacune rend : un `Date` et une valeur déjà analysée depuis le client de PostgreSQL, le texte depuis SQLite. Les deux sens passent par `packages/store/src/database/stored-values.ts`, et nulle part ailleurs : `instant` (qui refuse aussi un texte qui n'est pas une date), `storedJson` et `jsonOf`. Le seul booléen du schéma est rempli par la base et jamais lu.

## Tables

Cette section liste chaque table et chaque colonne, avec la raison de leur présence. [Les sessions](../api/sessions.md#où-sont-gardées-les-sessions-et-ce-qui-les-exécute) disent qui écrit quoi.

Deux règles valent pour toutes les tables :

- Les colonnes qui gardent une date, une valeur JSON ou un booléen sont gardées [comme chaque base les garde](#comment-chaque-type-est-gardé).
- Rien ne filtre sur le contenu d'une colonne JSON. Il est servi tel qu'il a été écrit, ses champs dans l'ordre où ils ont été donnés. C'est pourquoi, sur PostgreSQL, les colonnes sont en `json` et non en `jsonb`, qui trierait les champs.

### Le projet et les sessions

`project` contient une ligne au plus : une contrainte sur sa clé refuse une seconde ligne.

| Colonne | Type | Pourquoi |
|---|---|---|
| `only` | `boolean`, clé primaire, toujours vrai | Ce qui limite la table à une ligne. |
| `name` | `text`, nullable | Un projet peut ne pas encore avoir de nom. |
| `applications` | JSON | Les applications, chacune avec son `id` et son `name` : servies entières, jamais filtrées. |

`sessions` contient une ligne par session.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant que le store a donné à la session quand elle a été [demandée](#la-vie-dune-session). Rien n'y est lu. |
| `purpose` | `text`, nullable | `map` pour une session qui cartographie seulement la connaissance, demandée par personne : elle n'a pas de demande et ne commence par aucun événement. Vide pour une session qui teste. |
| `request`, `environment` | `text`, nullable | Ce que la personne a demandé, et où ; l'environnement est absent d'une session qui n'en nomme aucun. |
| `scope` | JSON, nullable | La partie du projet à laquelle la session limite son travail : des applications, des domaines et des niveaux ; vide pour tout le projet. |
| `interactive` | `integer`, nullable | `1` quand la personne a demandé à être questionnée par les agents ; vide sinon. |
| `browser` | text, nullable | L'identifiant du navigateur de l'instance depuis lequel la session a été demandée, que ses agents relisent en travaillant ; vide pour une session demandée autrement. |
| `opened_at`, `last_event_at` | date | Les dates sont servies à la milliseconde ; les sessions sont listées selon la première, la plus récente d'abord. |
| `state` | `text` | `queued`, `running`, `completed` ou `interrupted`. Des états s'ajoutent avec le temps, et un client en lit un qu'il ne connaît pas : un type énuméré demanderait une migration pour chacun. |
| `result` | JSON, nullable | Présent une fois la session terminée : servi entier, jamais filtré. |
| `host` | `text`, nullable | Le processus qui héberge la session, tel qu'il se nomme : celui qui l'a demandée, puis celui qui l'a démarrée ou reprise. Vide sur une session demandée par une version antérieure. |
| `host_seen_at` | date, nullable | Le dernier battement de ce processus sur la session, tant qu'elle est en cours. Vide une fois que l'hôte a retiré ses battements, à son arrêt : un battement vide et un battement ancien disent tous deux un hôte disparu. |
| `interruption_requested_at` | date, nullable | Quand un processus qui n'exécute pas la session a demandé qu'elle soit interrompue ; son hôte le lit à son prochain battement. |
| `paused_at` | date, nullable | Quand une personne a retenu les agents de la session entre deux actions, tant qu'ils sont retenus ; son hôte le lit à son prochain battement, et une fin l'oublie. |
| `skipped_steps` | JSON, nullable | Les étapes qu'une personne a sautées pendant que la session est en cours, comme `["reference"]` ; son hôte les lit à son prochain battement, et une fin ou une reprise les oublie. |

Aucun index ne sert de file d'attente. Le processus qui héberge les sessions en attente les démarre dans un ordre qu'il garde en mémoire. Un hôte qui reste reconstruit cet ordre à partir de cette table pour les sessions qu'il reprend.

`session_events` contient une ligne par événement.

| Colonne | Type | Pourquoi |
|---|---|---|
| `session_id` | `text`, référence `sessions`, supprimé avec sa session | La session de l'événement. |
| `id` | `integer` | Le rang de l'événement dans sa session, à partir de 1 : l'identifiant après lequel un flux reprend. |
| `at` | date | Quand il s'est produit. |
| `type` | `text` | Des types s'ajoutent avec le temps ; les changements d'état d'une session se lisent par lui. |
| `payload` | JSON | Ce que l'événement porte en plus de son rang, de sa date et de son type. |

La clé primaire d'un événement est sa session et son rang. Un rang est donné une fois, dans la transaction qui écrit l'événement, laquelle tient la ligne de sa session. Un client qui reprend un flux après un rang reçoit donc les mêmes événements, quoi qu'il se soit passé depuis.

`session_messages` contient une ligne par message qu'une personne a envoyé à une session en cours.

| Colonne | Type | Pourquoi |
|---|---|---|
| `session_id` | `text`, référence `sessions`, supprimé avec sa session | La session du message. |
| `number` | `integer` | Le numéro du message dans sa session, à partir de 1 : ce que son accusé de réception et ses événements répètent. |
| `at` | date | Quand la personne l'a envoyé. |
| `text` | `text` | Ce que la personne dit aux agents. |
| `delivered_to` | `text`, nullable | L'agent qui l'a reçu ; vide tant que le message en attend un. |
| `delivered_at` | date, nullable | Quand il l'a reçu. |

La clé primaire d'un message est sa session et son numéro. Un numéro est donné une fois, dans la transaction qui prend le message, laquelle tient la ligne de sa session. Deux messages envoyés au même moment prennent donc deux numéros qui se suivent.

### La configuration et les documents

`configuration_revisions` contient une ligne par révision de la configuration.

| Colonne | Type | Pourquoi |
|---|---|---|
| `number` | `integer`, clé primaire | Le numéro de la révision, à partir de 1, donné une fois : la révision en vigueur est celle qui a le plus grand. |
| `recorded_at` | date | Quand elle a été enregistrée. |
| `origin` | `text` | `file`, `console` ou `command` : d'où vient la révision, comme le disent [les opérations sur la configuration](engine.md#les-opérations-sur-la-configuration). |
| `file_digest` | `text` | L'empreinte SHA-256 du `oqas.json` d'où la révision a été lue ou qu'elle a écrit, qui dit si le fichier a changé depuis. |
| `document` | JSON | Toute la configuration, telle que `oqas.json` la contient : servie entière, jamais filtrée. Comme le fichier, elle nomme les variables d'environnement qui contiennent les secrets, et n'en contient aucun. |

`knowledge_documents` contient une ligne par document déposé dans une source de connaissance déclarée `stored`.

| Colonne | Type | Pourquoi |
|---|---|---|
| `source` | `text`, clé primaire avec `name` | L'identifiant de la source de connaissance, tel que la configuration le déclare. |
| `name` | `text` | Le nom de fichier du document, unique dans sa source. |
| `uploaded_at` | date | Quand il a été déposé en dernier. |
| `bytes` | `integer` | La taille de son texte en UTF-8, qu'une liste donne sans lire le texte. |
| `text` | `text` | Le document, entier. |

### Les exécutions de tests

`executions` contient une ligne par exécution de tests, et `execution_results` une ligne par test de cette exécution. `ExecutionStore` garde une exécution en une transaction, avec tous ses résultats ou aucun.

Il les lit :

- **une page à la fois, la plus récente d'abord** : par date puis identifiant, une page reprenant après la dernière exécution de la précédente ;
- **filtrées** sur celles où un test a échoué ou aucun, sur celles d'une origine, et sur celles gardées à partir d'une date, avec le nombre que la requête retient et le rang, parmi elles, de la première de la page ;
- **une par son identifiant** ;
- **par fichier** : ce qu'ont donné les tests d'un fichier dans chaque exécution, selon le chemin de ses résultats, chacun avec la version de son test.

| Colonne de `executions` | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de l'exécution. |
| `origin` | `text` | `design` pour les tests qu'une session de conception a exécutés, `manual` pour des tests lancés par une personne, `campaign` pour les tests d'une campagne, `schedule` pour ceux lancés par une planification. |
| `session_id` | `text`, ou rien | La session qui l'a exécutée ; vidé quand la session disparaît, et l'exécution reste. |
| `campaign_id` | `text`, ou rien | La campagne pour laquelle elle a été lancée. |
| `schedule_id` | `text`, ou rien | La planification qui l'a lancée ; gardé une fois la planification supprimée. |
| `ran_at` | date | Quand elle a été gardée. |
| `commit_sha` | `text`, ou rien | Le commit où en était le dépôt de tests. |
| `environment` | `text`, ou rien | L'environnement contre lequel ses tests ont tourné ; rien pour une exécution gardée avant que l'instance le garde. |
| `report` | `text` | Le rapport du runner, relatif au dépôt de tests. |

| Colonne de `execution_results` | Type | Pourquoi |
|---|---|---|
| `execution_id` | `text`, clé primaire avec `position` | L'exécution ; ses résultats partent avec elle. |
| `position` | `integer` | Le rang du test dans le rapport, à partir de 0, qui redonne leur ordre. |
| `path` | `text` | Le chemin du fichier du test, relatif à la racine du dépôt de tests : avec `title`, ce qui nomme le test d'une exécution à l'autre. |
| `title` | `text` | Ses titres, ceux des `describe` qui le contiennent puis le sien, sous la forme `<describe>… › <title>`. |
| `project` | `text` | Le projet du runner dans lequel il a tourné. |
| `verdict` | `text` | `passed`, `failed`, `flaky` ou `skipped`. |
| `duration_ms` | `integer` | La durée de ses tentatives réunies. |
| `file_digest` | `text`, ou rien | Le SHA-256 de son fichier quand l'exécution a été gardée : avec le commit, la version à laquelle le test a tourné. |
| `failed_step`, `failed_step_title` | `integer` et `text`, ou rien | Le premier `test.step` en échec, numéroté à partir de 1, et son titre. |
| `error_message` | `text`, ou rien | La première ligne du message de son erreur, sans couleurs. |
| `expected`, `received` | `text`, ou rien | Ce que l'assertion en échec attendait et ce qu'elle a reçu, quand son message dit les deux. |
| `test_digest` | `text`, ou rien | Le SHA-256 du test lui-même, lu comme du code sans ses commentaires ni sa mise en forme. |
| `committed` | `integer`, ou rien | 1 quand le test était le même dans le commit, 0 sinon ; vide sans commit. |
| `version` | `integer`, ou rien | Le numéro de la version du test à laquelle il a tourné. |
| `reading` | `text`, ou rien | Ce que l'analyste a lu de l'échec, ou pourquoi il n'a rien lu, sous la forme du JSON d'un `ResultReading` ; vide avant la fin de l'analyse, ou pour un autre verdict. |
| `qualifications` | `text`, ou rien | Comment des personnes ont qualifié l'échec, la plus ancienne d'abord, sous la forme du JSON d'une liste de `HumanQualification` ; vide tant que personne ne l'a fait. |

L'endroit où un test a échoué se lit dans la dernière tentative du rapport. Les cinq colonnes d'échec sont vides pour un test qui n'a pas échoué, pour un test dont le rapport n'en dit rien, et pour un test gardé avant `0006_execution_failures`. Les trois dernières sont vides pour un test sans empreinte (son fichier n'a pas pu être lu, ou n'écrit pas ses titres en textes simples), ou gardé avant `0007_test_versions`.

`execution_steps` contient l'issue de chaque étape d'une exécution, une ligne par titre d'étape. `ExecutionStore` les garde avec l'exécution, dans la même transaction, et donne, pour un ensemble de titres, le dernier résultat de chacun, selon la date de l'exécution puis son identifiant. Cela dit l'état d'un bloc sans relire un rapport.

| Colonne de `execution_steps` | Type | Pourquoi |
|---|---|---|
| `execution_id`, `title` | `text`, clé primaire | L'exécution, et le titre d'une de ses étapes, tel que le test ou le bloc l'a écrit ; indexé par titre. |
| `result` | `text` | `failed` quand l'étape a échoué dans un des tests de l'exécution, `passed` sinon. |

Les exécutions gardées avant `0026_execution_steps` n'ont pas d'étapes, et celles gardées avant `0028_execution_views` pas de test en étapes. `ExecutionStore` les liste, et garde ce que dit leur rapport à la prochaine lecture du dépôt de tests.

`execution_views` contient chaque test d'une exécution en étapes, tel que son rapport le donnait quand l'exécution a été gardée. La lecture d'un test le lit ici plutôt que dans le rapport. `ExecutionStore` :

- les garde avec l'exécution, dans la même transaction ;
- donne le premier test d'un fichier tel que la dernière exécution qui l'a fait tourner l'a gardé ;
- liste les exécutions gardées sans aucun, que la relecture du dépôt de tests remplit.

| Colonne de `execution_views` | Type | Pourquoi |
|---|---|---|
| `execution_id`, `position` | `text`, `integer`, clé primaire | L'exécution, et le rang du test dans son rapport, à partir de 0. |
| `file` | `text` | Le fichier du test, relatif au dossier des applications, tel que le rapport le nomme ; indexé. |
| `view` | `json` | Le test en étapes, tel que le domaine le lit (`QaView`), chaque capture avec le fichier où elle se trouve. |

### Le catalogue des blocs

`block_catalog` contient le catalogue des blocs du dépôt de tests tel qu'il a été lu en dernier dans ses fichiers, en une ligne. `BlockCatalogStore` le remplace à chaque lecture, et une requête le lit ici plutôt que dans les fichiers.

| Colonne de `block_catalog` | Type | Pourquoi |
|---|---|---|
| `id` | `integer`, clé primaire | `1` : l'unique ligne. |
| `items` | `json` | Les blocs, tels que le domaine les lit, sans leurs états, que donnent les étapes des exécutions. |
| `anomalies` | `json` | Ce qui tient certaines fonctions des dossiers de blocs à l'écart. |
| `journeys` | `json`, ou rien | Les parcours entre applications qui enchaînent les blocs ; vide pour un catalogue gardé avant `0035_journey_chains`. |
| `read_at` | `timestamptz(3)` | Quand les fichiers ont été lus. |

`block_titles` contient chaque titre avec lequel les blocs de chaque identifiant ont été lus, pour que l'état d'un bloc le suive quand le titre de son étape change. `BlockCatalogStore` ajoute les titres d'une lecture dans la même transaction que le catalogue, et n'en supprime jamais.

| Colonne de `block_titles` | Type | Pourquoi |
|---|---|---|
| `block_id`, `title` | `text`, `text`, clé primaire | L'identifiant d'un bloc, l'étiquette `@oqas-id <uuid>` de son commentaire de documentation, et un titre avec lequel il a été lu. |

### Les données que les agents ont appelées

`data_records` contient les données des applications sur l'API desquelles les agents ont fait des appels, d'une exécution à la suivante. `DataRecordStore` les donne toutes à une exécution au début de sa conception. Une fois l'exécution finie, il garde celles qu'elle a vues, chacune à la place de la ligne de même application, collection et identifiant.

| Colonne de `data_records` | Type | Pourquoi |
|---|---|---|
| `application`, `collection`, `identifier` | `text`, `text`, `text`, clé primaire | L'application dont l'API contient la donnée, ce qui la contient, comme `customers`, et son identifiant, tel qu'un chemin le nomme. |
| `state` | `text` | `native`, `created`, `changed` ou `removed` : où en est la donnée, telle que le harnais l'a vue en dernier. |
| `changed_by` | `text`, ou rien | L'appel qui l'a créée, modifiée ou supprimée en dernier, comme `PATCH /customers/c1` ; rien pour une donnée seulement lue. |
| `users` | `json` | Les tests dont le scénario s'appuie dessus, chacun par l'identifiant et le titre de son scénario. |
| `seen_at` | `timestamptz(3)` | Quand le harnais l'a vue en dernier. |

### Le catalogue des tests

`test_catalog` contient les tests du dépôt de tests tels qu'ils ont été lus en dernier dans leurs fichiers, en une ligne. `test_sources` contient le texte de chaque fichier où ils ont été lus. `TestCatalogStore` remplace les deux en une transaction à chaque lecture, et une requête les lit ici plutôt que dans les fichiers.

| Colonne de `test_catalog` | Type | Pourquoi |
|---|---|---|
| `id` | `integer`, clé primaire | `1` : l'unique ligne. |
| `items` | `json` | Les tests, tels que la console les liste (`RepositoryTest`). |
| `anomalies` | `json` | Ce qui empêche certains fichiers d'être listés tels quels. |
| `read_at` | `timestamptz(3)` | Quand les fichiers ont été lus. |

| Colonne de `test_sources` | Type | Pourquoi |
|---|---|---|
| `path` | `text`, clé primaire | Le chemin du fichier, relatif à la racine du dépôt de tests. |
| `content` | `text` | Son texte, tel qu'il a été lu. |

### Les tests écrits par les conceptions

`review_catalog` contient les tests que les conceptions ont écrits pour qu'une personne les relise, tels qu'ils ont été lus en dernier dans le dépôt de tests, en une ligne. `ReviewCatalogStore` le remplace à chaque lecture, et la file de revue le lit ici plutôt que dans les conceptions et leurs branches.

| Colonne de `review_catalog` | Type | Pourquoi |
|---|---|---|
| `id` | `integer`, clé primaire | `1` : l'unique ligne. |
| `items` | `json` | Les tests, chacun avec ce que la revue en montre et ses fichiers (`DesignedProposal`), la dernière conception de chaque identifiant, dans l'ordre des conceptions. |
| `read_at` | `timestamptz(3)` | Quand le dépôt a été lu. |

### Les versions des tests

`test_versions` contient une ligne par version d'un test.

Dans la transaction qui garde une exécution, chaque résultat qui a une empreinte de test est comparé à la dernière version du test :

- **la même empreinte** garde cette version ; elle prend le commit de l'exécution quand le test était le même dans ce commit et que la version n'en avait pas ;
- **une autre empreinte** crée une nouvelle version, numérotée après elle.

`ExecutionStore` lit les versions des tests d'un fichier, la plus récente d'abord, puis par titres, chacune avec le nombre d'exécutions qui l'ont fait tourner.

| Colonne de `test_versions` | Type | Pourquoi |
|---|---|---|
| `path`, `title` | `text`, clé primaire avec `number` | Le test, nommé comme dans `execution_results`. |
| `number` | `integer` | Son numéro parmi les versions du test, à partir de 1. |
| `digest` | `text` | Le SHA-256 du test à cette version. |
| `commit_sha` | `text`, ou rien | Le commit où en était le dépôt de tests quand une exécution a fait tourner pour la première fois cette version commitée. |
| `since` | date | Quand une exécution l'a fait tourner pour la première fois. |

### Les campagnes

`campaigns` contient une ligne par campagne. `campaign_tests` contient les tests choisis pour elle, qui changent tant qu'elle est planifiée et sont figés une fois qu'elle est prête.

Le résultat d'un test dans une campagne n'est pas gardé : il se lit dans les exécutions de la campagne, la plus récente qui a fait tourner son fichier.

| Colonne de `campaigns` | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de la campagne. |
| `name` | `text` | Le nom qu'une personne lui donne. |
| `environment` | `text` | L'environnement contre lequel ses tests tournent. |
| `status` | `text` | `planned`, `ready`, `in_progress` ou `closed`. |
| `created_at` | date | Quand elle a été planifiée. |
| `ready_at`, `closed_at` | date, ou rien | Quand ses tests ont été figés, et quand elle a été fermée. |
| `objective`, `target_version`, `starts_on`, `ends_on`, `owner` | `text`, ou rien | Ce qu'une personne en dit quand elle la planifie : à quoi elle sert, la version qu'elle teste, ses premier et dernier jours, et qui en répond. |

| Colonne de `campaign_tests` | Type | Pourquoi |
|---|---|---|
| `campaign_id`, `path`, `title` | `text`, clé primaire | La campagne, avec laquelle ses tests partent, et un test choisi pour elle, nommé comme dans `execution_results`. |

### Les tests par identifiant

`tests` contient une ligne par test que l'instance connaît par son identifiant (l'UUID de son étiquette `@oqas-id-…`), avec l'endroit où il se trouve tel que le dépôt de tests l'a donné en dernier.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant du test. |
| `path`, `title` | `text` | Le chemin de son fichier et ses titres, nommés comme dans `execution_results`. |

### Les décisions de la revue

`test_decisions` contient ce qu'une personne a décidé de chaque test écrit par les agents, sous son identifiant.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant du test, l'UUID de son étiquette `@oqas-id-…`. |
| `status` | `text` | `validated`, `set_aside`, ou `in_correction` pendant que la session qui l'a écrit le corrige. |
| `decided_at` | `text` | Quand la décision a été prise, sous forme de date ISO 8601. |
| `reason` | `text`, ou rien | Pourquoi un test a été écarté : `covered`, `out_of_scope`, `wrong_oracle` ou `wrong_level`. |
| `covered_by` | `text`, ou rien | Le chemin du test qui couvre un test écarté comme `covered`. |
| `note` | `text`, ou rien | Les mots de la personne : la note d'un test écarté, ou la consigne d'une correction. |
| `session` | `text`, ou rien | La session qui corrige un test en correction. |
| `version` | `integer` | 1 dès qu'une première décision est gardée, une de plus à chaque suivante : une décision prise depuis une version remplacée entre-temps est refusée. |

### Les anomalies

`defects` contient une ligne par anomalie qu'une personne a signalée depuis un test en échec.

| Colonne | Type | Pourquoi |
|---|---|---|
| `number` | `integer`, clé primaire | Son numéro, celui qui suit le plus grand, que répète sa référence `D-<number>`. |
| `title`, `description` | `text` | Ce qu'en dit la personne. |
| `severity` | `text` | `S1` à `S4`. |
| `test_path`, `test_title` | `text` | Le test d'où elle vient. |
| `execution` | `text`, ou rien | L'exécution où il a échoué, quand la personne en a nommé une. |
| `status` | `text` | `open`, `fixed` ou `closed`. |
| `opened_at` | `text` | Quand elle a été signalée, sous forme de date ISO 8601. |
| `fixed_at`, `closed_at` | `text`, ou rien | Quand elle a été corrigée et quand elle a été fermée. |
| `version` | `integer` | 1 une fois signalée, une de plus à chaque changement : un changement fait depuis une version remplacée entre-temps est refusé. |

### Les planifications

`schedules` contient une ligne par planification. Les exécutions qu'une planification a lancées la nomment dans `schedule_id`.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de la planification. |
| `name` | `text` | Le nom qu'une personne lui donne. |
| `time` | `text` | L'heure du jour à laquelle elle lance, `HH:MM`. |
| `day` | `text`, ou rien | Le jour de la semaine où elle lance ; vide pour tous les jours. |
| `campaign_id` | `text`, ou rien | La campagne dont elle lance les tests ; vide pour une planification qui lance des fichiers de tests. |
| `environment` | `text`, ou rien | L'environnement des fichiers de tests ; vide pour une planification de campagne, ou qui prend le seul environnement déclaré. |
| `paths` | `json` | Les fichiers de tests qu'elle lance ; vide pour tous les tests. |
| `active` | `integer` | `1` tant qu'elle est active, `0` tant qu'elle est en pause. |
| `created_at` | date | Quand elle a été créée. |
| `last_at` | date, ou rien | Sa dernière occurrence ; vide tant qu'aucune n'est venue. |
| `last_refusal` | `text`, ou rien | Ce qui a refusé le lancement de sa dernière occurrence, le cas échéant. |

### Les domaines de la connaissance

`domain_settings` contient ce qu'une personne a réglé d'un domaine de la connaissance, sous son identifiant, à part de la base de connaissance.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant du domaine, tel que la cartographie l'a écrit. |
| `label` | `text`, ou rien | Le nom qui remplace celui donné par la cartographie ; vide pour garder celui-là. |
| `excluded` | `integer` | `1` quand le domaine est exclu, `0` sinon. |

### Les enregistrements

`recordings` contient une ligne par navigation qu'une personne a enregistrée sur un navigateur de l'instance, gardée une fois l'enregistrement arrêté. Sa trace Playwright reste un fichier à côté du dépôt de tests, comme le disent [les navigateurs](../api/browsers.md#enregistrements).

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de l'enregistrement, un UUID, qui nomme aussi sa trace. |
| `application`, `environment` | `text` | L'application et l'environnement du navigateur sur lequel il a été enregistré. |
| `started_at`, `stopped_at` | date | Quand il a commencé et quand il s'est arrêté : la liste trie sur le premier. |
| `steps` | JSON | Ses étapes, chacune avec le code qu'un test écrit pour elle : servies entières, jamais filtrées. |
| `step_count` | `integer` | Le nombre d'étapes gardées, que la liste donne sans lire les étapes. |

### Les mémoires des agents

`memories` contient une ligne par mémoire qu'un agent a gardée pour les agents qui viennent après lui, rangée sous un domaine et une sorte. [Les mémoires des agents](#les-mémoires-des-agents-1), plus bas, disent comment le store les traite.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de la mémoire, un UUID donné à l'écriture, par lequel elle est corrigée. |
| `domain` | `text` | L'identifiant du domaine de la connaissance qu'elle concerne, ou `general`. |
| `kind` | `text` | `business_rule`, `pitfall`, `test_data`, `locator`, `navigation` ou `vocabulary` : un texte, pour qu'une sorte s'ajoute sans migration. |
| `text` | `text` | Ce que l'agent a appris. |
| `tags` | JSON | Les mots qui la rangent, en minuscules : servis entiers, jamais filtrés. |
| `source` | `text`, nullable | La source de connaissance ou l'application qu'elle concerne, s'il y en a une. |
| `written_role`, `written_task`, `written_at` | `text`, `text`, date | Qui l'a écrite (le rôle de l'agent et sa tâche) et quand. |
| `revised_role`, `revised_task`, `revised_at` | `text`, `text`, date, tous trois nullables | Qui l'a corrigée en dernier, et quand ; vides tant qu'elle ne l'a pas été. |
| `disabled` | `integer` | `1` quand une personne a écarté la mémoire, que les agents ne rappellent alors plus ; `0` sinon. |

`memories_domain_kind` indexe le domaine et la sorte, sur lesquels filtre chaque recherche.

### Les leçons

`lessons` contient une ligne par leçon que les personnes du projet donnent aux agents.

| Colonne | Type | Pourquoi |
|---|---|---|
| `id` | `text`, clé primaire | L'identifiant de la leçon. |
| `kind` | `text` | `instruction`, `correction` ou `refusal` : d'où elle vient. |
| `text` | `text` | Ce que les agents doivent garder en tête. |
| `application` | `text`, ou rien | L'application à laquelle elle se limite ; vide pour tout le projet. |
| `target` | `text` | Le travail qu'elle vise : `design`, `discovery` ou `all`. |
| `active` | `integer` | `1` tant qu'elle s'applique, `0` sinon. |
| `written_at` | `text` | Quand elle a été écrite, sous forme de date ISO 8601. |
| `test` | `text`, ou rien | Pour une correction ou un refus, l'identifiant du test pour lequel elle a été demandée ou qui a été écarté. |

## La vie d'une session

`SessionStore` est le seul endroit qui écrit les sessions. Il implémente `SessionStorePort`, le port que `@open-qa-stack/domain` déclare pour ce qui garde les sessions ; [les opérations sur les sessions](engine.md#les-opérations-sur-les-sessions) sont écrites contre ce port.

Il lit le projet, les sessions, une session, ses événements après un rang, et ses messages en attente. En plus, il a une commande pour chaque étape de la vie d'une session. Chaque commande est une transaction : elle a lieu en entier ou pas du tout.

Par exemple, une personne ouvre une session par l'API : l'API envoie `ask`, puis `start` quand son tour vient ; l'exécution envoie `append` au fil de son travail, et `complete` à la fin.

### Les commandes

| Commande | Envoyée par | Ce qu'elle fait |
|---|---|---|
| `ask(opening, host)` | Une personne qui ouvre une session, par le processus qui va l'héberger | Insère une session, `queued`, sous un nouvel identifiant, avec ce que la personne a demandé comme premier événement, un `user_message`, et son hôte avec un premier battement. Répond la session. |
| `start(id, host)` | L'hôte, quand le tour de la session vient | La session passe `running`, et un `state_changed` le dit ; celui qui la démarre en est l'hôte à partir de là. Répond la session. |
| `append(id, events)` | L'exécution de la session | Ajoute les événements que l'exécution raconte, aux rangs qui suivent le dernier événement de la session, et date la session du dernier d'entre eux. |
| `say(id, text)` | Une personne qui parle à une session | Prend un message de la personne : une ligne de `session_messages` sous le numéro qui suit le dernier, et un `user_message` avec ce numéro. Répond le numéro. |
| `resume(id, text, host)` | Une personne qui en dit plus à une session terminée, par le processus qui va l'héberger | La session repasse `queued` pour un nouveau tour : un `user_message` sans numéro dit ce que la personne lui demande, puis un `state_changed` le changement. La session ne contient plus le résultat du tour précédent, que la fin de ce tour a donné, et oublie une interruption demandée pendant qu'elle tournait. Le processus qui la reprend en est l'hôte, avec un premier battement. Répond la session. |
| `deliver(id, number, agent)` | L'exécution de la session | Marque un message en attente comme reçu par un agent, ce que dit un `message_delivered`. `pendingMessages(id)` lit ceux qui restent à remettre, dans l'ordre de leurs numéros. |
| `complete(id, result)` | L'exécution de la session | Termine la session avec son résultat : elle passe `completed`, et un `state_changed` le dit avec ce résultat. |
| `interrupt(id)` | L'hôte d'une session, qui l'arrête | Termine la session sans résultat : elle passe `interrupted`, et un `state_changed` le dit. |
| `requestInterruption(id, silentForMs)` | Un processus qui n'exécute pas la session | Interrompt aussitôt une session en attente, et une session dont l'hôte est silencieux. Pour une session qui tourne sous un hôte qui bat, garde la date de la demande sur la session : `interruptionRequests(host)` donne à un hôte les sessions qu'on lui demande d'interrompre. |
| `pause(id, paused)` | Une personne, par n'importe quel processus | Retient les agents d'une session en cours entre deux actions, ou les laisse continuer : une session en attente démarre retenue, et une fin l'oublie. `pausedSessions(host)` donne à un hôte les sessions dont il retient les agents. Répond la session, `paused` tant qu'ils sont retenus. |
| `skip(id, step)` | Une personne, par n'importe quel processus | Saute une étape d'une session en cours, parmi celles qu'une personne peut sauter : une session en attente démarre sans elle, et une fin ou une reprise l'oublie. `skipRequests(host)` donne à un hôte les étapes sautées dans les sessions qu'il exécute. Répond la session, l'étape parmi `skipped`. |
| `beat(host)` | Un hôte, à chacun de ses battements | Date le dernier battement de l'hôte sur chaque session en cours qu'il héberge. |
| `release(host)` | Un hôte qui s'arrête | Vide le battement de l'hôte sur les sessions qu'il héberge encore : elles se lisent aussitôt comme laissées. |
| `takeOver(host, silentForMs)` | Un hôte qui reste | Lui donne les sessions `queued` dont l'hôte est silencieux, avec un premier battement. Répond leurs identifiants, dans l'ordre où elles ont été demandées. |
| `abandonSilent(silentForMs)` | Un hôte, au démarrage et à chacun de ses battements | Interrompt chaque session `running` dont l'hôte est silencieux, chacune avec son `state_changed`. Répond leurs identifiants. Une session dont l'hôte bat lui est laissée, et une session en attente reste en attente. |

### Les états visés par chaque commande

Les états visés par une commande, et l'état dans lequel elle laisse la session, sont énoncés une fois, sans base, dans `SESSION_LIFE` de `@open-qa-stack/domain` :

| Commande | Pour une session | La laisse |
|---|---|---|
| `start` | `queued` | `running` |
| `append`, `deliver` | `running` | telle quelle |
| `complete` | `running` | `completed` |
| `say` | `queued` ou `running` | telle quelle |
| `resume` | `completed` ou `interrupted` | `queued` |
| `interrupt` | `queued` ou `running` | `interrupted` |
| `beat`, la règle de `beat` et `release` | `queued` ou `running` | telle quelle |
| `takeOver` | `queued` | telle quelle |
| `abandon`, la règle de `abandonSilent` | `running` | `interrupted` |

`ask` ouvre une session `queued`, et seul `resume` fait sortir de `completed` ou `interrupted`.

Le store lit ses décisions dans ce tableau et les tient avec ses requêtes : l'état dans lequel une session est demandée, l'état que pose `start`, les états que sélectionnent `beat`, `takeOver` et `abandonSilent` et celui que pose le dernier, et le refus d'une commande. `requestInterruption` est une interruption demandée d'ailleurs, jugée comme `interrupt` : le store l'exécute lui-même, ou la laisse à l'hôte.

### Refus

Une commande qui nomme une session est refusée, et n'écrit rien, avec une des erreurs de `@open-qa-stack/domain` :

| Erreur | Quand |
|---|---|
| `UnknownSessionError` | L'identifiant ne nomme aucune session. |
| `SessionEndedError` | La session est `completed` ou `interrupted`, et la commande n'est pas `resume`. |
| `SessionStateError` | La session est en cours dans un état que la commande ne vise pas : elle attend encore et reçoit un événement, une remise ou son résultat, elle tourne et est redémarrée, ou elle est reprise alors qu'elle est en cours. |
| `MessageNotPendingError` | `deliver` nomme un message que la session ne contient pas, ou qu'un agent a déjà reçu : un message est remis une fois. |

Une exécution dont la session a été terminée sous elle l'apprend à la prochaine chose qu'elle écrit, et s'arrête.

### Quand deux commandes se croisent

Deux commandes peuvent atteindre une session au même moment : un message d'une personne pendant que l'exécution ajoute des événements, par exemple. Le store garantit ceci :

- **Un rang et un numéro sont donnés une fois, sans trou.** Chaque commande sur une session commence par écrire dans la ligne de la session l'état qu'elle a déjà, qu'elle relit. À partir de là, la base tient la ligne pour la transaction : deux commandes sur la même session passent l'une après l'autre. La seconde lit le dernier rang, et le dernier numéro, une fois la première validée. La requête est la même sur les deux bases ; sur SQLite, où un seul processus écrit à la fois, c'est elle qui prend le tour d'écriture dès la première requête.
- **Une commande est jugée sur l'état qu'elle trouve quand elle écrit.** L'état qu'elle relit est un état qu'aucune autre commande ne peut changer avant qu'elle finisse.
- **Une session est démarrée une fois, et reprise une fois depuis une fin.** De deux commandes qui démarrent la même session, ou qui la reprennent depuis la même fin, l'une est refusée.
- **Une session et l'événement qui dit son état changent ensemble.** Une session qui se lit comme terminée contient toujours le `state_changed` qui clôt ses flux.

### Identifiants, dates et notifications

L'identifiant que donne `ask` est `session-`, la date à la milliseconde, et huit caractères hexadécimaux aléatoires, comme `session-2026-11-16T08-12-45-120Z-9f3a1c2b`. Les identifiants se trient dans l'ordre où les sessions ont été demandées, et deux sessions demandées dans la même milliseconde diffèrent. Un client n'y lit rien.

Ce que le store date (une session qu'il ouvre, les événements qu'il raconte lui-même, un message, une remise), il le date à l'horloge du processus qui exécute la commande. Les événements qu'une exécution ajoute portent les dates qu'elle leur a données.

Le store ne notifie personne, et rien n'écoute la base. Le processus qui écrit un événement réveille les flux ouverts sur la session [dans sa propre mémoire](engine.md#le-trajet-dun-événement). Un processus qui suit une session qu'un autre exécute relit la base, deux fois par seconde.

## Les révisions de la configuration

`ConfigurationStore` est le seul endroit qui écrit les révisions. Il implémente `ConfigurationStorePort` de `@open-qa-stack/domain` :

| Méthode | Ce qu'elle fait |
|---|---|
| `inForce()` | Lit la révision en vigueur. |
| `revisions()` | Liste les révisions sans leurs documents, la plus récente d'abord. |
| `record(entry, basedOn)` | La seule commande : enregistre une révision par-dessus celle dont elle part. |

- **Une révision part de la révision en vigueur.** Une révision partie d'une autre (remplacée depuis, ou qui n'existe pas) est refusée avec `StaleRevisionError`, qui nomme la révision en vigueur, et rien n'est gardé.
- **De deux révisions parties de la même au même moment, une seule est gardée.** La transaction écrit d'abord : elle insère la ligne du numéro suivant, que l'autre tient déjà ou attend. La requête est la même sur les deux bases.

## Les documents des sources de connaissance

`DocumentStore` est le seul endroit qui écrit les documents. Il implémente `DocumentStorePort` de `@open-qa-stack/domain` :

| Méthode | Ce qu'elle fait |
|---|---|
| `list(source)` | Liste les documents d'une source, sans leurs textes. |
| `documents(source)` | Les lit avec leurs textes. |
| `read(source, name)` | En lit un. |
| `put(source, entries)` | Garde un dépôt. |
| `remove(source, name)` | Supprime un document. |

- **Un dépôt est gardé en entier ou pas du tout**, en une transaction : un document d'un nom que la source contient déjà le remplace, et reçoit une nouvelle date.
- **Les documents d'une source sont listés par leurs noms**, unité de code par unité de code, de la même façon sur les deux bases quelle que soit leur collation.
- **Le store n'applique aucune règle de dépôt.** Quelles sources acceptent des documents, quels noms, formats et tailles : c'est aux [opérations sur les documents](engine.md#les-opérations-sur-les-documents) de le dire, avant que rien ne soit gardé.

## Les mémoires des agents

`MemoryStore` est le seul endroit qui écrit les mémoires des agents. Il implémente `MemoryStorePort` de `@open-qa-stack/domain` :

| Méthode | Ce qu'elle fait |
|---|---|
| `list(filter)` | Liste les mémoires qui égalent chaque filtre donné (un domaine, une sorte, une source, ou plusieurs d'entre eux), dans l'ordre où elles ont été écrites. |
| `add(memory)` | Garde une mémoire qui vient d'être écrite. |
| `revise(id, content, revised)` | Corrige ce que dit une mémoire, et dit si une mémoire de cet identifiant était gardée. |

- **Une mémoire est une ligne de `memories`, sous un identifiant qui ne change jamais** : son domaine, sa sorte, son texte, ses étiquettes en JSON, sa source, qui l'a écrite (le rôle et la tâche de l'agent, et la date), et qui l'a corrigée en dernier, dans trois colonnes vides tant qu'elle ne l'a pas été.
- **Une correction change ce que dit la mémoire, rien d'autre** : son texte, ses étiquettes et sa source sont remplacés ; son identifiant, son domaine, sa sorte et son auteur restent.
- **Les filtres sont exacts**, sur l'index `memories_domain_kind` : un domaine est comparé tel qu'il est écrit, casse comprise.
- **Deux mémoires écrites dans la même milliseconde sont listées dans l'ordre de leurs identifiants**, unité de code par unité de code, de la même façon sur les deux bases.
- **Le store ne classe rien.** [Les outils des agents](../agents/cartographer.md#mémoire) classent ce qu'il liste, selon la règle de `rankMemories` dans `@open-qa-stack/domain`.

## Plusieurs processus sur une même base

Les processus d'une instance ne partagent que la base : le registre des exécutions en cours est dans la mémoire de chacun. La base est donc l'endroit où ils se retrouvent, par trois colonnes de `sessions` et les commandes ci-dessus. [Le moteur](engine.md#plusieurs-processus-sur-un-même-store) dit ce que chaque processus en fait. Voici ce que le store garantit :

- **Une session a un seul hôte**, écrit quand elle est demandée et quand elle est démarrée. Seul `takeOver` donne une session en attente à un autre processus, et seulement quand son hôte est silencieux.
- **Un hôte est silencieux** quand son battement sur la session est vide, ou plus ancien que le délai donné à la commande qui demande : 15 secondes, au rythme du moteur, à l'horloge du processus qui demande. Un battement qui a exactement cet âge reste un battement. Les processus d'une instance sont censés tourner sur des horloges qui s'accordent bien en deçà de ce délai.
- **`abandonSilent` et `takeOver` ne touchent jamais la session d'un hôte qui bat**, quel que soit l'envoyeur et quelle que soit la fréquence. Un processus qui démarre à côté d'un autre n'en interrompt rien.
- **Une interruption demandée d'ailleurs n'est jamais perdue ni brutale.** Elle interrompt aussitôt ce que personne n'exécute, et attend sur la session l'hôte de ce que quelqu'un exécute.
- **Un processus qui ne fait que lire ou poster n'écrit aucun battement.** `sessions`, `session`, `eventsAfter`, `say` et `requestInterruption` sont tout ce qu'il envoie.

Une session laissée `running` par un hôte mort le reste jusqu'à ce qu'un processus envoie `abandonSilent` ou `requestInterruption`. Rien dans la base ne la termine d'elle-même.

## Tests

Les tests d'accès aux données tournent sur de vraies bases ; aucune doublure de test ne remplace le SQL.

Les tests valables pour toutes les bases sont écrits une fois, dans `packages/store/test/each-database`, et tournent une fois sur chacune. `OQAS_TEST_DATABASE` leur indique la base de l'exécution. Chaque fichier de test crée ses propres bases (un fichier SQLite dans un dossier à lui, ou une base sur le serveur PostgreSQL de test) et les supprime : des fichiers qui tournent en même temps ne voient jamais les données les uns des autres.

| Exécution | Commande | Ce qu'il faut |
|---|---|---|
| Le store sur SQLite, avec les tests qui n'ont besoin d'aucune base et celui de deux processus sur un fichier | `pnpm exec vitest run --project store` | Rien : elle prend une seconde, et c'est la boucle de développement. |
| Le store sur PostgreSQL, avec les tests de ce que seul un serveur fait : un pool, un serveur injoignable, deux processus qui migrent en même temps | `pnpm exec vitest run --project store-postgres` | Un moteur de conteneurs. |
| L'API, sur les deux | `pnpm --filter @open-qa-stack/api test` | Un moteur de conteneurs. |
| Tout | `pnpm test`, et `pnpm check` | Un moteur de conteneurs. |

Une exécution sur PostgreSQL démarre un serveur jetable pour elle-même, dans un conteneur de l'image ci-dessus, et le supprime ensuite.

- Elle utilise le moteur de conteneurs nommé dans `OQAS_CONTAINER_ENGINE`, sinon le premier de `podman` et `docker` trouvé dans le chemin.
- Chaque conteneur que démarrent les tests porte l'étiquette `oqas-test=1`.
- Les conteneurs d'une exécution sont supprimés à sa fin, y compris quand elle est interrompue par `SIGINT` ou `SIGTERM`.

Pour faire tourner ces tests sur un serveur déjà démarré, comme la base de développement, donnez son URL, avec un utilisateur autorisé à créer des bases :

```sh
OQAS_TEST_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm exec vitest run --project store-postgres
OQAS_TEST_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api test
```

Ce que partagent les tests des deux paquets se trouve dans `packages/store/test/support`, que le store exporte sous `@open-qa-stack/store/testing` :

- les deux bases telles que les tests les voient ;
- le serveur jetable, et ce qui le démarre une fois par exécution ;
- une base avec le schéma de l'instance et son store.
