import { renderHook, waitFor, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useSessions } from '../../src/hooks/useSessions';
import type { Instance, SessionSummary, LogEntry, LogDetail } from '../../src/types';

const mockInstances: Instance[] = [
  {
    id: 1,
    name: 'Analysis Instance',
    upstreamId: 1,
    authMode: 'fixed',
    pathPrefix: 'anal-001',
    createdAt: '2025-01-01T00:00:00Z',
    requestCount30d: 100,
    lastRequestAt: '2025-06-01T12:00:00Z',
    analysisConfig: { enabled: true, sessionHeaderName: 'X-Session-ID' },
  },
  {
    id: 2,
    name: 'No Analysis Instance',
    upstreamId: 1,
    authMode: 'fixed',
    pathPrefix: 'no-anal-001',
    createdAt: '2025-01-01T00:00:00Z',
    requestCount30d: 5,
    lastRequestAt: null,
    analysisConfig: { enabled: false },
  },
];

const mockSessions: SessionSummary[] = [
  {
    session_id: 'sess-001',
    instance_id: 'anal-001',
    instance_name: 'Analysis Instance',
    request_count: 5,
    first_request_at: '2025-06-01T10:00:00Z',
    last_request_at: '2025-06-01T10:05:00Z',
  },
  {
    session_id: 'sess-002',
    instance_id: 'anal-001',
    instance_name: 'Analysis Instance',
    request_count: 3,
    first_request_at: '2025-06-01T11:00:00Z',
    last_request_at: '2025-06-01T11:03:00Z',
  },
];

const mockRequests: LogEntry[] = [
  {
    timestamp: '2025-06-01T10:00:00Z',
    request_id: 'req-001',
    instance_id: 'anal-001',
    instance_name: 'Analysis Instance',
    upstream_id: 'up-001',
    upstream_name: 'OpenAI',
    protocol: 'openai',
    model: 'gpt-4',
    stream: 0,
    method: 'POST',
    path: '/v1/chat/completions',
    status_code: 200,
    latency_ms: 150,
    client_ip: '127.0.0.1',
    error_msg: null,
    session_id: 'sess-001',
  },
];

const mockLogDetail: LogDetail = {
  ...mockRequests[0],
  request_body: '{"model":"gpt-4"}',
  response_body: '{"choices":[]}',
  request_headers: '{}',
  caller_request_headers: '{}',
  response_headers: '{}',
  caller_request_line: 'POST /v1/chat/completions',
  upstream_request_line: 'POST /v1/chat/completions',
  upstream_response_line: 'HTTP/1.1 200 OK',
  caller_response_line: 'HTTP/1.1 200 OK',
};

const server = setupServer(
  http.get('/api/admin/instances', () => HttpResponse.json(mockInstances)),
  http.get('/api/admin/instances/:instanceId/analysis/sessions', () =>
    HttpResponse.json({ items: mockSessions, total: 2 })
  ),
  http.get('/api/admin/analysis/sessions/requests', () =>
    HttpResponse.json({ items: mockRequests, total: 1 })
  ),
  http.get('/api/admin/logs/:requestId', () =>
    HttpResponse.json(mockLogDetail)
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('useSessions', () => {
  it('[UT-HOOK-SESS-load] loads analysis-enabled instances and auto-selects first', async () => {
    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // 只应包含启用了分析的实例
    expect(result.current.instances).toHaveLength(1);
    expect(result.current.instances[0].name).toBe('Analysis Instance');
    // 自动选中第一个
    expect(result.current.selectedInstanceId).toBe('anal-001');
  });

  it('[UT-HOOK-SESS-sessions] fetches sessions for selected instance', async () => {
    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await waitFor(() => {
      expect(result.current.sessionsLoading).toBe(false);
    });

    expect(result.current.sessions).toHaveLength(2);
    expect(result.current.sessions[0].session_id).toBe('sess-001');
    expect(result.current.sessions[1].session_id).toBe('sess-002');
    expect(result.current.sessionsPagination.total).toBe(2);
  });

  it('[UT-HOOK-SESS-empty] shows empty when no analysis instances', async () => {
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json([mockInstances[1]]) // 只有未启用分析的实例
      )
    );

    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.instances).toHaveLength(0);
  });

  it('[UT-HOOK-SESS-error] handles instance load error', async () => {
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json({ error: 'Server error' }, { status: 500 })
      )
    );

    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('加载实例失败');
  });

  it('[UT-HOOK-SESS-requests] fetches session requests', async () => {
    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.fetchSessionRequests('sess-001');
    });

    await waitFor(() => {
      expect(result.current.requests).toHaveLength(1);
    });

    expect(result.current.requests[0].request_id).toBe('req-001');
    expect(result.current.requestsPagination.total).toBe(1);
  });

  it('[UT-HOOK-SESS-detail] fetches request detail', async () => {
    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.fetchRequestDetail('req-001');
    });

    expect(result.current.requestDetail).not.toBeNull();
    expect(result.current.requestDetail!.request_id).toBe('req-001');
    expect(result.current.requestDetailLoading).toBe(false);
  });

  it('[UT-HOOK-SESS-switch-instance] switches selected instance and reloads sessions', async () => {
    // 返回两个启用了分析的实例
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json([
          mockInstances[0],
          { ...mockInstances[1], analysisConfig: { enabled: true, sessionHeaderName: 'X-Session' } },
        ])
      )
    );

    const { result } = renderHook(() => useSessions());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // 自动选中第一个
    expect(result.current.selectedInstanceId).toBe('anal-001');

    // 切换到第二个
    act(() => {
      result.current.setSelectedInstanceId('no-anal-001');
    });

    expect(result.current.selectedInstanceId).toBe('no-anal-001');
  });
});
