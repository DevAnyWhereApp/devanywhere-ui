import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/modules/auth';
import { isAuthBypass, isAuthTokenExpired } from '@/shared/authToken';

type DesktopNotificationsBridge = {
  isSupported: () => Promise<boolean>;
  show: (payload: unknown) => Promise<unknown>;
};

type DesktopNotificationsState = {
  /** This window runs inside the desktop shell, so the desktop channel applies at all. */
  isDesktop: boolean;
  /** The shell exposes the bridge and this OS can show native notifications. */
  supported: boolean;
  /** A registration the server accepted is currently open. */
  connected: boolean;
};

const DEVICE_ID_STORAGE_KEY = 'devanywhere-desktop-device-id';
const RECONNECT_DELAY_MS = 5000;

function readBridge(): DesktopNotificationsBridge | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const bridge = (window as { devanywhereDesktop?: { desktopNotifications?: DesktopNotificationsBridge } })
    .devanywhereDesktop?.desktopNotifications;
  return bridge ?? null;
}

/**
 * The id this install registers under. It only has to be stable for one
 * renderer — the server's registry is in memory — so storage is the right home
 * for it and no main-process round trip is needed.
 */
function readDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) {
      return existing;
    }
    const created = window.crypto?.randomUUID?.()
      ?? `desktop-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    // Storage can be unavailable (private mode); a per-render id still works
    // because the server replaces a device's socket on every register.
    return `desktop-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

/** Used by this hook and its tests to build the registration socket URL. */
export function buildDesktopNotificationsUrl(token: string | null): string | null {
  const socketProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  // Login-free mode connects without a token query string (the server mounts
  // the provisioned local user at upgrade).
  if (isAuthBypass()) {
    return `${socketProtocol}//${window.location.host}/desktop-notifications`;
  }
  if (!token || isAuthTokenExpired(token)) {
    return null;
  }
  return `${socketProtocol}//${window.location.host}/desktop-notifications?token=${encodeURIComponent(token)}`;
}

/**
 * Keeps this window registered as the desktop client for the signed-in user
 * while the desktop channel is enabled, and hands every notification it
 * receives to the shell so the main process can show it natively.
 *
 * Used by the settings module's notifications tab (for the on/off state it
 * reports) and by Settings itself (for the connection it keeps). The socket is
 * closed again as soon as the channel is switched off, so "enabled" and
 * "receiving" cannot drift apart.
 */
export function useDesktopNotifications(enabled: boolean): DesktopNotificationsState {
  const { token } = useAuth();
  const bridge = useMemo(() => readBridge(), []);
  const [supported, setSupported] = useState(false);
  const [connected, setConnected] = useState(false);
  // The socket the cleanup has to close; a ref because it must survive renders
  // and be readable from the reconnect timer without re-running the effect.
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!bridge) {
      setSupported(false);
      return undefined;
    }

    bridge.isSupported()
      .then((value) => {
        if (!cancelled) {
          setSupported(Boolean(value));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSupported(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bridge]);

  useEffect(() => {
    if (!bridge || !supported || !enabled) {
      setConnected(false);
      return undefined;
    }

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let activeSocket: WebSocket | null = null;

    const connect = () => {
      const url = buildDesktopNotificationsUrl(token);
      if (!url || disposed) {
        return;
      }

      const socket = new WebSocket(url);
      activeSocket = socket;
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({
          type: 'register',
          deviceId: readDeviceId(),
        }));
      };

      socket.onmessage = (event) => {
        let frame: { type?: string; payload?: unknown } | null = null;
        try {
          frame = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (frame?.type === 'registered') {
          setConnected(true);
          return;
        }
        if (frame?.type === 'notification' && frame.payload) {
          void bridge.show(frame.payload);
        }
      };

      socket.onclose = () => {
        if (socketRef.current === socket) {
          socketRef.current = null;
        }
        setConnected(false);
        if (disposed) {
          return;
        }
        reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      const socket = activeSocket;
      activeSocket = null;
      socketRef.current = null;
      setConnected(false);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [bridge, enabled, supported, token]);

  return { isDesktop: Boolean(bridge), supported, connected };
}
