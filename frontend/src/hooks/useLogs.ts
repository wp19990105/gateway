import { useState, useEffect, useRef, useCallback } from 'react';
import { getLogs, getLogDetail, getInstances } from '../services/api';
import type { LogEntry, LogDetail, Instance, LogFilters } from '../types';

interface PaginationState {
  current: number;
  pageSize: number;
  total: number;
}

interface UseLogsReturn {
  logs: LogEntry[];
  instances: Instance[];
  loading: boolean;
  error: string | null;
  pagination: PaginationState;
  filters: LogFilters;
  setFilters: (filters: LogFilters) => void;
  fetchLogs: (page?: number, pageSize?: number) => Promise<void>;
  detailRecord: LogDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  fetchDetail: (requestId: string) => Promise<void>;
  clearDetail: () => void;
}

const defaultFilters: LogFilters = {
  start_time: null,
  end_time: null,
  status_code: undefined,
  instance_id: undefined,
  path_search: '',
};

export function useLogs(): UseLogsReturn {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationState>({
    current: 1,
    pageSize: 20,
    total: 0,
  });
  const [filters, setFilters] = useState<LogFilters>(defaultFilters);

  const [detailRecord, setDetailRecord] = useState<LogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const fetchIdRef = useRef(0);

  // 加载实例列表（用于过滤下拉框）
  useEffect(() => {
    getInstances()
      .then((res) => setInstances(res.data))
      .catch(() => {});
  }, []);

  const fetchLogs = useCallback(
    async (page = 1, pageSize = 20) => {
      const fetchId = ++fetchIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const params = {
          page,
          page_size: pageSize,
          start_time: filters.start_time ? filters.start_time.toISOString() : null,
          end_time: filters.end_time ? filters.end_time.toISOString() : null,
          status_code: filters.status_code,
          instance_id: filters.instance_id,
          path_search: filters.path_search || undefined,
        };
        const res = await getLogs(params);
        if (fetchId !== fetchIdRef.current) return;
        setLogs(res.data.items);
        setPagination({ current: page, pageSize, total: res.data.total });
      } catch {
        if (fetchId !== fetchIdRef.current) return;
        setError('加载失败');
      } finally {
        if (fetchId === fetchIdRef.current) {
          setLoading(false);
        }
      }
    },
    [filters]
  );

  // 筛选条件变化时自动重新加载
  useEffect(() => {
    setPagination((prev) => ({ ...prev, current: 1 }));
    fetchLogs(1, pagination.pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const fetchDetail = useCallback(async (requestId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setDetailRecord(null);
    try {
      const res = await getLogDetail(requestId);
      setDetailRecord(res.data);
    } catch {
      setDetailError('详情加载失败，请稍后重试');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const clearDetail = useCallback(() => {
    setDetailRecord(null);
    setDetailError(null);
  }, []);

  return {
    logs,
    instances,
    loading,
    error,
    pagination,
    filters,
    setFilters,
    fetchLogs,
    detailRecord,
    detailLoading,
    detailError,
    fetchDetail,
    clearDetail,
  };
}
