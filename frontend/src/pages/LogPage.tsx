import { useEffect, useState } from 'react';
import { Table, Input, Select, DatePicker, Space, Button, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TablePaginationConfig } from 'antd';
import type { Dayjs } from 'dayjs';
import { getLogs, getInstances } from '../services/api';
import type { LogEntry, Instance, LogFilters } from '../types';

const { RangePicker } = DatePicker;
const { Option } = Select;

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
    { title: '网关实例', dataIndex: 'upstream_name' },
    { title: '状态码', dataIndex: 'status_code', width: 80 },
    { title: '耗时(ms)', dataIndex: 'latency_ms', width: 100 },
    { title: '客户端IP', dataIndex: 'client_ip', width: 130 },
    {
      title: '请求体',
      dataIndex: 'request_body',
      render: (v: string) => <pre style={{ maxWidth: 200, overflow: 'auto', maxHeight: 100 }}>{v}</pre>
    },
    {
      title: '响应体',
      dataIndex: 'response_body',
      render: (v: string) => <pre style={{ maxWidth: 200, overflow: 'auto', maxHeight: 100 }}>{v}</pre>
    },
    {
      title: '错误信息',
      dataIndex: 'error_msg',
      ellipsis: true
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
        >
          <Option value={200}>200</Option>
          <Option value={400}>400</Option>
          <Option value={502}>502</Option>
          <Option value={504}>504</Option>
        </Select>
        <Select
          placeholder="网关实例"
          allowClear
          style={{ width: 200 }}
          onChange={(val) => setFilters({...filters, instance_id: val})}
        >
          {instances.map(i => (
            <Option key={i.id} value={i.id}>{i.name}</Option>
          ))}
        </Select>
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
    </div>
  );
};

export default LogPage;
