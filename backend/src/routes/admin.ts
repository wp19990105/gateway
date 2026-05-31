import type { FastifyPluginAsync, FastifyError } from "fastify";
import { ZodError } from "zod";
import { eq, desc } from "drizzle-orm";
import { db } from "../db.js";
import { upstreamLLM, gatewayInstance } from "../schema.js";
import {
  upstreamCreateSchema,
  upstreamUpdateSchema,
  instanceCreateSchema,
  instanceUpdateSchema,
  logQuerySchema,
} from "../validation.js";
import { queryLogs, queryLogById } from "../clickhouse.js";

export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.setErrorHandler((error: FastifyError, _request, reply) => {
    if (error instanceof ZodError || error.validation) {
      return reply.status(400).send({ error: error.message });
    }
    return reply.send(error);
  });

  // ========== Upstream routes ==========

  fastify.post("/upstreams", async (request, reply) => {
    const { name, protocol, base_url, api_key } =
      upstreamCreateSchema.parse(request.body);
    const [upstream] = await db
      .insert(upstreamLLM)
      .values({ name, protocol, baseUrl: base_url, apiKey: api_key })
      .returning();
    reply.status(201);
    return upstream;
  });

  fastify.get("/upstreams", async () => {
    return db.select().from(upstreamLLM).orderBy(desc(upstreamLLM.createdAt));
  });

  fastify.get<{ Params: { id: string } }>(
    "/upstreams/:id",
    async (request, reply) => {
      const [upstream] = await db
        .select()
        .from(upstreamLLM)
        .where(eq(upstreamLLM.id, request.params.id));
      if (!upstream) {
        reply.status(404);
        return { detail: "Upstream not found" };
      }
      return upstream;
    }
  );

  fastify.put<{ Params: { id: string } }>(
    "/upstreams/:id",
    async (request, reply) => {
      const raw = upstreamUpdateSchema.parse(request.body);
      const data: Record<string, unknown> = { updatedAt: new Date() };
      if (raw.name !== undefined) data.name = raw.name;
      if (raw.protocol !== undefined) data.protocol = raw.protocol;
      if (raw.base_url !== undefined) data.baseUrl = raw.base_url;
      if (raw.api_key !== undefined) data.apiKey = raw.api_key;

      const [upstream] = await db
        .update(upstreamLLM)
        .set(data)
        .where(eq(upstreamLLM.id, request.params.id))
        .returning();
      if (!upstream) {
        reply.status(404);
        return { detail: "Upstream not found" };
      }
      return upstream;
    }
  );

  fastify.delete<{ Params: { id: string } }>(
    "/upstreams/:id",
    async (request, reply) => {
      const [upstream] = await db
        .delete(upstreamLLM)
        .where(eq(upstreamLLM.id, request.params.id))
        .returning();
      if (!upstream) {
        reply.status(404);
        return { detail: "Upstream not found" };
      }
      reply.status(204);
    }
  );

  // ========== Instance routes ==========

  fastify.post("/instances", async (request, reply) => {
    const { name, upstream_id, auth_mode } =
      instanceCreateSchema.parse(request.body);
    const [instance] = await db
      .insert(gatewayInstance)
      .values({ name, upstreamId: upstream_id, authMode: auth_mode })
      .returning();
    reply.status(201);
    return instance;
  });

  fastify.get("/instances", async () => {
    return db
      .select()
      .from(gatewayInstance)
      .orderBy(desc(gatewayInstance.createdAt));
  });

  fastify.get<{ Params: { id: string } }>(
    "/instances/:id",
    async (request, reply) => {
      const [instance] = await db
        .select()
        .from(gatewayInstance)
        .where(eq(gatewayInstance.id, request.params.id));
      if (!instance) {
        reply.status(404);
        return { detail: "Instance not found" };
      }
      return instance;
    }
  );

  fastify.put<{ Params: { id: string } }>(
    "/instances/:id",
    async (request, reply) => {
      const raw = instanceUpdateSchema.parse(request.body);
      const data: Record<string, unknown> = { updatedAt: new Date() };
      if (raw.name !== undefined) data.name = raw.name;
      if (raw.upstream_id !== undefined) data.upstreamId = raw.upstream_id;
      if (raw.auth_mode !== undefined) data.authMode = raw.auth_mode;

      const [instance] = await db
        .update(gatewayInstance)
        .set(data)
        .where(eq(gatewayInstance.id, request.params.id))
        .returning();
      if (!instance) {
        reply.status(404);
        return { detail: "Instance not found" };
      }
      return instance;
    }
  );

  fastify.delete<{ Params: { id: string } }>(
    "/instances/:id",
    async (request, reply) => {
      const [instance] = await db
        .delete(gatewayInstance)
        .where(eq(gatewayInstance.id, request.params.id))
        .returning();
      if (!instance) {
        reply.status(404);
        return { detail: "Instance not found" };
      }
      reply.status(204);
    }
  );

  // ========== Log routes ==========

  fastify.get("/logs", async (request) => {
    const params = logQuerySchema.parse(request.query);
    return queryLogs(params);
  });

  fastify.get<{ Params: { requestId: string } }>(
    "/logs/:requestId",
    async (request, reply) => {
      const row = await queryLogById(request.params.requestId);
      if (!row) {
        reply.status(404);
        return { detail: "Log not found" };
      }
      return row;
    }
  );
};
