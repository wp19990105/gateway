import type { FastifyPluginAsync, FastifyError } from "fastify";
import { ZodError } from "zod";
import { eq, desc } from "drizzle-orm";
import { db } from "../db.js";
import { upstreamLLM, gatewayInstance } from "../schema.js";
import {
  upstreamCreateJsonSchema,
  upstreamUpdateJsonSchema,
  instanceCreateJsonSchema,
  instanceUpdateJsonSchema,
  logQueryJsonSchema,
  sessionRequestQueryJsonSchema,
} from "../validation.js";
import { queryLogs, queryLogById, getInstanceStats, querySessions, querySessionRequests } from "../clickhouse.js";
import { computeTimeline, generateSequenceDSL } from "../timeline.js";

function maskApiKey(key: string): string {
  if (key.length <= 4) return "****";
  return "****" + key.slice(-4);
}

function maskUpstreamApiKey(upstream: Record<string, unknown>): Record<string, unknown> {
  return { ...upstream, apiKey: maskApiKey(String(upstream.apiKey ?? "")) };
}

export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.setErrorHandler((error: FastifyError, _request, reply) => {
    if (error instanceof ZodError || error.validation) {
      return reply.status(400).send({ error: error.message });
    }
    return reply.send(error);
  });

  // ========== Upstream routes ==========

  fastify.post("/upstreams", {
    schema: {
      body: upstreamCreateJsonSchema,
      tags: ["Upstreams"],
      summary: "Create upstream LLM provider",
    },
  }, async (request, reply) => {
    const { name, protocol, base_url, api_key } = request.body as {
      name: string; protocol: string; base_url: string; api_key: string;
    };
    const [upstream] = await db
      .insert(upstreamLLM)
      .values({ name, protocol, baseUrl: base_url, apiKey: api_key })
      .returning();
    reply.status(201);
    return maskUpstreamApiKey(upstream);
  });

  fastify.get("/upstreams", {
    schema: {
      tags: ["Upstreams"],
      summary: "List all upstream providers",
    },
  }, async () => {
    const upstreams = await db.select().from(upstreamLLM).orderBy(desc(upstreamLLM.createdAt));
    return upstreams.map(maskUpstreamApiKey);
  });

  fastify.get("/upstreams/:id", {
    schema: {
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Upstreams"],
      summary: "Get upstream by ID",
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const [upstream] = await db
      .select()
      .from(upstreamLLM)
      .where(eq(upstreamLLM.id, id));
    if (!upstream) {
      reply.status(404);
      return { detail: "Upstream not found" };
    }
    return maskUpstreamApiKey(upstream);
  });

  fastify.put("/upstreams/:id", {
    schema: {
      body: upstreamUpdateJsonSchema,
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Upstreams"],
      summary: "Update upstream",
    },
  }, async (request, reply) => {
    const raw = request.body as Record<string, unknown>;
    const { id } = request.params as { id: string };
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (raw.name !== undefined) data.name = raw.name;
    if (raw.protocol !== undefined) data.protocol = raw.protocol;
    if (raw.base_url !== undefined) data.baseUrl = raw.base_url;
    if (raw.api_key !== undefined) data.apiKey = raw.api_key;

    const [upstream] = await db
      .update(upstreamLLM)
      .set(data)
      .where(eq(upstreamLLM.id, id))
      .returning();
    if (!upstream) {
      reply.status(404);
      return { detail: "Upstream not found" };
    }
    return maskUpstreamApiKey(upstream);
  });

  fastify.delete("/upstreams/:id", {
    schema: {
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Upstreams"],
      summary: "Delete upstream",
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const refs = await db
      .select()
      .from(gatewayInstance)
      .where(eq(gatewayInstance.upstreamId, id));
    if (refs.length > 0) {
      reply.status(400);
      return { detail: `无法删除：有 ${refs.length} 个网关实例正在使用该上游` };
    }

    const [upstream] = await db
      .delete(upstreamLLM)
      .where(eq(upstreamLLM.id, id))
      .returning();
    if (!upstream) {
      reply.status(404);
      return { detail: "Upstream not found" };
    }
    reply.status(204);
  });

  // ========== Instance routes ==========

  fastify.post("/instances", {
    schema: {
      body: instanceCreateJsonSchema,
      tags: ["Instances"],
      summary: "Create gateway instance",
    },
  }, async (request, reply) => {
    const { name, upstream_id, auth_mode, analysis_config } = request.body as {
      name: string; upstream_id: string; auth_mode: string; analysis_config?: { enabled: boolean; sessionHeaderName?: string } | null;
    };
    const [instance] = await db
      .insert(gatewayInstance)
      .values({
        name,
        upstreamId: upstream_id,
        authMode: auth_mode,
        analysisConfig: analysis_config ?? null,
      })
      .returning();
    reply.status(201);
    return instance;
  });

  fastify.get("/instances", {
    schema: {
      tags: ["Instances"],
      summary: "List all gateway instances with 30-day request stats",
    },
  }, async () => {
    const instances = await db
      .select()
      .from(gatewayInstance)
      .orderBy(desc(gatewayInstance.createdAt));

    const pathPrefixes = instances.map((i) => i.pathPrefix).filter((p): p is string => p !== null);
    const statsMap = new Map<string, { requestCount30d: number; lastRequestAt: string | null }>();
    try {
      const stats = await getInstanceStats(pathPrefixes);
      for (const s of stats) {
        statsMap.set(s.instance_id, {
          requestCount30d: parseInt(s.request_count, 10),
          lastRequestAt: s.last_request_at,
        });
      }
    } catch {
      // ClickHouse unavailable, return zeros
    }

    return instances.map((i) => {
      const stat = i.pathPrefix ? statsMap.get(i.pathPrefix) : undefined;
      return {
        ...i,
        requestCount30d: stat?.requestCount30d ?? 0,
        lastRequestAt: stat?.lastRequestAt ?? null,
      };
    });
  });

  fastify.get("/instances/:id", {
    schema: {
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Instances"],
      summary: "Get gateway instance by ID",
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const [instance] = await db
      .select()
      .from(gatewayInstance)
      .where(eq(gatewayInstance.id, id));
    if (!instance) {
      reply.status(404);
      return { detail: "Instance not found" };
    }
    return instance;
  });

  fastify.put("/instances/:id", {
    schema: {
      body: instanceUpdateJsonSchema,
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Instances"],
      summary: "Update gateway instance",
    },
  }, async (request, reply) => {
    const raw = request.body as Record<string, unknown>;
    const { id } = request.params as { id: string };
    const data: Record<string, unknown> = { updatedAt: new Date() };
    if (raw.name !== undefined) data.name = raw.name;
    if (raw.upstream_id !== undefined) data.upstreamId = raw.upstream_id;
    if (raw.auth_mode !== undefined) data.authMode = raw.auth_mode;
    if (raw.analysis_config !== undefined) data.analysisConfig = raw.analysis_config;

    const [instance] = await db
      .update(gatewayInstance)
      .set(data)
      .where(eq(gatewayInstance.id, id))
      .returning();
    if (!instance) {
      reply.status(404);
      return { detail: "Instance not found" };
    }
    return instance;
  });

  fastify.delete("/instances/:id", {
    schema: {
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      tags: ["Instances"],
      summary: "Delete gateway instance",
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const [instance] = await db
      .delete(gatewayInstance)
      .where(eq(gatewayInstance.id, id))
      .returning();
    if (!instance) {
      reply.status(404);
      return { detail: "Instance not found" };
    }
    reply.status(204);
  });

  // ========== Log routes ==========

  fastify.get("/logs", {
    schema: {
      querystring: logQueryJsonSchema,
      tags: ["Logs"],
      summary: "Query request logs with filters and pagination",
    },
  }, async (request) => {
    return queryLogs(request.query as {
      start_time?: string;
      end_time?: string;
      status_code?: number;
      instance_id?: string;
      path_search?: string;
      page: number;
      page_size: number;
    });
  });

  fastify.get("/logs/:requestId", {
    schema: {
      params: { type: "object", properties: { requestId: { type: "string" } }, required: ["requestId"] } as const,
      querystring: { type: "object", properties: { timeline: { type: "string" } } } as const,
      tags: ["Logs"],
      summary: "Get log detail with optional execution timeline",
    },
  }, async (request, reply) => {
    const { requestId } = request.params as { requestId: string };
    const row = await queryLogById(requestId);
    if (!row) {
      reply.status(404);
      return { detail: "Log not found" };
    }

    if ((request.query as { timeline?: string }).timeline === 'true') {
      const events = computeTimeline(
        String((row as Record<string, unknown>).request_body ?? ''),
        String((row as Record<string, unknown>).response_body ?? ''),
        String((row as Record<string, unknown>).protocol ?? ''),
        String((row as Record<string, unknown>).path ?? ''),
      );
      const timeline_dsl = generateSequenceDSL(events);
      return { ...row, timeline: events, timeline_dsl };
    }

    return row;
  });

  // ========== Session / Analysis routes ==========

  fastify.get("/instances/:id/analysis/sessions", {
    schema: {
      params: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } as const,
      querystring: {
        type: "object",
        properties: {
          page: { type: "integer", minimum: 1, default: 1 },
          page_size: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        },
      } as const,
      tags: ["Sessions"],
      summary: "List session summaries for an instance",
    },
  }, async (request) => {
    const { id } = request.params as { id: string };
    const { page = 1, page_size = 20 } = request.query as { page?: number; page_size?: number };
    return querySessions({ instance_id: id, page, page_size });
  });

  fastify.get("/analysis/sessions/requests", {
    schema: {
      querystring: sessionRequestQueryJsonSchema,
      tags: ["Sessions"],
      summary: "List requests within a session",
    },
  }, async (request) => {
    return querySessionRequests(request.query as {
      session_id: string;
      instance_id: string;
      page: number;
      page_size: number;
    });
  });
};
