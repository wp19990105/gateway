import { useState, useEffect, useCallback } from 'react';
import {
  getUpstreams,
  createUpstream,
  updateUpstream,
  deleteUpstream,
} from '../services/api';
import type { Upstream, CreateUpstreamPayload, UpdateUpstreamPayload } from '../types';

interface UseUpstreamsReturn {
  upstreams: Upstream[];
  loading: boolean;
  error: string | null;
  fetchUpstreams: () => Promise<void>;
  create: (payload: CreateUpstreamPayload) => Promise<Upstream>;
  update: (id: number, payload: UpdateUpstreamPayload) => Promise<Upstream>;
  remove: (id: number) => Promise<void>;
}

export function useUpstreams(): UseUpstreamsReturn {
  const [upstreams, setUpstreams] = useState<Upstream[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUpstreams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getUpstreams();
      setUpstreams(res.data);
    } catch {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUpstreams();
  }, [fetchUpstreams]);

  const create = useCallback(
    async (payload: CreateUpstreamPayload): Promise<Upstream> => {
      const res = await createUpstream(payload);
      return res.data;
    },
    []
  );

  const update = useCallback(
    async (id: number, payload: UpdateUpstreamPayload): Promise<Upstream> => {
      const res = await updateUpstream(id, payload);
      return res.data;
    },
    []
  );

  const remove = useCallback(async (id: number): Promise<void> => {
    await deleteUpstream(id);
  }, []);

  return { upstreams, loading, error, fetchUpstreams, create, update, remove };
}
