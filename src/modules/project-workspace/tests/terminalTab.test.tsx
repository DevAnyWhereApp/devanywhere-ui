import assert from 'node:assert/strict';

import { fireEvent, render, screen } from '@testing-library/react';
import { test, vi } from 'vitest';

// The tab labels come through the real i18n bundles (importing the barrel
// initializes the configured i18n instance); only the plugins context is
// faked, so the built-in tab list is what this test actually exercises.
import '@/modules/i18n';

vi.mock('@/modules/plugins', () => ({
  usePlugins: () => ({ plugins: [] }),
  PluginIcon: () => null,
}));

const { default: WorkspaceTabs } = await import('@/modules/project-workspace/WorkspaceTabs');

test('the workspace tab strip carries the Terminal tab next to the agent Shell tab', () => {
  const setActiveTab = vi.fn();

  render(
    <WorkspaceTabs
      activeTab="terminal"
      setActiveTab={setActiveTab}
    />,
  );

  const shellTab = screen.getByRole('tab', { name: 'CLI' });
  const terminalTab = screen.getByRole('tab', { name: 'Terminal' });
  assert.ok(shellTab, 'the agent CLI tab keeps its (renamed, #192) label');
  assert.ok(terminalTab, 'the general-purpose Terminal tab is present');

  // The two tabs stay distinct surfaces: the plain terminal is its own tab,
  // active in this render, while the agent Shell tab is not.
  assert.equal(terminalTab.getAttribute('aria-selected'), 'true');
  assert.equal(shellTab.getAttribute('aria-selected'), 'false');

  fireEvent.click(terminalTab);
  assert.deepEqual(setActiveTab.mock.calls.at(-1), ['terminal']);
});
