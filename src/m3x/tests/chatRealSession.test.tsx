// src/m3x/tests/chatRealSession.test.tsx —— 真实会话收发接线（批 7 = 批 6 评审 P2-1 补批）的
// jsdom 半边：SessionChatPane 在产品模式消费既有逻辑链（useSessionStore → useChatSessionState →
// useChatComposerState / useChatRealtimeHandlers，只读零改动），把真实会话消息经与演示模式
// 同一条渲染管线（ChatPane → Transcript → MsgUser/MsgAi → Md）出行；发送链走
// useChatComposerState 的既有 handleSubmit（chat.send 帧 + 本地回显行）；收链经
// useChatRealtimeHandlers 把 ws 增量帧送进同一条渲染管线；404/未就绪维持 dcf2bb5 空壳行为。
// 判据对应 reachability C01 升级后的「自建会话 → 发一条消息 → 行出现」（E2E 半边）与子计划
// 任务 9 Step 7 的行渲染断言。mock 只有基础设施（api 端点、WebSocket 上下文）——逻辑层 hook
// 与展示组件全真。
import '@/modules/i18n';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { resetChatDrafts } from '@/shared/chatDrafts';
import { SessionProtectionProvider } from '@/shared/context/SessionProtectionContext';
import type { NormalizedMessage, Project, ProjectSession, ServerEvent } from '@/shared/types';

const harness = vi.hoisted(() => ({
  /** GET /messages 的页数据（每用例自设；空页 = 新会话无历史）。 */
  historyMessages: [] as NormalizedMessage[],
  /** WebSocketContext.sendMessage 捕获的帧。 */
  sentFrames: [] as Array<Record<string, unknown>>,
  /** WebSocketContext.subscribe 注册的监听器（收链在场的证据）。 */
  listeners: [] as Array<(event: ServerEvent) => void>,
}));

vi.mock('@/shared/api', () => {
  const emptyJsonFailure = () => Promise.resolve({ ok: false, json: async () => ({ success: false }) });
  return {
    api: {
      getFiles: emptyJsonFailure,
      runningSessions: emptyJsonFailure,
      commands: {
        list: emptyJsonFailure,
        execute: emptyJsonFailure,
      },
      assets: { uploadFiles: emptyJsonFailure },
      providers: {
        // sessionStore.fetchFromServer 的持久化历史页（{success,data} 信封的 data.messages）。
        sessionMessages: () =>
          Promise.resolve({
            ok: true,
            json: async () => ({
              data: {
                messages: harness.historyMessages,
                total: harness.historyMessages.length,
                hasMore: false,
              },
            }),
          }),
        sessionTokenUsage: emptyJsonFailure,
        sessionActiveModel: emptyJsonFailure,
        models: emptyJsonFailure,
        capabilities: emptyJsonFailure,
        skills: emptyJsonFailure,
      },
    },
  };
});

vi.mock('@/shared/context/WebSocketContext', () => ({
  useWebSocket: () => ({
    ws: { readyState: 1 },
    sendMessage: (message: unknown) => {
      harness.sentFrames.push(message as Record<string, unknown>);
    },
    subscribe: (listener: (event: ServerEvent) => void) => {
      harness.listeners.push(listener);
      return () => {
        harness.listeners = harness.listeners.filter((entry) => entry !== listener);
      };
    },
    isConnected: true,
    connectionStatus: 'connected',
  }),
}));

const { SessionChatPane } = await import('@/m3x/chat/SessionChatPane');

const SESSION_ID = 'session-real-1';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: '接线冒烟' };

const textMessage = (id: string, role: 'user' | 'assistant', content: string): NormalizedMessage => ({
  id,
  kind: 'text',
  role,
  provider: 'claude',
  sessionId: SESSION_ID,
  content,
  timestamp: '2026-12-01T10:00:00.000Z',
} as NormalizedMessage);

beforeEach(() => {
  harness.historyMessages = [];
  harness.sentFrames = [];
  harness.listeners = [];
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const renderPane = (overrides?: Partial<{
  selectedProject: Project | null;
  selectedSession: ProjectSession | null;
  sessionMissing: boolean;
  onBackToCanvas: () => void;
  onShowCost: () => void;
}>) =>
  render(
    <SessionProtectionProvider>
      <SessionChatPane
        isActive
        selectedProject={overrides?.selectedProject !== undefined ? overrides.selectedProject : project}
        selectedSession={overrides?.selectedSession !== undefined ? overrides.selectedSession : session}
        sessionMissing={overrides?.sessionMissing ?? false}
        onBackToCanvas={overrides?.onBackToCanvas ?? (() => {})}
        onShowCost={overrides?.onShowCost ?? (() => {})}
      />
    </SessionProtectionProvider>,
  );

test('① 真实会话消息经既有渲染管线出行：持久化历史的 user/ai 行与演示模式同一条路径（msg-user / msg-ai + .md）', async () => {
  harness.historyMessages = [
    textMessage('m-1', 'user', '第一条真实用户消息'),
    textMessage('m-2', 'assistant', '真实助手回复的第一段'),
  ];

  const { container } = renderPane();

  // 持久化历史经 sessionStore → useChatSessionState → Transcript 出行（异步取数后行出现）。
  const userRow = await screen.findByText('第一条真实用户消息');
  expect(userRow.closest('.msg-user'), '用户行是 .msg-user（与演示模式同一 DOM 契约）').toBeTruthy();
  await screen.findByText('真实助手回复的第一段');
  expect(container.querySelector('.msg-ai .md'), '助手行经 Md 管线出 .md 段').toBeTruthy();
  expect(container.querySelector('#transcript'), '转录根仍是 #transcript').toBeTruthy();
});

test('② 发送链：#ta 输入 → #sendBtn 触发既有 handleSubmit → 本地回显行出现 + 输入清空 + chat.send 帧 + 挂载即 chat.subscribe', async () => {
  renderPane();

  // 收链接线：会话挂载即发 chat.subscribe（useChatSessionState 的订阅 effect，ws 通道在场）。
  await vi.waitFor(() => {
    expect(
      harness.sentFrames.some((frame) => frame.type === 'chat.subscribe'),
      '挂载后应发出 chat.subscribe',
    ).toBe(true);
  });

  // 发送链：受控输入 → 点 #sendBtn（SplitSend 的 onSend → useChatComposerState.handleSubmit）。
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement;
  expect(ta, '产品模式的 #ta 由真实 Composer 挂出').toBeTruthy();
  expect(sendBtn, '产品模式的 #sendBtn 由真实 Composer 挂出').toBeTruthy();
  fireEvent.change(ta, { target: { value: '批 7 的真实会话消息' } });
  fireEvent.click(sendBtn);

  // 本地回显行（addMessage → sessionStore.appendRealtime → 同一条渲染管线）+ 输入清空。
  const echoRow = await screen.findByText('批 7 的真实会话消息');
  expect(echoRow.closest('.msg-user'), '发送后本地回显走 .msg-user 行').toBeTruthy();
  expect(ta.value, '发送后 #ta 应清空').toBe('');
  expect(
    harness.sentFrames.some(
      (frame) =>
        frame.type === 'chat.send'
        && frame.sessionId === SESSION_ID
        && frame.content === '批 7 的真实会话消息',
    ),
    '发送走既有 chat.send 帧（sessionId + content）',
  ).toBe(true);
});

test('③ 实时收链：ws 推送助手文本帧经 useChatRealtimeHandlers → sessionStore → 同一条渲染管线出 .msg-ai 行', async () => {
  const { container } = renderPane();

  await vi.waitFor(() => {
    expect(harness.listeners.length, 'useChatRealtimeHandlers 应已注册 ws 监听器').toBeGreaterThan(0);
  });

  act(() => {
    const frame: ServerEvent = {
      id: 'rt-1',
      kind: 'text',
      role: 'assistant',
      provider: 'claude',
      sessionId: SESSION_ID,
      content: '实时推回的助手回复',
      timestamp: '2026-12-01T10:01:00.000Z',
      seq: 1,
    };
    for (const listener of harness.listeners) listener(frame);
  });

  const aiText = await screen.findByText('实时推回的助手回复');
  expect(aiText.closest('.msg-ai'), '实时收到的助手消息经 .msg-ai 出行').toBeTruthy();
  expect(container.querySelector('.msg-ai .md'), '助手回复经 Md 渲染').toBeTruthy();
});

test('④ 404 空壳行为不变：sessionMissing=true 时渲染 sup-empty-chat 卡、不挂会话链且返回画布回调连通', () => {
  const onBackToCanvas = vi.fn();
  const { container } = renderPane({ sessionMissing: true, onBackToCanvas });

  expect(container.querySelector('.sup-empty-chat'), '404 卡应在 #chatScroll 内渲染').toBeTruthy();
  expect(screen.getByText('找不到这个会话')).toBeTruthy();
  expect(harness.sentFrames, '404 时不挂会话链，不应发出 chat.subscribe').toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: '返回画布' }));
  expect(onBackToCanvas).toHaveBeenCalledTimes(1);
});
