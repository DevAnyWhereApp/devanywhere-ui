import { IS_PLATFORM } from '@/shared/utils';
import { getStoredAuthToken, isAuthBypass } from '@/shared/authToken';

type ShellInitMessage = {
  type: 'init';
  projectPath: string;
  sessionId: string | null;
  hasSession: boolean;
  provider: string;
  cols: number;
  rows: number;
  initialCommand: string | null | undefined;
  isPlainShell: boolean;
  forceRestart?: boolean;
  bypassPermissions?: boolean;
  // The app theme at launch, so the server can start a CLI in the colour scheme
  // the terminal is painted in.
  colorScheme?: 'light' | 'dark';
  // Interactive plain-shell launch (Terminal tab): 'interactive' makes the
  // server spawn the shell itself with no command args. Absent keeps the
  // historical one-shot `bash -c <command>` launch.
  mode?: string;
  // The shell an interactive plain session asks for, from the discovery
  // endpoint; the server honours it only when it resolves to a discovered
  // shell.
  shellId?: string;
  // Terminal v2 multi-tab: a client-generated per-tab tag the server appends
  // to the plain_ session key, so two tabs on the same shell get two PTYs.
  // Absent keeps the v1 untagged key byte-identical.
  interactiveTag?: string;
};

type ShellResizeMessage = {
  type: 'resize';
  cols: number;
  rows: number;
};

type ShellInputMessage = {
  type: 'input';
  data: string;
};

// Terminal v2 undo-close: after the reopen window expires the client asks the
// server to terminate its PTY right away instead of letting it idle out the
// 30-minute reap timer.
type ShellCloseMessage = {
  type: 'close';
};

type ShellOutgoingMessage = ShellInitMessage | ShellResizeMessage | ShellInputMessage | ShellCloseMessage;

type ShellIncomingMessage =
  | { type: 'output'; data: string }
  // Sent instead of starting a PTY when the project path or session id is
  // rejected, so this is the only signal that the terminal will never start.
  | { type: 'error'; message?: string }
  | { type: 'auth_url'; url?: string }
  // The app theme the Claude CLI in the pty was launched for. A running CLI
  // keeps those colours, including one a reconnect reattaches to.
  | { type: 'claude_theme'; colorScheme?: string }
  | { type: string; [key: string]: unknown };

export function getShellWebSocketUrl(): string | null {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';

  // Tunnel contract (measured against p2p-net's PWA shim): inside the phone
  // tunnel iframe (`window.__p2pnetBase = '/s/<port>'`) a same-host WebSocket
  // is intercepted and bridged to the workbench, with the parent knowing the
  // port from the iframe identity — the forwarded path must stay the host's
  // real `/shell`. Building from `window.location` here is what keeps the URL
  // same-origin in that state; never substitute a stored or absolute base.
  if (IS_PLATFORM) {
    return `${protocol}//${window.location.host}/shell`;
  }

  // Login-free mode connects without a token query string.
  if (isAuthBypass()) {
    return `${protocol}//${window.location.host}/shell`;
  }

  const token = getStoredAuthToken();
  if (!token) {
    console.error('No authentication token found for Shell WebSocket connection');
    return null;
  }

  return `${protocol}//${window.location.host}/shell?token=${encodeURIComponent(token)}`;
}

export function parseShellMessage(payload: string): ShellIncomingMessage | null {
  try {
    return JSON.parse(payload) as ShellIncomingMessage;
  } catch {
    return null;
  }
}

export function sendSocketMessage(ws: WebSocket | null, message: ShellOutgoingMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}
