# Connaissance

[English](../../en/api/knowledge.md) · **Français**

Les sources de connaissance sont ce que lisent les agents d'une instance pour comprendre vos applications : contrats, bases de données, documents, code source et journaux. Ces routes montrent où en est la cartographie de cette connaissance, testent une source avant que vous l'enregistriez, ajustent les domaines trouvés, et gèrent les documents téléversés sur l'instance.

```http
GET /api/knowledge/mapping

HTTP/1.1 200 OK
cache-control: no-store

{"environment":"local","sources":[{"id":"order-specs","type":"document","state":"mapped","mappedAt":"2026-11-22T09:00:00.000Z"},{"id":"shop-db","type":"postgresql","state":"mapping"}]}
```

Les sources sont déclarées dans [la configuration](configuration.md). Chacune est rattachée aux applications qu'elle décrit et à leurs environnements, ou à aucune pour une source de tout le projet.

**Documents stockés.** Une source de `type` `document` déclarée `"stored": true` contient des documents téléversés sur l'instance plutôt que des fichiers du dépôt de tests. La base de l'instance les garde, et elle seule. L'API liste les documents d'une telle source, accepte un téléversement, en sert un et en retire un. Chacune de ces routes est l'une des [opérations sur les documents](../contributing/engine.md#les-opérations-sur-les-documents) du moteur, exprimée en HTTP. La console web téléverse les documents par elles.

Les formes de tous les corps sont les types de `@open-qa-stack/domain/sessions`. Un client ignore un champ ou une valeur qu'il ne connaît pas.

| Route | Réponse |
|---|---|
| `GET /api/knowledge/:source/documents` | Les documents de la source, sans leurs textes. |
| `POST /api/knowledge/:source/documents` | Téléverse des documents dans la source. |
| `GET /api/knowledge/:source/documents/:name` | Un document, avec son texte. |
| `DELETE /api/knowledge/:source/documents/:name` | Retire un document. |
| `GET /api/knowledge/domains` | [Les domaines de la connaissance](#les-domaines-de-la-connaissance), tels que la cartographie les a nommés. |
| `PATCH /api/knowledge/domains/<id>` | Renomme un domaine, l'exclut, ou le reprend. |
| `GET /api/knowledge/mapping` | [Où en est la cartographie](#où-en-est-la-cartographie), source par source. |
| `POST /api/knowledge/mapping` | [Cartographie à nouveau la connaissance](#cartographier-à-nouveau-la-connaissance), une source ou toutes. |
| `POST /api/knowledge/check` | [Teste une source](#tester-une-source) telle qu'elle est en brouillon, sans le modèle, sans rien indexer. |

`:source` est l'identifiant de la source dans la configuration en vigueur, et `:name` le nom de fichier d'un document, tous deux encodés comme segment de chemin. Les deux lectures sont servies avec `cache-control: no-store`. Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Où en est la cartographie

La cartographie est la session qui cartographie la connaissance : elle lit chaque source et écrit une carte pour elle. `GET /api/knowledge/mapping`, montré en haut de cette page, liste chaque source que la cartographie lit dans le premier environnement que déclare la configuration :

- les sources de connaissance, sauf les journaux ;
- puis l'interface de chaque application ;
- dans l'ordre de la configuration.

Chaque source dit où en est sa cartographie, dans `state` :

| `state` | Sens |
|---|---|
| `waiting` | Elle n'a pas encore de carte. |
| `mapping` | Une session cartographie la connaissance en ce moment. |
| `mapped` | Sa carte est écrite, le `mappedAt`. |
| `truncated` | Sa carte est écrite, mais une limite l'a arrêtée. |

`knowledgeBase`, quand la cartographie en a écrit une, dit quand (`producedAt`) et si c'est en partie (`status`).

Une instance sans dépôt de tests, ou sans configuration, ne liste aucune source et ne nomme pas d'`environment`. La réponse est servie avec `cache-control: no-store`.

## Cartographier à nouveau la connaissance

```http
POST /api/knowledge/mapping
content-type: application/json

{"source":"order-specs"}

HTTP/1.1 200 OK

{"state":"opened","session":{"id":"…","purpose":"map","state":"running",…}}
```

Une session de cartographie ne s'ouvre que pour une source sans carte : une source dont le contenu a changé n'est pas relue d'elle-même. Cette route permet de le demander :

1. Elle supprime la carte de la source nommée, et les domaines qu'elle a trouvés. Avec un corps vide, elle supprime celles de toutes les sources de l'environnement cartographié.
2. Elle ouvre une session de cartographie, qui s'exécute, ou attend son tour.
3. La source repasse par `waiting` et `mapping`, puis `mapped`, avec une date plus récente.
4. La base de connaissance qui rassemble les cartes suit, comme après l'ajout d'une source.

La réponse dit ce qui s'est passé, dans `state` :

| `state` | Quand | Avec |
|---|---|---|
| `opened` | Les cartes ont été supprimées, et une session cartographie la connaissance. | `session` |
| `busy` | Une session de cartographie attend ou s'exécute déjà : aucune seconde ne s'ouvre, et rien n'est supprimé. | `session`, celle qui cartographie |
| `unknown` | La configuration en vigueur ne déclare pas cette source pour l'environnement cartographié. | `source` |

Un corps dont `source` n'est pas un texte reçoit `400 invalid_request` ; une API démarrée sans dépôt de tests répond `503 unavailable`.

## Tester une source

```http
POST /api/knowledge/check
content-type: application/json

{"type":"postgresql","connectionStringEnv":"SHOP_DB_URL","value":"postgres://reader@db.example.test/shop"}

HTTP/1.1 200 OK
cache-control: no-store

{"state":"ok","items":12}
```

Le corps est une source de la section `knowledge` d'une configuration telle que la personne la rédige : son `id` et ses `attachments` peuvent manquer. À côté de ses clés, `value` porte une chaîne de connexion que la personne a saisie pour une base sans l'enregistrer encore, essayée à la place de celle que contient sa variable.

La source est lue comme la cartographie la lit en premier, et rien de plus :

- un contrat est lu comme de l'OpenAPI ;
- une base répond à une requête sur son catalogue, et aucune ligne de ses données n'est lue ;
- un dossier de documents ou de code est listé ;
- les documents que garde l'instance sont comptés.

Rien n'appelle le modèle, et rien n'est écrit.

| `state` | Quand | Avec |
|---|---|---|
| `ok` | La source répond. | `items`, ce qu'elle contient : les opérations d'un contrat, les tables d'une base, les fichiers d'un dossier, les documents gardés. |
| `failed` | Elle ne répond pas. | `reason`, ce qui n'a pas marché, à corriger. |
| `unchecked` | La source est un journal, lu pendant qu'une session s'exécute. | — |

Un corps qui n'est pas une source que la configuration accepte, ou dont la `value` n'est pas un texte, reçoit `400 invalid_request` ; une API démarrée sans dépôt de tests répond `503 unavailable`.

## Les domaines de la connaissance

```http
GET /api/knowledge/domains
```

La réponse liste les domaines de la base de connaissance que la dernière cartographie a écrite dans le dépôt de tests, dans son ordre, chacun avec son `id`, son `label` et sa `description`. Un domaine est ce à quoi [une session peut être restreinte](sessions.md#ouvrir-une-session).

Elle n'en liste aucun avant une cartographie, sans dépôt de tests, ou quand la base de connaissance ne peut pas être lue. Elle est servie avec `cache-control: no-store`.

Chaque domaine peut porter ce qu'une personne y a réglé :

- `excluded`, quand elle l'a exclu ;
- `foundLabel`, le nom que lui a donné la cartographie, quand elle lui en a donné un autre, qui est alors `label`.

### Renommer ou exclure un domaine

```http
PATCH /api/knowledge/domains/orders
content-type: application/json

{ "label": "Ventes", "excluded": true }
```

Le corps contient `label`, `excluded`, ou les deux, et la réponse est le domaine.

**Un domaine exclu** n'est proposé à aucune session et servi à aucun agent. Une session restreinte à lui est refusée avec `422 domain_refused`, et une session restreinte à rien conçoit sans lui. Ses sources de connaissance restent lisibles par leurs propres outils, qui lisent une source entière, et les notes des agents ne sont pas triées.

**Un nom** remplace celui trouvé dans la console, dans `oqas` et dans ce qu'on dit aux agents. Redonner le nom que la cartographie avait donné le rétablit.

Refusés :

- un nom vide, ou de plus de 100 caractères : `422 domain_refused` ;
- un domaine que la base de connaissance ne contient pas : `404 unknown_domain`.

Ce qui est réglé est gardé dans la base de l'instance, à part de la base de connaissance. Cela tient quand la cartographie réécrit la base de connaissance, pour un domaine de même identifiant. C'est oublié à la fin d'une session dont la base de connaissance n'a plus le domaine.

## Une source de documents

Une source accepte des documents dès que la révision en vigueur de la configuration la déclare, par exemple :

```json
{ "id": "underwriting-guides", "type": "document", "stored": true, "attachments": [{ "application": "policy-management" }] }
```

- **Déclarez-la d'abord.** La déclaration est une modification de la configuration comme une autre, enregistrée avec `POST /api/configuration/revisions` ; les documents y sont téléversés ensuite.
- **La retirer garde les documents.** Une source retirée de la configuration n'accepte plus de téléversement et n'en sert aucun, mais ses documents restent dans la base avec son identifiant. Déclarée à nouveau sous cet identifiant, elle les retrouve.
- **Comment les agents les lisent.** Quand une session s'exécute, les documents de chaque source de ce genre sont écrits dans `<stateDir>/documents/<id>/` du dépôt de tests. Les agents les y lisent, comme ils lisent un dossier de documents du dépôt.

## Les documents d'une source

```http
GET /api/knowledge/underwriting-guides/documents

HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
cache-control: no-store

{"items":[{"name":"claims.md","bytes":5120,"uploadedAt":"2026-11-18T09:12:45.120Z"},{"name":"quotes.md","bytes":2048,"uploadedAt":"2026-11-18T09:10:02.008Z"}]}
```

| Champ | Valeur |
|---|---|
| `items` | Tous les documents de la source, dans l'ordre de leurs noms, unité de code par unité de code. |
| `items[].name` | Son nom de fichier, unique dans sa source. |
| `items[].bytes` | La taille de son texte en UTF-8. |
| `items[].uploadedAt` | Quand il a été téléversé pour la dernière fois, en date ISO 8601. |

Un document, avec son texte :

```http
GET /api/knowledge/underwriting-guides/documents/quotes.md

HTTP/1.1 200 OK
cache-control: no-store

{"name":"quotes.md","bytes":2048,"uploadedAt":"2026-11-18T09:10:02.008Z","text":"# Quotes\n\n…"}
```

## Téléverser des documents

Le corps est en `multipart/form-data`. Chaque document est une partie fichier, quel que soit le nom de son champ, et le nom de fichier de la partie est le nom du document. Le corps ne contient aucun autre champ.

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

La réponse est la liste des documents de la source telle qu'elle est maintenant. Un téléversement est gardé en entier ou pas du tout, et un document dont la source contient déjà le nom le remplace.

Ses règles :

| Règle | Ce que contient un téléversement |
|---|---|
| `no-documents`, `too-many-documents` | Un document au moins, 20 au plus. |
| `document-name` | Un nom de fichier de 200 caractères au plus, qui ne commence pas par un point et ne contient ni barre oblique, ni barre oblique inverse, ni caractère de contrôle. |
| `document-format` | Un document Markdown, dont le nom se termine par `.md` ou `.markdown`, quelle que soit la casse : les agents lisent du Markdown. |
| `duplicate` | Chaque nom une seule fois. |
| `document-size` | 1 000 000 octets au plus par document : le plus gros fichier que lisent les agents. |
| `document-encoding` | Du texte en UTF-8 ; une marque d'ordre des octets (BOM) est ignorée. |

Un téléversement qui en enfreint une est refusé avec `422` `invalid_documents`, qui porte `errors`, comme les erreurs d'une configuration. Chaque erreur a :

- son `path` : `/documents/<rank>`, le rang de la partie fichier à partir de 0, ou `""` pour le téléversement ;
- sa `rule` et son `message`.

Un client affiche chaque erreur à côté de son fichier. L'API ne lit aucun fichier au-delà d'un octet après la taille du plus gros document, et s'arrête au-delà du maximum qu'un téléversement contient.

## Retirer un document

```http
DELETE /api/knowledge/underwriting-guides/documents/quotes.md

HTTP/1.1 204 No Content
```

## Problèmes

| Code | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le téléversement n'est pas un corps `multipart/form-data` de parties fichier : un autre type de média, un champ, ou un corps tronqué. |
| `unknown_document_source` | `404` | La configuration en vigueur ne déclare aucune source de cet identifiant dont l'instance garde les documents : aucune, une d'un autre type, ou des documents du dépôt. Le détail dit comment en déclarer une. |
| `unknown_document` | `404` | La source ne contient aucun document de ce nom. |
| `invalid_documents` | `422` | Le téléversement enfreint une règle des documents. Le problème porte `errors`, chacune à son document. |
| `unavailable` | `503` | La base est injoignable. |

## Ce qu'appellent les routes

| Route | Opération |
|---|---|
| `GET /api/knowledge/:source/documents` | `list(source)` |
| `POST /api/knowledge/:source/documents` | `upload(source, files)`, puis `list(source)` |
| `GET /api/knowledge/:source/documents/:name` | `read(source, name)` |
| `DELETE /api/knowledge/:source/documents/:name` | `remove(source, name)` |

Les fichiers d'un téléversement sont lus par [`@fastify/multipart`](https://github.com/fastify/fastify-multipart), le plugin de Fastify qui analyse les corps multipart, chacun en mémoire.
