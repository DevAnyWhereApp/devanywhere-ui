import assert from 'node:assert/strict';

import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

/**
 * §1.6 清单修正（第 7 期任务 2，裁定②）落在 useProjectsState 的两处：
 * 1. KNOWN_SETTINGS_TABS 统一到 SettingsMainTab 的 8 值（去掉死值 plugins）；
 *    `?settings=plugins` 深链在清单层归一成 agents（网络终点 = 旧行为：旧链是
 *    KNOWN_SETTINGS_TABS 放行 plugins → 控制器 normalizeMainTab 回落 agents）。
 * 2. VALID_TABS 对齐 AppTab（types.ts:1303）：收 terminal / github-board，
 *    拒死值 tasks / browser（走既有回退分支落到 chat），`plugin:` 前缀照常放行。
 */

const projectsResponse = vi.fn();

vi.mock('@/shared/api', () => ({
  api: {
    projects: () => projectsResponse(),
    sessionDetails: () => Promise.resolve({ ok: false }),
    projectSessions: () => Promise.resolve({ ok: false }),
  },
}));

const renderProjectsState = async () => {
  const { useProjectsState } = await import(
    '@/modules/project-workspace/hooks/useProjectsState'
  );
  return renderHook(() =>
    useProjectsState({
      navigate: vi.fn(),
      subscribe: () => () => {},
      isMobile: false,
      isSessionProcessing: () => false,
    }),
  );
};

const setUrl = (search: string) => {
  window.history.replaceState(null, '', `/${search}`);
};

beforeEach(() => {
  localStorage.clear();
  projectsResponse.mockReset();
  projectsResponse.mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
  setUrl('');
});

afterEach(() => {
  vi.resetModules();
  setUrl('');
});

// ---------------- KNOWN_SETTINGS_TABS + `?settings=` 深链 ----------------

test('深链 ?settings=security：设置开在 security（清单修正后不再是回落值）', async () => {
  setUrl('?settings=security');
  const { result } = await renderProjectsState();
  assert.equal(result.current.showSettings, true);
  assert.equal(result.current.settingsInitialTab, 'security');
  assert.equal(window.location.search, '', '消费即清：replaceState 摘掉参数');
});

test('深链 ?settings=remoteAccess：设置开在 remoteAccess', async () => {
  setUrl('?settings=remoteAccess');
  const { result } = await renderProjectsState();
  assert.equal(result.current.showSettings, true);
  assert.equal(result.current.settingsInitialTab, 'remoteAccess');
});

test('深链 ?settings=plugins：清单已无 plugins，深链归一 agents（旧行为的网络终点）', async () => {
  setUrl('?settings=plugins');
  const { result } = await renderProjectsState();
  assert.equal(result.current.showSettings, true, '对话框仍要打开（回退 agents，不是静默忽略）');
  assert.equal(result.current.settingsInitialTab, 'agents');
});

test('深链 ?settings=bogus：未知值静默忽略（既有行为不动）', async () => {
  setUrl('?settings=bogus');
  const { result } = await renderProjectsState();
  assert.equal(result.current.showSettings, false);
  assert.equal(result.current.settingsInitialTab, 'agents');
});

test('无深链参数：设置不开（闩锁不重放）', async () => {
  const { result } = await renderProjectsState();
  assert.equal(result.current.showSettings, false);
});

// ---------------- VALID_TABS（activeTab 持久化的运行时校验） ----------------

test('activeTab=terminal：VALID_TABS 对齐 AppTab 后接受', async () => {
  localStorage.setItem('activeTab', 'terminal');
  const { result } = await renderProjectsState();
  assert.equal(result.current.activeTab, 'terminal');
});

test('activeTab=github-board：接受', async () => {
  localStorage.setItem('activeTab', 'github-board');
  const { result } = await renderProjectsState();
  assert.equal(result.current.activeTab, 'github-board');
});

test('activeTab=plugin:foo：`plugin:` 前缀照常放行', async () => {
  localStorage.setItem('activeTab', 'plugin:foo');
  const { result } = await renderProjectsState();
  assert.equal(result.current.activeTab, 'plugin:foo');
});

test('activeTab=tasks（死值）：走既有回退分支落到 chat', async () => {
  localStorage.setItem('activeTab', 'tasks');
  const { result } = await renderProjectsState();
  assert.equal(result.current.activeTab, 'chat');
});

test('activeTab=browser（死值）：走既有回退分支落到 chat', async () => {
  localStorage.setItem('activeTab', 'browser');
  const { result } = await renderProjectsState();
  assert.equal(result.current.activeTab, 'chat');
});
