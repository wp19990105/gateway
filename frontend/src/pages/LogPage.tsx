import { useEffect, useState } from 'react';
import { Table, Input, Select, DatePicker, Space, Button, message, Drawer, Typography, Descriptions, Tag, Card, Collapse, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TablePaginationConfig } from 'antd';
import type { Dayjs } from 'dayjs';
import { getLogs, getInstances } from '../services/api';
import type { LogEntry, Instance, LogFilters } from '../types';
import { SEMANTIC_COLORS } from '../theme';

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
  const [detailRecord, setDetailRecord] = useState<LogEntry | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDetail = (record: LogEntry) => {
    setDetailRecord(record);
    setDrawerOpen(true);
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
        rowKey={(r, i) => r.timestamp + i}
        loading={loading}
        pagination={pagination}
        onChange={handleTableChange}
        scroll={{ x: 1200 }}
      />
      <Drawer
        title="请求详情"
        placement="right"
        size="large"
        open={drawerOpen}
        onClose={closeDetail}
      >
        {detailRecord && <LogDetailDrawer record={detailRecord} />}
      </Drawer>
    </div>
  );
};

const formatHeaders = (raw: string): string => {
  if (!raw || raw === '{}') return '(空)';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

const formatBody = (body: string): string => {
  if (!body) return '(空)';
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
};

const countJsonKeys = (raw: string): number => {
  if (!raw) return 0;
  try { return Object.keys(JSON.parse(raw)).length; } catch { return 0; }
};

const StageSection = ({ title, line, headers, body }: { title: string; line: string; headers: string; body: string }) => {
  const { token } = theme.useToken();
  return (
  <div style={{ marginBottom: 24 }}>
    <Typography.Title level={5}>{title}</Typography.Title>
    <Card size="small" style={{ marginBottom: 8 }} title="请求行 / 响应行">
      <pre style={{ margin: 0, fontSize: token.fontSizeSM, lineHeight: 1.5, fontWeight: 500, fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace" }}>
        {line || '(空)'}
      </pre>
    </Card>
    <Card size="small" style={{ marginBottom: 8 }} title={`Headers (${countJsonKeys(headers)} 个)`}>
      <pre style={{ margin: 0, maxHeight: 240, overflow: 'auto', fontSize: token.fontSizeSM, lineHeight: 1.5, fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace" }}>
        {formatHeaders(headers)}
      </pre>
    </Card>
    <Card size="small" title={`Body (${body ? body.length + ' 字符' : '空'})`}>
      <pre style={{ margin: 0, maxHeight: 300, overflow: 'auto', fontSize: token.fontSizeSM, lineHeight: 1.5, fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace" }}>
        {formatBody(body)}
      </pre>
    </Card>
  </div>
)};

const LogDetailDrawer = ({ record }: { record: LogEntry }) => (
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

    <Collapse
      defaultActiveKey={['1', '2', '3', '4']}
      items={[
        {
          key: '1',
          label: '阶段 1: 调用方 → 网关 (请求)',
          children: <StageSection title="调用方发送给网关的请求" line={record.caller_request_line} headers={record.caller_request_headers} body={record.request_body} />,
        },
        {
          key: '2',
          label: '阶段 2: 网关 → 上游 (请求)',
          children: <StageSection title="网关转发给上游 LLM 的请求" line={record.upstream_request_line} headers={record.request_headers} body={record.request_body} />,
        },
        {
          key: '3',
          label: '阶段 3: 上游 → 网关 (响应)',
          children: <StageSection title="上游 LLM 的响应" line={record.upstream_response_line} headers={record.response_headers} body={record.response_body} />,
        },
        {
          key: '4',
          label: '阶段 4: 网关 → 调用方 (响应)',
          children: <StageSection title="网关返回给调用方的响应" line={record.caller_response_line} headers={record.response_headers} body={record.response_body} />,
        },
      ]}
    />
  </>
);

export default LogPage;
