# Source manifest

**English** · [Français](../../fr/agents/source-manifest.md)

The manifest of a source lists its elements, each with the fingerprint and the file of its definition, and where the grouping of the source left it. The cartographer works from it: it derives the card of the source from the manifest, and a later run goes on from it instead of starting over. Every source mapped has one.

Here are two elements of the manifest of a fictitious base, [examples/source-manifest/orders-db.json](../../../packages/domain/examples/source-manifest/orders-db.json): one placed in a domain, one set aside.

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

## Where it lives

- The cartographer of a source writes it at `<knowledgeDir>/sources/<id>/manifest.json` (`.oqas/knowledge/sources/<id>/manifest.json` by default), and derives the card of the source from it.
- A source that has an export — a database, a contract — has its elements exported by the harness without the model. Its manifest is written beside the `export/` folder it describes: once when the export is written, then when the workflow of the source is over.
- Documents, source code and a user interface have the elements the agent that maps them chooses: the documents and their sections, the folders, the screens and their features.
- Its JSON Schema is `schema/oqas-source-manifest.schema.json`. `validateSourceManifest` applies it, then refuses a domain or an element named twice, and an element in a domain the manifest does not have.

## Keys

| Key | Content |
|---|---|
| `formatVersion` | `1`, the version of the format. |
| `source` | `id` (a knowledge source, or an application for its user interface) and `type` (`openapi`, `postgresql`, `document`, `source-code`, `web`). |
| `fingerprint` | `sha256:` and a digest of the fingerprints of the elements, in their order: the fingerprint of the source when it was exported. |
| `producedAt` | Date and time of production, ISO 8601 in UTC. |
| `status` | `in_progress` while an element is not settled or a domain has no file yet; `truncated` when the harness read only part of the source, left an element unplaced, wrote a domain file itself, or found an element no file names; `complete` when every element is set aside or in a domain whose file, written by the model, names it. |
| `domains` | The functional domains made while the elements were grouped: `id` (an English slug, unique), `label`, a one-sentence `description`; then, once its file is written, `file`, its path relative to the folder of the manifest, `writtenBy`, `model` or `harness`, and `refused`, why the harness wrote it itself. |
| `elements` | Each element exported, in the order of the export. |

## An element

| Field | Content |
|---|---|
| `name` | Exactly as the source gives it, and unique in the manifest. |
| `kind` | One word of the source: `table`, `view` or `routine` for a database, `operation` or `schema` for a contract, `document` or `section` for documents, `folder` for source code, `screen` or `feature` for a user interface. |
| `fingerprint` | The fingerprint of its definition. An element whose fingerprint is the same did not change. |
| `file` | The file of its definition, as a path relative to the folder of the manifest, with forward slashes. |

Once the grouping settled it, an element has one of:

- `domain` and `role`: the domain it was placed in, and what it holds or does in one line. An element in a domain always has its role.
- `dismissed`: why the model set it aside, in no domain.
- `unplaced`: why the harness stopped asking for its place. Nothing is lost: the element stays in the manifest with its reason, and a later run places it.

## Secrets

The manifest is written by the harness alone and holds no secret: the connection strings and the key of the model are masked in it as in the export.

## What the model hands in

`validatePlacementSubmission` applies the schema of what the model hands in for a batch of elements, `placementSubmissionSchema`:

- the new `domains`;
- `items`, each a `name` with a `domain` and a `role`, or with a `reason`.

The harness checks what a submission places, element by element.
