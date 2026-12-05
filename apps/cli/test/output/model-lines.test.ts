import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { modelOfArguments } from "../../src/output/model-lines.ts";

describe("the connection oqas model set is given", () => {
  it("reaches Anthropic by its native API, by its name or its address, and the others by their OpenAI-compatible API", () => {
    const anthropic = {
      mode: "provider-key",
      provider: "anthropic",
      baseUrl: "https://api.anthropic.com",
      model: "small-model",
      apiKeyEnv: "ANTHROPIC_API_KEY",
    };
    assert.deepEqual(modelOfArguments({ github: false, provider: "anthropic", model: "small-model" }), anthropic);
    assert.deepEqual(modelOfArguments({ github: false, provider: "https://api.anthropic.com/", model: "small-model" }), anthropic);
    assert.equal((modelOfArguments({ github: false, provider: "Mistral AI", model: "m" }) as { provider: string }).provider, "openai");
  });
});
