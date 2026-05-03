import { createServer, type IncomingMessage, type ServerResponse } from "http";

interface ResponseRule {
  pathPattern: string;
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  delayMs: number;
  contentType: string;
}

const defaultRule: ResponseRule = {
  pathPattern: "*",
  statusCode: 200,
  headers: {},
  body: JSON.stringify({
    id: "chatcmpl-mock",
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: "mock-model",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: "Mock response from upstream" },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
  }),
  delayMs: 0,
  contentType: "application/json",
};

const sseRule: ResponseRule = {
  pathPattern: "/sse*",
  statusCode: 200,
  headers: {
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  },
  body: "",
  delayMs: 0,
  contentType: "text/event-stream",
};

let rules: ResponseRule[] = [];
// Track received requests for inspection in tests
interface TrackedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  timestamp: string;
}
const requests: TrackedRequest[] = [];

function findRule(pathname: string): ResponseRule {
  // Check exact-match rules first (excluding default and SSE)
  const match = rules.find(
    (r) => r !== defaultRule && r !== sseRule && r.pathPattern === pathname,
  );
  if (match) return match;
  // Check glob rules
  const globMatch = rules.find(
    (r) =>
      r !== defaultRule &&
      r !== sseRule &&
      r.pathPattern !== "*" &&
      pathname.startsWith(r.pathPattern.replace("/*", "/")),
  );
  if (globMatch) return globMatch;
  // SSE matching
  if (pathname.startsWith("/sse")) return sseRule;
  return defaultRule;
}

function collectBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString()));
  });
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url!, `http://${req.headers.host}`);
  const pathname = parsed.pathname;

  // Control API
  if (pathname.startsWith("/__control/")) {
    return handleControl(req, res, pathname);
  }

  // Track request
  const body = await collectBody(req);
  requests.push({
    method: req.method!,
    url: req.url!,
    headers: req.headers as Record<string, string>,
    body,
    timestamp: new Date().toISOString(),
  });

  const rule = findRule(pathname);

  // Simulate delay
  if (rule.delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, rule.delayMs));
  }

  res.writeHead(rule.statusCode, {
    "Content-Type": rule.contentType,
    ...rule.headers,
  });

  if (rule.contentType === "text/event-stream") {
    // Send SSE chunks
    const events = [
      'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n',
      'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n\n',
      'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":null}]}\n\n',
      'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
      "data: [DONE]\n\n",
    ];
    for (const event of events) {
      res.write(event);
      await new Promise((r) => setTimeout(r, 50));
    }
    res.end();
  } else {
    res.end(rule.body);
  }
}

async function handleControl(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
) {
  const method = req.method!;

  // GET /__control/requests — list tracked requests
  if (method === "GET" && pathname === "/__control/requests") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(requests));
  }

  // DELETE /__control/requests — clear tracked requests
  if (method === "DELETE" && pathname === "/__control/requests") {
    requests.length = 0;
    res.writeHead(204);
    return res.end();
  }

  // POST /__control/responses — configure response rules
  if (method === "POST" && pathname === "/__control/responses") {
    const body = await collectBody(req);
    const newRule: ResponseRule = JSON.parse(body);
    // Remove existing rule with same pathPattern
    rules = rules.filter((r) => r.pathPattern !== newRule.pathPattern);
    rules.push(newRule);
    res.writeHead(201, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ configured: true }));
  }

  // DELETE /__control/responses — reset all rules
  if (method === "DELETE" && pathname === "/__control/responses") {
    rules = [];
    res.writeHead(204);
    return res.end();
  }

  // GET /__control/health
  if (method === "GET" && pathname === "/__control/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ status: "ok" }));
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: "Control endpoint not found" }));
}

const server = createServer(handleRequest);
const port = parseInt(process.env.PORT || "8090", 10);
server.listen(port, () => {
  console.log(`Mock upstream listening on port ${port}`);
});
