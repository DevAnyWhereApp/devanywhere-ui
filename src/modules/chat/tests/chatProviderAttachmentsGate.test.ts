import assert from 'node:assert/strict';

import { act, renderHook } from '@testing-library/react';
import { beforeEach, test, vi } from 'vitest';

import { resetUserPreferences } from '@/shared/userSettings';

/**
 * The attachment entry point rides the backend capability matrix. While the
 * matrix is unknown — first paint, or the request failing outright — the four
 * established providers keep their paperclip (defaulting it off would strip
 * their entry on every failed request), but zcode must not: its runtime argv
 * contract has no attachment flags in v1, so anything accepted there would be
 * silently dropped. These tests pin the asymmetric unknown-matrix default.
 */

const okJson = (data: unknown) => Promise.resolve({
  ok: true,
  json: async () => data,
});

// `data: null` everywhere leaves the matrix unresolved, which is exactly the
// unknown window under test — no successful capability row ever lands.
vi.mock('@/shared/api', () => ({
  api: {
    user: {
      preferences: () => okJson({ success: true, preferences: {} }),
      savePreferences: () => okJson({ success: true, preferences: {} }),
    },
    providers: {
      models: () => okJson({ success: true, data: null }),
      capabilities: () => okJson({ success: true, data: null }),
      sessionActiveModel: () => okJson({ success: true, data: null }),
      setSessionActiveModel: () => okJson({ success: true, data: null }),
      setSessionActiveEffort: () => okJson({ success: true, data: null }),
      createModel: () => okJson({ success: true, data: null }),
      updateModel: () => okJson({ success: true, data: null }),
      removeModel: () => okJson({ success: true, data: null }),
    },
  },
}));

const renderProviderState = async () => {
  const { useChatProviderState } = await import(
    '@/modules/chat/hooks/useChatProviderState'
  );
  return renderHook(() =>
    useChatProviderState({ selectedSession: null, selectedProject: null }),
  );
};

beforeEach(() => {
  localStorage.clear();
  resetUserPreferences();
});

test('with the matrix unknown, zcode offers no attachment entry point', async () => {
  const { result } = await renderProviderState();

  act(() => {
    result.current.setProvider('zcode');
  });

  assert.equal(result.current.supportsAttachments, false);
});

test('with the matrix unknown, claude keeps its attachment entry point (zero-regression pin)', async () => {
  const { result } = await renderProviderState();

  // The persisted default is claude; set it explicitly anyway so the pin does
  // not depend on the empty-storage default.
  act(() => {
    result.current.setProvider('claude');
  });

  assert.equal(result.current.supportsAttachments, true);
});
