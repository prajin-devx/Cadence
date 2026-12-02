import { useEffect, useRef, useState } from 'react';
import type { WsServerEvent } from '../types';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

interface UseWorkspaceSocketOptions {
  token: string | null;
  activeProjectId: string | null;
  onEvent: (event: WsServerEvent) => void;
  onReconnect: () => void;
}

export function useWorkspaceSocket({
  token,
  activeProjectId,
  onEvent,
  onReconnect,
}: UseWorkspaceSocketOptions): { connectionState: ConnectionState } {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  const activeProjectRef = useRef(activeProjectId);
  const hasConnectedOnceRef = useRef(false);

  onEventRef.current = onEvent;
  onReconnectRef.current = onReconnect;
  activeProjectRef.current = activeProjectId;

  useEffect(() => {
    if (!token) {
      setConnectionState('disconnected');
      hasConnectedOnceRef.current = false;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      setConnectionState('connecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const configuredBase = import.meta.env.VITE_WS_BASE_URL as string | undefined;
      const wsOrigin = configuredBase
        ? configuredBase.replace(/^http/, 'ws').replace(/\/+$/, '')
        : `${protocol}//${window.location.host}`;
      const url = `${wsOrigin}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnectionState('connected');
        if (activeProjectRef.current) {
          ws.send(JSON.stringify({ type: 'project:join', projectId: activeProjectRef.current }));
        }
        if (hasConnectedOnceRef.current) {
          onReconnectRef.current();
        }
        hasConnectedOnceRef.current = true;
      };

      ws.onmessage = (msgEvent) => {
        try {
          const parsed = JSON.parse(msgEvent.data) as WsServerEvent;
          onEventRef.current(parsed);
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnectionState('disconnected');
        const delayMs = Math.min(1000 * Math.pow(1.6, attempt), 10000);
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        // onclose handles reconnection
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token]);

  // Join project room whenever activeProjectId changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && activeProjectId) {
      ws.send(JSON.stringify({ type: 'project:join', projectId: activeProjectId }));
    }
  }, [activeProjectId, connectionState]);

  return { connectionState };
}
