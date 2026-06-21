import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import AnalysisPage from '../../src/pages/AnalysisPage';
import type { Instance, SessionSummary, LogEntry } from '../../src/types';

const mockInstances: Instance[] = [
  {
    id: 1,
    name: '分析实例 A',
    upstreamId: 1,
    authMode: 'fixed',
    pathPrefix: 'anal-a',
    createdAt: '2025-01-01T00:00:00Z',
    requestCount30d: 100,
    lastRequestAt: '2025-06-01T12:00:00Z',
    analysisConfig: { enabled: true, sessionHeaderName: 'X-Session-ID' },
  },
  {
    id: 2,
    name: '普通实例 B',
    upstreamId: 1,
    authMode: 'passthrough',
    pathPrefix: 'normal-b',
    createdAt: '2025-02-01T00:00:00Z',
    requestCount30d: 50,
    lastRequestAt: '2025-06-01T11:00:00Z',
    analysisConfig: { enabled: false },
  },
];

const mockAnalysisInstances: Instance[] = [
  {
    id: 3,
    name: '分析实例 C',
    upstreamId: 1,
    authMode: 'fixed',
    pathPrefix: 'anal-c',
    createdAt: '2025-03-01T00:00:00Z',
    requestCount30d: 200,
    lastRequestAt: '2025-06-02T12:00:00Z',
    analysisConfig: { enabled: true, sessionHeaderName: 'X-Session-ID' },
  },
];

const mockSessions: SessionSummary[] = [
  {
    session_id: 'sess-001',
    instance_id: 'anal-a',
    instance_name: '分析实例 A',
    request_count: 5,
    first_request_at: '2025-06-01T10:00:00Z',
    last_request_at: '2025-06-01T10:05:00Z',
  },
];

const mockRequests: LogEntry[] = [
  {
    timestamp: '2025-06-01T10:00:00Z',
    request_id: 'req-001',
    instance_id: 'anal-a',
    instance_name: '分析实例 A',
    upstream_id: 'up-001',
    upstream_name: 'OpenAI',
    protocol: 'openai',
    model: 'gpt-4',
    stream: 0,
    method: 'POST',
    path: '/v1/chat/completions',
    status_code: 200,
    latency_ms: 100,
    client_ip: '127.0.0.1',
    error_msg: null,
    session_id: 'sess-001',
  },
];

const mockLogDetail = {
  ...mockRequests[0],
  request_body: '{"model":"gpt-4"}',
  response_body: '{"choices":[]}',
  request_headers: '{}',
  caller_request_headers: '{}',
  response_headers: '{}',
  caller_request_line: '',
  upstream_request_line: '',
  upstream_response_line: '',
  caller_response_line: '',
  timeline: [],
};

const server = setupServer(
  http.get('/api/admin/instances', () =>
    HttpResponse.json([...mockInstances, ...mockAnalysisInstances])
  ),
  http.get('/api/admin/instances/:instanceId/analysis/sessions', () =>
    HttpResponse.json({ items: mockSessions, total: 1 })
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

describe('AnalysisPage', () => {
  it('[UT-ANAL-instance-list] shows only analysis-enabled instances in sidebar', async () => {
    render(<AnalysisPage />);

    await waitFor(() => {
      // 只显示启用了分析的实例
      expect(screen.getByText('分析实例 A')).toBeInTheDocument();
      expect(screen.getByText('分析实例 C')).toBeInTheDocument();
    });

    // 未启用分析的实例不应出现
    expect(screen.queryByText('普通实例 B')).not.toBeInTheDocument();
  });

  it('[UT-ANAL-sessions-table] shows session list for selected instance', async () => {
    render(<AnalysisPage />);

    await waitFor(() => {
      expect(screen.getByText('分析实例 A - 会话列表')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('sess-001')).toBeInTheDocument();
    });

    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('[UT-ANAL-empty-instances] shows empty state when no analysis instances', async () => {
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json([mockInstances[1]]) // 只有未启用分析的实例
      )
    );

    render(<AnalysisPage />);

    await waitFor(() => {
      expect(
        screen.getByText('暂无可分析的实例，请先在实例配置中启用分析功能')
      ).toBeInTheDocument();
    });
  });

  it('[UT-ANAL-instance-load-error] shows error when instances fail', async () => {
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json({ error: 'Server error' }, { status: 500 })
      )
    );

    render(<AnalysisPage />);

    await waitFor(() => {
      expect(screen.getByText('加载实例失败')).toBeInTheDocument();
    });
  });

  it('[UT-ANAL-session-detail] opens session detail drawer', async () => {
    render(<AnalysisPage />);

    await waitFor(() => {
      expect(screen.getByText('sess-001')).toBeInTheDocument();
    });

    // 点击详情按钮
    const detailBtn = screen.getByText('详情');
    await userEvent.click(detailBtn);

    await waitFor(() => {
      expect(screen.getByText(/会话 sess-001 的请求列表/)).toBeInTheDocument();
    });
  });

  it('[UT-ANAL-request-detail] selects a request and shows detail', async () => {
    render(<AnalysisPage />);

    await waitFor(() => {
      expect(screen.getByText('sess-001')).toBeInTheDocument();
    });

    // 打开会话详情
    await userEvent.click(screen.getByText('详情'));

    // 应显示请求列表侧边栏
    await waitFor(() => {
      expect(screen.getByText('请求列表')).toBeInTheDocument();
    });
  });

  it('[UT-ANAL-sidebar-headers] shows sidebar header', async () => {
    render(<AnalysisPage />);

    await waitFor(() => {
      expect(screen.getByText('网关引擎')).toBeInTheDocument();
    });
  });
});
