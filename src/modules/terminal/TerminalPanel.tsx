import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, RotateCcw, SquareTerminal, X } from 'lucide-react';

import type { Project, TerminalConnectionStatus, TerminalTabMeta } from '@/shared/types';
import { api, readApiJson } from '@/shared/api';
import TerminalTabContent from '@/modules/terminal/TerminalTabContent';

/** One shell the server's discovery endpoint found; the picker's entries. */
type DiscoveredShell = {
  path: string;
  name: string;
};

/** A closed tab waiting in the undo-close window, with the moment it was closed. */
type RecentlyClosedTab = TerminalTabMeta & { closedAt: number };

type TerminalPanelProps = {
  selectedProject: Project;
};

/**
 * Rendered by WorkspaceMain for the workspace's terminal tab (Terminal v2):
 * a multi-tab general-purpose terminal. Each tab renders its own
 * TerminalTabContent (own websocket + xterm, kept mounted across switches);
 * the panel owns the tab list, the undo-close window, the shell picker that
 * seeds new tabs, and the per-tab connection dot.
 */
export default function TerminalPanel({ selectedProject }: TerminalPanelProps) {
  const { t } = useTranslation();

  // The shells the server says it is willing to spawn; null while discovery is
  // in flight, so the picker can show a loading placeholder instead of an
  // empty dropdown that would look like "no shells exist".
  const [shells, setShells] = useState<DiscoveredShell[] | null>(null);
  // The picker's selection — the shell NEW tabs are created with. Deliberately
  // not per-tab: changing it never touches running tabs, it only remembers the
  // last choice. Starts null and the server resolves its own default (same
  // first entry) until discovery lands.
  const [defaultShellPath, setDefaultShellPath] = useState<string | null>(null);

  // Open tabs, in bar order. activeTabId is the one whose content is visible.
  const [tabs, setTabs] = useState<TerminalTabMeta[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  // Tabs inside the undo-close window: removed from the bar, still mounted
  // (hidden) so their PTYs and xterm buffers survive a reopen.
  const [recentlyClosed, setRecentlyClosed] = useState<RecentlyClosedTab[]>([]);
  // Connection status reported by each mounted tab, shown as its dot.
  const [statusByTab, setStatusByTab] = useState<Record<string, TerminalConnectionStatus>>({});

  // Monotonic tab id source: ids double as the server-side session tag, so a
  // closed tab's PTY can never collide with a later tab's.
  const tabSeqRef = useRef(0);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    let cancelled = false;
    api.shells
      .list()
      .then(async (response) => {
        const body = await readApiJson<{ shells?: DiscoveredShell[] }>(response);
        if (cancelled) {
          return;
        }
        const discovered = Array.isArray(body.shells) ? body.shells : [];
        setShells(discovered);
        setDefaultShellPath((current) => current ?? discovered[0]?.path ?? null);
      })
      .catch(() => {
        // Discovery is a convenience: an empty list re-enables the picker with
        // its placeholder, and the server still resolves its own default shell
        // when the tab's shellId is null.
        setShells([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const createTab = useCallback(() => {
    tabSeqRef.current += 1;
    const id = `t${tabSeqRef.current}`;
    setTabs((prev) => [...prev, { id, shellId: defaultShellPath }]);
    setActiveTabId(id);
  }, [defaultShellPath]);

  // A terminal panel without tabs is an empty shell: the first tab is created
  // once discovery settles (success or failure), so it carries the discovered
  // default shell instead of a null. The ref guard makes this exactly once per
  // panel instance; createTab's identity follows the picker's default.
  const initialTabCreatedRef = useRef(false);
  useEffect(() => {
    if (initialTabCreatedRef.current || shells === null) {
      return;
    }
    initialTabCreatedRef.current = true;
    createTab();
  }, [createTab, shells]);

  const closeTab = useCallback(
    (tabId: string) => {
      const index = tabs.findIndex((tab) => tab.id === tabId);
      if (index < 0) {
        return;
      }
      // Focus-and-select lands on the right neighbour, else the left one.
      const neighbor = tabs[index + 1] ?? tabs[index - 1] ?? null;
      setTabs((prev) => prev.filter((tab) => tab.id !== tabId));
      setRecentlyClosed((prev) => [...prev, { ...tabs[index], closedAt: Date.now() }]);
      setActiveTabId((current) => (current === tabId ? neighbor?.id ?? null : current));
    },
    [tabs],
  );

  const reopenTab = useCallback(
    (tabId: string) => {
      const entry = recentlyClosed.find((candidate) => candidate.id === tabId);
      if (!entry) {
        return;
      }
      const meta: TerminalTabMeta = { id: entry.id, shellId: entry.shellId };
      setRecentlyClosed((prev) => prev.filter((candidate) => candidate.id !== tabId));
      setTabs((prev) => [...prev, meta]);
      setActiveTabId(tabId);
    },
    [recentlyClosed],
  );

  const expireTab = useCallback((tabId: string) => {
    setRecentlyClosed((prev) => prev.filter((candidate) => candidate.id !== tabId));
    setStatusByTab((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  }, []);

  const handleStatusChange = useCallback((tabId: string, status: TerminalConnectionStatus) => {
    setStatusByTab((prev) => (prev[tabId] === status ? prev : { ...prev, [tabId]: status }));
  }, []);

  // Ctrl+Shift+` opens a new tab (upstream plugin's convention). Capture phase
  // so the shortcut works even while focus is inside a terminal, and so xterm
  // never receives the backtick.
  useEffect(() => {
    const handleNewTabShortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && (event.key === '`' || event.code === 'Backquote')) {
        event.preventDefault();
        event.stopPropagation();
        createTab();
      }
    };

    document.addEventListener('keydown', handleNewTabShortcut, true);
    return () => {
      document.removeEventListener('keydown', handleNewTabShortcut, true);
    };
  }, [createTab]);

  // WAI-ARIA tabs pattern: arrow keys (automatic activation) and Home/End
  // move selection and focus together while the tab bar holds focus.
  const handleTabListKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (tabs.length === 0) {
        return;
      }
      const currentIndex = tabs.findIndex((tab) => tab.id === activeTabId);
      let nextIndex: number | null = null;
      if (event.key === 'ArrowRight') {
        nextIndex = currentIndex < 0 ? 0 : Math.min(currentIndex + 1, tabs.length - 1);
      } else if (event.key === 'ArrowLeft') {
        nextIndex = currentIndex < 0 ? 0 : Math.max(currentIndex - 1, 0);
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      }
      if (nextIndex === null) {
        return;
      }
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      setActiveTabId(nextTab.id);
      tabRefs.current.get(nextTab.id)?.focus();
    },
    [activeTabId, tabs],
  );

  const setTabRef = useCallback((tabId: string, element: HTMLDivElement | null) => {
    if (element) {
      tabRefs.current.set(tabId, element);
    } else {
      tabRefs.current.delete(tabId);
    }
  }, []);

  const shellNameFor = (shellId: string | null): string => {
    if (!shellId) {
      return 'shell';
    }
    return shells?.find((shell) => shell.path === shellId)?.name ?? shellId.split(/[\\/]/).pop() ?? shellId;
  };

  const statusDotClass = (status: TerminalConnectionStatus): string =>
    status === 'connected' ? 'bg-emerald-500' : status === 'connecting' ? 'bg-amber-500' : 'bg-zinc-400';

  return (
    <div className="flex h-full w-full flex-col bg-card">
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1">
        <SquareTerminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />

        <div
          role="tablist"
          aria-label={t('terminal.tabBarLabel')}
          className="flex min-w-0 items-center gap-1"
          onKeyDown={handleTabListKeyDown}
        >
          {tabs.map((tab) => {
            const isActiveTab = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                ref={(element) => setTabRef(tab.id, element)}
                role="tab"
                id={`terminal-tab-${tab.id}`}
                aria-selected={isActiveTab}
                aria-controls={`terminal-tabpanel-${tab.id}`}
                tabIndex={isActiveTab ? 0 : -1}
                title={shellNameFor(tab.shellId)}
                className={`group flex cursor-pointer items-center gap-1.5 rounded border px-1.5 py-0.5 text-xs outline-none ${
                  isActiveTab
                    ? 'border-border bg-muted/70 text-foreground'
                    : 'border-transparent text-muted-foreground hover:bg-muted/40'
                }`}
                onClick={() => setActiveTabId(tab.id)}
              >
                <span
                  aria-hidden="true"
                  title={t(`terminal.status.${statusByTab[tab.id] ?? 'disconnected'}`)}
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass(statusByTab[tab.id] ?? 'disconnected')}`}
                />
                <span className="max-w-32 truncate">{shellNameFor(tab.shellId)}</span>
                <button
                  type="button"
                  className="rounded p-0.5 text-muted-foreground opacity-60 transition-colors hover:bg-muted/70 hover:text-foreground hover:opacity-100"
                  title={t('terminal.closeTabTitle')}
                  aria-label={t('terminal.closeTabTitle')}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTab(tab.id);
                  }}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="flex shrink-0 items-center rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/70 disabled:cursor-not-allowed disabled:opacity-50"
          title={t('terminal.newTabTitle')}
          aria-label={t('terminal.newTabTitle')}
          onClick={createTab}
        >
          <Plus className="h-3 w-3" />
        </button>

        {recentlyClosed.map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-testid={`terminal-reopen-pill-${entry.id}`}
            className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-foreground transition-colors hover:bg-muted/70"
            title={shellNameFor(entry.shellId)}
            onClick={() => reopenTab(entry.id)}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {t('terminal.reopen')}
          </button>
        ))}

        <div className="ml-auto flex shrink-0 items-center">
          <label className="sr-only" htmlFor="terminal-shell-picker">
            {t('terminal.shellLabel')}
          </label>
          <select
            id="terminal-shell-picker"
            className="max-w-52 truncate rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs text-foreground outline-none hover:bg-muted/70 focus:ring-1 focus:ring-ring"
            title={t('terminal.shellPickerTitle')}
            value={defaultShellPath ?? ''}
            disabled={shells === null}
            onChange={(event) => setDefaultShellPath(event.target.value)}
          >
            {shells === null ? (
              <option value="">{t('terminal.detectingShells')}</option>
            ) : shells.length === 0 ? (
              <option value="">{t('terminal.noShells')}</option>
            ) : (
              shells.map((shell) => (
                <option key={shell.path} value={shell.path}>
                  {shell.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {tabs.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <SquareTerminal className="h-8 w-8" aria-hidden="true" />
            <p className="text-sm">{t('terminal.noTabs')}</p>
            <button
              type="button"
              className="flex items-center gap-1.5 rounded border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
              onClick={createTab}
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              {t('terminal.newTab')}
            </button>
          </div>
        </div>
      ) : (
        <div className="relative min-h-0 flex-1">
          {tabs.map((tab) => (
            <TerminalTabContent
              key={tab.id}
              selectedProject={selectedProject}
              tab={tab}
              shellName={shellNameFor(tab.shellId)}
              isActive={tab.id === activeTabId}
              isPendingClose={false}
              onStatusChange={handleStatusChange}
              onExpired={expireTab}
            />
          ))}
          {recentlyClosed.map((entry) => (
            <TerminalTabContent
              key={entry.id}
              selectedProject={selectedProject}
              tab={entry}
              shellName={shellNameFor(entry.shellId)}
              isActive={false}
              isPendingClose
              onStatusChange={handleStatusChange}
              onExpired={expireTab}
            />
          ))}
        </div>
      )}
    </div>
  );
}
