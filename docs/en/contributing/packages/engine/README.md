# @open-qa-stack/engine

**English** · [Français](../../../../fr/contributing/packages/engine/README.md)

The application core of Open QA Stack: every rule of the product, written once. A command line and a REST API are only presentations that plug the engine into its ports and call its operations. The whole story is on [the engine page](../../engine.md).

What it holds:

- **The run**, from the configuration to the summary: it maps the target application, designs Playwright tests on a new local branch, runs them and gives a verdict per test.
- **The operations on the sessions of an instance**: open one, speak to it, interrupt it, follow it. Each session runs in the process that opened it, and the processes of an instance meet in its database.
- **The operations on its configuration**, kept in the database as revisions in step with `oqas.json`.
- **The operations on the documents** uploaded to its knowledge sources, kept in the database too.
- **The operations on the tests of the repository** and their executions, whose failures the analyst reads; on the browsers of the instance; and on the campaigns.
