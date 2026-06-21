import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getInstances,
  getInstanceSessions,
  getSessionRequests,
  getLogDetail,
} from '../services/api';
import type { Instance, SessionSummary, LogEntry, LogDetail } from '../types';

interface PaginationState {
  current: number;
  pageSize: number;
  total: number;
}

interface UseSessionsReturn {
  instances: Instance[];
  loading: boolean;
  error: string | null;
  selectedInstanceId: string | null;
  setSelectedInstanceId: (id: string) => void;
  sessions: SessionSummary[];
  sessionsLoading: boolean;
  sessionsPagination: PaginationState;
  fetchSessions: (page?: number, pageSize?: number) => Promise<void>;
  requests: LogEntry[];
  requestsPagination: PaginationState;
  fetchSessionRequests: (
    sessionId: string,
    page?: number,
    pageSize?: number
  ) => Promise<void>;
  requestDetail: LogDetail | null;
  requestDetailLoading: boolean;
  fetchRequestDetail: (requestId: string) => Promise<void>;
  clearSessionDetail: () => void;
}

export function useSessions(): UseSessionsReturn {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(
    null
  );

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsPagination, setSessionsPagination] = useState<PaginationState>({
    current: 1,
    pageSize: 20,
    total: 0,
  });

  const [requests, setRequests] = useState<LogEntry[]>([]);
  const [requestsPagination, setRequestsPagination] = useState<PaginationState>({
    current: 1,
    pageSize: 100,
    total: 0,
  });

  const [requestDetail, setRequestDetail] = useState<LogDetail | null>(null);
  const [requestDetailLoading, setRequestDetailLoading] = useState(false);

  const fetchSeqRef = useRef(0);

  // 加载启用分析的实例列表
  useEffect(() => {
    getInstances()
      .then((res) => {
        const analysisInstances = res.data.filter(
          (i) => i.analysisConfig?.enabled
        );
        setInstances(analysisInstances);
        if (analysisInstances.length > 0 && !selectedInstanceId) {
          setSelectedInstanceId(analysisInstances[0].pathPrefix);
        }
        setLoading(false);
      })
      .catch(() => {
        setError('加载实例失败');
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSessions = useCallback(
    async (page = 1, pageSize = 20) => {
      if (!selectedInstanceId) return;
      const seq = ++fetchSeqRef.current;
      setSessions([]);
      setSessionsLoading(true);
      try {
        const res = await getInstanceSessions(selectedInstanceId, {
          page,
          page_size: pageSize,
        });
        if (seq !== fetchSeqRef.current) return;
        setSessions(res.data.items);
        setSessionsPagination({ current: page, pageSize, total: res.data.total });
      } catch {
        if (seq !== fetchSeqRef.current) return;
        setSessions([]);
        setError('加载会话列表失败');
      } finally {
        if (seq === fetchSeqRef.current) {
          setSessionsLoading(false);
        }
      }
    },
    [selectedInstanceId]
  );

  // 实例切换时重新加载会话
  useEffect(() => {
    if (selectedInstanceId) {
      fetchSessions(1, 20);
    }
  }, [selectedInstanceId, fetchSessions]);

  const fetchSessionRequests = useCallback(
    async (sessionId: string, page = 1, pageSize = 100) => {
      if (!selectedInstanceId) return;
      try {
        const res = await getSessionRequests(sessionId, selectedInstanceId, {
          page,
          page_size: pageSize,
        });
        setRequests(res.data.items);
        setRequestsPagination({
          current: page,
          pageSize,
          total: res.data.total,
        });
      } catch {
        setError('加载请求列表失败');
      }
    },
    [selectedInstanceId]
  );

  const fetchRequestDetail = useCallback(async (requestId: string) => {
    setRequestDetailLoading(true);
    try {
      const res = await getLogDetail(requestId);
      setRequestDetail(res.data);
    } catch {
      setError('加载请求详情失败');
    } finally {
      setRequestDetailLoading(false);
    }
  }, []);

  const clearSessionDetail = useCallback(() => {
    setRequestDetail(null);
  }, []);

  return {
    instances,
    loading,
    error,
    selectedInstanceId,
    setSelectedInstanceId,
    sessions,
    sessionsLoading,
    sessionsPagination,
    fetchSessions,
    requests,
    requestsPagination,
    fetchSessionRequests,
    requestDetail,
    requestDetailLoading,
    fetchRequestDetail,
    clearSessionDetail,
  };
}
