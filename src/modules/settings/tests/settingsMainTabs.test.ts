import assert from 'node:assert/strict';

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import type { SettingsMainTab } from '@/shared/types';

/**
 * §1.6 三份分区清单修正（第 7 期任务 2，裁定②）：控制器的 KNOWN_MAIN_TABS 统一到
 * SettingsMainTab 的 8 值（types.ts:1301）——旧表缺 security / remoteAccess，深链与
 * 侧栏会在这两个分区上回落 agents。清单本身是模块私有常量，这里经 hook 的可观察行为
 * （normalizeMainTab 的接受集）钉住：8 值全收，死值 plugins / 旧兼容值 tools 回落 agents。
 */

vi.mock('@/shared/api', () => {
  const ok = async () => new Response('{}', {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

  return {
    api: {
      settings: {
        notificationPreferences: () => Promise.resolve({ ok: false }),
        saveNotificationPreferences: () => Promise.resolve({ ok: true, json: async () => ({}) }),
      },
      user: {
        preferences: async () => new Response(JSON.stringify({ preferences: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
        savePreferences: ok,
        drafts: ok,
        saveDraft: ok,
        deleteDraft: ok,
      },
    },
  };
});

vi.mock('@/shared/context/ThemeContext', () => {
  const theme = { isDarkMode: false, toggleDarkMode: () => undefined };
  return { useTheme: () => theme };
});

vi.mock('@/modules/provider-auth', () => {
  const authStatus = {
    providerAuthStatus: {},
    checkProviderAuthStatus: () => Promise.resolve({ authenticated: false }),
    refreshProviderAuthStatuses: () => Promise.resolve(),
  };
  return { useProviderAuthStatus: () => authStatus };
});

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});

afterEach(() => {
  vi.resetModules();
});

const renderController = async (initialTab: string) => {
  const { useSettingsController } = await import(
    '@/modules/settings/hooks/useSettingsController'
  );
  return renderHook(() => useSettingsController({ isOpen: true, initialTab }));
};

test('KNOWN_MAIN_TABS 统一到 8 值：security / remoteAccess 不再回落 agents', async () => {
  for (const tab of ['security', 'remoteAccess'] as const) {
    const { result } = await renderController(tab);
    assert.equal(result.current.activeTab, tab, `initialTab=${tab} 必须被接受`);
  }
});

test('SettingsMainTab 的全部 8 值都被接受（逐一遍历，顺序 = types.ts:1301 的联合）', async () => {
  const allTabs: SettingsMainTab[] = [
    'agents', 'appearance', 'git', 'api', 'notifications', 'security', 'remoteAccess', 'about',
  ];
  for (const tab of allTabs) {
    const { result } = await renderController(tab);
    assert.equal(result.current.activeTab, tab);
  }
});

test('死值 plugins 回落 agents（清单修正后不再在控制器白名单里）', async () => {
  const { result } = await renderController('plugins');
  assert.equal(result.current.activeTab, 'agents');
});

test('旧兼容值 tools 仍回落 agents（既有回退分支不动）', async () => {
  const { result } = await renderController('tools');
  assert.equal(result.current.activeTab, 'agents');
});

test('未知值仍回落 agents（既有兜底不动）', async () => {
  const { result } = await renderController('bogus-tab');
  await waitFor(() => {
    assert.equal(result.current.activeTab, 'agents');
  });
});
