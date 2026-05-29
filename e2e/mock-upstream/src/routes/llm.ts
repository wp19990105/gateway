import type { FastifyPluginAsync } from "fastify";
import { getConfig } from "../services/config-store.js";
import { extractUserMessage, findFirstMatch } from "../services/rule-engine.js";
import {
  buildFullResponse,
  buildOpenAIChunk,
  openAIEndMarker,
  buildAnthropicStreamStart,
  buildAnthropicChunk,
  buildAnthropicStreamEnd,
  getStreamHeaders,
  detectApiType,
  sleep,
} from "../services/response-formatter.js";
import { trackRequest } from "../services/request-tracker.js";

export const llmRoutes: FastifyPluginAsync = async (app) => {
  async function handleLLM(req: any, reply: any) {
    const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
    const apiType = detectApiType(pathname);

    // Track request
    const bodyStr = req.body
      ? typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body)
      : "";
    trackRequest(req.method, req.url, req.headers as Record<string, string>, bodyStr);

    // Extract user message
    const userMessage = extractUserMessage(req.body);

    // Match config rules
    const rules = getConfig().rules;
    const matchedRule = findFirstMatch(rules, { pathname, userMessage });

    const responseText = matchedRule?.responseText ?? getConfig().defaultResponse;
    const statusCode = matchedRule?.statusCode ?? 200;
    const shouldStream = req.body?.stream === true;

    // Non-streaming
    if (!shouldStream) {
      if (statusCode !== 200) {
        return reply
          .status(statusCode)
          .type("application/json")
          .send(Buffer.from(responseText));
      }
      const full = buildFullResponse(responseText, apiType);
      return reply.status(statusCode).send(full);
    }

    // Streaming (SSE)
    const headers = getStreamHeaders();
    reply.raw.writeHead(statusCode, headers);

    if (apiType === "anthropic") {
      reply.raw.write(buildAnthropicStreamStart());
      for (const char of responseText) {
        reply.raw.write(buildAnthropicChunk(char));
        await sleep(20);
      }
      reply.raw.write(buildAnthropicStreamEnd(responseText));
    } else {
      for (const char of responseText) {
        reply.raw.write(buildOpenAIChunk(char));
        await sleep(20);
      }
      reply.raw.write(openAIEndMarker);
    }
    reply.raw.end();
  }

  app.post("/v1/chat/completions", handleLLM);
  app.post("/v1/messages", handleLLM);
};
