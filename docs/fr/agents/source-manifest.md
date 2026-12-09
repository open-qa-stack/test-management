# Manifeste de source

[English](../../en/agents/source-manifest.md) · **Français**

Le manifeste d'une source liste ses éléments, chacun avec l'empreinte et le fichier de sa définition, et l'endroit où le regroupement de la source l'a laissé. Le cartographe travaille à partir de lui : il en tire la fiche de la source, et une exécution ultérieure reprend de là au lieu de tout recommencer. Chaque source cartographiée en a un.

Voici deux éléments du manifeste d'une base fictive, [examples/source-manifest/orders-db.json](../../../packages/domain/examples/source-manifest/orders-db.json) : l'un placé dans un domaine, l'autre écarté.

```json
{
  "elements": [
    {
      "name": "public.orders",
      "kind": "table",
      "fingerprint": "sha256:9a8b7c6d5e4f30212223242526272829303132333435363738394a4b4c4d4e4f",
      "file": "export/tables/public.orders.sql",
      "domain": "orders",
      "role": "One order of a customer, with its status and total."
    },
    {
      "name": "public.schema_migrations",
      "kind": "table",
      "fingerprint": "sha256:7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a1908f",
      "file": "export/tables/public.schema_migrations.sql",
      "dismissed": "The log of the migrations, which no user sees."
    }
  ]
}
```

## Où il se trouve

- Le cartographe d'une source l'écrit dans `<knowledgeDir>/sources/<id>/manifest.json` (`.oqas/knowledge/sources/<id>/manifest.json` par défaut), et en tire la fiche de la source.
- Une source qui a un export — une base de données, un contrat — voit ses éléments exportés par le harnais sans le modèle. Son manifeste est écrit à côté du dossier `export/` qu'il décrit : une fois quand l'export est écrit, puis quand le déroulé de la source est fini.
- Les documents, le code source et une interface utilisateur ont les éléments que choisit l'agent qui les cartographie : les documents et leurs sections, les dossiers, les écrans et leurs fonctionnalités.
- Son schéma JSON est `schema/oqas-source-manifest.schema.json`. `validateSourceManifest` l'applique, puis refuse un domaine ou un élément nommé deux fois, et un élément dans un domaine que le manifeste n'a pas.

## Clés

| Clé | Contenu |
|---|---|
| `formatVersion` | `1`, la version du format. |
| `source` | `id` (une source de connaissance, ou une application pour son interface utilisateur) et `type` (`openapi`, `postgresql`, `document`, `source-code`, `web`). |
| `fingerprint` | `sha256:` et un condensé des empreintes des éléments, dans leur ordre : l'empreinte de la source au moment de son export. |
| `producedAt` | Date et heure de production, ISO 8601 en UTC. |
| `status` | `in_progress` tant qu'un élément n'est pas réglé ou qu'un domaine n'a pas encore de fichier ; `truncated` quand le harnais n'a lu qu'une partie de la source, a laissé un élément non placé, a écrit lui-même un fichier de domaine, ou a trouvé un élément qu'aucun fichier ne nomme ; `complete` quand chaque élément est écarté ou dans un domaine dont le fichier, écrit par le modèle, le nomme. |
| `domains` | Les domaines fonctionnels faits pendant le regroupement des éléments : `id` (un slug anglais, unique), `label`, une `description` d'une phrase ; puis, une fois son fichier écrit, `file`, son chemin relatif au dossier du manifeste, `writtenBy`, `model` ou `harness`, et `refused`, la raison pour laquelle le harnais l'a écrit lui-même. |
| `elements` | Chaque élément exporté, dans l'ordre de l'export. |

## Un élément

| Champ | Contenu |
|---|---|
| `name` | Exactement tel que la source le donne, et unique dans le manifeste. |
| `kind` | Un mot de la source : `table`, `view` ou `routine` pour une base de données, `operation` ou `schema` pour un contrat, `document` ou `section` pour des documents, `folder` pour du code source, `screen` ou `feature` pour une interface utilisateur. |
| `fingerprint` | L'empreinte de sa définition. Un élément dont l'empreinte est la même n'a pas changé. |
| `file` | Le fichier de sa définition, sous la forme d'un chemin relatif au dossier du manifeste, avec des barres obliques. |

Une fois que le regroupement l'a réglé, un élément a l'un de ces champs :

- `domain` et `role` : le domaine où il a été placé, et ce qu'il contient ou fait, en une ligne. Un élément dans un domaine a toujours son rôle.
- `dismissed` : pourquoi le modèle l'a écarté, dans aucun domaine.
- `unplaced` : pourquoi le harnais a cessé de demander où le placer. Rien n'est perdu : l'élément reste dans le manifeste avec sa raison, et une exécution ultérieure le place.

## Secrets

Le manifeste est écrit par le harnais seul et ne contient aucun secret : les chaînes de connexion et la clé du modèle y sont masquées comme dans l'export.

## Ce que rend le modèle

`validatePlacementSubmission` applique le schéma de ce que rend le modèle pour un lot d'éléments, `placementSubmissionSchema` :

- les nouveaux `domains` ;
- des `items`, chacun un `name` avec un `domain` et un `role`, ou avec une `reason`.

Le harnais vérifie ce que place une soumission, élément par élément.
