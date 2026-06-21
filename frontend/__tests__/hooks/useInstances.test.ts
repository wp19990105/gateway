import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useInstances } from '../../src/hooks/useInstances';
import type { Instance, Upstream } from '../../src/types';

const mockUpstreams: Upstream[] = [
  { id: 1, name: 'OpenAI', protocol: 'openai', baseUrl: 'https://api.openai.com', createdAt: '2025-01-01T00:00:00Z' },
];

const mockInstances: Instance[] = [
  {
    id: 1,
    name: 'My Instance',
    upstreamId: 1,
    authMode: 'fixed',
    pathPrefix: 'abc123',
    createdAt: '2025-01-01T00:00:00Z',
    requestCount30d: 42,
    lastRequestAt: '2025-06-01T12:00:00Z',
    analysisConfig: null,
  },
  {
    id: 2,
    name: 'Passthrough Instance',
    upstreamId: 1,
    authMode: 'passthrough',
    pathPrefix: 'def456',
    createdAt: '2025-02-01T00:00:00Z',
    requestCount30d: 10,
    lastRequestAt: null,
    analysisConfig: { enabled: true, sessionHeaderName: 'X-Session-ID' },
  },
];

const server = setupServer(
  http.get('/api/admin/instances', () => HttpResponse.json(mockInstances)),
  http.get('/api/admin/upstreams', () => HttpResponse.json(mockUpstreams)),
  http.post('/api/admin/instances', () =>
    HttpResponse.json({ id: 3, name: 'new-instance' }, { status: 201 })
  ),
  http.put('/api/admin/instances/:id', () =>
    HttpResponse.json({ ...mockInstances[0], name: 'Updated Instance' })
  ),
  http.delete('/api/admin/instances/:id', () =>
    HttpResponse.json(null, { status: 204 })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('useInstances', () => {
  it('[UT-HOOK-INST-load] loads instances and upstreams on mount', async () => {
    const { result } = renderHook(() => useInstances());

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.instances).toHaveLength(2);
    expect(result.current.instances[0].name).toBe('My Instance');
    expect(result.current.instances[1].authMode).toBe('passthrough');
    expect(result.current.upstreams).toHaveLength(1);
    expect(result.current.upstreams[0].name).toBe('OpenAI');
    expect(result.current.error).toBeNull();
  });

  it('[UT-HOOK-INST-error] sets error when fetch fails', async () => {
    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json({ error: 'Server error' }, { status: 500 })
      )
    );

    const { result } = renderHook(() => useInstances());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('加载失败');
    expect(result.current.instances).toHaveLength(0);
  });

  it('[UT-HOOK-INST-create] returns created instance', async () => {
    const { result } = renderHook(() => useInstances());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const created = await result.current.create({
      name: 'new-instance',
      upstream_id: 1,
      auth_mode: 'fixed',
    });

    expect(created.name).toBe('new-instance');
    expect(created.id).toBe(3);
  });

  it('[UT-HOOK-INST-update] returns updated instance', async () => {
    const { result } = renderHook(() => useInstances());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const updated = await result.current.update(1, {
      name: 'Updated Instance',
    });
    expect(updated.name).toBe('Updated Instance');
  });

  it('[UT-HOOK-INST-remove] deletes instance without error', async () => {
    const { result } = renderHook(() => useInstances());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await expect(result.current.remove(1)).resolves.toBeUndefined();
  });

  it('[UT-HOOK-INST-fetch-refresh] refresh reloads both lists', async () => {
    const { result } = renderHook(() => useInstances());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    server.use(
      http.get('/api/admin/instances', () =>
        HttpResponse.json([mockInstances[0]])
      ),
      http.get('/api/admin/upstreams', () => HttpResponse.json([]))
    );

    await result.current.fetchData();

    await waitFor(() => {
      expect(result.current.instances).toHaveLength(1);
      expect(result.current.upstreams).toHaveLength(0);
    });
  });
});
