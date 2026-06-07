import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Switch, Space, message, Popconfirm, Tooltip, Drawer, Typography, theme } from 'antd';
import { CopyOutlined, BugOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getInstances, createInstance, updateInstance, deleteInstance } from '../services/api';
import { getUpstreams } from '../services/api';
import type { Instance, Upstream } from '../types';

interface InstanceFormValues {
  name: string;
  upstream_id: number;
  auth_mode: 'fixed' | 'passthrough';
  analysis_enabled: boolean;
  analysis_session_header: string;
}

const InstancePage = () => {
  const { token } = theme.useToken();
  const [data, setData] = useState<Instance[]>([]);
  const [upstreams, setUpstreams] = useState<Upstream[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Instance | null>(null);
  const [form] = Form.useForm<InstanceFormValues>();
  const [debugDrawerOpen, setDebugDrawerOpen] = useState(false);
  const [debugInstance, setDebugInstance] = useState<Instance | null>(null);

  const fetchData = async () => {
    try {
      const [instancesRes, upstreamsRes] = await Promise.all([getInstances(), getUpstreams()]);
      setData(instancesRes.data);
      setUpstreams(upstreamsRes.data);
    } catch {
      message.error("加载失败");
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => {
    setEditingRecord(null);
    form.resetFields();
    setModalVisible(true);
  };

  const openEdit = (record: Instance) => {
    setEditingRecord(record);
    form.setFieldsValue({
      name: record.name,
      upstream_id: record.upstreamId,
      auth_mode: record.authMode,
      analysis_enabled: record.analysisConfig?.enabled ?? false,
      analysis_session_header: record.analysisConfig?.sessionHeaderName ?? '',
    });
    setModalVisible(true);
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        name: values.name,
        upstream_id: values.upstream_id,
        auth_mode: values.auth_mode,
        analysis_config: values.analysis_enabled
          ? { enabled: true, sessionHeaderName: values.analysis_session_header || undefined }
          : { enabled: false },
      };
      if (editingRecord) {
        await updateInstance(editingRecord.id, payload);
        message.success('更新成功');
      } else {
        await createInstance(payload);
        message.success('创建成功');
      }
      setModalVisible(false);
      fetchData();
    } catch {
      message.error("操作失败");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteInstance(id);
      message.success('删除成功');
      fetchData();
    } catch {
      message.error("删除失败");
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success("已复制");
    } catch {
      message.error("复制失败，请手动复制");
    }
  };

  const getUpstream = (instance: Instance) => upstreams.find(u => u.id === instance.upstreamId);

  const buildGatewayUrl = (instance: Instance) => {
    const upstream = getUpstream(instance);
    const base = `${window.location.origin}/gateway/${instance.pathPrefix}`;
    if (upstream?.protocol === 'openai') {
      return `${base}/v1/`;
    }
    return `${base}/`;
  };

  const buildCurlCommand = (instance: Instance) => {
    const upstream = getUpstream(instance);
    const url = buildGatewayUrl(instance);
    if (upstream?.protocol === 'anthropic') {
      return `curl ${url}v1/messages \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{
    "model": "claude-sonnet-4-6",
    "max_tokens": 1024,
    "messages": [{"role": "user", "content": "Hello"}]
  }'`;
    }
    return `curl ${url}chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -d '{
    "model": "gpt-4",
    "messages": [{"role": "user", "content": "Hello"}]
  }'`;
  };

  const openDebugDrawer = (record: Instance) => {
    setDebugInstance(record);
    setDebugDrawerOpen(true);
  };

  const columns: ColumnsType<Instance> = [
    { title: '名称', dataIndex: 'name' },
    { title: '关联上游', render: (_, r) => upstreams.find(u => u.id === r.upstreamId)?.name || '-' },
    { title: '认证方式', dataIndex: 'authMode', render: (v: string) => v === 'fixed' ? '固定 Key' : '透传 Key' },
    {
      title: '访问地址',
      dataIndex: 'pathPrefix',
      render: (text: string, record: Instance) => {
        const url = buildGatewayUrl(record);
        const displayPath = getUpstream(record)?.protocol === 'openai'
          ? `/gateway/${text}/v1/`
          : `/gateway/${text}/`;
        return (
          <Space>
            <span>{displayPath}</span>
            <Tooltip title="复制">
              <Button type="link" icon={<CopyOutlined />} onClick={() => copyToClipboard(url)} />
            </Tooltip>
          </Space>
        );
      }
    },
    { title: '最近30天请求数', dataIndex: 'requestCount30d' },
    { title: '最近请求时间', dataIndex: 'lastRequestAt', render: (v: string | null) => v ? new Date(v).toLocaleString() : '-' },
    { title: '创建时间', dataIndex: 'createdAt', render: (v: string) => new Date(v).toLocaleString() },
    {
      title: '操作',
      render: (_, record) => (
        <Space>
          <Button type="link" icon={<BugOutlined />} onClick={() => openDebugDrawer(record)}>调试</Button>
          <Button type="link" onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除?" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" danger>删除</Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Button type="primary" onClick={openCreate} style={{ marginBottom: 16 }}>创建网关实例</Button>
      <Table columns={columns} dataSource={data} rowKey="id" />
      <Modal
        title={editingRecord ? '编辑实例' : '创建实例'}
        open={modalVisible}
        onOk={handleOk}
        onCancel={() => setModalVisible(false)}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="upstream_id" label="关联上游 LLM" rules={[{ required: true, message: '请选择关联上游' }]}>
            <Select
              placeholder="选择上游"
              options={upstreams.map(u => ({ value: u.id, label: `${u.name} (${u.protocol})` }))}
            />
          </Form.Item>
          <Form.Item name="auth_mode" label="认证方式" rules={[{ required: true, message: '请选择认证方式' }]}>
            <Select
              options={[
                { value: 'fixed', label: 'fixed - 使用上游 API Key' },
                { value: 'passthrough', label: 'passthrough - 透传客户端 Key' },
              ]}
            />
          </Form.Item>
          <Form.Item name="analysis_enabled" label="应用分析" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.analysis_enabled !== cur.analysis_enabled}>
            {({ getFieldValue }) =>
              getFieldValue('analysis_enabled') ? (
                <Form.Item
                  name="analysis_session_header"
                  label="Session ID 请求头"
                  rules={[{ required: true, message: '请输入请求头字段名' }]}
                >
                  <Input placeholder="例如 X-Session-ID" />
                </Form.Item>
              ) : null
            }
          </Form.Item>
        </Form>
      </Modal>
      <Drawer
        title="对接调试"
        open={debugDrawerOpen}
        onClose={() => setDebugDrawerOpen(false)}
        size="large"
        closable={{ placement: 'end' }}
      >
        {debugInstance && (
          <div>
            <Typography.Title level={5}>Base URL</Typography.Title>
            <Typography.Paragraph copyable={{ text: buildGatewayUrl(debugInstance) }}>
              <pre style={{ background: token.colorBgLayout, padding: token.paddingMD, borderRadius: token.borderRadius }}>
                {buildGatewayUrl(debugInstance)}
              </pre>
            </Typography.Paragraph>
            <Typography.Title level={5} style={{ marginTop: 24 }}>cURL 示例</Typography.Title>
            <Typography.Paragraph copyable={{ text: buildCurlCommand(debugInstance) }}>
              <pre style={{ background: '#2d2d2d', color: '#d4d4d4', padding: token.paddingMD, borderRadius: token.borderRadius, overflow: 'auto', fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace" }}>
                {buildCurlCommand(debugInstance)}
              </pre>
            </Typography.Paragraph>
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default InstancePage;
