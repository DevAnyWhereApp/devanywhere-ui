// src/m3x/tests/chatSupWiring.test.tsx —— W1-c2（定时列表/附件行进产品树，2026-12-10）的
// jsdom 半边：SessionChatPane 产品模式消费逻辑层既有出口（useScheduledMessages 的 list/cancel/
// schedule、useChatComposerState 的 useDropzone 三出口与 attachedFiles/setAttachedFiles），把
// 两条既有会话语义钉进产品 DOM（chatQueueWiring 同款组装面——mock 只有基础设施，hook 全真）：
// ① useScheduledMessages 的 pending/failed 卡 → ScheduledListSup 进 compTop（真实内容）；
//    卡上取消钮（data-sched-dismiss）→ 既有 cancel 出口（api.scheduledMessages.cancel）→
//    重读后列表撤；
// ② 逻辑层 useDropzone（getRootProps 经 Composer textareaProps 到 #ta）→ drop File →
//    attachedFiles → AttachRow 的 #attRow 内联 display:flex 亮 chip；cx 移除钮带下标走
//    setAttachedFiles（旧壳 ChatInterface onRemoveAttachment 同款 filter 语义）→ chip 撤；
// ③ 定时菜单（SplitSend 四档的固定三档）→ 既有 schedule 出口（api.scheduledMessages.create，
//    ChatInterface handleScheduleMessage 同款：当前输入 + provider 设置入 options）→ 成功清
//    输入、重读后列表出现；「自定义时间…」无拾时器不派帧（申报事项）；
// ④ c11/c12 成立条件经 onComposerSup 上报（App 透传 supStateFor 第 7 参的单写者通道——jsdom
//    半边钉回调真值，data-sup 计算归 supState.test）。
import '@/modules/i18n';

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type { ComposerSupTruth } from '@/m3x/shell/supState';
import { resetChatDrafts } from '@/shared/chatDrafts';
import { SessionProtectionProvider } from '@/shared/context/SessionProtectionContext';
import type { NormalizedMessage, Project, ProjectSession, ScheduledMessage, ServerEvent } from '@/shared/types';

const harness = vi.hoisted(() => ({
  /** GET /messages 的页数据（每用例自设；空页 = 新会话无历史）。 */
  historyMessages: [] as NormalizedMessage[],
  /** GET /api/scheduled-messages 的列表（useScheduledMessages.refresh 重读它）。 */
  scheduledList: [] as ScheduledMessage[],
  /** api.scheduledMessages.cancel / create 捕获的调用。 */
  cancelCalls: [] as Array<{ id: string }>,
  createCalls: [] as Array<{ sessionId: string; content: string; scheduledFor: string; options?: unknown }>,
  /** WebSocketContext.sendMessage 捕获的帧。 */
  sentFrames: [] as Array<Record<string, unknown>>,
  /** WebSocketContext.subscribe 注册的监听器（收链在场的证据）。 */
  listeners: [] as Array<(event: ServerEvent) => void>,
  /** 能力矩阵是否带 claude 的附件/转向支持（attachments gate 用例置 false）。 */
  attachmentsSupported: true,
}));

const scheduledRow = (overrides: Partial<ScheduledMessage>): ScheduledMessage => ({
  id: 'sched-1',
  sessionId: 'session-w1c2',
  content: '定时卡冒烟',
  options: {},
  scheduledFor: new Date(Date.now() + 3_600_000).toISOString(),
  status: 'pending',
  failureReason: null,
  createdAt: new Date().toISOString(),
  ...overrides,
});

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
      scheduledMessages: {
        // useScheduledMessages.refresh 的服务端半边：每次调用返回 harness.scheduledList 现值。
        list: () =>
          Promise.resolve({
            ok: true,
            json: async () => ({ data: harness.scheduledList }),
          }),
        create: (body: { sessionId: string; content: string; scheduledFor: string; options?: unknown }) => {
          harness.createCalls.push(body);
          harness.scheduledList = [
            scheduledRow({
              id: `sched-created-${harness.createCalls.length}`,
              sessionId: body.sessionId,
              content: body.content,
              scheduledFor: body.scheduledFor,
              options: (body.options ?? {}) as Record<string, unknown>,
              status: 'pending',
            }),
          ];
          return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
        },
        cancel: (id: string) => {
          harness.cancelCalls.push({ id });
          harness.scheduledList = harness.scheduledList.filter((row) => row.id !== id);
          return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
        },
      },
      user: {
        // 排队链的服务端半边（queued 报告位用例）。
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
        // 能力矩阵（useChatProviderState 的 supportsAttachments 源；attachmentsSupported 只翻两位）。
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
                    supportsImages: harness.attachmentsSupported,
                    supportsFiles: harness.attachmentsSupported,
                    supportsAbort: true,
                    supportsPermissionRequests: true,
                    supportsTokenUsage: true,
                    supportsEffort: true,
                    supportsMessageEditing: true,
                    supportsSessionForking: true,
                    supportsAnchoredForking: true,
                    supportsSteering: true,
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

const SESSION_ID = 'session-w1c2';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: '定时附件接线' };

beforeEach(() => {
  harness.historyMessages = [];
  harness.scheduledList = [];
  harness.cancelCalls = [];
  harness.createCalls = [];
  harness.sentFrames = [];
  harness.listeners = [];
  harness.attachmentsSupported = true;
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const renderPane = (onComposerSup?: (truth: ComposerSupTruth) => void) =>
  render(
    <SessionProtectionProvider>
      <SessionChatPane
        isActive
        selectedProject={project}
        selectedSession={session}
        sessionMissing={false}
        onBackToCanvas={() => {}}
        onShowCost={() => {}}
        onComposerSup={onComposerSup}
      />
    </SessionProtectionProvider>,
  );

const sendViaComposer = async (text: string) => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement;
  fireEvent.change(ta, { target: { value: text } });
  fireEvent.click(sendBtn);
  await screen.findByText(text);
};

/** 忙碌会话的第二次发送：走既有排队分支（无本地回显行），等排队卡亮即可。产品恒传
    withQCard=false（2026-12-10 控制者裁决 P2-a）——sup 化 #qcard 骨架不渲染，排队文案只在
    真实 QueueCard 一处（findByText 单匹配即断言不重复）。 */
const queueViaComposer = async (text: string) => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  const sendBtn = document.getElementById('sendBtn') as HTMLButtonElement;
  fireEvent.change(ta, { target: { value: text } });
  fireEvent.click(sendBtn);
  const matches = await screen.findAllByText(`排队中 · ${text}`);
  expect(matches, '排队文案只在真实 QueueCard 一处（withQCard=false 裁决——无重复卡）').toHaveLength(1);
};

/** 逻辑层 useDropzone 的 drop 入口：fireEvent.drop 直接喂 dataTransfer（jsdom 半边——
    react-dropzone 的 isEvtWithFiles 读 types、onDrop 读 files 后进 handleAttachmentFiles）。 */
const dropFile = (name: string) => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.drop(ta, {
    dataTransfer: { files: [new File(['reach'], name, { type: 'application/json' })], types: ['Files'] },
  });
};

const schedCards = (group: string) =>
  Array.from(document.querySelectorAll(`#compTop .sched-list.sup-c11-${group} .sched-card`));

test('① 定时列表进 compTop：useScheduledMessages 的 pending 卡真实内容上卡；卡上取消 → 既有 cancel 出口 → 重读后列表撤', async () => {
  harness.scheduledList = [
    scheduledRow({ id: 'sched-a', content: '跑完夜间构建后检查一次 parity', status: 'pending' }),
    scheduledRow({ id: 'sched-b', content: 'staging 健康探针', status: 'failed', failureReason: '提供者会话连接已超时' }),
  ];
  const { container } = renderPane();

  // 列表挂载（真实数据——两个 .sched-list 组同喂真实卡：可见性由 data-sup=c11-* 放哪一组，
  // jsdom 半边钉 DOM 组与卡内容，可见半边归 reachability）。
  const onlyCards = await waitFor(() => {
    const found = schedCards('only');
    expect(found.length, 'only 组 pending/failed 两卡都在 compTop').toBe(2);
    return found;
  });
  expect(container.querySelector('#compTop .sched-list'), '列表在 compTop（sup-01 迁入段孩子序的列表位）').toBeTruthy();
  expect(schedCards('with-q').length, 'withq 组同喂真实卡').toBe(2);
  expect(onlyCards.map((card) => card.textContent).join('|')).toContain('跑完夜间构建后检查一次 parity');
  expect(onlyCards.map((card) => card.textContent).join('|')).toContain('未发送 — 提供者会话连接已超时');

  // 取消（pending 卡的 data-sched-dismiss，aria=取消定时消息）→ 既有 cancel 出口带卡 id。
  const dismissBtn = onlyCards[0].querySelector('[data-sched-dismiss]') as HTMLButtonElement;
  expect(dismissBtn.getAttribute('aria-label'), 'pending 卡的关闭钮语义键').toBe('取消定时消息');
  fireEvent.click(dismissBtn);

  await waitFor(() => {
    expect(harness.cancelCalls, '取消走既有 cancel 出口').toEqual([{ id: 'sched-a' }]);
  });
  // cancel 后 refresh 重读（harness 列表已摘 sched-a）→ 卡撤、列表只剩 failed 一张。
  await waitFor(() => {
    expect(schedCards('only').length, '取消后卡撤（重读真实列表）').toBe(1);
  });
  expect(
    schedCards('only')[0].textContent,
    '剩余为 failed 卡（sent/cancelled 不上卡——旧壳 ScheduledMessageList 同一过滤）',
  ).toContain('staging 健康探针');
});

test('② 附件拖入 → 逻辑层 useDropzone → attachedFiles → #attRow 亮 chip（内联 display:flex）；cx 移除钮带下标 → chip 撤', async () => {
  renderPane();

  // 静息：#attRow 在 DOM（SSOT L1276 骨架位）但 display:none（内联契约）。
  const attRow = document.getElementById('attRow') as HTMLElement;
  expect(attRow, '附件行骨架在 compTop 尾位').toBeTruthy();
  expect(attRow.style.display, '静息 display:none').toBe('none');

  // 拖入（drop → handleAttachmentFiles → setAttachedFiles）→ 行亮（display:flex）+ chip 出现。
  dropFile('w1c2-reach.json');
  const chip = await waitFor(() => {
    const found = attRow.querySelector('.chip.x');
    expect(found, '拖入后 chip 出现').toBeTruthy();
    return found as HTMLElement;
  });
  expect(attRow.style.display, '附件行亮 = 内联 display:flex（SSOT L2552 的落法）').toBe('flex');
  expect(chip.textContent, 'chip 文本 = 真实文件名').toContain('w1c2-reach.json');
  expect(chip.querySelector('.cx')!.getAttribute('aria-label'), 'cx 移除钮 aria 逐字').toBe('移除附件');

  // 再拖一枚（多 chip 按序），移除第一枚 → filter 语义按下标撤、第二枚保留。
  dropFile('w1c2-second.png');
  await waitFor(() => {
    expect(attRow.querySelectorAll('.chip.x').length, '第二枚 chip 入列').toBe(2);
  });
  fireEvent.click(attRow.querySelectorAll('.chip.x .cx')[0]);
  await waitFor(() => {
    expect(attRow.querySelectorAll('.chip.x').length, '第一枚被移除').toBe(1);
  });
  expect(
    attRow.querySelector('.chip.x')!.textContent,
    '保留的是第二枚（按下标移除）',
  ).toContain('w1c2-second.png');

  // 清空（移除最后一枚）→ 行回 display:none。
  fireEvent.click(attRow.querySelector('.chip.x .cx')!);
  await waitFor(() => {
    expect(attRow.style.display, '附件清空后行收回').toBe('none');
  });
});

test('③ 能力矩阵 gate：无附件能力（supportsImages/supportsFiles=false）时无拖放入口（textareaProps 不铺、input 不挂）', async () => {
  harness.attachmentsSupported = false;
  renderPane();

  // 能力矩阵落地前 supportsAttachments 走「非 zcode 即真」的缺省分支——等隐藏 input 摘除
  // （capabilities 返回 false 后 supportsAttachments=false → textareaProps/input 同步卸）。
  await waitFor(() => {
    expect(document.querySelector('input[type="file"]'), '无能力：隐藏 input 摘除（能力矩阵落地）').toBeNull();
  });

  // 静默丢文件路径不铺：无 getRootProps 的 #ta 拖入不进 attachedFiles、无 chip。
  expect(document.querySelector('#attRow'), 'attRow 骨架仍在（SSOT comp-top 逐字）').toBeTruthy();
  dropFile('w1c2-gated.json');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(document.getElementById('attRow')!.style.display, '无能力：拖入不出 chip').toBe('none');
  expect(document.querySelector('input[type="file"]'), '无能力：隐藏 input 不挂').toBeNull();
});

test('④ 定时菜单固定三档 → 既有 schedule 出口（create 带 provider 设置与发送时间）；自定义档与空输入不派帧；成功清输入', async () => {
  const { container } = renderPane();

  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: '定时发送冒烟' } });

  // 开菜单（sbArrow → anchorToggle 的 class-即-状态）→ 点固定档「10 秒后发送」。
  fireEvent.click(document.getElementById('sbArrow')!);
  const mi = container.querySelector('#schedMenu .mi[data-sched="10 秒后发送"]') as HTMLButtonElement;
  fireEvent.click(mi);

  await waitFor(() => {
    expect(harness.createCalls.length, 'schedule 走既有 create 出口').toBe(1);
  });
  const call = harness.createCalls[0];
  expect(call.sessionId, 'create 带会话 id').toBe(SESSION_ID);
  expect(call.content, 'create 带当前输入').toBe('定时发送冒烟');
  const scheduledAt = new Date(call.scheduledFor).getTime();
  const now = Date.now();
  expect(scheduledAt, '发送时间 = now+10s（±3s 容差）').toBeGreaterThan(now + 7_000);
  expect(scheduledAt).toBeLessThan(now + 13_000);
  expect(call.options, 'provider 设置入 options（ChatInterface handleScheduleMessage 同款——model/effort/permissionMode 三件）').toEqual(
    expect.objectContaining({
      model: expect.any(String),
      effort: expect.any(String),
      permissionMode: expect.any(String),
    }),
  );
  await screen.findByText('定时发送冒烟', { selector: '.sup-c11-only .sched-msg' });
  await waitFor(() => {
    expect((document.getElementById('ta') as HTMLTextAreaElement).value, '成功后清输入').toBe('');
  });

  // 自定义档：无拾时器不派帧（申报事项）。
  fireEvent.click(document.getElementById('sbArrow')!);
  fireEvent.click(container.querySelector('#schedMenu .mi[data-sched="自定义时间"]')!);
  expect(harness.createCalls.length, '自定义档不派帧').toBe(1);
});

test('⑤ c11/c12 成立条件经 onComposerSup 上报（单写者通道的真值半边）：定时列表/附件/排队各自翻位', async () => {
  const reports: ComposerSupTruth[] = [];
  harness.scheduledList = [scheduledRow({ id: 'sched-c', content: '上报真值冒烟', status: 'pending' })];
  renderPane((truth) => reports.push(truth));

  // 定时列表加载完成 → scheduled:true（初始 false 报文之后）。
  await screen.findByText('上报真值冒烟', { selector: '.sup-c11-only .sched-msg' });
  await waitFor(() => {
    expect(reports.some((truth) => truth.scheduled), 'scheduled 翻真').toBe(true);
  });
  expect(reports.at(-1), '附件未拖入时 attachments 维持假').toMatchObject({ scheduled: true, attachments: false });

  // 排队（忙碌会话第二条）→ queued:true（先排队后拖附件：排队链在附件缺席时不走上传半边）。
  await sendViaComposer('第一条消息（起回合）');
  await queueViaComposer('第二条消息（排队）');
  await waitFor(() => {
    expect(reports.at(-1), 'queued 翻真').toMatchObject({ scheduled: true, queued: true, attachments: false });
  });

  // 拖入附件 → attachments:true（三项同真 = c11-withq 的产品成立条件）。
  // （W1-d 起真值载荷带追加位 picker（c02 选择器真值）；W1-e 小批③ 再追加 c16 三位
  // scrollBottom/loadAll/loadAllDone——本会话无上翻无浮层，恒 false。）
  dropFile('w1c2-truth.json');
  await screen.findByText('w1c2-truth.json');
  await waitFor(() => {
    expect(reports.at(-1), '三项同真（c11-scheduled-with-qcard 的成立格）').toEqual({
      scheduled: true,
      queued: true,
      attachments: true,
      picker: false,
      scrollBottom: false,
      loadAll: false,
      loadAllDone: false,
    });
  });

  const dismissBtn = schedCards('only')[0].querySelector('[data-sched-dismiss]') as HTMLButtonElement;
  fireEvent.click(dismissBtn);
  await waitFor(() => {
    expect(reports.at(-1)?.scheduled, '列表空后 scheduled 回假（c11 摘除）').toBe(false);
  });
  expect(reports.at(-1), 'queued/attachments 不受影响').toMatchObject({ queued: true, attachments: true });
});
