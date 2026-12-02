import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import type { ConfirmRequestOptions } from '@/m3x/overlays/feedback';
import { useCredentialsSettings } from '@/modules/settings/hooks/useCredentialsSettings';

/**
 * 第 7 期任务 7.5（统一反馈）：GitHub 令牌删除的确认从原生 confirm 弹窗换成统一确认服务
 * requestConfirm。拒绝 → 不发删除请求；确认 → 走既有 deleteCredential 端点。
 * 破坏性动作的确认语义不得因替换而丢失（上位计划 Review Focus 4 的裁定）。
 */

const credentialsResponse = () => new Response(JSON.stringify({ credentials: [] }), { status: 200 });
const deleteCredential = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));

vi.mock('@/shared/api', () => ({
  api: {
    settings: {
      credentials: async () => credentialsResponse(),
      createCredential: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
      deleteCredential: (...args: unknown[]) => deleteCredential(...(args as [])),
      toggleCredential: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    },
  },
}));


type ConfirmOpts = ConfirmRequestOptions;
const requestConfirmMock = vi.fn<(opts: ConfirmOpts) => Promise<boolean>>();
vi.mock('@/m3x/overlays/feedback', () => ({
  requestConfirm: (opts: ConfirmOpts) => requestConfirmMock(opts),
  showSnackbar: () => {},
}));

const renderCredentials = () => renderHook(() => useCredentialsSettings({
  confirmDeleteGithubCredentialText: '确定要删除此 GitHub 令牌吗？',
}));

beforeEach(() => {
  deleteCredential.mockClear();
  requestConfirmMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('删除令牌先弹 requestConfirm，确认文案即注入的 confirmDeleteGithubCredentialText', async () => {
  requestConfirmMock.mockResolvedValue(true);
  const { result } = renderCredentials();
  await waitFor(() => assert.equal(result.current.loading, false));

  await act(async () => {
    await result.current.deleteGithubCredential('cred-1');
    await settle();
  });

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  assert.match(String(requestConfirmMock.mock.calls[0]![0].body), /GitHub 令牌/);
  assert.equal(deleteCredential.mock.calls.length, 1, '确认后才调删除端点');
  assert.deepEqual(deleteCredential.mock.calls[0], ['cred-1']);
});

test('拒绝确认就不发删除请求（丢弃确认变 no-op 是数据丢失——Review Focus 4）', async () => {
  requestConfirmMock.mockResolvedValue(false);
  const { result } = renderCredentials();
  await waitFor(() => assert.equal(result.current.loading, false));

  await act(async () => {
    await result.current.deleteGithubCredential('cred-2');
    await settle();
  });

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  assert.equal(deleteCredential.mock.calls.length, 0, '拒绝 → 原动作不执行');
});
