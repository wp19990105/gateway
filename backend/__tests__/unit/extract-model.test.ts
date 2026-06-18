import { describe, it, expect } from "vitest";
import { extractModelFromBody } from "../../src/clickhouse";

describe("extractModelFromBody", () => {
  it("[UT-BE-CLICK-extract-model-valid] extracts model from valid JSON body", () => {
    expect(extractModelFromBody('{"model":"gpt-4","messages":[]}')).toBe("gpt-4");
    expect(extractModelFromBody('{"model":"claude-3-opus"}')).toBe("claude-3-opus");
  });

  it("[UT-BE-CLICK-extract-model-empty] returns empty string for empty or invalid input", () => {
    expect(extractModelFromBody("")).toBe("");
    expect(extractModelFromBody("not json")).toBe("");
    expect(extractModelFromBody("null")).toBe("");
    expect(extractModelFromBody("[]")).toBe("");
  });

  it("[UT-BE-CLICK-extract-model-no-model] returns empty when model field is missing", () => {
    expect(extractModelFromBody('{"messages":[]}')).toBe("");
    expect(extractModelFromBody("{}")).toBe("");
  });
});
