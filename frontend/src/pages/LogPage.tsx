import { useEffect, useMemo, useState } from 'react';
import { Table, Input, Select, DatePicker, Space, Button, message, Drawer, Typography, Descriptions, Tag, Segmented, Tooltip, theme } from 'antd';
import { CopyOutlined, WarningOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { TablePaginationConfig } from 'antd';
import type { Dayjs } from 'dayjs';
import { getLogs, getLogDetail, getInstances } from '../services/api';
import type { LogEntry, LogDetail, Instance, LogFilters } from '../types';
import { SEMANTIC_COLORS } from '../theme';
import { reconstructStream, isStreamingResponse } from '../utils/streamReconstruction';

const { RangePicker } = DatePicker;

interface PaginationState {
  current: number;
  pageSize: number;
  total: number;
}

const LogPage = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState<PaginationState>({ current: 1, pageSize: 20, total: 0 });
  const [filters, setFilters] = useState<LogFilters>({
    start_time: null,
    end_time: null,
    status_code: undefined,
    instance_id: undefined,
    path_search: '',
  });
  const [detailRecord, setDetailRecord] = useState<LogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDetail = async (record: LogEntry) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const res = await getLogDetail(record.request_id);
      setDetailRecord(res.data);
    } catch {
      message.error("加载详情失败");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDrawerOpen(false);
    setDetailRecord(null);
  };

  const fetchLogs = async (page = 1, pageSize = 20) => {
    setLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        start_time: filters.start_time ? filters.start_time.toISOString() : null,
        end_time: filters.end_time ? filters.end_time.toISOString() : null,
        status_code: filters.status_code,
        instance_id: filters.instance_id,
        path_search: filters.path_search || undefined,
      };
      const res = await getLogs(params);
      setLogs(res.data.items);
      setPagination(prev => ({ ...prev, current: page, total: res.data.total }));
    } catch {
      message.error("加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getInstances().then(res => setInstances(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchLogs(1, pagination.pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const columns: ColumnsType<LogEntry> = [
    { title: '时间戳', dataIndex: 'timestamp', render: (v: string) => new Date(v).toLocaleString(), width: 180 },
    { title: '方法', dataIndex: 'method', width: 80 },
    { title: '路径', dataIndex: 'path', ellipsis: true },
    { title: '协议', dataIndex: 'protocol', width: 90, render: (v: string) => v ? <Tag color="blue">{v}</Tag> : null },
    { title: '模型', dataIndex: 'model', ellipsis: true, width: 150 },
    { title: '网关实例', dataIndex: 'instance_name' },
    { title: '状态码', dataIndex: 'status_code', width: 80 },
    { title: '耗时(ms)', dataIndex: 'latency_ms', width: 100 },
    { title: '客户端IP', dataIndex: 'client_ip', width: 130 },
    {
      title: '错误信息',
      dataIndex: 'error_msg',
      ellipsis: true
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      fixed: 'right',
      render: (_: unknown, record: LogEntry) => (
        <Button type="link" size="small" onClick={() => openDetail(record)}>
          详情
        </Button>
      ),
    }
  ];

  const handleTableChange = (pag: TablePaginationConfig) => {
    fetchLogs(pag.current!, pag.pageSize!);
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }} wrap>
        <RangePicker
          showTime
          onChange={(dates: [Dayjs | null, Dayjs | null] | null) => {
            setFilters({
              ...filters,
              start_time: dates ? dates[0]?.toDate() ?? null : null,
              end_time: dates ? dates[1]?.toDate() ?? null : null,
            });
          }}
        />
        <Select
          placeholder="状态码"
          allowClear
          style={{ width: 120 }}
          onChange={(val) => setFilters({...filters, status_code: val})}
          options={[
            { value: 200, label: '200' },
            { value: 400, label: '400' },
            { value: 502, label: '502' },
            { value: 504, label: '504' },
          ]}
        />
        <Select
          placeholder="网关实例"
          allowClear
          style={{ width: 200 }}
          onChange={(val) => setFilters({...filters, instance_id: val})}
          options={instances.map(i => ({ value: i.pathPrefix, label: i.name }))}
        />
        <Input.Search
          placeholder="路径模糊搜索"
          style={{ width: 200 }}
          onSearch={(val) => setFilters({...filters, path_search: val})}
        />
        <Button onClick={() => fetchLogs(1, pagination.pageSize)}>刷新</Button>
      </Space>
      <Table
        columns={columns}
        dataSource={logs}
        rowKey={(r) => r.request_id}
        loading={loading}
        pagination={pagination}
        onChange={handleTableChange}
        scroll={{ x: 1200 }}
      />
      <Drawer
        title="请求详情"
        placement="right"
        size={1100}
        open={drawerOpen}
        onClose={closeDetail}
        loading={detailLoading}
      >
        {detailRecord && <LogDetailDrawer record={detailRecord} />}
      </Drawer>
    </div>
  );
};

const formatHttpMessage = (line: string, headers: string, body: string): string => {
  const parts: string[] = [line || ''];

  if (headers && headers !== '{}') {
    try {
      const obj = JSON.parse(headers);
      for (const [k, v] of Object.entries(obj)) {
        parts.push(`${k}: ${v}`);
      }
    } catch {
      parts.push(headers);
    }
  }

  parts.push('');

  if (body) {
    try {
      parts.push(JSON.stringify(JSON.parse(body), null, 2));
    } catch {
      parts.push(body);
    }
  }

  return parts.join('\n');
};

const StageSection = ({ title, line, headers, body, isStreaming, requestPath }: { title: string; line: string; headers: string; body: string; isStreaming?: boolean; requestPath?: string }) => {
  const { token } = theme.useToken();
  const [streamMode, setStreamMode] = useState<'raw' | 'reconstructed'>('raw');

  const showStreamToggle = isStreaming && !!body;

  const reconstructionResult = useMemo(() => {
    if (showStreamToggle) {
      return reconstructStream(body, requestPath);
    }
    return null;
  }, [body, showStreamToggle, requestPath]);

  // 根据当前模式决定显示的 body 内容
  let displayBody = body;
  if (showStreamToggle && streamMode === 'reconstructed' && reconstructionResult?.json) {
    displayBody = JSON.stringify(reconstructionResult.json, null, 2);
  }

  const fullHttpMessage = formatHttpMessage(line, headers, displayBody);

  // 流式模式：复制按钮只复制当前展示的 body 内容（原始 SSE 或还原 JSON）
  // 非流式模式：复制完整 HTTP 消息
  const copyContent = showStreamToggle ? displayBody : fullHttpMessage;

  const handleCopy = () => {
    const text = copyContent;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => message.success('已复制'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  };

  const fallbackCopy = (text: string) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      message.success('已复制');
    } catch {
      message.error('复制失败');
    }
    document.body.removeChild(textarea);
  };

  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>{title}</Typography.Title>
        <Space size="small">
          {showStreamToggle && (
            <>
              <Segmented
                size="small"
                value={streamMode}
                onChange={(val) => setStreamMode(val as 'raw' | 'reconstructed')}
                options={[
                  { label: 'Raw Stream', value: 'raw' },
                  { label: 'Reconstructed', value: 'reconstructed' },
                ]}
              />
              {reconstructionResult?.incomplete && (
                <Tooltip title="流式内容不完整或存在解析错误">
                  <Tag color="warning" icon={<WarningOutlined />} style={{ marginInlineEnd: 0 }}>不完整</Tag>
                </Tooltip>
              )}
            </>
          )}
          <Tooltip title={showStreamToggle ? '复制当前视图内容' : '复制内容'}>
            <Button size="small" icon={<CopyOutlined />} onClick={handleCopy} />
          </Tooltip>
        </Space>
      </div>
      <pre style={{
        margin: 0,
        padding: 12,
        background: token.colorFillSecondary,
        borderRadius: token.borderRadius,
        fontSize: token.fontSizeSM,
        lineHeight: 1.6,
        fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace",
        maxHeight: 500,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-all',
      }}>
        {fullHttpMessage}
      </pre>
    </div>
  );
};

const LogDetailDrawer = ({ record }: { record: LogDetail }) => {
  const [viewMode, setViewMode] = useState<'caller-gateway' | 'gateway-upstream'>('caller-gateway');

  const isCallerGateway = viewMode === 'caller-gateway';

  const leftTitle = isCallerGateway ? '调用方发送给网关的请求' : '网关转发给上游 LLM 的请求';
  const leftLine = isCallerGateway ? record.caller_request_line : record.upstream_request_line;
  const leftHeaders = isCallerGateway ? record.caller_request_headers : record.request_headers;

  const rightTitle = isCallerGateway ? '网关返回给调用方的响应' : '上游 LLM 返回给网关的响应';
  const rightLine = isCallerGateway ? record.caller_response_line : record.upstream_response_line;

  const responseIsStreaming = isStreamingResponse(record.response_headers, record.response_body);

  return (
    <>
      <Descriptions column={3} size="small" bordered style={{ marginBottom: 24 }}>
        <Descriptions.Item label="时间">
          {new Date(record.timestamp).toLocaleString()}
        </Descriptions.Item>
        <Descriptions.Item label="方法">
          <Tag color={SEMANTIC_COLORS.primary}>{record.method}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="路径">{record.path}</Descriptions.Item>
        <Descriptions.Item label="状态码">
          <Tag color={record.status_code < 400 ? SEMANTIC_COLORS.success : SEMANTIC_COLORS.error}>{record.status_code}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="耗时">{record.latency_ms} ms</Descriptions.Item>
        <Descriptions.Item label="实例">{record.instance_name}</Descriptions.Item>
        <Descriptions.Item label="客户端 IP">{record.client_ip}</Descriptions.Item>
        {record.error_msg && (
          <Descriptions.Item label="错误信息" span={3}>
            <Typography.Text type="danger">{record.error_msg}</Typography.Text>
          </Descriptions.Item>
        )}
      </Descriptions>

      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'center' }}>
        <Segmented
          value={viewMode}
          onChange={(val) => setViewMode(val as typeof viewMode)}
          options={[
            { label: '调用方 ↔ 网关', value: 'caller-gateway' },
            { label: '网关 ↔ 上游', value: 'gateway-upstream' },
          ]}
        />
      </div>

      <div style={{ display: 'flex', gap: 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <StageSection title={leftTitle} line={leftLine} headers={leftHeaders} body={record.request_body} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <StageSection title={rightTitle} line={rightLine} headers={record.response_headers} body={record.response_body} isStreaming={responseIsStreaming} requestPath={record.path} />
        </div>
      </div>
    </>
  );
};

export default LogPage;
