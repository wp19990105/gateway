import type { TrackedRequest } from "../types.js";

const requests: TrackedRequest[] = [];

export function trackRequest(
  method: string,
  url: string,
  headers: Record<string, string>,
  body: string,
): void {
  requests.push({
    method,
    url,
    headers,
    body,
    timestamp: new Date().toISOString(),
  });
}

export function getRequests(): TrackedRequest[] {
  return requests;
}

export function clearRequests(): void {
  requests.length = 0;
}
