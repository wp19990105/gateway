import { useState } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { Layout, Menu, Breadcrumb, Avatar, Dropdown, Space, ConfigProvider, theme } from 'antd';
import {
  ApiOutlined,
  ClusterOutlined,
  AuditOutlined,
  BarChartOutlined,
  UserOutlined,
} from '@ant-design/icons';
import UpstreamPage from './pages/UpstreamPage';
import InstancePage from './pages/InstancePage';
import LogPage from './pages/LogPage';
import AnalysisPage from './pages/AnalysisPage';
import logoPng from './assets/logo.png';
import themeConfig from './theme';

const { Sider, Header, Content } = Layout;

const menuItems = [
  { key: '/upstreams', icon: <ApiOutlined />, label: <Link to="/upstreams">LLM管理</Link> },
  { key: '/instances', icon: <ClusterOutlined />, label: <Link to="/instances">网关实例</Link> },
  { key: '/logs', icon: <AuditOutlined />, label: <Link to="/logs">日志审计</Link> },
  { key: '/analysis', icon: <BarChartOutlined />, label: <Link to="/analysis">日志分析</Link> },
];

const breadcrumbMap: Record<string, string> = {
  '/upstreams': 'LLM管理',
  '/instances': '网关实例',
  '/logs': '日志审计',
  '/analysis': '日志分析',
};

function getBreadcrumbItems(pathname: string) {
  const label = breadcrumbMap[pathname];
  return label ? [{ title: label }] : [];
}

const userMenuItems = [
  { key: 'profile', label: '个人设置' },
  { key: 'logout', label: '退出登录' },
];

function AppLayout() {
  const { token } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  const selectedKey = menuItems.find((item) =>
    location.pathname.startsWith(item.key),
  )?.key;

  return (
    <Layout style={{ height: '100vh', overflow: 'hidden' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        theme="dark"
        width={232}
        collapsedWidth={64}
      >
        <div
          style={{
            height: 48,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 8px',
            gap: 8,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            color: '#fff',
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          <img
            src={logoPng}
            alt="Logo"
            style={{ height: 32, flexShrink: 0 }}
          />
          {!collapsed && <span>AI应用分析系统</span>}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={selectedKey ? [selectedKey] : []}
          items={menuItems}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: token.colorBgContainer,
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Breadcrumb items={getBreadcrumbItems(location.pathname)} />
          <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
            <Space style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} />
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ padding: 24, overflow: 'auto' }}>
          <Routes>
            <Route path="/upstreams" element={<UpstreamPage />} />
            <Route path="/instances" element={<InstancePage />} />
            <Route path="/logs" element={<LogPage />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/" element={<Navigate to="/upstreams" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

function App() {
  return (
    <ConfigProvider theme={themeConfig}>
      <BrowserRouter>
        <AppLayout />
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
