# @open-qa-stack/check

**English** · [Français](../../../../fr/contributing/packages/check/README.md)

The commands that tell whether a commit can be delivered and published. You run them at the root of the workspace, before you push.

```sh
pnpm check   # can this commit be delivered?
pnpm scan    # does it hold anything that must not be published?
```

| Command | What it does | Details |
|---|---|---|
| `pnpm check` | Typechecks, lints, checks the format, builds, checks the coverage directives and the secrets, then runs the tests and their coverage. | [Checking a change](../../README.md#checking-a-change) |
| `pnpm scan` | Looks for secrets in the files of the index, and in commits when you name them. | [Scanning before publishing](../../README.md#scanning-before-publishing) |
