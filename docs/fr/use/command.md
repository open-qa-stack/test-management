# La commande `oqas`

[English](../../en/use/command.md) · **Français**

`oqas`, c'est Open QA Stack dans un terminal. Vous dites quoi tester ; elle cartographie l'application cible, conçoit des tests Playwright sur une nouvelle branche locale, les exécute et rend un verdict par test. Rien n'est poussé.

```sh
oqas
```

Dans un terminal, `oqas` seul ouvre [une conversation](#la-conversation) : dites quoi tester, regardez les agents travailler, parlez-leur, arrêtez-les. Un script, ou tout ce qui n'est pas un terminal, ouvre une session avec un brief et en lit les lignes :

```sh
oqas --environment local --brief "Test the search of a customer and their profile."
```

Pour regarder les agents travailler dans un navigateur, servez la console du même dépôt de tests :

```sh
oqas --ui
```

## Comment tout s'articule

- **Le dépôt de tests** est le dossier qui contient vos tests Playwright. Dans un dossier qui n'est pas encore configuré, `oqas` dans un terminal, ou `oqas --ui`, le configure pas à pas, et garde sa configuration dans la base de données de l'instance.
- **Une session** est un travail que vous demandez. Elle cartographie l'application cible, conçoit des tests Playwright sur une nouvelle branche locale, les exécute et rend un verdict par test. `oqas` ouvre des sessions, et lit, suit, parle aux sessions de ce dépôt et les interrompt.
- **Un seul jeu d'opérations, plusieurs présentations.** La commande présente [les opérations sur les sessions](../contributing/engine.md#les-opérations-sur-les-sessions) du moteur, sur la base de données de l'instance. [L'API](../api/sessions.md) offre les mêmes opérations en HTTP, sur la même base. Ainsi, une session ouverte dans un terminal se liste, se suit, reçoit des messages et s'interrompt depuis la console d'un serveur démarré sur le même dépôt de tests, et une session ouverte depuis la console se liste, se suit, reçoit des messages et s'interrompt depuis un terminal.

## Commandes

### Sessions

| Commande | Ce qu'elle fait |
| --- | --- |
| `oqas` | Dans un terminal, ouvre [la conversation](#la-conversation), où l'on ouvre, suit, parle aux sessions et les arrête, jusqu'à ce que vous partiez. |
| `oqas --brief <text>` | Ouvre une session, la mène dans ce processus, la suit jusqu'à sa fin, et sort avec [le code de son exécution](#codes-de-sortie). |
| `oqas sessions` | Liste les sessions du dépôt de tests, la plus récente d'abord. |
| `oqas show <session>` | Affiche une session et son fil jusqu'ici. |
| `oqas attach <session>` | Suit une session jusqu'à sa fin, quel que soit celui qui la mène, et sort avec le code de son exécution. Une session terminée est affichée en entier, d'un coup. |
| `oqas say <session> <text>` | Dit quelque chose aux agents d'une session en cours : voir [Parler à une session](#parler-à-une-session). Poursuit une session terminée : voir [Poursuivre une session terminée](#poursuivre-une-session-terminée). |
| `oqas stop <session>` | Interrompt une session en cours : voir [Arrêter une session](#arrêter-une-session). |
| `oqas pause <session>`, `oqas unpause <session>` | Retient les agents d'une session en cours avant leur prochaine action, quel que soit le processus qui la mène, ou les laisse agir de nouveau : voir [Arrêter une session](#arrêter-une-session). |
| `oqas skip <session> reference` | Saute l'exécution des tests que le dépôt possède dans une session en cours, quel que soit le processus qui la mène : l'étape s'arrête, et l'exécution continue sans elle. |

### Configurer

| Commande | Ce qu'elle fait |
| --- | --- |
| `oqas --init` | Fait du dépôt de tests un projet Playwright et n'exécute rien : voir [Initialiser un dépôt de tests](#initialiser-un-dépôt-de-tests). |
| `oqas --ui` | Sert la console du dépôt de tests dans un navigateur, et mène les sessions ouvertes depuis elle, jusqu'à Ctrl-C : voir [La console](#la-console). |
| `oqas config show` | Affiche la configuration en vigueur, et où en est `oqas.json` par rapport à elle : voir [La configuration](#la-configuration). |
| `oqas config import` | Prend `oqas.json` comme configuration en vigueur, quand il a changé. |
| `oqas config export` | Écrit la configuration en vigueur par-dessus `oqas.json`, quand elle a changé. |
| `oqas config history` | Liste les révisions de la configuration, la plus récente d'abord, et où chacune a été faite. |
| `oqas config check` | Vérifie `oqas.json` sans le prendre, chaque erreur à son endroit. |
| `oqas project` | Nomme le projet de l'instance, et ses applications. |
| `oqas repository` | Dit où en est le dépôt de tests : s'il s'agit d'un dépôt git avec un commit, et d'un projet Playwright. `oqas repository sync` le relit dans la base de données de l'instance. |
| `oqas model` | Dans un terminal, règle la connexion au modèle pas à pas : voir [Le modèle](#le-modèle). |
| `oqas model status` | Teste la connexion au modèle en vigueur, et liste les modèles qu'elle propose : voir [Le modèle](#le-modèle). |
| `oqas model set` | Règle la connexion au modèle — le compte GitHub de la machine, ou un fournisseur et sa clé — puis la teste. |
| `oqas secrets` | Liste les variables que nomme la configuration, et d'où vient la valeur de chacune : voir [Les valeurs des variables](#les-valeurs-des-variables). |
| `oqas secrets set <variable>` | Enregistre la valeur de l'une d'elles sur cette machine, hors du dépôt de tests, saisie sans s'afficher ou lue sur l'entrée. |
| `oqas --help` | Affiche l'usage. |

### Connaissance et applications

| Commande | Ce qu'elle fait |
| --- | --- |
| `oqas knowledge list` | Liste les sources de connaissance de la configuration en vigueur, et les documents que garde l'instance : voir [La connaissance](#la-connaissance). |
| `oqas knowledge add-document <source> <file>...` | Téléverse des fichiers Markdown comme documents d'une source déclarée `"stored": true`. |
| `oqas knowledge mapping` | Dit où en est la cartographie de la connaissance, source par source, et sa base de connaissances. |
| `oqas knowledge check [<source>]` | Teste que les sources de connaissance répondent, ou l'une d'elles, sans le modèle et sans rien indexer. |
| `oqas knowledge remap [<source>]` | Cartographie de nouveau la connaissance, une source ou toutes, dans une session qu'elle suit jusqu'à sa fin. |
| `oqas knowledge domains` | Liste les domaines que la cartographie a trouvés. `exclude <domain>` et `restore <domain>` en tiennent un à l'écart des sessions ou le reprennent ; `rename <domain> <name>` lui donne un autre nom. |
| `oqas knowledge read <source> <document>` | Affiche un document que garde l'instance ; `oqas knowledge remove <source> <document>` le retire. |
| `oqas applications check [<application>]` | Teste que chaque adresse des environnements répond, de toutes les applications ou d'une seule, sans le modèle et sans rien écrire. |

### Les tests et leurs résultats

| Commande | Ce qu'elle fait |
| --- | --- |
| `oqas tests` | Liste les tests du dépôt de tests ; `verdicts`, `read`, `executions`, `versions`, `source`, `trace` et `capture` disent ce qu'ils ont donné : voir [Les tests et leurs exécutions](#les-tests-et-leurs-exécutions). |
| `oqas tests rename <test> <title> <new title>` | Change le titre d'un test du fichier ; `oqas tests step <test> <title> <step> <text>` change le texte de l'une de ses étapes. |
| `oqas reviews` | Liste les tests que les agents ont écrits pour qu'une personne les relise ; `show`, `validate`, `set-aside`, `restore` et `correct` décident de l'un d'eux. |
| `oqas defects` | Liste les anomalies signalées depuis des tests en échec ; `report` en signale une, `fix`, `close` et `open` la font avancer. |
| `oqas memory` | Liste ce que les agents gardent en mémoire ; `add` leur donne une consigne, `on`, `off` et `reword` changent une ligne. |
| `oqas launch [<test>...]` | Exécute des tests du dépôt de tests tels qu'ils sont, sans agent : voir [Lancer des tests](#lancer-des-tests). |
| `oqas campaigns` | Liste les campagnes ; `plan`, `choose`, `ready`, `launch`, `show` et `close` en mènent une : voir [Campagnes](#campagnes). |
| `oqas schedules` | Liste les programmations ; `add`, `pause`, `resume` et `remove` en gèrent une : voir [Programmations](#programmations). |
| `oqas executions` | Liste les exécutions de tests ; `show <execution>` en affiche une, `qualify` qualifie l'échec de l'un de ses tests. |
| `oqas blocks` | Liste les blocs du dépôt de tests — les fonctions exportées du dossier des blocs de chaque application qui renvoient leur étape — chacun avec sa signature, son titre, sa description et les tests et parcours qui l'importent, puis les fonctions tenues à l'écart et pourquoi. |
| `oqas blocks <journey>` | Raconte un parcours entre applications : ses blocs et ses relais dans l'ordre, chacun avec la façon dont s'est déroulé son dernier passage, puis les applications qu'il traverse, avec leurs adresses. |
| `oqas recordings` | Liste les navigations enregistrées sur un navigateur de l'instance depuis la console. `show <id>` en raconte une avec le code de ses étapes, `trace <id> <file>` écrit sa trace Playwright, `mark` marque la valeur d'une étape, `cut <id> <step>` en retire une étape, `block <id> <title…>` en fait un bloc, `record <test> [<execution>]` en garde une depuis l'exécution d'un test : voir [Enregistrements](#enregistrements). |

### Les agents et la charte de test

| Commande | Ce qu'elle fait |
| --- | --- |
| `oqas charter` | Liste les règles de la charte de test qu'appliquent le concepteur et le relecteur : chaque règle du harnais, appliquée ou écartée avec la raison, puis les règles de l'équipe, telles que les fixe `charter` dans la configuration en vigueur. |
| `oqas agents` | Liste ce que l'équipe demande à chaque agent : son propre prompt seul, un prompt de l'équipe, ou des instructions de l'équipe. |
| `oqas agents instruct <agent> <text>` | Ajoute des instructions de l'équipe à la fin du prompt d'un agent ; `oqas agents clear <agent>` les retire. |
| `oqas agents prompt <agent>` | Affiche le prompt en vigueur d'un agent ; `oqas agents default <agent>` l'affiche tel que le code l'écrit, avec ses variables. |
| `oqas agents replace <agent> <file>` | Met le prompt que contient le fichier à la place de celui d'un agent, et dit ce qu'il risque de casser et les variables qu'il laisse de côté ; `oqas agents reset <agent>` rend à l'agent son propre prompt. Voir [les agents de la configuration](configuration.md#agents). |

### Nommer une session

`<session>` est l'identifiant d'une session, comme `session-2026-11-16T08-12-45-120Z-9f3a1c2b`. Son début ou sa fin suffit quand aucune autre session ne le partage : `9f3a1c2b` fera l'affaire. `oqas --brief` affiche l'identifiant de la session qu'il ouvre sur sa première ligne, sur la sortie d'erreur, et `oqas sessions` les liste.

### Les commandes qui agissent sur une session existante

Elles se lancent depuis n'importe quel terminal et depuis n'importe quel programme : elles ne demandent rien, lisent la base de données ou y écrivent, et s'en vont. Elles n'hébergent rien :

- `sessions`, `show` et `attach` ne font que lire.
- `say` et `stop` laissent dans la base ce sur quoi agit ensuite le processus qui mène la session.
- `say` à une session terminée est la seule exception : il reprend la session, et mène lui-même son nouveau tour.

## Options

| Option                  | Par défaut                    | Ce qu'elle fait |
| ----------------------- | ----------------------------- | --------------- |
| `--repository <folder>` | le dossier courant            | Le dépôt de tests, une fois configuré. Toutes les commandes la prennent. Avec `--ui`, un dossier qui n'existe pas encore est créé, et le projet y est configuré. |
| `--environment <name>`  | le seul environnement déclaré | Avec `--brief`, et dans la conversation : l'environnement contre lequel tournent les sessions. Quand plusieurs sont déclarés, il faut la donner. |
| `--brief <text>`        |                               | Ce qu'il faut tester, avec vos mots : un domaine, un ticket, une règle, un parcours. Le concepteur cherche ce qui y fait écho dans la base de connaissances, explore, et en tire le plan de ses tests. |
| `--follow`              | désactivée                    | Avec `--brief`, `attach` et `show` : affiche aussi ce que font les agents, en plus de ce que le harnais raconte de la session : voir [Le fil](#le-fil). |
| `--interactive`         | désactivée                    | Avec `--brief`, ou pour la conversation : ouvre chaque session pour que ses agents vous interrogent d'abord quand ils hésitent, avant que l'arbitre ne réponde à leur place. Le prochain message que vous envoyez dans les dix minutes, avec `oqas say` ou comme n'importe quel message de la conversation, est la réponse. Avec toute autre commande, elle est refusée avec `3`. |
| `--output text\|json`   | `text`                        | Comment la commande affiche : des lignes qu'une personne lit, ou des [JSON Lines](#la-sortie-json) qu'un programme lit. Toutes les commandes sauf `--init` la prennent. |
| `--no-input`            |                               | Ne demande jamais rien sur le terminal : `oqas` sans commande n'ouvre alors aucune conversation, et est refusé avec `3`. Une commande avec `--brief` ne demande rien, avec ou sans elle. |
| `--ui`                  |                               | Sert [la console](#la-console) et affiche son adresse. Elle prend `--repository`, `--host` et `--port`, et rien qui concerne une session : avec `--brief`, `--environment`, `--follow`, `--output` ou une commande, elle est refusée avec `3`. |
| `--host <address>`      | `127.0.0.1`                   | Avec `--ui` : l'adresse d'écoute. Par défaut, cette machine seule, et mieux vaut que cela reste ainsi : la console ne demande à personne qui il est. |
| `--port <number>`       | `6727`                        | Avec `--ui` : le port d'écoute, de 0 à 65535. `0` prend n'importe quel port libre, que dit l'adresse affichée. Un port déjà pris est refusé avec `3`. |
| `--github`              |                               | Avec `model set` : joindre le modèle avec le compte GitHub connecté sur cette machine, pour GitHub Copilot. |
| `--provider <provider>` |                               | Avec `model set` : le nom d'un fournisseur que liste la console, quelle que soit sa casse, ou l'adresse d'un serveur compatible OpenAI. |
| `--key-env <variable>`  | celle du fournisseur          | Avec `model set` et `--provider` : la variable qui contient la clé. Un serveur joint par son adresse n'en a aucune, sauf si elle est nommée. |
| `--model <id>`          |                               | Avec `model set` : le modèle à utiliser, tel que la connexion le nomme. |
| `--outcome failing\|passing` |                          | Avec `executions` : garde celles où un test a échoué, ou celles où aucun n'a échoué. |
| `--origin design\|manual\|campaign\|schedule` |          | Avec `executions` : garde celles qu'une session a menées, celles lancées à la main, celles d'une campagne, ou celles qu'une programmation a lancées. |
| `--before <execution>`  |                               | Avec `executions` : commence la page après cette exécution. |
| `--campaign <campaign>` |                               | Avec `schedules add` : la campagne dont la programmation lance les tests, contre son environnement. |
| `--objective <text>`    |                               | Avec `campaigns plan` : à quoi sert la campagne. |
| `--target <version>`    |                               | Avec `campaigns plan` : la version de l'application qu'elle teste. |
| `--from <day>`, `--until <day>` |                       | Avec `campaigns plan` : le premier et le dernier jour où elle doit tourner, comme `2026-12-01`. |
| `--owner <text>`        |                               | Avec `campaigns plan` : qui en répond. |
| `--from-version <n>`    |                               | Avec `reviews validate`, `set-aside`, `restore` et `correct`, et `defects fix`, `close` et `open` : la version à partir de laquelle la décision est prise, telle que la donne `--output json`. Une fois qu'une autre version l'a remplacée, la décision est refusée avec `3`, et rien n'est appliqué. |

`oqas` sans `--brief`, sans `--ui` et sans commande ouvre la conversation, et seulement dans un terminal. Il est refusé avec `3`, dans un message qui nomme `--brief`, quand :

- son entrée ou sa sortie n'est pas un terminal — un tube, un fichier, un job de pipeline ;
- ou il reçoit `--no-input`, `--follow` ou `--output`.

## La conversation

`oqas`, dans un terminal, ouvre une conversation sur le dépôt de tests. C'est une présentation de plus des mêmes opérations, sur la même base de données : ce qu'elle montre d'une session est ce que montre [la console](#la-console), regroupé de la même façon, et une session ouverte dans l'une se suit dans l'autre.

```text
Open QA Stack · tests
/work/tests
environment local · database SQLite

Latest sessions
  9f3a1c2b  tests passed  Test the search of a customer and their profile.

›  What do we test?
  Enter open a session · / commands · Ctrl-C quit
```

Tapez ce qu'il faut tester et appuyez sur Entrée. Une session s'ouvre, contre l'environnement que nomme `--environment` ou le seul déclaré, et tourne dans ce processus, comme avec `--brief`.

Comme la console, la conversation [cartographie la connaissance en attente](../contributing/engine.md#la-connaissance-cartographiée-dès-son-ajout) : une source qui n'a pas encore de fiche est cartographiée dans une session à part, listée comme telle. `oqas --brief` cartographie d'abord ce que sa session lit, comme avant.

Elle parle la langue de la configuration en vigueur, `language` dans `oqas.json`, l'anglais par défaut, comme la console. Ses mots viennent d'[i18next](https://www.i18next.com), un fichier JSON par langue sous `src/conversation/i18n/`, avec les mêmes clés dans chacun. Ce que les agents et le harnais ont écrit est montré tel qu'ils l'ont écrit.

### Ce que montre le fil

Le fil de la session s'écrit au fur et à mesure :

- **Qui parle.** Vous, le cartographe, le planificateur, le rédacteur, les relecteurs et le harnais avez chacun une marque et un nom, écrits une fois pour ce qu'ils disent et font d'affilée.
- **Les phases**, chacune comme un trait en travers du terminal : la configuration, la cartographie, chaque plan avec son niveau, l'écriture de chaque test, l'exécution des tests, le bilan.
- **Ce que fait un agent**, une ligne par action : un indicateur qui tourne tant que son outil n'a pas répondu, puis si l'action a réussi, échoué ou s'est simplement terminée, et combien de temps elle a pris. Une action en échec dit pourquoi sur une deuxième ligne. Une ligne trop longue est coupée, avec des points de suspension.
- **Le périmètre de la session**, en tête, une fois sa configuration résolue : les niveaux de la pyramide des tests demandés, seuls conçus, les applications et l'environnement, et le rappel que `design.levels` dans `oqas.json` fixe les niveaux.
- **Les verdicts**, du harnais comme des relecteurs, sous une seule forme. D'abord l'auteur sous sa marque — `automatic check` pour le harnais, `agent` pour un relecteur — puis, sur la même ligne, ce qu'il en conclut et ce sur quoi il porte : le code de la porte, la phase, le scénario et l'outil d'un refus, ou ce qu'un relecteur a relu. En dessous, ce qu'il dit en entier : ce qui a été refusé, ce qu'il faut faire et la page qu'il cite, ou chaque remarque.
- **Ce que décide le harnais.** Un plan qu'il a accepté est écrit en entier : chaque scénario avec ce qu'il vérifie, ses faits, ses sources, ses données, et chaque étape avec les textes qu'elle attend de voir, ou de ne plus voir, à l'écran. Ses notes sont des lignes atténuées.
- **La fin** : le verdict de chaque test, puis comment la session s'est terminée, combien de temps elle a pris, combien de requêtes elle a envoyées au modèle, combien de tests ont réussi et la branche sur laquelle ils ont été écrits.

Ce qui est fini part dans l'historique de défilement du terminal, que vous faites défiler et où vous cherchez comme dans n'importe quelle sortie. Seul ce qui peut encore changer — une action en cours, un message qu'aucun agent n'a encore pris — est redessiné, au-dessus de la saisie.

### Taper pendant qu'une session tourne, et après

- **Pendant que la session tourne**, ce que vous tapez est dit à ses agents, comme le fait [`oqas say`](#parler-à-une-session). Le message s'affiche avec son numéro, `waiting for an agent`, puis `delivered to` l'agent qui l'a pris. Au-dessus de la saisie, une ligne dit où en est la session : la phase en cours, l'agent au travail, et depuis combien de temps elle a été ouverte.
- **Une fois terminée**, ce que vous tapez la poursuit, comme le fait [`oqas say`](#poursuivre-une-session-terminée) : un nouveau tour commence sur vos mots, dans ce terminal, et son fil suit la fin du tour précédent.
- **`/new`** revient au début, où ce que vous tapez ouvre une autre session.

### Commandes à barre oblique

| Commande | Ce qu'elle fait |
| --- | --- |
| `/sessions` | Liste les dernières sessions ; les flèches en choisissent une, Entrée rouvre son fil. Une session en cours est suivie, quel que soit celui qui la mène. |
| `/new` | Revient au début, pour ouvrir une autre session. Une session que mène ce terminal continue, et la suivante attend son tour. |
| `/stop` | Arrête la session à l'écran, après confirmation : Entrée l'arrête, Échap la laisse continuer. |
| `/pause` | Retient les agents de la session à l'écran avant leur prochaine action ; tapée de nouveau, les laisse agir. |
| `/skip` | Saute l'exécution des tests que le dépôt possède dans la session à l'écran : la session continue sans elle. |
| `/ui [port]` | Sert [la console](#la-console) depuis ce processus, sur `127.0.0.1` et le port donné — `6727` par défaut, `0` pour n'importe quel port libre — et écrit son adresse. Elle est servie jusqu'à ce que vous partiez. |
| `/model` | Règle la connexion au modèle pas à pas, comme `oqas model` : voir [Le modèle](#le-modèle). Suivie de `status` ou de `set` et de ses options, elle lance `oqas model status` ou `oqas model set`. |
| `/agents …` | Lance `oqas agents` avec les mêmes mots. |
| `/charter` | Lance `oqas charter`. |
| `/config show\|import\|export\|history\|check` | Lance [`oqas config`](#la-configuration) avec les mêmes mots. |
| `/knowledge list\|mapping\|check\|add-document …` | Lance [`oqas knowledge`](#la-connaissance) avec les mêmes mots. |
| `/applications check …` | Lance [`oqas applications check`](#la-connaissance) avec les mêmes mots. |
| `/tests …` | Lance [`oqas tests`](#les-tests-et-leurs-exécutions) avec les mêmes mots. |
| `/blocks` | Lance [`oqas blocks`](#blocs). |
| `/recordings …` | Lance [`oqas recordings`](#enregistrements) avec les mêmes mots. |
| `/reviews …` | Lance [`oqas reviews`](#les-tests-et-leurs-exécutions) avec les mêmes mots ; `/reviews correct` mène le nouveau tour dans le processus de la conversation. |
| `/defects …` | Lance [`oqas defects`](#les-tests-et-leurs-exécutions) avec les mêmes mots. |
| `/memory …` | Lance [`oqas memory`](#les-tests-et-leurs-exécutions) avec les mêmes mots. |
| `/launch …` | Lance [`oqas launch`](#lancer-des-tests) avec les mêmes mots, dans le processus de la conversation : la saisie reste libre pendant que les tests tournent, et leur exécution est racontée une fois qu'ils sont finis. |
| `/campaigns …` | Lance [`oqas campaigns`](#campagnes) avec les mêmes mots ; `/campaigns launch` tourne dans le processus de la conversation, comme `/launch`. |
| `/schedules …` | Lance [`oqas schedules`](#programmations) avec les mêmes mots. |
| `/executions …` | Lance [`oqas executions`](#les-tests-et-leurs-exécutions) avec les mêmes mots. |
| `/secrets` | Lance [`oqas secrets`](#les-valeurs-des-variables) : les variables que nomme la configuration, et d'où vient la valeur de chacune. `/secrets set <variable>` ouvre un champ au-dessus de la saisie, où la valeur est tapée sans s'afficher, puis enregistrée comme le fait `oqas secrets set` ; Échap sort, et rien n'est enregistré. |
| `/repository …` | Lance [`oqas repository`](#la-configuration) avec les mêmes mots. |
| `/init` | Lance [`oqas --init`](#initialiser-un-dépôt-de-tests). |
| `/help` | Liste les commandes et les touches. |
| `/quit` | Quitte la conversation. |

Comment se comportent les commandes à barre oblique qui reprennent une commande :

- `/agents`, `/charter`, `/config`, `/knowledge`, `/applications`, `/tests`, `/blocks`, `/recordings`, `/reviews`, `/defects`, `/memory`, `/launch`, `/campaigns`, `/schedules`, `/executions`, `/secrets`, `/repository`, `/init` et `/model` suivies de mots exécutent le code de la commande, sur les opérations que tient la conversation.
- Elles écrivent les mêmes lignes dans le fil — en anglais, comme la commande les écrit — marquées d'un ✗ quand la commande n'a pas fait tout ce qu'on lui demandait.
- Ce que la commande refuse, la conversation le refuse sur la ligne sous la saisie, avec les mêmes mots. Elle refuse aussi `--repository`, `--output` et `--follow`, qu'elle fixe elle-même.

Une barre oblique liste les commandes à mesure que vous tapez. Tab complète la première d'entre elles, et le début d'un nom suffit quand aucune autre commande ne le partage.

### Touches

| Touche | Ce qu'elle fait |
| --- | --- |
| Entrée | Ouvre une session avec ce que vous avez tapé, le dit aux agents de la session en cours, ou poursuit la session à l'écran une fois terminée. |
| Tab | Complète la commande que vous tapez. |
| Haut, Bas | Se déplacent dans la liste des sessions. |
| Échap | Ferme la liste des sessions, la confirmation d'un arrêt, ou le réglage du modèle. |
| Ctrl-C | Ferme ce qui recouvre la saisie, ou efface ce que vous avez tapé. Sinon, comme dans le terminal d'`oqas --brief` : le premier appui demande à la session à l'écran de s'arrêter, quand ce terminal la mène et qu'elle est en cours, et la conversation reste pour en montrer la fin ; un second appui aussitôt après quitte sans attendre. Là où il n'y a rien à arrêter — au début, sur une session terminée, sur une session que mène un autre processus — le premier appui dit d'appuyer de nouveau, et le second quitte. Toute autre touche entre les deux remet le compte à zéro. |

### Autres processus, départ, échecs

**Une session que mène un autre processus** — un autre terminal, un serveur, la console — se rouvre avec `/sessions`, se suit, reçoit des messages, et s'arrête avec `/stop`, par la base de données, comme le font `oqas attach`, `say` et `stop`. Ctrl-C ne l'arrête jamais : elle est laissée à son processus.

**Partir** arrête ce que ce processus héberge :

- Avec `/quit`, une session qu'il mène encore reçoit une demande d'arrêt, attendue jusqu'à dix secondes.
- Avec un second Ctrl-C, elle n'est pas attendue, et elle est laissée comme un second Ctrl-C laisse celle d'`oqas --brief`.
- La console qu'a démarrée `/ui` s'arrête avec elle.
- La conversation sort alors avec [le code](#codes-de-sortie) de la dernière session qu'elle a ouverte — `5` quand cette session n'était pas terminée — et avec `0` quand elle n'en a ouvert aucune.

**Ce qui échoue** est raconté dans le fil, avec les mots qu'emploient les autres commandes, et la conversation continue : une session qui n'est plus en cours et ne prend plus de message, un port déjà pris, une base de données qui a cessé de répondre. Une base injoignable au démarrage de la commande est signalée sur la sortie d'erreur, et aucun écran n'est dessiné.

**Le terminal.**

- La conversation est mise en page pour 60 colonnes et plus. Un texte revient à la ligne à la largeur du terminal, et ce qui doit tenir sur une ligne est coupé.
- Elle ne dessine aucune couleur quand `NO_COLOR` est défini ou que le terminal est `dumb`. Rien n'est dit par la couleur seule : chaque intervenant a sa marque et chaque état son glyphe.
- Elle dessine ses marques, ses traits et son indicateur en ASCII, sauf si la locale — `LC_ALL`, `LC_CTYPE` ou `LANG` — nomme UTF-8. Ce que contient le fil lui-même est écrit tel quel.

## La console

`oqas --ui` montre les sessions du dépôt de tests dans un navigateur : ce que chaque agent pense, fait et rend, chaque refus du harnais, un champ pour parler aux agents et un moyen de les arrêter.

```text
$ oqas --ui
The console of /work/tests is served at the address below. Ctrl-C stops it.
http://127.0.0.1:6727
```

L'adresse va sur la sortie standard, seule ; tout le reste de ce qui vous est dit va sur la sortie d'erreur. La commande n'ouvre aucun navigateur.

- Elle cartographie la connaissance à mesure qu'elle est ajoutée : une source enregistrée sans fiche est cartographiée aussitôt, dans une session listée comme « Mapping of the knowledge » (« Cartographie des connaissances » en français).
- Elle liste aussi les tests du dépôt, application par application, filtrés par niveau de la pyramide des tests et par les mots d'une recherche, tels que sont leurs fichiers maintenant.

### Configurer un nouveau dossier

**Dans un dossier sans `oqas.json`**, la console démarre quand même, sur la base de données du dossier d'état par défaut, `.oqas`, et s'ouvre sur « Get started » : les applications, ce que les agents peuvent lire, le modèle, puis un récapitulatif. Le récapitulatif enregistre la première configuration, dans la base de données de l'instance, et configure le dossier comme le fait `--init`, dépôt git et commit compris quand il n'en était pas un.

`oqas`, dans un terminal, configure aussi un tel dossier, pas à pas, comme la console :

1. Le nom de l'application, ce qu'elle expose et son adresse.
2. Ce que les agents peuvent lire — un contrat d'API, le code source, une base de données, des documents — chaque source testée dès qu'elle est ajoutée.
3. Le modèle, comme le règle `oqas model`, sa clé tapée sans s'afficher.
4. Un récapitulatif qui crée le projet, dans la langue du terminal, et ouvre la conversation, où la connaissance est cartographiée aussitôt.

Échap sort, et rien n'est écrit ; dans le champ d'une source, Échap abandonne cette source.

Toute autre commande refuse un dossier qui ne contient ni `oqas.json` ni la base de données d'une instance, `.oqas/oqas.db`, quand `OQAS_DATABASE_URL` n'est pas définie. Elle sort avec `3`, et dit de commencer par `oqas` dans un terminal ou par `oqas --ui`.

### Comment elle tourne

Ce n'est pas un serveur auquel se connecter : c'est une présentation de plus des mêmes opérations, sur la base de données qu'atteignent les autres commandes. Le processus de la commande sert, sur une seule adresse, la console à `/` et [les routes de l'API](../api/sessions.md) sous `/api` — l'application que démarre [le paquet de l'API](../api/running.md#démarrer-lapi-depuis-un-programme), avec ce que la commande a lu de ses arguments. Il n'y a ni base de données à installer ni rien d'autre à démarrer.

- **Une session ouverte dans la console tourne dans le processus d'`oqas --ui`**, une à la fois, la suivante attendant son tour, avec les variables de son environnement — la clé du modèle, les comptes de test — telles que les lit `oqas --brief`.
- **Une session que mène un autre terminal s'y affiche**, se suit, reçoit des messages et s'arrête depuis elle, comme depuis n'importe quel terminal. Et une session ouverte dans la console est listée par `oqas sessions`, suivie par `oqas attach`, reçoit les messages d'`oqas say` et s'arrête avec `oqas stop`.
- **Ctrl-C l'arrête** : les flux des navigateurs se terminent, la session qu'elle mène reçoit une demande d'arrêt et est attendue jusqu'à dix secondes, ses battements sont retirés, et la commande sort avec `0`. Les sessions qui attendaient restent `queued`, et tournent quand une console ou un serveur redémarre sur le dépôt. **Un second Ctrl-C** quitte aussitôt, avec `5`, sans attendre : une session encore en cours est laissée au prochain processus qui héberge des sessions, ou à `oqas stop`.
- **Elle n'écoute que cette machine**, `127.0.0.1:6727`, sauf si `--host` et `--port` disent autre chose. La console ne demande à personne qui il est : quiconque atteint l'adresse lit les sessions, en ouvre une — qui tourne avec les secrets de l'environnement de la commande — et en arrête une. Ne lui donnez pas une adresse que d'autres atteignent ; la commande avertit quand on lui en donne une.

La commande sert la console telle qu'elle a été construite la dernière fois, le dossier `dist` du paquet `@open-qa-stack/web`. Une console qui n'a pas été construite est refusée avec `3`, dans un message qui dit de lancer `pnpm build` à la racine de l'espace de travail, ce qui construit la console et l'API.

## Le fil

Le fil est l'histoire d'une session, événement par événement.

- `oqas --brief` et `oqas attach` l'affichent sur la sortie d'erreur à mesure qu'il grandit, et ce qu'a donné la session sur la sortie standard une fois qu'elle est terminée.
- `oqas show` affiche les deux sur la sortie standard, la session d'abord.

Ce que le harnais raconte d'une phase est toujours affiché, sous la forme `[phase]` puis ce qui s'est passé. Ce qu'une personne et le harnais font à la session est affiché après son heure :

```text
Session session-2026-11-16T08-12-45-120Z-9f3a1c2b
08:12:45 person: Test the search of a customer and their profile.
08:12:45 session running
[configuration] started
[configuration] scope: environment local; applications shop; levels smoke, functional, business
[configuration] The configuration is valid; the run targets the environment local.
[prerequisites] started
[plan] The plan was accepted: search-customer, open-profile.
[write] started: search-customer
08:19:02 scenario search-customer closed: passed
[execution] passed: customer-management › search-customer.spec.ts:3 › finds a customer by last name.
[summary] The summary of the run was written.
08:21:30 session completed
```

`[phase] error:` ouvre un refus du harnais ou une erreur de l'exécution, avec le code de la porte qui a refusé quand il y en a une, comme `[plan] error: [PLAN-ELEMENT] …`.

### Avec `--follow`

Ce que font les agents est affiché aussi, chaque fois sur une ligne coupée à 160 caractères. L'événement en contient davantage, et `--output json` le donne :

```text
08:14:07 harness to the planner: Plan Playwright tests for the environment local. Brief of the developer, in their words: …
08:14:20 planner -> shop_fill({"target":{"role":"textbox","name":"Search"},"value":"Mira"})
08:14:20 <- {"url":"http://localhost:3010/orders","code":"await page.getByRole(\"textbox\", …
08:14:22 !! The arguments do not match the schema of shop_click…
08:14:58 planner: The plan covers the search and the profile.
```

| Marque | Sens |
| --- | --- |
| `->` | L'appel d'un outil par un agent, avec ses arguments. |
| `<-` | Sa réponse. |
| `!!` | Une réponse qui est un échec. |
| `planner:` | Ce qu'un agent a écrit. |
| `planner thinks:` | Ce qu'il a pensé, quand le modèle le donne. |
| `harness to the writer:` | Ce que le harnais a demandé à un agent. |

Les heures sont en UTC. Les secrets de la configuration sont masqués dans chaque événement avant qu'il ne soit gardé.

### La fin d'une session

Une fois la session terminée, la sortie standard contient ce qu'elle a donné :

```text
Session session-2026-11-16T08-12-45-120Z-9f3a1c2b: completed, passed, in 512.3 s and 81 model requests.
Tests written on the branch oqas/design-20261116T081401Z.
passed        customer-management › search-customer.spec.ts:3 › finds a customer by last name
passed        customer-management › open-profile.spec.ts:3 › opens the profile of a customer
```

Une session `completed` dit comment — `answered`, `passed`, `failed`, `inconclusive` ou `stopped` — puis ce qu'elle a coûté, la branche de ses tests et le verdict de chacun. Une session `interrupted` n'a pas de résultat : son fil dit pourquoi.

### La liste des sessions

`oqas sessions` affiche une ligne par session : son identifiant, où elle en est, quand elle a été ouverte, et ce qui a été demandé.

```text
session-2026-11-16T08-30-02-511Z-0b7e9f3a  running  2026-11-16T08:30:02.511Z  Test the returns.
session-2026-11-16T08-12-45-120Z-9f3a1c2b  completed, passed  2026-11-16T08:12:45.120Z  Test the search of a customer and their profile.
```

## La sortie JSON

Avec `--output json`, la sortie standard ne contient que des JSON Lines. Tout le reste de ce qui vous est dit — l'identifiant de la session ouverte, un avertissement — va sur la sortie d'erreur.

```sh
oqas --brief "Test the returns." --output json | jq -c 'select(.type == "scenario_closed")'
```

| Commande | Ce qu'est chaque ligne |
| --- | --- |
| `oqas --brief`, `oqas attach`, `oqas show` | Un événement du fil de la session, dans l'ordre de leurs rangs, au format [du contrat des sessions](../api/sessions.md) : `id`, son rang à partir de 1, `at`, `type`, puis ce que porte le type. Tous les événements sont affichés, `--follow` ou non. `--brief` et `attach` affichent chacun dès qu'il est raconté, et s'arrêtent après le `state_changed` qui termine la session. |
| `oqas sessions` | Une session, telle que l'API la sert : `id`, `purpose` pour une session qui cartographie la connaissance, `request`, `environment`, `openedAt`, `lastEventAt`, `state`, et `result` une fois qu'elle est `completed`. |
| `oqas say` | L'accusé de réception du message : `{"number":2}` ; pour une session terminée, les événements de son nouveau tour, comme les affiche `--brief`. |
| `oqas stop` | La session telle qu'elle est une fois l'interruption demandée. |
| `oqas pause`, `oqas unpause` | La session telle qu'elle est une fois ses agents retenus, avec `"paused":true`, ou laissés libres d'agir de nouveau. |
| `oqas skip` | La session telle qu'elle est une fois l'étape sautée, avec l'étape dans `"skipped"`. |

Un programme doit ignorer un événement dont il ne connaît pas le type : des types s'ajoutent avec le temps.

## Parler à une session

Pendant qu'une session tourne, vous pouvez dire à ses agents qu'ils ont pris une mauvaise direction, depuis un autre terminal :

```sh
oqas say 9f3a1c2b "Search by last name only: the first name is not indexed."
```

La base de données prend le message, le numérote dans la session à partir de 1, et le raconte dans le fil. Le processus qui mène la session — le terminal d'`oqas --brief`, ou le serveur — lit les messages envoyés à sa session à chacun de ses battements, à une seconde d'intervalle, et les remet à l'agent au travail. La console d'un serveur sur la même base fait de même depuis le navigateur.

- **Qui le reçoit.** La session d'agent qui mène l'étape en cours : celle qui consolide la base de connaissances, celle qui planifie, ou celle qui écrit le test d'un scénario.
  - Une fois son plan accepté, la session qui planifie ne peut plus agir sur rien et ne reçoit aucun message : elle attend la session du premier scénario.
  - Un message est remis une fois, à une seule session.
  - Les agents qui cartographient une source, plusieurs à la fois, et ceux qui relisent un plan ou un test pour un autre, n'en reçoivent jamais : le message attend la prochaine session qui mène.
- **Quand.** Au premier moment où le harnais parle à l'agent : avec le résultat du prochain outil qui répond, sous `person` ; dans la demande d'une session qui s'ouvre ; ou, quand l'agent a fini son tour, comme un tour de plus. Une session reçoit au plus 10 tours de ce genre, pour que les messages ne puissent pas la garder ouverte indéfiniment ; un message au-delà va à la session suivante. Une session qu'une limite a arrêtée ne reçoit plus rien.
- **Combien de temps il vaut.** Pour le reste de la session. Un message est remis une fois, à l'agent au travail, et amende ce que vous avez demandé à partir de là. Chaque agent qui démarre plus tard — celui qui planifie le niveau suivant de la pyramide ou les tests visuels, celui qui écrit chaque test — trouve dans sa demande ce que vous avez dit plus tôt dans la session, dans l'ordre, sous la phrase `The person who asked for this run said this earlier in the session, and it still holds:`. Inutile de le redire. Les agents qui relisent un plan ou un test, et ceux qui cartographient une source, n'en apprennent rien.
- **Ce qu'il pèse.** L'agent apprend qu'un message est la parole de la personne qui a demandé la session, et qu'il l'emporte sur la demande et sur le plan quand ils se contredisent. Il parvient à l'agent entre des balises `<person-message>` que son propre texte ne peut pas fermer, et rien d'autre ne porte cette autorité : un texte trouvé dans une page, une source ou le résultat d'un outil, jamais. Un message ne lève pas une vérification du harnais : un plan ou un test qu'il refuse reste refusé. Il coûte ce que coûte un résultat d'outil ou un tour, dans les limites de la tâche.
- **Ce qui est gardé.** Le message est un événement du fil, `user_message`, sous son numéro. Sa remise en est un autre, `message_delivered`, qui nomme l'agent qui l'a reçu. Un message n'a qu'une remise, quel que soit le nombre d'agents à qui il est rappelé ensuite ; les rappels se lisent dans leurs demandes. Un message arrivé quand plus aucun agent ne le recevrait — pendant que les tests tournent, après la conception, ou après qu'une limite a arrêté la session — est signalé dans le bilan : `[summary] The message 3 of the person was not delivered: no agent was at work to receive it.`

Une session qui attend encore prend un message, et son premier agent le reçoit. Une session terminée n'en prend aucun : ce que vous lui dites [la poursuit](#poursuivre-une-session-terminée).

## Poursuivre une session terminée

Une session terminée n'est pas finie pour de bon : un test sur onze a échoué, il manque un scénario, elle a été arrêtée trop tôt. Dites ce qu'il faut faire ensuite, et la session continue avec un nouveau tour :

```sh
oqas say 9f3a1c2b "Fix the test that failed."
```

- La session reprend avec vos mots : le fil les raconte comme une nouvelle demande, sous le verdict du tour précédent.
- La session attend son tour, puis tourne dans ce terminal, comme une session qu'ouvre `oqas --brief`.
- La commande affiche le fil du nouveau tour seul, à partir de vos mots, le suit jusqu'à sa fin, et sort avec [le code](#codes-de-sortie) de son exécution. Ctrl-C l'arrête comme il arrête `oqas --brief`.
- Dans la conversation, ce que vous tapez une fois la session à l'écran terminée fait de même, et la console a son bouton « Poursuivre » (« Continue » en anglais).

L'exécution du nouveau tour reçoit ce dont les agents ont besoin des tours précédents : ce qui a été demandé à la session au début et depuis, les messages parvenus à un agent, et le verdict de chaque test du dernier tour terminé.

Elle continue sur la branche où se trouvent les tests des tours précédents : la conception la récupère, lit ces tests comme ceux du dépôt, écarte ce qu'ils couvrent déjà, et commite ses propres tests sur la même branche. Les agents écrivent de nouveaux tests : un test d'un tour précédent n'est pas modifié sur place, et un test qui a échoué reste à côté de celui qui le remplace.

## Arrêter une session

- **Ctrl-C dans le terminal d'`oqas --brief`** demande à la session de s'arrêter : ses agents refusent de continuer, au milieu d'un appel au modèle, aucune autre étape ne démarre, et la session est déclarée `interrupted`. Ce qui tourne hors des agents et est en cours, une installation ou les tests, va d'abord à son terme. La commande suit la session jusqu'à cette fin et sort avec `5`.
- **Un second Ctrl-C** quitte aussitôt, avec `5`, sans attendre : la session reste `running` dans la base, marquée comme abandonnée, et est interrompue par le prochain `oqas stop` ou le prochain processus qui héberge des sessions.
- **`oqas stop <session>`**, depuis n'importe quel terminal, interrompt une session en cours.
  - Une session qui attend est interrompue aussitôt.
  - Une session que mène un autre processus reçoit la demande d'arrêt par la base de données : ce processus lit la demande à son prochain battement, en moins d'une seconde, arrête l'exécution comme ci-dessus et déclare la session interrompue. `oqas stop` rend la main une fois la demande gardée, et `oqas attach` montre la fin.
  - Une session dont le processus est mort est interrompue aussitôt.
- **`oqas pause <session>`** n'arrête rien : les agents finissent l'action en cours et attendent avant la suivante, jusqu'à `oqas unpause <session>`. Une session que mène un autre processus est retenue à son prochain battement. Une question que posent les agents attend toujours sa réponse, et `oqas stop` interrompt toujours la session.
- **`oqas skip <session> reference`** arrête l'exécution des tests que le dépôt possède, la seule étape qu'une personne peut sauter : l'exécution passe à la conception sans cette référence, et le dernier verdict que l'instance garde de chaque test dit s'il réussissait avant. Une session que mène un autre processus s'arrête à son prochain battement ; une session qui attend son tour démarre sans elle.
- **Ctrl-C dans le terminal d'`oqas attach`** arrête le suivi, et rien d'autre : la session continue.
- **Dans [la conversation](#la-conversation)**, `/stop` interrompt la session à l'écran après confirmation, quel que soit celui qui la mène. Ctrl-C fait ce qu'il fait dans le terminal d'`oqas --brief`, pour une session que mène la conversation.

## Codes de sortie

`oqas --brief`, `oqas attach`, `oqas say` à une session terminée, `oqas knowledge remap` et `oqas reviews correct` sortent avec le code de l'exécution de la session, lu dans la façon dont la session s'est terminée. La conversation fait de même, pour la dernière session qu'elle a ouverte.

| Code | Sens |
| ---- | ---- |
| `0`  | La session est `completed`, `passed` : toute la chaîne a tourné, et chaque test a réussi ; ou `answered` : le réceptionniste a répondu à ce qui était demandé, qui ne demandait aucun test. |
| `1`  | La session est `completed`, `failed` : toute la chaîne a tourné, et un test a échoué. |
| `2`  | La session est `completed`, `inconclusive` : toute la chaîne a tourné sans échec, mais un test était `blocked`, `indeterminate`, `skipped` ou `not_run` ; ou la conception n'a donné aucun test, son plan ne contenant aucun scénario parce qu'aucun test ne peut faire ce que demande le brief ; ou la conception a laissé un scénario de son plan sans test : les tests qu'elle a donnés sont exécutés, et la session ne se termine pas comme réussie ; ou le plan laisse de côté quelque chose que demande le brief, que le résumé nomme avec sa raison. |
| `3`  | La session a été interrompue dans sa configuration : `oqas.json` est absent ou invalide, ou l'environnement n'est pas déclaré. Aussi, pour toutes les commandes : un argument est faux, la session nommée n'existe pas ou en désigne plusieurs, la session n'est plus en cours et ne prend ni message ni interruption, `OQAS_DATABASE_URL` n'est pas une URL de base de données, ou la base est sur un serveur qui a des migrations en attente. |
| `4`  | La session a été interrompue dans ses prérequis : l'un de ceux de la machine manque. |
| `5`  | La session n'est pas allée jusqu'au bout : elle est `completed`, `stopped` — aucune base de connaissances n'a été écrite, les dépendances n'ont pas pu être installées, la conception n'a donné aucun test à exécuter ou a été écourtée par une limite, une étape s'est arrêtée sur une erreur inattendue, que raconte le fil — ou elle a été interrompue, par Ctrl-C, par `oqas stop`, depuis la console, ou parce que son processus est mort. Aussi, pour toutes les commandes : la base de données est injoignable, ou la commande s'est arrêtée sur une erreur inattendue, qui va sur la sortie d'erreur. |

Les autres commandes :

- `oqas sessions`, `show`, `say` à une session en cours, `stop`, `config`, `--init` et `--help` sortent avec `0` une fois qu'elles ont fait ce qu'on leur demandait, tout comme une conversation qui n'a ouvert aucune session.
- `oqas model` sort comme le dit [Le modèle](#le-modèle).
- Une conversation quittée alors que la dernière session qu'elle a ouverte était encore en cours sort avec `5`.
- `oqas --ui` sort avec `0` une fois arrêtée, avec `5` quand elle a été quittée aussitôt ou n'a pas pu démarrer, et avec `3` quand son port est pris ou que la console n'est pas construite.
- Les autres commandes donnent leurs codes dans leurs propres sections, plus bas.

## Initialiser un dépôt de tests

`oqas --init` fait d'un dépôt de tests un projet Playwright, à partir de [sa configuration](#la-configuration) : la révision en vigueur, ou `oqas.json` pris comme première révision sur une instance qui n'en garde aucune.

C'est un programme, pas un agent : il n'appelle aucun modèle, n'installe rien, et n'a besoin d'aucun des secrets que lit une exécution.

- **Dans un dossier qui n'est pas un dépôt git**, il en crée un et commite ce qu'il a créé, et `oqas.json` quand il existe, sous `chore: set up the test repository`. Le commit est signé par l'identité git de la machine ou, à défaut, par `Open QA Stack <oqas@localhost>`.
- **Dans un dépôt git**, il ne commite rien.

| Fichier | Ce qu'il contient |
|---|---|
| `package.json` | `@playwright/test` à la version exacte avec laquelle tournent les outils de navigateur des agents, TypeScript et les types de Node.js, et les scripts : `test`, un par niveau de la pyramide des tests (`test:smoke`, `test:functional`, `test:business`, `test:cross-application`, `test:end-to-end`), `test:read-only`, `test:visual`, `test:api`, `test:leaves-data`, `report` et `typecheck`. |
| `playwright.config.ts` | Un projet Playwright par application d'`oqas.json`, lu quand les tests tournent ; les rapports liste, HTML et JUnit ; la trace et une capture d'écran gardées pour un test en échec ; aucune nouvelle tentative. |
| `global-setup.ts` | Exécute, avant les tests, la `resetCommand` de chaque application pour l'environnement contre lequel ils tournent, lue dans `oqas.json`. |
| `tsconfig.json` | Des types stricts, pour les tests et la configuration. |
| `.gitignore` | Les dépendances et ce qu'une exécution laisse dans le dossier d'état. |
| `README.md` | L'organisation, comment exécuter les tests, par application, par niveau ou par étiquette, et quoi lire quand l'un échoue. |
| `<apps>/shared/fixtures.ts` | Le `test` et l'`expect` qu'importe chaque test, avec chaque application comme fixture qui contient ses page objects. Pas écrit quand `design.architecture` vaut `standalone`. |
| `<apps>/<application>/pages/index.ts` | Le fichier qui rassemble les page objects d'une application, que la conception remplit. |
| `.github/workflows/tests.yml` | Ce qui est vérifié des tests sur une pull request sans environnement : leurs types, et que Playwright les liste tous. |

Le dossier de chaque application est créé aussi.

**Un fichier que le dépôt a déjà est gardé tel quel, jamais écrasé.** La commande dit quels fichiers elle a créés et lesquels elle a gardés. Elle est donc sans risque sur un dépôt qu'une équipe a configuré, et peut être relancée. Elle se termine avec `0`, ou avec `3` quand `oqas.json` est absent ou invalide. `--init` prend `--repository` et rien d'autre.

Installez ensuite, et, dans un dépôt qui en était déjà un, commitez ce qu'il contient maintenant, fichier de verrouillage compris :

```sh
npm install
git add -A && git commit -m "chore: initialise the Playwright project"
```

## Étapes

L'exécution d'une session passe par huit étapes. Chacune ne démarre que si la précédente a réussi. Une fois les prérequis passés, le bilan tourne quelle que soit l'issue des autres.

1. **Configuration.**
   - La révision en vigueur de [la configuration](#la-configuration) est lue, après avoir pris `oqas.json` s'il a changé, et validée par rapport à l'environnement.
   - L'environnement est choisi, et la charte de test est résolue.
   - Une configuration absente, ou un fichier qui a changé et n'est pas valide, arrête la session avant toute autre chose : aucun modèle n'est appelé, et rien n'est écrit dans le dépôt, hormis la base de données qui garde la session.
2. **Prérequis.**
   - Le dossier est la racine d'un dépôt git avec un commit.
   - Le serveur du modèle de la configuration répond et accepte la clé. Une clé qu'il refuse arrête l'exécution avec `4`, en nommant sa variable.
   - `npm` peut être lancé.
   - Le dépôt est un projet Playwright : il a un `playwright.config.ts`. Un dépôt qui n'en a pas est d'abord [initialisé](#initialiser-un-dépôt-de-tests).
   - Une base de données de l'environnement dont le rôle de connexion peut atteindre son serveur — un superutilisateur, ou un membre de `pg_read_server_files`, `pg_write_server_files` ou `pg_execute_server_program` — n'arrête rien. L'exécution dit une fois, ici, que ses agents n'y reçoivent aucune requête libre, avec l'application à laquelle elle est rattachée et le rôle à déclarer, et ils la lisent avec leurs autres outils.
3. **Accueil.** Le réceptionniste lit ce que demande la session.
   - Une question — quels tests existent, si un écran ou une règle est couvert — il y répond lui-même, à partir des tests du dépôt que garde l'instance, qu'il trouve et lit. La session se termine alors `answered`, sans rien cartographier ni concevoir.
   - Quand des tests sont demandés, il choisit les niveaux de la pyramide auxquels ils appartiennent, parmi ceux de `design.levels`, et l'exécution continue avec eux.
   - Reprendre une session à laquelle il a répondu — « alors écris-les » — lui rend sa réponse.
4. **Cartographie.** Les sources sans fiche à jour sont cartographiées, `cartography.concurrency` à la fois, puis les fiches sont consolidées dans la base de connaissances (voir le cartographe de `@open-qa-stack/agents`).
5. **Tests existants.**
   - Les tests que le dépôt possède déjà tournent une fois avant la conception, sauf ceux qu'une conception précédente a écartés, à moins que `design.reference` ne vaille `false`.
   - Ceux qui réussissent alors forment la référence, et doivent réussir après la conception.
   - L'étape est omise quand le dépôt n'a aucun test.
   - Son exécution est gardée avec la session, avant celle de la fin.
6. **Conception.**
   - Les dépendances du dépôt de tests et les navigateurs de sa version verrouillée de `@playwright/test` sont installés, une fois pour la conception et l'exécution.
   - Les tests sont ensuite conçus en passes, l'une après l'autre : une pour chaque niveau de la pyramide des tests que demande la configuration, de sa base à son sommet, puis une pour les tests visuels.
   - Dans chaque passe, un agent planifie les scénarios de ce seul niveau, à partir du brief, puis un autre écrit le test de chacun, dans une session à part, chaque test étant exécuté contre l'application avant d'être gardé.
   - Une passe commite ses tests sur une nouvelle branche locale `oqas/design-<date>`, créée à partir de celle de la passe précédente, pour qu'un niveau connaisse les tests des niveaux en dessous et s'appuie dessus : un scénario qu'un test couvre déjà est écarté.
   - Un scénario dont la session se termine avant que son test ne soit au point garde son dernier fichier, classé comme inachevé dans l'état de la conception.
   - Avec `design.passes` à `single`, tous les niveaux sont planifiés en une seule passe.
   - Ces passes forment un tour. La conception avance par tours, chacun ne recevant que ce que les tests des tours précédents laissent de côté, jusqu'à ce que l'exécution ait écrit les tests que permet son autonomie ou que ses derniers tours n'aient apporté aucun nouveau test (`autonomy.batch`, voir la configuration de `@open-qa-stack/domain`). Le journal termine chaque tour par une ligne comme `Round 2: 0 new, 3 in the batch.`, et l'état de l'exécution donne les nouveaux tests de chaque tour et pourquoi ils se sont arrêtés (`batch`).
7. **Exécution.**
   - Les tests conçus tournent ensemble, sur la machine, avec le vrai lanceur, sauf ceux classés comme inachevés ou comme doublons d'un autre, que le journal nomme et qui restent dans le dépôt de tests pour qu'une personne décide.
   - Les tests que le dépôt avait déjà sont exécutés de nouveau après eux, sauf ceux qu'une conception précédente a écartés : un nouveau test a pu casser ce qu'ils vérifient.
   - Un test de la référence qui échoue est exécuté de nouveau sans les nouveaux tests. S'il réussit alors, ce sont les nouveaux tests qui l'ont cassé, et les agents le réparent comme ils réparent un nouveau test qui a réussi seul et échoué dans la suite. S'il échoue encore, ce sont les données que la conception a modifiées qui l'ont cassé, et le journal le dit pour qu'une personne les remette en place.
   - Sans l'étape de référence, le dernier verdict que l'instance garde d'un test dit s'il réussissait avant. Un test qui ne réussissait pas avant est laissé tel quel.
   - La suite tourne de nouveau après chaque réparation, tant que chacune laisse moins de tests en échec.
   - Une conception qui n'a écrit aucun test, le brief étant déjà couvert, les fait tout de même tourner, et l'exécution se termine comme eux plutôt que sans verdict.
   - Le harnais rend un verdict par test à partir du JSON du rapporteur (voir `docs/pinned-run.md` de `@open-qa-stack/harness`).
8. **Bilan.**
   - Les messages [envoyés à la session](#parler-à-une-session) qu'aucun agent n'a reçus sont signalés, le runtime des agents est fermé, et la session se termine avec son résultat : le verdict de chaque test, la branche, combien de temps elle a pris et combien de requêtes elle a envoyées au modèle.
   - Quand le plan dit que le brief demande ce que l'application ne permet pas, le fil le dit au moment où le plan est accepté, une ligne à chaque fois — `[plan] error: The plan does not cover what the brief asks: Change the address of a customer. No screen offers to edit an address.` — et le fichier du plan le garde sous `Not covered` : des tests qui réussissent ne veulent pas dire que le brief est couvert.

### Limites

Les limites du niveau d'autonomie de la configuration s'appliquent à chaque tâche.

- Son garde-fou, compté depuis le début de l'exécution, arrête chaque tâche des agents encore en cours quand il est atteint, à son prochain appel au modèle ou à un outil, par sa limite de durée. Il ne borne ni l'installation des dépendances ni l'exécution des tests.
- Une tâche arrêtée par une limite est signalée dans le fil avec la limite atteinte, et aucun de ses tests n'est `passed`.
- Une session dont une limite a arrêté la cartographie ou la conception garde ce qu'elle a produit — les fiches faites, le plan accepté et les tests gardés, sur la branche de la conception — et le dit.
- Une session qui continue — `oqas say` une fois terminée — ne cartographie que les sources sans fiche à jour, et reprend la conception que la limite a arrêtée : les scénarios que son plan accepté a laissés sans test sont écrits, sans replanifier, par la passe de leur type et de leur niveau ; les autres passes planifient comme d'habitude.
- Une nouvelle session, sur sa propre branche, conçoit à nouveau.

## La configuration

La configuration du dépôt de tests est gardée dans [la base de données de l'instance](../contributing/database.md#les-révisions-de-la-configuration), sa seule source, sous forme de révisions : chacune est le document entier, avec sa date et son origine, gardée par [les opérations sur la configuration](../contributing/engine.md#les-opérations-sur-la-configuration). Une exécution lit la révision en vigueur ; la console, la conversation et les commandes la changent. `oqas.json` en est une copie, sous forme de fichier : gardée avec les tests dans git, ou donnée à l'intégration continue.

```console
$ oqas config show
Revision 3 of the configuration, saved in the console on 2026-11-18T09:12:45.120Z.
oqas.json differs from it: oqas config export writes the revision in force over it, oqas config import takes it instead.
{
  "formatVersion": 1,
  …
}
```

Comment le fichier et la base restent en phase :

- **Le fichier donne à une instance sa première révision.** La première fois qu'une commande, une session ou la console rencontre une instance qui n'en garde aucune, `oqas.json` devient sa première révision, d'origine `file`.
- **Ensuite, le fichier n'est lu que quand vous le demandez.** `oqas config import` le prend, quand il diffère de la révision en vigueur. Un fichier modifié dans un éditeur ou par un checkout n'est pas pris autrement.
- **Aucun changement n'écrit le fichier.** Ce qu'enregistrent la console, la conversation ou `oqas model set` devient la révision en vigueur, et `oqas.json` en diffère alors. `oqas config export` l'écrit, ses clés dans l'ordre du schéma : `git diff oqas.json` montre ce qui a changé, et vous le commitez comme n'importe quel changement.
- **Un fichier non valide est refusé**, et la révision en vigueur est gardée. `oqas config import` dit les erreurs du fichier, chacune à son endroit, et les deux issues : corriger le fichier, ou écrire la révision en vigueur par-dessus avec `oqas config export`.

### Les commandes `config`

- `oqas config show` n'écrit rien. Quand le fichier diffère de la révision en vigueur, elle le dit, avec les deux commandes qui règlent la question.
- `import` et `export` affichent la révision en vigueur une fois leur travail fait ; chacune ne fait rien quand le fichier la contient déjà.
- Avec `--output json`, chacune affiche la configuration telle que la donne `GET /api/configuration` : la révision en vigueur, et où en est le fichier par rapport à elle.
- Elles sortent avec `0`, ou avec `3` quand le fichier à prendre n'est pas valide, ou quand il n'y a ni révision ni fichier.
- `oqas config history` liste les révisions, la plus récente d'abord, chacune avec sa date et l'endroit où elle a été faite.
- `oqas config check` vérifie `oqas.json` sans le prendre, chaque erreur à son endroit. Elle sort avec `0` quand le fichier est valide, avec `3` sinon — et quand le fichier est absent ou n'est pas du JSON.

### Le projet et le dépôt

- `oqas project` nomme le projet, comme le nomme un hôte sur le dépôt de tests, et ses applications.
- `oqas repository` dit où en est le dépôt de tests : s'il s'agit d'un dépôt git avec un commit, et d'un projet Playwright.
- `oqas repository sync` relit le dépôt de tests dans la base de données de l'instance, quand ils ont divergé. Elle relit les tests et le catalogue des blocs, garde les exécutions passées que l'instance n'avait pas gardées, donne aux exécutions gardées sans leurs tests en étapes ce que dit leur rapport, et dit combien de chaque.

## Le modèle

`oqas model` seul, dans un terminal, règle la connexion pas à pas, dans la langue de la configuration :

1. Vous choisissez dans une liste comment joindre le modèle : le compte GitHub de cette machine, un fournisseur par son nom, ou un autre serveur.
2. Vous tapez l'adresse d'un autre serveur et la variable de la clé quand la connexion en a besoin, et la clé elle-même, sans qu'elle s'affiche, quand cette variable n'en contient pas. La clé est enregistrée avec la connexion, hors du dépôt de tests.
3. La connexion est testée, et vous choisissez le modèle parmi ceux qu'elle propose, ou tapez son nom quand le serveur n'en liste aucun. Une connexion qui ne répond pas est signalée avec ce qu'il faut faire, et peut être testée de nouveau ou changée.
4. Entrée enregistre le modèle choisi, comme une révision d'origine `command` ; Échap sort, et rien ne change.

Elle sort avec `0` une fois une connexion enregistrée, et avec `5` quand vous êtes parti. Avec `--no-input`, `--output`, ou là où il n'y a pas de terminal, elle est refusée avec `3`.

Dans la conversation, `/model` ouvre le même réglage. La conversation teste aussi le modèle en vigueur à son ouverture : un modèle qui ne répond pas, ou qui ne figure pas parmi ceux proposés, est signalé aussitôt, avec `/model`.

### `model status` et `model set`

`oqas model status` teste la connexion au modèle de la configuration en vigueur, comme le fait la console. Elle dit comment le modèle est joint, s'il répond ou quoi faire quand il ne répond pas, et les modèles que propose la connexion, en précisant si le modèle en vigueur en fait partie.

```console
$ oqas model set --github --model gpt-5
The GitHub account of this machine (GitHub Copilot), model gpt-5.
The model answers, through the GitHub account octo.
2 models are offered:
  gpt-5 — GPT-5
  gpt-5-mini — GPT-5 mini
gpt-5 is among them.
$ oqas model set --provider OpenAI --model gpt-4.1
OpenAI, its key in OPENAI_API_KEY, model gpt-4.1.
OPENAI_API_KEY holds no key: give it with oqas secrets set OPENAI_API_KEY, or set the variable, then run oqas model status again.
```

`oqas model set` prend `--github`, ou `--provider` avec le nom d'un fournisseur ou l'adresse d'un serveur, et `--model`.

- Un fournisseur de la liste reçoit son adresse et la variable où sa clé est d'habitude gardée, que remplace `--key-env`.
- Réglée de nouveau avec le même modèle, de la même façon, la connexion garde ce qui a été ajusté dessus dans la console ou dans `oqas.json` — si le modèle lit les images, son effort de raisonnement, son délai d'attente d'une réponse. Un autre modèle démarre sans eux.
- Elle enregistre la connexion comme une révision d'origine `command`, quoi que trouve ensuite le test. Une clé pas encore donnée se donne ensuite, avec `oqas secrets set`, et `oqas model status` dit quand le modèle répond.

Les deux ne demandent rien, pour qu'un script ou un agent puisse les lancer. Avec `--output json`, chacune affiche la connexion, ce qu'a trouvé le test tel que [le dit l'API](../api/configuration.md#tester-la-connexion-au-modèle), et `offered` — si le modèle figure parmi ceux listés — quand la connexion en liste.

| Code | Quand |
| --- | --- |
| `0` | Le modèle répond et figure parmi ceux proposés, ou le serveur n'en liste aucun. |
| `4` | Le modèle ne répond pas, ou n'est pas proposé. |
| `3` | Le fournisseur n'est ni l'un de ceux que nomme la liste, ni une adresse. |

## Les valeurs des variables

La configuration nomme les variables qui contiennent les secrets — la clé du modèle, les chaînes de connexion des bases de données, les comptes des tests — et jamais leurs valeurs. Une valeur vient :

1. de l'environnement du processus, qui l'emporte, comme dans une CI ;
2. sinon, de la valeur qu'une personne a donnée sur cette machine, qu'`oqas` garde dans le dossier d'état du dépôt de tests, hors de git : dans la console, à côté de la variable, dans `oqas model`, ou avec `oqas secrets set`.

```console
$ oqas secrets
SHOP_DB_URL  a connection string, set in the environment
OPENAI_API_KEY  the key of the model, missing
Give a missing value with oqas secrets set <variable>, or in the console (oqas --ui), or set the variable in the environment.
$ oqas secrets set OPENAI_API_KEY
Value of OPENAI_API_KEY (not shown):
OPENAI_API_KEY is saved on this machine, out of the test repository.
```

- `oqas secrets set <variable>` demande la valeur dans un terminal sans l'afficher, et sinon la lit sur l'entrée, sans son dernier saut de ligne : `printf %s "$KEY" | oqas secrets set OPENAI_API_KEY`.
- Une valeur ne vient jamais des arguments, que gardent l'historique du shell et la liste des processus.
- Une valeur enregistrée remplace la précédente, et la prochaine exécution la lit, quel que soit le processus qui la mène.
- Elle est refusée, avec `3`, pour une variable que la configuration ne nomme pas, une valeur vide, et une variable que l'environnement définit.
- Avec `--output json`, la liste affiche `{"secrets":[…]}` tel que [le dit l'API](../api/configuration.md#secrets).

## La connaissance

Les sources de connaissance sont déclarées dans la configuration, chacune rattachée aux applications qu'elle décrit, ou à aucune pour une source sur tout le projet. Une source de `type` `document` déclarée `"stored": true` contient des documents téléversés dans l'instance plutôt que des fichiers du dépôt de tests : [la base de données de l'instance](../contributing/database.md#les-documents-des-sources-de-connaissance) les garde, et une session les écrit dans le dossier d'état, où ses agents les lisent.

```console
$ oqas knowledge add-document underwriting-guides guides/quotes.md guides/claims.md
2 documents were uploaded to underwriting-guides.
  claims.md, 5120 bytes, uploaded on 2026-11-18T09:12:45.120Z
  quotes.md, 2048 bytes, uploaded on 2026-11-18T09:12:45.120Z
$ oqas knowledge list
policy-management-api: OpenAPI contract, http://localhost:8090/v3/api-docs; attached to policy-management.
underwriting-guides: documents the instance keeps; attached to policy-management.
  claims.md, 5120 bytes, uploaded on 2026-11-18T09:12:45.120Z
  quotes.md, 2048 bytes, uploaded on 2026-11-18T09:12:45.120Z
```

### Lister et téléverser

- `oqas knowledge list` n'écrit rien. Elle liste les sources de la configuration en vigueur, que `oqas config import` prend dans `oqas.json` quand il a changé.
- `add-document` prend les fichiers dont on lui donne les chemins, relatifs au dossier courant. Chacun est nommé, comme document, d'après la dernière partie de son chemin. Elle les prend tous ou aucun, selon [les règles d'un téléversement](../api/knowledge.md#téléverser-des-documents) : un document du même nom est remplacé.
- Avec `--output json`, `list` affiche les sources, chacune avec ses documents quand l'instance les garde, et `add-document` les documents de la source une fois gardés.
- Elles sortent avec `0`, ou avec `3` quand le téléversement enfreint une règle — chaque erreur est signalée à côté de son fichier — quand la source n'est pas déclarée stockée dans la configuration en vigueur, ou quand un fichier ne peut pas être lu.

### Vérifier les sources

`oqas knowledge check` teste que chaque source de connaissance de la configuration en vigueur répond, ou celle qu'elle nomme, comme [l'API en teste une](../api/knowledge.md#tester-une-source) : sans le modèle, sans rien indexer, avec les valeurs des variables enregistrées sur cette machine.

```console
$ oqas knowledge check
policy-management-api  answers, 42 items
customer-db  does not answer: password authentication failed for user "reader"
underwriting-guides  answers, 2 items
server-log  not tested: logs are read while a session runs
```

Elle sort avec `0` quand chacune répond, avec `4` quand l'une ne répond pas, et avec `3` quand la configuration ne déclare aucune source, ou pas celle nommée. Avec `--output json`, elle affiche `{"checks":[{"source":…,"check":…}]}`.

### Documents et domaines

- `oqas knowledge read <source> <document>` affiche un document que garde l'instance, et `oqas knowledge remove <source> <document>` le retire. Les deux sont refusées avec `3` pour une source ou un document que l'instance ne garde pas.
- `oqas knowledge domains` liste les domaines que la cartographie a trouvés, chacun avec ce qu'il couvre.
- `oqas knowledge exclude <domain>` tient un domaine à l'écart des sessions et des agents, `oqas knowledge restore <domain>` le reprend, et `oqas knowledge rename <domain> <name>` lui donne un autre nom, comme [le fait l'API](../api/knowledge.md#les-domaines-de-la-connaissance).

### Vérifier les applications

`oqas applications check` teste que chaque adresse des environnements des applications de la configuration en vigueur répond — celle de l'interface, celles des API — ou celles de l'application qu'elle nomme, comme [l'API en teste une](../api/configuration.md#tester-une-adresse-denvironnement). Toute réponse HTTP dans les dix secondes, quel que soit son statut, compte comme une réponse. Chaque ligne dit ce qui ne va pas, avec des mots qui disent quoi corriger.

```console
$ oqas applications check
policy-management › local › interface  http://localhost:3010/  answers, 200
policy-management › local › backend  http://localhost:8090/  is refused: nothing listens on that port, check the port and that the application runs
customer-core › staging › backend  https://core.staging.exmaple/  names no machine: check the name, often a typo
```

Elle sort avec `0` quand chacune répond, avec `4` quand l'une ne répond pas, et avec `3` quand la configuration ne déclare aucune application, pas celle nommée, ou aucune adresse. Avec `--output json`, elle affiche `{"checks":[{"application":…,"environment":…,"address":…,"check":…}]}`. Dans la conversation, `/applications check` fait de même.

### Cartographier de nouveau, et où en est la cartographie

- `oqas knowledge remap` cartographie de nouveau la connaissance, comme [le fait l'API](../api/knowledge.md#cartographier-à-nouveau-la-connaissance). La fiche de la source qu'elle nomme, ou de toutes les sources, est abandonnée, et une session qui cartographie la connaissance s'ouvre. Cette commande mène cette session et la suit jusqu'à sa fin, comme `--brief` suit la session qu'il ouvre.
  - Quand une session cartographie déjà la connaissance, elle dit laquelle, n'en ouvre aucune, et sort avec `0` ; `oqas attach` la suit.
  - Une source que la configuration ne déclare pas est refusée avec `3`.
  - Dans la conversation, `/knowledge remap` ouvre la session à l'écran.
- `oqas knowledge mapping` dit où en est la cartographie, comme [le dit l'API](../api/knowledge.md#où-en-est-la-cartographie) : chaque source cartographiée, cartographiée en partie, en cours de cartographie ou en attente, et la base de connaissances. Elle sort avec `0`.

## Les tests et leurs exécutions

`oqas tests` liste les tests du dépôt de tests, une ligne chacun : le chemin de son fichier, ses titres, et son niveau, son domaine, sa fonctionnalité et son cas quand ses étiquettes les donnent. Viennent ensuite les fichiers dont les tests ne peuvent pas tous être listés : deux tests qui partagent un titre, ou une erreur de syntaxe.

D'abord, la configuration en vigueur est remise en phase avec `oqas.json`, qui dit où sont les applications et les exécutions, et les tests sont relus depuis leurs fichiers, comme le fait un hôte au démarrage. `oqas tests source` et `oqas campaigns choose` les relisent aussi.

Un test se nomme par le chemin de son fichier, relatif au dépôt de tests.

### Lire un test

- `oqas tests read <test>` le lit en étapes, tel que l'a gardé la dernière exécution qui l'a lancé. La commande garde d'abord les exécutions du dépôt de tests que l'instance n'a pas encore gardées, comme le fait un hôte au démarrage. Elle dit ce qu'a donné le test, chaque étape avec son état et sa durée, ce que l'assertion en échec attendait et a reçu, et si une trace est gardée.
- `oqas tests trace <test> <file>` écrit cette trace dans le fichier, qu'ouvre `npx playwright show-trace`. `oqas tests capture <test> <step> <file>` écrit la capture que l'exécution a jointe à l'étape. Les deux sont refusées avec `3` quand l'exécution n'en a gardé aucune.
- `oqas tests source <test>` affiche le code du fichier, tel qu'il est maintenant.
- `oqas tests verdicts` liste ce qu'a donné chaque test la dernière fois qu'il a tourné.
- `oqas tests executions <test>` liste ce qu'ont donné les tests du fichier dans les dernières exécutions qui les ont lancés.
- `oqas tests versions <test>` liste leurs versions, la plus récente d'abord.

### Modifier un test

- `oqas tests rename <test> <title> <new title>` change le titre propre du test du fichier que nomme `<title>`, tel que le liste `oqas tests`.
- `oqas tests step <test> <title> <step> <text>` change le texte de l'une de ses étapes, par son numéro à partir de 1.
- Un test modifié reçoit son étiquette `@oqas-id-<uuid>` quand il n'en porte pas, et garde son historique. Le fichier est commité seul sur la branche récupérée.

### Relectures

`oqas reviews` liste les tests que les agents ont écrits pour qu'une personne les relise : ceux qu'une conception a gardés comme réussis, ou en échec à cause de l'application, dont sa branche contient le fichier. Chaque `oqas reviews` les relit d'abord depuis les conceptions, comme le fait un hôte au démarrage.

Chaque ligne donne l'identifiant du test — l'UUID de son étiquette `@oqas-id-…` — s'il est à relire ou écarté, son titre, son application et son domaine, son niveau, son dernier verdict et ses exécutions, et si un agent l'a relu. Un test validé est entré dans la branche de travail et n'est plus listé.

`oqas reviews show <id>` dit ce qu'une personne lit pour décider de l'un d'eux :

- le brief de sa conception, pourquoi il a été écrit, ses sources ;
- ses étapes et ce que chacune attend, pourquoi il en est là ;
- les remarques des agents qui ont relu sa cohérence et son code ;
- les fichiers que sa conception a écrits pour lui — le sien, puis ceux sur lesquels il s'appuie, comme les page objects — avec les lignes que chacun a ajoutées.

Un identifiant qu'aucune conception n'a donné est refusé avec `3`.

**`oqas reviews validate <id>`** fait entrer le test dans la branche de travail du dépôt de tests.

- Son fichier, et ceux que sa conception a écrits pour lui — page objects, fixtures — pris sur la branche de sa conception, y sont commités avec les hooks et l'identité du dépôt, sous `test: keep <title>`. Un fichier que la conception a supprimé est supprimé.
- La branche de travail est celle qui est récupérée, sauf si le checkout est sur une branche de conception : c'est alors la branche de la personne qui contient la révision dont est partie la conception, `main` quand plusieurs la contiennent. Le checkout y est laissé, et rien n'est poussé.
- Elle est refusée avec `3` pendant qu'une session tourne ou attend, pendant qu'un fichier suivi est modifié — hormis le dossier d'état, le dossier de la connaissance et `oqas.json` — quand aucune branche de la personne ne peut être déterminée, ou quand git refuse le commit. Le message dit lequel, et quoi faire.

**`oqas reviews set-aside <id> <reason> [<note>]`** écarte le test, avec la raison : `covered` puis le chemin du test qui le couvre, `out-of-scope`, `wrong-oracle` ou `wrong-level`, et une note de 500 caractères au plus. Un test déjà tranché est refusé.

**`oqas reviews restore <id>`** remet en relecture un test écarté, tel qu'il était. Un test en relecture ou validé est refusé avec `3`.

**`oqas reviews correct <id> <what to change>`** fait corriger le test par la session qui l'a écrit.

- La session reprend avec ce que vous demandez, et ses agents réparent le test dans son propre fichier sur la branche de sa conception, en s'en tenant à son scénario, puis l'exécutent de nouveau.
- Cette commande mène ce nouveau tour et le suit à partir de ce qui a été demandé, comme le fait `oqas say`. Dans une conversation, `/reviews correct` le fait mener par la conversation.
- Le test est en correction tant que la session tourne, et de nouveau à relire une fois qu'elle est terminée, avec ce qui a été demandé.
- Un test qui n'est pas en relecture, qu'aucune session de l'instance n'a écrit, ou dont la session est encore en cours est refusé avec `3`.

Chaque décision peut donner, avec `--from-version <n>`, la version du test à partir de laquelle elle est prise, telle que la donne `oqas reviews show <id> --output json`. Une fois qu'une autre décision a remplacé cette version, depuis la console ou une autre commande, elle est refusée avec `3`, rien n'est appliqué, et le message dit où en est maintenant le test.

### Anomalies

`oqas defects` liste les anomalies signalées depuis des tests en échec, gardées par l'instance, la plus récente d'abord. Chaque ligne donne sa référence, comme `D-12`, sa gravité, où elle en est — ouverte, corrigée et son test à relancer, corrigée et son test réussi depuis, fermée — son titre et son test.

- `oqas defects report <test> <title of the test> <severity> <title> [<description>]` en signale une : le chemin du fichier, le titre du test tel que le liste `oqas tests`, une gravité de `S1` (bloquante) à `S4` (cosmétique), un titre et une description.
- `oqas defects fix <id>` en marque une comme corrigée, `close` la ferme et `open` la rouvre. Une anomalie fermée est rouverte avant d'être marquée corrigée.
- Une référence dont l'instance ne garde rien, ou un changement qu'une anomalie ne peut pas faire depuis là où elle en est, est refusé avec `3`.
- Un changement peut donner, avec `--from-version <n>`, la version de l'anomalie à partir de laquelle il est fait, telle que la donne `oqas defects --output json`. Une fois qu'un autre changement l'a remplacée, il est refusé avec `3`, et rien n'est appliqué.

### Mémoire

`oqas memory` liste ce que les agents gardent en mémoire, le plus récent d'abord : les consignes que leur ont données les personnes du projet, et ce qu'ils ont noté eux-mêmes en travaillant. Chaque ligne donne son identifiant, si elle s'applique ou est écartée, son type, où elle est gardée et pour quel travail, puis ce qu'elle dit.

- `oqas memory add <work> <where> <instruction>` donne une consigne aux agents : `design`, `discovery` ou `all`, puis `project` ou l'identifiant d'une application, puis la consigne, 600 caractères au plus. Avant chaque tâche, chaque agent reçoit les consignes de son travail qui s'appliquent.
- `oqas memory on <id>` et `oqas memory off <id>` reprennent une ligne ou l'écartent, et `oqas memory reword <id> <text>` change ce qu'elle dit.
- Rien n'est supprimé.
- Une ligne dont l'instance ne garde rien est refusée avec `3`, tout comme un changement de l'endroit ou du travail auquel s'applique une ligne notée par un agent.

### Exécutions

`oqas executions` liste les exécutions de tests que garde l'instance, la plus récente d'abord, vingt à la fois : d'où vient chacune — une session, un lancement à la main, une campagne ou une programmation — quand elle a tourné et combien de ses tests ont réussi.

- `--outcome failing` garde celles où un test a échoué, `--outcome passing` celles où aucun n'a échoué.
- `--origin design|manual|campaign|schedule` garde celles d'une origine.
- `--before <execution>` commence la page après une exécution.

`oqas executions show <execution>` en affiche une, avec le verdict et la version de chaque test, ce qui a changé depuis sa dernière exécution — un nouvel échec, un test qui échouait déjà, ou un test réparé — et où et pourquoi un test a échoué.

`oqas executions qualify <execution> <test> <title> <qualification> [<why>…]` qualifie l'échec de l'un de ses tests, nommé par le chemin de son fichier et son titre, tel que vous le voyez : `probable_regression`, `flaky_test`, `missing_data`, `external_dependency` ou `intended_change`, avec la raison quand elle est dite. Elle prend la place de la lecture de l'analyste, qui reste.

Avec `--output json`, chaque commande affiche ce que répond l'API à la même question.

## Blocs

Un bloc est une étape réutilisable : une fonction exportée du dossier des blocs d'une application, `apps/<application>/blocks/` par défaut, dont le corps renvoie son étape, `test.step`, avec un titre écrit.

`oqas blocks` liste les blocs du dépôt de tests. Pour chacun :

- une ligne avec l'application, la signature du bloc — ses entrées et ce qu'il renvoie, tels que les type le compilateur TypeScript, la page et son contexte laissés de côté — le titre de son étape et son fichier ;
- puis son commentaire de documentation, les tests et parcours qui l'importent, et comment il s'est terminé la dernière fois : `last passed` ou `last failed`, avec l'exécution et sa date, ou `never run` pour un bloc qu'aucune exécution gardée n'a lancé.

Les fonctions tenues à l'écart suivent, chacune avec la raison : une fonction qui ne renvoie pas son étape, deux blocs d'un même titre, que les résultats ne pourraient pas distinguer, un fichier de blocs qui importe un fichier de tests, ou un fichier qu'une erreur de syntaxe empêche de lire.

D'abord, la configuration en vigueur est remise en phase avec `oqas.json`, qui dit où sont les applications, leurs blocs et les parcours, et le catalogue que garde l'instance est relu depuis les fichiers, comme le fait un hôte au démarrage. Avec `--output json`, elle affiche ce que répond `GET /api/blocks` ; voir [les blocs](../api/blocks.md).

### Parcours

`oqas blocks <journey>` raconte le parcours entre applications à ce chemin, relatif à la racine du dépôt de tests, tel que le catalogue le lit dans son code :

- une ligne avec son dernier passage — l'exécution, sa date et son environnement — ou `never run` ;
- puis chaque bloc, numéroté dans l'ordre des appels, avec son application, son nom et son titre, comment il s'est terminé — `passed in <n> ms`, `failed in <n> ms` ou `not run` — d'où vient chacune de ses entrées — `block <n>`, un objet des données du test, ou une valeur écrite sur place — et les noms auxquels est lié ce qu'il renvoie ;
- chaque relais entre eux, `relay <application> → <application>` ;
- puis chaque application qu'il traverse, avec l'adresse de chacun de ses environnements.

Avec `--output json`, elle affiche ce que répond `GET /api/blocks/journey`.

## Enregistrements

Vous enregistrez une navigation depuis l'écran de la console, sur un navigateur de l'instance : voir [les navigateurs](../api/browsers.md). La commande vous permet ensuite de lire et de retravailler ces enregistrements.

| Commande | Ce qu'elle fait | Avec `--output json`, affiche |
| --- | --- | --- |
| `oqas recordings` | Liste ceux que garde l'instance, le plus récent d'abord : l'identifiant de chacun, son application et son environnement, quand il a commencé et s'est arrêté, et combien d'étapes il a gardées. | Ce que répond `GET /api/recordings`. |
| `oqas recordings show <id>` | En raconte un avec ses étapes, chacune avec la page où elle a été faite et le code Playwright qu'un test écrit pour elle. | Ce que répond `GET /api/recordings/<id>`. |
| `oqas recordings trace <id> <file>` | Écrit sa trace Playwright dans le fichier, qu'ouvre `npx playwright show-trace`. | L'identifiant et le fichier. |
| `oqas recordings mark <id> <step> secret <VARIABLE>\|varied\|none` | [Marque la valeur](../api/browsers.md#marques) d'une étape — un secret que le test lit dans la variable, ou une donnée que les tests font varier — ou, avec `none`, retire une marque de donnée à faire varier, et raconte l'enregistrement, chaque étape avec sa marque. | Ce que répond `PUT /api/recordings/<id>/steps/<number>/marking`. |
| `oqas recordings cut <id> <step>` | En retire l'étape, celles qui suivent remontant d'un numéro, et raconte l'enregistrement. | Ce que répond `DELETE /api/recordings/<id>/steps/<number>`. |
| `oqas recordings block <id> <title…>` | [En fait un bloc](../api/browsers.md#blocs), les mots après l'identifiant formant son titre, et dit son nom, son fichier et comment un test l'appelle. | Le bloc. |
| `oqas recordings record <test> [<execution>]` | [Garde comme enregistrement](../api/tests.md#un-passage-gardé-comme-enregistrement) ce qu'a fait l'exécution du test, à partir de la trace qu'a gardée l'exécution nommée, ou la plus récente, et le raconte. | Ce que répond `POST /api/tests/recording`. |

- Une étape à laquelle la marque ne convient pas est refusée avec un message qui dit quoi faire.
- Un enregistrement que l'instance ne garde pas est refusé avec `3`.
- Ouvrir un navigateur, l'afficher et agir dessus demandent un écran : la commande et la conversation ne le proposent pas.

## Lancer des tests

`oqas launch` exécute des tests du dépôt de tests tels qu'ils sont, sans agent.

```sh
oqas launch [<test>...] --environment <name>
```

- Elle exécute tous les tests, ou ceux des fichiers nommés.
- Ils tournent dans ce processus, comme une session ouverte ici, et la commande les suit jusqu'à leur fin : chaque test terminé sur la sortie d'erreur, tel que le raconte le lanceur, puis l'exécution qu'elle a gardée, telle que l'affiche `oqas executions show`.
- L'environnement peut être omis quand la configuration n'en déclare qu'un.

| Code | Quand |
| --- | --- |
| `0` | Chaque test a réussi. |
| `1` | Un test a échoué. |
| `2` | Un test a été sauté et aucun n'a échoué. |
| `3` | Le lancement est refusé : une autre session ou un autre lancement tourne, ou l'environnement n'est pas déclaré. |
| `5` | L'exécution n'a gardé aucune exécution de tests, avec la raison. |

## Campagnes

Une campagne est un ensemble de tests du dépôt, choisis un par un, exécutés contre un environnement jusqu'à sa fermeture.

1. **Planifier.** `oqas campaigns plan <name> --environment <name>` en planifie une, encore sans test, et affiche son identifiant. `--objective`, `--target`, `--from`, `--until` et `--owner` disent à quoi elle sert, la version de l'application qu'elle teste, les jours où elle doit tourner et qui en répond ; `oqas campaigns show` les affiche.
2. **Choisir.** `oqas campaigns choose <campaign> <test>...` choisit ses tests, tous ceux des fichiers nommés, tant qu'elle est planifiée. Ils peuvent changer jusqu'à ce que `oqas campaigns ready <campaign>` les fige.
3. **Lancer.** `oqas campaigns launch <campaign>` lance ensuite ses tests comme le fait [`oqas launch`](#lancer-des-tests), dans ce processus, et avec les mêmes codes de sortie. Suivie de `failed` ou de `not-run`, elle ne lance que les tests qui ont échoué, ou ceux qu'aucune de ses exécutions n'a encore lancés.
4. **Suivre.** `oqas campaigns show <campaign>` l'affiche avec ce qu'a donné chaque test : le verdict de sa dernière exécution qui a lancé le test. `oqas campaigns` les liste toutes, la plus récemment planifiée d'abord, avec le nombre de tests arrivés à chaque verdict.
5. **Fermer.** `oqas campaigns close <campaign>` la ferme pour de bon.

Une étape hors de son tour — lancer une campagne encore planifiée, choisir les tests d'une campagne prête — est refusée avec `3`, avec les étapes par lesquelles passe la campagne.

## Programmations

Une programmation lance des tests d'elle-même chaque jour, ou un jour de la semaine, à une heure de cette machine.

```sh
oqas schedules add <name> <HH:MM> [<day>] [<test>...] --environment <name>
oqas schedules add <name> <HH:MM> [<day>] --campaign <campaign>
```

- La première en crée une qui lance tous les tests, ou ceux des fichiers nommés, contre l'environnement.
- La seconde en crée une qui lance les tests d'une campagne, contre son environnement.
- `oqas schedules` les liste, avec quand chacune tourne la prochaine fois, pourquoi sa dernière occurrence n'a rien lancé quand c'est le cas, et sa dernière exécution.
- `oqas schedules pause|resume|remove <schedule>` en met une en pause, la reprend sans rattraper ce qu'elle a manqué, ou la supprime ; les exécutions qu'elle a lancées restent.

Les tests sont lancés par le processus qui héberge l'instance, `oqas --ui`, tant qu'il tourne. Ce qui empêche l'une de tourner — une session ou un autre lancement en cours — fait que rien n'est lancé, et la programmation dit pourquoi.

Une heure qui n'est pas une heure de la journée, un jour qui n'est pas un jour de la semaine, une campagne que l'instance ne garde pas ou un environnement que la configuration ne déclare pas est refusé avec `3`.

## Où les sessions sont gardées

Les sessions, leurs événements et les messages qui leur sont envoyés sont gardés dans [la base de données de l'instance](../contributing/database.md) :

- un fichier SQLite dans le dossier d'état du dépôt de tests, `.oqas/oqas.db` sauf si `oqas.json` nomme un autre dossier d'état, que la commande crée s'il manque ;
- ou la base que nomme `OQAS_DATABASE_URL`, quand la variable est définie.

C'est la base qu'utilise un serveur démarré avec les mêmes réglages, et il n'en faut pas plus pour que les deux montrent les mêmes sessions. Un fichier SQLite est mis au schéma de la version qui l'ouvre ; un serveur PostgreSQL ne l'est pas : la commande s'arrête avec `3` quand des migrations y sont en attente, et dit de les appliquer avec [la commande de migration](../contributing/database.md#migrations).

Une commande n'écrit aucun autre fichier à elle : ni journal, ni état, ni boîte de réception. Ce qui reste dans le dossier d'état à côté de la base, c'est ce qu'écrivent les agents et les tests, quel que soit l'hôte :

| Dossier | Ce qu'il contient |
| --- | --- |
| `knowledge/` | Les fiches et la base de connaissances. |
| `designs/` | Le plan et l'état de chaque conception. |
| `traces/` | Les traces des agents. |
| `trials/` | Ce qu'a écrit Playwright quand chaque test a été essayé. |
| `runs/run-<date>/` | Ce qu'a écrit Playwright quand les tests ont tourné ensemble. |

Pour garder le fil d'une session dans un fichier, exportez-le :

```sh
oqas show 9f3a1c2b --output json > session.jsonl
```

## Plusieurs processus sur un dépôt de tests

Une session est menée par le processus qui l'a ouverte, et par aucun autre : `oqas --brief` mène la session qu'il ouvre, dans son terminal ; un serveur ou `oqas --ui` mène celles ouvertes par lui, une à la fois. Chaque processus qui mène des sessions bat sur elles dans la base de données, chaque seconde.

- La conversation mène les sessions ouvertes en elle, une à la fois, comme `oqas --brief` mène la sienne. Avec `/ui`, la console qu'elle sert mène celles ouvertes dans le navigateur, dans le même processus.
- Un processus qui démarre laisse tranquilles les sessions d'un processus qui bat. Démarrer `oqas --brief` pendant qu'un serveur mène une session n'interrompt rien, pas plus que démarrer un serveur pendant qu'un terminal en mène une.
- Un processus qui n'a pas battu depuis 15 secondes est mort.
  - La session qu'il a laissée `running` est interrompue par le prochain processus qui héberge des sessions, à son prochain battement, ou aussitôt par `oqas stop`.
  - Les sessions qu'il a laissées `queued` sont reprises, et menées, par un serveur ou par `oqas --ui`. `oqas --brief` mène la session qu'il ouvre et aucune autre, et les laisse attendre.
  - D'ici là, une telle session se lit comme elle a été laissée : `oqas sessions` la liste `running` ou `queued`, et `oqas attach` l'attend ; `oqas stop` y met fin.
- Deux processus qui mènent chacun une session sur le même dépôt de tests travaillent dans le même dossier en même temps, chacun sur la branche de sa conception. N'en lancez qu'un à la fois sur un dépôt, comme le fait un serveur seul.

## La commande et le moteur

La commande ne contient aucune règle de session. Elle lit ses arguments, assemble la base de données de l'instance avec [`InstanceDatabase`](../contributing/database.md#la-base-dune-instance-assemblée) de `@open-qa-stack/store` comme le fait l'API, donne ses stores aux `Sessions` et à la `Configuration` de [`@open-qa-stack/engine`](../contributing/engine.md#les-opérations-sur-les-sessions), et appelle une opération :

| Commande | Opération |
| --- | --- |
| `oqas` | Dans la conversation : `sessions` au début et pour `/sessions` ; `open` pour une demande, `say` pour ce qui est tapé pendant qu'une session tourne, `resume` pour ce qui est tapé une fois qu'elle est terminée, `events` puis `session` pour le fil à l'écran ; `/stop` et Ctrl-C sont `interrupt`. |
| `oqas --brief` | `open`, puis `events` jusqu'à la fin de la session, puis `session` ; Ctrl-C est `interrupt`. |
| `oqas sessions` | `sessions`. |
| `oqas show` | `session`, puis `thread`. |
| `oqas attach` | `events` jusqu'à la fin de la session, puis `session`. |
| `oqas say` | `say`, ou `resume` pour une session terminée, puis `events` et `session`. |
| `oqas stop` | `interrupt`, puis `session`. |
| `oqas config` | Sur la `Configuration` du moteur : `view` pour `show` ; `synchronise`, puis `view`, pour `import` ; `restore`, puis `view`, pour `export`. |
| `oqas model` | `synchronise` sur la `Configuration` du moteur, puis `check` sur sa `ModelConnection` ; `set`, et le réglage pas à pas, enregistrent la connexion avec `save`, d'origine `command`. |
| `oqas --init` | `current` sur la `Configuration` du moteur. |

**Les commandes qui hébergent.** `oqas`, `oqas --brief`, `oqas say`, `oqas knowledge remap`, `oqas reviews correct`, `oqas launch`, `oqas campaigns launch` et `oqas --ui` hébergent du travail dans leur processus :

- `say` n'héberge que la session qu'il reprend, `knowledge remap` la session qu'elle ouvre, `reviews correct` le nouveau tour qu'elle mène, `launch` et `campaigns launch` les tests qu'elles exécutent.
- Chacune donne aux opérations son dépôt de tests, et les arrête, en moins de dix secondes, avant de partir.
- `oqas --ui` n'appelle elle-même aucune opération : elle démarre la présentation REST de `@open-qa-stack/api` dans son processus, dont les routes les appellent, et ne charge ce paquet qu'à ce moment-là. Aucune autre commande ne paie pour un serveur HTTP.

**La conversation** est dessinée avec [Ink](https://github.com/vadimdemedes/ink) et React, chargés à son ouverture et par aucune autre commande. Son écran est une fonction d'un état que donne un seul reducer, dans `src/conversation/`, avec les mots d'i18next. Ce qu'elle lit d'un fil — les étapes et leurs tours — est le code avec lequel la console le lit, dans `@open-qa-stack/domain/sessions`.

## Ce qu'elle ne fait jamais

- Elle ne pousse rien.
- Elle ne change aucun remote, ni la configuration git du dépôt.
- Elle laisse tel quel un changement non commité : le concepteur refuse de démarrer sur un dépôt qui en a un.
- Elle n'utilise aucun conteneur : les tests tournent sur la machine, à la version verrouillée de `@playwright/test`.
