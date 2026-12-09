# Base de connaissance

[English](../../en/agents/knowledge-base.md) · **Français**

La base de connaissance indique aux concepteurs de tests où chercher chaque domaine fonctionnel d'une application : quelles opérations, tables, écrans, documents et dossiers relèvent des commandes, des clients, etc. Le cartographe l'écrit dans le dépôt de tests en consolidant les [fiches](source-card.md) des sources. Elle ne contient que des références grossières, jamais une correspondance opération par opération, colonne par colonne, ou entre un écran, une opération et une table.

Voici un domaine, `orders`, et ce que chaque source en contient :

```json
{
  "id": "orders",
  "label": "Orders",
  "description": "Placing, paying and following an order.",
  "references": [
    { "source": "orders-api", "items": ["orders", "payments"] },
    { "source": "orders-db", "items": ["public.orders", "public.order_lines"] },
    { "source": "storefront", "items": ["/cart", "/checkout", "/orders"] },
    { "source": "order-specs", "items": ["Placing an order"] }
  ]
}
```

## Où elle se trouve

- Le cartographe l'écrit dans `<knowledgeDir>/knowledge-base.json` (`.oqas/knowledge/knowledge-base.json` par défaut).
- Son schéma JSON est `schema/oqas-knowledge-base.schema.json`.
- `validateKnowledgeBase` l'applique, puis les règles qui portent sur tout le document.

## Clés

| Clé | Contenu |
|---|---|
| `formatVersion` | `1`, la version du format. |
| `producedAt` | Date et heure de production, ISO 8601 en UTC. |
| `environment` | Nom de l'environnement exploré. |
| `model` | `provider`, `baseUrl` et `model` du modèle utilisé ; jamais une clé. |
| `run` | `iterations`, `actions` et `durationMs` consommés par l'exécution, tels que le harnais les a mesurés. |
| `status` | `complete`, ou `truncated` quand une limite a arrêté la tâche, qu'une fiche est tronquée ou qu'une source n'a pas été lue. Une base de connaissance `complete` a toutes ses sources lues. |
| `sources` | Chaque source de l'exécution : `id` (une source de connaissance, ou une application pour son interface utilisateur), `type` (`openapi`, `postgresql`, `document`, `source-code`, `web`), `state` (`read` quand elle a une fiche, `not_read` sinon) et, pour une source lue, `cardFingerprint` : `sha256:` et un condensé de la fiche dont elle a été lue, pour savoir qu'une base de connaissance dont les fiches n'ont pas changé depuis est à jour. Une source non lue n'a pas de `cardFingerprint`. |
| `domains` | Chaque domaine : `id` (un slug anglais, unique), `label`, une `description` d'une phrase, et `references`, une liste de `{ source, items }`. |
| `unassigned` | Les éléments des fiches placés dans aucun domaine, sous la forme `{ source, items }`. |

## Items

Les items sont les éléments des fiches. Chaque référence nomme une source de la base de connaissance.

| Source | Items |
|---|---|
| Contrat | Tags ou préfixes de chemin |
| Base | `schema.table` |
| Interface utilisateur | Chemins des écrans |
| Document | Titres des sections |
| Code source | Dossiers |

## Placement

Avant qu'une base de connaissance soit écrite, `placementErrors` vérifie les domaines et `unassigned` par rapport à un inventaire des items par source :

- chaque item de chaque source inventoriée apparaît dans un domaine ou dans `unassigned` ;
- aucun item n'est donné pour une telle source s'il n'en fait pas partie.

Le cartographe lui donne les éléments de chaque fiche.

## Exemple

Un extrait de [examples/knowledge-base/knowledge-base.json](../../../packages/domain/examples/knowledge-base/knowledge-base.json), qui décrit une boutique fictive, avec l'un de ses deux domaines :

```json
{
  "formatVersion": 1,
  "producedAt": "2026-11-13T09:30:00Z",
  "environment": "local",
  "model": { "provider": "openai", "baseUrl": "http://localhost:1234/v1", "model": "local-model" },
  "run": { "iterations": 24, "actions": 31, "durationMs": 412000 },
  "status": "complete",
  "sources": [
    { "id": "orders-api", "type": "openapi", "state": "read", "cardFingerprint": "sha256:235a34306ef94a36e7b700d6f71ec8348621418e8dedbd65429162f31a1e2d71" },
    { "id": "orders-db", "type": "postgresql", "state": "read", "cardFingerprint": "sha256:3496bdf970420909df73d7e3067da98b0ff9f373819fa4c89f1a6cc68c3c2084" },
    { "id": "storefront", "type": "web", "state": "read", "cardFingerprint": "sha256:c6a9a4e6cd25229fca050c5bc87d0da377c01f18b3ceadf9a57754a7d6090ab8" },
    { "id": "order-specs", "type": "document", "state": "read", "cardFingerprint": "sha256:668a09bb5cabc59117e06131331d90dda14b976de35cbe617f045bcda72ac051" }
  ],
  "domains": [
    {
      "id": "orders",
      "label": "Orders",
      "description": "Placing, paying and following an order.",
      "references": [
        { "source": "orders-api", "items": ["orders", "payments"] },
        { "source": "orders-db", "items": ["public.orders", "public.order_lines"] },
        { "source": "storefront", "items": ["/cart", "/checkout", "/orders"] },
        { "source": "order-specs", "items": ["Placing an order"] }
      ]
    }
  ],
  "unassigned": [{ "source": "orders-db", "items": ["public.schema_migrations"] }]
}
```
