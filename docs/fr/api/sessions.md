# Sessions

[English](../../en/api/sessions.md) · **Français**

Une session est une demande faite aux agents, et le travail que cette demande lance. Ces routes vous permettent d'ouvrir une session, de suivre ce que font ses agents au moment où ils le font, de leur parler pendant qu'ils travaillent, et de mettre le travail en pause, de le reprendre ou de l'interrompre. La console web suit les agents par ces mêmes routes.

Un échange typique ressemble à ceci :

1. `POST /api/sessions` avec `{"request":"cover the search of a customer"}` ouvre une session.
2. `GET /api/sessions/:id/events` diffuse ce que font les agents, en direct.
3. `POST /api/sessions/:id/messages` corrige leur direction pendant qu'ils travaillent.
4. Une fois la session terminée, `POST /api/sessions/:id/resumption` lance un nouveau tour avec ce que vous avez à ajouter.

## Les routes

| Route | Réponse |
|---|---|
| `GET /api/project` | Le projet. |
| `GET /api/sessions` | La liste des sessions, la plus récente d'abord. |
| `GET /api/sessions/:id` | Une session. |
| `GET /api/sessions/:id/events` | Les événements d'une session, en flux d'événements envoyés par le serveur. |
| `GET /api/sessions/:id/screen` | Les pages que pilotent les agents d'une session, en direct, en flux d'événements envoyés par le serveur. |
| `POST /api/sessions/:id/screen/designation` | Dit comment un test trouve un élément d'une page que pilotent les agents, pour le commenter. |
| `POST /api/sessions` | Demande une session. |
| `POST /api/sessions/:id/messages` | Envoie un message à une session en cours. |
| `POST /api/sessions/:id/resumption` | Reprend une session terminée, pour un nouveau tour sur un message. |
| `POST /api/sessions/:id/interruption` | Interrompt une session en cours. |
| `PUT /api/sessions/:id/pause` | Retient les agents d'une session en cours avant leur prochaine action. |
| `DELETE /api/sessions/:id/pause` | Les laisse agir de nouveau. |
| `PUT /api/sessions/:id/skips/:step` | Saute une étape d'une session en cours : `reference`, le passage des tests existants avant la conception. |

Une session est *en cours* tant qu'elle est `queued` ou `running`, et *terminée* une fois `completed` ou `interrupted`.

Bon à savoir avant de les appeler :

- Toutes les routes de l'API sont sous `/api`, où que tourne l'API. Tout ce qui est sous ce chemin est REST, et rien d'autre ne l'est : le reste de l'adresse est [la console](running.md#la-console), quand l'API la sert.
- Chaque route est l'une des [opérations sur les sessions](../contributing/engine.md#les-opérations-sur-les-sessions) du moteur, traduite en HTTP. L'API exécute les sessions qu'on lui demande, dans son propre processus.
- La forme de chaque corps est un type de `@open-qa-stack/domain/sessions`. Des champs, des types d'événement et des valeurs s'ajoutent avec le temps : un client ignore un champ, un type d'événement ou une valeur qu'il ne connaît pas.
- La configuration de l'instance a ses propres routes, sous `/api/configuration` : voir [la configuration](configuration.md).
- Le projet, la liste et une session sont servis avec `cache-control: no-store` : vous les lisez tels qu'ils sont maintenant.
- Toute réponse qui n'est pas un succès est [un problème](#problèmes).

## Projet

```http
GET /api/project

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"name":"shop-tests","applications":[{"id":"shop","name":"Shop"}]}
```

| Champ | Valeur |
|---|---|
| `name` | Le nom du projet : celui du dossier du dépôt de tests avec lequel l'API a démarré. Absent sur une instance qui n'en a jamais eu. |
| `applications` | Ses applications, chacune avec son `id` et son `name`. |

## Session

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"id":"session-2026-11-14T09-00-00-000Z-9f3a1c2b","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-14T09:00:00.000Z","lastEventAt":"2026-11-14T09:01:53.612Z","state":"completed","result":{"outcome":"passed","durationMs":113600,"modelRequests":50,"branch":"oqas/design-20261114T090002Z","tests":[{"id":"shop › customers.spec.ts:3 › Search a customer","verdict":"passed","reason":"Every attempt passed."}]}}
```

| Champ | Valeur |
|---|---|
| `id` | L'identifiant de la session. |
| `purpose` | `map` pour une session qui ne fait que cartographier la connaissance. L'instance en ouvre une d'elle-même quand une source n'a pas encore de fiche : elle n'écrit aucun test, ne demande rien à personne, et se termine `passed` une fois la base de connaissance écrite. Absent pour une session qui teste. |
| `request` | Ce qui a été demandé, dans les mots de la personne. Absent d'une session à laquelle rien n'a été demandé. |
| `environment` | L'environnement que vise le travail, quand la personne en a nommé un. |
| `scope` | La partie du projet à laquelle la session limite son travail — `applications`, `domains` et `levels` — quand elle a été [ouverte](#ouvrir-une-session) avec un périmètre. Absent pour tout le projet. |
| `interactive` | `true` quand la personne a demandé aux agents de l'interroger d'abord en cas de doute. Absent sinon. |
| `browser` | L'identifiant du navigateur de l'instance depuis lequel la session a été demandée ; ses agents relisent la page de ce navigateur en travaillant. Absent d'une session demandée autrement. |
| `openedAt` | Quand la session a été ouverte, en date ISO 8601. |
| `lastEventAt` | Quand son dernier événement a eu lieu. |
| `state` | Voir le tableau ci-dessous. |
| `paused` | `true` tant qu'une personne retient les agents d'une session en cours. Absent sinon. |
| `skipped` | Les étapes qu'une personne a sautées pendant que la session est en cours, comme `["reference"]`. Absent sinon. |
| `result` | Ce à quoi a abouti le dernier tour de la session. Présent une fois qu'elle est `completed`. |

| État | Sens |
|---|---|
| `queued` | La session a été demandée, ou reprise, et attend son tour : une seule session tourne à la fois, dans l'ordre des demandes. |
| `running` | Les agents travaillent. |
| `completed` | Le travail est fini ; `result` dit comment. |
| `interrupted` | Le travail s'est arrêté sans finir : son run s'est arrêté avant d'avoir un résultat, la session a été interrompue, ou l'API s'est arrêtée ou est morte. |

Un client lit un état qu'il ne connaît pas comme une session qui n'est plus en cours. Une session `completed` ou `interrupted` est de nouveau en cours une fois [reprise](#reprendre-une-session) : elle passe `queued`, puis `running`, et se termine à nouveau.

| Champ de `result` | Valeur |
|---|---|
| `outcome` | `answered` quand les agents ont répondu à la demande sans qu'un test soit nécessaire, `passed` quand tous les tests sont passés, `failed` quand l'un a échoué, `inconclusive` quand l'un n'a pas de verdict de succès ou d'échec, `stopped` quand le travail n'est pas allé à son terme. |
| `durationMs` | La durée du travail, en millisecondes. |
| `modelRequests` | Le nombre de requêtes envoyées au modèle. |
| `branch` | La branche du dépôt de tests sur laquelle ses tests ont été écrits, s'ils l'ont été. |
| `tests` | Le verdict de chaque test : son `id`, son `verdict` et la raison, `reason`. Le verdict est `passed`, `failed`, `blocked`, `indeterminate`, `skipped` ou `not_run` ; tout autre aboutissement d'une session est rendu comme `indeterminate`. |

`GET /api/sessions` renvoie les sessions, la plus récente d'abord, dans les `items` d'un objet. L'objet laisse la place à ce qu'une liste portera d'autre :

```http
GET /api/sessions

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"items":[{"id":"session-2026-11-14T09-00-00-000Z-9f3a1c2b","openedAt":"2026-11-14T09:00:00.000Z","lastEventAt":"2026-11-14T09:01:53.612Z","state":"interrupted"}]}
```

## Événements

`GET /api/sessions/:id/events` répond en `text/event-stream`, un flux d'événements envoyés par le serveur (*server-sent events*) : une réponse dans laquelle le serveur continue d'écrire. Vous recevez tous les événements de la session dans l'ordre de leurs identifiants, puis chaque nouvel événement au moment où il arrive. Chaque événement est un message : son `id` est l'identifiant de l'événement, et ses données sont l'événement en JSON.

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events

HTTP/1.1 200 OK
content-type: text/event-stream

id: 0
retry: 3000

id: 1
data: {"id":1,"at":"2026-11-14T09:00:00.000Z","type":"user_message","text":"cover the search of a customer"}

id: 2
data: {"id":2,"at":"2026-11-14T09:00:00.412Z","type":"state_changed","state":"running"}

id: 3
data: {"id":3,"at":"2026-11-14T09:00:00.420Z","type":"phase_started","phase":"configuration"}
```

Chaque événement a un `id` (son rang dans la session, à partir de 1), la date `at` à laquelle il a eu lieu, et un `type` :

| Type | Sens |
|---|---|
| `user_message` | La personne a dit quelque chose : `text`. Ce qui a ouvert la session, son premier événement, n'a pas de `number`, et a un `context` quand les agents ont reçu davantage après les mots de la personne — la navigation enregistrée, ou le navigateur depuis lequel la session a été demandée. Un message envoyé pendant que la session était en cours a son `number`, à partir de 1. |
| `message_delivered` | Un message envoyé pendant que la session était en cours a atteint un agent, `agent` : `message` est le numéro du message. |
| `agent_message` | Un agent a écrit quelque chose, ou a raisonné quand `reasoning` vaut true : `agent`, `text`. |
| `scope_resolved` | La configuration du run a été résolue : ce sur quoi travaille la session, son `environment`, les identifiants de ses `applications`, et les niveaux, `levels`, de la pyramide des tests dont sa conception est demandée, à partir de la base. Aucun autre niveau n'est conçu. Chaque tour d'une session reprise le redit ; la console et le terminal l'affichent une fois, puis de nouveau seulement s'il a changé. Un fil raconté avant que cet événement existe n'en a pas. |
| `harness_message` | Le harnais a demandé quelque chose à un agent, `to` : sa demande, puis chaque relance ; `level` quand il demande le plan d'un niveau de la pyramide des tests. |
| `phase_started` | Une phase, `phase`, du travail a commencé, sur une source de connaissance, `source`, ou pour le test d'un scénario, `scenario`, quand elle en a un. |
| `action_started` | Un agent a appelé un outil, `tool`, avec des `arguments` ; `action` identifie l'appel. L'aperçu, `look`, du fichier que l'agent a remis à l'outil, comme le test qu'il lance, quand il en a remis un : on peut le lire pendant que l'outil travaille. |
| `action_finished` | L'outil a répondu : l'`action`, son `outcome` (`passed`, `failed`, ou `done` quand la réponse ne dit ni l'un ni l'autre), le `result`, `durationMs`, l'aperçu, `look`, de la page qu'il a rendue, et les `tests` qu'a lancés un passage d'un fichier de tests, chacun avec son `id` et son `verdict`. Une session racontée avant que le début d'une action porte son fichier donne ce fichier ici. |
| `plan_accepted` | Le harnais a accepté un plan : ses `scenarios`, [chacun en entier](#les-scénarios-dun-plan). |
| `refusal` | Le harnais a refusé ce qu'un agent a remis, ou le travail a rencontré une erreur : `phase`, `text`, le `code` de la porte quand une porte a refusé, et le scénario concerné, `scenario`, quand le fil le connaît. |
| `note` | Le harnais a noté quelque chose qu'il a fait ou vu : `phase`, `text`. |
| `question_asked` | Un agent, `role`, a posé une question, `question`, à la personne plutôt que de deviner, avec les choix, `choices`, qu'il propose, aucun quand il n'en propose pas. |
| `question_answered` | La question de l'agent `role` a reçu une réponse, `answer`, donnée (`by`) par la personne, `person`, ou par l'arbitre à sa place, `arbiter`. |
| `scenario_closed` | Le harnais a clos un scénario, `scenario`, avec un `verdict`, au niveau, `level`, de son plan quand il est connu. |
| `state_changed` | La session a changé d'état, `state` : `running` une fois démarrée, puis `completed` ou `interrupted`. Le passage à `completed` porte le `result` de la session, qui clôt son fil sur le verdict de chaque test. |

| Sorte | Valeurs |
|---|---|
| Agents | `receptionist`, `cartographer`, `planner`, `plan_reviewer`, `writer`, `coherence_reviewer`, `code_reviewer` |
| Phases | `configuration`, `prerequisites`, `reception`, `survey`, `card`, `consolidation`, `knowledge-base`, `reference`, `plan`, `review`, `write`, `execution`, `summary` |

Un client ignore un événement dont il ne connaît pas le type, et lit une valeur qu'il ne connaît pas — une phase, un agent, un aboutissement — comme une valeur absente.

Les textes des événements sont ceux qu'ont écrits les agents et le harnais, jamais reformulés, et entiers : un message, une note, un refus, chaque texte que contiennent les `arguments` d'une action, son `result`, chaque ligne de son `look`. Une personne les lit jusqu'au bout, et la fin d'un refus dit quoi faire. Seul un texte qui s'emballe est coupé, comme un outil qui répond par un vidage complet, pour qu'un événement que reçoit chaque abonné garde une taille raisonnable : un texte de plus de 1 048 576 caractères en garde autant, et se termine par `…`.

### Les scénarios d'un plan

Un scénario d'un `plan_accepted` a toujours son `id`, son `title` et son `level`. Le reste est ce que le plan en a dit : chaque champ est présent quand le plan l'a donné, et absent d'un fil raconté avant que ce champ existe.

| Champ | Sens |
|---|---|
| `application`, `case` | L'application qu'il teste ; `nominal`, ou `negative` quand la saisie ne correspond à rien, est fausse ou est interdite. |
| `intent` | Ce qu'il vérifie, et pourquoi, en une phrase. |
| `kind` | Ce qu'il contrôle : `functional`, `visual`, `accessibility` ou `other`. |
| `effect` | `read` quand son test ne fait que lire les données de l'environnement, `write` quand il en modifie. |
| `domain`, `feature` | Le domaine de la base de connaissance dont il vient, et la fonctionnalité de ce domaine qu'il vérifie. |
| `sources` | Les sources sur lesquelles il s'appuie : chacune une `source`, et l'élément, `item`, que le plan en nomme. |
| `data` | Les valeurs que saisit son test : chacune une `value`, et `from`, la source ou l'application qui l'a montrée, ou `made-up`. |
| `steps` | Ses étapes, dans l'ordre : chacune une action de l'utilisateur, `action`, les attentes, `expects`, qui la vérifient — un `result`, les textes que l'écran montre, `shows`, et ceux qu'il ne montre plus, `absent` — et `restores`, vrai pour l'étape qui remet ce que le scénario a changé. |

Les numéros des actions de navigateur qu'une étape cite sont omis : seul le harnais les lit.

### Suivre et reprendre

Le flux s'ouvre sur un message sans données. Son `retry` dit au client combien de temps attendre, en millisecondes, avant de rouvrir un flux coupé. Son `id` répète l'identifiant après lequel le flux reprend, `0` depuis le début.

Tant que la session n'a rien à dire, le flux porte un commentaire toutes les 15 secondes. Il évite qu'un proxy coupe une connexion qu'il croit inactive pendant un long appel au modèle. `EventSource` ignore les commentaires :

```text
: heartbeat
```

Quand le flux se termine :

- **La session est terminée.** Après l'événement `state_changed` qui dit qu'elle est `completed` ou `interrupted`, le serveur ferme le flux, et la session porte alors son résultat.
- **Une session reprise** ne s'est pas terminée à une fin que suit un `state_changed` plus tardif : un flux ouvert sur elle continue au-delà de cette fin, et se termine avec la dernière.
- **Une session qui attend son tour** n'est pas terminée : son flux reste ouvert, et porte ses événements une fois qu'elle a démarré.

Le client ferme son côté quand il reçoit l'événement qui termine la session : un `EventSource` laissé ouvert se reconnecterait, et recevrait un flux qui se termine aussitôt. Un client qui l'a fermé sur une fin dont la session a depuis été reprise — il lit la session, `queued` ou `running` — ouvre un nouveau flux après le dernier événement reçu.

Pour se reconnecter, un client nomme le dernier événement reçu, et ne reçoit que les événements suivants. `EventSource` le fait seul, dans l'en-tête `Last-Event-ID`. Un client qui ouvre un nouveau flux et ne peut pas poser d'en-tête le nomme dans l'adresse ; l'en-tête l'emporte quand les deux sont présents :

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events
Last-Event-ID: 2
```

```http
GET /api/sessions/session-2026-11-14T09-00-00-000Z-9f3a1c2b/events?after=2
```

Un identifiant qui n'est pas un nombre entier est refusé avec `400` et le code `invalid_request`, dans l'en-tête comme dans l'adresse.

Le serveur termine aussi le flux quand les événements ne peuvent plus être lus, ce qu'il journalise en avertissement, et quand l'API s'arrête. Le client le rouvre, et reprend après le dernier événement reçu.

### L'écran des agents

`GET /api/sessions/:id/screen` répond aussi en `text/event-stream`. Il porte ce que rrweb enregistre de la page de chaque application que pilotent les agents de la session :

- `{ "kind": "page", "application", "generation", "event" }` pour chaque événement enregistré. Les pages ouvertes sont d'abord réenregistrées en entier, pour qu'une personne qui arrive en retard les voie.
- `{ "kind": "ended" }` une fois le run terminé, après quoi le flux se ferme.

Une session qui attend son tour ne dit rien avant de démarrer, et une session terminée dit `ended` aussitôt. Seul le processus qui exécute une session voit ses pages : une session qu'exécute un autre processus dit seulement `{ "kind": "elsewhere" }`. Rien de l'écran n'est gardé : une personne qui ne regardait pas n'en voit rien après coup. Une ligne de commentaire garde la connexion ouverte tant que rien ne se passe.

`POST /api/sessions/:id/screen/designation` dit comment un test trouve un élément qu'une personne désigne sur une page que pilotent les agents, sans agir dessus. La personne le désigne par son nœud, tel que l'écran les donne : `{ "application": "web", "generation": 2, "node": 42 }`. La réponse est `{ "page": …, "element": …, "code": "page.getByRole(…)" }`, sans `element` ni `code` quand aucun locator ne distingue l'élément. La console envoie ensuite ce que la personne en dit comme un message, avec le locator.

| Statut | Code | Quand |
|---|---|---|
| `400` | `invalid_request` | Le corps n'a pas `application`, `generation` ou `node`. |
| `422` | `browsing_refused` | Les agents n'ont pas de page de cette application ouverte dans ce processus, la génération est passée, ou le nœud n'est plus sur la page. Le détail dit de le désigner de nouveau. |

## Ouvrir une session

```http
POST /api/sessions
content-type: application/json

{"request":"cover the search of a customer","environment":"local"}

HTTP/1.1 201 Created
content-type: application/json; charset=utf-8
location: sessions/session-2026-11-16T08-12-45-120Z-4be07d1a

{"id":"session-2026-11-16T08-12-45-120Z-4be07d1a","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-16T08:12:45.120Z","lastEventAt":"2026-11-16T08:12:45.131Z","state":"running"}
```

| Champ | Valeur |
|---|---|
| `request` | Ce qu'il faut tester, dans les mots de la personne : un texte non vide, de 4000 caractères au plus, qui ne commence pas par `--`. |
| `environment` | L'environnement visé : quand il est donné, un texte non vide qui ne commence pas par `--`. Absent, le seul que déclare le projet. |
| `scope` | Quand il est donné, la partie du projet à laquelle limiter le travail : `applications`, `domains` et `levels`, chacun une liste de 50 au plus — des identifiants des applications de la configuration et des [domaines de la connaissance](knowledge.md#les-domaines-de-la-connaissance), et des niveaux parmi `smoke`, `functional`, `business`, `cross-application`, `end-to-end`. Une liste absente ou vide les prend tous. La session garde son périmètre pour chacun de ses tours. |
| `interactive` | `true` pour que les agents interrogent d'abord la personne en cas de doute : une question attend dix minutes le prochain message de la personne, puis l'arbitre répond à sa place. Absent, l'arbitre répond aussitôt. La session le garde pour chacun de ses tours. |
| `recording` | L'identifiant d'une navigation enregistrée sur un navigateur de l'instance (`GET /recordings`), d'où partir. Les agents reçoivent ses étapes après la demande, comme les lignes d'un test Playwright, à prendre comme préambule des tests et comme contexte. Le premier `user_message` de la session les garde dans son `context`, à part des mots de la personne, qui seuls forment sa `request`. Un enregistrement que l'instance ne garde pas est refusé, `404 unknown_recording`. |
| `step` | Avec `recording`, le numéro de l'étape que désigne la personne, à partir de 1 : les agents apprennent, après la navigation, que la demande porte d'abord sur cette étape, sa page et son élément. Une étape que l'enregistrement n'a pas est refusée, `422 browsing_refused`. |
| `browser` | Un navigateur de l'instance depuis lequel la personne demande (`GET /browsers`) : `id`, et `element`, l'élément qu'elle a désigné sur sa page, par sa `generation` et son `node`, comme les prend `POST /browsers/:id/designation`. Les agents reçoivent, après la demande, la page, l'élément tel qu'un test le trouve, et ce que montre la page, sous forme de son arbre d'accessibilité. Le premier `user_message` de la session les garde dans son `context`, à part de la demande, et la session travaille dans l'environnement du navigateur sauf si `environment` en nomme un autre. Les agents qui planifient et qui écrivent peuvent la relire en travaillant, avec l'outil `read_shared_browser`, tant que le navigateur reste ouvert. Un navigateur que l'instance n'a pas ouvert est refusé, `404 unknown_browser` ; un élément qui n'est plus sur la page, `422 browsing_refused`. |

Tout autre champ est refusé.

La réponse est la session : `running` quand elle a démarré aussitôt, `queued` quand une autre session tourne et qu'elle attend son tour. `Location` dit où la lire, sous forme de référence relative à l'adresse de la requête : elle mène donc à la session derrière un proxy qui sert l'API sous un préfixe.

Comment l'API traite ce qu'on lui demande :

- **Toute session est acceptée**, quoi qu'il tourne déjà. Une seule session tourne à la fois, dans le dépôt de tests avec lequel l'API a démarré. La suivante démarre quand elle est terminée, dans l'ordre des demandes.
- **Un périmètre restreint le run.** Le run d'une session qui a un périmètre travaille sur les seules applications et les seuls niveaux qu'il nomme, comme si la configuration n'en déclarait pas d'autre. Son plan ne peut contenir que des scénarios des domaines qu'il nomme : l'agent qui planifie les reçoit, et le harnais refuse un scénario d'un autre domaine.
- **Une demande que le run ne peut pas mener à bien est acceptée quand même** — un environnement que le projet ne déclare pas, une application ou un niveau du périmètre que la configuration ne déclare pas, un domaine que la connaissance n'a pas, un prérequis qui manque à la machine. Sa session dit pourquoi dans ses événements, et se termine `interrupted`.

| Statut | Code | Quand |
|---|---|---|
| `400` | `invalid_request` | Le corps n'est pas valide ; le détail nomme le champ en faute. |
| `503` | `unavailable` | L'API a démarré sans dépôt de tests, et le détail dit de définir `OQAS_REPOSITORY` ; ou la base de données de l'instance est injoignable. |

## Envoyer un message

Pendant qu'une session est en cours, une personne corrige sa direction en lui envoyant un message :

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/messages
content-type: application/json

{"text":"not the admin pages: only what a customer sees"}

HTTP/1.1 202 Accepted
content-type: application/json; charset=utf-8

{"number":1}
```

| Champ | Valeur |
|---|---|
| `text` | Ce que la personne dit aux agents : un texte non vide, de 4000 caractères au plus. |

Tout autre champ est refusé. La réponse est `202` : le message est accepté, pas encore remis. `number` est son numéro dans la session, à partir de 1, que les événements reprennent.

Le flux de la session dit ensuite ce que devient le message :

1. Un `user_message` avec ce `number`, une fois le message accepté.
2. Un `message_delivered` dont le `message` est ce numéro, une fois qu'il a atteint un agent, `agent`. Un message atteint l'agent au travail à sa prochaine action. Quand aucun agent capable de le recevoir n'est au travail — tant que la session attend encore son tour, par exemple — il attend le prochain agent qui le peut, et lui est remis à ce moment-là.
3. Aucun `message_delivered` quand plus aucun agent n'est au travail : la session le dit alors, avant de se terminer, par une `note` de la phase `summary` qui nomme le message.

Un message est remis à un seul agent, une seule fois. Là où il contredit la demande qui a ouvert la session, ou le plan, les agents suivent le message.

| Statut | Code | Quand |
|---|---|---|
| `400` | `invalid_request` | Le corps n'est pas valide ; le détail nomme le champ en faute. |
| `404` | `unknown_session` | La session n'existe pas. |
| `409` | `session_ended` | La session est `completed` ou `interrupted` : elle n'accepte aucun message. [Reprenez-la](#reprendre-une-session) avec le message pour continuer. |
| `503` | `unavailable` | La base de données de l'instance est injoignable. |

## Reprendre une session

Une personne qui a encore quelque chose à dire à une session terminée — un test sur onze a échoué, il manque un scénario — la reprend avec ce qu'elle dit. Cela ouvre un nouveau tour de son travail :

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/resumption
content-type: application/json

{"text":"fix the test that failed"}
```

```http
HTTP/1.1 202 Accepted
content-type: application/json; charset=utf-8

{"id":"session-2026-11-16T08-12-45-120Z-4be07d1a","request":"cover the search of a customer","environment":"local","openedAt":"2026-11-16T08:12:45.120Z","lastEventAt":"2026-11-16T09:30:02.017Z","state":"running"}
```

Le corps est celui d'[un message](#envoyer-un-message), et il est validé de la même façon. La réponse est `202` avec la session : `running` quand son tour a démarré aussitôt, `queued` quand elle attend derrière une autre, comme pour une session qu'on ouvre. Elle ne porte plus le résultat du tour précédent ; l'événement qui a terminé ce tour le garde.

Le flux de la session raconte le nouveau tour après les tours précédents, dans le même fil :

1. Un `user_message` sans `number` : ce que la personne demande pour ce tour.
2. Un `state_changed` vers `queued`.
3. Le travail du tour, qui se termine par son propre `state_changed`.

Le run du tour reçoit ce qui a été demandé au début et depuis, les messages qui ont atteint un agent, et les verdicts du dernier tour terminé `completed`. Il continue sur la branche où sont les tests des tours précédents : ses agents lisent ces tests, écartent ce qu'ils couvrent déjà, et committent les leurs sur la même branche.

| Statut | Code | Quand |
|---|---|---|
| `400` | `invalid_request` | Le corps n'est pas valide ; le détail nomme le champ en faute. |
| `404` | `unknown_session` | La session n'existe pas. |
| `409` | `session_running` | La session est en cours, `queued` ou `running` : elle accepte plutôt [un message](#envoyer-un-message). |
| `503` | `unavailable` | L'API a démarré sans dépôt de tests, et le détail dit de définir `OQAS_REPOSITORY` ; ou la base de données de l'instance est injoignable. |

## Interrompre une session

```http
POST /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/interruption

HTTP/1.1 202 Accepted
```

La requête n'a pas de corps, la réponse non plus.

- **Une session qui attend son tour** est interrompue aussitôt, et ne tourne jamais.
- **Une session qui tourne** reçoit l'ordre de s'arrêter. Rien n'est tué : ses agents refusent de continuer — y compris au milieu d'un appel au modèle — et son run se termine de lui-même. Cela prend un peu plus de temps quand une installation ou les tests sont en cours.

Le flux de la session raconte ce que le run a encore dit, puis un `state_changed` vers `interrupted`, qui le termine. Ce que le run a écrit dans le dépôt de tests y reste, et la session n'a pas de résultat.

| Statut | Code | Quand |
|---|---|---|
| `404` | `unknown_session` | La session n'existe pas. |
| `409` | `session_ended` | La session est déjà `completed` ou `interrupted`. |
| `503` | `unavailable` | La base de données de l'instance est injoignable. |

## Mettre une session en pause

```http
PUT /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/pause

HTTP/1.1 200 OK
Cache-Control: no-store
```

La requête n'a pas de corps ; la réponse est la session, `paused`. Ses agents finissent ce qu'ils font — un appel au modèle, un outil en cours — et s'arrêtent avant leur prochaine action, quel que soit le processus qui exécute la session : un autre processus lit la pause à son prochain battement.

Pendant ce temps, une personne peut lire la page, répondre, ou interrompre la session : une question que posent les agents reçoit sa réponse malgré la pause, et une interruption y met fin. `DELETE` sur la même adresse laisse les agents agir de nouveau, et renvoie la session sans `paused`. Une session qui attend son tour démarre retenue quand elle est mise en pause ; une session qui se termine n'est plus en pause.

| Statut | Code | Quand |
|---|---|---|
| `404` | `unknown_session` | La session n'existe pas. |
| `409` | `session_ended` | La session est déjà `completed` ou `interrupted`. |

## Sauter une étape

```http
PUT /api/sessions/session-2026-11-16T08-12-45-120Z-4be07d1a/skips/reference

HTTP/1.1 200 OK
Cache-Control: no-store
```

La requête n'a pas de corps ; la réponse est la session, avec l'étape parmi celles de `skipped`.

La seule étape qu'une personne peut sauter est `reference`, le passage des tests que le dépôt a avant la conception. Ses tests sont arrêtés s'ils tournent, et l'étape est omise si elle n'a pas commencé. Le run continue sans cette référence, et le dernier verdict que l'instance garde de chaque test dit s'il passait avant.

Quel que soit le processus qui exécute la session, il obéit : un autre processus le lit à son prochain battement. Une session qui attend son tour démarre avec l'étape sautée ; une session qui se termine, ou qui est reprise, n'a plus d'étape sautée.

| Statut | Code | Quand |
|---|---|---|
| `400` | `invalid_request` | L'étape ne peut pas être sautée. |
| `404` | `unknown_session` | La session n'existe pas. |
| `409` | `session_ended` | La session n'est plus en cours. |

## Problèmes

Toute réponse de l'API qui n'est pas un succès est un problème, au sens de la [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457), servi en `application/problem+json`. C'est vrai pour ces routes, pour une route qui n'existe pas, et pour un corps illisible. Seule la route de disponibilité garde [un corps à elle](running.md#disponibilité).

```http
HTTP/1.1 404 Not Found
content-type: application/problem+json; charset=utf-8

{"type":"/problems/unknown-session","title":"Unknown session","status":404,"detail":"No session session-2026-11-14T09-00-00-000Z-9f3a1c2b.","code":"unknown_session"}
```

| Champ | Valeur |
|---|---|
| `type` | Une référence qui nomme la sorte de problème, relative à la racine de l'API ; la même pour tous les problèmes d'un même code. |
| `title` | La sorte de problème, en quelques mots ; la même pour tous les problèmes d'un même code. |
| `status` | Le statut HTTP de la réponse. |
| `detail` | Ce qui s'est mal passé cette fois, et quoi faire. |
| `code` | Ce sur quoi un client décide. |

| Code | Statut | Type | Quand |
|---|---|---|---|
| `unknown_session` | `404` | `/problems/unknown-session` | La session n'existe pas. |
| `invalid_request` | `400` | `/problems/invalid-request` | La requête n'est pas valide : un corps qui n'est pas du JSON, un champ de `POST /api/sessions` ou d'un message en faute, un identifiant d'événement qui n'en est pas un. Le détail nomme ce qui est en faute. |
| `session_running` | `409` | `/problems/session-running` | La session est en cours : elle accepte un message, pas une reprise. |
| `session_ended` | `409` | `/problems/session-ended` | La session n'est plus en cours : elle n'accepte ni message ni interruption, jusqu'à ce qu'elle soit reprise. |
| `unavailable` | `503` | `/problems/unavailable` | La base de données de l'instance est injoignable : on ne peut ni lire le projet ou une session, ni demander une session, ni lui envoyer un message ; réessayez une fois que [l'instance se dit prête](running.md#disponibilité). Ou bien une session, ou une modification de la configuration, est demandée à une API démarrée sans dépôt de tests : le détail dit quoi définir. |
| `stale_revision`, `invalid_configuration`, `no_configuration` | `409`, `422`, `404` | `/problems/stale-revision`, … | Les refus de [la configuration](configuration.md#problèmes). |
| `unknown_document_source`, `unknown_document`, `invalid_documents` | `404`, `404`, `422` | `/problems/unknown-document-source`, … | Les refus des [documents des sources de connaissance](knowledge.md#problèmes). |
| `unknown_capture` | `404` | `/problems/unknown-capture` | Une capture que le passage d'un test lu n'a pas jointe : voir [les tests](tests.md#problèmes). |
| `unknown_trace` | `404` | `/problems/unknown-trace` | Une trace que le passage d'un test lu n'a pas gardée : voir [les tests](tests.md#problèmes). |
| `unknown_journey` | `404` | `/problems/unknown-journey` | Un parcours que le catalogue des blocs ne contient pas : voir [les blocs](blocks.md#un-parcours). |
| `unknown_test`, `test_change_refused` | `404`, `422` | `/problems/unknown-test`, … | Un test que le dépôt ne contient pas, et une modification d'un test qui ne peut pas être écrite : voir [les tests](tests.md#problèmes). |
| `unknown_execution`, `qualification_refused` | `404`, `422` | `/problems/unknown-execution`, … | Une exécution que l'instance ne garde pas, et une qualification d'échec qui ne peut pas être gardée : voir [les exécutions](executions.md#problèmes). |
| `unknown_proposal`, `review_refused`, `stale_version` | `404`, `409`, `409` | `/problems/unknown-proposal`, … | Les refus de [la relecture des tests](tests.md#problèmes). |
| `unknown_defect`, `defect_refused` | `404`, `409` | `/problems/unknown-defect`, … | Les refus des [anomalies](defects.md#problèmes) ; `stale_version` aussi, pour un déplacement fait depuis une version remplacée depuis. |
| `unknown_memory`, `memory_refused` | `404`, `409` | `/problems/unknown-memory`, … | Les refus de [la mémoire des agents](memory.md#problèmes). |
| `unknown_secret`, `secret_refused` | `404`, `409` | `/problems/unknown-secret`, … | Les refus des [valeurs des variables](configuration.md#secrets). |
| `unknown_browser`, `unknown_recording`, `browsing_refused` | `404`, `404`, `422` | `/problems/unknown-browser`, … | Les refus des [navigateurs et de leurs enregistrements](browsers.md#problèmes). |
| `launch_refused` | `409` | `/problems/launch-refused` | Des tests qui ne peuvent pas être lancés maintenant : voir [lancer des tests](executions.md#lancer-des-tests). |
| `unknown_domain`, `domain_refused` | `404`, `422` | `/problems/unknown-domain`, … | Les refus des [domaines de la connaissance](knowledge.md#les-domaines-de-la-connaissance) : entre autres, une session limitée à un domaine exclu. |
| `unknown_campaign`, `campaign_refused` | `404`, `409` | `/problems/unknown-campaign`, … | Les refus des [campagnes](campaigns.md#problèmes). |
| `unknown_schedule`, `schedule_refused` | `404`, `422` | `/problems/unknown-schedule`, … | Les refus des [planifications](schedules.md#problèmes). |
| `error` | tout autre | `/problems/error` | Tout le reste : une route qui n'existe pas (`404`), un type de média que l'API ne lit pas (`415`), ou une panne de l'API (`500`). |

Une panne de l'API est journalisée sur l'instance et servie en `500` avec un détail qui n'en dit rien : le message d'une telle erreur peut nommer un fichier ou une adresse de la machine.

Le contrat des problèmes, dans `@open-qa-stack/domain/sessions`, nomme encore deux codes que l'API ne renvoie plus, `not_opened` et `opening_timed_out`. Un client écrit pour une version antérieure les lit, et aucun des deux n'est envoyé.

## Où sont gardées les sessions, et ce qui les exécute

Les routes ne portent aucune règle des sessions. Chacune appelle une opération de `Sessions`, de `@open-qa-stack/engine`, que ce processus héberge. L'API n'ajoute que ce dont HTTP a besoin : les pipes qui valident un corps, les problèmes et le flux d'événements envoyés par le serveur.

| Route | Opération |
|---|---|
| `GET /api/project` | `project()` |
| `GET /api/sessions` | `sessions()` |
| `GET /api/sessions/:id` | `session(id)` |
| `GET /api/sessions/:id/events` | `events(id, after)`, dont l'API envoie les événements au fur et à mesure |
| `GET /api/sessions/:id/screen` | `screen(id, listener)`, dont l'API envoie les événements au fur et à mesure |
| `POST /api/sessions/:id/screen/designation` | `designate(id, application, generation, node)` |
| `POST /api/sessions` | `open(opening)` |
| `POST /api/sessions/:id/messages` | `say(id, message)` |
| `POST /api/sessions/:id/resumption` | `resume(id, message)` |
| `POST /api/sessions/:id/interruption` | `interrupt(id)` |
| `PUT` et `DELETE /api/sessions/:id/pause` | `pause(id, paused)` |
| `PUT /api/sessions/:id/skips/:step` | `skip(id, step)` |

Les opérations gardent les sessions dans [la base de données](../contributing/database.md#tables) de l'instance : chaque changement est une commande de [la vie d'une session](../contributing/database.md#la-vie-dune-session). Elles exécutent chaque session ouverte ici avec le moteur, dans le dépôt de tests avec lequel l'API [a démarré](running.md#configuration).

Ce que raconte une session est écrit dans la base, puis les flux ouverts sur elle sont réveillés dans la mémoire du processus. Rien n'écoute la base, et rien ne l'interroge à intervalles pour une session que l'API exécute. L'identifiant d'un événement est son rang dans sa session, attribué une fois quand l'événement est écrit et jamais changé : un client qui reprend un flux après un identifiant reçoit les mêmes événements, quoi qu'il se soit passé depuis.

Au démarrage, l'API :

1. enregistre le projet de son dépôt de tests : le nom de son dossier, et les applications que déclare son `oqas.json` ;
2. interrompt les sessions qu'un processus mort a laissées `running` ;
3. reprend celles qu'il a laissées en attente, et les démarre dans l'ordre.

[Le moteur](../contributing/engine.md#les-opérations-sur-les-sessions) explique comment voyagent un message et un événement, et comment se termine une session.

[La commande `oqas`](../use/command.md) offre les mêmes opérations dans un terminal, sur la même base. Une session qu'ouvre `oqas --brief` est une session de l'instance, qui tourne dans le processus de ce terminal :

- l'API la liste et la donne par son identifiant comme n'importe quelle autre ;
- son flux la suit en relisant la base, deux fois par seconde ;
- un message qui lui est envoyé est accepté, numéroté et servi en `202`, et le terminal qui l'exécute le remet à ses agents dans la seconde ;
- une interruption est servie en `202`, et ce terminal interrompt la session dans la seconde — aussitôt quand le terminal est mort.

[Le moteur](../contributing/engine.md#plusieurs-processus-sur-un-même-store) explique comment les processus se retrouvent dans la base.

### Sans la base de données

Une instance [démarre quand même](running.md#démarrage) quand sa base de données est injoignable, et se dit non prête. Elle n'a alors rien à servir : toutes les routes du projet et des sessions répondent `503` avec le code `unavailable`, flux compris, et un flux qui était ouvert se termine, ce que l'instance journalise en avertissement. Une fois que la base répond, les mêmes routes la servent : rien n'est à redémarrer. Une API dont la base n'a pas répondu au démarrage la remet en ordre — le projet, les sessions laissées en cours — à la prochaine ouverture d'une session.

### Ce que raconte une session

Ce que dit un run — les entrées de son journal et les lignes des traces de ses agents — et la façon dont cela se lit comme les événements d'une session sont déclarés dans `@open-qa-stack/domain` : `RunThread` écrit le fil, le même pour chaque hôte du moteur. Les opérations lui donnent chaque entrée et chaque ligne telles que le run les dit, et ajoutent ce qui en sort. Le store raconte lui-même ce que dit la personne, et la remise de chaque message.

Ce que font les agents vient des traces ; ce que fait le run autour d'eux vient de son journal.

- **Les erreurs du journal.** Une fois une étape finie, le journal relaie aussi ce que le harnais a journalisé dans les traces de la cartographie et de la conception. Ces entrées sont omises, mais pas les erreurs qu'aucune trace ne dit, qui sont ce que le run dit lui-même — pourquoi une conception s'est arrêtée avant qu'aucun agent ait travaillé, par exemple. Une telle erreur est un `refusal`, sous la phase `survey` pour la cartographie et `plan` pour la conception, puisque le journal nomme l'étape et non la phase. Une erreur est la même qu'une erreur dite par une trace quand elle porte le même message, après le nom de sa source quand la trace en donne un ; le même message journalisé deux fois fait deux erreurs.
- **Le scénario d'un refus** est le premier scénario que nomme son texte et que contient le plan en construction, comme `scenario search` dans un refus du plan. Pendant que le test d'un scénario est écrit ou relu, un refus qui n'en nomme aucun porte sur celui-là.
- **Les scénarios d'un plan accepté.** Un agent construit son plan en plusieurs appels de `propose_plan`, et le clôt par un appel qui ne propose rien : l'appel que le harnais accepte ne porte pas le plan. Les `scenarios` d'un `plan_accepted` sont ceux que l'agent a proposés depuis le début de sa phase de plan, un scénario plus tardif remplaçant un plus ancien de même identifiant. Quand le harnais journalise les scénarios qu'il a acceptés, `The plan was accepted: a, b.`, ce sont ceux qu'il nomme, dans cet ordre : il a pu en refuser ou en écarter d'autres entre-temps.

Ce que le fil ne raconte pas :

- Un scénario d'un plan accepté qui ne nomme aucun niveau, dans une passe qui n'en nomme aucun, est omis de `plan_accepted` : le contrat exige le niveau d'un scénario.
- Un scénario que le harnais a accepté et que l'agent n'a pas proposé dans la même phase de plan est omis de `plan_accepted` aussi : seul son identifiant est connu.
- Une erreur du journal de la cartographie est racontée sous `survey`, quelle que soit la phase où elle a eu lieu.
- La fin d'une phase, les décomptes du harnais et la fin d'un tour d'un agent ne sont pas racontés : les événements n'ont pas de type pour eux.
- Un message accepté au moment précis où son run se termine peut n'être ni remis ni signalé comme non remis : le run avait déjà lu ses messages pour la dernière fois.
