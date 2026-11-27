import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { FitAddon } from '@xterm/addon-fit';
import type { Terminal } from '@xterm/xterm';

import type { Project, ProjectSession } from '@/shared/types';
import { TERMINAL_INIT_DELAY_MS } from '@/shared/constants';
import { getShellWebSocketUrl, parseShellMessage, sendSocketMessage } from '@/modules/shell/utils/socket';
import { readSelectedProvider } from '@/shared/selectedProvider';

const ANSI_ESCAPE_REGEX =
  /(?:\u001B\[[0-?]*[ -/]*[@-~]|\u009B[0-?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)|\u009D[^\u0007\u009C]*(?:\u0007|\u009C)|\u001B[PX^_][^\u001B]*\u001B\\|[\u0090\u0098\u009E\u009F][^\u009C]*\u009C|\u001B[@-Z\\-_])/g;
const PROCESS_EXIT_REGEX = /Process exited with code (\d+)/;

// How long the shell waits for sign-in state before its WebSocket can even be
// addressed. getShellWebSocketUrl() returns null while the auth probe
// (/api/auth/status, which sets the login-free flag) is still in flight and no
// token is stored — over the phone tunnel that probe lands noticeably later
// than the Shell tab's first connect. The null used to return silently: black
// terminal, no retry, no message.
const AUTH_WAIT_RETRY_MS = 500;
const AUTH_WAIT_MAX_ATTEMPTS = 60; // 30s of waiting, then a human-readable stop

// init 前依赖（terminal/fit/project）在慢速/隧道环境下可能晚于 open 就绪。
// 5s 窗口在隧道链路上实测不够（项目列表要穿隧取回），放宽到 30s；到期不再
// 静默放弃——写人话，留 socket（onclose 会清屏，不能把消息一起抹掉）。
const INIT_RETRY_MAX_ATTEMPTS = 300; // 30s at TERMINAL_INIT_DELAY_MS

type UseShellConnectionOptions = {
  wsRef: MutableRefObject<WebSocket | null>;
  terminalRef: MutableRefObject<Terminal | null>;
  fitAddonRef: MutableRefObject<FitAddon | null>;
  selectedProjectRef: MutableRefObject<Project | null | undefined>;
  selectedSessionRef: MutableRefObject<ProjectSession | null | undefined>;
  initialCommandRef: MutableRefObject<string | null | undefined>;
  isPlainShellRef: MutableRefObject<boolean>;
  bypassPermissionsRef: MutableRefObject<boolean>;
  isDarkModeRef: MutableRefObject<boolean>;
  /** Interactive plain-shell launch (Terminal tab); absent keeps payloads byte-identical. */
  interactiveShellRef?: MutableRefObject<boolean>;
  /** Which discovered shell an interactive plain session asks for. */
  shellIdRef?: MutableRefObject<string | null>;
  /** Terminal v2 multi-tab: the per-tab tag the server appends to its session key. */
  interactiveTagRef?: MutableRefObject<string | null>;
  onProcessCompleteRef: MutableRefObject<((exitCode: number) => void) | null | undefined>;
  isInitialized: boolean;
  autoConnect: boolean;
  closeSocket: () => void;
  clearTerminalScreen: () => void;
  onOutputRef?: MutableRefObject<(() => void) | null>;
};

type UseShellConnectionResult = {
  isConnected: boolean;
  isConnecting: boolean;
  claudeLaunchColorScheme: 'light' | 'dark' | null;
  closeSocket: () => void;
  connectToShell: (options?: { forceRestart?: boolean }) => void;
  disconnectFromShell: (options?: { suppressAutoConnect?: boolean }) => void;
};

export function useShellConnection({
  wsRef,
  terminalRef,
  fitAddonRef,
  selectedProjectRef,
  selectedSessionRef,
  initialCommandRef,
  isPlainShellRef,
  bypassPermissionsRef,
  isDarkModeRef,
  interactiveShellRef,
  shellIdRef,
  interactiveTagRef,
  onProcessCompleteRef,
  isInitialized,
  autoConnect,
  closeSocket,
  clearTerminalScreen,
  onOutputRef,
}: UseShellConnectionOptions): UseShellConnectionResult {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  // The theme the server says the Claude CLI in this pty was launched for. Only
  // the server knows it: a reconnect can reattach to a CLI started in another
  // theme. Null when the pty runs anything else or no socket is open.
  const [claudeLaunchColorScheme, setClaudeLaunchColorScheme] = useState<'light' | 'dark' | null>(null);
  const connectingRef = useRef(false);
  const forceRestartOnInitRef = useRef(false);
  const suppressAutoConnectRef = useRef(false);
  // Drives the auth-wait retry: each tick re-enters connectWebSocket through an
  // effect, so retries always run with fresh state rather than a timer's stale
  // closure. Zero whenever no wait is in flight.
  const [authWaitTick, setAuthWaitTick] = useState(0);
  // Auth-wait retry state: attempts consumed, the pending timer, and whether
  // the "retrying" line was written (written once per wait, when a terminal
  // exists to write it — an early null terminal must not eat the message).
  const authWaitAttemptsRef = useRef(0);
  const authWaitTimerRef = useRef<number | undefined>(undefined);
  const authWaitAnnouncedRef = useRef(false);

  const handleProcessCompletion = useCallback(
    (output: string) => {
      if (!isPlainShellRef.current || !onProcessCompleteRef.current) {
        return;
      }

      const sanitizedOutput = output.replace(ANSI_ESCAPE_REGEX, '');
      const cleanOutput = sanitizedOutput;
      if (cleanOutput.includes('Process exited with code 0')) {
        onProcessCompleteRef.current(0);
        return;
      }

      const match = cleanOutput.match(PROCESS_EXIT_REGEX);
      if (!match) {
        return;
      }

      const exitCode = Number.parseInt(match[1], 10);
      if (!Number.isNaN(exitCode) && exitCode !== 0) {
        onProcessCompleteRef.current(exitCode);
      }
    },
    [isPlainShellRef, onProcessCompleteRef],
  );

  const handleSocketMessage = useCallback(
    (rawPayload: string) => {
      const message = parseShellMessage(rawPayload);
      if (!message) {
        console.error('[Shell] Error handling WebSocket message:', rawPayload);
        return;
      }

      if (message.type === 'output') {
        const output = typeof message.data === 'string' ? message.data : '';
        handleProcessCompletion(output);
        terminalRef.current?.write(output);
        onOutputRef?.current?.();
        return;
      }

      if (message.type === 'error') {
        // The server sends this instead of spawning a PTY, then keeps the
        // socket open — so without writing it out the terminal just stays
        // blank forever under a green "connected" dot. Deliberately not
        // closing the socket: `onclose` clears the screen and would erase
        // the very message being surfaced here.
        const detail = typeof message.message === 'string' && message.message
          ? message.message
          : 'Shell error';
        terminalRef.current?.write(`\r\n\x1b[31m${detail}\x1b[0m\r\n`);
        return;
      }

      if (message.type === 'claude_theme') {
        const { colorScheme } = message;
        setClaudeLaunchColorScheme(colorScheme === 'light' || colorScheme === 'dark' ? colorScheme : null);
      }
    },
    [handleProcessCompletion, onOutputRef, terminalRef],
  );

  const connectWebSocket = useCallback(
    (isConnectionLocked = false) => {
      if ((connectingRef.current && !isConnectionLocked) || isConnecting || isConnected) {
        return;
      }

      try {
        const wsUrl = getShellWebSocketUrl();
        if (!wsUrl) {
          connectingRef.current = false;
          setIsConnecting(false);
          // No addressable URL yet = sign-in state (auth probe / stored token)
          // has not landed. Never silent: say so in the terminal and retry
          // until it lands, with a bounded budget and a hard stop message.
          const terminal = terminalRef.current;
          if (terminal && !authWaitAnnouncedRef.current) {
            authWaitAnnouncedRef.current = true;
            terminal.write('\r\n\x1b[33m[DevAnyWhere] Connection is not ready yet (sign-in state is still loading) — retrying automatically…\x1b[0m\r\n');
          }
          if (authWaitAttemptsRef.current < AUTH_WAIT_MAX_ATTEMPTS) {
            authWaitAttemptsRef.current += 1;
            authWaitTimerRef.current = window.setTimeout(() => {
              authWaitTimerRef.current = undefined;
              // Ticking state re-enters through the effect below, so the retry
              // runs with fresh isConnecting/isConnected, not this stale closure.
              setAuthWaitTick((tick) => tick + 1);
            }, AUTH_WAIT_RETRY_MS);
          } else if (terminal) {
            terminal.write('\r\n\x1b[31m[DevAnyWhere] Still cannot connect: the sign-in state never arrived. Check the network, then reopen the terminal.\x1b[0m\r\n');
          }
          return;
        }

        // A real URL answers the wait: the next drop gets a fresh budget.
        authWaitAttemptsRef.current = 0;
        authWaitAnnouncedRef.current = false;
        setAuthWaitTick(0);

        connectingRef.current = true;

        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        // init 前依赖（terminal/fit/project）在慢速/隧道环境下可能晚于 open 就绪；
        // 一次性 100ms 定时器在未就绪时静默 return 会永久漏发 init。
        // 改为就绪前每 100ms 重试（窗口见 INIT_RETRY_MAX_ATTEMPTS）；成功后只发一次。
        let initAttempts = 0;
        let initTimer: number | undefined;
        let initAnnounced = false;
        const tryInit = () => {
          const currentTerminal = terminalRef.current;
          const currentFitAddon = fitAddonRef.current;
          const currentProject = selectedProjectRef.current;
          if (!currentTerminal || !currentFitAddon || !currentProject) {
            initAttempts += 1;
            if (initAttempts < INIT_RETRY_MAX_ATTEMPTS) {
              initTimer = window.setTimeout(tryInit, TERMINAL_INIT_DELAY_MS);
            } else if (currentTerminal && !initAnnounced) {
              initAnnounced = true;
              currentTerminal.write('\r\n\x1b[31m[DevAnyWhere] The terminal never became ready to start (project/session still loading). Close and reopen the terminal to retry.\x1b[0m\r\n');
            }
            return;
          }

          currentFitAddon.fit();
          const forceRestart = forceRestartOnInitRef.current;
          forceRestartOnInitRef.current = false;

          // JSON.stringify drops undefined fields, so an agent/one-shot launch
          // (interactiveShellRef unset) sends exactly the historical payload.
          const interactivePlain = Boolean(interactiveShellRef?.current) && isPlainShellRef.current;

          sendSocketMessage(socket, {
            type: 'init',
            projectPath: currentProject.fullPath || currentProject.path || '',
            sessionId: isPlainShellRef.current ? null : selectedSessionRef.current?.id || null,
            hasSession: isPlainShellRef.current ? false : Boolean(selectedSessionRef.current),
            provider: isPlainShellRef.current ? 'plain-shell' : (selectedSessionRef.current?.__provider || readSelectedProvider()),
            cols: currentTerminal.cols,
            rows: currentTerminal.rows,
            initialCommand: initialCommandRef.current,
            isPlainShell: isPlainShellRef.current,
            forceRestart,
            // Launch-time flag: bypass mode can only join the CLI's
            // shift+tab cycle when claude starts with it.
            bypassPermissions: bypassPermissionsRef.current,
            // Launch-time too: a CLI picks its colours when it starts.
            colorScheme: isDarkModeRef.current ? 'dark' : 'light',
            mode: interactivePlain ? 'interactive' : undefined,
            shellId: interactivePlain ? shellIdRef?.current ?? undefined : undefined,
            interactiveTag: interactivePlain ? interactiveTagRef?.current ?? undefined : undefined,
          });
        };

        socket.onopen = () => {
          setIsConnected(true);
          setIsConnecting(false);
          connectingRef.current = false;
          tryInit();
        };

        socket.onmessage = (event) => {
          const rawPayload = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          handleSocketMessage(rawPayload);
        };

        socket.onclose = () => {
          setIsConnected(false);
          setIsConnecting(false);
          setClaudeLaunchColorScheme(null);
          connectingRef.current = false;
          // onclose 兜底清理：避免 socket 已关仍挂着 init 重试
          if (initTimer !== undefined) window.clearTimeout(initTimer);
          clearTerminalScreen();
        };

        socket.onerror = () => {
          setIsConnected(false);
          setIsConnecting(false);
          connectingRef.current = false;
        };
      } catch {
        setIsConnected(false);
        setIsConnecting(false);
        connectingRef.current = false;
        forceRestartOnInitRef.current = false;
      }
    },
    [
      bypassPermissionsRef,
      clearTerminalScreen,
      fitAddonRef,
      handleSocketMessage,
      initialCommandRef,
      interactiveShellRef,
      interactiveTagRef,
      isConnected,
      isConnecting,
      isDarkModeRef,
      isPlainShellRef,
      selectedProjectRef,
      selectedSessionRef,
      shellIdRef,
      terminalRef,
      wsRef,
    ],
  );

  // The auth-wait retry ticks re-enter connectWebSocket here rather than
  // calling the closure a timer captured: an effect always reads fresh state,
  // and every guard keeps the tick inert the moment the wait is over.
  useEffect(() => {
    if (authWaitTick === 0) return;
    if (!isInitialized || isConnecting || isConnected || connectingRef.current) return;
    connectWebSocket(true);
  }, [authWaitTick, connectWebSocket, isConnected, isConnecting, isInitialized]);

  // Unmounting mid-wait must not leave a timer firing into a dead hook.
  useEffect(() => () => {
    if (authWaitTimerRef.current !== undefined) {
      window.clearTimeout(authWaitTimerRef.current);
      authWaitTimerRef.current = undefined;
    }
  }, []);

  const connectToShell = useCallback((options?: { forceRestart?: boolean }) => {
    if (!isInitialized || isConnected || isConnecting || connectingRef.current) {
      return;
    }

    // A manual (re)connect is a fresh wait budget: the sign-in state may have
    // landed since the budget was spent.
    authWaitAttemptsRef.current = 0;
    authWaitAnnouncedRef.current = false;
    forceRestartOnInitRef.current = Boolean(options?.forceRestart);
    suppressAutoConnectRef.current = false;
    connectingRef.current = true;
    setIsConnecting(true);
    connectWebSocket(true);
  }, [connectWebSocket, isConnected, isConnecting, isInitialized]);

  const disconnectFromShell = useCallback((options?: { suppressAutoConnect?: boolean }) => {
    if (options?.suppressAutoConnect) {
      suppressAutoConnectRef.current = true;
    }

    if (authWaitTimerRef.current !== undefined) {
      window.clearTimeout(authWaitTimerRef.current);
      authWaitTimerRef.current = undefined;
    }
    authWaitAttemptsRef.current = 0;
    authWaitAnnouncedRef.current = false;
    // An answered-or-abandoned wait must not leave a tick armed behind a
    // deliberate disconnect.
    setAuthWaitTick(0);
    closeSocket();
    clearTerminalScreen();
    setIsConnected(false);
    setIsConnecting(false);
    connectingRef.current = false;
    forceRestartOnInitRef.current = false;
  }, [clearTerminalScreen, closeSocket]);

  useEffect(() => {
    if (
      !autoConnect ||
      suppressAutoConnectRef.current ||
      !isInitialized ||
      isConnecting ||
      isConnected
    ) {
      return;
    }

    connectToShell();
  }, [autoConnect, connectToShell, isConnected, isConnecting, isInitialized]);

  return {
    isConnected,
    isConnecting,
    claudeLaunchColorScheme,
    closeSocket,
    connectToShell,
    disconnectFromShell,
  };
}
