import { useState, useEffect, useCallback } from 'react';
import {
  getInstances,
  getUpstreams,
  createInstance,
  updateInstance,
  deleteInstance,
} from '../services/api';
import type {
  Instance,
  Upstream,
  CreateInstancePayload,
  UpdateInstancePayload,
} from '../types';

interface UseInstancesReturn {
  instances: Instance[];
  upstreams: Upstream[];
  loading: boolean;
  error: string | null;
  fetchData: () => Promise<void>;
  create: (payload: CreateInstancePayload) => Promise<Instance>;
  update: (id: number, payload: UpdateInstancePayload) => Promise<Instance>;
  remove: (id: number) => Promise<void>;
}

export function useInstances(): UseInstancesReturn {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [upstreams, setUpstreams] = useState<Upstream[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [instancesRes, upstreamsRes] = await Promise.all([
        getInstances(),
        getUpstreams(),
      ]);
      setInstances(instancesRes.data);
      setUpstreams(upstreamsRes.data);
    } catch {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const create = useCallback(
    async (payload: CreateInstancePayload): Promise<Instance> => {
      const res = await createInstance(payload);
      return res.data;
    },
    []
  );

  const update = useCallback(
    async (id: number, payload: UpdateInstancePayload): Promise<Instance> => {
      const res = await updateInstance(id, payload);
      return res.data;
    },
    []
  );

  const remove = useCallback(async (id: number): Promise<void> => {
    await deleteInstance(id);
  }, []);

  return { instances, upstreams, loading, error, fetchData, create, update, remove };
}
