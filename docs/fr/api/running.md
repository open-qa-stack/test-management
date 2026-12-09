# Lancer l'API

[English](../../en/api/running.md) · **Français**

`@open-qa-stack/api` est le back end d'une instance : le processus qui reste en marche, sert les sessions sous `/api` et les exécute. Vous le lancez une fois, sur un dépôt de tests, et la console comme la commande `oqas` passent par lui.

```sh
pnpm --filter @open-qa-stack/api build
OQAS_PORT=8080 OQAS_REPOSITORY=/srv/tests pnpm --filter @open-qa-stack/api start
```

C'est tout ce qu'il lui faut. Derrière ces deux lignes :

- C'est une application NestJS sur l'adaptateur Fastify.
- Il garde son état dans une seule base, décrite dans [la base de données](../contributing/database.md) : un fichier SQLite dans son dépôt de tests, sauf si vous lui en donnez une autre.
- Il n'a besoin de rien d'installé à côté : ni serveur de base de données, ni fournisseur d'identité, ni coffre à secrets, ni cache. SQLite arrive avec les dépendances, sous la forme d'[un module natif dont les binaires sont dans son paquet](../contributing/database.md#sqlite).
- Il sert les sessions sous `/api`, et [la console](#la-console) à côté quand vous lui en donnez une.
- Il exécute les sessions qu'on lui demande avec [le moteur](../contributing/engine.md), une à la fois, dans le dépôt de tests que vous lui donnez.
- [La commande `oqas`](../use/command.md), lancée sur le même dépôt de tests, atteint la même base. L'API sert les sessions qu'un terminal a ouvertes, et un terminal lit, suit, parle à et interrompt les sessions que l'API exécute.

Pour garder la base sur un serveur PostgreSQL, donnez son URL, et appliquez ses migrations avant que l'API démarre :

```sh
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
OQAS_PORT=8080 OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas OQAS_REPOSITORY=/srv/tests \
  pnpm --filter @open-qa-stack/api start
```

## Configuration

L'API lit sa configuration une seule fois, au démarrage, et uniquement dans les variables d'environnement. Rien d'autre n'est lu ensuite.

| Variable | Type | Obligatoire | Secrète | Par défaut | Exemple | Ce qu'elle règle |
|---|---|---|---|---|---|---|
| `OQAS_HOST` | un texte non vide | non | non | `0.0.0.0` | `127.0.0.1` | L'adresse sur laquelle l'API écoute. |
| `OQAS_PORT` | un entier de 1 à 65535 | oui | non | | `8080` | Le port TCP sur lequel l'API écoute. |
| `OQAS_DATABASE_URL` | une URL de base : postgres:// ou postgresql:// avec un nom d'hôte pour un serveur PostgreSQL, ou sqlite: suivi du chemin d'un fichier | non | oui | | `postgres://oqas:change-me@127.0.0.1:5432/oqas` | L'URL de connexion à la base de l'instance, pour la garder ailleurs que dans le dépôt de tests. Sans elle, la base est un fichier SQLite dans le dossier d'état du dépôt de tests. |
| `OQAS_REPOSITORY` | le chemin absolu d'un dossier | non | non | | `/srv/tests` | Le dépôt de tests où les sessions s'exécutent. Sans elle, l'API sert les sessions qu'elle détient et n'en ouvre aucune. |
| `OQAS_CONSOLE` | le chemin absolu d'un dossier qui contient index.html | non | non | | `/srv/console` | La console construite, que l'API sert alors sur sa propre adresse, à côté de ses routes. Sans elle, l'API sert ses routes seules. |

**L'une de `OQAS_DATABASE_URL` et `OQAS_REPOSITORY` doit être définie.** Sans aucune des deux, l'API refuse de démarrer, dans un message qui les nomme toutes les deux.

### Où est la base

- **Sans `OQAS_DATABASE_URL`**, la base est un fichier SQLite, `oqas.db`, dans le dossier d'état du dépôt de tests : `.oqas`, sauf si `oqas.json` en nomme un autre sous `repository.stateDir`. L'API crée le dossier et le fichier s'ils manquent : rien à installer, rien à préparer. `oqas --init` fait ignorer le fichier par git.
- **Avec `OQAS_DATABASE_URL`**, la base est celle que nomme l'URL : un serveur PostgreSQL, `postgres://…`, ou un fichier SQLite rangé ailleurs, `sqlite:<path>`. Tout ce que fait l'API est identique sur les deux ; [la base de données](../contributing/database.md#un-schéma-deux-bases) dit à quoi sert chacune.

### Le dépôt de tests et la console

- `OQAS_REPOSITORY` nomme le dépôt de tests où les sessions s'exécutent, sur la machine de l'API. Sans elle, l'API démarre quand même et sert le projet et les sessions que contient sa base. Elle refuse d'ouvrir une session avec `503` et le code [`unavailable`](sessions.md#problèmes), dans un détail qui dit quoi définir.
- `OQAS_CONSOLE` nomme le dossier de [la console construite](#la-console), que l'API sert alors sur sa propre adresse.

### Les variables des exécutions

[La configuration du dépôt de tests](../use/configuration.md) nomme d'autres variables : la clé du modèle, les comptes de test, une chaîne de connexion. Chaque exécution les lit dans le même environnement, comme la ligne de commande : définissez-les pour l'API comme vous le feriez pour `oqas`.

Les programmes qu'une exécution lance (npm, les tests) reçoivent les variables dont ils ont besoin et aucune autre. L'URL de la base ne leur parvient pas.

### Quand une valeur est fausse

Une variable obligatoire absente ou une valeur invalide arrête le démarrage avant que quoi que ce soit n'écoute. Le processus se termine avec le code `1` et écrit sur la sortie d'erreur une ligne par variable en faute. Chaque ligne nomme la variable et la règle qu'elle enfreint, jamais sa valeur :

```text
The configuration is invalid:
- OQAS_PORT must be an integer from 1 to 65535.
```

Une variable marquée secrète n'apparaît jamais dans un journal, un message d'erreur ou une réponse, ni entière ni en partie. Par exemple, une erreur de connexion à la base est signalée sans l'URL et sans son mot de passe.

## Démarrage

Avant d'écouter, l'API remet sa base en ordre. Ce qu'elle fait dépend de qui possède la base.

**Un fichier SQLite** appartient à l'instance seule : personne n'est à prévenir avant que son schéma change.

- L'API ouvre le fichier (en le créant s'il manque), applique les migrations qu'elle n'a pas encore appliquées, puis démarre.
- Quand le fichier ne peut pas être ouvert (son dossier ne peut pas être créé, ou le processus n'a pas le droit d'y écrire), l'API ne démarre pas. Le processus se termine avec le code `1` et écrit pourquoi sur la sortie d'erreur, avec le chemin du fichier.

**Un serveur PostgreSQL** peut être partagé, et peut revenir après une absence :

| La base | Ce que fait l'API |
|---|---|
| répond et a appliqué toutes les migrations | Démarre. |
| répond, mais des migrations sont en attente | Ne démarre pas. Le processus se termine avec le code `1` et écrit sur la sortie d'erreur combien de migrations sont en attente, et que [la commande de migration](../contributing/database.md#migrations) les applique. |
| est injoignable | Démarre quand même, journalise un avertissement, et se déclare non prête jusqu'à ce que la base réponde. D'ici là, ses routes du projet et des sessions répondent `503` avec le code [`unavailable`](sessions.md#problèmes). Dès que la base répond, elles la servent, sans redémarrer l'API. |

### Reprendre les sessions laissées

Dès que sa base répond, et avant d'exécuter quoi que ce soit, l'API :

1. enregistre le projet de son dépôt de tests ;
2. interrompt les sessions qu'un processus mort a laissées `running` (un processus tué au milieu de l'une d'elles), et les journalise ;
3. reprend les sessions qu'un tel processus a laissées en attente, et les lance dans l'ordre où elles ont été demandées.

Quand la base n'a pas répondu au démarrage, cela se fait à la prochaine ouverture d'une session.

Un processus est considéré comme mort quand il s'est arrêté, ou quand il n'a pas battu sur ses sessions depuis 15 secondes. Tout processus qui exécute des sessions [bat sur elles dans la base](../contributing/engine.md#plusieurs-processus-sur-un-même-store), chaque seconde. Les sessions d'un processus qui bat lui sont laissées. Par exemple, une API qui démarre pendant qu'un terminal exécute `oqas --brief` sur la même base n'interrompt rien, sert cette session, et ne la reprend en aucun cas.

Une API tuée puis relancée dans ces 15 secondes trouve ses anciennes sessions pas encore silencieuses. Elle s'en occupe au battement suivant, pas au démarrage.

### Des migrations qui arrivent tard

Sur un serveur, les migrations en attente sont vérifiées avant que l'API écoute, et par la route de disponibilité ; les autres routes ne les vérifient pas. Ainsi, une base injoignable au démarrage, qui revient plus tard avec des migrations en attente, fait répondre `migrations_pending` à la route de disponibilité, pendant que les autres routes continuent de servir sur ce schéma. N'envoyez des requêtes à une instance qu'une fois qu'elle se déclare prête, et appliquez les migrations pour la rendre prête.

## Santé

`GET /api/health` répond tant que le processus sert des requêtes, sans authentification :

```http
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8

{"status":"ok"}
```

| Champ | Valeur |
|---|---|
| `status` | Toujours `ok` : le processus a répondu. |

La route ne révèle ni la configuration, ni les versions des dépendances, ni quoi que ce soit sur l'hôte.

## Disponibilité

`GET /api/health/ready` dit si l'instance peut servir, sans authentification. Elle répond `200` quand la base répond et a appliqué toutes les migrations, et `503` sinon. Le processus continue de répondre dans les deux cas.

```http
HTTP/1.1 503 Service Unavailable
content-type: application/json; charset=utf-8

{"status":"not_ready","checks":{"database":"unreachable"}}
```

| Champ | Valeur |
|---|---|
| `status` | `ready` ou `not_ready`. |
| `checks.database` | `up` : la base répond et son schéma est à jour. `unreachable` : aucune connexion ne peut être ouverte. `migrations_pending` : la base répond, mais n'a pas appliqué toutes les migrations. |

Chaque changement d'état de la base est journalisé une fois, dès la vérification du démarrage, en avertissement quand l'instance n'est pas prête.

Un serveur PostgreSQL qui coupe une connexion, inactive ou pendant une requête, est aussi journalisé en avertissement. La requête qu'il a interrompue reçoit `503 unavailable`, comme quand aucune connexion ne peut être ouverte, et le processus continue.

Avec un fichier SQLite, la route n'en dit guère plus que la route de santé. L'API ne démarre ni sans son fichier ni avec une migration en attente, et garde ensuite le fichier ouvert : une instance démarrée répond `ready` tant que son processus tourne. La route est conservée pour que ce qui surveille une instance pose la même question, quelle que soit sa base.

## Erreurs

Toute réponse qui n'est pas un succès est un problème, au sens de la RFC 9457, servi en `application/problem+json`. Cela comprend une route qui n'existe pas, un corps que l'API ne sait pas lire, et une panne de l'API.

- Seule la route de disponibilité répond `503` avec le corps ci-dessus.
- Une panne de l'API reçoit `500` sans son message, qui est journalisé.

Le corps et ses codes sont décrits dans [les problèmes](sessions.md#problèmes).

## La console

Donnez à l'API le dossier d'une console construite dans `OQAS_CONSOLE` (`apps/web/dist`, une fois `pnpm --filter @open-qa-stack/web build` lancé) et elle sert la console sur la même adresse que ses routes. La console atteint alors son instance sur sa propre origine, sans proxy entre elles.

L'API sert ses routes sous `/api`, et rien d'autre à cet endroit : un chemin sous `/api` qui n'est pas une route reçoit un problème, jamais une page. Partout ailleurs, elle sert la console :

- **Un chemin qui nomme un fichier du build** reçoit ce fichier, avec le type de média de son extension et un `ETag` qu'un navigateur redemande. Les fichiers sous `assets/`, qui portent une empreinte de leur contenu dans leur nom, sont gardés un an, `immutable`. Tout autre fichier, `index.html` en tête, est `no-cache` : un nouveau build est vu à la visite suivante.
- **Un chemin qui ne nomme aucun fichier et n'en a pas l'air** (une route de la console) reçoit `index.html`. Un chemin qui a l'air d'un fichier, avec une extension, est une route qui n'existe pas.
- **Rien hors du dossier**, et aucun fichier dont le nom commence par un point, n'est jamais servi.

Le dossier est servi par [`@fastify/static`](https://github.com/fastify/fastify-static), qui liste ses fichiers au démarrage de l'API : une console reconstruite est servie une fois l'API relancée.

Sans `OQAS_CONSOLE`, l'API sert ses routes seules. Un reverse proxy qui sert la console d'ailleurs transmet alors ce qui est sous `/api` à l'API tel quel, sans réécrire le chemin.

[`oqas --ui`](../use/command.md#la-console) lance cette même application dans le processus de la commande, sur cette machine.

> **L'API ne demande à personne qui il est.** Quiconque atteint son adresse lit les sessions, en ouvre une et en arrête une. Gardez-la sur un réseau de confiance, ou derrière quelque chose qui authentifie pour elle.

## Démarrer l'API depuis un programme

Le paquet a une seule entrée, `startApi`, que son propre programme et la commande `oqas` appellent tous deux :

```ts
import { startApi } from "@open-qa-stack/api";

const api = await startApi({ host: "127.0.0.1", port: 0, database, repository, console, runs: { env } });
console.log(api.url);
await api.close();
```

`startApi` reçoit en réglages tout ce avec quoi l'API démarre, et ne lit rien d'autre, pas même l'environnement du processus. Le programme du paquet lui donne ce qu'il a lu dans ses variables ; une commande, ce qu'elle a lu dans ses arguments.

| Réglage | Ce qu'il fait |
|---|---|
| `port` | `0` écoute sur un port libre quelconque, que `url` indique. |
| `signals` | Les signaux qui ferment l'API et terminent le processus. Sans lui, c'est celui qui a démarré l'API qui la ferme. |
| `logger` | Où elle journalise. |
| `runs` | Ce avec quoi travaillent les exécutions de ses sessions : l'environnement dans lequel la configuration du dépôt de tests lit d'abord ses secrets. |

## Sessions

Les routes du projet et des sessions, et le flux de leurs événements, sont décrits dans [les sessions](sessions.md).

L'API héberge [les opérations sur les sessions](../contributing/engine.md#les-opérations-sur-les-sessions) du moteur. Elle garde les sessions dans la base, et exécute elle-même celles qu'on ouvre par elle, une à la fois, en appelant le moteur dans son propre processus. Il n'y a pas d'autre processus à lancer.

Ce qu'un autre processus de l'instance demande à une session que l'API exécute (un message ou une interruption, envoyés par `oqas say` et `oqas stop`) attend dans la base. L'API le lit à son battement suivant, en moins d'une seconde.

L'API ne tient aucune connexion en dehors de celles vers sa base : le pool d'un serveur, ou celle d'un fichier. Les flux des sessions qu'elle exécute sont réveillés en mémoire, à mesure qu'elle écrit leurs événements. Le flux d'une session qu'un autre processus exécute relit la base deux fois par seconde.

**Derrière un proxy :** le flux d'événements dure longtemps, donc un proxy devant l'API ne doit pas mettre en tampon les réponses `text/event-stream`. Le flux porte un commentaire toutes les 15 secondes : un délai d'inactivité du proxy au-delà suffit.

Ce que l'API journalise des sessions, sous `Sessions` :

- une session qui démarre, et une qui se termine ;
- une session dont l'exécution a échoué ;
- une écriture en base qui attend, puis passe à nouveau ;
- les sessions qu'elle a trouvées laissées en cours ;
- une base qui ne répond pas à son battement, puis répond à nouveau.

## Arrêt

Sur `SIGTERM` ou `SIGINT`, l'API :

1. termine les flux d'événements encore ouverts, et ne lance plus aucune session ;
2. demande à la session en cours de s'arrêter : ses agents refusent de continuer, son exécution se termine d'elle-même, et la session est écrite `interrupted` ;
3. attend cela jusqu'à 10 secondes ;
4. ferme ses connexions à la base, ses modules et son serveur, et se termine sur ce signal.

Les sessions qui attendaient restent `queued`, et s'exécutent au retour de l'API. L'API retire ses battements en s'arrêtant, pour que la prochaine API qui démarre les reprenne aussitôt.

Quand la session ne s'est pas terminée à temps (une installation ou les tests étaient en cours), l'API le journalise et se termine quand même. La session reste `running` dans la base jusqu'à ce qu'un processus qui héberge des sessions l'interrompe (l'API à son redémarrage, ou un `oqas --brief`), ou que quelqu'un demande son interruption. Il en va de même pour la session d'une API tuée sans un signal qu'elle sait traiter, une fois son silence long de 15 secondes.

Une session interrompue n'est pas reprise : redemandez-la. Ce que son exécution a écrit dans le dépôt de tests y reste : la branche de la conception et ses commits, les cartes, les traces.

## Développement

NestJS s'appuie sur les décorateurs TypeScript historiques et sur les métadonnées que le compilateur émet pour eux, que Node ne sait pas retirer d'un fichier `.ts`. Contrairement aux autres paquets, celui-ci est donc compilé dans `dist/` avant de s'exécuter, et ses tests s'exécutent sur les fichiers compilés. La couverture est ramenée à `src/` par les source maps.

Les paquets de l'espace de travail qu'il importe, dont `@open-qa-stack/engine` et `@open-qa-stack/store`, ne contiennent aucun décorateur : Node les exécute depuis leurs sources.

Les tests qui passent par une base sont écrits une fois et s'exécutent sur les deux, un fichier SQLite et un vrai serveur PostgreSQL ; voir [la base de données](../contributing/database.md#tests). Les tests qui exécutent une session le font dans un dépôt de tests fait pour eux, avec un serveur de modèle qui répond selon un script et des doublures de npm et de Playwright : aucun test n'appelle de modèle.

Avec ces source maps, une ligne avant la première ou après la dernière instruction qui émet du code compte comme non couverte. Dans un module qui contient du code, placez les imports de valeurs en premier, et déplacez dans son propre fichier un type déclaré seul en haut ou en bas d'un module.
