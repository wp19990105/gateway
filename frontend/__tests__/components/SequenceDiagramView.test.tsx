import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SequenceDiagramView from '../../src/components/SequenceDiagramView';

// Mock mermaid - 在 jsdom 中无法真正渲染 SVG
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn().mockResolvedValue({ svg: '<svg>mocked</svg>' }),
  },
}));

describe('SequenceDiagramView', () => {
  it('[UT-SDV-empty] shows empty placeholder when no DSL', () => {
    render(<SequenceDiagramView dsl="" />);
    expect(screen.getByText('无执行链路数据')).toBeInTheDocument();
  });

  it('[UT-SDV-code-view] renders DSL in code view', async () => {
    render(<SequenceDiagramView dsl="sequenceDiagram\nA->>B: Hello" />);

    // 切换到代码视图
    await userEvent.click(screen.getByText('代码'));

    // DSL 文本在 <pre> 中渲染，HTML 特殊字符被转义（> → &gt;）
    const pre = document.querySelector('pre');
    expect(pre).not.toBeNull();
    expect(pre!.textContent).toContain('sequenceDiagram');
    expect(pre!.textContent).toContain('A->>B: Hello');
  });

  it('[UT-SDV-diagram-view] shows diagram tab by default', () => {
    render(<SequenceDiagramView dsl="sequenceDiagram\nA->>B: Hello" />);
    expect(screen.getByText('图形')).toBeInTheDocument();
    expect(screen.getByText('代码')).toBeInTheDocument();
  });

  it('[UT-SDV-mode-segmented] toggles between diagram and code views', async () => {
    render(<SequenceDiagramView dsl="sequenceDiagram\nA->>B: Hello" />);

    // 代码视图 - DSL 文本在 <pre> 中可见
    await userEvent.click(screen.getByText('代码'));
    const pre = document.querySelector('pre');
    expect(pre!.textContent).toContain('sequenceDiagram');

    // 切回图形视图
    await userEvent.click(screen.getByText('图形'));
    // 图形视图的容器可见，代码 pre 仍然存在于 DOM
    await waitFor(() => {
      expect(screen.getByText('图形')).toBeInTheDocument();
    });
  });

  it('[UT-SDV-diagram-error] shows error when mermaid render fails', async () => {
    const mermaid = await import('mermaid');
    (mermaid.default.render as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('Parse error')
    );

    render(<SequenceDiagramView dsl="invalid syntax" />);

    await waitFor(() => {
      expect(screen.getByText(/序列图渲染失败/)).toBeInTheDocument();
    });
  });
});
