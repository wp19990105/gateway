// ---- Upstream ----

export type Protocol = 'openai' | 'anthropic';

export interface Upstream {
  id: number;
  name: string;
  protocol: Protocol;
  base_url: string;
  api_key?: string;
  created_at: string;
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

export interface Instance {
  id: number;
  name: string;
  upstream_id: number;
  auth_mode: AuthMode;
  path_prefix: string;
  enabled: boolean;
  created_at: string;
}

export type CreateInstancePayload = {
  name: string;
  upstream_id: number;
  auth_mode: AuthMode;
};

export type UpdateInstancePayload = Partial<CreateInstancePayload>;

// ---- Logs ----

export interface LogEntry {
  timestamp: string;
  method: string;
  path: string;
  upstream_name: string;
  status_code: number;
  latency_ms: number;
  client_ip: string;
  request_body: string;
  response_body: string;
  error_msg: string | null;
}

export interface LogsResponse {
  items: LogEntry[];
  total: number;
}

export interface LogFilters {
  start_time: Date | null;
  end_time: Date | null;
  status_code: number | undefined;
  instance_id: number | undefined;
  path_search: string;
}
