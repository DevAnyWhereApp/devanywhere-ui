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

test('the workspace tab strip carries the GitHub Issues board tab', () => {
  const setActiveTab = vi.fn();

  render(
    <WorkspaceTabs
      activeTab="chat"
      setActiveTab={setActiveTab}
    />,
  );

  const boardTab = screen.getByRole('tab', { name: 'GitHub Issues' });
  assert.ok(boardTab, 'the GitHub Issues board tab is present');
  assert.equal(boardTab.getAttribute('aria-selected'), 'false');

  fireEvent.click(boardTab);
  assert.deepEqual(setActiveTab.mock.calls.at(-1), ['github-board']);
});
