// src/m3x/tests/chatQueueWiring.test.tsx —— W1-c1（指示器/排队卡/转向卡进产品树，2026-12-10）的
// jsdom 半边：SessionChatPane 产品模式消费 useChatComposerState 的既有出口（queuedDraft /
// pendingSteers / steerQueuedDraft / handleAbortSession），把三条既有会话语义钉进产品 DOM：
// ① 运行回合 → #indicator.show（.show 可见）；#indStop → 既有 handleAbortSession（chat.abort 帧）；
// ② 忙碌会话（isLoading）发第二条消息 → 既有排队链（api.user.appendQueuedMessage）→
//    排队卡 #qcard.show（SSOT L2533 的「排队中 · +草稿」拼接文案）；
// ③ #qSteer → 既有 steerQueuedDraft（chat.steer 帧）→ 转向卡 .steer-card（sending = 发送中…）
//    → chat_steer_accepted 帧 → 读达文案（· 将在下一个工具调用边界读取）→ live echo
//    （delivered）→ 卡撤——不发明新帧，全走 useChatRealtimeHandlers 的既有收链。
// mock 只有基础设施（api 端点、WebSocket 上下文）——逻辑层 hook 与展示组件全真（chatRealSession
// 同款组装面）；capabilities 给 claude 全矩阵（supportsSteering: true）并在能力缺失用例里撤走，
// 钉能力矩阵 gate（chat.steer 头注 L55：无转向能力的 provider 点转向不派帧）。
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
  /** 能力矩阵是否带 claude.supportsSteering（能力缺失用例置 false）。 */
  steeringSupported: true,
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
      user: {
        // 排队链的服务端半边：排队卡出现的证据 = 这条被调且 ok 回 envelope。
        appendQueuedMessage: (scope: string, queuedMessage: { content?: string }) =>
          Promise.resolve({
            ok: true,
            json: async () => ({
              queuedMessage: { scope, content: queuedMessage?.content ?? '', attachments: [] },
              appended: false,
            }),
          }),
        clearQueuedMessage: () => Promise.resolve({ ok: true }),
        saveDraft: () => Promise.resolve({ ok: true }),
        drafts: () => Promise.resolve({ ok: true, json: async () => ({ drafts: [] }) }),
      },
      providers: {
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
        // 能力矩阵（useChatProviderState 的 supportsSteering 源；服务端 provider-capabilities
        // 同形——harness.steeringSupported 只翻 claude.supportsSteering 一位）。
        capabilities: () =>
          Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              data: {
                providers: [
                  {
                    provider: 'claude',
                    permissionModes: ['default', 'auto', 'acceptEdits', 'bypassPermissions', 'plan'],
                    defaultPermissionMode: 'bypassPermissions',
                    supportsImages: true,
                    supportsFiles: true,
                    supportsAbort: true,
                    supportsPermissionRequests: true,
                    supportsTokenUsage: true,
                    supportsEffort: true,
                    supportsMessageEditing: true,
                    supportsSessionForking: true,
                    supportsAnchoredForking: true,
                    supportsSteering: harness.steeringSupported,
                  },
                ],
              },
            }),
          }),
        models: emptyJsonFailure,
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

const SESSION_ID = 'session-w1c1';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: '排队转向接线' };

beforeEach(() => {
  harness.historyMessages = [];
  harness.sentFrames = [];
  harness.listeners = [];
  harness.steeringSupported = true;
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const renderPane = () =>
  render(
    <SessionProtectionProvider>
      <SessionChatPane
        isActive
        selectedProject={project}
        selectedSession={session}
        sessionMissing={false}
        onBackToCanvas={() => {}}
        onShowCost={() => {}}
      />
    </SessionProtectionProvider>,
  );

/** 发一条消息（#ta + #sendBtn → 既有 handleSubmit；直发路径同步出本地回显行）。 */
const sendViaComposer = async (text: string) => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement;
  fireEvent.change(ta, { target: { value: text } });
  fireEvent.click(sendBtn);
  await screen.findByText(text);
};

/** 忙碌会话的第二次发送：走既有排队分支（无本地回显行），等排队卡亮即可。 */
const queueViaComposer = async (text: string) => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement;
  fireEvent.change(ta, { target: { value: text } });
  fireEvent.click(sendBtn);
  await screen.findByText(`排队中 · ${text}`);
};

const steerAcceptedFrames = () =>
  harness.sentFrames.filter((frame) => frame.type === 'chat.steer');

test('① 运行回合 → #indicator.show 可见（切片 .indicator.show 的 class-即-状态）；#indStop → 既有 handleAbortSession（chat.abort 帧）', async () => {
  const { container } = renderPane();

  // 静息骨架：#indicator 在 DOM（SSOT L1258 同位——chatScroll 之后、#composer 之前），无 .show 不亮
  // （可见性由切片 .indicator{display:none} 承担，组件只落类；E2E 半边的 toBeVisible 钉可见）。
  const indicator = container.querySelector('#indicator');
  expect(indicator, '静息时 #indicator 也在（display:none 的骨架位）').toBeTruthy();
  expect(indicator!.className, '静息无 .show').not.toContain('show');

  await sendViaComposer('指示器接线冒烟');

  // 回合运行中（handleSubmit 同步 markSessionProcessing）→ .show 落类（组件的 class-即-状态）。
  expect(indicator!.className, '运行中应带 .show').toContain('show');
  expect(container.querySelector('#indTime')!.textContent, '计时刻度在走（组件自跑秒表）').toMatch(/^(0|1|2)s$/);

  // 停止出口：#indStop 点击（Esc ⑥ 的 onIndicatorStop 在 App 层点击同一按钮）→ chat.abort 帧。
  fireEvent.click(container.querySelector('#indStop')!);
  expect(
    harness.sentFrames.some(
      (frame) => frame.type === 'chat.abort' && frame.sessionId === SESSION_ID,
    ),
    'indStop 走既有停止出口（chat.abort 帧）',
  ).toBe(true);
});

test('② 忙碌会话发第二条消息 → 既有排队链 → 排队卡 #qcard.show（排队中 · 文案），首条照常 chat.send', async () => {
  renderPane();

  await sendViaComposer('第一条消息（起回合）');
  expect(
    harness.sentFrames.filter((frame) => frame.type === 'chat.send'),
    '第一条直接发（chat.send）',
  ).toHaveLength(1);

  // 第二条：isLoading=true 的既有排队分支（appendQueuedMessage）→ queuedDraft → 排队卡亮。
  await queueViaComposer('第二条消息（排队）');

  expect(
    harness.sentFrames.filter((frame) => frame.type === 'chat.send'),
    '第二条不发 chat.send（进队列）',
  ).toHaveLength(1);
  const qcard = document.querySelector('#qcard');
  expect(qcard, '排队卡挂进 compTop').toBeTruthy();
  expect(qcard!.className, '排队卡带 .show').toContain('show');
  expect(qcard!.textContent, 'SSOT L2533 的拼接文案（排队中 · +草稿）').toContain('排队中 · 第二条消息（排队）');
  expect(qcard!.querySelector('#qMsg'), '#qMsg 承载排队文案').toBeTruthy();
});

test('③ 排队卡的转向：#qSteer → chat.steer 帧 + 转向卡（发送中…）；chat_steer_accepted → 读达文案；live echo（delivered）→ 卡撤', async () => {
  const { container } = renderPane();

  await sendViaComposer('第一条消息（起回合）');
  await queueViaComposer('被转向的消息');

  // 转向动作：qSteer → steerQueuedDraft（既有出口）→ chat.steer 帧 + pendingSteers 卡。
  fireEvent.click(document.querySelector('#qSteer')!);

  const steerFrames = steerAcceptedFrames();
  expect(steerFrames, '转向走既有 chat.steer 帧').toHaveLength(1);
  expect(steerFrames[0].sessionId, 'chat.steer 帧带会话 id').toBe(SESSION_ID);
  expect(steerFrames[0].content, 'chat.steer 帧带排队原文').toBe('被转向的消息');
  expect(typeof steerFrames[0].messageId, 'chat.steer 帧带 messageId（回执配对键）').toBe('string');

  // 排队卡撤（消息离队）、转向卡进 #steerArea（注入态文案「发送中…」）。
  expect(document.querySelector('#qcard'), '转向后排队卡撤').toBeNull();
  const steerCard = container.querySelector('#steerArea .steer-card');
  expect(steerCard, '转向卡在 #steerArea（SSOT L2543 的注入位）').toBeTruthy();
  expect(steerCard!.textContent, '注入态 = 发送中…').toContain('发送中…');

  // 既有回执链（useChatRealtimeHandlers）：chat_steer_accepted → 读达文案。
  act(() => {
    const frame = {
      id: 'steer-ack-1',
      kind: 'chat_steer_accepted',
      messageId: steerFrames[0].messageId,
      sessionId: SESSION_ID,
      seq: 11,
    } as unknown as ServerEvent;
    for (const listener of harness.listeners) listener(frame);
  });
  expect(
    container.querySelector('#steerArea .steer-card')!.textContent,
    'accepted 后文案换成读达（· 将在下一个工具调用边界读取）',
  ).toContain('· 将在下一个工具调用边界读取');

  // delivered（live user echo，消息 id = 转向帧的 messageId——服务端以它落转录行）→
  // hook 移除 pendingSteer → 卡撤。
  act(() => {
    const frame = {
      id: steerFrames[0].messageId,
      kind: 'text',
      role: 'user',
      provider: 'claude',
      sessionId: SESSION_ID,
      content: '被转向的消息',
      timestamp: '2026-12-01T10:01:00.000Z',
      seq: 12,
    } as unknown as ServerEvent;
    for (const listener of harness.listeners) listener(frame);
  });
  expect(container.querySelector('#steerArea .steer-card'), 'agent 读到（delivered）后转向卡撤').toBeNull();
});

test('④ 能力矩阵 gate：无 chat.steer 能力（capabilities 无 claude 矩阵）时 qSteer 点击不派帧、不出转向卡（排队卡保留）', async () => {
  harness.steeringSupported = false;
  const { container } = renderPane();

  await sendViaComposer('第一条消息（起回合）');
  await queueViaComposer('想转向但能力缺失');

  expect(document.querySelector('#qcard'), '排队卡照常在').toBeTruthy();
  fireEvent.click(document.querySelector('#qSteer')!);

  expect(steerAcceptedFrames(), '无转向能力不发 chat.steer').toHaveLength(0);
  expect(container.querySelector('#steerArea .steer-card'), '无转向能力不出转向卡').toBeNull();
  expect(document.querySelector('#qcard'), '消息留在排队（卡保留）').toBeTruthy();
});
