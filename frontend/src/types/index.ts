// ---- Upstream ----

export type Protocol = 'openai' | 'anthropic';

export interface Upstream {
  id: number;
  name: string;
  protocol: Protocol;
  baseUrl: string;
  apiKey?: string;
  createdAt: string;
}

export type CreateUpstreamPayload = {
  name: string;
  protocol: Protocol;
  base_url: string;
  api_key: string;
};

export type UpdateUpstreamPayload = Partial<CreateUpstreamPayload>;

// ---- Instance ----

export type AuthMode = 'fixed' | 'passthrough';

export interface AnalysisConfig {
  enabled: boolean;
  sessionHeaderName?: string;
}

export interface Instance {
  id: number;
  name: string;
  upstreamId: number;
  authMode: AuthMode;
  pathPrefix: string;
  createdAt: string;
  requestCount30d: number;
  lastRequestAt: string | null;
  analysisConfig: AnalysisConfig | null;
}

export type CreateInstancePayload = {
  name: string;
  upstream_id: number;
  auth_mode: AuthMode;
  analysis_config?: AnalysisConfig;
};

export type UpdateInstancePayload = Partial<CreateInstancePayload>;

// ---- Logs ----

export interface LogEntry {
  timestamp: string;
  request_id: string;
  instance_id: string;
  instance_name: string;
  upstream_id: string;
  upstream_name: string;
  protocol: string;
  model: string;
  stream: number;
  method: string;
  path: string;
  status_code: number;
  latency_ms: number;
  client_ip: string;
  error_msg: string | null;
  session_id: string;
}

export interface LogDetail extends LogEntry {
  request_body: string;
  response_body: string;
  request_headers: string;
  caller_request_headers: string;
  response_headers: string;
  caller_request_line: string;
  upstream_request_line: string;
  upstream_response_line: string;
  caller_response_line: string;
  timeline?: TimelineEvent[];
  timeline_dsl?: string;
}

export interface LogsResponse {
  items: LogEntry[];
  total: number;
}

export interface LogFilters {
  start_time: Date | null;
  end_time: Date | null;
  status_code: number | undefined;
  instance_id: string | undefined;
  path_search: string;
}

// ---- Timeline ----

export interface TimelineEvent {
  type: 'system' | 'user-input' | 'llm-response' | 'tool-call' | 'tool-result';
  label: string;
  content: string;
  toolName?: string;
  toolArgs?: string;
  turnIndex: number;
}

// ---- Sessions ----

export interface SessionSummary {
  session_id: string;
  instance_id: string;
  instance_name: string;
  request_count: number;
  first_request_at: string;
  last_request_at: string;
}

export interface SessionsResponse {
  items: SessionSummary[];
  total: number;
}
