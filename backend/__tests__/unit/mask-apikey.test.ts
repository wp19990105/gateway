import { describe, it, expect } from "vitest";
import { maskApiKey, maskUpstreamApiKey } from "../../src/routes/admin";

describe("maskApiKey", () => {
  it("[UT-BE-ADMIN-mask-api-key] returns ****** for any input", () => {
    expect(maskApiKey("sk-12345")).toBe("******");
    expect(maskApiKey("")).toBe("******");
    expect(maskApiKey("anything")).toBe("******");
  });
});

describe("maskUpstreamApiKey", () => {
  it("[UT-BE-ADMIN-mask-upstream] masks apiKey field and preserves others", () => {
    const upstream = { id: "1", name: "OpenAI", apiKey: "sk-secret", protocol: "openai" };
    const result = maskUpstreamApiKey(upstream);
    expect(result).toEqual({
      id: "1",
      name: "OpenAI",
      apiKey: "******",
      protocol: "openai",
    });
  });

  it("[UT-BE-ADMIN-mask-upstream-no-key] handles object without apiKey", () => {
    const upstream = { id: "1", name: "Test" };
    const result = maskUpstreamApiKey(upstream);
    expect(result).toEqual({ id: "1", name: "Test", apiKey: "******" });
  });
});
