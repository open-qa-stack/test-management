# @open-qa-stack/tools

[English](../../../../en/contributing/packages/tools/README.md) · **Français**

Ce paquet contient les outils qu'appellent les agents pendant une session : le navigateur, l'API, les sources de connaissance, la mémoire. Ils vivent en dehors du cœur des agents, si bien que le harnais peut exécuter n'importe lequel sans dépendre d'aucun.

## Ce qu'est un outil

Chaque outil est une `ToolDefinition` de `@open-qa-stack/domain` :

- un nom ;
- une description écrite pour le modèle ;
- un JSON Schema pour ses arguments ;
- `execute` ;
- et `browserAction` quand chaque appel compte dans la limite d'actions de la tâche.

Le harnais exécute n'importe quel outil de ce type ; il ne dépend d'aucun.

## Points d'entrée

| Fonction | Donne |
|---|---|
| `browserTools(applications, access)` | Les outils du navigateur d'une session — voir [Outils du navigateur](../../../agents/browser-tools.md). |
| `apiTools(applications, access)` | L'outil qui appelle l'API de chaque application qui en a une — voir [L'outil qui appelle une API](../../../agents/api-tools.md). |
| `knowledgeTools(knowledge, access)` | Les outils des sources de connaissance déclarées — voir [Outils de connaissance](../../../agents/knowledge-tools.md). |

## Dossiers

| Dossier | Outils |
|---|---|
| `src/browser/` | Explorer l'interface d'une application et agir dessus avec Playwright — voir [Outils du navigateur](../../../agents/browser-tools.md). |
| `src/api/` | Appeler l'API d'une application, chaque appel numéroté comme une action, sa réponse conservée, avec les lignes d'un test Playwright qui le refont — voir [L'outil qui appelle une API](../../../agents/api-tools.md). |
| `src/openapi/` | Lire les opérations d'un contrat OpenAPI. |
| `src/postgresql/` | Lire le catalogue et les données d'une base PostgreSQL, en lecture seule et de façon bornée, et essayer les instructions d'un nettoyage dans une transaction toujours annulée. |
| `src/document/` | Lire un document du dépôt de tests, section par section. |
| `src/source-code/` | Lister, chercher, lire et donner le plan du code source d'une application dans les langages de la version tree-sitter de VS Code (C#, Java, JavaScript, TypeScript, Python, Go, Rust, PHP, Ruby, C++…), et lire son historique git ou y exécuter des commandes, selon ce que permet la configuration. Voir [Aides pour le code source](#aides-pour-le-code-source). |
| `src/memory/` | Garder ce que les agents ont appris et le retrouver : `remember`, un texte de 600 caractères au plus, et `recall`, 30 souvenirs au plus. |
| `src/playwright/` | Lire la référence du Playwright qu'installe le dépôt de tests : `playwright_search` et `playwright_read` — voir [La référence de Playwright](../../../agents/knowledge-tools.md#la-référence-de-playwright). |
| `src/logs/` | Lire les lignes qu'un service a journalisées depuis un instant, dans un fichier ou un conteneur, masquées et bornées. |
| `src/common/` | Ce que partagent plusieurs types d'outils : les noms d'outils, les fichiers du dépôt de tests. |

### Aides pour le code source

`src/source-code/` exporte aussi trois aides qui lisent du code sans modèle :

- `moduleSyntax(text)` analyse un fichier TypeScript avec la même grammaire et donne sa première erreur de syntaxe ou les modules qu'il importe.
- `testDigests(text)` donne le SHA-256 de chaque test d'un fichier de tests, par ses titres, lu comme du code sans ses commentaires ni sa mise en forme.
- `blockSources(root, layout)` lit le dossier des blocs de chaque application avec le compilateur TypeScript — les fonctions qu'exporte chaque fichier, avec le titre de l'étape que renvoie leur corps, leurs entrées, leur sortie et leur commentaire de documentation — et ce qu'importent les fichiers de tests et de parcours.

## Ajouter un type d'outil

Un nouveau type d'outil a son propre dossier et est exporté depuis `src/index.ts`.
