# Knowledge tools

**English** · [Français](../../fr/agents/knowledge-tools.md)

Knowledge tools let an agent read what the project knows besides the application itself: an API contract, a test database, documents, service logs, source code. Each knowledge source declared in the configuration gets its own tools, and all of them only read — except a shell command, when you allow one.

## A first look

A contract declared as `policy-api` gives the agent two tools. The agent lists the operations, then reads the one it needs:

```text
policy_api_list_operations   → method, path, identifier and summary of each operation
policy_api_read_operation    → one operation, as the contract describes it
```

`<id>` in a tool name is the identifier of the source with hyphens turned into underscores: `policy-api` gives `policy_api_list_operations`.

## Getting the tools

`knowledgeTools(knowledge, access)` gives each knowledge source of the configuration its own tools, and only its own. A session offers them next to its other tools; none counts as a browser action.

`knowledgeTools` gives tools to every source it receives: choosing the sources of a session from their attachments is up to the caller.

## The tools by source

| Source | Tools | What they do |
|---|---|---|
| `openapi` | `<id>_list_operations`, `<id>_read_operation` | List the operations of the contract (method, path, identifier, summary); return one operation as the contract describes it. |
| `postgresql` | `<id>_list_tables`, `<id>_describe_table`, `<id>_sample_rows`, `<id>_search`; unless `withoutFreeQuery` of the access names the database, `<id>_query` | List the tables by schema; list the columns of a table (name, type, nullable); return the first rows of a table; return the rows of a table where a text column contains a value; run one read query. |
| `document` | `<id>_list_files`, `<id>_list_sections`, `<id>_read_section`, `<id>_read_file`, `<id>_search` | Go through the documents by levels: list what one folder holds; list the sections of a document without its text; return the text of a section, or of a document; find the lines that hold a text. See [Documents](#documents). |
| `logs` | `<id>_read_logs` | Return the lines the service logged from an instant — the start of the task by default — only those that contain a text if one is given. |
| `source-code` | `<id>_list_files`, `<id>_search`, `<id>_read_file`, `<id>_outline`; with `commands` at `git` (the default) or `shell`, `<id>_git_log`, `<id>_git_blame`, `<id>_git_show`; with `shell`, `<id>_run_command` | List the files of the folder, by glob; find a text or a regular expression, with the lines around each match; return numbered lines of a file; list the declarations and the web routes of a source file; read the latest commits, the blame of a few lines, one commit; run a shell command. |

## What a source describes

The tools of a source attached to applications name those applications in their description.

When the session gives `applications` (those it tests), the tools of a source attached to none of them answer `{ warning, result }` (`withReach`). The warning names the applications of the source and those of the session, and asks the agent to check that what it looks for is the same before it relies on it. The source stays readable: what it says about another application may hold for this one.

A source of the whole project carries no such warning.

## Bounds

### Contracts

- A contract tool reads the contract the source declares: fetched at its URL, within ten seconds and without following redirects, or read from the test repository.
- It is loaded on first use and kept; a failed load is tried again on the next call.
- An operation is returned with the parameters of its path and its local `$ref` resolved.

### Databases

**Catalog tools.** They run fixed queries on the catalog only, `information_schema` and `pg_catalog`, and a guard refuses any other text. Table and schema names reach the database as parameters. The tables an extension installed are not listed.

**Data tools.** They read rows.

- A sample or a search only touches a table the catalog knows, with quoted identifiers, and the searched value reaches the database as a parameter. Its rows give the columns of the primary key first, then the others in the order of the table.
- Rows are bounded: 20 by default, 100 at most. Every value is read as text and cut by the database itself to 300 characters, so that a large value never leaves the server. The answer says when rows or values were cut.

**Free query (`<id>_query`).**

- It must be a single `SELECT` or `WITH`, with no semicolon except a trailing one, even inside a string. It becomes a subquery that the harness bounds.
- It is refused when the role of the connection can reach the database server — a superuser, or a member of `pg_read_server_files`, `pg_write_server_files` or `pg_execute_server_program` — and when two of its columns share a name. To use it, declare a connection with a role that has none of these rights.
- A free query the database refuses because it names a column or a table it does not have fails with an error that ends with `Call <id>_describe_table for the exact names.`
- `freeQueryRefusals(knowledge, access)` reads the role of each database once. It returns the databases a free query is refused on because of that role, each with a note that names the database, the applications it is attached to and the role to declare. A caller that gives their identifiers as `withoutFreeQuery` of the access gets their tools without `<id>_query`: no agent is offered a tool that would refuse every call. A database that does not answer is not among them, and keeps the tool.

**Safety.**

- Every query opens a connection, runs in a read-only transaction with a five-second statement timeout, is rolled back, and closes the connection: no tool can write.
- The connection string is read from the environment variable the source names, when a query runs, and never appears in an error.
- The platform only tests applications outside production: a declared database is a test database. The configuration cannot check it.

### Document files

- A document tool takes no path outside the source: it reads the file the source declares, or the files of its folder (see [Documents](#documents)).
- The file is resolved with its symbolic links and must stay inside the test repository.
- Headings inside fenced code blocks are not sections.

### Source code

**Where it reads.** A source code folder may be outside the test repository. Its reading and git tools never leave it: every path an agent gives is resolved with its symbolic links and must stay inside the folder.

**Listings and searches.**

- They skip symbolic links, hidden folders and the folders of dependencies and builds (`node_modules`, `target`, `dist`, `build`, `out`, `coverage`), and look at 20,000 files at most.
- A glob may not exceed 200 characters nor its braces 64 alternatives; it is matched without regular expressions.
- A search runs in a worker thread stopped after ten seconds, so that a regular expression that backtracks without end cannot stall the session.

**Sizes.**

| Call | Default | At most | Also |
|---|---|---|---|
| Listing | 200 files | 500 | |
| Search | 30 matches | 100 | Two lines around each match, up to five; lines cut beyond 300 characters |
| Read | 400 lines | | Lines cut beyond 2,000 characters |

Files larger than a megabyte, and binary files, are neither read nor searched: a search lists them as skipped. Lines are numbered as git and editors number them.

**Outline.**

- It parses the file with tree-sitter, the parser editors use, through the grammars of the tree-sitter build of VS Code: C#, Java, JavaScript (Flow included, read by the TSX grammar when it fits better), TypeScript and TSX, Python, Go, Rust, PHP, Ruby, C++ (C files read by its grammar), Bash and PowerShell. Files in other languages — VB.NET, F#, Razor, Kotlin, Swift, Scala… — have no outline, and can still be searched and read.
- It gives classes, records, structures, interfaces, traits, enums and type aliases, functions and methods, functions held by variables, and class fields (assignments and wrapping calls included), each on the line of its name.
- It gives the routes too: the attributes, annotations and decorators that map a request to a declaration, just before it (ASP.NET, Spring, JAX-RS, NestJS, FastAPI, Flask, Symfony, actix…), and the calls that declare one (ASP.NET minimal APIs, Express, Go `net/http` and gin, Django, Rails, Laravel…). A call with a common name such as `get` counts as a route only when given a path that starts with `/`, or in the Rails routing language.
- It gives 300 declarations at most, the first ones, and says when there are more.

**Git tools.**

- They run `git log`, `git blame` and `git show` only, without a shell, in the folder, limited to the folder's paths, for ten seconds at most.
- So that git runs no other program: the pager, file system monitor, signature checks, hooks, external diffs and text conversions the repository may declare are turned off; system and global git settings are ignored; paths are taken literally; and the blame reads the committed file rather than the working tree.
- A commit is named by its hash, `HEAD` or `HEAD~n`, and must be a commit.
- An output longer than 20,000 characters ends with `[output cut]`.

**Shell command.** `run_command` exists only when the source declares `commands: "shell"`.

- It runs `/bin/sh -c` in the folder, for thirty seconds at most, with the rights of the user who runs the agents: it can write, and read outside the folder.
- Commands receive `PATH` and, for git, the variables that turn off its system and global settings, as their only environment. The harness's keys and connection strings are not passed to them, though a shell command can read whatever the user can.
- Outputs are cut beyond 20,000 characters.

### Logs

**What it reads.** The log tool reads the one log the source declares, and takes no path nor command.

**Instants.**

- A line belongs to the instant it starts with, in ISO 8601 or as most loggers write it (`2026-11-13 10:15:00,123`), in local time without an offset.
- It covers the span its precision leaves: a line stamped `10:15:00` is read from any instant until `10:15:00.999`.
- A line that starts with no instant, such as a line of a stack trace, belongs to the last one that did. Lines before the first instant are left out.

**What the agent gives.** An instant (by default the start of the task, `taskStart` of the access, or when the tools were made), a text to find, ignoring case, and a number of lines: 100 by default, 500 at most.

**Output.** Colour escapes are removed. A reading stops at that number of lines or at 20,000 characters, cuts lines beyond 2,000 characters, and says when lines were left out.

**Files and containers.**

- A log file is read a line at a time from its start, so that a large file is never held whole.
- A container is read by `<engine> logs --timestamps --since <instant> -- <container>`, without a shell, for ten seconds at most and ten megabytes of each output. The instant is written by the harness from the date it parsed, the filter is applied by the tool, and no text of the agent reaches the command.
- Standard and error outputs are merged in the order of their timestamps.
- The engine receives `PATH`, `HOME` and the variables that tell it how to reach its service (`XDG_RUNTIME_DIR`, `XDG_CONFIG_HOME`, `CONTAINER_HOST`, `CONTAINER_CONNECTION`, `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`), and no other.

**Masking.** The log tool masks the values given by `secrets` of the access — every value of the environment variables the configuration names, as `declaredValues` of `@open-qa-stack/domain` lists them. It masks them in every line and every error, in the forms they take in text, JSON and URLs, before it filters: a filter cannot tell whether a secret is there. A caller that gives none masks nothing.

## Failures

A tool that fails, fails the call and not the session: the agent receives the error and may go on.

- A source that cannot be reached, or a database whose connection string is not set, fails the call.
- An operation, a section or a table that does not exist is answered with an error the agent can read.
- A missing folder fails the call, and is looked for again at the next one.
- A missing log file, or an engine that is not installed, does not answer in time or cannot read the container, fails the call with its reason.
- A stopped container still has its logs, and the tool reads them.

## Export of a database

`knowledgeInventory(source, access)` reads what a source holds without the model.

For a `postgresql` source it reads the catalog once and returns, with the inventory, the `export` of the database: its elements — tables first, then views, then functions and procedures. Each element has:

- a `name` and a `kind`,
- a `summary` of a few lines,
- its whole `definition`,
- the `names` it declares,
- the `links` to the other elements it refers to,
- the `file` of its definition in the export,
- and a `fingerprint`.

| Kind | Name | Definition | Summary | Names | Links | File |
|---|---|---|---|---|---|---|
| `table` | `schema.table` | A `CREATE TABLE` written again from the catalog: columns with their whole type, their default and `NOT NULL`, primary key, foreign keys, unique, check and exclusion constraints; then the indexes no constraint made, as `pg_get_indexdef` writes them | Columns, primary key, foreign keys, constraints, names of the indexes | Its columns | The other tables its foreign keys reference | `tables/<name>.sql` |
| `view` | `schema.view` | `CREATE VIEW` or `CREATE MATERIALIZED VIEW`, then its query as `pg_get_viewdef` writes it | Whether it is materialized, columns, the tables and views it reads | Its columns | The tables and views it reads, as PostgreSQL records them | `views/<name>.sql` |
| `routine` | `schema.name(arguments)`, with the arguments that tell it from the others of its name, as `pg_get_function_identity_arguments` writes them | The definition `pg_get_functiondef` writes | `function` and what it returns, or `procedure` | Its parameters that have a name | None | `routines/<name>.sql` |

### Details

- **Table definitions.** PostgreSQL keeps no text of a table. Its definition is there to be read, not run: names are written as the catalog gives them, unquoted. A type is written whole, as `format_type` gives it (`character varying(255)`, `numeric(10,2)`, `text[]`). A column that has a default, an identity or a generation expression has its clause. A constraint is written as `pg_get_constraintdef` gives it. Storage options, ownership, privileges, comments and partitioning are not in it. The indexes of a materialized view follow its query the same way.
- **Triggers.** The triggers of a table or of a view are not elements. The definition of each, as `pg_get_triggerdef` writes it, follows that of its table. The summary of the table names each trigger with the routine it runs, and that routine is among its links. The triggers PostgreSQL makes for its own constraints are left out.
- **What is left out.** The tables, views and routines of the catalog itself, and those an extension installed. Aggregates and window functions are not routines here. A link may still name what the export leaves out, such as the routine of an extension a trigger runs.
- **Secrets.** A definition is exported as the database gives it. The caller masks the secrets it knows when it writes the export; a password or a key written in the body of a routine or in the query of a view is not one of them.
- **View queries.** PostgreSQL writes the query of a view with the names the connection sees without their schema, so the text depends on the `search_path` of the role. It records no dependency on a table of its own catalog, so a view that reads only `pg_catalog` reads nothing here.
- **Inventory.** The inventory lists the tables and the views, the elements of the card of the database, and not the routines, which are in the export only. The fingerprint of the inventory is that of the export: a routine or a trigger that changes changes it.
- **Fingerprints.** The fingerprint of an element is `sha256:` followed by a digest of its definition. That of the database covers the fingerprints of its elements, in the order of the export. A change to one element changes its fingerprint and that of the database, and no other.
- **File names.** A name of lower-case letters, digits, dots, hyphens and underscores, 120 characters at most, names its file as it is. Any other name has its other characters replaced by underscores, is cut to 120 characters and is followed by a digest of the whole name. So no file leaves its folder and two elements never share one, even on a file system that ignores case.

## Export of a contract

For an `openapi` source, `knowledgeInventory` loads the contract once and returns, with the inventory, its `export`: one element per operation, then one per named schema, in the order of the document.

| Element | Name | Summary | Names | Links | File |
|---|---|---|---|---|---|
| Operation | `METHOD /path` | Its title, its identifier, its tags, its parameters with where each goes and whether it is required, the schemas of its body and, for each response, its status and its schemas | Its identifier and its parameters | The schemas of the contract it refers to | `operations/<name>.json` |
| Schema | Its name in `components.schemas`, or in `definitions` | Its properties with their types, those required, and the values of an enumeration | Its properties | The other schemas it refers to | `schemas/<name>.json` |

- The definition of an element is what the contract writes of it, as JSON.
- An operation holds the parameters of its path, the ones it redefines once. A parameter given by a local `$ref` is the one it points to; every other `$ref` is kept, since a schema is read in its own element.
- A schema named in both `components.schemas` and `definitions` is exported once, as the first writes it.
- The inventory holds the operations only, each with its kind, its identifier and its tags as facts. Its fingerprint is that of the export, so it changes when an operation or a schema does.

## Documents

A `document` source is one file, or a folder of files.

- A source declared as a file is that file, read as Markdown whatever its extension.
- A source declared as a folder is every Markdown file under it, `.md` or `.markdown`. The other files are listed apart and never read.
- A document is read as its sections whatever its format: another format only needs its reader.
- No path leaves the source, and the source stays inside the test repository.

The tools let an agent go by levels instead of reading everything:

| Tool | Arguments | Returns |
|---|---|---|
| `<id>_list_files` | `folder`, the root when left out | The folders of that folder, each with how many documents are under it; its documents, each with its title, its number of headings and its length; the files no reader reads; `truncated` when the folder was too large to be looked at whole |
| `<id>_list_sections` | `file` | The headings of the document, without its text: number, level, title and length of each section |
| `<id>_read_section` | `file`, `number` | The text of the section, with the sections it holds |
| `<id>_read_file` | `file` | The whole text of the document |
| `<id>_search` | `text` | The lines that hold the text, whatever its case, 30 at most: each with its document, and the number and the title of the deepest section that holds it |

`file` may be left out when the source is one document. A text longer than 20,000 characters is cut, with how to read the rest section by section.

`knowledgeInventory` gives the documents of the source, each by its path with its title, its number of headings and its length as facts, and the fingerprint of their paths and texts. It exports nothing: which document or which section is worth an element is for the agent that maps the source to decide.

## The reference of Playwright

Agents that write tests can look up the Playwright API of the exact version the tests run with.

`PlaywrightReference.load(repositoryRoot)` reads the reference of the Playwright API from the packages a test repository installs:

- the type files `playwright-core/types/types.d.ts` and `playwright/types/test.d.ts` document every member of every interface;
- `@playwright/test/package.json` gives the version.

A repository that installs no Playwright has an empty reference.

`playwrightTools(reference)` gives two tools, whose descriptions name the version:

| Tool | What it returns |
|---|---|
| `playwright_search` | The members that match the words — in their name, which counts more, their description or their options —, fifteen at most, each with its name, such as `Locator.filter`, and the first sentence of its description. |
| `playwright_read` | One member whole: its description, how it is declared and each of its options, cut past 8,000 characters. The forms of a method are one member. A name the reference does not have is answered with an error that says so and names the closest members. |
