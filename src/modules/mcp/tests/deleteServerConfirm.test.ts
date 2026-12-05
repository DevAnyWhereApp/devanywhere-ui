import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import '@/modules/i18n';
import type { ConfirmRequestOptions } from '@/m3x/overlays/feedback';
import { useMcpServers } from '@/modules/mcp/hooks/useMcpServers';

/**
 * 第 7 期任务 7.5（统一反馈）：MCP 服务器删除的确认从原生 confirm 弹窗换成统一确认服务
 * requestConfirm。拒绝 → 不发删除请求；确认 → 走既有 deleteMcpServer 端点。
 * 破坏性动作的确认语义不得因替换而丢失（上位计划 Review Focus 4 的裁定）。
 */

const mcpServers = vi.fn(async () =>
  new Response(JSON.stringify({ success: true, data: { servers: [] } }), { status: 200 }));
const deleteMcpServer = vi.fn(async () =>
  new Response(JSON.stringify({ success: true, data: { removed: true } }), { status: 200 }));

vi.mock('@/shared/api', () => ({
  api: {
    providers: {
      mcpServers: (...args: unknown[]) => mcpServers(...(args as [])),
      deleteMcpServer: (...args: unknown[]) => deleteMcpServer(...(args as [])),
      saveMcpServer: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
      saveGlobalMcpServer: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    },
  },
}));


type ConfirmOpts = ConfirmRequestOptions;
const requestConfirmMock = vi.fn<(opts: ConfirmOpts) => Promise<boolean>>();
vi.mock('@/m3x/overlays/feedback', () => ({
  requestConfirm: (opts: ConfirmOpts) => requestConfirmMock(opts),
  showSnackbar: () => {},
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// currentProjects 必须是稳定标识：hook 内 projectTargets 以它为 useMemo 依赖，每次渲染传
// 新数组字面量会让 refreshServers 的 useCallback 身份不停变化，挂载 effect 反复重拉（死循环）。
const CURRENT_PROJECTS: never[] = [];

const renderServers = () => renderHook(() => useMcpServers({
  selectedProvider: 'claude' as never,
  currentProjects: CURRENT_PROJECTS,
}));

beforeEach(() => {
  mcpServers.mockClear();
  deleteMcpServer.mockClear();
  requestConfirmMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

test('删除服务器先弹 requestConfirm，确认文案即既有 deleteConfirm 键', async () => {
  requestConfirmMock.mockResolvedValue(true);
  const { result } = renderServers();
  await waitFor(() => assert.equal(result.current.isLoading, false));

  await act(async () => {
    await result.current.deleteServer({ name: 'srv-1' } as never);
    await settle();
  });

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  // i18n 在测试里落在 en 缺省：同一键的 zh 值是「确定要删除此 MCP 服务器吗？」。
  assert.match(String(requestConfirmMock.mock.calls[0]![0].body), /MCP (server|服务器)/);
  assert.equal(deleteMcpServer.mock.calls.length, 1, '确认后才调删除端点');
});

test('拒绝确认就不发删除请求（丢弃确认变 no-op 是数据丢失——Review Focus 4）', async () => {
  requestConfirmMock.mockResolvedValue(false);
  const { result } = renderServers();
  await waitFor(() => assert.equal(result.current.isLoading, false));

  await act(async () => {
    await result.current.deleteServer({ name: 'srv-2' } as never);
    await settle();
  });

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  assert.equal(deleteMcpServer.mock.calls.length, 0, '拒绝 → 原动作不执行');
});
