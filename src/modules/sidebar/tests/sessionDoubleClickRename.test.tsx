import assert from 'node:assert/strict';

import { fireEvent, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import type { TFunction } from 'i18next';
import React from 'react';
import { test, vi } from 'vitest';

vi.mock('@/modules/sidebar/hooks/useCompactSidebar', () => ({ useCompactSidebar: () => false }));
vi.mock('@/modules/sidebar/SessionOptions', () => ({ default: () => null }));
vi.mock('@/shared/api', () => ({
  api: {
    providerSessionId: async () => ({
      ok: true,
      json: async () => ({ data: { sessionId: 'native-session-1' } }),
    }),
    providers: {
      capabilities: async () => ({
        json: async () => ({ success: true, data: { providers: [] } }),
      }),
    },
  },
}));

const { default: SidebarSessionItem } = await import('@/modules/sidebar/SidebarSessionItem');
import type { Project, SessionWithProvider } from '@/shared/types';

const PROJECT: Project = {
  projectId: 'project-1',
  displayName: 'project',
  fullPath: '/tmp/project',
};
const SESSION: SessionWithProvider = {
  id: 'session-1',
  summary: 'Fix login',
  __provider: 'claude',
  __projectId: PROJECT.projectId,
};
const t = ((key: string) => key) as TFunction;
const noop = () => {};

function renderRow(overrides: { isEditing?: boolean } = {}) {
  const rename = vi.fn();
  const select = vi.fn();
  const props: ComponentProps<typeof SidebarSessionItem> = {
    project: PROJECT,
    session: SESSION,
    selectedSession: null,
    isProcessing: false,
    needsAttention: false,
    currentTime: new Date('2026-10-29T11:00:00.000Z'),
    isEditing: false,
    renameDraft: '',
    onRenameDraftChange: noop,
    onStartEditingSession: rename,
    onCancelEditingSession: noop,
    onSaveEditingSession: noop,
    onProjectSelect: noop,
    onSessionSelect: select,
    onArchiveSession: noop,
  onDeleteSession: noop,
    t,
    ...overrides,
  };
  const rendered = render(React.createElement(SidebarSessionItem, props));
  const title = rendered.getByText('Fix login');
  return { ...rendered, title, rename, select };
}

test('double-clicking a session title invokes the existing rename action', () => {
  const { title, rename, select } = renderRow();
  fireEvent.click(title, { detail: 1 });
  fireEvent.click(title, { detail: 2 });
  fireEvent.doubleClick(title, { detail: 2 });
  assert.deepEqual(select.mock.calls, [[SESSION, 'project-1']]);
  assert.deepEqual(rename.mock.calls, [['project-1', 'session-1', 'Fix login']]);
});

test('a single click still selects the session without renaming', () => {
  const { title, rename, select } = renderRow();
  fireEvent.click(title);
  assert.equal(rename.mock.calls.length, 0);
  assert.deepEqual(select.mock.calls, [[SESSION, 'project-1']]);
});

for (const modifier of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'] as const) {
  test(`a ${modifier} double-click does not start renaming`, () => {
    const { title, rename } = renderRow();
    fireEvent.doubleClick(title, { [modifier]: true });
    assert.equal(rename.mock.calls.length, 0);
  });
}

test('double-click does not start another rename while editing', () => {
  const { title, rename } = renderRow({ isEditing: true });
  fireEvent.doubleClick(title);
  assert.equal(rename.mock.calls.length, 0);
});
