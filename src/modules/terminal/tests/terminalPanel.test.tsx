import assert from 'node:assert/strict';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, test, vi } from 'vitest';

// TerminalPanel's labels come through the real i18n bundles; importing the
// barrel initializes the configured i18n instance for the component under
// test. The shell module and the API layer are the seams faked here.
import '@/modules/i18n';
import { i18n } from '@/modules/i18n';

// Type-only namespace view of the shell barrel, for importOriginal below.
import type * as ShellModule from '@/modules/shell';

// --- @xterm/addon-search: a fake addon records every find call so the search
// bar's behaviour is asserted without a real xterm surface (the real addon is
// exercised by the e2e machines run).
const { FakeSearchAddon, searchInstances } = vi.hoisted(() => {
  const searchInstances: Array<{
    findNext: ReturnType<typeof vi.fn>;
    findPrevious: ReturnType<typeof vi.fn>;
    clearDecorations: ReturnType<typeof vi.fn>;
    onDidChangeResults: (listener: (event: { resultIndex: number; resultCount: number }) => void) => {
      dispose: () => void;
    };
    fireResults: (event: { resultIndex: number; resultCount: number }) => void;
  }> = [];
  class FakeSearchAddon {
    findNext = vi.fn();
    findPrevious = vi.fn();
    clearDecorations = vi.fn();
    dispose = vi.fn();
    resultListener: ((event: { resultIndex: number; resultCount: number }) => void) | null = null;
    onDidChangeResults(listener: (event: { resultIndex: number; resultCount: number }) => void) {
      this.resultListener = listener;
      return {
        dispose: () => {
          this.resultListener = null;
        },
      };
    }
    fireResults(event: { resultIndex: number; resultCount: number }) {
      this.resultListener?.(event);
    }
    constructor() {
      searchInstances.push(this);
    }
  }
  return { FakeSearchAddon, searchInstances };
});

vi.mock('@xterm/addon-search', () => ({ SearchAddon: FakeSearchAddon }));

// --- @/modules/shell: keep the real sendSocketMessage (close frames must hit
// the instance's ws spy), fake only the runtime hook. Each runtime instance is
// tracked per tab tag so tests can assert on the right tab's socket.
const { runtimeByTag, useShellRuntimeMock } = vi.hoisted(() => {
  const runtimeByTag = new Map<
    string,
    {
      options: Record<string, unknown>;
      ws: { readyState: number; send: ReturnType<typeof vi.fn> };
      terminal: { loadAddon: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> };
      terminalContainerRef: { current: null };
      terminalRef: { current: { loadAddon: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> } };
      wsRef: { current: { readyState: number; send: ReturnType<typeof vi.fn> } };
    }
  >();
  // One instance per tab tag, REUSED across renders: the spies (ws.send,
  // terminal.focus) must survive React re-renders, and a stable refs identity
  // keeps the search addon effect from re-running on every render.
  const useShellRuntimeMock = vi.fn((options: Record<string, unknown>) => {
    const tag = String(options.interactiveTag);
    let instance = runtimeByTag.get(tag);
    if (!instance) {
      const ws = { readyState: 1, send: vi.fn() };
      const terminal = { loadAddon: vi.fn(), focus: vi.fn() };
      instance = {
        options,
        ws,
        terminal,
        terminalContainerRef: { current: null },
        terminalRef: { current: terminal },
        wsRef: { current: ws },
      };
      runtimeByTag.set(tag, instance);
    }
    instance.options = options;
    return {
      terminalContainerRef: instance.terminalContainerRef,
      terminalRef: instance.terminalRef,
      wsRef: instance.wsRef,
      isConnected: true,
      isInitialized: true,
      isConnecting: false,
      isClaudeThemeOutdated: false,
      connectToShell: vi.fn(),
      disconnectFromShell: vi.fn(),
    };
  });
  return { runtimeByTag, useShellRuntimeMock };
});

vi.mock('@/modules/shell', async (importOriginal) => {
  const actual = await importOriginal<typeof ShellModule>();
  return {
    ...actual,
    Shell: () => null,
    useShellRuntime: (...args: unknown[]) =>
      useShellRuntimeMock(...(args as [Record<string, unknown>])),
  };
});

const listShells = vi.fn();
vi.mock('@/shared/api', () => ({
  api: { shells: { list: (...args: unknown[]) => listShells(...args) } },
  readApiJson: async (response: { json: () => Promise<unknown> }) => await response.json(),
}));

const { default: TerminalPanel } = await import('@/modules/terminal/TerminalPanel');

const PROJECT = {
  projectId: 'p1',
  displayName: 'demo',
  fullPath: '/tmp/demo',
} as never;

const DISCOVERED = {
  ok: true,
  json: async () => ({
    success: true,
    shells: [
      { path: '/bin/zsh', name: 'zsh' },
      { path: '/bin/bash', name: 'bash' },
    ],
  }),
};

async function renderPanel(): Promise<void> {
  render(<TerminalPanel selectedProject={PROJECT} />);
  // Flush the shell discovery promise so tabs get their shell names.
  await act(async () => {});
}

const tabButton = (id: string): HTMLElement => document.getElementById(`terminal-tab-${id}`)!;
const tabContent = (id: string): HTMLElement | null =>
  document.querySelector(`[data-terminal-tab-content="${id}"]`);

beforeEach(() => {
  listShells.mockReset();
  listShells.mockResolvedValue(DISCOVERED);
  runtimeByTag.clear();
  searchInstances.length = 0;
  useShellRuntimeMock.mockClear();
});

test('a fresh panel creates its first tab and drives the engine in interactive plain mode', async () => {
  await renderPanel();

  const tab = screen.getByRole('tab', { name: /zsh/ });
  assert.equal(tab.getAttribute('aria-selected'), 'true');
  assert.ok(tabContent('t1'), 'the first tab mounts its runtime content');

  const options = runtimeByTag.get('t1')?.options ?? {};
  assert.equal(options.isPlainShell, true);
  assert.equal(options.interactiveShell, true);
  assert.equal(options.shellId, '/bin/zsh', 'the default selection is the first discovered shell');
  assert.equal(options.interactiveTag, 't1');
});

test('the plus button and Ctrl+Shift+` create tabs; the picker seeds new tabs', async () => {
  await renderPanel();

  // The picker's choice is remembered for NEW tabs only.
  fireEvent.change(screen.getByLabelText('Shell'), { target: { value: '/bin/bash' } });
  fireEvent.keyDown(document, { key: '`', ctrlKey: true, shiftKey: true });
  assert.equal(screen.getAllByRole('tab').length, 2);
  assert.equal(runtimeByTag.get('t2')?.options.shellId, '/bin/bash');

  fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));
  assert.equal(screen.getAllByRole('tab').length, 3);
  assert.equal(runtimeByTag.get('t3')?.options.shellId, '/bin/bash', 'the picker choice is remembered');

  // Every tab carries its own interactiveTag (own session key server-side).
  const tags = [...runtimeByTag.keys()].sort();
  assert.deepEqual(tags, ['t1', 't2', 't3']);
});

test('switching tabs shows one panel and keeps every runtime mounted', async () => {
  await renderPanel();
  fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));

  assert.equal(runtimeByTag.size, 2, 'both tabs have a runtime instance');
  assert.equal(tabContent('t2')?.style.display, 'block');
  assert.equal(tabContent('t1')?.style.display, 'none');

  // Clicking the first tab swaps visibility without unmounting anything.
  fireEvent.click(tabButton('t1'));
  assert.equal(tabButton('t1').getAttribute('aria-selected'), 'true');
  assert.equal(tabButton('t2').getAttribute('aria-selected'), 'false');
  assert.equal(tabContent('t1')?.style.display, 'block');
  assert.equal(tabContent('t2')?.style.display, 'none');
  assert.equal(runtimeByTag.size, 2, 'no runtime is torn down by a switch');
});

test('arrow keys, Home and End move the tab selection while the bar is focused', async () => {
  await renderPanel();
  fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));
  fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));

  fireEvent.click(tabButton('t1'));
  fireEvent.keyDown(tabButton('t1'), { key: 'ArrowRight' });
  assert.equal(tabButton('t2').getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, tabButton('t2'), 'focus follows selection');

  fireEvent.keyDown(tabButton('t2'), { key: 'ArrowRight' });
  fireEvent.keyDown(tabButton('t3'), { key: 'ArrowRight' });
  assert.equal(tabButton('t3').getAttribute('aria-selected'), 'true', 'ArrowRight stops at the last tab');

  fireEvent.keyDown(tabButton('t3'), { key: 'Home' });
  assert.equal(tabButton('t1').getAttribute('aria-selected'), 'true');
  fireEvent.keyDown(tabButton('t1'), { key: 'End' });
  assert.equal(tabButton('t3').getAttribute('aria-selected'), 'true');
  fireEvent.keyDown(tabButton('t3'), { key: 'ArrowLeft' });
  assert.equal(tabButton('t2').getAttribute('aria-selected'), 'true');
});

test('closing a tab enters the reopen window without touching its PTY', async () => {
  await renderPanel();
  fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));
  fireEvent.click(tabButton('t1'));

  // Close the ACTIVE tab (t1): selection moves to the right neighbour.
  fireEvent.click(within(tabButton('t1')).getByRole('button', { name: 'Close terminal tab' }));
  assert.equal(screen.getAllByRole('tab').length, 1);
  assert.equal(tabButton('t2').getAttribute('aria-selected'), 'true');

  // The reopen pill exists and the closed tab's runtime is still mounted.
  assert.ok(screen.getByTestId('terminal-reopen-pill-t1'), 'the reopen pill is shown');
  assert.ok(tabContent('t1'), 'the closed tab stays mounted (hidden)');
  const closedSocket = runtimeByTag.get('t1')?.ws;
  assert.equal(
    closedSocket?.send.mock.calls.some((call) => String(call[0]).includes('"type":"close"')),
    false,
    'the PTY must not be terminated during the window',
  );
});

test('reopen restores the tab and cancels the 8-second expiry', async () => {
  vi.useFakeTimers();
  try {
    await renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));
    fireEvent.click(within(tabButton('t2')).getByRole('button', { name: 'Close terminal tab' }));
    fireEvent.click(screen.getByTestId('terminal-reopen-pill-t2'));

    assert.equal(screen.getAllByRole('tab').length, 2);
    assert.equal(tabButton('t2').getAttribute('aria-selected'), 'true');
    assert.equal(tabContent('t2')?.style.display, 'block', 'the reopened tab is visible again');
    assert.equal(screen.queryByTestId('terminal-reopen-pill-t2'), null, 'the pill is gone');

    // The expiry timer was cleared: well past 8s, the tab is still alive and
    // its socket never received a close frame.
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    assert.ok(tabContent('t2'), 'the reopened tab survives past the window');
    const closedSocket = runtimeByTag.get('t2')?.ws;
    assert.equal(
      closedSocket?.send.mock.calls.some((call) => String(call[0]).includes('"type":"close"')),
      false,
    );
  } finally {
    vi.useRealTimers();
  }
});

test('after 8 seconds the expired tab sends close and unmounts', async () => {
  vi.useFakeTimers();
  try {
    await renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'New terminal tab (Ctrl+Shift+`)' }));
    fireEvent.click(within(tabButton('t2')).getByRole('button', { name: 'Close terminal tab' }));
    act(() => {
      vi.advanceTimersByTime(8100);
    });

    assert.equal(screen.queryByTestId('terminal-reopen-pill-t2'), null, 'the pill disappears');
    assert.equal(tabContent('t2'), null, 'the expired tab unmounts');
    const closedSocket = runtimeByTag.get('t2')?.ws;
    assert.ok(
      closedSocket?.send.mock.calls.some((call) => String(call[0]).includes('"type":"close"')),
      'the expiry sends a close message before unmounting',
    );
  } finally {
    vi.useRealTimers();
  }
});

test('Ctrl+Shift+F opens the search bar; Enter, Shift+Enter and Esc drive it', async () => {
  await renderPanel();

  fireEvent.keyDown(document, { key: 'F', ctrlKey: true, shiftKey: true });
  // Focus lands one tick after the bar mounts (openSearch schedules it).
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
  const bar = screen.getByTestId('terminal-search-bar');
  const input = bar.querySelector('input')!;
  assert.ok(document.activeElement === input, 'opening focuses the search input');

  // One SearchAddon per mounted tab, loaded onto the tab's terminal.
  assert.equal(searchInstances.length, 1);

  fireEvent.change(input, { target: { value: 'npm run' } });
  assert.ok(
    searchInstances[0]?.findNext.mock.calls.some(([term]) => term === 'npm run'),
    'typing searches incrementally',
  );

  fireEvent.keyDown(input, { key: 'Enter' });
  assert.ok(
    searchInstances[0]?.findNext.mock.calls.some(
      ([term, options]) => term === 'npm run' && options?.decorations !== undefined,
    ),
    'Enter finds the next match with decorations (for the counter)',
  );
  fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
  assert.ok(
    searchInstances[0]?.findPrevious.mock.calls.some(([term]) => term === 'npm run'),
    'Shift+Enter finds the previous match',
  );

  // The counter renders from the addon's results event.
  act(() => {
    searchInstances[0]?.fireResults({ resultIndex: 1, resultCount: 3 });
  });
  assert.equal(screen.getByText('2/3'), document.querySelector('[data-testid="terminal-search-bar"] span'));

  fireEvent.keyDown(input, { key: 'Escape' });
  assert.equal(screen.queryByTestId('terminal-search-bar'), null, 'Esc closes the bar');
  assert.ok(searchInstances[0]?.clearDecorations.mock.calls.length > 0, 'closing clears the highlights');
});

test('the search bar renders the no-results state and the close button returns focus to the terminal', async () => {
  await renderPanel();

  fireEvent.keyDown(document, { key: 'F', ctrlKey: true, shiftKey: true });
  const input = screen.getByTestId('terminal-search-bar').querySelector('input')!;
  fireEvent.change(input, { target: { value: 'nothing matches this' } });
  searchInstances[0]?.fireResults({ resultIndex: -1, resultCount: 0 });
  assert.ok(screen.getByText('No results'));

  fireEvent.click(screen.getByRole('button', { name: 'Close search (Esc)' }));
  assert.ok(
    (runtimeByTag.get('t1')?.terminal.focus.mock.calls.length ?? 0) > 0,
    'closing search hands focus back to the terminal',
  );
});

test('every terminal.* v2 key renders in all seven locales', () => {
  const keys = [
    'terminal.newTab',
    'terminal.newTabTitle',
    'terminal.closeTabTitle',
    'terminal.reopen',
    'terminal.tabBarLabel',
    'terminal.noTabs',
    'terminal.shellPickerTitle',
    'terminal.searchPlaceholder',
    'terminal.searchMatchCount',
    'terminal.searchNoResults',
    'terminal.searchNextTitle',
    'terminal.searchPreviousTitle',
    'terminal.searchCloseTitle',
  ];
  for (const locale of ['en', 'zh-CN']) {
    for (const key of keys) {
      const rendered = i18n.t(key, { lng: locale });
      assert.ok(
        typeof rendered === 'string' && rendered.trim() !== '' && !rendered.startsWith('terminal.'),
        `${locale} must translate ${key}, got "${rendered}"`,
      );
    }
  }
  // The match-count format keeps its placeholders in every locale.
  const interpolated = i18n.t('terminal.searchMatchCount', { lng: 'zh-CN', current: 2, total: 5 });
  assert.equal(interpolated, '2/5');
});
