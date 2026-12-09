# @open-qa-stack/cli

**English** · [Français](../../../../fr/contributing/packages/cli/README.md)

The `oqas` command: Open QA Stack in a terminal. It opens and runs sessions, follows them, and serves the console, all on the database of the instance. How to use it is told in [the `oqas` command](../../../use/command.md); this page says how it is built.

```sh
oqas        # a conversation that does it all on one screen
oqas --ui   # the console, in a browser
```

## What it is

The command holds no rule of a session. It is a presentation of [the operations on sessions](../../engine.md#the-operations-on-sessions) of `@open-qa-stack/engine`, on the database of the instance, which [`@open-qa-stack/store`](../../database.md) assembles for it as for the API.

| How you start it | What it does |
|---|---|
| With a command | Opens a session and runs it in its own process, or reads, follows, speaks to and interrupts the sessions another process runs. |
| Without a command, in a terminal | Opens a conversation that does all of it on one screen, drawn with [Ink](https://github.com/vadimdemedes/ink). |
| With `--ui` | Serves the console in a browser, by starting in its own process the application of [`@open-qa-stack/api`](../../../api/running.md#starting-the-api-from-a-program) on the same database. |
