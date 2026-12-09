// src/m3x/tests/chatForkPickerWiring.test.tsx —— W1-d 二批（2026-12-10，fork/编辑并重发 +
// C02 选择器）的 jsdom 半边：SessionChatPane 产品模式消费逻辑层既有出口（api.forkSession、
// useChatComposerState 的 beginEditMessage、useChatProviderState 的 providerModelCatalog /
// setProvider / selectProviderModel），把三条既有语义钉进产品 DOM（chatCostWiring 同款组装面
// ——mock 只有基础设施，hook 全真）：
// ① fork 挂用户消息侧（MsgUser 的 [data-uact=fork]）：旧壳 ChatInterface handleForkFromMessage
//    同款——api.forkSession(source, {upToAnchorId}) → onNavigateSession(forkedSessionId)；
//    gate = supportsAnchoredForking（kimi 等整会话 fork 的 runtime 不出回调，钮保持 DOM 常驻）；
// ② 编辑并重发：beginEditMessage 回填输入 → 提交走 chat.edit-send（anchorId + replacesAnchorId
//    的既有帧语义）；gate = supportsMessageEditing；
// ③ C02 选择器：真实谓词 = 空会话且目录已加载而当前 provider 的 OPTIONS 为空（真值经
//    onComposerSup 的 picker 位上报，data-sup 计算归 supState.test）；选择链 = tab 浏览（不提交）
//    + 模型行提交（writeSelectedProvider + setProvider + selectProviderModel——旧壳
//    handleModelSelect 分支语义，ProviderSelectionEmptyState 同源）。
import '@/modules/i18n';

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { resetChatDrafts } from '@/shared/chatDrafts';
import { SessionProtectionProvider } from '@/shared/context/SessionProtectionContext';
import type { NormalizedMessage, Project, ProjectSession, ServerEvent } from '@/shared/types';
import { ProviderPicker } from '@/m3x/chat/ProviderPicker';

const harness = vi.hoisted(() => ({
  /** GET /messages 的页数据（每用例自设；空页 = 新会话无历史）。 */
  historyMessages: [] as NormalizedMessage[],
  /** api.forkSession 捕获的调用（fork 语义出口）。 */
  forkCalls: [] as Array<{ sessionId: string; upToAnchorId?: string }>,
  /** api.providers.setSessionActiveModel 捕获的调用（模型行提交链）。 */
  modelSelectCalls: [] as Array<{ provider: string; sessionId: string; model: string }>,
  /** useChatProviderState 目录加载的按 provider 应答：undefined = 失败（无目录条目）；[] = 成功
      且 OPTIONS 空（c02 谓词的「真实还没有模型」）；非空 = 成功带行。 */
  modelCatalog: {} as Record<string, Array<{ value: string; label: string }> | undefined>,
  /** 能力矩阵三位（fork/edit gate 用例翻位）。 */
  anchoredForking: true,
  messageEditing: true,
  /** WebSocketContext.sendMessage 捕获的帧 / subscribe 注册的监听器。 */
  sentFrames: [] as Array<Record<string, unknown>>,
  listeners: [] as Array<(event: ServerEvent) => void>,
}));

vi.mock('@/shared/api', () => {
  const emptyJsonFailure = () => Promise.resolve({ ok: false, json: async () => ({ success: false }) });
  return {
    api: {
      getFiles: emptyJsonFailure,
      runningSessions: emptyJsonFailure,
      forkSession: (sessionId: string, body: { upToAnchorId?: string }) => {
        harness.forkCalls.push({ sessionId, upToAnchorId: body?.upToAnchorId });
        return Promise.resolve({ ok: true, json: async () => ({ data: { sessionId: 'forked-1' } }) });
      },
      commands: { list: emptyJsonFailure, execute: emptyJsonFailure },
      assets: { uploadFiles: emptyJsonFailure },
      scheduledMessages: { list: emptyJsonFailure },
      user: {
        appendQueuedMessage: emptyJsonFailure,
        clearQueuedMessage: emptyJsonFailure,
        saveDraft: emptyJsonFailure,
        drafts: () => Promise.resolve({ ok: true, json: async () => ({ drafts: [] }) }),
      },
      providers: {
        sessionMessages: () =>
          Promise.resolve({
            ok: true,
            json: async () => ({
              data: { messages: harness.historyMessages, total: harness.historyMessages.length, hasMore: false },
            }),
          }),
        sessionTokenUsage: emptyJsonFailure,
        sessionActiveModel: emptyJsonFailure,
        setSessionActiveModel: (provider: string, sessionId: string, model: string) => {
          harness.modelSelectCalls.push({ provider, sessionId, model });
          return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
        },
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
                    supportsMessageEditing: harness.messageEditing,
                    supportsSessionForking: true,
                    supportsAnchoredForking: harness.anchoredForking,
                    supportsSteering: true,
                  },
                ],
              },
            }),
          }),
        models: (provider: string) => {
          const options = harness.modelCatalog[provider];
          if (options === undefined) return emptyJsonFailure();
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, data: { models: { OPTIONS: options, DEFAULT: options[0]?.value ?? '' } } }),
          });
        },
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

const SESSION_ID = 'session-w1d2';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: 'fork 与选择器接线' };

const historyUserRow = (): NormalizedMessage[] => [
  {
    id: 'm-1',
    kind: 'text',
    role: 'user',
    provider: 'claude',
    sessionId: SESSION_ID,
    content: '原始消息文本',
    timestamp: '2026-12-01T10:00:00.000Z',
    transcriptAnchorId: 'anchor-1',
  } as NormalizedMessage,
];

beforeEach(() => {
  harness.historyMessages = [];
  harness.forkCalls = [];
  harness.modelSelectCalls = [];
  harness.modelCatalog = {};
  harness.anchoredForking = true;
  harness.messageEditing = true;
  harness.sentFrames = [];
  harness.listeners = [];
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const renderPane = (channels?: {
  onNavigateSession?: (sessionId: string) => void
  onComposerSup?: (truth: { scheduled: boolean; queued: boolean; attachments: boolean; picker?: boolean }) => void
}) =>
  render(
    <SessionProtectionProvider>
      <SessionChatPane
        isActive
        selectedProject={project}
        selectedSession={session}
        sessionMissing={false}
        onBackToCanvas={() => {}}
        onShowCost={() => {}}
        onNavigateSession={channels?.onNavigateSession}
        onComposerSup={channels?.onComposerSup}
      />
    </SessionProtectionProvider>,
  );

const waitForRows = async () => {
  await waitFor(() => {
    expect(document.querySelector('#chatScroll .msg-user'), '历史行上屏').toBeTruthy();
  });
};

test('① fork：点用户行的 [data-uact=fork] → api.forkSession(source, {upToAnchorId}) → onNavigateSession(forkedSessionId)', async () => {
  harness.historyMessages = historyUserRow();
  const navigated: string[] = [];
  renderPane({ onNavigateSession: (id) => navigated.push(id) });
  await waitForRows();

  const forkBtn = document.querySelector('#chatScroll .msg-user [data-uact="fork"]') as HTMLButtonElement;
  expect(forkBtn, 'fork 钮在用户行（MsgUser 契约）').toBeTruthy();
  fireEvent.click(forkBtn);

  await waitFor(() => {
    expect(harness.forkCalls, 'fork 走既有 api.forkSession 出口').toEqual([
      { sessionId: SESSION_ID, upToAnchorId: 'anchor-1' },
    ]);
  });
  await waitFor(() => {
    expect(navigated, '成功后导航到 fork 出的新会话（App 的 nav.openNode 同位）').toEqual(['forked-1']);
  });
});

test('② fork gate：supportsAnchoredForking=false（整会话 fork 的 runtime）→ 钮保持 DOM 常驻但点击不派帧', async () => {
  harness.anchoredForking = false;
  harness.historyMessages = historyUserRow();
  renderPane();
  await waitForRows();

  const forkBtn = document.querySelector('#chatScroll .msg-user [data-uact="fork"]') as HTMLButtonElement;
  expect(forkBtn, '钮仍在（DOM 逐字——设计常驻）').toBeTruthy();
  fireEvent.click(forkBtn);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  expect(harness.forkCalls, '无锚定 fork 能力：不派 forkSession').toEqual([]);
});

test('③ 编辑并重发：点 [data-uact=resend] → 输入回填（beginEditMessage）→ 提交走 chat.edit-send（anchorId + replacesAnchorId）', async () => {
  harness.historyMessages = historyUserRow();
  renderPane();
  await waitForRows();

  const resendBtn = document.querySelector('#chatScroll .msg-user [data-uact="resend"]') as HTMLButtonElement;
  fireEvent.click(resendBtn);
  await waitFor(() => {
    expect((document.getElementById('ta') as HTMLTextAreaElement).value, '输入回填原文（beginEditMessage 既有出口）').toBe('原始消息文本');
  });

  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: '编辑后的重发文本' } });
  fireEvent.click(document.getElementById('sendBtn')!);

  await waitFor(() => {
    const editFrame = harness.sentFrames.find((frame) => frame.type === 'chat.edit-send') as
      | Record<string, unknown>
      | undefined;
    expect(editFrame, '提交走既有 chat.edit-send 帧（hook 的 editingAnchorId 语义）').toBeTruthy();
    expect(editFrame?.anchorId, '锚 = 被编辑行的 transcriptAnchorId').toBe('anchor-1');
    // （replacesAnchorId 不在 ws 帧——它在提交的本地回显行上（useChatComposerState L1040），
    //  帧只带 type + anchorId（L1062-1064），断言对齐帧的真实语义。）
  });
});

test('④ 编辑 gate：supportsMessageEditing=false → 点 resend 不回填输入（钮保持 DOM 常驻）', async () => {
  harness.messageEditing = false;
  harness.historyMessages = historyUserRow();
  renderPane();
  await waitForRows();

  const resendBtn = document.querySelector('#chatScroll .msg-user [data-uact="resend"]') as HTMLButtonElement;
  fireEvent.click(resendBtn);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  expect((document.getElementById('ta') as HTMLTextAreaElement).value, '无编辑能力：不回填').toBe('');
});

test('⑤ C02 真值：目录全失败（providerModelsLoading 落定 + OPTIONS 空）→ .sup-picker 在 chatScroll 渲染 + onComposerSup 的 picker 位翻真', async () => {
  harness.modelCatalog = {};
  const truths: Array<{ scheduled: boolean; queued: boolean; attachments: boolean; picker?: boolean }> = [];
  renderPane({ onComposerSup: (truth) => truths.push(truth) });

  // 选择器挂载（ChatPane 的 picker 槽在 .chat-scroll 之内、#transcript 之前——sup-01 L1542 同位）。
  await waitFor(() => {
    expect(document.querySelector('#chatScroll .sup-picker'), '空会话 + 空目录 → 选择器上屏').toBeTruthy();
  });
  await waitFor(() => {
    expect(truths.at(-1)?.picker, 'picker 位翻真（App → supStateFor c02 的单写者半边）').toBe(true);
  });

  // claude 目录空 → 模型行如实空（不回落演示三行——规则五②不显示假数据）。
  expect(document.querySelectorAll('.sup-picker .pk-models .mi').length, '目录空 = 行如实空').toBe(0);
});

test('⑥ C02 提交链：claude 目录空 OPTIONS（选择器上屏）、zcode 有真实模型 → tab 浏览换行表 → 模型行走 setSessionActiveModel（selectProviderModel 既有出口）', async () => {
  harness.modelCatalog = { claude: [], zcode: [{ value: 'glm-5.3', label: 'glm-5.3' }] };
  renderPane();

  // claude 的 OPTIONS 空 → 选择器上屏（谓词 = 目录已加载而当前 provider 无可用模型）。
  await waitFor(() => {
    expect(document.querySelector('#chatScroll .sup-picker'), 'claude 目录空 → 选择器上屏').toBeTruthy();
  });

  // 切 tab 到有模型的 provider（tab 浏览不提交——setSessionActiveModel 无调用），行表换真实
  // 目录；点击模型行 → 提交链（handleModelSelect 分支语义）。
  const tabs = Array.from(document.querySelectorAll('.sup-picker .pk-prov'));
  fireEvent.click(tabs.find((tab) => tab.textContent?.toLowerCase().includes('zcode'))!);
  const row = await waitFor(() => {
    const found = document.querySelector('.sup-picker .pk-models .mi');
    expect(found, 'zcode 目录的真实模型行上表').toBeTruthy();
    return found as HTMLButtonElement;
  });
  expect(row.textContent, '行文本 = 真实模型').toContain('glm-5.3');
  const callsBefore = harness.modelSelectCalls.length;
  fireEvent.click(row);
  await waitFor(() => {
    expect(harness.modelSelectCalls.length, '模型行走既有 setSessionActiveModel 出口').toBeGreaterThan(callsBefore);
  });
  expect(harness.modelSelectCalls.at(-1), '提交带行所属 provider + 会话 + 模型').toMatchObject({
    provider: 'zcode',
    model: 'glm-5.3',
  });
});

test('⑦ ProviderPicker 组件：缺省 = SSOT 演示形态（tab 首位亮、三行演示词表带 sub）；产品形状 = 真实表/选中态/提交回调', () => {
  // 缺省（固定装置形态——对账零变化的锚）。
  const demo = render(<ProviderPicker />);
  expect(demo.container.querySelectorAll('.pk-prov')[0].className).toContain('on');
  expect(demo.container.querySelectorAll('.pk-models .mi').length).toBe(3);
  expect(demo.container.querySelector('.pk-models .mi')!.className).toContain('sel');
  demo.unmount();

  // 产品形状：分 provider 真实表 + 选中态 + 提交回调带 (modelId, providerId)。
  const picks: Array<[string, string]> = [];
  const view = render(
    <ProviderPicker
      activeProvider="claude"
      modelsByProvider={[
        { provider: 'claude', models: [] },
        { provider: 'zcode', models: [{ id: 'glm-5.3', label: 'glm-5.3' }] },
      ]}
      selectedModel="glm-5.3"
      onPickModel={(modelId, providerId) => picks.push([modelId, providerId])}
    />,
  );
  expect(view.container.querySelectorAll('.pk-models .mi').length, 'claude 目录空 = 如实空').toBe(0);
  fireEvent.click(view.container.querySelectorAll('.pk-prov')[1]);
  const zcodeRow = view.container.querySelectorAll('.pk-models .mi')[0] as HTMLButtonElement;
  expect(zcodeRow.className, '选中态随 selectedModel 亮 .sel').toContain('sel');
  expect(zcodeRow.querySelector('.mi-sub'), '真实行无 sub（不显示假描述）').toBeNull();
  fireEvent.click(zcodeRow);
  expect(picks, '提交带模型与行所属 provider（旧壳 handleModelSelect 语义）').toEqual([['glm-5.3', 'zcode']]);
});
