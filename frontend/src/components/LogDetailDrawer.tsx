import { useState, useMemo } from 'react';
import { Typography, Descriptions, Tag, Segmented, Button, Space, Tooltip, message, theme } from 'antd';
import { CopyOutlined, WarningOutlined } from '@ant-design/icons';
import type { LogDetail } from '../types';
import { SEMANTIC_COLORS } from '../theme';
import { reconstructStream, isStreamingResponse } from '../utils/streamReconstruction';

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

  let displayBody = body;
  if (showStreamToggle && streamMode === 'reconstructed' && reconstructionResult?.json) {
    displayBody = JSON.stringify(reconstructionResult.json, null, 2);
  }

  const fullHttpMessage = formatHttpMessage(line, headers, displayBody);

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

export default LogDetailDrawer;
