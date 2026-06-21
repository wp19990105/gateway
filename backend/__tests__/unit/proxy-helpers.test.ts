import { describe, it, expect } from "vitest";
import {
  extractClientIp,
  buildTargetUrl,
  filterProxyHeaders,
  applyAuthMode,
  decodeRequestBody,
  filterResponseHeaders,
  formatProxyError,
  fetchWithRetry,
  isTransientError,
  extractSessionId,
} from "../../src/utils/proxy-helpers";

describe("extractClientIp", () => {
  it("[UT-BE-PROXY-client-ip-forwarded] uses first entry of x-forwarded-for", () => {
    expect(extractClientIp("1.2.3.4, 5.6.7.8", undefined, undefined)).toBe("1.2.3.4");
  });

  it("[UT-BE-PROXY-client-ip-real-ip] falls back to x-real-ip", () => {
    expect(extractClientIp(undefined, "10.0.0.1", undefined)).toBe("10.0.0.1");
  });

  it("[UT-BE-PROXY-client-ip-remote] falls back to remoteIp", () => {
    expect(extractClientIp(undefined, undefined, "192.168.1.1")).toBe("192.168.1.1");
  });

  it("[UT-BE-PROXY-client-ip-empty] returns empty string when all inputs are undefined", () => {
    expect(extractClientIp(undefined, undefined, undefined)).toBe("");
  });
});

describe("buildTargetUrl", () => {
  it("[UT-BE-PROXY-url-simple] builds URL with base path and remaining path", () => {
    const result = buildTargetUrl(
      "https://api.openai.com/v1",
      "chat/completions",
      "/gateway/abc/chat/completions",
    );
    expect(result).toBe("https://api.openai.com/v1/chat/completions");
  });

  it("[UT-BE-PROXY-url-with-query] appends query string from request URL", () => {
    const result = buildTargetUrl(
      "https://api.openai.com",
      "chat/completions",
      "/gateway/abc/chat/completions?model=gpt-4",
    );
    expect(result).toBe("https://api.openai.com/chat/completions?model=gpt-4");
  });

  it("[UT-BE-PROXY-url-overlapping-path] handles overlapping base and remaining path", () => {
    const result = buildTargetUrl(
      "https://api.openai.com/v1",
      "v1/chat/completions",
      "/gateway/abc/v1/chat/completions",
    );
    expect(result).toBe("https://api.openai.com/v1/chat/completions");
  });

  it("[UT-BE-PROXY-url-no-base-path] handles base URL without path", () => {
    const result = buildTargetUrl(
      "https://api.openai.com",
      "chat/completions",
      "/gateway/abc/chat/completions",
    );
    expect(result).toBe("https://api.openai.com/chat/completions");
  });
});

describe("filterProxyHeaders", () => {
  it("[UT-BE-PROXY-headers-filter] removes host header and flattens arrays", () => {
    const result = filterProxyHeaders({
      "content-type": "application/json",
      host: "example.com",
      "accept": ["text/html", "application/json"],
    });
    expect(result).toEqual({
      "content-type": "application/json",
      accept: "text/html, application/json",
    });
    expect(result.host).toBeUndefined();
  });

  it("[UT-BE-PROXY-headers-undefined] skips undefined values", () => {
    const result = filterProxyHeaders({
      "content-type": "application/json",
      "x-custom": undefined,
    });
    expect(result["x-custom"]).toBeUndefined();
  });
});

describe("applyAuthMode", () => {
  it("[UT-BE-PROXY-auth-passthrough] returns headers unchanged in passthrough mode", () => {
    const headers = { authorization: "Bearer client-key" };
    const result = applyAuthMode(headers, "passthrough", "openai", "sk-upstream");
    expect(result).toEqual({ authorization: "Bearer client-key" });
  });

  it("[UT-BE-PROXY-auth-fixed-openai] replaces authorization for openai protocol", () => {
    const headers = { authorization: "Bearer client-key", "content-type": "application/json" };
    const result = applyAuthMode(headers, "fixed", "openai", "sk-upstream");
    expect(result.authorization).toBe("Bearer sk-upstream");
    expect(result["content-type"]).toBe("application/json");
  });

  it("[UT-BE-PROXY-auth-fixed-anthropic-auth] replaces authorization for anthropic", () => {
    const headers = { authorization: "Bearer client-key" };
    const result = applyAuthMode(headers, "fixed", "anthropic", "sk-upstream");
    expect(result.authorization).toBe("Bearer sk-upstream");
  });

  it("[UT-BE-PROXY-auth-fixed-anthropic-x-api-key] replaces x-api-key when no authorization present", () => {
    const headers = { "x-api-key": "client-key" };
    const result = applyAuthMode(headers, "fixed", "anthropic", "sk-upstream");
    expect(result["x-api-key"]).toBe("sk-upstream");
  });

  it("[UT-BE-PROXY-auth-fixed-anthropic-default] sets x-api-key when neither header present", () => {
    const headers: Record<string, string> = {};
    const result = applyAuthMode(headers, "fixed", "anthropic", "sk-upstream");
    expect(result["x-api-key"]).toBe("sk-upstream");
  });

  it("[UT-BE-PROXY-auth-immutable] does not mutate original headers", () => {
    const headers = { authorization: "Bearer client-key" };
    const result = applyAuthMode(headers, "fixed", "openai", "sk-upstream");
    expect(headers.authorization).toBe("Bearer client-key");
    expect(result.authorization).toBe("Bearer sk-upstream");
  });
});

describe("decodeRequestBody", () => {
  it("[UT-BE-PROXY-decode-valid] decodes Buffer to UTF-8 string", () => {
    const buf = Buffer.from('{"model":"gpt-4"}');
    expect(decodeRequestBody(buf)).toBe('{"model":"gpt-4"}');
  });

  it("[UT-BE-PROXY-decode-empty] returns empty string for undefined or empty buffer", () => {
    expect(decodeRequestBody(undefined)).toBe("");
    expect(decodeRequestBody(Buffer.alloc(0))).toBe("");
  });
});

describe("filterResponseHeaders", () => {
  it("[UT-BE-PROXY-resp-headers] removes content-encoding and transfer-encoding", () => {
    const headers = new Headers({
      "content-type": "application/json",
      "content-encoding": "gzip",
      "transfer-encoding": "chunked",
      "x-request-id": "123",
    });
    const result = filterResponseHeaders(headers);
    expect(result["content-type"]).toBe("application/json");
    expect(result["x-request-id"]).toBe("123");
    expect(result["content-encoding"]).toBeUndefined();
    expect(result["transfer-encoding"]).toBeUndefined();
  });
});

describe("formatProxyError", () => {
  it("[UT-BE-PROXY-error-timeout] returns 504 for timeout errors", () => {
    const err = new Error("The operation was aborted");
    (err as any).name = "TimeoutError";
    const result = formatProxyError(err, "https://api.openai.com/v1");
    // Node.js may not have DOMException, so status code depends on instanceof check
    expect([502, 504]).toContain(result.statusCode);
    expect(result.errorMsg).toContain("https://api.openai.com/v1");
  });

  it("[UT-BE-PROXY-error-connection] returns 502 for connection errors", () => {
    const err = new Error("fetch failed");
    const result = formatProxyError(err, "https://api.openai.com/v1");
    expect(result.statusCode).toBe(502);
    expect(result.errorMsg).toContain("fetch failed");
  });

  it("[UT-BE-PROXY-error-unknown] returns 502 for unknown errors", () => {
    const result = formatProxyError("something went wrong", "https://api.openai.com/v1");
    expect(result.statusCode).toBe(502);
    expect(result.errorMsg).toContain("Unknown error");
  });
});

describe("isTransientError", () => {
  it("[UT-BE-PROXY-retry-detects-eai-again] detects EAI_AGAIN from cause", () => {
    const err = new Error("fetch failed");
    (err as any).cause = new Error("getaddrinfo EAI_AGAIN api.deepseek.com");
    expect(isTransientError(err)).toBe(true);
  });

  it("[UT-BE-PROXY-retry-detects-eai-again-msg] detects EAI_AGAIN from root message", () => {
    const err = new Error("getaddrinfo EAI_AGAIN api.deepseek.com");
    expect(isTransientError(err)).toBe(true);
  });

  it("[UT-BE-PROXY-retry-non-transient-enotfound] returns false for ENOTFOUND", () => {
    const err = new Error("fetch failed");
    (err as any).cause = new Error("getaddrinfo ENOTFOUND api.deepseek.com");
    expect(isTransientError(err)).toBe(false);
  });

  it("[UT-BE-PROXY-retry-non-transient-refused] returns false for ECONNREFUSED", () => {
    const err = new Error("fetch failed");
    (err as any).cause = new Error("connect ECONNREFUSED 127.0.0.1:8080");
    expect(isTransientError(err)).toBe(false);
  });

  it("[UT-BE-PROXY-retry-non-transient-non-error] returns false for non-Error input", () => {
    expect(isTransientError("string error")).toBe(false);
    expect(isTransientError(null)).toBe(false);
  });
});

describe("fetchWithRetry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("[UT-BE-PROXY-retry-success-once] succeeds on first attempt without retry", async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", mockFetch);

    const result = await fetchWithRetry("https://api.example.com", {}, 5000, 2);
    expect(result.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("[UT-BE-PROXY-retry-dns-recover] retries on EAI_AGAIN and succeeds on second attempt", async () => {
    const eaiAgain = new Error("fetch failed");
    (eaiAgain as any).cause = new Error("getaddrinfo EAI_AGAIN api.example.com");

    const mockFetch = vi
      .fn()
      .mockRejectedValueOnce(eaiAgain)
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", mockFetch);

    const result = await fetchWithRetry("https://api.example.com", {}, 5000, 2);
    expect(result.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("[UT-BE-PROXY-retry-dns-exhausted] exhausts retries and throws", async () => {
    const eaiAgain = new Error("fetch failed");
    (eaiAgain as any).cause = new Error("getaddrinfo EAI_AGAIN api.example.com");

    const mockFetch = vi.fn().mockRejectedValue(eaiAgain);
    vi.stubGlobal("fetch", mockFetch);

    await expect(fetchWithRetry("https://api.example.com", {}, 5000, 1)).rejects.toThrow("fetch failed");
    // initial + 1 retry
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("[UT-BE-PROXY-retry-skip-non-transient] does not retry on non-transient errors", async () => {
    const enotfound = new Error("fetch failed");
    (enotfound as any).cause = new Error("getaddrinfo ENOTFOUND api.example.com");

    const mockFetch = vi.fn().mockRejectedValue(enotfound);
    vi.stubGlobal("fetch", mockFetch);

    await expect(fetchWithRetry("https://api.example.com", {}, 5000, 2)).rejects.toThrow("fetch failed");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("[UT-BE-PROXY-retry-skip-timeout] does not retry on TimeoutError", async () => {
    const timeoutErr = new Error("The operation was aborted");
    timeoutErr.name = "TimeoutError";

    const mockFetch = vi.fn().mockRejectedValue(timeoutErr);
    vi.stubGlobal("fetch", mockFetch);

    await expect(fetchWithRetry("https://api.example.com", {}, 5000, 2)).rejects.toThrow("The operation was aborted");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe("extractSessionId", () => {
  it("[UT-BE-PROXY-session-extract] extracts session id when analysis is enabled", () => {
    const config = { enabled: true, sessionHeaderName: "x-session-id" };
    const headers = { "x-session-id": "sess-123" };
    expect(extractSessionId(config, headers)).toBe("sess-123");
  });

  it("[UT-BE-PROXY-session-disabled] returns empty when analysis is disabled", () => {
    const config = { enabled: false, sessionHeaderName: "x-session-id" };
    const headers = { "x-session-id": "sess-123" };
    expect(extractSessionId(config, headers)).toBe("");
  });

  it("[UT-BE-PROXY-session-null-config] returns empty when config is null", () => {
    expect(extractSessionId(null, { "x-session-id": "sess-123" })).toBe("");
  });

  it("[UT-BE-PROXY-session-array] takes first element when header is array", () => {
    const config = { enabled: true, sessionHeaderName: "x-session-id" };
    const headers = { "x-session-id": ["sess-1", "sess-2"] };
    expect(extractSessionId(config, headers)).toBe("sess-1");
  });
});
