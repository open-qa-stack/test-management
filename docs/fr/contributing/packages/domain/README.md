# @open-qa-stack/domain

[English](../../../../en/contributing/packages/domain/README.md) · **Français**

`@open-qa-stack/domain` contient les règles et les formats du produit, en TypeScript simple, sans framework. Tous les autres paquets s'appuient dessus : c'est donc là qu'il faut regarder d'abord pour savoir ce qu'est une session, un run ou une configuration.

Il contient :

- le port `AgentRuntime` sur lequel tournent les agents, les tests qu'un agent propose et la façon dont ils sont vérifiés et lancés, et les verdicts tirés d'un run ;
- les formats que chaque paquet lit et écrit, chacun avec son schéma JSON, ses types et sa validation : le fichier de configuration `oqas.json` ([la configuration](../../../use/configuration.md)), la base de connaissance ([la base de connaissance](../../../agents/knowledge-base.md)), les fiches de source ([la fiche de source](../../../agents/source-card.md)) et les manifestes de source ([le manifeste de source](../../../agents/source-manifest.md)) ;
- les noms et les dossiers d'un dépôt de tests ;
- ce que dit un run : son journal, ses traces, son état, et la façon dont ils se lisent comme le fil d'une session ;
- le contrat des sessions entre l'API et ses clients, et la vie d'une session, avec le port de ce qui garde les sessions.

## Points d'entrée

Ce qu'un autre paquet importe :

| Point d'entrée | Contient |
|---|---|
| `@open-qa-stack/domain` | Tout sauf le contrat des sessions, règles de la vie d'une session comprises, pour les paquets qui tournent sur Node.js. |
| `@open-qa-stack/domain/sessions` | Le contrat des sessions et la lecture d'un fil, `src/sessions/`, qui n'importent aucun module de Node.js, pour que la console web les lise avec les types du navigateur. |
| `@open-qa-stack/domain/<name>.schema.json` | Le schéma JSON d'un format : `oqas`, `oqas-knowledge-base`, `oqas-source-card` et `oqas-source-manifest`, écrit par `pnpm schema`. |

## Dossiers

### Agents et tests

| Dossier | Contient |
|---|---|
| `src/agent/` | Le port `AgentRuntime`, ses sessions, leurs événements et leurs erreurs, les limites d'une tâche et la définition d'un outil. |
| `src/image/` | Ce qu'une image coûte à un modèle, et le résultat d'un outil qui en renvoie une. |
| `src/test/` | Les tests qu'un agent propose, le plan dont ils viennent, les ports qui les vérifient et les lancent, et les verdicts tirés d'un run. |
| `src/charter/` | Une règle de la charte de tests par défaut, telle qu'un client la lit. |
| `src/report/` | Le JSON du reporter Playwright : `reportEntries`, qui parcourt ses suites et nomme chaque test comme le fait le harnais, et `qaViews`, qui lit chaque test en étapes comme une personne le vérifie — les `test.step` qu'il appelle, numérotés, leurs états, durées et captures, l'étape en échec, ce que l'assertion en échec attendait et a reçu, les étapes des blocs donnés et celles qui vérifient un relais — à partir du seul rapport. |

### Formats et configuration

| Dossier | Contient |
|---|---|
| `src/config/` | Le fichier de configuration `oqas.json` : son schéma, ses types, sa validation, et les noms du fichier et du dossier d'état. |
| `src/configuration-life/` | Les révisions de la configuration que garde une instance : leur origine, où en est le fichier par rapport à elles, les refus, et le port de leur magasin. |
| `src/secrets/` | Les variables qu'une configuration nomme, d'où vient la valeur de chacune, et les refus. |
| `src/knowledge-base/` | La base de connaissance : son schéma, ses types, sa validation et le rangement de ce que contiennent les sources. |
| `src/source-card/` | Les fiches de source : leur schéma, leurs types et leur validation. |
| `src/source-manifest/` | Les manifestes de source : leur schéma, leurs types et leur validation. |
| `src/knowledge-documents/` | Les documents des sources déclarées `stored` : les règles d'un téléversement, les refus et le port de leur magasin. |
| `src/knowledge-check/` | Ce qu'a trouvé le test d'une source de connaissance, où en est la cartographie, et ce que donne une nouvelle cartographie des connaissances. |

### Le dépôt de tests

| Dossier | Contient |
|---|---|
| `src/test-repository/` | Les noms et les dossiers des tests, des pages et des fixtures dans un dépôt de tests. |
| `src/repository-tests/` | Un test du dépôt de tests tel que son fichier le décrit, `RepositoryTest`, et `testFacets`, qui lit ce que ses étiquettes en disent. |
| `src/repository/` | Ce qu'une resynchronisation du dépôt de tests a apporté dans la base de l'instance. |
| `src/blocks/` | Les blocs d'un dépôt de tests et les parcours qui les enchaînent entre applications, avec leur catalogue et le port de son magasin. |

### Runs et sessions

| Dossier | Contient |
|---|---|
| `src/run/` | Le vocabulaire d'un run, tel que le partagent tous les paquets qui en écrivent ou en lisent un : une entrée du journal et les étapes, une ligne de trace avec ses phases et ses événements, l'état d'un run et ses codes de sortie, les dossiers du dossier d'état où écrivent les agents et les tests, et l'étiquette d'un message de la personne. |
| `src/run-thread/` | La traduction de ce que dit un run en événements d'une session : les lignes d'un journal et des traces telles qu'elles sont lues, `RunThread`, qui les raconte comme des événements sans leurs rangs, et le résultat d'une session lu dans l'état de son run. Ni fichier ni framework : c'est celui qui reçoit les lignes qui l'appelle. |
| `src/sessions/` | Le contrat des sessions : le projet, une session, ses événements, les problèmes de l'API ; et la lecture d'un fil en étapes et en tours, que partagent tous les clients. Aucun module de Node.js. |
| `src/session-life/` | La vie d'une session, énoncée une fois : `SESSION_LIFE`, les états auxquels s'adresse chaque commande et l'état qu'elle laisse, avec ce qui en découle — `isTerminal`, `accepts`, `nextState`, `refusalOf` — les erreurs que lève une commande refusée, et `SessionStorePort`, les commandes et les requêtes de ce qui garde les sessions, y compris celles par lesquelles plusieurs processus s'y retrouvent. |
| `src/operations/` | `OPERATIONS`, les opérations du moteur qu'une personne demande, et que chaque client remplit. |
| `src/versions/` | La version à partir de laquelle une décision est prise, et le refus une fois qu'une autre l'a remplacée. |

### Ce que garde une instance

| Dossier | Contient |
|---|---|
| `src/browsing/` | Les navigations enregistrées sur un navigateur de l'instance : leurs étapes, leurs repères, le code qu'un test écrit pour chacune, le bloc fait de l'une d'elles, et le port de leur magasin. |
| `src/executions/` | Les exécutions de tests : leurs résultats et étapes, ce qui a changé depuis le dernier run, la lecture d'un échec et sa qualification, et le port de leur magasin. |
| `src/campaigns/` | Les campagnes de tests, leurs règles et le port de leur magasin. |
| `src/schedules/` | Les planifications qui lancent des tests à une heure de la journée, leurs règles et le port de leur magasin. |
| `src/test-review/` | Les tests que les agents ont écrits pour qu'une personne les relise : les décisions, leur vie, les refus et le port de leur catalogue. |
| `src/defects/` | Les anomalies signalées à partir de tests en échec, leur vie et le port de leur magasin. |
| `src/lessons/` | Les instructions que les personnes du projet donnent aux agents, et le port de leur magasin. |
| `src/memory/` | Ce que les agents notent en travaillant, comment c'est classé, et le port de son magasin. |
| `src/test-data/` | Les enregistrements d'une application que les agents ont créés, modifiés ou supprimés, et les tests qui s'appuient dessus. |

### Utilitaires partagés

| Fichier | Contient |
|---|---|
| `src/json.ts` | Ce qui lit une valeur qu'aucun type ne garantit — une ligne d'un fichier, le corps d'une requête : `parseJson`, `isRecord`, `textOf`. |
| `src/text-order.ts` | L'ordre de deux textes selon leurs unités de code, le même sur toutes les machines. |
