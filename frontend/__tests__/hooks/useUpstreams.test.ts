import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useUpstreams } from '../../src/hooks/useUpstreams';
import type { Upstream } from '../../src/types';

const mockUpstreams: Upstream[] = [
  {
    id: 1,
    name: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com',
    apiKey: 'sk-test',
    createdAt: '2025-01-01T00:00:00Z',
  },
  {
    id: 2,
    name: 'Anthropic',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    apiKey: 'sk-ant-test',
    createdAt: '2025-02-01T00:00:00Z',
  },
];

const server = setupServer(
  http.get('/api/admin/upstreams', () => HttpResponse.json(mockUpstreams)),
  http.post('/api/admin/upstreams', () =>
    HttpResponse.json(
      { id: 3, name: 'new-upstream', protocol: 'openai', baseUrl: 'https://new.example.com', createdAt: '2025-03-01T00:00:00Z' },
      { status: 201 }
    )
  ),
  http.put('/api/admin/upstreams/:id', () =>
    HttpResponse.json({ ...mockUpstreams[0], name: 'Updated' })
  ),
  http.delete('/api/admin/upstreams/:id', () =>
    HttpResponse.json(null, { status: 204 })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('useUpstreams', () => {
  it('[UT-HOOK-UP-load] loads upstreams on mount', async () => {
    const { result } = renderHook(() => useUpstreams());

    // 初始状态：loading
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.upstreams).toHaveLength(2);
    expect(result.current.upstreams[0].name).toBe('OpenAI');
    expect(result.current.upstreams[1].name).toBe('Anthropic');
    expect(result.current.error).toBeNull();
  });

  it('[UT-HOOK-UP-error] sets error when fetch fails', async () => {
    server.use(
      http.get('/api/admin/upstreams', () =>
        HttpResponse.json({ error: 'Server error' }, { status: 500 })
      )
    );

    const { result } = renderHook(() => useUpstreams());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('加载失败');
    expect(result.current.upstreams).toHaveLength(0);
  });

  it('[UT-HOOK-UP-create] returns created upstream', async () => {
    const { result } = renderHook(() => useUpstreams());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const created = await result.current.create({
      name: 'new-upstream',
      protocol: 'openai',
      base_url: 'https://new.example.com',
      api_key: 'sk-new',
    });

    expect(created.name).toBe('new-upstream');
    expect(created.id).toBe(3);
  });

  it('[UT-HOOK-UP-update] returns updated upstream', async () => {
    const { result } = renderHook(() => useUpstreams());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const updated = await result.current.update(1, { name: 'Updated' });
    expect(updated.name).toBe('Updated');
  });

  it('[UT-HOOK-UP-remove] deletes upstream without error', async () => {
    const { result } = renderHook(() => useUpstreams());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await expect(result.current.remove(1)).resolves.toBeUndefined();
  });

  it('[UT-HOOK-UP-fetch-refresh] refresh reloads data', async () => {
    const { result } = renderHook(() => useUpstreams());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // 改变 mock 返回数据
    server.use(
      http.get('/api/admin/upstreams', () =>
        HttpResponse.json([mockUpstreams[0]])
      )
    );

    await result.current.fetchUpstreams();

    await waitFor(() => {
      expect(result.current.upstreams).toHaveLength(1);
    });
  });
});
