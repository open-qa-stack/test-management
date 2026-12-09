# @open-qa-stack/tools

The tools agents call during a session, outside the agent core. Every tool is a `ToolDefinition` of `@open-qa-stack/domain`: a name, a description written for the model, a JSON Schema for its arguments, `execute`, and `browserAction` when each call counts against the task's action limit. The harness runs any such tool; it depends on none of them.

| Folder | Tools |
|---|---|
| `src/browser/` | Explore and act on an application's user interface with Playwright — see [docs/browser-tools.md](../../../agents/browser-tools.md). |
| `src/api/` | Call the API of an application, each call numbered as an action, its answer kept, and the lines of a Playwright test that make it again — see [docs/api-tools.md](../../../agents/api-tools.md). |
| `src/openapi/` | Read the operations of an OpenAPI contract. |
| `src/postgresql/` | Read the catalog and the data of a PostgreSQL database, read-only and bounded, and try the statements of a cleanup in a transaction always rolled back. |
| `src/document/` | Read a document of the test repository, section by section. |
| `src/source-code/` | List, search, read and outline the source code of an application in the languages of the tree-sitter build of VS Code (C#, Java, JavaScript, TypeScript, Python, Go, Rust, PHP, Ruby, C++…), and read its git history or run commands in it, as the configuration allows. `moduleSyntax(text)` parses a TypeScript file with the same grammar and gives its first syntax error or the modules it imports; `testDigests(text)` gives the SHA-256 of each test of a file of tests, by its titles, read as code without its comments nor its layout. `blockSources(root, layout)` reads the blocks folder of each application with the compiler of TypeScript — the functions each file exports, with the title of the step its body returns, its inputs, its output and its documentation comment — and what the files of tests and of journeys import. |
| `src/memory/` | Keep what the agents learned and find it again: `remember`, a text of 600 characters at most, and `recall`, 30 memories at most. |
| `src/playwright/` | Read the reference of the Playwright the test repository installs: `playwright_search` and `playwright_read` — see [docs/knowledge-tools.md](../../../agents/knowledge-tools.md#the-reference-of-playwright). |
| `src/logs/` | Read the lines a service logged from an instant, in a file or a container, masked and bounded. |
| `src/common/` | What several kinds of tools share: tool names, files of the test repository. |

`browserTools(applications, access)` gives the browser tools of a session; `apiTools(applications, access)` gives the tool that calls the API of each application that has one; `knowledgeTools(knowledge, access)` gives the tools of the declared knowledge sources — see [docs/knowledge-tools.md](../../../agents/knowledge-tools.md). A new kind of tool gets its own folder and is exported from `src/index.ts`.
