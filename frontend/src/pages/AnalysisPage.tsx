import { useEffect, useRef, useState } from 'react';
import { Layout, Menu, Table, Button, Drawer, message, Pagination, Empty } from 'antd';
import { BarChartOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { TablePaginationConfig } from 'antd';
import { getInstances, getInstanceSessions, getSessionRequests, getLogDetail } from '../services/api';
import type { Instance, SessionSummary, LogEntry, LogDetail } from '../types';
import LogDetailDrawer from '../components/LogDetailDrawer';

const { Sider, Content } = Layout;

const AnalysisPage = () => {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsPagination, setSessionsPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const fetchSeqRef = useRef(0);

  // Session detail drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [requests, setRequests] = useState<LogEntry[]>([]);

  // Request detail within drawer
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [requestDetail, setRequestDetail] = useState<LogDetail | null>(null);
  const [requestDetailLoading, setRequestDetailLoading] = useState(false);
  const [requestsPagination, setRequestsPagination] = useState({ current: 1, pageSize: 100, total: 0 });

  useEffect(() => {
    getInstances()
      .then((res) => {
        const analysisInstances = res.data.filter((i) => i.analysisConfig?.enabled);
        setInstances(analysisInstances);
        if (analysisInstances.length > 0) {
          setSelectedInstanceId(analysisInstances[0].pathPrefix);
        }
      })
      .catch(() => message.error('加载实例失败'));
  }, []);

  useEffect(() => {
    if (selectedInstanceId) {
      setDrawerOpen(false);
      setSelectedSessionId(null);
      setSelectedRequestId(null);
      setRequestDetail(null);
      fetchSessions(1, 20);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedInstanceId]);

  const fetchSessions = async (page = 1, pageSize = 20) => {
    if (!selectedInstanceId) return;
    const seq = ++fetchSeqRef.current;
    setSessions([]);
    setSessionsLoading(true);
    try {
      const res = await getInstanceSessions(selectedInstanceId, { page, page_size: pageSize });
      if (seq !== fetchSeqRef.current) return;
      setSessions(res.data.items);
      setSessionsPagination({ current: page, pageSize, total: res.data.total });
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setSessions([]);
      message.error('加载会话列表失败');
    } finally {
      if (seq === fetchSeqRef.current) {
        setSessionsLoading(false);
      }
    }
  };

  const openSessionDetail = async (session: SessionSummary) => {
    setSelectedSessionId(session.session_id);
    setDrawerOpen(true);
    setSelectedRequestId(null);
    setRequestDetail(null);
    fetchSessionRequests(session.session_id);
  };

  const fetchSessionRequests = async (sessionId: string, page = 1, pageSize = 100) => {
    if (!selectedInstanceId) return;
    try {
      const res = await getSessionRequests(sessionId, selectedInstanceId, { page, page_size: pageSize });
      setRequests(res.data.items);
      setRequestsPagination({ current: page, pageSize, total: res.data.total });
      if (res.data.items.length > 0 && page === 1) {
        selectRequest(res.data.items[0].request_id);
      }
    } catch {
      message.error('加载请求列表失败');
    }
  };

  const selectRequest = async (requestId: string) => {
    setSelectedRequestId(requestId);
    setRequestDetailLoading(true);
    try {
      const res = await getLogDetail(requestId);
      setRequestDetail(res.data);
    } catch {
      message.error('加载请求详情失败');
    } finally {
      setRequestDetailLoading(false);
    }
  };

  const handleSessionsTableChange = (pag: TablePaginationConfig) => {
    fetchSessions(pag.current!, pag.pageSize!);
  };

  const sessionColumns: ColumnsType<SessionSummary> = [
    { title: 'Session ID', dataIndex: 'session_id', ellipsis: true, width: 200 },
    { title: '请求数量', dataIndex: 'request_count', width: 100 },
    { title: '首次请求时间', dataIndex: 'first_request_at', render: (v: string) => {
      const d = new Date(v);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }, width: 180 },
    { title: '最后请求时间', dataIndex: 'last_request_at', render: (v: string) => {
      const d = new Date(v);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }, width: 180 },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_: unknown, record: SessionSummary) => (
        <Button type="link" size="small" onClick={() => openSessionDetail(record)}>
          详情
        </Button>
      ),
    },
  ];

  const selectedInstance = instances.find((i) => i.pathPrefix === selectedInstanceId);

  return (
    <Layout style={{ height: '100%', background: '#fff' }}>
      <Sider width={240} theme="light" style={{ borderRight: '1px solid #f0f0f0', overflow: 'auto' }}>
        <div style={{ padding: '12px 16px', fontWeight: 600, fontSize: 14, color: '#999' }}>网关引擎</div>
        <Menu
          mode="inline"
          selectedKeys={selectedInstanceId ? [selectedInstanceId] : []}
          onClick={({ key }) => setSelectedInstanceId(key)}
          items={instances.map((i) => ({
            key: i.pathPrefix,
            icon: <BarChartOutlined />,
            label: i.name,
          }))}
        />
      </Sider>
      <Content style={{ padding: '16px 24px', overflow: 'auto' }}>
        {instances.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 80 }}>
            <Empty description="暂无可分析的实例，请先在实例配置中启用分析功能" />
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 12, fontSize: 16, fontWeight: 500 }}>
              {selectedInstance ? `${selectedInstance.name} - 会话列表` : '会话列表'}
            </div>
            <Table
              columns={sessionColumns}
              dataSource={sessions}
              rowKey="session_id"
              loading={sessionsLoading}
              pagination={sessionsPagination}
              onChange={handleSessionsTableChange}
              scroll={{ x: 740 }}
              locale={{ emptyText: '该实例暂无会话记录' }}
            />
          </>
        )}

        <Drawer
          title={selectedSessionId ? `会话 ${selectedSessionId} 的请求列表` : '会话详情'}
          placement="right"
          size={1100}
          open={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setSelectedSessionId(null);
            setSelectedRequestId(null);
            setRequestDetail(null);
          }}
          closable={{ placement: 'end' }}
        >
          <Layout style={{ height: '100%', background: '#fff' }}>
            <Sider width={240} theme="light" style={{ borderRight: '1px solid #f0f0f0', overflow: 'auto' }}>
              <div style={{ padding: '8px 12px', fontWeight: 600, fontSize: 13, color: '#999' }}>请求列表</div>
              <Menu
                mode="inline"
                selectedKeys={selectedRequestId ? [selectedRequestId] : []}
                onClick={({ key }) => selectRequest(key)}
                items={requests.map((r) => ({
                  key: r.request_id,
                  label: r.request_id.slice(0, 8) + '...',
                }))}
              />
              {requestsPagination.total > requestsPagination.pageSize && (
                <div style={{ padding: '8px 12px' }}>
                  <Pagination
                    size="small"
                    simple
                    current={requestsPagination.current}
                    pageSize={requestsPagination.pageSize}
                    total={requestsPagination.total}
                    onChange={(page, pageSize) => {
                      if (selectedSessionId) fetchSessionRequests(selectedSessionId, page, pageSize);
                    }}
                  />
                </div>
              )}
            </Sider>
            <Content style={{ padding: '12px 16px', overflow: 'auto' }}>
              {requestDetailLoading && <div style={{ textAlign: 'center', padding: 48 }}>加载中...</div>}
              {!requestDetailLoading && requestDetail && <LogDetailDrawer record={requestDetail} />}
              {!requestDetailLoading && !requestDetail && (
                <div style={{ textAlign: 'center', padding: 48, color: '#999' }}>请选择左侧请求查看详情</div>
              )}
            </Content>
          </Layout>
        </Drawer>
      </Content>
    </Layout>
  );
};

export default AnalysisPage;
