import { describe, it, expect } from "vitest";

describe("config settings", () => {
  it("settings object has expected defaults", async () => {
    const settings = (await import("../../src/config")).default;
    expect(settings.gatewayBasePath).toBe("/gateway");
    expect(settings.upstreamTimeoutMs).toBeGreaterThan(0);
    expect(settings.postgresHost).toBeDefined();
    expect(settings.clickhouseHost).toBeDefined();
    expect(settings.postgresPort).toBeGreaterThan(0);
    expect(settings.clickhousePort).toBeGreaterThan(0);
  });

  it("DATABASE_URL is constructed from settings", async () => {
    const mod = await import("../../src/config");
    expect(mod.DATABASE_URL).toContain("postgresql://");
  });
});
