import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TimelineView from '../../src/components/TimelineView';
import type { TimelineEvent } from '../../src/types';

const mockEvents: TimelineEvent[] = [
  { type: 'system', label: '请求开始', content: '接收到 POST /v1/chat/completions', turnIndex: 0 },
  { type: 'user-input', label: '用户输入', content: '{"model":"gpt-4","messages":[{"role":"user","content":"Hello"}]}', turnIndex: 1 },
  { type: 'llm-response', label: 'LLM 响应', content: '{"choices":[{"message":{"content":"Hi there!"}}]}', turnIndex: 1 },
  { type: 'tool-call', label: '工具调用', content: 'get_weather', toolName: 'get_weather', toolArgs: '{"city":"Beijing"}', turnIndex: 1 },
  { type: 'tool-result', label: '工具返回', content: '{"temperature":25}', turnIndex: 1 },
];

describe('TimelineView', () => {
  it('[UT-TV-empty] shows empty placeholder when no events', () => {
    render(<TimelineView events={[]} />);
    expect(screen.getByText('无执行链路数据')).toBeInTheDocument();
  });

  it('[UT-TV-event-count] shows event count', () => {
    render(<TimelineView events={mockEvents} />);
    expect(screen.getByText('共 5 个事件')).toBeInTheDocument();
  });

  it('[UT-TV-event-labels] renders all event labels', () => {
    render(<TimelineView events={mockEvents} />);
    expect(screen.getByText('请求开始')).toBeInTheDocument();
    expect(screen.getByText('用户输入')).toBeInTheDocument();
    expect(screen.getByText('LLM 响应')).toBeInTheDocument();
    // "工具调用"和"工具返回"同时作为 label 和 Tag 出现，用 getAllByText
    expect(screen.getAllByText('工具调用').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('工具返回')).toBeInTheDocument();
  });

  it('[UT-TV-event-types] renders type tags in Chinese', () => {
    render(<TimelineView events={mockEvents} />);
    expect(screen.getByText('系统')).toBeInTheDocument();
    expect(screen.getByText('用户')).toBeInTheDocument();
    expect(screen.getByText('LLM')).toBeInTheDocument();
    expect(screen.getByText('工具结果')).toBeInTheDocument();
  });

  it('[UT-TV-tool-call-expand] toggles tool call arguments on click', async () => {
    render(<TimelineView events={mockEvents} />);

    // "参数" 按钮存在
    const paramButton = screen.getByText('参数');
    expect(paramButton).toBeInTheDocument();

    // 参数内容默认隐藏
    const preBefore = document.querySelector('pre');
    expect(preBefore).toBeNull();

    // 点击展开
    await userEvent.click(paramButton);
    const preAfter = document.querySelector('pre');
    expect(preAfter).not.toBeNull();
    expect(preAfter!.textContent).toContain('city');

    // 再次点击收起
    await userEvent.click(paramButton);
    expect(document.querySelector('pre')).toBeNull();
  });

  it('[UT-TV-turn-boundary] shows turn separator between user inputs', () => {
    const multiTurnEvents: TimelineEvent[] = [
      { type: 'user-input', label: '第一轮', content: 'Q1', turnIndex: 1 },
      { type: 'llm-response', label: '回复', content: 'A1', turnIndex: 1 },
      { type: 'user-input', label: '第二轮', content: 'Q2', turnIndex: 2 },
      { type: 'llm-response', label: '回复', content: 'A2', turnIndex: 2 },
    ];

    render(<TimelineView events={multiTurnEvents} />);
    expect(screen.getByText('── 新一轮对话 ──')).toBeInTheDocument();
  });

  it('[UT-TV-no-turn-boundary] no separator when first event is system', () => {
    const systemFirstEvents: TimelineEvent[] = [
      { type: 'system', label: '系统', content: 'start', turnIndex: 0 },
      { type: 'user-input', label: '输入', content: 'Q', turnIndex: 1 },
    ];

    render(<TimelineView events={systemFirstEvents} />);
    expect(screen.queryByText('── 新一轮对话 ──')).not.toBeInTheDocument();
  });

  it('[UT-TV-event-content] renders event content text', () => {
    render(<TimelineView events={mockEvents} />);
    expect(screen.getByText('接收到 POST /v1/chat/completions')).toBeInTheDocument();
    expect(screen.getByText('get_weather')).toBeInTheDocument();
    expect(screen.getByText('{"temperature":25}')).toBeInTheDocument();
  });
});
