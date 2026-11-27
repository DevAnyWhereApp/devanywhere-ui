import { act, renderHook } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import type { FitAddon } from '@xterm/addon-fit';
import type { Terminal } from '@xterm/xterm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useShellConnection } from '@/modules/shell/hooks/useShellConnection';
import type { Project, ProjectSession } from '@/shared/types';

/**
 * Pins for the tunnel shell's black-screen class of bugs: a null WebSocket URL
 * (sign-in state not landed yet) used to return silently with no retry, and
 * the init handshake used to give up silently after 5s — both invisible on a
 * phone over the tunnel. Now both surface human-readable terminal output and
 * retry within a bounded budget.
 */

// The URL builder is stubbed per case: it reads a stored token / the runtime
// login-free flag, which is the state being driven here.
const urlState = { url: null as string | null };
vi.mock('@/modules/shell/utils/socket', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getShellWebSocketUrl: () => urlState.url,
}));

class FakeSocket {
  static instances = 0;
  static last: FakeSocket | null = null;

  // The real WebSocket exposes these on the class; sendSocketMessage reads OPEN there.
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];

  constructor(public readonly url: string) {
    FakeSocket.instances += 1;
    FakeSocket.last = this;
  }

  send(payload: string) {
    this.sent.push(payload);
  }

  close() {
    this.readyState = 3;
  }
}

const ref = <T,>(value: T): MutableRefObject<T> => ({ current: value });

function renderConnection(options: { project?: Project | null } = {}) {
  const write = vi.fn();
  const clearTerminalScreen = vi.fn();
  const closeSocket = vi.fn();
  const terminalRef = ref({ write, cols: 80, rows: 24 } as unknown as Terminal | null);
  const selectedProjectRef = ref<Project | null | undefined>(
    options.project === null ? null : ({ fullPath: '/tmp/proj', path: '/tmp/proj' } as Project),
  );

  const view = renderHook(() =>
    useShellConnection({
      wsRef: ref<WebSocket | null>(null),
      terminalRef,
      fitAddonRef: ref({ fit: vi.fn() } as unknown as FitAddon | null),
      selectedProjectRef,
      selectedSessionRef: ref<ProjectSession | null | undefined>(null),
      initialCommandRef: ref<string | null | undefined>(null),
      isPlainShellRef: ref(false),
      bypassPermissionsRef: ref(false),
      isDarkModeRef: ref(true),
      onProcessCompleteRef: ref<((exitCode: number) => void) | null | undefined>(null),
      isInitialized: true,
      autoConnect: false,
      closeSocket,
      clearTerminalScreen,
    }),
  );

  act(() => {
    view.result.current.connectToShell();
  });

  return { view, write, clearTerminalScreen, closeSocket, selectedProjectRef };
}

describe('shell socket null-URL resilience', () => {
  beforeEach(() => {
    FakeSocket.instances = 0;
    FakeSocket.last = null;
    urlState.url = null;
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    urlState.url = null;
  });

  it('says the connection is not ready instead of silently doing nothing', () => {
    const { write } = renderConnection();

    expect(FakeSocket.instances).toBe(0);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toMatch(/not ready.*retrying/i);
  });

  it('connects on its own once the sign-in state lands', () => {
    renderConnection();
    expect(FakeSocket.instances).toBe(0);

    // The auth probe answers → the next retry must connect without any user action.
    urlState.url = 'ws://localhost/shell';
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(FakeSocket.instances).toBe(1);
    expect(FakeSocket.last?.url).toBe('ws://localhost/shell');
  });

  it('stops after the budget with a human-readable hard failure', () => {
    const { write } = renderConnection();

    // Each retry tick re-enters through a React effect, so fake time must be
    // stepped per retry cadence for effects to flush between timers.
    for (let step = 0; step < 66; step += 1) {
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(FakeSocket.instances).toBe(0);
    const written = write.mock.calls.map((call) => String(call[0]));
    expect(written.filter((line) => /not ready/i.test(line))).toHaveLength(1);
    expect(written.filter((line) => /Still cannot connect/i.test(line))).toHaveLength(1);

    // Past the budget the loop is really over — no socket, no more writes.
    const writeCount = write.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(write.mock.calls.length).toBe(writeCount);
  });

  it('a manual reconnect after the budget starts a fresh wait', () => {
    const { view } = renderConnection();

    for (let step = 0; step < 66; step += 1) {
      act(() => {
        vi.advanceTimersByTime(500);
      });
    }
    expect(FakeSocket.instances).toBe(0);

    urlState.url = 'ws://localhost/shell';
    act(() => {
      view.result.current.connectToShell();
    });

    expect(FakeSocket.instances).toBe(1);
  });

  it('waits for late project state beyond the old 5s init window before sending init', () => {
    urlState.url = 'ws://localhost/shell';
    const { selectedProjectRef } = renderConnection({ project: null });
    expect(FakeSocket.instances).toBe(1);

    act(() => {
      FakeSocket.last?.onopen?.();
    });
    // 8s in — past the old 5s window — with the project still loading over the
    // tunnel, nothing may be sent yet.
    act(() => {
      vi.advanceTimersByTime(8_000);
    });
    expect(FakeSocket.last?.sent).toHaveLength(0);

    act(() => {
      selectedProjectRef.current = { fullPath: '/tmp/proj', path: '/tmp/proj' } as Project;
      vi.advanceTimersByTime(200);
    });
    expect(FakeSocket.last?.sent.some((payload) => payload.includes('"type":"init"'))).toBe(true);
  });

  it('writes a visible failure when init never becomes ready, and keeps the socket open', () => {
    urlState.url = 'ws://localhost/shell';
    const { write, clearTerminalScreen } = renderConnection({ project: null });

    act(() => {
      FakeSocket.last?.onopen?.();
      vi.advanceTimersByTime(31_000);
    });

    expect(FakeSocket.last?.sent).toHaveLength(0);
    expect(write.mock.calls.map((call) => String(call[0])).some((line) => /never became ready/i.test(line))).toBe(true);
    // The socket stays open: onclose clears the screen, which would erase the message.
    expect(FakeSocket.last?.readyState).toBe(1);
    expect(clearTerminalScreen).not.toHaveBeenCalled();
  });
});
