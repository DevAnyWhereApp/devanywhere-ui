import { afterEach } from 'vitest';

// This setup file is shared by the jsdom component tests and the node-environment
// electron tests, so every DOM assumption has to be guarded rather than assumed:
// a bare `window.matchMedia` reference throws in the node environment and takes
// the whole suite down with it.
if (typeof window !== 'undefined') {
  // Auto-cleanup only self-registers when vitest globals are enabled, and they
  // are not. Without this, a hook rendered in one test stays mounted — with its
  // timers and effects live — for the rest of the file.
  const { cleanup } = await import('@testing-library/react');
  afterEach(cleanup);

  // jsdom ships no `matchMedia`, and components that pick a layout from the
  // viewport call it during render. Report the desktop breakpoint, which is the
  // layout the sidebar row tests assert on.
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  }
}
