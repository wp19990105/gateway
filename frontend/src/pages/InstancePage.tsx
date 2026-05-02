import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Space, message, Popconfirm, Tooltip } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getInstances, createInstance, updateInstance, deleteInstance } from '../services/api';
import { getUpstreams } from '../services/api';
import type { Instance, Upstream } from '../types';

const { Option } = Select;

interface InstanceFormValues {
  name: string;
  upstream_id: number;
  auth_mode: 'fixed' | 'passthrough';
}

const InstancePage = () => {
  const [data, setData] = useState<Instance[]>([]);
  const [upstreams, setUpstreams] = useState<Upstream[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Instance | null>(null);
  const [form] = Form.useForm<InstanceFormValues>();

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
    });
    setModalVisible(true);
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      if (editingRecord) {
        await updateInstance(editingRecord.id, values);
        message.success('更新成功');
      } else {
        await createInstance(values);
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
      message.success("已复制地址");
    } catch {
      message.error("复制失败，请手动复制");
    }
  };

  const columns: ColumnsType<Instance> = [
    { title: '名称', dataIndex: 'name' },
    { title: '关联上游', render: (_, r) => upstreams.find(u => u.id === r.upstreamId)?.name || '-' },
    { title: '认证方式', dataIndex: 'authMode', render: (v: string) => v === 'fixed' ? '固定 Key' : '透传 Key' },
    { title: '状态', dataIndex: 'enabled', render: (v: boolean) => v ? '启用' : '禁用' },
    {
      title: '访问地址',
      dataIndex: 'pathPrefix',
      render: (text: string) => (
        <Space>
          <span>{`/gateway/${text}/`}</span>
          <Tooltip title="复制">
            <Button icon={<CopyOutlined />} size="small" onClick={() => copyToClipboard(`${window.location.origin}/gateway/${text}/`)} />
          </Tooltip>
        </Space>
      )
    },
    { title: '创建时间', dataIndex: 'createdAt', render: (v: string) => new Date(v).toLocaleString() },
    {
      title: '操作',
      render: (_, record) => (
        <Space>
          <Button size="small" onClick={() => openEdit(record)}>编辑</Button>
          <Popconfirm title="确定删除?" onConfirm={() => handleDelete(record.id)}>
            <Button size="small" danger>删除</Button>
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
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="upstream_id" label="关联上游 LLM" rules={[{ required: true }]}>
            <Select placeholder="选择上游">
              {upstreams.map(u => (
                <Option key={u.id} value={u.id}>{u.name} ({u.protocol})</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="auth_mode" label="认证方式" rules={[{ required: true }]}>
            <Select>
              <Option value="fixed">fixed - 使用上游 API Key</Option>
              <Option value="passthrough">passthrough - 透传客户端 Key</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default InstancePage;
