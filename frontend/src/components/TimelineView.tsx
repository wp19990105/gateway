import { useState } from 'react';
import { Typography, Tag, Button, theme } from 'antd';
import { DownOutlined, RightOutlined, ToolOutlined, RobotOutlined, UserOutlined, SettingOutlined, FileTextOutlined } from '@ant-design/icons';
import type { TimelineEvent } from '../types';

const EVENT_CONFIG: Record<string, { color: string; icon: React.ReactNode }> = {
  system: { color: '#8c8c8c', icon: <SettingOutlined /> },
  'user-input': { color: '#1890ff', icon: <UserOutlined /> },
  'llm-response': { color: '#52c41a', icon: <RobotOutlined /> },
  'tool-call': { color: '#fa8c16', icon: <ToolOutlined /> },
  'tool-result': { color: '#722ed1', icon: <FileTextOutlined /> },
};

const TimelineView = ({ events }: { events: TimelineEvent[] }) => {
  const { token } = theme.useToken();
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<number>>(new Set());

  if (events.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 48, color: token.colorTextSecondary }}>
        <Typography.Text type="secondary">
          无法解析执行链路。该请求可能不是标准的 AI 对话格式，或请求体为空。
        </Typography.Text>
      </div>
    );
  }

  const toggleToolCall = (idx: number) => {
    setExpandedToolCalls((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  // 计算哪些 turn 之间有用户输入，用于显示分隔线
  const turnBoundaries = new Set<number>();
  for (let i = 1; i < events.length; i++) {
    if (events[i].type === 'user-input' && events[i - 1].type !== 'system') {
      turnBoundaries.add(i);
    }
  }

  return (
    <div style={{ padding: '8px 0' }}>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          共 {events.length} 个事件
        </Typography.Text>
      </div>

      <div style={{ position: 'relative', paddingLeft: 36 }}>
        {/* 主时间线 */}
        <div
          style={{
            position: 'absolute',
            left: 15,
            top: 0,
            bottom: 0,
            width: 2,
            background: token.colorBorderSecondary,
          }}
        />

        {events.map((event, idx) => {
          const config = EVENT_CONFIG[event.type];
          const isToolEvent = event.type === 'tool-call' || event.type === 'tool-result';
          const eventKey = `${event.type}-${idx}`;

          return (
            <div key={eventKey} style={{ marginBottom: idx < events.length - 1 ? 4 : 0 }}>
              {/* Turn 分隔线 */}
              {turnBoundaries.has(idx) && (
                <div
                  style={{
                    margin: '16px 0 16px -36px',
                    padding: '4px 16px 4px 52px',
                    background: token.colorFillQuaternary,
                    borderRadius: token.borderRadiusSM,
                    fontSize: token.fontSizeSM,
                    color: token.colorTextSecondary,
                    fontWeight: 500,
                  }}
                >
                  ── 新一轮对话 ──
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'flex-start', position: 'relative' }}>
                {/* 圆点 */}
                <div
                  style={{
                    position: 'absolute',
                    left: -22,
                    top: 6,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: config.color,
                    border: `2px solid ${token.colorBgContainer}`,
                    boxShadow: `0 0 0 2px ${config.color}33`,
                    zIndex: 1,
                    flexShrink: 0,
                  }}
                />

                {/* 内容卡片 */}
                <div
                  style={{
                    flex: 1,
                    background: isToolEvent ? token.colorFillQuaternary : token.colorBgContainer,
                    border: `1px solid ${isToolEvent ? token.colorBorderSecondary : token.colorBorderSecondary}`,
                    borderRadius: token.borderRadius,
                    padding: '10px 14px',
                    marginLeft: 4,
                    transition: 'background 0.2s',
                  }}
                >
                  {/* 标题行 */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ color: config.color, fontSize: 14 }}>{config.icon}</span>
                      <Typography.Text strong style={{ fontSize: token.fontSizeSM }}>
                        {event.label}
                      </Typography.Text>
                      <Tag
                        color={
                          event.type === 'system'
                            ? 'default'
                            : event.type === 'user-input'
                              ? 'blue'
                              : event.type === 'llm-response'
                                ? 'green'
                                : event.type === 'tool-call'
                                  ? 'orange'
                                  : 'purple'
                        }
                        style={{ fontSize: 11, lineHeight: '18px', marginInlineEnd: 0 }}
                      >
                        {event.type === 'system'
                          ? '系统'
                          : event.type === 'user-input'
                            ? '用户'
                            : event.type === 'llm-response'
                              ? 'LLM'
                              : event.type === 'tool-call'
                                ? '工具调用'
                                : '工具结果'}
                      </Tag>
                    </div>

                    {event.type === 'tool-call' && event.toolArgs && (
                      <Button
                        type="link"
                        size="small"
                        icon={expandedToolCalls.has(idx) ? <DownOutlined /> : <RightOutlined />}
                        onClick={() => toggleToolCall(idx)}
                        style={{ fontSize: 12, padding: 0 }}
                      >
                        参数
                      </Button>
                    )}
                  </div>

                  {/* 内容区域 */}
                  {event.type === 'tool-call' ? (
                    <div>
                      <div
                        style={{
                          fontFamily: "'JetBrains Mono', 'SF Mono', monospace",
                          fontSize: token.fontSizeSM,
                          color: token.colorText,
                          fontWeight: 600,
                        }}
                      >
                        {event.toolName || event.content}
                      </div>

                      {expandedToolCalls.has(idx) && event.toolArgs && (
                        <pre
                          style={{
                            margin: '8px 0 0 0',
                            padding: 10,
                            background: token.colorFillSecondary,
                            borderRadius: token.borderRadiusSM,
                            fontSize: token.fontSizeSM - 1,
                            lineHeight: 1.5,
                            fontFamily: "'JetBrains Mono', 'SF Mono', monospace",
                            maxHeight: 300,
                            overflow: 'auto',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-all',
                            color: token.colorTextSecondary,
                          }}
                        >
                          {formatToolArgs(event.toolArgs)}
                        </pre>
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: token.fontSizeSM,
                        lineHeight: 1.6,
                        color: token.colorTextSecondary,
                        maxHeight: 200,
                        overflow: 'auto',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {event.content}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function formatToolArgs(args: string): string {
  try {
    return JSON.stringify(JSON.parse(args), null, 2);
  } catch {
    return args;
  }
}

export default TimelineView;
