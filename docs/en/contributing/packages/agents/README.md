# @open-qa-stack/agents

**English** · [Français](../../../../fr/contributing/packages/agents/README.md)

This package holds the agents of the product. Each agent is a loop on an `AgentRuntime`, the runtime that opens the sessions of the agents (see [Agent runtime](../../agent-runtime.md)).

| Agent | What it does | More |
|---|---|---|
| Receptionist | Reads what a session asks first. It answers from the tests of the repository, found with `find_tests` and read with `read_test`, or has the tests asked for designed with `design_tests`, at the levels it chooses. | |
| Cartographer | Maps an application into a knowledge base. | [Cartographer](../../../agents/cartographer.md) |
| Designer | Writes Playwright tests from the knowledge base on a new local branch, with the agents that review its plans and its tests and the arbiter that answers its questions. | [Designer](../../../agents/designer.md) |
| Failure analyst | Reads the tests that failed in an execution and gives for each, with `give_readings`, a qualification, a confidence and its sources. It looks at the screenshot of the failure with `view_screenshot` when its model reads images. | |
