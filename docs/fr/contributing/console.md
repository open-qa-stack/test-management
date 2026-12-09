# @open-qa-stack/web

[English](../../en/contributing/console.md) · **Français**

La console est l'application web d'une instance : une application React construite avec Vite. Elle montre les agents au travail, en direct, et permet à une personne de les piloter, de relire ce qu'ils ont écrit, et de suivre les tests et leurs exécutions. Cette page est pour vous si vous travaillez sur son code.

La console ne contient aucune donnée d'exemple. Tout ce qu'elle montre vient de l'API de son instance, [`@open-qa-stack/api`](../api/README.md).

Pour l'essayer, lancez le serveur de développement depuis la racine de l'espace de travail, avec une instance sur `127.0.0.1:8080` :

```sh
pnpm --filter @open-qa-stack/web dev
```

## Ce qu'elle fait

- Son premier écran reçoit une demande, qui ouvre une session, et liste les sessions, celle dont les agents travaillent en premier.
- Le fil d'une session se remplit événement par événement. Une session terminée peut être rejouée pas à pas.
- [La configuration](#la-configuration) du projet est affichée, modifiée et enregistrée dans un écran à part.
- Sa navigation ouvre aussi :
  - la découverte des applications ;
  - les tests à relire ;
  - les tests, les blocs qu'ils composent, leurs exécutions et campagnes ;
  - les anomalies qu'ils ont trouvées ;
  - les applications ;
  - la connaissance du projet ;
  - la mémoire de ses agents ;
  - un navigateur de l'instance, qu'une personne pilote et enregistre.

**Ce qu'elle peut importer.** Par règle de l'espace de travail, la console n'importe aucun paquet de l'espace de travail autre que :

- `@open-qa-stack/ui`, son design system ;
- `@open-qa-stack/domain`, et du domaine seulement le contrat de son API, `@open-qa-stack/domain/sessions` (les sessions, et la configuration). Le reste du domaine tourne sur Node.js.

## Construire et lancer

Depuis la racine de l'espace de travail :

| Commande                                 | Ce qu'elle fait                                                                                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @open-qa-stack/web dev`   | Sert la console avec le serveur de développement de Vite ; ce qu'elle demande sous `/api` va à l'API d'une instance sur `127.0.0.1:8080`.           |
| `oqas --ui`                              | Sert la console construite et l'API d'un dépôt de tests sur une seule adresse, dans un seul processus : voir [la commande](../use/command.md#la-console). |
| `pnpm --filter @open-qa-stack/web build` | Construit la console dans `apps/web/dist/`.                                                                                                         |
| `pnpm check`                             | Vérifie les types, construit chaque paquet, console comprise, et lance les tests ; échoue si la console ne se construit pas.                         |

La console joint son instance sous `/api`, sur sa propre origine, là où l'API sert ses routes. Deux façons d'y arriver :

- l'API sert elle-même la console construite quand on lui donne son dossier, comme le fait `oqas --ui` ;
- ou un reverse proxy envoie ce chemin tel quel à l'API, comme le fait Vite pendant le développement de la console.

## Organisation

| Dossier                       | Ce qu'il contient                                                                                                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/app.tsx` | Le montage, et l'application dans un navigateur : elle suit l'adresse, nomme la page et déplace le focus, cadence un rejeu.                                                                                                                |
| `src/console.tsx`             | La console à une route : son écran dans le cadre.                                                                                                                                                                                         |
| `src/routing/`                | La route, lue dans le fragment de l'adresse (`#/agent/sessions/<session>?actions=on`).                                                                                                                                                    |
| `src/api/`                    | Le client de l'API, l'erreur unique que montre chaque écran et ses formulations, l'interrogation périodique d'un appel, le flux d'une session, le fait qu'une session est terminée.                                                       |
| `src/i18n/`                   | Les textes de la console dans chaque langue que nomme la configuration, lus par i18next, et la façon dont elle écrit une durée et une date avec `Intl`.                                                                                   |
| `src/shell/`                  | Le cadre de chaque écran (voir plus bas).                                                                                                                                                                                                 |
| `src/ui/`                     | Les composants que partagent tous les écrans, et leur feuille de style.                                                                                                                                                                   |
| `src/configuration/`          | La configuration : son formulaire, l'état d'un brouillon et ce qui le tient en phase avec l'instance, les textes des erreurs de son schéma.                                                                                                |
| `src/agent/`                  | Les sessions : les textes de la console pour les étapes d'un fil, que `@open-qa-stack/domain/sessions` lit dans les événements d'une session pour toute présentation, la façon dont une session est suivie ou rejouée, son fil, et le panneau d'un regard. |
| `src/browser/`                | Le navigateur de l'instance : la page montrée en direct, les gestes capturés dessus, les enregistrements.                                                                                                                                 |
| `src/discovery/`, `src/review/`, `src/tests/`, `src/blocks/`, `src/journeys/`, `src/executions/`, `src/campaigns/`, `src/defects/`, `src/applications/`, `src/knowledge/`, `src/memory/` | Un dossier par écran de la navigation, ou par écran sous l'un d'eux : sa page, son état quand il en garde un, ses textes et sa feuille, comme le disent les sections plus bas. |

Le cadre de `src/shell/` est :

- **Sur un téléphone :** une barre qui nomme le projet. Sur un écran de la navigation, les onglets des écrans où l'on revient toute la journée. Le dernier onglet liste les autres, chacun avec où il en est en une phrase (les domaines cartographiés, les campagnes planifiées, les anomalies ouvertes, les applications, les sources), autant que l'instance le dit.
- **À partir de 720 px :** un menu à gauche de la page, qui se replie sur ses icônes.

### Trois règles pour chaque écran

1. **Un écran ne garde aucun état.** C'est une fonction de ce que l'API a dit et de sa route ; il n'écoute aucun événement.
2. **Chaque état est une adresse.** Un filtre ou une sélection fait partie de l'adresse : chaque état de la console peut donc être lié, et testé en le rendant.
3. **Aucun écran n'appelle le réseau.** L'application seule garde un état (ce que l'API a envoyé, et la façon dont chaque session est lue) et le passe à l'écran qui l'affiche. C'est `src/api/` qui appelle le réseau, avec les types de `@open-qa-stack/domain/sessions`.

### Comment un écran obtient ses données

L'état de la console est un reducer, `src/agent/console-state.ts`. `src/agent/console-sync.ts` le tient en phase avec l'instance, et c'est le seul à appeler `src/api/`.

| Quoi           | Comment c'est lu                                                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le projet      | Lu une fois ; de nouveau seulement tant que l'API n'arrive pas à le décrire.                                                                                                                                                                                                                   |
| Les sessions   | Listées encore et encore pour l'entrée de l'agent. Une liste n'est demandée qu'une fois la précédente répondue et deux secondes écoulées. Aucune n'est demandée tant que l'onglet est caché. Une liste demandée avant l'ouverture d'une session, qui peut ne pas la contenir, est ignorée.         |
| La session qu'ouvre une adresse | Ne dépend pas de cette liste. Elle est lue par son identifiant (`GET /sessions/:id`) à l'arrivée, puis chaque fois que son flux dit qu'elle a changé d'état : quand elle a démarré, et quand elle s'est terminée, pour savoir à quoi elle a abouti. « Session introuvable » ne s'affiche que quand l'API répond `unknown_session`. |
| Ses événements | Viennent de son flux (`GET /sessions/:id/events`).                                                                                                                                                                                                                                             |

**Le flux** d'une session :

- se reconnecte tout seul après toute coupure (un navigateur abandonne pour de bon sur une réponse qui n'est pas un succès) ;
- attend un peu plus longtemps à chaque fois, jusqu'à huit secondes, et demande les événements `?after=` le dernier reçu ;
- se termine, et n'est pas rouvert, sur l'événement qui dit que la session ne continue plus ;
- reste ouvert pour une session qui attend son tour, `queued` : cette session continue, et son fil reprend simplement une fois ses agents démarrés.

Une session qui n'a pas changé garde l'objet que l'état contient déjà, pour que ce qui en est calculé ne soit pas recalculé à chaque liste.

#### L'en-tête d'une session

Une session est titrée par son jour et son heure, son état, et ce qui a été demandé, sur deux lignes au plus. Un résumé suit :

- **Tant que la session continue :** ce que font ses agents maintenant, quand elle s'est ouverte, la phase où elle est et combien d'actions ils ont faites, sous un bandeau tant que son flux est coupé.
- **Une fois terminée :** pourquoi, quand elle s'est arrêtée sans aboutir ; les tests que le harnais a clos ; sa durée ; le travail de ses agents ; et la branche de ses tests, avec un bouton qui copie son nom.

Les deux finissent sur une ligne de l'état de ses phases, les passes du plan à la suite regroupées.

#### La conversation

La conversation se lit ensuite comme un chat : ce qui a été demandé, puis chaque phase sur une ligne qui se déplie, avec son état, ce qui en est sorti en quelques mots, et quand elle s'est déroulée.

Une phase s'ouvre d'elle-même :

- pendant que les agents y travaillent ;
- quand la session s'y est arrêtée ;
- quand elle contient ce que la session a produit ;
- pour le résumé.

Les autres sont repliées. La personne déplie ou replie chacune, par sa clé parmi celles qu'elle a dépliées.

Ce qui est dit s'affiche toujours. En plus :

| Contrôle                   | Adresse          | Effet                                                                          |
| -------------------------- | ---------------- | ------------------------------------------------------------------------------ |
| Interrupteur des verdicts  | `?verdicts=off`  | Cache les verdicts du harnais et des relecteurs, affichés par défaut.          |
| Interrupteur des actions   | `?actions=on`    | Montre les actions des agents.                                                 |
| « Tout déplier »             | `?open=all`      | Ouvre chaque phase.                                                            |
| Le nom d'un agent          | `?agent=planner` | Laisse cet agent seul dans la conversation.                                    |

#### Parler aux agents

Tant qu'une session n'est pas terminée, la personne parle à ses agents depuis une zone de saisie sous le fil, qui reste en bas de la fenêtre.

- Entrée ou son bouton envoie (`POST /sessions/:id/messages`) ; Maj+Entrée passe à la ligne.
- Rien ne s'affiche avant que l'instance ait pris le message. Sa bulle arrive avec le flux, « en attente d’un agent » jusqu'à l'événement qui nomme l'agent qu'il a atteint, puis « remis à … ». Dans un rejeu aussi, la livraison arrive au moment où elle a eu lieu.
- Où en est le message (envoyé, ou refusé et pourquoi) appartient à la session suivie, dans l'état, et s'oublie avec elle. Un message refusé reste dans le champ.
- Un message envoyé à une session qui attend encore son tour est livré quand ses agents démarrent.

Une fois la session terminée, la zone de saisie reste et demande ce que les agents doivent faire ensuite. Son bouton indique « Poursuivre » : ce que la personne envoie reprend la session (`POST /sessions/:id/resumption`) pour un nouveau tour, que son flux raconte sous le verdict du tour précédent, dans le même fil.

Une session arrêtée sans aboutir propose aussi « Reprendre la session », qui la reprend là où elle s'est arrêtée, sans un mot à écrire.

#### Arrêter, mettre en pause, passer

Tant qu'une session continue (elle tourne, ou attend son tour), ses actions proposent de l'arrêter, jamais d'un seul appui :

1. « Arrêter la session » est un lien vers le même écran avec `?stop=ask`, une adresse comme tout autre état de la console. Il ouvre une confirmation en tête de la session.
2. La confirmation dit ce que fait l'arrêt, puis propose la sortie, « Annuler », qui prend le focus à l'ouverture, et le bouton « Arrêter la session », qui seul fait la demande à l'instance (`POST /sessions/:id/interruption`).
3. Tant que la demande est en route, le bouton ne peut pas être pressé de nouveau. Une demande refusée par l'instance est expliquée dessous, dans les formulations de la console, et le bouton redemande.
4. Une fois la demande prise par l'instance, la confirmation se ferme et les actions affichent « arrêt demandé… » à la place du lien, qui prend le focus. Une session qu'un autre processus fait tourner continue jusqu'à ce que ce processus obéisse : la console ne l'affiche « Interrompue » qu'une fois que son flux le dit.

Où en est la demande appartient à la session suivie, dans l'état, et s'oublie avec elle, ou une fois la session terminée : une session reprise ensuite peut être arrêtée de nouveau. Une session terminée n'en propose rien, sinon de la rejouer.

La liste des sessions propose une icône d'arrêt à côté de chaque session qui tourne : un lien vers la même confirmation sur l'écran de cette session, sur téléphone comme sur grand écran.

**Pause.** À côté, « Mettre les agents en pause » les retient avant leur prochaine action, quel que soit le processus qui fait tourner la session (`PUT /sessions/:id/pause`). Ils finissent l'action en cours. Le bouton, pressé, indique « Laisser reprendre les agents » (`DELETE /sessions/:id/pause`) jusqu'à ce que la personne les laisse continuer.

**Passer.** Une étape qu'une personne peut passer (l'exécution des tests que le dépôt a déjà) propose « Passer » à droite de sa ligne pendant qu'elle tourne, quel que soit le processus qui fait tourner la session (`PUT /sessions/:id/skips/reference`). L'étape s'arrête, l'exécution continue sans elle, et le bouton indique « Passage demandé » jusqu'à la fin de l'étape. Le presser ne replie pas la ligne.

#### Erreurs et valeurs inconnues de la console

- Chaque échec de l'API est une `ApiError` avec un `code` : le `code` du problème qu'a répondu l'API, `error` quand elle n'en a donné aucun, ou `unreachable` quand aucune réponse n'est venue.
- La console décide sur ce code seul. Elle formule les codes qu'elle connaît avec ses propres mots (`src/api/problem-text.ts`), montre sinon le `detail` de l'API, et n'affiche « Hors ligne » que pour `unreachable`.
- Une valeur que la console ne connaît pas (un état, une phase, un résultat, un type d'événement) se lit comme une valeur neutre, ou est ignorée. Une version plus récente de l'API ne casse pas une console plus ancienne.
- Un seul prédicat, `hasEnded` de `@open-qa-stack/domain/sessions`, dit si une session ne continue plus, pour la console comme pour la conversation de la ligne de commande. Elle continue tant qu'elle est `queued` ou `running`, et est terminée dans tout autre état, y compris un état que la console ne connaît pas.

### L'entrée de l'agent

`#/agent` demande quoi tester.

- **La demande.** Son bouton attend un mot. Ctrl+Entrée dans le champ, ou Cmd+Entrée, le presse ; Entrée seule passe à la ligne.
- **Le périmètre.** Elle demande ensuite à quoi limiter la session dans le projet, avec des contrôles sous la demande. Un téléphone les replie sous le périmètre résumé en quelques mots, « Modifier » les dépliant. Les contrôles sont :
  - l'environnement, choisi parmi ceux que déclare la configuration quand elle en déclare plusieurs ;
  - les applications ;
  - les domaines de la connaissance (`GET /knowledge/domains`, aucun avant une cartographie) ;
  - les niveaux.

  Chacun prend tout tant que rien n'est coché. Une puce ouvre sa liste dans la page, sous les puces, et dit ce qu'elle prend : tout, les noms cochés, ou combien. La session s'ouvre avec eux (`scope` de `POST /sessions`), et ses faits disent à quoi elle est limitée.
- **Mode interactif.** « Me poser les questions des agents » ouvre la session avec `interactive` : un agent qui hésite pose d'abord la question à la personne, dix minutes au plus, avant que l'arbitre réponde à sa place. Dans le fil, une question d'un agent est une carte à part (qui demande, quoi, et les réponses qu'il propose, en boutons qui en envoient une tant qu'il attend), puis la réponse et qui l'a donnée.
- **Points de départ.** Sous la demande, l'entrée propose de partir de ce que contient le projet, chaque voie omise quand il n'en contient rien :
  - les tests en échec à leur dernière exécution (`GET /tests/verdicts`), à corriger ;
  - les tests écrits par les agents qui attendent une décision (`GET /reviews`), à relire ;
  - les domaines de la cartographie, à couvrir.
- **La liste des sessions.** Chaque session dit ce qui a été demandé, sur deux lignes au plus, à côté de son état, puis ce qu'ont donné ses tests comme le font les exécutions : la barre de leurs verdicts (réussi, ignoré, bloqué, sans verdict, en échec, non exécuté laissé vide), les échecs, les tests bloqués et ceux sans verdict en toutes lettres, et combien ont réussi sur combien.

### La configuration

`#/configuration` contient les réglages d'Open QA Stack lui-même. Les applications testées et la connaissance que lisent les agents ont [leurs propres écrans](#les-applications).

L'écran montre la configuration en vigueur, que l'instance garde sous forme de révisions, dans un formulaire que la personne modifie, puis enregistre. `oqas.json` en est une copie, écrite quand la personne le demande.

- **Ce qui se modifie :**
  - le modèle, choisi dans une liste (le compte GitHub de la machine, un fournisseur par son nom, ou un autre serveur par son adresse), puis testé, et choisi parmi les modèles que propose la connexion ; l'effort, l'attente et la lecture des images sont repliés sous « Avancé » ;
  - l'autonomie ;
  - les niveaux de la pyramide de tests demandés à un plan ;
  - la langue de la console et des agents, et celle des tests ;
  - l'organisation du dépôt de tests ;
  - ce que l'équipe demande à chaque agent : des instructions ajoutées à la fin de son prompt, ou son prompt entier remplacé à partir d'une copie du sien (`GET /configuration/agents`), avec ce que cela risque de casser, les variables qu'il omet et son propre prompt à côté, replié, ouvert quand il a changé depuis.

  Un secret n'est jamais demandé : la configuration nomme la variable qui le contient.
- **Ce qui est en lecture seule :** le JSON du brouillon ; l'historique des révisions, la plus récente en premier, avec l'origine de chacune (le fichier, la console, ou `oqas config export`).
- **La connexion au modèle** est testée par l'instance (`POST /configuration/model-connection`) quand la personne le demande. La carte dit en termes simples ce qu'elle a trouvé et quoi faire en cas d'échec, et propose dans une liste les modèles trouvés. Un test reste valable tant que le modèle est joint de la même façon.
- **Erreurs.** Chaque brouillon est vérifié par l'instance (`POST /configuration/validation`) à mesure qu'il change, par le schéma de `oqas.json` et ses règles : la console ne valide rien elle-même.
  - Chaque erreur se place sous son champ, qu'elle décrit pour un lecteur d'écran, formulée selon sa règle (`src/configuration/configuration-words.ts`). Un champ laissé vide est un champ à remplir, quelle que soit la règle qu'il enfreint.
  - Toutes sont comptées en tête du formulaire, chacune avec son emplacement en toutes lettres, comme « Source pricing › Sert à 1 › Application » (`src/configuration/config-place.ts`).
  - Les erreurs de ce que la personne a modifié s'affichent tout de suite ; les autres, comme celles d'un élément qu'on vient d'ajouter, une fois qu'elle a demandé à enregistrer.
  - Ce que règle un expert est replié sous « Avancé », qui s'ouvre de lui-même sur une erreur d'un de ses champs : l'identifiant d'une application, qui suit son nom tant qu'elle est nouvelle ; les variables qui contiennent les identifiants d'un compte et la chaîne de connexion d'une base, formées à partir de leurs noms ; les commandes que les agents peuvent lancer dans le code (`src/configuration/derived-names.ts`).
- **L'enregistrement** est explicite, par « Enregistrer » (`POST /configuration/revisions`), à partir de la révision dont le brouillon a été lu. Une modification faite à partir d'une révision remplacée depuis par une autre est refusée, et « Annuler les modifications » reprend la révision en vigueur. Un brouillon est conservé tant que l'instance signale une révision plus récente.
- **Les cartes en un coup d'œil :**
  - la carte du modèle demande la connexion, puis le modèle, puis dit d'où vient sa clé, avant le test de la connexion ;
  - les niveaux d'autonomie sont une carte chacun, celui choisi dans la teinte de la marque ;
  - chaque niveau de conception affiche son sens sous son nom ;
  - chaque agent est une ligne qui mène à son panneau, avec ce que l'équipe lui demande.
- **Des cartes courtes.** Chaque réglage montre ce qu'une personne décide (le modèle, le niveau d'autonomie, les niveaux de tests, les langues, le dossier des tests), et replie sous « Avancé » ce que règle un expert (les limites de l'autonomie, les autres dossiers du dépôt).
  - Des puces en tête de l'écran mènent à chaque carte, `?part=model`, `autonomy`, `design`, `languages`, `agents` ou `repository`, qui vient alors en vue.
  - Les cartes vont deux par deux sur un grand écran, chaque titre au-dessus de ce à quoi sert la carte.
  - Le pied du formulaire indique la révision en vigueur, mène à son historique, `?part=history`, qui se déplie alors, et porte « Enregistrer », qui attend une modification.
  - L'historique des révisions, le fichier et le JSON sont repliés en pied d'écran.
- **Le fichier.** L'enregistrement n'écrit aucun fichier. À côté de l'historique, une carte dit si `oqas.json` contient la révision en vigueur, en diffère, ou est absent.
  - « Écrire oqas.json » y écrit la révision en vigueur (`PUT /configuration/file`).
  - « Prendre oqas.json » le prend comme nouvelle révision (`POST /configuration/synchronisation`).

#### Premier usage

Sur une instance qui n'a pas encore de configuration (le fichier est absent et aucune révision n'a été enregistrée), l'écran est « Démarrer un projet » (`src/configuration/first-use.tsx`). Il montre :

1. un accueil, qui nomme le dossier où le projet est écrit et comment en choisir un autre (relancer la console avec `--repository`) ;
2. les applications, ce que les agents peuvent lire, le modèle, avec les cartes du formulaire ;
3. un récapitulatif qui dit si un dépôt git sera créé, d'après `GET /repository`.

« Créer le projet » enregistre la première révision (`POST /configuration/revisions` à partir de `0`), puis les valeurs saisies, puis prépare le dépôt de tests (`POST /repository/preparation`). L'écran mène ensuite à `#/agent`.

#### Les valeurs des variables

Les valeurs des variables (la clé du modèle, une chaîne de connexion, un compte de test) se saisissent à côté de la variable qui les nomme (`SecretField` de `src/configuration/configuration-fields.tsx`), jamais dans le brouillon.

- L'écran les garde à part. « Enregistrer » les envoie une fois enregistrée la configuration qui les nomme, un `PUT /secrets/{name}` chacune, ou seules quand la configuration n'a pas changé.
- Une valeur saisie pour une variable que définit l'environnement de l'instance est omise, puisque l'environnement l'emporte.
- L'écran lit d'où vient chaque valeur avec la configuration (`GET /secrets`). Une valeur enregistrée peut être remplacée, jamais affichée. Une variable que définit l'environnement de l'instance n'est pas demandée.
- Le test de la connexion au modèle envoie la clé saisie et pas encore enregistrée.

#### Son état

L'état de l'écran est un reducer à part, `src/configuration/configuration-state.ts`. `src/configuration/configuration-sync.ts` le tient en phase avec l'instance, en lisant la configuration et ses révisions toutes les deux secondes.

Ses champs sont nommés d'après le JSON Pointer de ce qu'ils contiennent, que le reducer modifie et que nomment les erreurs de l'instance. `src/configuration/use-configuration-editor.ts` tient cet état dans un navigateur, comme `src/app.tsx` le fait pour les sessions, pour `src/configuration/configuration-page.tsx` et les écrans de la connaissance ; les deux y sont mesurés.

### La découverte

`#/discovery` montre ce que la cartographie a trouvé dans la connaissance (`GET /knowledge/mapping`, `GET /knowledge/domains`), relu toutes les quelques secondes.

- **Les domaines.** Chacun montre ce qu'il couvre, et de combien d'applications et de sources il vient ; ses sources se déplient. Un domaine se choisit par sa case ; un domaine choisi est entouré.
- **Au-dessus :**
  - une recherche les restreint à ses mots, `?q=<words>` ;
  - « Tout choisir » choisit ceux affichés, ou les relâche une fois tous choisis ;
  - une ligne dit combien il y a de domaines, à partir de combien de sources lues quand, avec le chemin vers chaque source, dans la connaissance.
- **Avant tout domaine,** chaque source et l'état de sa cartographie s'affichent à la place.
- **Générer des tests.** « Générer les tests » ouvre une session limitée aux domaines choisis (`POST /sessions` avec `scope.domains`), dont la demande les nomme, et la console l'affiche ensuite. Un refus de l'instance se place sous les domaines.
- **Modifier un domaine.** Un domaine se renomme dans un panneau, `?panel=rename:<id>`, ou s'exclut, depuis le menu au pied de sa carte, ou se reprend (`PATCH /knowledge/domains/:id`). Ceux exclus sont mis à part, et ne se choisissent pas.
- **Avant une cartographie,** l'écran dit qu'aucun domaine n'a encore été trouvé, et mène à la connaissance.

`src/discovery/discovery-page.tsx` tient l'écran dans un navigateur, et y est mesuré.

### Les applications

`#/applications` liste les applications de la configuration en vigueur, une carte chacune :

- son nom au-dessus de son identifiant, et ce qu'elle expose ;
- ses environnements, comptés et nommés ;
- combien d'API et de sources elle contient ;
- ses comptes de test (aucun, signalé sur le ton d'un avertissement).

Chaque carte mène à sa page, `#/applications/<id>`. La page montre ce qu'est l'application, la connexion des utilisateurs avec les noms des variables qui contiennent les identifiants des comptes de test, et ses environnements (l'adresse de l'interface, les API nommées, ce que l'exploration peut faire). Elle se modifie, s'enregistre seule comme une révision à part, et est suivie sous l'identifiant avec lequel elle a été enregistrée.

- « Ajouter une application » (`?add=application`) en ajoute une vide à remplir et enregistrer, qui mène ensuite à sa page.
- « Retirer l’application » (`?drop=application`) demande confirmation, enregistre une révision sans elle, et ramène à la liste.
- Une modification non enregistrée est abandonnée dès que la personne va sur une autre page (`src/configuration/use-item-pages.ts`, que partage la connaissance).

`src/applications/applications-page.tsx` tient le brouillon dans un navigateur, et y est mesuré.

### La connaissance

`#/knowledge` montre les sources de connaissance que déclare la configuration en vigueur : celles du projet entier d'abord, puis une carte par application, côte à côte autant que la largeur le permet, avec combien de sources elle contient. Une source rattachée à plusieurs applications est listée sous chacune.

Chaque source montre :

- son type et son identifiant, jamais un secret ;
- l'environnement auquel elle est restreinte ;
- combien de documents l'instance en garde ;
- où en est sa cartographie (`GET /knowledge/mapping`) : en attente, en cours, cartographiée, ou cartographiée en partie.

Une carte au-dessus dit si la cartographie est à jour (la base de connaissance écrite en entier à partir de chaque source cartographiée), à compléter, ou pas encore faite, et quand la connaissance a été regroupée par domaine, à côté du bouton qui recartographie tout.

- **Ajouter.** « Ajouter une connaissance » (`?add=source`) propose chaque type de source, puis la source du type choisi, avec les champs de la configuration. Elle est testée, puis enregistrée seule comme une révision à part, et l'écran y mène.
- **L'écran d'une source.** Chaque source mène à son propre écran, `#/knowledge/<id>`, où elle se modifie, se teste et s'enregistre seule, puis est suivie sous l'identifiant avec lequel elle a été enregistrée.
- **Retirer.** « Retirer la source » (`?drop=source`) demande confirmation, enregistre une révision sans elle, et ramène à la connaissance.
- Une modification non enregistrée est abandonnée dès que la personne va sur un autre écran de la connaissance.

#### Documents stockés

Pour une source déclarée `stored`, son écran liste ses documents par leur nom, chacun avec sa taille et sa date de dépôt :

- **Lire :** le nom d'un document ouvre son texte sous la liste, à `?document=<name>`, une adresse comme tout autre état de la console.
- **Déposer :** un formulaire prend un ou plusieurs fichiers Markdown. La console les vérifie d'abord selon les règles d'un dépôt de `@open-qa-stack/domain/sessions` (leur nombre, leurs noms, leurs formats, leurs tailles) et n'envoie rien qui en enfreigne une. L'instance les vérifie ensuite de nouveau, encodage compris (`POST /knowledge/:source/documents`). Chaque erreur se place sous le champ, qu'elle décrit pour un lecteur d'écran, à côté du fichier concerné. Une fois les fichiers pris par l'instance, le champ se vide et l'écran dit combien ont été déposés.
- **Retirer** ne se fait jamais d'un seul appui : « Retirer » est un lien vers `?remove=<name>`, qui ouvre une confirmation disant que c'est irréversible. Son bouton seul fait la demande à l'instance (`DELETE /knowledge/:source/documents/:name`), et la confirmation se ferme une fois la demande prise.

#### Son état

Le brouillon d'une source est celui de la configuration (`src/configuration/use-configuration-editor.ts`), dont l'écran ne montre que la source, pour que rien d'autre de la configuration ne change avec elle.

L'état des écrans est un reducer à part, `src/knowledge/knowledge-state.ts`. `src/knowledge/knowledge-sync.ts` le tient en phase avec l'instance, en lisant la configuration en vigueur et les documents de ses sources stockées toutes les deux secondes. `src/knowledge/knowledge-page.tsx` tient cet état dans un navigateur, et y est mesuré.

### Les anomalies

`#/defects` liste les anomalies signalées à partir de tests en échec, gardées par l'instance (`GET /defects`), relues toutes les quelques secondes. L'écran a trois vues, chacune avec son nombre :

| Vue                                                                  | Adresse            |
| -------------------------------------------------------------------- | ------------------ |
| Celles à traiter                                                     | (par défaut)       |
| Celles corrigées dont le test est à rejouer                          | `?view=to_replay`  |
| Celles closes, ou dont le test a réussi depuis leur correction       | `?view=closed`     |

Chaque ligne donne sa référence, son titre, sa sévérité, où elle en est, son test (un lien vers sa fiche) et quand elle a été signalée, avec ce qu'on peut en faire : la marquer corrigée, la clore, la rouvrir (`PATCH /defects/<id>`). Un changement refusé par l'instance dit pourquoi.

Sans anomalie à traiter, l'écran dit combien de tests ont échoué à leur dernière exécution, d'après la dernière exécution (`GET /tests/verdicts`, `GET /executions?limit=1`), et y mène dans la liste des tests.

**Signaler une anomalie.** Une anomalie se signale depuis la fiche d'un test dont la dernière exécution a échoué. « Signaler l’anomalie » ouvre un panneau, `?panel=report`, dont la console rédige le titre et la description à partir de l'échec (l'étape, l'erreur, l'attendu et l'obtenu, l'exécution) pour que la personne les modifie, avec une sévérité de S1 à S4 (`POST /defects`). Une fois l'anomalie gardée, la console affiche les anomalies.

`src/defects/defects-page.tsx` tient l'écran dans un navigateur, et y est mesuré.

### La mémoire

`#/memory` liste ce que les agents gardent en tête avant chaque tâche (`GET /memory`) :

- les consignes que leur ont données les personnes du projet ;
- les corrections gardées comme consignes ;
- les scénarios refusés ;
- ce que les agents ont noté eux-mêmes en travaillant.

**Restreindre la liste :**

| Quoi                                                                     | Adresse                                                    |
| ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Deux vues : celles qui s'appliquent, et celles mises de côté             | `?view=inactive` pour celles mises de côté                 |
| Un type choisi dans une liste                                            | `?type=instruction`, `correction`, `refusal` ou `inferred` |
| Les lignes dont le texte contient les mots saisis dans « Chercher »      | `?q=`                                                      |
| Toutes les lignes (une vue montre ses dix premières, puis les autres sur demande) | `?shown=all`                                      |

Chaque ligne est une carte : son type et où elle s'applique (l'application à laquelle elle est limitée ou le projet entier, et le travail qu'elle concerne, ou le domaine et le genre sous lesquels un agent l'a classée), ce qu'elle dit, puis quand elle a été écrite, par un agent ou non.

**La modifier :**

- « Ajouter une consigne » ouvre un panneau, `?panel=add`, qui donne une consigne aux agents (`POST /memory`).
- « Ajuster » ouvre le panneau d'une ligne, `?panel=<id>`, qui la reformule, change son périmètre et son travail, et la met de côté ou la reprend (`PATCH /memory/<id>`). Pour ce qu'un agent a noté, seulement son texte et le fait qu'elle s'applique.
- Rien n'est supprimé.

**Depuis d'autres écrans :**

- « Demander une correction » garde ce qui est demandé comme consigne pour la conception des tests de l'application du test quand « Mémoriser comme consigne » reste coché.
- « Écarter » garde un refus (ne plus proposer le scénario, avec la raison) quand « Ne plus proposer ce scénario » est coché.

`src/memory/memory-page.tsx` tient l'écran dans un navigateur, et y est mesuré.

### La relecture

`#/review` liste les tests écrits par les agents sur lesquels une personne doit décider (`GET /reviews`), relus toutes les quelques secondes.

**Vues et filtres.** Trois vues, chacune avec son nombre de tests :

| Vue                                         | Adresse            |
| ------------------------------------------- | ------------------ |
| Les nouveaux tests à relire                 | (par défaut)       |
| Les mises à jour de tests que proposent les agents | `?view=updates` |
| Les tests écartés                           | `?view=set_aside`  |

Les tests d'une vue se restreignent à un domaine, `?domain=<id>`, gardé d'une vue à l'autre.

**La liste.** Chaque test est numéroté, avec son domaine et son niveau, et coché quand sa dernière exécution a réussi et qu'un agent l'a relu.

**La fiche.** Le test affiché, `?id=<id>`, est sur sa fiche (`GET /reviews/<id>`) :

- le fait que les agents l'ont écrit, son statut sauf s'il est à relire, s'il compare un écran, comment il s'est exécuté et s'il a été relu ;
- son titre au-dessus d'une ligne de faits : son niveau, son domaine et sa fonctionnalité, son application ;
- pourquoi les agents l'ont écrit, avec la consigne et les sources ;
- ce qu'il vérifie, une carte par étape avec ce qu'elle attend ;
- ce que les agents qui l'ont relu ont dit de sa cohérence et de son code ;
- le code qu'il ajoute, fichier par fichier, chacun avec son nombre de lignes ajoutées, replié sur son code ;
- combien de fois il s'est exécuté, et pourquoi il en est là.

Un test écarté dit pourquoi.

**Touches.** J passe au test suivant, K au précédent, C demande une correction et E l'écarte, mais pas quand un champ a le focus. Chaque bouton indique sa touche.

**Sur un téléphone,** la liste laisse place à la fiche seule, avec sa position dans la liste et des liens vers les tests d'avant et d'après.

**Décider :**

- « Valider et passer au suivant », ou V, valide le test affiché (`PUT /reviews/<id>/decision`) : il entre dans la branche de travail du dépôt de tests, commité là, et l'écran dit où.
- « Écarter » ouvre un panneau, `?panel=set-aside`, qui demande pourquoi (déjà couvert, avec le test qui le couvre ; hors périmètre ; un mauvais oracle ; pas au bon niveau) et une note.
- Une fois une décision gardée, la file est relue et le test suivant affiché. Une décision refusée par l'instance dit pourquoi, sur la fiche.

**Vues vides.** Une vue qui ne liste rien dit que tout est relu, avec une session à lancer, qu'aucune mise à jour n'est encore venue, ou que rien n'est écarté. Une vue restreinte à un domaine sans test le dit, avec les filtres à effacer.

`src/review/review-page.tsx` tient l'écran dans un navigateur, et y est mesuré.

### Les tests

`#/tests` liste les tests du dépôt de tests, tels que sont leurs fichiers maintenant (`GET /tests`), application par application.

- Chaque application est un groupe qui se replie sous son nom, ouvert quand il contient un échec ou vient en premier. Un test qui traverse plusieurs applications est rangé sous la première qu'il nomme.
- Chaque test montre ce qu'il a donné à sa dernière exécution (`GET /tests/verdicts`), son titre, son domaine et sa fonctionnalité, son niveau, s'il compare un écran, et son nombre d'étapes.
- Un test en échec s'affiche dans la teinte de l'échec, et chaque application dit combien de ses tests ont échoué.

**Filtres,** que l'adresse garde, une adresse comme tout autre état de la console :

| Restreindre à                                                    | Adresse                   |
| ---------------------------------------------------------------- | ------------------------- |
| Ce qu'ils ont donné en dernier : ceux en échec, ou ceux réussis, instables ou non | `?outcome=failed\|passed` |
| Un niveau de la pyramide, chacun avec son nombre de tests (un téléphone le choisit dans un panneau, `?panel=levels`) | `?level=<level>` |
| Les mots d'une recherche dans leurs titres, chemins et tags      | `?q=<words>`              |

Son action, « Rejouer les N échecs », relance les fichiers des tests en échec (`POST /launches`).

L'état de l'écran est un reducer à part, `src/tests/tests-state.ts`. `src/tests/tests-sync.ts` le tient en phase avec l'instance, en listant les tests toutes les cinq secondes et en gardant ceux listés en dernier tant que l'instance ne répond pas. `src/tests/tests-page.tsx` tient cet état dans un navigateur, et y est mesuré.

#### La fiche d'un test

Chaque test mène à sa fiche, `#/tests/view?path=<path>`.

**Ce qu'est le test :**

- son titre, qu'un crayon à côté modifie ;
- son chemin, son niveau, son domaine et sa fonctionnalité et ses applications sur une ligne ;
- ses étapes telles que son fichier les écrit, chacune avec un crayon qui la modifie, celle où a échoué sa dernière exécution marquée de l'attendu et de l'obtenu.

**Ce qu'il a donné récemment** (`GET /tests/executions`) :

- son dernier verdict et quand ;
- combien de ses dix dernières exécutions ont réussi, avec un point pour chacune, la plus ancienne à gauche ;
- le chemin vers son dernier résultat.

**Ses versions** (`GET /tests/versions`), la plus récente en premier, chacune avec la date de sa première exécution, le nombre d'exécutions qui l'ont fait tourner, et le commit où elle a été commitée à sa première exécution, ou le fait qu'elle ne l'a jamais été (une version qu'une conception a fait tourner avant de la commiter).

**Ses exécutions,** la plus récente en premier, chacune avec son verdict, son origine, la version du test et le commit sur lequel elle a tourné (indiqué non commité quand le test en différait), et sa durée, menant à ce que le test y a donné.

**Un test dont la dernière exécution a échoué** s'ouvre plutôt sur cet échec, dans sa teinte :

- l'étape où il a échoué, quand, combien de temps il a pris, ce qui l'a lancé, où et à quelle version, et le chemin vers ce résultat ;
- l'attendu et l'obtenu de son assertion, côte à côte ;
- quoi faire : lire d'abord son résultat, puis demander à l'agent, dont l'entrée s'ouvre avec la demande rédigée, `#/agent?request=<text>`, pour que la personne l'envoie, ou signaler une anomalie ;
- sa place parmi les tests en échec à leur dernière exécution, dans l'ordre de la liste, avec les chemins vers le précédent et le suivant.

**À côté,** les tests du dépôt s'affichent par domaine : tous ou, `&tree=failing`, ceux dont la dernière exécution a échoué (`GET /tests/verdicts`).

Un test qui n'est plus dans le dépôt le dit, et liste quand même ses exécutions.

**Le relancer.** Son action, « Relancer ce test », relance son fichier tel quel, sans agent (`POST /launches`), sur l'environnement choisi quand la configuration en déclare plusieurs. La fiche suit le lancement, dit quand il a tourné, et relit ses exécutions une fois terminé.

Une exécution lancée ainsi, ou pour une campagne, l'indique sur son écran, qui mène à la campagne. Dans le tableau des exécutions, une exécution lancée pour une campagne porte le nom de celle-ci, et y mène.

### Les blocs

Un bloc est une action métier que composent les tests. `#/blocks` liste les blocs du dépôt de tests, que les agents cherchent avant d'en écrire un (`GET /blocks`), relus toutes les quelques secondes.

- **Vues et recherche,** gardées dans l'adresse : une vue par application, `?app=<application>`, chacune avec son nombre ; et une recherche, `&q=<words>`, qui cherche dans le titre, le nom, l'application et ce qu'un bloc prend et rend.
- **Chaque ligne** donne le titre et le nom du bloc, son application, ce qu'il prend et rend, `(type) → string`, combien de tests et de parcours l'utilisent, et comment il s'est terminé en dernier.
- **Un bloc s'ouvre dans un panneau,** `&file=<path>&block=<name>` :
  - où il est écrit, et son identifiant, `@oqas-id` ;
  - ce que dit son commentaire de documentation ;
  - ses entrées et sa sortie, et comment un test l'appelle ;
  - les tests (chacun un lien vers sa fiche) et les parcours qui l'utilisent, les trois premiers puis les autres repliés ;
  - combien d'entre eux une modification du bloc fait rejouer.
- **Ce que le catalogue met à part** est listé sous le tableau : une fonction qui ne rend pas son étape, deux blocs d'un même titre ou d'un même identifiant, un fichier qui importe des tests ou ne peut pas être lu.
- **Ajouter.** « Nouveau bloc » mène à l'entrée de l'agent. Un enregistrement devient aussi un bloc, depuis le navigateur.

`src/blocks/blocks-page.tsx` tient l'écran dans un navigateur, et y est mesuré.

### Les parcours

Un parcours est un test qui traverse plusieurs applications en enchaînant des blocs. Le panneau d'un bloc mène à chaque parcours qui l'utilise, sur son écran, `#/blocks/journey?path=<path>` (`GET /blocks/journey`). L'écran montre :

- les blocs qu'il enchaîne, comme son code les appelle, chacun avec ce qu'il reçoit et ce qu'il rend, les relais qu'il vérifie entre applications, et comment chacun s'est terminé à son dernier passage ;
- ce qu'il transmet d'un bloc à l'autre ;
- les applications qu'il traverse, avec leur adresse sur l'environnement affiché et si elle répond (`POST /configuration/address-check`). Une application qui ne répond pas marque le parcours bloqué plutôt qu'en échec.

Ses actions :

- « Exécuter » le relance (`POST /launches`).
- « Demander à l’agent » ouvre l'entrée de l'agent avec une demande à son sujet.
- Rien de la chaîne ne se modifie ici. « Ajouter un bloc », `?panel=add`, ouvre un panneau où la personne choisit un bloc du catalogue (`GET /blocks`), où il se place, d'où vient chacune de ses entrées (ce que rend un bloc précédent, ou les données du test) et quoi vérifier après lui. Cela ouvre une session qui demande aux agents de modifier le parcours (`POST /sessions`), dont la modification attend dans la relecture, et la console affiche cette session.

`src/journeys/journey-page.tsx` et `src/journeys/journey-addition-panel.tsx` le tiennent dans un navigateur, et y sont mesurés.

### Les exécutions

Une exécution est un passage d'un ensemble de tests. `#/executions` montre les exécutions que garde l'instance, une page à la fois (`GET /executions`), la plus récente en premier, une carte chacune :

- si un test a échoué, et quand elle a tourné, menant à l'exécution ;
- d'où elle vient : la demande de la session qui l'a lancée, menant à la session, ou sa campagne ;
- l'environnement sur lequel elle a tourné, quand l'instance l'a gardé ;
- combien de tests elle a exécutés et leur durée totale ;
- une barre de ce qu'ils ont donné avec combien ont réussi et échoué, à droite de la carte à partir d'un grand écran et dessous sur un téléphone.

Son pied mène à ses échecs, quand un test a échoué, et à chacun de ses tests.

**Filtres :**

| Restreindre à                                         | Adresse                            |
| ----------------------------------------------------- | ---------------------------------- |
| Celles où un test a échoué, ou aucun                  | `?outcome=failing\|passing`        |
| Celles d'une origine                                  | `?origin=design\|manual\|campaign` |
| Celles d'une campagne                                 | `?campaign=<id>`                   |
| Celles du dernier jour, des sept ou des trente derniers jours, comptés à rebours depuis chaque lecture | `?period=day\|week\|month` |

En choisir un ouvre la première page. Une dernière liste choisit combien en contient une page, `?size=25|50|100`.

**Le lancement en cours** s'affiche au-dessus, sur la première page, sauf si elles sont restreintes à ce qu'il n'est pas ou par ce qu'ont donné leurs tests. Il mène à `#/executions/running`, qui dit où il en est et chaque test qu'il a terminé (`GET /launches`), puis ouvre l'exécution qu'il a gardée. Les tests qu'exécute une session s'affichent une fois que la session a gardé leur exécution.

**Pagination.** Une page reprend après la dernière exécution de la précédente, `?before=<id>`, et dit lesquelles elle montre, comme « 1–25 sur 132 ». L'adresse garde le filtre et la page.

**Dates.** Une date s'écrit à la minute, son mois abrégé, comme « 19 Nov 2026, 02:16 », sur chaque écran de la console.

#### Une exécution

`#/executions/view?id=<id>` est l'écran d'une exécution (`GET /executions/<id>`) :

- les chiffres de ses tests : réussis, en échec, ignorés, corrigés, et leur durée ;
- la session qui l'a lancée et la version sur laquelle elle a tourné ;
- ses tests en un tableau par application, les échecs en premier : le verdict, ce qui a changé depuis leur exécution précédente (un nouvel échec, un échec déjà là, un test corrigé), le titre, le domaine tel que le dépôt le dit maintenant (`GET /tests`), et la durée.

Une recherche les restreint, `&q=<words>`. L'écran s'ouvre sur ceux à regarder, les échecs et les tests corrigés, ou sur tous les tests quand il n'y en a pas. Les autres sont à une vue de distance, `&view=all|new_failures|fixed|flaky`, chacune avec son nombre.

Son action, « Relancer les N échecs », relance les fichiers des tests en échec (`POST /launches`), en entier, et mène à l'exécution que le lancement a gardée. Une exécution lancée pour une campagne laisse cela à la campagne.

#### Le résultat d'un test

`#/executions/result?id=<id>&path=<path>` est ce qu'un test a donné dans une exécution, lu en étapes à partir du passage de cette exécution (`GET /tests/reading?execution=<id>`), comme une personne le vérifie.

**Son en-tête** est une carte dans la teinte de son issue :

- l'étape où il a échoué et sur combien ;
- l'attendu et l'obtenu de son assertion en échec, côte à côte, quand son message dit les deux ;
- ce que l'analyste a lu d'un échec, marqué comme venant d'un agent (`GET /tests/executions` le garde avec le résultat) ;
- ses actions : la première ouvre la trace, quand le passage en a gardé une ; la suivante garde le passage comme enregistrement (`POST /tests/recording`) et l'ouvre, `#/browser?recording=<id>`, pour le rejouer, demander aux agents à partir de lui ou en faire un bloc ; et un échec propose de signaler une anomalie, sur la fiche du test (`?panel=report`).

**Ses étapes** suivent, chacune avec son état, sa durée et, pour celle qui a échoué, l'attendu et l'obtenu.

**La page à l'une d'elles** (`GET /tests/capture`), qui s'ouvre en entier dans un onglet à part :

1. l'étape que nomme l'adresse, `&step=<number>` ;
2. sinon celle qui a échoué, qui montre la page que le runner a capturée à l'échec quand le test n'en a joint aucune ;
3. sinon la dernière capturée.

Les détails techniques sont repliés. Son fil d'Ariane ramène à l'exécution, et un lien mène à la fiche du test. Une exécution dont le rapport a disparu le dit.

#### La trace

`#/executions/trace?id=<id>&path=<path>` est la trace que le passage de cette exécution a gardée du test. L'écran du résultat y mène quand le passage en a gardé une (`GET /tests/reading` l'indique avec `traced`).

- Elle prend toute la fenêtre, sans la navigation. Une barre ramène au résultat, et nomme le test, son exécution et l'étape où il a échoué.
- **À partir d'une tablette,** le trace viewer de Playwright, que l'instance sert à côté de la console à `/trace-viewer/`, ouvert sur `GET /tests/trace`, remplit le reste tel quel. À côté se tient le contexte du test (l'attendu et l'obtenu, ses étapes, le signalement d'une anomalie), que la barre cache et réaffiche (`&context=hidden`). La barre ouvre aussi le viewer dans un onglet à part.
- **Un téléphone** n'a pas de viewer, dont les panneaux ne tiennent pas dans sa largeur. Il est ramené au résultat, et peut copier le lien de la trace, pour l'ouvrir sur un ordinateur, ou ouvrir le viewer quand même.
- Un passage qui n'a gardé aucune trace le dit.

#### Les campagnes

Une campagne est un ensemble planifié de tests exécutés sur un environnement. `#/campaigns` liste les campagnes, la plus récemment planifiée en premier, chacune avec la barre des verdicts de ses tests et combien ont tourné.

**En planifier une.** À côté de la liste, un formulaire en planifie une : un nom et un environnement que déclare la configuration, et, replié, ce qu'on peut en dire : son objectif, la version qu'elle teste, ses premier et dernier jours, et qui en a la charge.

**Avant la première campagne,** les étapes d'une campagne prennent la place de la liste : un nom et un environnement ; le choix de ses tests parmi ceux du dépôt (`GET /tests`), comptés ; puis figés et lancés, chaque lancement gardant ce qu'a donné chaque test.

La version s'affiche à côté de l'environnement de la campagne et de ses exécutions.

**Choisir ses tests.** Une campagne planifiée s'ouvre sur le choix de ses tests (`PUT /campaigns/:id/tests`) :

- les tests du dépôt, restreints par des mots de leur titre ou chemin, le niveau, le domaine, l'application et le tag, ou à ceux choisis ;
- chacun coché un par un, ou ceux affichés d'un coup ;
- le choix gardé quand la personne a fini, et la campagne figée seulement une fois son choix gardé.

**Une campagne,** `#/campaigns/view?id=<id>` :

- sa vie en étapes ;
- si elle réussit une fois qu'elle n'est plus planifiée (chaque test a réussi, d'emblée ou à une reprise), ce que la liste dit aussi ;
- son environnement ;
- où elle en est : combien de ses tests ont tourné, la barre de leurs verdicts et un badge chacun ;
- ses tests, les échecs en premier, chacun avec son verdict dans la dernière exécution de la campagne qui l'a fait tourner, qui mène à son résultat, ou « non joué ».

Pendant que ses tests tournent, elle suit le lancement toutes les secondes et demie : combien de tests le runner a terminés sur combien, et le verdict de chaque test dès qu'il est terminé.

**Ses gestes** suivent son état :

1. figer ses tests tant qu'elle est planifiée ;
2. les lancer une fois qu'elle est prête ;
3. puis relancer ses échecs, les tests non exécutés, ou tous ;
4. la clore, ce qui demande confirmation.

L'écran dit pourquoi l'instance a refusé un geste.

#### Lancements programmés

Sous les campagnes, « Lancements planifiés » liste les lancements qui tournent tout seuls (`GET /schedules`), le plus récemment créé en premier. La liste est relue au rythme de la console et après chaque geste. Chacun dit :

- quand il tourne : chaque jour, ou un jour de la semaine, à une heure ;
- ce qu'il lance (tous les tests, ou une campagne) et l'environnement de ses tests ;
- quand il lance ensuite, ou qu'il est en pause ;
- ce sur quoi il n'a rien lancé, et pourquoi ;
- sa dernière exécution, avec ses échecs sur ses tests, qui y mène.

Une programmation se met en pause, reprend et se retire depuis sa ligne (`POST /schedules/:id/pause`, `POST /schedules/:id/resumption`, `DELETE /schedules/:id`). Les exécutions qu'elle a lancées restent.

Une autre se planifie dans un panneau, `?panel=schedule` : son nom, son heure et son jour, ce qu'elle lance et l'environnement des tests (`POST /schedules`). Une programmation refusée par l'instance dit pourquoi, et le panneau se ferme sur la liste qui la contient une fois qu'elle est prise.

`src/campaigns/schedules-page.tsx` la tient dans un navigateur, et y est mesuré.

#### Comment ces écrans se rafraîchissent

Chacun de ces écrans interroge de nouveau l'instance toutes les cinq secondes tant qu'il est affiché, par `usePolled` de `src/api/use-polled.ts`, et garde la réponse qu'il avait tant que l'instance ne répond pas. Les pages qui tiennent cet état dans un navigateur, `src/tests/test-page.tsx`, `src/tests/use-relaunch.ts` et les `*-page.tsx` de `src/executions/`, y sont mesurées.

### L'écran des agents

Tant qu'une session continue, « Voir le navigateur » ouvre le panneau `?screen=on` par-dessus son fil. Vous y regardez la page que pilote chaque agent, en direct :

- rrweb reconstruit la page à mesure que l'instance l'enregistre (`GET /sessions/:id/screen`), dans un cadre où aucun script de la page ne tourne, mise à l'échelle de sa largeur ;
- il montre la page de l'application sur laquelle les agents ont agi en dernier, son nom au-dessus ;
- le fil et la zone de saisie restent à portée derrière ;
- le panneau dit quand le flux est coupé et reprend tout seul, et quand le passage est terminé.

« Commenter une zone » fait que le clic suivant sur la page désigne son élément plutôt que de l'atteindre (`POST /sessions/:id/screen/designation`). L'élément est nommé par son locator, et ce que la personne en écrit est envoyé aux agents comme message, avec le locator et la page.

`src/agent/agent-view.tsx` et `src/agent/agent-screen.tsx` le tiennent dans un navigateur, et y sont mesurés.

### Le navigateur

`#/browser` ouvre un navigateur de l'instance sur l'interface d'une application, dans un de ses environnements dont l'adresse est déclarée (`POST /browsers`). Il liste les navigateurs ouverts, à reprendre, et les enregistrements gardés, chacun avec ses étapes et sa trace Playwright, qui s'ouvre dans le trace viewer.

#### La page en direct

`#/browser?id=<id>` montre la page en direct. rrweb la reconstruit à mesure que l'instance l'enregistre (`GET /browsers/:id/events`), dans un cadre où aucun script de la page ne tourne, mise à l'échelle de la largeur de l'écran.

- **Gestes.** Ce que la personne y fait (un clic, un choix dans une liste, un texte saisi, une touche, un défilement, un formulaire envoyé) est capturé (`src/browser/gesture-capture.ts`) et envoyé comme geste, l'un après l'autre (`POST /browsers/:id/gestures`).
- **La barre au-dessus** revient en arrière, avance, recharge, ouvre une adresse, et remplit un champ avec un identifiant d'un compte de test, que la console nomme et que l'instance saisit.
- **Demander aux agents.** « Demander aux agents » fait que le clic suivant désigne un élément, ou prend la page entière, et ouvre le panneau `?panel=ask`. Ce que la personne y écrit ouvre une session demandée depuis le navigateur (`POST /sessions` avec `browser`) : on montre aux agents la page, l'élément et ce que la page affiche, et la personne suit la session.
- **Interdire.** « Interdire aux agents » fait que le clic suivant désigne un élément plutôt que d'agir dessus (`POST /browsers/:id/designation`), et ouvre le panneau `?panel=forbidden`. Il interdit aux agents cet élément, sur les pages d'un chemin ou sur toutes les pages, ou les pages d'un chemin entières, dans tous les environnements ou un seul. Chaque modification est une révision de la configuration, `applications[].forbidden`, faite à partir de celle en vigueur.

#### Enregistrer

1. « Enregistrer » démarre un enregistrement (`POST /browsers/:id/recording`). Ses étapes arrivent avec les événements du navigateur, chacune avec son code.
2. Pendant qu'il tourne, « Vérifier une valeur » fait que le clic suivant désigne un élément dont l'enregistrement attend la valeur ou le texte (le geste `expect`).
3. L'arrêter (`DELETE /browsers/:id/recording`) mène à l'enregistrement, `#/browser?recording=<id>`.

#### Un enregistrement

Sur l'écran d'un enregistrement :

- « Demander aux agents » ouvre une session dans son environnement avec ce que la personne écrit, sur la navigation entière ou une de ses étapes (`POST /sessions` avec `recording`, et `step`). Les agents partent de la navigation, comme préambule des tests et comme contexte.
- Chaque étape peut être marquée (une valeur à faire varier, ou un secret) et retirée (`DELETE /recordings/:id/steps/:number`).
- « Faire un bloc » en fait un bloc sous le titre que la personne écrit (`POST /recordings/:id/block`), écrit dans le dépôt de tests et commité, et dit où.
- « Rejouer » ouvre un navigateur sur son application et son environnement, `#/browser?id=<id>&replay=<recording>`, qui le rejoue une fois affiché (`POST /browsers/:id/replay`). Il dit où il s'est arrêté et pourquoi, avec un lien de retour vers l'enregistrement, `&step=<number>&stopped=<why>`, dont le formulaire demande aux agents un test qui reproduit la navigation, au sujet de cette étape. Une anomalie se signale à partir d'un test en échec, comme toujours. L'adresse oublie ensuite le rejeu, pour que la recharger ne rejoue rien.

`src/browser/browser-page.tsx`, `src/browser/live-page.tsx`, `src/browser/live-view.tsx` et `src/browser/use-forbidden.ts` tiennent les écrans dans un navigateur, et y sont mesurés.

### Les autres entrées, sur téléphone

Sur un téléphone, les onglets gardent les écrans où l'on revient toute la journée : l'agent, les tests à relire, les tests et les exécutions. Le dernier, « Plus », ouvre `#/more` : chaque autre entrée de la navigation sous l'intitulé de son groupe, une ligne chacune.

Chaque ligne dit où elle en est en une phrase (les domaines cartographiés, les campagnes planifiées, les anomalies ouvertes, les applications, les sources), chacune lue dans sa propre réponse (`GET /knowledge/domains`, `GET /campaigns`, `GET /defects`, `GET /configuration`). Ce que l'instance ne peut pas dire laisse seulement son entrée sans phrase.

`src/shell/more-page.tsx` le tient dans un navigateur, et y est mesuré.

### La palette et les raccourcis

**La palette.** Ctrl+K, ou Cmd+K, ouvre la palette par-dessus n'importe quel écran, `?find=open`, son champ ayant le focus.

- Elle liste les écrans dont le nom contient les mots saisis, tous les écrans tant que rien n'est saisi, et, en premier, les mots comme demande aux agents.
- Entrée les cherche, l'adresse les gardant, `&words=<words>`. Entrée de nouveau sur les mêmes mots ouvre l'entrée de l'agent avec eux comme demande.
- Échap la ferme.

**L'aide.** `?` ouvre l'aide des raccourcis, `?keys=open`, qui liste :

| Où                           | Touches                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| Chaque écran                 | Celles de chaque écran                                                                                |
| L'agent                      | Celles de l'agent                                                                                     |
| La relecture                 | J et K pour le test suivant et le précédent, V pour valider, C pour demander une correction, E pour écarter |
| Un test                      | R pour le relancer                                                                                    |
| Le résultat d'une exécution  | Les flèches pour l'étape d'avant et d'après                                                           |

`src/shell/palette-form.tsx` tient la palette dans un navigateur, et y est mesuré.

### Langues

La console parle la langue que nomme la configuration en vigueur, `language` de `oqas.json`, l'anglais par défaut.

- Elle la lit auprès de l'instance (`GET /configuration`) à l'ouverture, et de nouveau une fois une modification de la configuration enregistrée, puis bascule tous les écrans d'un coup.
- Tant qu'elle ne l'a pas lue, et tant que l'instance n'a pas encore de configuration, elle parle la langue du navigateur quand elle en a les textes, l'anglais sinon. « Commencer » enregistre cette langue dans la première configuration.
- Il n'y a pas d'autre réglage : un seul endroit décide, pour la console, la conversation de la ligne de commande et les agents.

**Où vivent les textes.** Ses textes sont ceux d'[i18next](https://www.i18next.com), avec [react-i18next](https://react.i18next.com), dans un fichier JSON par langue sous `src/i18n/`, avec les mêmes clés dans chacun, ce que vérifie un test. Les clés de `en.json` typent chaque appel.

- Un nombre s'écrit au singulier ou au pluriel selon les règles de sa langue, une durée et une date avec `Intl`.
- Ce qu'ont écrit les agents et le harnais s'affiche tel qu'ils l'ont écrit, sauf les phrases du harnais dont la console connaît la forme, qu'elle redit avec ses mots. Le refus d'une variable non définie là où tourne l'instance en fait partie.
- Les tests de la console la lisent en français, ce que `test/in-french.ts` règle avant chaque fichier. `test/i18n/` la lit aussi en anglais, comme un test de mise en page dans un navigateur.

## Styles et design tokens

Les feuilles de style sont écrites d'abord pour un téléphone. Les règles d'une feuille mettent en page un écran étroit ; un écran plus large ne fait qu'y ajouter, dans des blocs `@media (min-width: …)`. Aucune feuille ne contient de requête `max-width`. Il y a deux largeurs :

| À partir de | Ce qu'elle ajoute |
| ----------- | ----------------- |
| 720 px      | Une tablette : la navigation en menu à gauche de la page, sous la marque de la console et avec le projet, chaque entrée avec le nombre de choses qui l'attendent — les tests à relire, ceux en échec à leur dernière exécution (`GET /reviews`, `GET /tests/verdicts`) —, qu'un bouton à côté de la marque replie sur ses icônes et déplie — le navigateur s'en souvient pour la visite suivante ; le fil d'Ariane d'une page sous une autre à la place du retour — un écran de la navigation s'ouvre sur son titre — ; le titre et ce à quoi sert la page à gauche, ses actions à droite des deux ; des gouttières plus larges, le rôle d'un agent à côté de son nom, l'état d'une session à côté de ses faits. |
| 1100 px     | Un ordinateur : ce qu'un agent avait sous les yeux en tiroir à droite ; des contrôles plus bas, qu'on pointe plutôt qu'on ne presse. |

En dessous de 1100 px, tout ce qui se presse fait au moins 44 px de haut et de large, et un champ s'écrit en 16 px, pour qu'un téléphone ne zoome pas dessus. Ce qui bouge ne le fait que sous `prefers-reduced-motion: no-preference`.

### Le fil d'une session

Une session, c'est son fil seul, sur une colonne qui commence là où commence le titre de la page.

- **Ce que la personne a demandé** est sa bulle, ses mots seuls. Ce qu'on a montré aux agents avec (la page d'un navigateur, ou une navigation enregistrée) est replié dessous, « Contexte transmis aux agents », une étiquette encadrée qui le déplie.
- **Ce sur quoi travaille la session** ouvre son fil, dès que sa configuration est résolue, dans une carte que garde chaque filtre : les niveaux de la pyramide de tests demandés, seuls conçus, les applications et l'environnement, avec la clé de la configuration qui règle les niveaux.
- **Le nom d'un agent,** dans le fil, suit cet agent (`?agent=planner`) : le fil ne montre alors que lui.
- **Les filtres du fil :**

  | Filtre           | Garde                                                                                                       |
  | ---------------- | ----------------------------------------------------------------------------------------------------------- |
  | `?show=talk`     | Ce qui est dit, notes du harnais comprises.                                                                 |
  | `?show=actions`  | Ce qui est fait.                                                                                            |
  | `?show=verdicts` | Les verdicts, du harnais comme des relecteurs, avec les plans qu'il a acceptés et les verdicts des tests.    |

#### Le regard d'une action

Ce qu'un agent avait sous les yeux quand il a agi s'ouvre à la demande, depuis l'œil de cette action, qui la nomme dans l'adresse (`?look=6`).

- C'est un panneau qui couvre l'écran en dessous de 1100 px, et un tiroir à droite à partir de là, auquel le fil fait de la place.
- Le panneau est titré par ce qu'il montre : « Page consultée », sous l'application et l'adresse de la page, ou « Fichier de test », sous son chemin. Le fichier d'un test peut s'ouvrir dès que l'agent le passe à un outil, pendant que le test tourne.
- Son lien « Fermer », la touche Échap et le retour du navigateur le ferment. Le focus va à son titre à l'ouverture, et revient à l'œil à la fermeture.
- Une adresse dont le `look` ne nomme aucune action qui a regardé quelque chose n'ouvre rien.

**La ligne d'un passage** nomme le test, dit comment il s'est terminé et où est le fichier. Elle se déplie sur place sur le verdict de chaque test exécuté, ce que l'outil a répondu quand le passage n'a pas réussi, et le code.

**Le code d'un test,** dans le panneau comme dans la ligne d'un passage, est coloré par [Shiki](https://shiki.style) avec la grammaire de TypeScript et son moteur d'expressions régulières en JavaScript. Les couleurs de son thème sont des variables de la feuille (`.code` dans `src/ui/ui.css`), pour qu'il prenne les couleurs de la console. Shiki et la grammaire se chargent à part, la première fois qu'un code est dessiné ; d'ici là, ou s'ils ne peuvent pas être chargés, le code est dessiné brut.

Un nombre s'écrit au singulier ou au pluriel selon la langue de la console, par i18next.

#### Chaque texte affiché en entier

Chaque texte d'un fil s'affiche en entier : ce que disent un agent et le harnais, un verdict, une note, la réponse d'un outil, ce qu'un agent a regardé.

- **Un verdict,** du harnais ou d'un relecteur, a une seule forme de carte :
  1. son auteur d'abord : « Harnais », marqué « contrôle automatique », ou l'agent qui a relu, marqué « agent relecteur » ;
  2. puis ce à quoi il a abouti, et le code de la porte qui a refusé ;
  3. ce qu'il concerne (la phase, le scénario, l'outil, ou ce que le relecteur a relu) ;
  4. ce qu'il dit ;
  5. ce avec quoi on le lui a dit, sous « Détails » : le texte du harnais tel qu'il l'a écrit, ou l'appel du relecteur.
- **Un refus du harnais** se lit selon sa forme : ce qui a été refusé, puis pourquoi et quoi faire, la page qu'il cite repliée sous son adresse.
- **Une longue raison.** Une raison trop longue pour quelques lignes montre ses six premières lignes au-dessus d'un bouton « Lire la suite », qui la déplie sur place et le signale aux technologies d'assistance (`aria-expanded`), puis « Replier ». Les textes dépliés appartiennent à la session suivie, dans l'état.
- **Points de suspension sur une ligne.** Ils ne restent que là où le texte entier est à un appui ou déjà à l'écran :
  - la première ligne d'un raisonnement, d'une ligne de notes et d'une action, dans la ligne qui la déplie ;
  - le titre de la session dans le fil d'Ariane, sous lequel la page est titrée avec lui ;
  - le nom du projet dans le menu et dans la barre d'un téléphone, que le fil d'Ariane d'une page montre en entier.
- **Un plan accepté par le harnais** est une carte avec une cellule par scénario, repliée sur son niveau, son titre, son cas et son application. Une cellule se déplie sur tout ce que le plan en dit (ce qu'il vérifie, ses faits, ses sources, ses données, chaque étape avec les textes qu'elle attend voir à l'écran ou ne plus voir), puis sur le scénario tel que l'événement l'a raconté, replié sous « Détails ».
- **Refus avant le plan.** Les refus du harnais sur un scénario avant l'acceptation de son plan sont comptés sur sa ligne et racontés sous ses étapes.
- **Notes regroupées.** Les notes du harnais qui disent la même chose de plusieurs sources à la suite, comme les fiches gardées parce qu'elles étaient à jour, forment une seule ligne : ce qu'elles disent autour du nom d'une source, et combien de sources. Elle se déplie sur chaque note. Le repli du fil les regroupe, pour le terminal aussi.

### L'ordre des feuilles

Chaque sélecteur est stylé dans une seule feuille, celle de son composant. `src/main.tsx` les importe dans cet ordre :

1. `@open-qa-stack/ui/styles.css` (les tokens et les composants [du design system](packages/ui/README.md)) ;
2. `src/base.css` (la page, les liens, l'anneau de focus, les classes utilitaires) ;
3. `src/ui/ui.css` (les composants que partagent les écrans) ;
4. `src/shell/shell.css` ;
5. puis la feuille de chaque écran, comme `src/agent/session.css` ou `src/campaigns/campaigns.css`.

### Couleurs

Couleurs et géométrie sont des propriétés CSS personnalisées, les tokens du design system, déclarées sur `:root` dans `packages/ui/src/foundations/tokens/` :

- les primitives, où chaque couleur est écrite ;
- les noms sémantiques que lit la console, tels qu'un téléphone en a besoin. La feuille sémantique change, pour les écrans plus larges, les quelques-uns qui changent.

La console ne déclare aucun token à elle et n'écrit aucune couleur. Toute autre feuille de style, tout composant et toute page renvoie à un token avec `var(--name)`.

Un test échoue sur tout littéral de couleur (`#fff`, `rgb(…)`, `hsl(…)`…) ou toute couleur nommée (`white`) écrit ailleurs. Il lit chaque page, feuille de style, dessin et script du paquet, hors `node_modules/`, `dist/` et `test/` :

- les littéraux de couleur partout ;
- les couleurs nommées dans les déclarations CSS, dans les attributs et les éléments style des fichiers `.html` et `.svg`, et dans les chaînes littérales des scripts et des composants.

Le nom d'un token se lit aussi comme un mot : un nom qui est celui d'une couleur, comme `--canvas`, échoue.

Pour ajouter un token :

1. Déclarez-le dans le design system, `packages/ui/src/foundations/tokens/` : une couleur dans `primitives.css`, et le nom que lit la console dans `semantic.css`, à côté des tokens de la même famille (`--primary-soft` à côté de `--primary`).
2. Utilisez-le avec `var(--name)` là où il s'applique.
3. Ajoutez son nom et sa valeur à `REFERENCE_TOKENS` dans `test/tokens.test.ts` si c'est un token de référence du design — chaque token de la géométrie en est un ; une couleur secondaire va dans `SECONDARY_COLOURS`.

### Géométrie

Aucune feuille n'écrit de longueur à elle. Chaque marge, padding, espacement et décalage, chaque rayon, chaque taille, hauteur de ligne et graisse du texte, chaque bordure et ombre est un token, ou un `calc()`, `min()`, `max()` de tokens. `0`, `auto` et les pourcentages sont les seuls littéraux.

`test/geometry.test.ts` échoue sur tout le reste, sur une propriété personnalisée déclarée hors des tokens du design system, et sur une échelle qui enfreint une des règles ci-dessous.

**Espacement.** Une seule échelle, sur une grille de 4 px : `--space-1` `-2` `-3` `-4` `-6` `-8` `-12`, chacun nommé d'après son nombre de 4 px (4, 8, 12, 16, 24, 32, 48 px). Les tailles sont sur la même grille :

| Token                       | Taille                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--control`                 | Un contrôle : 44 px, 32 px sur ordinateur.                                                                     |
| `--row`                     | Une ligne : 48 px, 32 px sur ordinateur, pour que la ligne entre ses filets reste à hauteur de doigt sur téléphone. |
| `--tap`                     | Ce qu'un doigt presse : 44 px, 24 px sur ordinateur.                                                           |
| `--bar`                     | La barre d'un téléphone, ses onglets et la tête du menu.                                                       |
| `--picture`, `--picture-sm` | Les images de qui parle : 32 px et 20 px.                                                                      |

Les colonnes sont aussi sur la grille. Une icône se dessine en 12, 16, 20 ou 24 px, son trait épais de 1,5 px à toutes les tailles.

**Proximité.** Ce qui va ensemble est plus proche que ce qui ne va pas ensemble, d'un facteur deux à chaque niveau :

| Token        | Pas   | Entre                                                                                                                  |
| ------------ | ----- | ---------------------------------------------------------------------------------------------------------------------- |
| `--gap-line` | 4 px  | une ligne et ce qui pend dessous : la réponse d'un outil, l'état d'un message, la source d'un scénario                 |
| `--gap-row`  | 8 px  | les lignes d'un même tour ; le harnais qui passe la main et le tour qu'il ouvre ; la tête et le texte d'une carte      |
| `--gap-turn` | 16 px | deux tours du fil ; la barre, les passes, les filtres et le fil d'une session                                          |
| `--gap-pass` | 32 px | une passe et ce qui la précède                                                                                         |

Sur une ligne, les parties d'une rangée sont à 8 px l'une de l'autre, un point et son mot dans une pastille à 4 px. Une surface a un padding au moins égal à l'espacement de ce qu'elle contient.

**Rayons.** Une surface posée dans une autre prend le rayon de l'extérieure moins le padding qui les sépare, arrondi au pas inférieur, et le plus petit pas quand il ne reste rien. Elle ne prend jamais plus que ce qui la contient.

| Token              | Rayon | Pris par                                                                                                                  |
| ------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------- |
| `--radius-panel`   | 16 px | ce qui encadre des contrôles à 8 px de son bord : la barre d'une session, le champ de la zone de saisie et de l'entrée ; une bulle |
| `--radius-card`    | 12 px | une carte : la liste des sessions, un verdict, un plan, un résultat                                                       |
| `--radius-control` | 8 px  | un contrôle (16 − 8), la ligne d'une action, un cadre, l'image d'un agent (un quart de son côté)                          |
| `--radius-inner`   | 4 px  | ce que contient une ligne ou une carte : l'œil d'une action (8 − 4), un code, la réponse d'un outil, une petite image      |
| `--radius-pill`    | —     | puces, badges, points                                                                                                     |

**Typographie.** Une seule échelle modulaire : 14 px fois une puissance de 1,125, arrondi au pixel. Ce rapport est une seconde majeure, le plus doux qui distingue encore deux rôles voisins dans une console dense. Chaque rôle a une hauteur de ligne sur la grille, et il y a trois graisses (400, 500, 600).

L'échelle est la même à toutes les largeurs. Le champ où l'on écrit fait 16 px sur téléphone parce que le rôle de lecture fait 16 px, et un ordinateur tire sa densité de contrôles plus bas, pas d'un texte plus petit.

| Rôle    | Token            | Taille / ligne | Pour                                                                         |
| ------- | ---------------- | -------------- | ---------------------------------------------------------------------------- |
| caption | `--type-caption` | 11 / 16 px     | heures, badges, libellés en capitales, code                                  |
| small   | `--type-small`   | 12 / 16 px     | ce qui est dit à côté : rôles, faits, notes du harnais, puces                |
| body    | `--type-body`    | 14 / 20 px     | la console : actions, boutons, navigation, lignes                            |
| reading | `--type-reading` | 16 / 24 px     | ce qui se lit ou se saisit : ce que dit un agent, un verdict, une demande    |
| heading | `--type-heading` | 18 / 24 px     | le titre d'un panneau                                                        |
| title   | `--type-title`   | 22 / 28 px     | le titre d'une page                                                          |
| display | `--type-display` | 28 / 36 px     | la question de l'entrée                                                      |

Ce qui se lit longuement (ce que dit un agent, un verdict, une note) s'en tient à `--measure`, 64 `ch`, environ 70 caractères par ligne. Une note du harnais, petit texte sur une ligne ou deux, prend la mesure plus large `--measure-wide` (96ch).

**Lignes de repère.** Une page a un seul bord gauche, sa gouttière : le fil d'Ariane, le titre, la barre, les passes, les filtres, le fil et la zone de saisie y commencent.

- Le fil en a un second à toutes les largeurs, `--keyline` : l'image d'un agent plus l'espace à côté. Ce qu'un agent a dit et fait, les lignes et les notes du harnais, les verdicts et les cartes y commencent.
- Ce que contient une surface est décalé de `--pad`, une ligne comme une carte. Le texte d'une ligne du harnais commence après la place de sa marque.
- À droite, chaque heure finit à `--pad` du bord de la colonne : l'heure d'un tour, d'une carte, et d'une action, dont l'œil se tient dans une colonne avant elle.

**Traits et élévation.** Une bordure fait `--hairline` de large ; un anneau de focus et un accent font `--stroke`. Une surface se tient à l'une de deux hauteurs :

- posée sur la page (`--elevation-rest`) ;
- levée au-dessus de ce qui défile dessous (`--elevation-raised` : une barre qui suit la page, la zone de saisie, le tiroir).

## Tests

Les tests tournent avec Vitest.

- **Les composants et les écrans** sont rendus dans Node avec `react-dom/server` et lus comme une personne les lit : leur texte, et où mènent leurs liens.
- **Les tests de mise en page** construisent la console avec Vite et l'utilisent dans Chromium, aux largeurs d'un téléphone et d'un ordinateur. Ils vérifient ce qui déborde, ce qu'un doigt peut presser, et comment le regard d'une action s'ouvre, se ferme et déplace le focus.

Dans les tests de mise en page, les fichiers sont servis depuis le build, et ce que la console demande à l'API reçoit la réponse du test. Le test joue une instance (`test/played-instance.ts`) qui peut :

- avoir une session qui continue, aboutit, ou est interrompue une fois qu'on lui a demandé de s'arrêter ;
- ouvrir une session qui attend dans la file jusqu'à son démarrage ;
- refuser un flux, puis le rouvrir ;
- prendre un message et le livrer, ou le refuser ;
- répondre un problème ;
- ou être injoignable.

### Couverture mesurée dans le navigateur

La couverture de Node ne compte que les modules qu'un test y charge, et certains modules ne tournent que dans un navigateur :

- `src/main.tsx`, qui monte la console ;
- `src/app.tsx`, qui suit l'adresse, nomme la page, déplace le focus, ferme un regard sur Échap, demande l'arrêt qu'une personne a confirmé et cadence l'horloge d'un rejeu ;
- les pages et hooks qui y tiennent l'état d'un écran, chacun nommé dans sa section plus haut.

Les tests dans Chromium les mesurent à la place. Ils ramènent la couverture du build à leurs lignes grâce à sa source map, et échouent sur toute ligne qui n'a pas tourné. Le manifeste liste ces modules sous `coverage.measuredInBrowser`, pour que `pnpm check` laisse leur couverture à ces tests.

Gardez-les petits : ce qui peut être une fonction de ses arguments va dans un module que Node teste.

### Types

`tsconfig.json` vérifie les types de la console avec les seuls types du navigateur : du code qui a besoin de Node ne compile donc pas. `test/tsconfig.json` ajoute les types de Node pour les tests.
