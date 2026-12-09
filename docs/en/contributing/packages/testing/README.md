# @open-qa-stack/testing

**English** · [Français](../../../../fr/contributing/packages/testing/README.md)

The helpers the tests of the other packages share. A private package: it is never published, and only tests import it. It keeps every test off the network, and gives a test what it would otherwise rebuild: a model to talk to, a site to visit, a repository to run on.

```ts
import { closedPort, scriptedServer, testSite } from "@open-qa-stack/testing";
```

## What it offers

| Entry | What it gives a test |
|---|---|
| `@open-qa-stack/testing` | A scripted model server, a local test site, a closed port, the lines a run writes to its journal and its traces, and the memories of the agents kept in memory (`KeptMemories`). |
| `@open-qa-stack/testing/loopback-only` | A guard that keeps every test on the loopback interface. |
| `@open-qa-stack/testing/test-repository` | What the tests of a run share, whatever hosts the engine: a test repository, the replies of a model scripted for the whole chain, and the doubles of npm and Playwright. |
| `@open-qa-stack/testing/fixture-repository` | The same repository, replies and doubles, for the tests another test runner starts. Those tests say where the repository is made and what it targets. |

A test imports nothing from the test folder of another package: what tests share lives here. See [package boundaries](../../README.md#package-boundaries).
