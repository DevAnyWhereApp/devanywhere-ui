import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import type { FormEvent } from 'react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import '@/modules/i18n';
import { useChatComposerState } from '@/modules/chat/hooks/useChatComposerState';
import type { ConfirmRequestOptions } from '@/m3x/overlays/feedback';
import type { ChatMessage, PermissionMode, Project } from '@/shared/types';

/**
 * 第 7 期任务 7.5（统一反馈）：带 bash 命令的自定义命令执行前要确认——原来弹原生 confirm，
 * 现在走统一确认服务 requestConfirm。拒绝 → 不回填、不提交，只报「Command execution cancelled」；
 * 确认 → 原流程照旧（回填输入框并跳过拦截提交）。
 * 驱动走公开面：setInput('/run …') + handleSubmit（斜杠命令拦截 → executeCommand →
 * handleCustomCommand，后两者是 hook 内部下游，不在返回面上）。
 */

const PROJECT: Project = { projectId: 'project-1', displayName: 'Project One', fullPath: '/tmp/project-one' };


type ConfirmOpts = ConfirmRequestOptions;
const requestConfirmMock = vi.fn<(opts: ConfirmOpts) => Promise<boolean>>();
vi.mock('@/m3x/overlays/feedback', () => ({
  requestConfirm: (opts: ConfirmOpts) => requestConfirmMock(opts),
  showSnackbar: () => {},
}));

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const fakeSubmitEvent = () => ({ preventDefault: () => undefined }) as unknown as FormEvent<HTMLFormElement>;

// /api/commands/list 回带 /run 自定义命令的清单（拦截匹配需要）；/api/commands/execute 回
// executionResult；其余端点（skills / files 等）一律回无风险成功，让挂载期探测安静落地。
const stubFetch = (executionResult: unknown) => {
  vi.stubGlobal('fetch', vi.fn((url: RequestInfo | URL) => {
    const u = String(url);
    if (u.includes('/api/commands/execute')) {
      return Promise.resolve(jsonResponse(executionResult));
    }
    if (u.includes('/api/commands/list')) {
      return Promise.resolve(jsonResponse({
        builtIn: [],
        custom: [{ name: '/run', path: '/tmp/commands/run.md', description: 'run' }],
      }));
    }
    if (u.includes('/api/file-tree')) {
      return Promise.resolve(jsonResponse([]));
    }
    // 新会话分配（延迟提交的新 chat 流程）：回稳定 sessionId 让提交完整走通。
    if (u.includes('/api/providers/sessions')) {
      return Promise.resolve(jsonResponse({ success: true, data: { sessionId: 'session-x' } }, 201));
    }
    return Promise.resolve(jsonResponse({ success: true, data: {} }));
  }));
};

const renderComposer = () => {
  const messages: ChatMessage[] = [];
  const sent: Array<{ content?: string }> = [];
  const view = renderHook(() =>
    useChatComposerState({
      selectedProject: PROJECT,
      selectedSession: null,
      currentSessionId: null,
      provider: 'claude',
      permissionMode: 'default',
      cyclePermissionMode: () => undefined,
      resolvePermissionModeForProvider: () => 'default' as PermissionMode,
      currentProviderModel: 'test-model',
      currentProviderEffort: 'medium',
      isLoading: false,
      canAbortSession: false,
      tokenBudget: null,
      sendMessage: (message) => { sent.push((message as { content?: string })); },
      scrollToBottom: () => undefined,
      addMessage: (message) => { messages.push(message); },
      setIsUserScrolledUp: () => undefined,
      setPendingPermissionRequests: () => undefined,
    }),
  );
  return { view, messages, sent };
};

const typeAndSubmit = async (view: { result: { current: { setInput: (v: string) => void; handleSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void> } } }, text: string) => {
  act(() => { view.result.current.setInput(text); });
  await act(async () => {
    await view.result.current.handleSubmit(fakeSubmitEvent());
  });
};

beforeEach(() => {
  localStorage.clear();
  requestConfirmMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('带 bash 的自定义命令先弹 requestConfirm；拒绝 → 只报取消、不回填不提交', async () => {
  stubFetch({ type: 'custom', content: 'rm -rf /tmp/x', hasBashCommands: true });
  requestConfirmMock.mockResolvedValue(false);
  const { view, messages } = renderComposer();
  await act(async () => { await settle(); }); // 挂载期命令清单就绪

  await typeAndSubmit(view, '/run rm -rf /tmp/x');

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  assert.match(String(requestConfirmMock.mock.calls[0]![0].body), /bash commands/i);
  assert.deepEqual(messages.map((m) => m.content), ['Command execution cancelled'], '拒绝 → 原动作不执行');
  assert.equal(view.result.current.input, '', '拒绝 → 输入框不被回填');

  await act(async () => { await settle(); });
});

test('确认后走原流程：命令文本被提交发送、不插取消消息', async () => {
  stubFetch({ type: 'custom', content: 'npm run lint', hasBashCommands: true });
  requestConfirmMock.mockResolvedValue(true);
  const { view, messages, sent } = renderComposer();
  await act(async () => { await settle(); });

  await typeAndSubmit(view, '/run npm run lint');

  assert.equal(requestConfirmMock.mock.calls.length, 1);
  assert.equal(
    messages.some((m) => m.content === 'Command execution cancelled'),
    false,
    '确认 → 不报取消',
  );
  // 延迟提交链（skipCommandInterception 的 setTimeout(0) → 新会话分配 → sendMessage）是宏任务，
  // 负载下不保证被 typeAndSubmit 的 act 冲完——等条件成立，不同步断言（CI 首跑 2026-12-10 的
  // :159 败、此前取证过的 :138 败同源；GATE-RECORD CP5 议程⑯归档的处置就是改 waitFor）。
  await waitFor(() => {
    assert.ok(
      sent.some((message) => String(message.content ?? '').includes('npm run lint')),
      '确认 → 命令文本真实提交（skipCommandInterception 的延迟提交）',
    );
  });
  assert.equal(view.result.current.input, '', '发送完成后输入框清空（提交链的既定行为）');

  await act(async () => { await settle(); });
});

test('不带 bash 的命令不确认，直接回填并提交', async () => {
  stubFetch({ type: 'custom', content: '展开后的正文文本', hasBashCommands: false });
  const { view, messages, sent } = renderComposer();
  await act(async () => { await settle(); });

  await typeAndSubmit(view, '/run 展开后的正文文本');

  assert.equal(requestConfirmMock.mock.calls.length, 0, '无 bash 风险不弹确认');
  assert.equal(
    messages.some((m) => m.content === 'Command execution cancelled'),
    false,
  );
  // 同上：延迟提交链等条件成立（CI 首跑 2026-12-10 在这一条上败）
  await waitFor(() => {
    assert.ok(
      sent.some((message) => String(message.content ?? '').includes('展开后的正文文本')),
      '无 bash → 直接走提交',
    );
  });
  assert.equal(view.result.current.input, '');

  await act(async () => { await settle(); });
});
