import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MutableRefObject, RefObject } from 'react';
import type { SearchAddon } from '@xterm/addon-search';
import type { Terminal } from '@xterm/xterm';

// The addon requires #RRGGBB (no alpha): a solid iTerm-style gold marks non-
// active matches and a deeper amber the current one, readable against both
// the light and dark terminal themes.
const SEARCH_DECORATIONS = {
  matchBackground: '#ffc600',
  matchOverviewRuler: '#ffc600',
  activeMatchBackground: '#ff9900',
  activeMatchColorOverviewRuler: '#ff9900',
};

type UseTerminalSearchOptions = {
  searchAddonRef: MutableRefObject<SearchAddon | null>;
  terminalRef: MutableRefObject<Terminal | null>;
  /** Only the active tab listens for the open shortcut, so hidden tabs never steal it. */
  isActive: boolean;
};

type UseTerminalSearchResult = {
  searchOpen: boolean;
  query: string;
  setQuery: (query: string) => void;
  resultIndex: number;
  resultCount: number;
  searchInputRef: RefObject<HTMLInputElement>;
  openSearch: () => void;
  closeSearch: () => void;
  goToNextMatch: () => void;
  goToPreviousMatch: () => void;
  handleInputKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
};

/**
 * Terminal v2 scrollback search for one tab (module-private): owns the search
 * bar's open state, the query, the match counter (via the addon's
 * onDidChangeResults, which fires only when decorations are enabled) and the
 * Enter/Shift+Enter navigation. The SearchAddon itself is created and loaded
 * by TerminalTabContent; every find call is guarded, so the bar also works
 * when no terminal instance exists yet (tests).
 */
export function useTerminalSearch({
  searchAddonRef,
  terminalRef,
  isActive,
}: UseTerminalSearchOptions): UseTerminalSearchResult {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQueryState] = useState('');
  // The addon reports resultIndex -1 when matches exceed the decoration
  // limit; count 0 with a query means "no results".
  const [resultIndex, setResultIndex] = useState(0);
  const [resultCount, setResultCount] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const clearDecorations = useCallback(() => {
    setResultIndex(0);
    setResultCount(0);
    searchAddonRef.current?.clearDecorations();
  }, [searchAddonRef]);

  const findNext = useCallback(
    (term: string, incremental = false) => {
      if (!term) {
        return;
      }
      searchAddonRef.current?.findNext(term, { decorations: SEARCH_DECORATIONS, incremental });
    },
    [searchAddonRef],
  );

  const findPrevious = useCallback(
    (term: string) => {
      if (!term) {
        return;
      }
      searchAddonRef.current?.findPrevious(term, { decorations: SEARCH_DECORATIONS });
    },
    [searchAddonRef],
  );

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    // The bar mounts on the commit that follows this state flip, so the focus
    // and the initial match selection must wait one tick for it. Reopening
    // with a previous query re-selects the current match — like VS Code.
    window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      if (query) {
        findNext(query);
      }
    }, 0);
  }, [findNext, query, searchInputRef]);

  // Ctrl+Shift+F opens the bar. A capture-phase document listener is required
  // because the keystroke lands in the xterm textarea: stopping propagation
  // here keeps xterm from writing Ctrl+F's control code (\x06) into the PTY.
  useEffect(() => {
    if (!isActive) {
      return;
    }

    const handleOpenShortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        event.stopPropagation();
        openSearch();
      }
    };

    document.addEventListener('keydown', handleOpenShortcut, true);
    return () => {
      document.removeEventListener('keydown', handleOpenShortcut, true);
    };
  }, [isActive, openSearch]);

  // Opening subscribes the match counter: the addon fires onDidChangeResults
  // only while decorations are enabled, which is exactly while the bar is open.
  useEffect(() => {
    if (!searchOpen) {
      return;
    }

    const addon = searchAddonRef.current;
    if (!addon) {
      return;
    }

    const subscription = addon.onDidChangeResults((event) => {
      setResultIndex(event.resultIndex);
      setResultCount(event.resultCount);
    });
    return () => {
      subscription.dispose();
      setResultIndex(0);
      setResultCount(0);
    };
  }, [searchOpen, searchAddonRef]);

  const setQuery = useCallback(
    (nextQuery: string) => {
      setQueryState(nextQuery);
      if (!nextQuery) {
        clearDecorations();
        return;
      }
      // Incremental: typing extends the match selection instead of jumping.
      findNext(nextQuery, true);
    },
    [clearDecorations, findNext],
  );

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    clearDecorations();
    terminalRef.current?.focus();
  }, [clearDecorations, terminalRef]);

  const handleInputKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeSearch();
        return;
      }

      // Enter/Shift+Enter per the shortcut contract; ArrowUp/ArrowDown mirror
      // VS Code's bar for pointer-free navigation.
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        findNext(query);
      } else if (event.key === 'Enter' && event.shiftKey) {
        event.preventDefault();
        findPrevious(query);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        findNext(query);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        findPrevious(query);
      }
    },
    [closeSearch, findNext, findPrevious, query],
  );

  return {
    searchOpen,
    query,
    setQuery,
    resultIndex,
    resultCount,
    searchInputRef,
    openSearch,
    closeSearch,
    goToNextMatch: useCallback(() => findNext(query), [findNext, query]),
    goToPreviousMatch: useCallback(() => findPrevious(query), [findPrevious, query]),
    handleInputKeyDown,
  };
}
