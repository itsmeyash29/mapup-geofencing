import { useEffect, useRef, useState, useCallback } from 'react';
import { WebSocketAlertPayload } from '../types';

export type ConnectionStatus = 'connected' | 'connecting' | 'disconnected';

export interface UseWebSocketAlertsOptions {
  url?: string;
  onAlertReceived?: (alert: WebSocketAlertPayload) => void;
  reconnectInterval?: number;
}

function resolveWsUrl(explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl;
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  // Dynamic fallback: infer from current browser location
  if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    return `${proto}//${host}:8080/ws/alerts`;
  }
  return 'ws://localhost:8080/ws/alerts';
}

export function useWebSocketAlerts(
  onAlertReceivedOrOptions?: ((alert: WebSocketAlertPayload) => void) | UseWebSocketAlertsOptions
) {
  const options: UseWebSocketAlertsOptions =
    typeof onAlertReceivedOrOptions === 'function'
      ? { onAlertReceived: onAlertReceivedOrOptions }
      : onAlertReceivedOrOptions || {};

  const { url, onAlertReceived, reconnectInterval = 3000 } = options;

  const [alerts, setAlerts] = useState<WebSocketAlertPayload[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [isConnected, setIsConnected] = useState<boolean>(false);

  // Store callback in ref so updating callback won't trigger reconnect
  const onAlertRef = useRef(onAlertReceived);
  useEffect(() => {
    onAlertRef.current = onAlertReceived;
  }, [onAlertReceived]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const isUnmountedRef = useRef<boolean>(false);

  const connect = useCallback(() => {
    if (isUnmountedRef.current) return;

    // Clean up existing socket before creating new one
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch (e) {
        // ignore
      }
      wsRef.current = null;
    }

    const targetUrl = resolveWsUrl(url);
    setStatus('connecting');
    setIsConnected(false);

    try {
      const ws = new WebSocket(targetUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isUnmountedRef.current) return;
        setStatus('connected');
        setIsConnected(true);
      };

      ws.onmessage = (event: MessageEvent) => {
        if (isUnmountedRef.current) return;
        try {
          const data: WebSocketAlertPayload = JSON.parse(event.data);
          setAlerts((prev) => [data, ...prev].slice(0, 50));
          if (onAlertRef.current) {
            onAlertRef.current(data);
          }
        } catch (e) {
          console.error('Failed to parse WebSocket alert message:', e);
        }
      };

      ws.onclose = () => {
        if (isUnmountedRef.current) return;
        setStatus('disconnected');
        setIsConnected(false);
        wsRef.current = null;

        // Schedule reconnect
        if (!reconnectTimeoutRef.current) {
          reconnectTimeoutRef.current = window.setTimeout(() => {
            reconnectTimeoutRef.current = null;
            connect();
          }, reconnectInterval);
        }
      };

      ws.onerror = (err) => {
        console.warn('WebSocket connection error on:', targetUrl, err);
        // onclose will be triggered automatically following onerror
      };
    } catch (err) {
      console.error('Failed to construct WebSocket instance:', err);
      setStatus('disconnected');
      setIsConnected(false);
      if (!reconnectTimeoutRef.current) {
        reconnectTimeoutRef.current = window.setTimeout(() => {
          reconnectTimeoutRef.current = null;
          connect();
        }, reconnectInterval);
      }
    }
  }, [url, reconnectInterval]);

  useEffect(() => {
    isUnmountedRef.current = false;
    connect();

    return () => {
      isUnmountedRef.current = true;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return { alerts, isConnected, status };
}

export default useWebSocketAlerts;
