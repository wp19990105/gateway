import React from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { Layout, Menu } from 'antd';
import UpstreamPage from './pages/UpstreamPage';
import InstancePage from './pages/InstancePage';
import LogPage from './pages/LogPage';

const { Header, Content } = Layout;

function App() {
  return (
    <BrowserRouter>
      <Layout style={{ minHeight: '100vh' }}>
        <Header>
          <Menu theme="dark" mode="horizontal" selectable={false}>
            <Menu.Item key="upstream"><Link to="/upstreams">上游 LLM 配置</Link></Menu.Item>
            <Menu.Item key="instance"><Link to="/instances">网关实例管理</Link></Menu.Item>
            <Menu.Item key="logs"><Link to="/logs">请求响应日志</Link></Menu.Item>
          </Menu>
        </Header>
        <Content style={{ padding: '24px' }}>
          <Routes>
            <Route path="/upstreams" element={<UpstreamPage />} />
            <Route path="/instances" element={<InstancePage />} />
            <Route path="/logs" element={<LogPage />} />
            <Route path="/" element={<UpstreamPage />} />
          </Routes>
        </Content>
      </Layout>
    </BrowserRouter>
  );
}

export default App;