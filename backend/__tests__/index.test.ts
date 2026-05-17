import { buildFullApp } from "./helpers.js";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildFullApp();
});

afterAll(async () => {
  await app.close();
});

describe("GET /health", () => {
  it("returns 200 with ok status when all services are healthy", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty("status", "ok");
    expect(body).toHaveProperty("postgres", "ok");
    expect(body).toHaveProperty("clickhouse", "ok");
  });
});
