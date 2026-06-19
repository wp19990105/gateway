import { UPSTREAM_BASE_URL } from "../helpers/config";

export interface UpstreamData {
  name: string;
  protocol: "openai" | "anthropic";
  base_url: string;
  api_key: string;
}

export interface InstanceData {
  name: string;
  upstream_id: string;
  auth_mode: "fixed" | "passthrough";
}

export function upstreamPayload(overrides?: Partial<UpstreamData>): UpstreamData {
  return {
    name: "E2E Test Upstream",
    protocol: "openai",
    base_url: UPSTREAM_BASE_URL,
    api_key: "sk-test-key-12345",
    ...overrides,
  };
}

export function instancePayload(
  upstreamId: string,
  overrides?: Partial<Omit<InstanceData, "upstream_id">>,
): InstanceData {
  return {
    name: "E2E Test Instance",
    upstream_id: upstreamId,
    auth_mode: "passthrough",
    ...overrides,
  };
}
