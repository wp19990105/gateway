import { describe, it, expect } from "vitest";
import {
  upstreamCreateSchema,
  upstreamUpdateSchema,
  instanceCreateSchema,
  instanceUpdateSchema,
  logQuerySchema,
  analysisConfigSchema,
  toJsonSchema,
} from "../../src/validation";

describe("upstreamCreateSchema", () => {
  it("[UT-BE-VALID-upstream-create-valid] accepts valid openai upstream", () => {
    const result = upstreamCreateSchema.safeParse({
      name: "OpenAI",
      protocol: "openai",
      base_url: "https://api.openai.com",
      api_key: "sk-123",
    });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-upstream-create-valid-anthropic] accepts valid anthropic upstream", () => {
    const result = upstreamCreateSchema.safeParse({
      name: "Claude",
      protocol: "anthropic",
      base_url: "https://api.anthropic.com",
      api_key: "sk-456",
    });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-upstream-create-invalid-protocol] rejects invalid protocol", () => {
    const result = upstreamCreateSchema.safeParse({
      name: "Test",
      protocol: "invalid",
      base_url: "http://x.com",
      api_key: "sk",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-upstream-create-empty-name] rejects empty name", () => {
    const result = upstreamCreateSchema.safeParse({
      name: "",
      protocol: "openai",
      base_url: "http://x.com",
      api_key: "sk",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-upstream-create-name-too-long] rejects name over 200 chars", () => {
    const result = upstreamCreateSchema.safeParse({
      name: "x".repeat(201),
      protocol: "openai",
      base_url: "http://x.com",
      api_key: "sk",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-upstream-create-missing-fields] rejects missing required fields", () => {
    const result = upstreamCreateSchema.safeParse({ name: "Test" });
    expect(result.success).toBe(false);
  });
});

describe("upstreamUpdateSchema", () => {
  it("[UT-BE-VALID-upstream-update-partial] accepts partial update", () => {
    const result = upstreamUpdateSchema.safeParse({ name: "Updated" });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-upstream-update-empty] accepts empty object (all fields optional)", () => {
    const result = upstreamUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });
});

describe("instanceCreateSchema", () => {
  it("[UT-BE-VALID-instance-create-valid] accepts valid fixed-mode instance", () => {
    const result = instanceCreateSchema.safeParse({
      name: "My Instance",
      upstream_id: crypto.randomUUID(),
      auth_mode: "fixed",
    });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-instance-create-passthrough] accepts passthrough mode", () => {
    const result = instanceCreateSchema.safeParse({
      name: "Passthrough",
      upstream_id: crypto.randomUUID(),
      auth_mode: "passthrough",
    });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-instance-create-invalid-auth] rejects invalid auth_mode", () => {
    const result = instanceCreateSchema.safeParse({
      name: "Bad",
      upstream_id: crypto.randomUUID(),
      auth_mode: "invalid",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-instance-create-missing-upstream] rejects missing upstream_id", () => {
    const result = instanceCreateSchema.safeParse({
      name: "Test",
      auth_mode: "passthrough",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-instance-create-invalid-upstream-id] rejects non-UUID upstream_id", () => {
    const result = instanceCreateSchema.safeParse({
      name: "Test",
      upstream_id: "not-a-uuid",
      auth_mode: "fixed",
    });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-instance-create-with-analysis] accepts instance with analysis config", () => {
    const result = instanceCreateSchema.safeParse({
      name: "Analytics",
      upstream_id: crypto.randomUUID(),
      auth_mode: "passthrough",
      analysis_config: { enabled: true, sessionHeaderName: "x-session-id" },
    });
    expect(result.success).toBe(true);
  });
});

describe("instanceUpdateSchema", () => {
  it("[UT-BE-VALID-instance-update-partial] accepts partial update", () => {
    const result = instanceUpdateSchema.safeParse({ name: "Updated" });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-instance-update-empty] accepts empty object", () => {
    const result = instanceUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });
});

describe("logQuerySchema", () => {
  it("[UT-BE-VALID-log-query-defaults] coerses page and page_size to numbers", () => {
    const result = logQuerySchema.safeParse({ page: "1", page_size: "20" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.page_size).toBe(20);
    }
  });

  it("[UT-BE-VALID-log-query-status-code] coerses status_code to number", () => {
    const result = logQuerySchema.safeParse({ status_code: "502" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status_code).toBe(502);
    }
  });
});

describe("analysisConfigSchema", () => {
  it("[UT-BE-VALID-analysis-disabled] accepts disabled config without sessionHeaderName", () => {
    const result = analysisConfigSchema.safeParse({ enabled: false });
    expect(result.success).toBe(true);
  });

  it("[UT-BE-VALID-analysis-enabled-no-header] rejects enabled without sessionHeaderName", () => {
    const result = analysisConfigSchema.safeParse({ enabled: true });
    expect(result.success).toBe(false);
  });

  it("[UT-BE-VALID-analysis-enabled-with-header] accepts enabled with sessionHeaderName", () => {
    const result = analysisConfigSchema.safeParse({
      enabled: true,
      sessionHeaderName: "x-session-id",
    });
    expect(result.success).toBe(true);
  });
});

describe("toJsonSchema", () => {
  it("[UT-BE-VALID-to-json-schema] converts Zod schema to JSON schema object", () => {
    const jsonSchema = toJsonSchema(upstreamCreateSchema);
    expect(jsonSchema).toHaveProperty("type", "object");
    expect(jsonSchema).toHaveProperty("properties");
  });
});
