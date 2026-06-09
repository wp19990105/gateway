import axios, { type AxiosResponse } from 'axios';

const api = axios.create({
  baseURL: '/api/admin',
});

// ---- Upstreams ----

export const getUpstreams = (): Promise<AxiosResponse<import('../types').Upstream[]>> =>
  api.get('/upstreams');

export const createUpstream = (
  data: import('../types').CreateUpstreamPayload
): Promise<AxiosResponse<import('../types').Upstream>> =>
  api.post('/upstreams', data);

export const updateUpstream = (
  id: number,
  data: import('../types').UpdateUpstreamPayload
): Promise<AxiosResponse<import('../types').Upstream>> =>
  api.put(`/upstreams/${id}`, data);

export const deleteUpstream = (id: number): Promise<AxiosResponse<void>> =>
  api.delete(`/upstreams/${id}`);

// ---- Instances ----

export const getInstances = (): Promise<AxiosResponse<import('../types').Instance[]>> =>
  api.get('/instances');

export const createInstance = (
  data: import('../types').CreateInstancePayload
): Promise<AxiosResponse<import('../types').Instance>> =>
  api.post('/instances', data);

export const updateInstance = (
  id: number,
  data: import('../types').UpdateInstancePayload
): Promise<AxiosResponse<import('../types').Instance>> =>
  api.put(`/instances/${id}`, data);

export const deleteInstance = (id: number): Promise<AxiosResponse<void>> =>
  api.delete(`/instances/${id}`);

// ---- Logs ----

export interface GetLogsParams {
  page: number;
  page_size: number;
  start_time: string | null;
  end_time: string | null;
  status_code: number | undefined;
  instance_id: string | undefined;
  path_search: string | undefined;
}

export const getLogs = (
  params: GetLogsParams
): Promise<AxiosResponse<import('../types').LogsResponse>> =>
  api.get('/logs', { params });

export const getLogDetail = (
  requestId: string
): Promise<AxiosResponse<import('../types').LogDetail>> =>
  api.get(`/logs/${requestId}`, { params: { timeline: 'true' } });

// ---- Sessions ----

export interface GetSessionsParams {
  page: number;
  page_size: number;
}

export const getInstanceSessions = (
  instanceId: string,
  params: GetSessionsParams
): Promise<AxiosResponse<import('../types').SessionsResponse>> =>
  api.get(`/instances/${instanceId}/analysis/sessions`, { params });

export const getSessionRequests = (
  sessionId: string,
  instanceId: string,
  params: GetSessionsParams
): Promise<AxiosResponse<import('../types').LogsResponse>> =>
  api.get('/analysis/sessions/requests', {
    params: { session_id: sessionId, instance_id: instanceId, ...params },
  });
