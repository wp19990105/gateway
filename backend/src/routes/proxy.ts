import type { FastifyPluginAsync } from "fastify";
import { eq } from "drizzle-orm";
import { db } from "../db.js";
import { upstreamLLM, gatewayInstance } from "../schema.js";
import { insertLog, extractModelFromBody } from "../clickhouse.js";
import type { LogData } from "../clickhouse.js";
import settings from "../config.js";
import {
  extractClientIp,
  buildTargetUrl,
  filterProxyHeaders,
  applyAuthMode,
  decodeRequestBody,
  filterResponseHeaders,
  formatProxyError,
  fetchWithRetry,
  extractSessionId,
} from "../utils/proxy-helpers.js";

export const proxyRoutes: FastifyPluginAsync = async (fastify) => {
  // Capture raw body as Buffer for proxy forwarding.
  // Fastify 5 built-in parsers run before catch-all (*), so we must override
  // application/json explicitly to prevent body from being parsed as JSON object.
  const rawBufferOpts = { parseAs: "buffer" as const };
  fastify.addContentTypeParser("application/json", rawBufferOpts, (_req, body, done) => {
    done(null, body as Buffer);
  });
  fastify.addContentTypeParser("*", rawBufferOpts, (_req, body, done) => {
    done(null, body as Buffer);
  });

  fastify.route({
    method: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    url: "/:instanceId/*",
    handler: async (request, reply) => {
      const startTime = Date.now();
      const params = request.params as unknown as { instanceId: string; "*": string };
      const instanceId = params.instanceId;
      const remainingPath = params["*"];

      const rawBody = request.body as Buffer | undefined;
      const clientIp = extractClientIp(
        request.headers["x-forwarded-for"],
        request.headers["x-real-ip"],
        request.ip,
      );

      const callerRequestLine = `${request.method} ${request.url} HTTP/1.1`;

      // Look up instance with upstream via JOIN
      const rows = await db
        .select()
        .from(gatewayInstance)
        .innerJoin(upstreamLLM, eq(gatewayInstance.upstreamId, upstreamLLM.id))
        .where(eq(gatewayInstance.pathPrefix, instanceId));

      const row = rows[0];
      if (!row) {
        const logEntry: LogData = {
          timestamp: new Date(),
          instance_id: instanceId,
          instance_name: "",
          upstream_name: "",
          method: request.method,
          path: request.url,
          request_body: "",
          response_body: "",
          status_code: 502,
          latency_ms: Date.now() - startTime,
          client_ip: clientIp,
          error_msg: "Instance not found",
          request_headers: JSON.stringify(request.headers),
          caller_request_headers: JSON.stringify(request.headers),
          response_headers: "{}",
          caller_request_line: callerRequestLine,
          upstream_request_line: "",
          upstream_response_line: "",
          caller_response_line: "",
          request_id: crypto.randomUUID(),
          upstream_id: "",
          protocol: "",
          model: "",
          stream: 0,
          session_id: "",
        };
        insertLog(logEntry, fastify.log).catch((err) => fastify.log.error("Instance-not-found log error:", err));
        return reply.status(502).send({ detail: "Instance not found" });
      }

      const instance = row.gateway_instance;
      const upstream = row.upstream_llm;

      const analysisConfig = instance.analysisConfig as { enabled: boolean; sessionHeaderName?: string } | null;
      const sessionId = extractSessionId(analysisConfig, request.headers);

      const targetUrl = buildTargetUrl(upstream.baseUrl, remainingPath, request.url);
      const upstreamRequestLine = `${request.method} ${targetUrl} HTTP/1.1`;

      const reqHeaders = filterProxyHeaders(request.headers);

      const callerReqHeadersStr = JSON.stringify(reqHeaders);
      const forwardedHeaders = applyAuthMode(reqHeaders, instance.authMode, upstream.protocol, upstream.apiKey);
      const reqHeadersStr = JSON.stringify(forwardedHeaders);

      const requestBodyStr = decodeRequestBody(rawBody);

      try {
        const upstreamResponse = await fetchWithRetry(
          targetUrl,
          {
            method: request.method,
            headers: forwardedHeaders,
            body: rawBody && rawBody.length > 0 ? new Uint8Array(rawBody) : undefined,
            redirect: "manual",
          },
          settings.upstreamTimeoutMs,
          settings.upstreamRetryCount,
        );

        const resContentType =
          upstreamResponse.headers.get("content-type") || "";

        const resHeaders = filterResponseHeaders(upstreamResponse.headers);

        // Streaming response (SSE)
        if (resContentType.includes("text/event-stream")) {
          reply.raw.writeHead(upstreamResponse.status, resHeaders);

          const reader = upstreamResponse.body!.getReader();
          const chunks: Buffer[] = [];

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              const buf = Buffer.from(value);
              chunks.push(buf);
              reply.raw.write(value);
            }
          } finally {
            reader.releaseLock();
            reply.raw.end();

            const latencyMs = Date.now() - startTime;
            const responseBodyStr = Buffer.concat(chunks).toString("utf-8");
            const upstreamResponseLine = `HTTP/1.1 ${upstreamResponse.status} ${upstreamResponse.statusText}`;
            const callerResponseLine = upstreamResponseLine;
            insertLog({
              timestamp: new Date(),
              instance_id: instanceId,
              instance_name: instance.name,
              upstream_name: upstream.name,
              method: request.method,
              path: request.url,
              request_body: requestBodyStr,
              response_body: responseBodyStr,
              status_code: upstreamResponse.status,
              latency_ms: latencyMs,
              client_ip: clientIp,
              error_msg: "",
              request_headers: reqHeadersStr,
              caller_request_headers: callerReqHeadersStr,
              response_headers: JSON.stringify(resHeaders),
              caller_request_line: callerRequestLine,
              upstream_request_line: upstreamRequestLine,
              upstream_response_line: upstreamResponseLine,
              caller_response_line: callerResponseLine,
              request_id: crypto.randomUUID(),
              upstream_id: upstream.id,
              protocol: upstream.protocol,
              model: extractModelFromBody(requestBodyStr),
              stream: 1,
              session_id: sessionId,
            }, fastify.log).catch((err) => fastify.log.error("Stream log error:", err));
          }
          return;
        }

        // Non-streaming response
        const responseBuffer = Buffer.from(
          await upstreamResponse.arrayBuffer()
        );
        let responseBodyStr = "";
        if (responseBuffer.length > 0) {
          try {
            responseBodyStr = new TextDecoder().decode(responseBuffer);
          } catch {
            responseBodyStr = responseBuffer.toString();
          }
        }

        const latencyMs = Date.now() - startTime;
        const upstreamResponseLine = `HTTP/1.1 ${upstreamResponse.status} ${upstreamResponse.statusText}`;
        const callerResponseLine = upstreamResponseLine;

        reply
          .status(upstreamResponse.status)
          .headers(resHeaders)
          .send(responseBuffer);

        insertLog({
          timestamp: new Date(),
          instance_id: instanceId,
          instance_name: instance.name,
          upstream_name: upstream.name,
          method: request.method,
          path: request.url,
          request_body: requestBodyStr,
          response_body: responseBodyStr,
          status_code: upstreamResponse.status,
          latency_ms: latencyMs,
          client_ip: clientIp,
          error_msg: "",
          request_headers: reqHeadersStr,
          caller_request_headers: callerReqHeadersStr,
          response_headers: JSON.stringify(resHeaders),
          caller_request_line: callerRequestLine,
          upstream_request_line: upstreamRequestLine,
          upstream_response_line: upstreamResponseLine,
          caller_response_line: callerResponseLine,
          request_id: crypto.randomUUID(),
          upstream_id: upstream.id,
          protocol: upstream.protocol,
          model: extractModelFromBody(requestBodyStr),
          stream: 0,
          session_id: sessionId,
        }, fastify.log).catch((err) => fastify.log.error("Non-stream log error:", err));

        return;
      } catch (err) {
        const { errorMsg, statusCode } = formatProxyError(err, targetUrl);
        const latencyMs = Date.now() - startTime;

        insertLog({
          timestamp: new Date(),
          instance_id: instanceId,
          instance_name: instance.name,
          upstream_name: upstream.name,
          method: request.method,
          path: request.url,
          request_body: requestBodyStr,
          response_body: "",
          status_code: statusCode,
          latency_ms: latencyMs,
          client_ip: clientIp,
          error_msg: errorMsg,
          request_headers: reqHeadersStr,
          caller_request_headers: callerReqHeadersStr,
          response_headers: "{}",
          caller_request_line: callerRequestLine,
          upstream_request_line: upstreamRequestLine,
          upstream_response_line: "",
          caller_response_line: "",
          request_id: crypto.randomUUID(),
          upstream_id: upstream.id,
          protocol: upstream.protocol,
          model: extractModelFromBody(requestBodyStr),
          stream: 0,
          session_id: sessionId,
        }, fastify.log).catch((err) => fastify.log.error("Error log write failed:", err));

        return reply.status(statusCode).send({ detail: errorMsg });
      }
    },
  });
};
