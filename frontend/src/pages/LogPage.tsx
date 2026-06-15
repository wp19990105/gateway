import { useEffect, useRef, useState } from 'react';
import { Table, Input, Select, DatePicker, Space, Button, message, Drawer, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TablePaginationConfig } from 'antd';
import type { Dayjs } from 'dayjs';
import { getLogs, getLogDetail, getInstances } from '../services/api';
import type { LogEntry, LogDetail, Instance, LogFilters } from '../types';
import LogDetailDrawer from '../components/LogDetailDrawer';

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
  const [detailError, setDetailError] = useState<string | null>(null);
  const fetchIdRef = useRef(0);

  const openDetail = async (record: LogEntry) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetailRecord(null);
    try {
      const res = await getLogDetail(record.request_id);
      setDetailRecord(res.data);
    } catch {
      setDetailError("详情加载失败，请稍后重试");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDrawerOpen(false);
    setDetailRecord(null);
    setDetailError(null);
  };

  const fetchLogs = async (page = 1, pageSize = 20) => {
    const fetchId = ++fetchIdRef.current;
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
      if (fetchId !== fetchIdRef.current) return;
      setLogs(res.data.items);
      setPagination({ current: page, pageSize, total: res.data.total });
    } catch {
      if (fetchId !== fetchIdRef.current) return;
      message.error("加载失败");
    } finally {
      if (fetchId === fetchIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    getInstances().then(res => setInstances(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    setPagination(prev => ({ ...prev, current: 1 }));
    fetchLogs(1, pagination.pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const columns: ColumnsType<LogEntry> = [
    { title: '时间戳', dataIndex: 'timestamp', render: (v: string) => {
      const d = new Date(v);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }, width: 180 },
    { title: '方法', dataIndex: 'method', width: 80 },
    { title: '路径', dataIndex: 'path', ellipsis: true },
    { title: '协议', dataIndex: 'protocol', width: 120, render: (v: string) => {
      if (!v) return null;
      const label = v === 'openai' ? 'OpenAI 兼容' : v === 'anthropic' ? 'Anthropic' : v;
      return <Tag color="blue">{label}</Tag>;
    }},
    { title: '模型', dataIndex: 'model', ellipsis: true, width: 150 },
    { title: '网关实例', dataIndex: 'instance_name' },
    { title: '状态码', dataIndex: 'status_code', width: 80, render: (v: number) => {
      const color = v < 300 ? 'green' : v < 400 ? 'orange' : 'red';
      return <Tag color={color}>{v}</Tag>;
    }},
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
    setPagination(prev => ({ ...prev, current: pag.current!, pageSize: pag.pageSize! }));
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
        closable={{ placement: 'end' }}
      >
        {detailError && (
          <div style={{ textAlign: 'center', padding: 48, color: '#f53f3f' }}>{detailError}</div>
        )}
        {!detailError && detailRecord && <LogDetailDrawer record={detailRecord} />}
      </Drawer>
    </div>
  );
};

export default LogPage;
