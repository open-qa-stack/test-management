# Source card

**English** · [Français](../../fr/agents/source-card.md)

The card of a source groups its elements by functional domain, so that agents find their way in it without reading the source again. The cartographer writes one card per source, then consolidates the cards into the [knowledge base](knowledge-base.md). An *element* is one thing the source holds, such as a table, an operation or a screen.

Here is one domain of the card of a fictitious base, [examples/source-card/orders-db.json](../../../packages/domain/examples/source-card/orders-db.json):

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

## Where it lives

- The cartographer of a source writes it at `<knowledgeDir>/sources/<id>.json` (`.oqas/knowledge/sources/<id>.json` by default).
- The cartographer of the application consolidates the cards into the [knowledge base](knowledge-base.md).
- Its JSON Schema is `schema/oqas-source-card.schema.json`.
- `validateSourceCard` applies it, and `validateSourceCardSubmission` the schema of what an agent hands in.

## Keys

| Key | Content |
|---|---|
| `formatVersion` | `1`, the version of the format. |
| `source` | `id` (a knowledge source, or an application for its user interface) and `type` (`openapi`, `postgresql`, `document`, `source-code`, `web`). |
| `fingerprint` | `sha256:` and a digest of the source when the card was made; a complete card whose fingerprint is the source's is up to date. |
| `producedAt` | Date and time of production, ISO 8601 in UTC. |
| `model` | `provider`, `baseUrl` and `model` of the model used; never a key. |
| `run` | `iterations`, `actions` and `durationMs` the task used. |
| `status` | `complete`, or `truncated` when a limit or the session cut the task. |
| `domains` | Each domain: `id` (an English slug, unique), `label`, a one-sentence `description`, and `items`. |
| `unassigned` | Names of the elements put in no domain. |

## An item

| Field | Content |
|---|---|
| `name` | The name of the element, exactly as the source gives it. |
| `summary` | One sentence. |
| `keyFields` | When the agent chose some. |
| `facts` | What the harness read without the model: the kind and the keys of a table, what a view reads, the operations of a tag, the number and level of a section, the files and routes of a folder, the title and links of a screen. An agent hands in no facts. |
