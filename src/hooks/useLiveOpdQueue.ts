import { useCallback, useEffect, useRef, useState } from 'react';
import {
  apiClient,
  getApiUrl,
  type PublicOpdQueueResponse,
} from '../services/apiClient';

export type QueueConnectionMode = 'connecting' | 'live' | 'polling' | 'offline';

const RECONNECT_DELAYS_MS = [2000, 5000, 10000, 30000] as const;
const POLL_INTERVAL_MS = 5000;

export function useLiveOpdQueue() {
  const [data, setData] = useState<PublicOpdQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<QueueConnectionMode>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting'
  );

  const esRef = useRef<EventSource | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const retryIndexRef = useRef(0);
  const lastVersionRef = useRef<number>(0);
  const wasDisconnectedRef = useRef(false);
  const mountedRef = useRef(true);

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeEventSource = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }, []);

  const applySnapshot = useCallback((snapshot: PublicOpdQueueResponse, force = false) => {
    if (!mountedRef.current) return;
    if (!force && snapshot.version < lastVersionRef.current) {
      return;
    }
    if (!force && snapshot.version === lastVersionRef.current) {
      setData((prev) =>
        prev && prev.updatedAt === snapshot.updatedAt ? prev : snapshot
      );
      return;
    }
    lastVersionRef.current = snapshot.version;
    setData(snapshot);
    setLoading(false);
    setError(null);
  }, []);

  const fetchSnapshot = useCallback(
    async (force = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionMode('offline');
        setLoading(false);
        return;
      }

      // Prevent overlapping requests
      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;

      try {
        const snapshot = await apiClient.getPublicOpdQueue({ signal: controller.signal });
        applySnapshot(snapshot, force);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || !mountedRef.current) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionMode('offline');
        } else {
          setError(err instanceof Error ? err.message : 'Unable to reach live queue.');
        }
        setLoading(false);
      }
    },
    [applySnapshot]
  );

  const startPollingFallback = useCallback(() => {
    clearPollTimer();
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setConnectionMode('offline');
      return;
    }
    setConnectionMode('polling');
    pollTimerRef.current = window.setInterval(() => {
      if (document.hidden) return;
      if (!navigator.onLine) {
        setConnectionMode('offline');
        clearPollTimer();
        return;
      }
      void fetchSnapshot(false);
    }, POLL_INTERVAL_MS);
  }, [clearPollTimer, fetchSnapshot]);

  const connectSseRef = useRef<() => void>(() => {});

  const scheduleReconnect = useCallback(() => {
    clearReconnectTimer();
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setConnectionMode('offline');
      return;
    }
    const idx = Math.min(retryIndexRef.current, RECONNECT_DELAYS_MS.length - 1);
    const delay = RECONNECT_DELAYS_MS[idx];
    retryIndexRef.current = Math.min(retryIndexRef.current + 1, RECONNECT_DELAYS_MS.length - 1);

    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      connectSseRef.current();
    }, delay);
  }, [clearReconnectTimer]);

  const connectSse = useCallback(() => {
    if (!mountedRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      closeEventSource();
      clearPollTimer();
      setConnectionMode('offline');
      return;
    }
    if (typeof EventSource === 'undefined') {
      startPollingFallback();
      void fetchSnapshot(true);
      return;
    }
    if (esRef.current && esRef.current.readyState !== EventSource.CLOSED) {
      return;
    }

    closeEventSource();
    if (!wasDisconnectedRef.current) {
      setConnectionMode((prev) => (prev === 'polling' ? 'polling' : 'connecting'));
    }

    const es = new EventSource(getApiUrl('/api/public/opd-queue/stream'));
    esRef.current = es;

    es.onopen = () => {
      if (!mountedRef.current) return;
      const reconnected = wasDisconnectedRef.current;
      wasDisconnectedRef.current = false;
      retryIndexRef.current = 0;
      clearPollTimer();
      clearReconnectTimer();
      setConnectionMode('live');
      setError(null);
      if (reconnected) {
        // Fetch complete snapshot after reconnection
        void fetchSnapshot(true);
      }
    };

    es.addEventListener('queue_snapshot', (ev) => {
      if (!mountedRef.current) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as PublicOpdQueueResponse;
        applySnapshot(parsed, false);
        setConnectionMode('live');
      } catch {
        // Ignore malformed frame
      }
    });

    es.onerror = () => {
      if (!mountedRef.current) return;
      wasDisconnectedRef.current = true;
      closeEventSource();
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        clearPollTimer();
        clearReconnectTimer();
        setConnectionMode('offline');
        return;
      }
      startPollingFallback();
      scheduleReconnect();
    };
  }, [
    applySnapshot,
    clearPollTimer,
    clearReconnectTimer,
    closeEventSource,
    fetchSnapshot,
    scheduleReconnect,
    startPollingFallback,
  ]);

  connectSseRef.current = connectSse;

  useEffect(() => {
    mountedRef.current = true;
    // Initial snapshot + SSE stream
    void fetchSnapshot(true);
    connectSse();

    const onOffline = () => {
      wasDisconnectedRef.current = true;
      closeEventSource();
      clearPollTimer();
      clearReconnectTimer();
      setConnectionMode('offline');
    };

    const onOnline = () => {
      retryIndexRef.current = 0;
      void fetchSnapshot(true);
      connectSse();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        // Pause unnecessary polling/reconnect timers while tab is inactive
        clearPollTimer();
        clearReconnectTimer();
      } else {
        // Patient returned: immediately refresh queue and restore SSE if needed
        void fetchSnapshot(true);
        if (!esRef.current || esRef.current.readyState === EventSource.CLOSED) {
          retryIndexRef.current = 0;
          connectSse();
        }
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      fetchAbortRef.current?.abort();
      clearPollTimer();
      clearReconnectTimer();
      closeEventSource();
    };
  }, [
    clearPollTimer,
    clearReconnectTimer,
    closeEventSource,
    connectSse,
    fetchSnapshot,
  ]);

  return {
    data,
    loading,
    error,
    connectionMode,
    refresh: () => fetchSnapshot(true),
  };
}
