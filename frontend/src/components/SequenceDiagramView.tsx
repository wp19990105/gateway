import { useEffect, useRef, useState } from 'react';
import { Typography, Spin, Segmented } from 'antd';
import mermaid from 'mermaid';

let initialized = false;

function initMermaid() {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    sequence: {
      diagramMarginX: 50,
      diagramMarginY: 20,
      actorMargin: 80,
      width: 160,
      height: 50,
      boxMargin: 10,
      boxTextMargin: 5,
      noteMargin: 10,
      messageMargin: 40,
      mirrorActors: false,
      useMaxWidth: true,
    },
  });
  initialized = true;
}

const SequenceDiagramView = ({ dsl }: { dsl: string }) => {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'diagram' | 'code'>('diagram');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    if (!dsl) {
      setError('无法解析执行链路：请求体中没有找到 AI 对话消息');
      setLoading(false);
      return;
    }

    if (mode === 'code') {
      setError(null);
      setLoading(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    setLoading(true);
    setError(null);

    async function render() {
      try {
        initMermaid();

        container!.innerHTML = '';

        const id = `seq-diag-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const { svg } = await mermaid.render(id, dsl);

        if (!cancelled) {
          container!.innerHTML = svg;
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setError(`序列图渲染失败：${msg}`);
          setLoading(false);
        }
      }
    }

    render();

    return () => {
      cancelled = true;
    };
  }, [dsl, mode]);

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Segmented
          size="small"
          value={mode}
          onChange={(val) => setMode(val as 'diagram' | 'code')}
          options={[
            { label: '图形', value: 'diagram' },
            { label: '代码', value: 'code' },
          ]}
        />
      </div>

      {/* 代码视图 */}
      {mode === 'code' && (
        <pre style={{
          margin: 0,
          padding: 12,
          background: '#f5f5f5',
          borderRadius: 6,
          fontSize: 13,
          lineHeight: 1.6,
          fontFamily: "'JetBrains Mono', 'SF Mono', 'Fira Code', monospace",
          maxHeight: 600,
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
        }}>
          {dsl}
        </pre>
      )}

      {/* 图形视图：容器始终挂载，仅通过 display 切换可见性 */}
      <div style={{ display: mode === 'diagram' ? 'block' : 'none' }}>
        {error ? (
          <div style={{ textAlign: 'center', padding: 48 }}>
            <Typography.Text type="secondary">{error}</Typography.Text>
            <br />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              请切换到"代码"视图查看原始 DSL
            </Typography.Text>
          </div>
        ) : (
          <div style={{ position: 'relative', minHeight: 80 }}>
            {loading && (
              <div style={{ textAlign: 'center', padding: 48, position: 'absolute', inset: 0, zIndex: 1, background: 'rgba(255,255,255,0.7)' }}>
                <Spin />
              </div>
            )}
            <div
              ref={containerRef}
              style={{ overflow: 'auto', maxWidth: '100%' }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default SequenceDiagramView;
