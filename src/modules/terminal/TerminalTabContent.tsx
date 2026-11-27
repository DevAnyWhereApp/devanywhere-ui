import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { SearchAddon } from '@xterm/addon-search';
import type { SearchAddon as SearchAddonType } from '@xterm/addon-search';

import type { Project, TerminalConnectionStatus, TerminalTabMeta } from '@/shared/types';
import { sendSocketMessage, useShellRuntime } from '@/modules/shell';
import { useTerminalSearch } from '@/modules/terminal/hooks/useTerminalSearch';

/** How long a closed tab stays reopenable before its PTY is really terminated. */
const REOPEN_WINDOW_MS = 8000;

type TerminalTabContentProps = {
  selectedProject: Project;
  tab: TerminalTabMeta;
  /** The tab's shell display name, for the hidden tabpanel's accessible name. */
  shellName: string;
  isActive: boolean;
  /** True while the tab sits in the undo-close window: its runtime stays alive until expiry. */
  isPendingClose: boolean;
  onStatusChange: (tabId: string, status: TerminalConnectionStatus) => void;
  /** Fired when the reopen window expired; the panel unmounts this component for good. */
  onExpired: (tabId: string) => void;
};

/**
 * Rendered by TerminalPanel: one terminal tab. Each tab owns a full
 * useShellRuntime instance (its own websocket and xterm instance) and stays
 * mounted across switches — switching only toggles this wrapper's display, so
 * no connection churn, and FitAddon no-ops while hidden (zero-size cells).
 */
export default function TerminalTabContent({
  selectedProject,
  tab,
  shellName,
  isActive,
  isPendingClose,
  onStatusChange,
  onExpired,
}: TerminalTabContentProps) {
  const { t } = useTranslation();

  const {
    terminalContainerRef,
    terminalRef,
    wsRef,
    isConnected,
    isInitialized,
    isConnecting,
  } = useShellRuntime({
    selectedProject,
    selectedSession: null,
    initialCommand: null,
    isPlainShell: true,
    bypassPermissions: false,
    minimal: false,
    autoConnect: true,
    // A tab's shell is fixed at creation (the picker only seeds new tabs), so
    // there is no restart path here.
    isRestarting: false,
    interactiveShell: true,
    shellId: tab.shellId,
    interactiveTag: tab.id,
  });

  // The panel paints the status dot on the tab button, so each tab reports up.
  useEffect(() => {
    const status: TerminalConnectionStatus = isConnected
      ? 'connected'
      : isConnecting || !isInitialized
        ? 'connecting'
        : 'disconnected';
    onStatusChange(tab.id, status);
  }, [isConnected, isConnecting, isInitialized, onStatusChange, tab.id]);

  // Undo-close expiry: after the window elapses, tell the server to kill this
  // tab's PTY (the socket is still open — hidden tabs never disconnect), then
  // let the panel unmount this component.
  useEffect(() => {
    if (!isPendingClose) {
      return;
    }

    const expiryTimer = window.setTimeout(() => {
      sendSocketMessage(wsRef.current, { type: 'close' });
      onExpired(tab.id);
    }, REOPEN_WINDOW_MS);
    return () => {
      window.clearTimeout(expiryTimer);
    };
  }, [isPendingClose, onExpired, tab.id, wsRef]);

  // The search addon loads onto the tab's terminal once it exists; loading it
  // here keeps useShellTerminal untouched for the Shell module's own surface.
  const searchAddonRef = useRef<SearchAddonType | null>(null);
  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    const terminal = terminalRef.current;
    if (!terminal) {
      return;
    }

    const searchAddon = new SearchAddon();
    terminal.loadAddon(searchAddon);
    searchAddonRef.current = searchAddon;
    return () => {
      searchAddonRef.current = null;
      searchAddon.dispose();
    };
  }, [isInitialized, terminalRef]);

  const search = useTerminalSearch({ searchAddonRef, terminalRef, isActive });
  // Destructured on purpose: the react-compiler refs rule treats any property
  // read off an object that carries a ref (searchInputRef) as a ref access in
  // render, so the JSX below consumes plain locals instead.
  const {
    searchOpen,
    query,
    setQuery,
    resultIndex,
    resultCount,
    searchInputRef,
    closeSearch,
    goToNextMatch,
    goToPreviousMatch,
    handleInputKeyDown,
  } = search;

  // Like v1: grab focus whenever this tab becomes the visible one.
  useEffect(() => {
    if (!isActive || !isInitialized || !isConnected) {
      return;
    }

    const focusTerminal = () => {
      terminalRef.current?.focus();
    };

    const animationFrameId = window.requestAnimationFrame(focusTerminal);
    const timeoutId = window.setTimeout(focusTerminal, 0);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.clearTimeout(timeoutId);
    };
  }, [isActive, isConnected, isInitialized, terminalRef]);

  return (
    <div
      data-terminal-tab-content={tab.id}
      role="tabpanel"
      id={`terminal-tabpanel-${tab.id}`}
      aria-labelledby={`terminal-tab-${tab.id}`}
      aria-label={shellName}
      className="absolute inset-0"
      style={{ display: isActive ? 'block' : 'none' }}
    >
      <div className="relative h-full w-full p-2">
        <div
          ref={terminalContainerRef}
          className="h-full w-full focus:outline-none"
          style={{ outline: 'none' }}
        />

        {searchOpen && (
          <div
            data-testid="terminal-search-bar"
            className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-md border border-border bg-popover/95 px-2 py-1 shadow-md"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="w-44 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring"
              placeholder={t('terminal.searchPlaceholder')}
              aria-label={t('terminal.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleInputKeyDown}
            />
            {query !== '' && (
              resultCount > 0 ? (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {t('terminal.searchMatchCount', {
                    current: Math.max(resultIndex + 1, 0),
                    total: resultCount,
                  })}
                </span>
              ) : (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {t('terminal.searchNoResults')}
                </span>
              )
            )}
            <button
              type="button"
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              title={t('terminal.searchPreviousTitle')}
              aria-label={t('terminal.searchPreviousTitle')}
              onClick={goToPreviousMatch}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              title={t('terminal.searchNextTitle')}
              aria-label={t('terminal.searchNextTitle')}
              onClick={goToNextMatch}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              title={t('terminal.searchCloseTitle')}
              aria-label={t('terminal.searchCloseTitle')}
              onClick={closeSearch}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
