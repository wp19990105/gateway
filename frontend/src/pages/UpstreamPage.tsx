import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Space, message, Popconfirm } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { getUpstreams, createUpstream, updateUpstream, deleteUpstream } from '../services/api';
import type { Upstream } from '../types';

interface UpstreamFormValues {
  name: string;
  protocol: 'openai' | 'anthropic';
  base_url: string;
  api_key: string;
}

const UpstreamPage = () => {
  const [data, setData] = useState<Upstream[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Upstream | null>(null);
  const [form] = Form.useForm<UpstreamFormValues>();

  const fetchData = async () => {
    try {
      const res = await getUpstreams();
      setData(res.data);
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

  const openEdit = (record: Upstream) => {
    setEditingRecord(record);
    form.setFieldsValue({
      name: record.name,
      protocol: record.protocol,
      base_url: record.baseUrl,
      api_key: record.apiKey || "",
    });
    setModalVisible(true);
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      if (editingRecord) {
        await updateUpstream(editingRecord.id, values);
        message.success('更新成功');
      } else {
        await createUpstream(values);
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
      await deleteUpstream(id);
      message.success('删除成功');
      fetchData();
    } catch {
      message.error("删除失败");
    }
  };

  const columns: ColumnsType<Upstream> = [
    { title: '名称', dataIndex: 'name' },
    { title: '协议类型', dataIndex: 'protocol' },
    { title: 'API 地址', dataIndex: 'baseUrl', ellipsis: true },
    { title: 'API Key', dataIndex: 'apiKey', ellipsis: true, render: () => '***' },
    { title: '创建时间', dataIndex: 'createdAt', render: (v: string) => new Date(v).toLocaleString() },
    {
      title: '操作',
      render: (_, record) => (
        <Space>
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
      <Button type="primary" onClick={openCreate} style={{ marginBottom: 16 }}>添加上游 LLM</Button>
      <Table columns={columns} dataSource={data} rowKey="id" />
      <Modal
        title={editingRecord ? '编辑上游' : '创建上游'}
        open={modalVisible}
        onOk={handleOk}
        onCancel={() => setModalVisible(false)}
        cancelText="取消"
        okText="确定"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="protocol" label="协议类型" rules={[{ required: true, message: '请选择协议类型' }]}>
            <Select
              options={[
                { value: 'openai', label: 'OpenAI 兼容' },
                { value: 'anthropic', label: 'Anthropic 兼容' },
              ]}
            />
          </Form.Item>
          <Form.Item name="base_url" label="API 地址" rules={[{ required: true, message: '请输入 API 地址' }]}>
            <Input placeholder="https://api.openai.com" />
          </Form.Item>
          <Form.Item name="api_key" label="API Key" rules={[{ required: true, message: '请输入 API Key' }]}>
            <Input.Password placeholder="sk-..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default UpstreamPage;
