type HeaderValue = string | string[] | undefined;

/**
 * Extract client IP from request-derived values.
 * Priority: x-forwarded-for (first entry) > x-real-ip > remoteIp.
 */
export function extractClientIp(
  xForwardedFor?: HeaderValue,
  xRealIp?: HeaderValue,
  remoteIp?: string,
): string {
  return (
    (typeof xForwardedFor === "string" ? xForwardedFor.split(",")[0]?.trim() : "") ||
    (typeof xRealIp === "string" ? xRealIp : "") ||
    remoteIp ||
    ""
  );
}

/**
 * Build the upstream target URL by combining the upstream base URL with
 * the client's remaining path and query string.
 */
export function buildTargetUrl(
  baseUrl: string,
  remainingPath: string,
  requestUrl: string,
): string {
  const upstreamUrl = new URL(baseUrl);
  const upstreamBasePath = upstreamUrl.pathname.replace(/\/+$/, "");
  const normalizedPath =
    upstreamBasePath && remainingPath.startsWith(upstreamBasePath.replace(/^\//, ""))
      ? remainingPath.slice(upstreamBasePath.length - 1)
      : `/${remainingPath}`;
  const queryPart = requestUrl.includes("?")
    ? requestUrl.substring(requestUrl.indexOf("?"))
    : "";
  return `${upstreamUrl.origin}${upstreamBasePath}${normalizedPath}${queryPart}`;
}

/**
 * Filter and normalize proxy request headers.
 * Removes "host" header and joins multi-value headers into comma-separated strings.
 */
export function filterProxyHeaders(
  headers: Record<string, HeaderValue>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== "host" && value !== undefined) {
      result[key] = Array.isArray(value) ? value.join(", ") : value;
    }
  }
  return result;
}

/**
 * Apply authentication mode to forwarded headers.
 * - "fixed": replaces the client's auth header with the upstream's stored API key.
 *   For Anthropic protocol, replaces whichever of authorization / x-api-key the
 *   client originally sent (defaulting to x-api-key if neither is present).
 *   For non-Anthropic protocols, always sets authorization.
 * - "passthrough": returns headers unchanged.
 */
export function applyAuthMode(
  headers: Record<string, string>,
  authMode: string,
  protocol: string,
  apiKey: string,
): Record<string, string> {
  if (authMode !== "fixed") return headers;

  const result = { ...headers };
  if (protocol === "anthropic") {
    if ("authorization" in result) {
      result["authorization"] = `Bearer ${apiKey}`;
    } else if ("x-api-key" in result) {
      result["x-api-key"] = apiKey;
    } else {
      result["x-api-key"] = apiKey;
    }
  } else {
    result["authorization"] = `Bearer ${apiKey}`;
  }
  return result;
}

/**
 * Decode a raw Buffer body to a UTF-8 string for logging.
 */
export function decodeRequestBody(rawBody: Buffer | undefined): string {
  if (!rawBody || rawBody.length === 0) return "";
  try {
    return new TextDecoder().decode(rawBody);
  } catch {
    return rawBody.toString();
  }
}

/**
 * Filter upstream response headers for forwarding.
 * Strips content-encoding and transfer-encoding (Fastify handles these).
 */
export function filterResponseHeaders(
  headers: Headers,
): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== "content-encoding" && lower !== "transfer-encoding") {
      result[key] = value;
    }
  });
  return result;
}

/**
 * Format a proxy error into a human-readable message and corresponding HTTP status code.
 * Distinguishes timeout (504), connection failures, and unknown errors (502).
 */
export function formatProxyError(
  err: unknown,
  targetUrl: string,
): { errorMsg: string; statusCode: number } {
  const isTimeout =
    typeof DOMException !== "undefined" &&
    err instanceof DOMException &&
    err.name === "TimeoutError";
  const causeMsg =
    !isTimeout && err instanceof Error && err.cause
      ? ` (cause: ${(err.cause as Error).message || err.cause})`
      : "";
  const errorMsg = isTimeout
    ? `Upstream request timeout (${targetUrl})`
    : err instanceof Error
      ? `${err.message} (${targetUrl})${causeMsg}`
      : `Unknown error (${targetUrl})`;
  const statusCode = isTimeout ? 504 : 502;
  return { errorMsg, statusCode };
}

/**
 * Extract session_id from request headers when analysis is enabled.
 */
export function extractSessionId(
  analysisConfig: { enabled: boolean; sessionHeaderName?: string } | null,
  headers: Record<string, HeaderValue>,
): string {
  if (!analysisConfig?.enabled || !analysisConfig.sessionHeaderName) return "";
  const rawVal = headers[analysisConfig.sessionHeaderName.toLowerCase()];
  return Array.isArray(rawVal) ? rawVal[0] : (rawVal ?? "");
}
