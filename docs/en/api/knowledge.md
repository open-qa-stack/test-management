# Knowledge

**English** · [Français](../../fr/api/knowledge.md)

The knowledge sources are what the agents of an instance read to understand your applications: contracts, databases, documents, source code and logs. These routes show where the mapping of that knowledge stands, test a source before you save it, tune the domains it found, and manage documents uploaded to the instance.

```http
GET /api/knowledge/mapping

HTTP/1.1 200 OK
cache-control: no-store

{"environment":"local","sources":[{"id":"order-specs","type":"document","state":"mapped","mappedAt":"2026-11-22T09:00:00.000Z"},{"id":"shop-db","type":"postgresql","state":"mapping"}]}
```

The sources are declared in [the configuration](configuration.md). Each is attached to the applications it describes and their environments, or to none for a source of the whole project.

**Stored documents.** A source of `type` `document` declared `"stored": true` holds documents uploaded to the instance rather than files of the test repository. The database of the instance keeps them, and only it. The API lists the documents of such a source, takes an upload, serves one and removes one. Each of these routes is one of [the operations on documents](../contributing/engine.md#the-operations-on-documents) of the engine, said in HTTP. The web console uploads documents through them.

The shapes of every body are the types of `@open-qa-stack/domain/sessions`. A client ignores a field or a value it does not know.

| Route | Answer |
|---|---|
| `GET /api/knowledge/:source/documents` | The documents of the source, without their texts. |
| `POST /api/knowledge/:source/documents` | Uploads documents to the source. |
| `GET /api/knowledge/:source/documents/:name` | A document, with its text. |
| `DELETE /api/knowledge/:source/documents/:name` | Removes a document. |
| `GET /api/knowledge/domains` | [The domains of the knowledge](#the-domains-of-the-knowledge), as the cartography named them. |
| `PATCH /api/knowledge/domains/<id>` | Renames a domain, excludes it, or takes it back. |
| `GET /api/knowledge/mapping` | [Where the cartography stands](#where-the-cartography-stands), source by source. |
| `POST /api/knowledge/mapping` | [Maps the knowledge again](#mapping-the-knowledge-again), one source or every source. |
| `POST /api/knowledge/check` | [Tests a source](#testing-a-source) as it is drafted, without the model, indexing nothing. |

`:source` is the identifier of the source in the configuration in force, and `:name` the file name of a document, both encoded as a path segment. The two reads are answered with `cache-control: no-store`. Every answer that is not a success is a [problem](sessions.md#problems).

## Where the cartography stands

The cartography is the session that maps the knowledge: it reads each source and writes a card for it. `GET /api/knowledge/mapping`, shown at the top of this page, lists each source the cartography reads in the first environment the configuration declares:

- the knowledge sources, except logs;
- then the interface of each application;
- in the order of the configuration.

Each source says where its cartography stands, in `state`:

| `state` | Meaning |
|---|---|
| `waiting` | It has no card yet. |
| `mapping` | A session maps the knowledge now. |
| `mapped` | Its card is written, on `mappedAt`. |
| `truncated` | Its card is written, but a limit stopped it. |

`knowledgeBase`, when the cartography wrote one, gives when (`producedAt`) and whether in part (`status`).

An instance without a test repository, or without a configuration, lists no source and names no `environment`. The answer is given with `cache-control: no-store`.

## Mapping the knowledge again

```http
POST /api/knowledge/mapping
content-type: application/json

{"source":"order-specs"}

HTTP/1.1 200 OK

{"state":"opened","session":{"id":"…","purpose":"map","state":"running",…}}
```

A session that maps the knowledge opens only for a source without a card: a source whose content changed is not read again by itself. This route is how you ask for it:

1. It drops the card of the source named, and the domains it found. With an empty body, it drops those of every source of the environment mapped.
2. It opens a session that maps the knowledge, which runs, or waits its turn.
3. The source goes through `waiting` and `mapping` again, then `mapped`, with a later date.
4. The knowledge base that puts the cards together follows, as after a source is added.

The answer says what happened, in `state`:

| `state` | When | With |
|---|---|---|
| `opened` | The cards were dropped, and a session maps the knowledge. | `session` |
| `busy` | A session that maps the knowledge waits or runs already: no second one opens, and nothing is dropped. | `session`, the one that maps |
| `unknown` | The configuration in force declares no such source for the environment mapped. | `source` |

A body whose `source` is no text is answered with `400 invalid_request`; an API started without a test repository answers `503 unavailable`.

## Testing a source

```http
POST /api/knowledge/check
content-type: application/json

{"type":"postgresql","connectionStringEnv":"SHOP_DB_URL","value":"postgres://reader@db.example.test/shop"}

HTTP/1.1 200 OK
cache-control: no-store

{"state":"ok","items":12}
```

The body is a source of the section `knowledge` of a configuration as the person drafts it: its `id` and its `attachments` may be left out. Beside its keys, `value` carries a connection string the person typed for a database and did not save yet, which is tried in place of the one its variable holds.

The source is read the way the cartography reads it first, and nothing more:

- a contract is read as OpenAPI;
- a database answers a query on its catalogue, and no row of its data is read;
- a folder of documents or of code is listed;
- the documents the instance keeps are counted.

Nothing calls the model, and nothing is written.

| `state` | When | With |
|---|---|---|
| `ok` | The source answers. | `items`, what it holds: the operations of a contract, the tables of a database, the files of a folder, the documents kept. |
| `failed` | It does not. | `reason`, what went wrong, to correct. |
| `unchecked` | The source is logs, which are read while a session runs. | — |

A body that is no source the configuration accepts, or whose `value` is no text, is answered with `400 invalid_request`; an API started without a test repository answers `503 unavailable`.

## The domains of the knowledge

```http
GET /api/knowledge/domains
```

The answer lists the domains of the knowledge base the last cartography wrote in the test repository, in its order, each with its `id`, its `label` and its `description`. A domain is what [a session may be kept to](sessions.md#opening-a-session).

It lists none before a cartography, without a test repository, or when the knowledge base cannot be read. It is answered with `cache-control: no-store`.

Each domain may carry what a person set on it:

- `excluded`, when they excluded it;
- `foundLabel`, the name the cartography gave it, when they gave it another one, which `label` then is.

### Renaming or excluding a domain

```http
PATCH /api/knowledge/domains/orders
content-type: application/json

{ "label": "Ventes", "excluded": true }
```

The body holds `label`, `excluded`, or both, and the answer is the domain.

**An excluded domain** is proposed to no session and served to no agent. A session kept to it is refused with `422 domain_refused`, and a session kept to nothing designs without it. Its knowledge sources stay readable by their own tools, which read a whole source, and the notes of the agents are not sorted.

**A name** takes the place of the found one in the console, in `oqas` and in what the agents are told. Setting back the name the cartography gave restores it.

Refused:

- a name that is empty, or longer than 100 characters: `422 domain_refused`;
- a domain the knowledge base does not hold: `404 unknown_domain`.

What is set is kept in the database of the instance, apart from the knowledge base. It holds when the cartography writes the knowledge base again, for a domain of the same identifier. It is forgotten at the end of a session whose knowledge base no longer has the domain.

## A source of documents

A source takes documents once the revision in force of the configuration declares it, for instance:

```json
{ "id": "underwriting-guides", "type": "document", "stored": true, "attachments": [{ "application": "policy-management" }] }
```

- **Declare it first.** The declaration is a change of the configuration like any other, saved with `POST /api/configuration/revisions`; the documents are uploaded to it next.
- **Removing it keeps the documents.** A source removed from the configuration takes no more upload and serves none, but its documents stay in the database with its identifier. Declared again under that identifier, it finds them again.
- **How the agents read them.** When a session runs, the documents of each such source are written to `<stateDir>/documents/<id>/` of the test repository. The agents read them there, as they read a folder of documents of the repository.

## The documents of a source

```http
GET /api/knowledge/underwriting-guides/documents

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"items":[{"name":"claims.md","bytes":5120,"uploadedAt":"2026-11-18T09:12:45.120Z"},{"name":"quotes.md","bytes":2048,"uploadedAt":"2026-11-18T09:10:02.008Z"}]}
```

| Field | Value |
|---|---|
| `items` | Every document of the source, in the order of their names, code unit by code unit. |
| `items[].name` | Its file name, unique in its source. |
| `items[].bytes` | The size of its text in UTF-8. |
| `items[].uploadedAt` | When it was uploaded last, as an ISO 8601 date. |

One document, with its text:

```http
GET /api/knowledge/underwriting-guides/documents/quotes.md

HTTP/1.1 200 OK
cache-control: no-store

{"name":"quotes.md","bytes":2048,"uploadedAt":"2026-11-18T09:10:02.008Z","text":"# Quotes\n\n…"}
```

## Uploading documents

The body is `multipart/form-data`. Each document is a file part, whatever the name of its field, and the file name of the part is the name of the document. The body holds no other field.

```http
POST /api/knowledge/underwriting-guides/documents
content-type: multipart/form-data; boundary=x

--x
content-disposition: form-data; name="documents"; filename="quotes.md"
content-type: text/markdown

# Quotes
…
--x--

HTTP/1.1 201 Created

{"items":[{"name":"claims.md",…},{"name":"quotes.md",…}]}
```

The answer is the documents of the source as they are now. An upload is kept whole or not at all, and a document with a name the source already holds replaces it.

Its rules:

| Rule | What an upload holds |
|---|---|
| `no-documents`, `too-many-documents` | One document at least, 20 at most. |
| `document-name` | A file name of 200 characters at most, which does not start with a dot and holds no slash, backslash or control character. |
| `document-format` | A Markdown document, its name ending with `.md` or `.markdown`, whatever its case: the agents read Markdown. |
| `duplicate` | Each name once. |
| `document-size` | 1,000,000 bytes at most a document: the largest file the agents read. |
| `document-encoding` | Text in UTF-8; a byte order mark is left out. |

An upload that breaks one is refused with `422` `invalid_documents`, which bears `errors`, as the errors of a configuration do. Each error has:

- its `path`: `/documents/<rank>`, the rank of the file part from 0, or `""` for the upload;
- its `rule` and its `message`.

A client shows each error beside its file. The API reads no file further than one byte past the largest document, and stops past the most an upload holds.

## Removing a document

```http
DELETE /api/knowledge/underwriting-guides/documents/quotes.md

HTTP/1.1 204 No Content
```

## Problems

| Code | Status | When |
|---|---|---|
| `invalid_request` | `400` | The upload is not a `multipart/form-data` body of file parts: another media type, a field, or a body cut short. |
| `unknown_document_source` | `404` | The configuration in force declares no source of that identifier whose documents the instance keeps: none at all, one of another type, or documents of the repository. The detail says how to declare one. |
| `unknown_document` | `404` | The source holds no document of that name. |
| `invalid_documents` | `422` | The upload breaks a rule of the documents. The problem bears `errors`, each at its document. |
| `unavailable` | `503` | The database cannot be reached. |

## What the routes call

| Route | Operation |
|---|---|
| `GET /api/knowledge/:source/documents` | `list(source)` |
| `POST /api/knowledge/:source/documents` | `upload(source, files)`, then `list(source)` |
| `GET /api/knowledge/:source/documents/:name` | `read(source, name)` |
| `DELETE /api/knowledge/:source/documents/:name` | `remove(source, name)` |

The files of an upload are read by [`@fastify/multipart`](https://github.com/fastify/fastify-multipart), the plugin of Fastify that parses multipart bodies, each into memory.
