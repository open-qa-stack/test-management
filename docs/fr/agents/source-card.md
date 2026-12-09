# Fiche de source

[English](../../en/agents/source-card.md) · **Français**

La fiche d'une source regroupe ses éléments par domaine fonctionnel, pour que les agents s'y retrouvent sans relire la source. Le cartographe écrit une fiche par source, puis consolide les fiches en [base de connaissance](knowledge-base.md). Un *élément* est une chose que contient la source, comme une table, une opération ou un écran.

Voici un domaine de la fiche d'une base fictive, [examples/source-card/orders-db.json](../../../packages/domain/examples/source-card/orders-db.json) :

```json
{
  "id": "orders",
  "label": "Orders",
  "description": "Orders placed by customers and their lines.",
  "items": [
    {
      "name": "public.orders",
      "summary": "One order of a customer, with its status and total.",
      "keyFields": ["status", "total", "placed_at"],
      "facts": { "kind": "table", "columns": 7, "primaryKey": ["id"], "foreignKeys": [{ "columns": ["customer_id"], "references": "public.customers", "referencedColumns": ["id"] }] }
    }
  ]
}
```

## Où elle se trouve

- Le cartographe d'une source l'écrit dans `<knowledgeDir>/sources/<id>.json` (`.oqas/knowledge/sources/<id>.json` par défaut).
- Le cartographe de l'application consolide les fiches en [base de connaissance](knowledge-base.md).
- Son schéma JSON est `schema/oqas-source-card.schema.json`.
- `validateSourceCard` l'applique, et `validateSourceCardSubmission` le schéma de ce que rend un agent.

## Clés

| Clé | Contenu |
|---|---|
| `formatVersion` | `1`, la version du format. |
| `source` | `id` (une source de connaissance, ou une application pour son interface utilisateur) et `type` (`openapi`, `postgresql`, `document`, `source-code`, `web`). |
| `fingerprint` | `sha256:` et un condensé de la source au moment où la fiche a été faite ; une fiche complète dont l'empreinte est celle de la source est à jour. |
| `producedAt` | Date et heure de production, ISO 8601 en UTC. |
| `model` | `provider`, `baseUrl` et `model` du modèle utilisé ; jamais une clé. |
| `run` | `iterations`, `actions` et `durationMs` consommés par la tâche. |
| `status` | `complete`, ou `truncated` quand une limite ou la session a interrompu la tâche. |
| `domains` | Chaque domaine : `id` (un slug anglais, unique), `label`, une `description` d'une phrase, et `items`. |
| `unassigned` | Noms des éléments placés dans aucun domaine. |

## Un item

| Champ | Contenu |
|---|---|
| `name` | Le nom de l'élément, exactement tel que la source le donne. |
| `summary` | Une phrase. |
| `keyFields` | Quand l'agent en a choisi. |
| `facts` | Ce que le harnais a lu sans le modèle : le genre et les clés d'une table, ce que lit une vue, les opérations d'un tag, le numéro et le niveau d'une section, les fichiers et routes d'un dossier, le titre et les liens d'un écran. Un agent ne rend aucun fait. |
