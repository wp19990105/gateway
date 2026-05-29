// === API type discrimination ===
export type ApiType = "openai" | "anthropic";

// === Config rule (content-based matching + optional path override) ===
export type MatchType = "contains" | "regex";

export interface ConfigRule {
  id: string;
  name: string;
  matchType: MatchType;
  pattern: string;
  path?: string; // optional: URL path for E2E error simulation
  statusCode?: number; // optional: response status code (default 200)
  responseText: string;
  stream: boolean;
}

export interface AppConfig {
  defaultResponse: string;
  rules: ConfigRule[];
}

// === Request tracking (for E2E auth header verification) ===
export interface TrackedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  timestamp: string;
}

// === Config API types ===
export interface UpdateDefaultBody {
  text: string;
}

export interface ReorderBody {
  ids: string[];
}

export interface TestMatchBody {
  message: string;
}

export interface TestMatchResult {
  matched: boolean;
  ruleName: string | null;
  responseText: string;
}

export interface ApiError {
  error: string;
}
