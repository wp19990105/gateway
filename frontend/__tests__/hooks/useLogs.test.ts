import { renderHook, waitFor, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useLogs } from '../../src/hooks/useLogs';
import type { LogEntry, LogDetail } from '../../src/types';

const mockLogEntry: LogEntry = {
  timestamp: '2025-01-01T00:00:00Z',
  request_id: 'req-001',
  instance_id: 'inst-001',
  instance_name: 'Test Instance',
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
};

const mockLogDetail: LogDetail = {
  ...mockLogEntry,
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
  http.get('/api/admin/logs', () =>
    HttpResponse.json({
      items: [mockLogEntry],
      total: 1,
    })
  ),
  http.get('/api/admin/logs/:requestId', () =>
    HttpResponse.json(mockLogDetail)
  ),
  http.get('/api/admin/instances', () =>
    HttpResponse.json([
      { id: 1, name: 'Test Instance', pathPrefix: 'inst-001' },
    ])
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('useLogs', () => {
  it('[UT-HOOK-LOG-load] loads logs and instances on mount', async () => {
    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.logs).toHaveLength(1);
    expect(result.current.logs[0].method).toBe('POST');
    expect(result.current.logs[0].path).toBe('/v1/chat/completions');
    expect(result.current.instances).toHaveLength(1);
    expect(result.current.pagination.total).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it('[UT-HOOK-LOG-error] sets error when logs API fails', async () => {
    server.use(
      http.get('/api/admin/logs', () =>
        HttpResponse.json({ error: 'Server error' }, { status: 500 })
      )
    );

    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('加载失败');
    expect(result.current.logs).toHaveLength(0);
  });

  it('[UT-HOOK-LOG-fetch-detail] fetches log detail', async () => {
    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.fetchDetail('req-001');
    });

    expect(result.current.detailRecord).not.toBeNull();
    expect(result.current.detailRecord!.request_id).toBe('req-001');
    expect(result.current.detailRecord!.request_body).toBe('{"model":"gpt-4"}');
    expect(result.current.detailLoading).toBe(false);
    expect(result.current.detailError).toBeNull();
  });

  it('[UT-HOOK-LOG-detail-error] sets detail error when detail API fails', async () => {
    server.use(
      http.get('/api/admin/logs/:requestId', () =>
        HttpResponse.json({ error: 'Not found' }, { status: 404 })
      )
    );

    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.fetchDetail('bad-id');
    });

    expect(result.current.detailRecord).toBeNull();
    expect(result.current.detailError).toBe('详情加载失败，请稍后重试');
  });

  it('[UT-HOOK-LOG-clear-detail] clears detail record', async () => {
    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.fetchDetail('req-001');
    });

    expect(result.current.detailRecord).not.toBeNull();

    act(() => {
      result.current.clearDetail();
    });

    expect(result.current.detailRecord).toBeNull();
    expect(result.current.detailError).toBeNull();
  });

  it('[UT-HOOK-LOG-manual-refresh] manual fetch refreshes log data', async () => {
    const { result } = renderHook(() => useLogs());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    server.use(
      http.get('/api/admin/logs', () =>
        HttpResponse.json({ items: [], total: 0 })
      )
    );

    await act(async () => {
      await result.current.fetchLogs(1, 20);
    });

    await waitFor(() => {
      expect(result.current.logs).toHaveLength(0);
      expect(result.current.pagination.total).toBe(0);
    });
  });
});
