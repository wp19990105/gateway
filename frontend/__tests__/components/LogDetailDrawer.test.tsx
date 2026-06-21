import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LogDetailDrawer from '../../src/components/LogDetailDrawer';
import type { LogDetail } from '../../src/types';

const mockRecord: LogDetail = {
  timestamp: '2025-06-01T12:00:00Z',
  request_id: 'req-test-001',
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
  client_ip: '192.168.1.1',
  error_msg: null,
  session_id: 'sess-001',
  request_body: '{"model":"gpt-4","messages":[{"role":"user","content":"Hello"}]}',
  response_body: '{"choices":[{"message":{"content":"Hi!"}}]}',
  request_headers: '{"content-type":"application/json"}',
  caller_request_headers: '{"authorization":"Bearer sk-xxx"}',
  response_headers: '{"content-type":"application/json"}',
  caller_request_line: 'POST /v1/chat/completions HTTP/1.1',
  upstream_request_line: 'POST /v1/chat/completions HTTP/1.1',
  upstream_response_line: 'HTTP/1.1 200 OK',
  caller_response_line: 'HTTP/1.1 200 OK',
  timeline: [
    { type: 'system', label: '请求开始', content: '接收到请求', turnIndex: 0 },
    { type: 'user-input', label: '用户输入', content: 'Hello', turnIndex: 1 },
    { type: 'llm-response', label: 'LLM 响应', content: 'Hi!', turnIndex: 1 },
  ],
};

describe('LogDetailDrawer', () => {
  it('[UT-LDD-basic-info] renders basic info section', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    expect(screen.getByText('基本信息')).toBeInTheDocument();
    expect(screen.getByText('POST')).toBeInTheDocument();
    expect(screen.getByText('/v1/chat/completions')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getByText('150 ms')).toBeInTheDocument();
    expect(screen.getByText('Test Instance')).toBeInTheDocument();
    expect(screen.getByText('192.168.1.1')).toBeInTheDocument();
  });

  it('[UT-LDD-error-msg] shows error message when present', () => {
    const recordWithError = {
      ...mockRecord,
      status_code: 500,
      error_msg: 'Upstream connection timeout',
    };

    render(<LogDetailDrawer record={recordWithError} />);
    expect(screen.getByText('Upstream connection timeout')).toBeInTheDocument();
  });

  it('[UT-LDD-status-tag] shows error tag for 5xx status', () => {
    const record500 = { ...mockRecord, status_code: 502 };
    render(<LogDetailDrawer record={record500} />);
    expect(screen.getByText('502')).toBeInTheDocument();
  });

  it('[UT-LDD-raw-log-section] renders raw log section', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    expect(screen.getByText('原始日志')).toBeInTheDocument();
    expect(screen.getByText('调用方 ↔ 网关')).toBeInTheDocument();
    expect(screen.getByText('网关 ↔ 上游')).toBeInTheDocument();
  });

  it('[UT-LDD-raw-log-titles] shows request/response titles for caller-gateway', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    expect(screen.getByText('调用方发送给网关的请求')).toBeInTheDocument();
    expect(screen.getByText('网关返回给调用方的响应')).toBeInTheDocument();
  });

  it('[UT-LDD-view-switch] switches to gateway-upstream view', async () => {
    render(<LogDetailDrawer record={mockRecord} />);

    // 默认视角：调用方 ↔ 网关
    expect(screen.getByText('调用方发送给网关的请求')).toBeInTheDocument();

    // 切换到网关 ↔ 上游
    await userEvent.click(screen.getByText('网关 ↔ 上游'));

    expect(screen.getByText('网关转发给上游 LLM 的请求')).toBeInTheDocument();
    expect(screen.getByText('上游 LLM 返回给网关的响应')).toBeInTheDocument();
  });

  it('[UT-LDD-timeline-section] renders execution timeline section', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    expect(screen.getByText('执行链路')).toBeInTheDocument();
    expect(screen.getByText('时间线')).toBeInTheDocument();
    expect(screen.getByText('序列图')).toBeInTheDocument();
  });

  it('[UT-LDD-timeline-events] shows timeline events in default mode', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    expect(screen.getByText('请求开始')).toBeInTheDocument();
    expect(screen.getByText('用户输入')).toBeInTheDocument();
    expect(screen.getByText('LLM 响应')).toBeInTheDocument();
  });

  it('[UT-LDD-sequence-tab] switches to sequence diagram tab', async () => {
    render(<LogDetailDrawer record={mockRecord} />);

    await userEvent.click(screen.getByText('序列图'));

    // 应显示序列图组件（有 dsl 或错误提示）
    // 空 timeline_dsl 会显示"无执行链路数据"
    expect(screen.getByText('无执行链路数据')).toBeInTheDocument();
  });

  it('[UT-LDD-http-message-format] formats request body as JSON', () => {
    render(<LogDetailDrawer record={mockRecord} />);

    // 请求体被格式化后应包含模型名
    expect(screen.getByText(/"model"/)).toBeInTheDocument();
  });

  it('[UT-LDD-empty-body] shows empty placeholder for empty body', () => {
    const record = { ...mockRecord, response_body: '' };
    render(<LogDetailDrawer record={record} />);

    // 空 body 在 pre 中显示 "(空)"（作为 HTTP 消息体的一部分）
    // 使用正则匹配，因为 "(空)" 嵌入在更长的 HTTP 格式化文本中
    expect(screen.getByText(/空/)).toBeInTheDocument();
  });
});
