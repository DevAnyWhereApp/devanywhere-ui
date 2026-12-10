// src/m3x/tests/chatRealSession.test.tsx —— 真实会话收发接线（批 7 = 批 6 评审 P2-1 补批）的
// jsdom 半边：SessionChatPane 在产品模式消费既有逻辑链（useSessionStore → useChatSessionState →
// useChatComposerState / useChatRealtimeHandlers，只读零改动），把真实会话消息经与演示模式
// 同一条渲染管线（ChatPane → Transcript → MsgUser/MsgAi → Md）出行；发送链走
// useChatComposerState 的既有 handleSubmit（chat.send 帧 + 本地回显行）；收链经
// useChatRealtimeHandlers 把 ws 增量帧送进同一条渲染管线；404/未就绪维持 dcf2bb5 空壳行为。
// 判据对应 reachability C01 升级后的「自建会话 → 发一条消息 → 行出现」（E2E 半边）与子计划
// 任务 9 Step 7 的行渲染断言。mock 只有基础设施（api 端点、WebSocket 上下文）——逻辑层 hook
// 与展示组件全真。
// W1-a（Chat 产品接线批）追加 ⑤–⑨：待批权限 → 权限卡（comp-top）、AskUserQuestion →
// QuestionPanel、MCP elicitation → ElicitationPanel 的接线组件测试——待答状态经
// useChatRealtimeHandlers 的真实收链帧驱动（permission_request），决策走
// useChatComposerState 的既有 handlePermissionDecision 应答帧。elicitation 的真实触发链
// 在本环境不可产生（无 MCP 服务器配置，BLOCKED）——⑧按简报口径以「面板渲染成立条件」
// 的组件级用例替代（requestedSchema → 字段映射 + 提交/拒绝应答帧）。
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
  onInteractivePending: (pending: { question: boolean; elicitation: boolean }) => void;
  onSessionHasMessages: (has: boolean) => void;
  onComposerSup: (truth: { scheduled: boolean; queued: boolean; attachments: boolean }) => void;
  onTranscriptSup: (truth: { subagent: boolean; reasoning: boolean; memoryCitations: boolean; compaction: boolean; taskNotification: boolean }) => void;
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
        onInteractivePending={overrides?.onInteractivePending}
        onSessionHasMessages={overrides?.onSessionHasMessages}
        onComposerSup={overrides?.onComposerSup}
        onTranscriptSup={overrides?.onTranscriptSup}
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

// ---------------- W1-a 接线：待批权限与问答（真实待答状态 → 产品界面） ----------------

/** 派发一条 permission_request 帧（服务端 claude runtime 的同形事件；useChatRealtimeHandlers
    收链 → useChatProviderState 的 pendingPermissionRequests → W1-a 接线的三路呈现）。 */
const pushPermissionRequest = (request: { requestId: string; toolName: string; input?: unknown }) => {
  act(() => {
    const frame = {
      id: `perm-${request.requestId}`,
      kind: 'permission_request',
      requestId: request.requestId,
      toolName: request.toolName,
      input: request.input,
      sessionId: SESSION_ID,
      seq: harness.listeners.length + 100,
    } as unknown as ServerEvent;
    for (const listener of harness.listeners) listener(frame);
  });
};

const permissionResponseFrames = () =>
  harness.sentFrames.filter((frame) => frame.type === 'chat.permission-response');

test('⑤ 待批权限 → 权限卡：permission_request 帧 → #permPending 在 comp-top 可见 → Allow once → chat.permission-response（allow）→ 卡撤', async () => {
  const { container } = renderPane();

  await vi.waitFor(() => {
    expect(harness.listeners.length, '收链在场').toBeGreaterThan(0);
  });
  pushPermissionRequest({ requestId: 'perm-1', toolName: 'Bash', input: { command: 'npm run build' } });

  const card = await screen.findByText('Bash 请求权限');
  expect(card.closest('#permPending'), '权限卡挂 SSOT 的 #permPending 契约位').toBeTruthy();
  expect(card.closest('#permPending')!.closest('#compTop'), '权限卡在 comp-top 槽内（Composer 的 compTop）').toBeTruthy();
  expect(container.querySelector('#permInput')?.textContent, '工具输入可展开查看（真实 input）').toContain('npm run build');

  fireEvent.click(screen.getByRole('button', { name: 'Allow once' }));
  await vi.waitFor(() => {
    const frames = permissionResponseFrames();
    expect(frames.some((f) => f.requestId === 'perm-1' && f.allow === true), 'Allow once 走既有应答帧').toBe(true);
  });
  expect(screen.queryByText('Bash 请求权限'), '应答后待答清队、权限卡撤除').toBeNull();
});

test('⑥ Deny / Allow & remember：deny 带 userDeniedTool 文案；remember 写设置 + rememberEntry 应答', async () => {
  const undo = renderPane();

  await vi.waitFor(() => expect(harness.listeners.length).toBeGreaterThan(0));
  pushPermissionRequest({ requestId: 'perm-deny', toolName: 'Bash', input: { command: 'rm -rf /' } });
  await screen.findByText('Bash 请求权限');
  fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
  await vi.waitFor(() => {
    expect(permissionResponseFrames().some((f) => f.requestId === 'perm-deny' && f.allow === false)).toBe(true);
  });

  undo.unmount();
  cleanup();
  harness.sentFrames = [];
  const redo = renderPane();
  await vi.waitFor(() => expect(harness.listeners.length).toBeGreaterThan(0));
  pushPermissionRequest({ requestId: 'perm-remember', toolName: 'Bash', input: { command: 'npm run test' } });
  await screen.findByText('Bash 请求权限');
  fireEvent.click(screen.getByRole('button', { name: 'Allow & remember' }));
  await vi.waitFor(() => {
    const frames = permissionResponseFrames();
    expect(
      frames.some((f) => f.requestId === 'perm-remember' && f.allow === true && f.rememberEntry === 'Bash(npm:*)'),
      'remember 带 buildClaudeToolPermissionEntry 的规则串',
    ).toBe(true);
  });
  const mirror = JSON.parse(localStorage.getItem('user-preferences') ?? '{}') as {
    claudePermissions?: { allowedTools?: string[] };
  };
  expect(
    mirror.claudePermissions?.allowedTools,
    'remember 先把规则写入 Claude 设置（grantClaudeToolPermission 既有链；user-preferences 镜像）',
  ).toContain('Bash(npm:*)');
  redo.unmount();
});

test('⑦ AskUserQuestion → QuestionPanel：选项单选 → 提交 → answers 进 updatedInput（原 input 保留）', async () => {
  renderPane();

  await vi.waitFor(() => expect(harness.listeners.length).toBeGreaterThan(0));
  pushPermissionRequest({
    requestId: 'q-1',
    toolName: 'AskUserQuestion',
    input: {
      questions: [
        { question: '验证抖动修复，你想用哪种方式？', options: [{ label: '录屏对比' }, { label: '性能采样' }] },
      ],
    },
  });

  const panel = await screen.findByRole('region', { name: 'Claude 需要你的选择' });
  expect(panel.closest('.sup-qpanel-question'), '问题面板挂补稿的 .sup-qpanel-question 载体').toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: /性能采样/ }));
  fireEvent.click(screen.getByRole('button', { name: '提交' }));

  await vi.waitFor(() => {
    const frames = permissionResponseFrames();
    expect(
      frames.some(
        (f) =>
          f.requestId === 'q-1'
          && f.allow === true
          && (f.updatedInput as { answers?: Record<string, string> })?.answers?.['验证抖动修复，你想用哪种方式？']
            === '性能采样',
      ),
      '提交走既有应答帧：allow + updatedInput.answers',
    ).toBe(true);
  });
  expect(screen.queryByRole('region', { name: 'Claude 需要你的选择' }), '应答后面板撤除').toBeNull();
});

test('⑧ McpElicitation → ElicitationPanel：requestedSchema 映射出 text/choice/boolean 字段（面板渲染成立条件）；提交 → { content }；拒绝 → allow:false', async () => {
  renderPane();

  await vi.waitFor(() => expect(harness.listeners.length).toBeGreaterThan(0));
  pushPermissionRequest({
    requestId: 'el-1',
    toolName: 'McpElicitation',
    input: {
      serverName: 'github-mcp',
      message: '连接仓库前，需要你确认组织与访问范围。',
      requestedSchema: {
        properties: {
          org: { type: 'string', title: '组织' },
          scope: { type: 'string', title: '访问范围', enum: ['只读', '读写'] },
          issueWrite: { type: 'boolean', title: '同时启用 issue 写入' },
        },
        required: ['org'],
      },
    },
  });

  const panel = await screen.findByRole('region', { name: 'MCP 服务器请求输入' });
  expect(panel.closest('.sup-qpanel-elicitation'), '问卷面板挂补稿的 .sup-qpanel-elicitation 载体').toBeTruthy();
  expect(screen.getByLabelText('组织'), 'text 字段入表').toBeTruthy();
  expect(screen.getAllByRole('button', { name: '只读' }).length, 'choice 字段入表（enum 值）').toBeGreaterThan(0);
  expect(screen.getByRole('switch', { name: '同时启用 issue 写入' }), 'boolean 字段入表').toBeTruthy();

  fireEvent.input(screen.getByLabelText('组织'), { target: { value: 'devanywhere' } });
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  await vi.waitFor(() => {
    const frames = permissionResponseFrames();
    expect(
      frames.some(
        (f) =>
          f.requestId === 'el-1'
          && f.allow === true
          && (f.updatedInput as { content?: Record<string, unknown> })?.content?.org === 'devanywhere'
          && (f.updatedInput as { content?: Record<string, unknown> })?.content?.issueWrite === false,
      ),
      '提交走既有应答帧：allow + updatedInput.content（按 key 收集）',
    ).toBe(true);
  });

  // 拒绝语义：再挂一条待答，头部 ✕（qp-head 的 aria-label=拒绝，区别于 footer 的「拒绝」文字钮）→ allow:false
  pushPermissionRequest({ requestId: 'el-2', toolName: 'McpElicitation', input: { serverName: 'github-mcp', message: '再次请求' } });
  const rePanel = await screen.findByRole('region', { name: 'MCP 服务器请求输入' });
  fireEvent.click(rePanel.querySelector('.qp-head button[aria-label="拒绝"]')!);
  await vi.waitFor(() => {
    expect(permissionResponseFrames().some((f) => f.requestId === 'el-2' && f.allow === false)).toBe(true);
  });
});

// ---------------- W1-b 接线：真实工具行 → 变体注册表工具卡（转录内，可展开） ----------------

test('⑩ 真实工具调用 → 注册表工具卡：ws tool_use/tool_result 帧 → #transcript 的 .toolcard（此前什么都不渲染）→ 点按展开', async () => {
  const { container } = renderPane();

  await vi.waitFor(() => {
    expect(harness.listeners.length, '收链在场').toBeGreaterThan(0);
  });

  // 真实链形状：tool_use 帧（toolInput 为对象——useChatMessages 落库时转 JSON 串）+
  // 同 toolId 的 tool_result 帧（收链折叠成 toolResult）。Read = one-line 变体。
  act(() => {
    const toolUse = {
      id: 'rt-tool-1',
      kind: 'tool_use',
      role: 'assistant',
      provider: 'claude',
      sessionId: SESSION_ID,
      toolId: 'toolu-w1b-1',
      toolName: 'Read',
      toolInput: { file_path: 'package.json' },
      timestamp: '2026-12-07T10:02:00.000Z',
      seq: harness.listeners.length + 200,
    } as unknown as ServerEvent;
    const toolResult = {
      id: 'rt-tool-1r',
      kind: 'tool_result',
      role: 'assistant',
      provider: 'claude',
      sessionId: SESSION_ID,
      toolId: 'toolu-w1b-1',
      content: '读取完成 · 12 行',
      isError: false,
      timestamp: '2026-12-07T10:02:01.000Z',
      seq: harness.listeners.length + 201,
    } as unknown as ServerEvent;
    for (const listener of harness.listeners) listener(toolUse);
    for (const listener of harness.listeners) listener(toolResult);
  });

  const card = await vi.waitFor(() => {
    const el = container.querySelector('#transcript .msg-ai .toolcard');
    expect(el, '真实工具行应经注册表在转录出卡（W1-b 前该行什么都不渲染）').toBeTruthy();
    return el as HTMLElement;
  });
  expect(card.querySelector('.tc-name')?.textContent, '卡名走注册表统一名').toBe('Read');
  expect(card.querySelector('.tc-sub')?.textContent).toContain('package.json');
  expect(card.querySelector('.tc-out')?.textContent).toBe('读取完成 · 12 行');

  // 可展开（l0.chat.tool-open 的 DOM 契约同款：tc-head 点按 → .open）
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  expect(card.classList.contains('open'), '点按 tc-head 后卡展开').toBeTruthy();
});

test('⑨ ExitPlanMode 待答不入产品卡（转录内 PlanDisplay 的呈现域，W1-b）；c10 上报随待答翻转、卸载复位', async () => {
  const onInteractivePending = vi.fn();
  const { unmount } = renderPane({ onInteractivePending });

  await vi.waitFor(() => expect(harness.listeners.length).toBeGreaterThan(0));
  pushPermissionRequest({ requestId: 'plan-1', toolName: 'ExitPlanMode', input: { plan: '第 1 步…' } });
  expect(screen.queryByText('ExitPlanMode 请求权限'), 'ExitPlanMode 不渲染权限卡').toBeNull();

  pushPermissionRequest({ requestId: 'q-report', toolName: 'AskUserQuestion', input: { questions: [] } });
  await vi.waitFor(() => {
    expect(
      onInteractivePending.mock.calls.some((call) => call[0].question === true && call[0].elicitation === false),
      '待答出现 → 上报 {question:true}',
    ).toBe(true);
  });

  unmount();
  expect(
    onInteractivePending.mock.calls.some((call) => call[0].question === false && call[0].elicitation === false),
    '卸载回执假值（App 状态复位，防残留串会话）',
  ).toBe(true);
});

// —— W1-e 小批①（转录行类补稿进产品 2026-12-10）——
// 五个转录行态的行族接线（历史行与活跃流同一管线）：子代理容器行 → SubagentCard（C05）、
// 思考行/伴随推理 → ReasoningCard（C06）、记忆引用 → mc-wrap 脚注（C07）、压缩分隔行 →
// cmp-block（C08）、任务通知行 → tn-row（C09）；成立条件经 onTranscriptSup 上报（App 透传
// supStateFor 第 10 参的单写者通道——jsdom 半边钉回调真值，data-sup 计算归 supState.test）。
// 消息形状照服务端归一（claude-sessions.provider 的行语义），经 normalizedToChatMessages
// 真转换进渲染管线——mock 只有基础设施，转换与渲染全真。

test('⑩ W1-e C05：子代理容器行 → .toolcard.tc-subagent 产品卡（锚点字段语义：回退型/昵称/徽标/时间线/截断提示），transcript.subagent 上报', async () => {
  harness.historyMessages = [
    textMessage('m-0', 'user', '派子代理检查 diff 行号'),
    {
      id: 'm-1',
      kind: 'tool_use',
      role: 'assistant',
      provider: 'claude',
      sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:01:00.000Z',
      toolName: 'Task',
      toolId: 'tool-sa-1',
      toolInput: JSON.stringify({ description: '检查 diff 行号映射', prompt: '把 calculateDiff 的行号语义梳理出来' }),
      toolResult: { content: '梳理完成：calculateDiff 在空新行边界上与行号一致', isError: false },
      subagent: { id: 'agent-1', type: 'Explore', name: 'codex-worker', status: 'completed', model: 'claude-sonnet-4-5', activityCount: 4 },
      subagentTools: [
        { kind: 'thinking', content: '先读 calculateDiff 的边界条件。' },
        { kind: 'tool', toolId: 'sa-t1', toolName: 'Grep', toolInput: 'StreamingMarkdown', toolResult: { content: 'StreamingMarkdown.tsx:42', isError: false } },
        { kind: 'text', content: '确认 settled 段经 memo 锁定。' },
      ],
    } as unknown as NormalizedMessage,
  ];
  const onTranscriptSup = vi.fn();
  const { container } = renderPane({ onTranscriptSup });

  const card = (await screen.findByText('Explore')).closest('.toolcard') as HTMLElement;
  expect(card.classList.contains('tc-subagent'), '容器行走 C05 产品卡').toBeTruthy();
  expect(card.querySelector('.tc-name')?.textContent).toBe('Explore');
  expect(card.querySelector('.tc-sub')?.textContent, 'tc-sub = / 描述（补稿同款前导空格）').toBe(' / 检查 diff 行号映射');
  expect(card.querySelector('.prov-chip.sa-nick')?.textContent, 'name ≠ type → 昵称胶囊').toBe('codex-worker');
  expect(card.querySelector('.tc-badge')?.textContent, 'completed 徽标 = 工具次数').toContain('1 次工具');
  expect(card.classList.contains('open'), '折叠态默认闭合（class-即-状态）').toBeFalsy();

  // 展开态（补稿 c05-subagent-open 的结构）：点按 → meta/任务/时间线/截断提示/结果。
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  expect(card.classList.contains('open'), '点按展开').toBeTruthy();
  expect(card.querySelector('.sa-meta .prov-chip')?.textContent).toBe('claude-sonnet-4-5');
  expect(card.querySelector('.sa-prompt')?.textContent).toBe('把 calculateDiff 的行号语义梳理出来');
  const timeline = card.querySelector('.sa-timeline') as HTMLElement;
  expect(timeline.querySelectorAll('.sa-note.thinking'), 'thinking 旁白行').toHaveLength(1);
  expect(timeline.querySelectorAll('.sa-note:not(.thinking)'), 'text 旁白行').toHaveLength(1);
  expect(timeline.querySelector('.toolcard .tc-name')?.textContent, '时间线工具条目经 ToolCard 注册表路径').toBe('Grep');
  expect(card.querySelector('.sa-trunc')?.textContent, 'activityCount − 收到条数 = 未传条数').toBe('另有 1 条更早步骤未包含');
  const resultBox = card.querySelector('.sa-box:last-child .md') as HTMLElement;
  expect(resultBox.textContent).toContain('calculateDiff 在空新行边界上与行号一致');

  await vi.waitFor(() => {
    expect(
      onTranscriptSup.mock.calls.some((call) => call[0].subagent === true),
      '成立条件上报 subagent 位',
    ).toBe(true);
  });
});

test('⑪ W1-e C06：思考行 → .tc-reason 折叠卡（markdown 正文 + 复制钮，点按展开）；transcript.reasoning 上报', async () => {
  // 路径 B（message.reasoning 伴随推理）不经本用例：转换层 normalizedToChatMessages 不携带
  // reasoning 字段（现管线不可产生——supState.ts 头注「W1-e 小批①」段，缺口申报报告）。
  harness.historyMessages = [
    textMessage('m-0', 'user', '为什么切主题会闪旧高亮？'),
    {
      id: 'm-1', kind: 'thinking', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:01:00.000Z', content: '先核对两条路径：`Markdown.tsx` 在 useEffect 里写主题。',
    } as NormalizedMessage,
    textMessage('m-2', 'assistant', '根因是旧版语法主题把色值写死了。'),
  ];
  const onTranscriptSup = vi.fn();
  const { container } = renderPane({ onTranscriptSup });

  const thinkingCard = await vi.waitFor(() => {
    const found = container.querySelector('.toolcard.tc-reason');
    expect(found, '思考行走 C06 产品卡').toBeTruthy();
    return found as HTMLElement;
  });
  expect(thinkingCard.querySelector('.rs-title')?.textContent, '秒数未知 → 锚点 duration=undefined 分支的中文呈现').toBe('思考了片刻');
  expect(thinkingCard.classList.contains('open'), '折叠态（锚点流式结束后自动收起的稳态）').toBeFalsy();
  expect(thinkingCard.querySelector('.rs-body .md'), '正文走 markdown（路径 A）').toBeTruthy();
  expect(thinkingCard.querySelectorAll('.rs-actions .icon-btn'), '展开态带复制钮（补稿契约件）').toHaveLength(2);
  // 点按展开正文（class-即-状态——ToolCard/DemoToolCard 同款）。
  fireEvent.click(thinkingCard.querySelector('.tc-head') as HTMLElement);
  expect(thinkingCard.classList.contains('open')).toBeTruthy();
  expect(container.querySelector('.rs-body .md')?.textContent).toContain('Markdown.tsx');

  await vi.waitFor(() => {
    expect(onTranscriptSup.mock.calls.some((call) => call[0].reasoning === true), '成立条件上报 reasoning 位').toBe(true);
  });
});

test('⑫ W1-e C07：助手行带 memoryCitations → .mc-wrap 脚注（点按展开清单），transcript.memoryCitations 上报', async () => {
  harness.historyMessages = [
    textMessage('m-0', 'user', '结合记忆里的部署约束'),
    {
      id: 'm-1', kind: 'text', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:02:00.000Z', content: '直接复用已签名缓存，跳过旧镜像重建。',
      memoryCitations: [
        { source: 'MEMORY.md:137-142', note: '复用已验证的容器预置参数' },
        { source: 'notes/deploy.md:4-9' },
      ],
    } as NormalizedMessage,
  ];
  const onTranscriptSup = vi.fn();
  const { container } = renderPane({ onTranscriptSup });

  const wrap = (await screen.findByText('引用了 2 条记忆')).closest('.mc-wrap') as HTMLElement;
  expect(wrap.querySelector('.mc-trigger')?.getAttribute('aria-expanded'), '折叠态（锚点 useState(false) 语义）').toBe('false');
  expect(wrap.querySelector('.mc-list'), '折叠态无清单').toBeNull();
  fireEvent.click(wrap.querySelector('.mc-trigger') as HTMLElement);
  const list = wrap.querySelector('.mc-list') as HTMLElement;
  expect(wrap.classList.contains('open')).toBeTruthy();
  expect(wrap.querySelector('.mc-trigger')?.getAttribute('aria-expanded')).toBe('true');
  expect(list.querySelectorAll('.mc-item')).toHaveLength(2);
  expect(list.querySelector('.mc-src')?.textContent).toBe('MEMORY.md:137-142');
  expect(list.querySelector('.mc-note')?.textContent).toBe('复用已验证的容器预置参数');
  const aiBody = wrap.closest('.ai-body') as HTMLElement;
  expect(aiBody.querySelector('.msg-actions'), '脚注在 .msg-actions 之前（锚点挂位）').toBeTruthy();

  await vi.waitFor(() => {
    expect(onTranscriptSup.mock.calls.some((call) => call[0].memoryCitations === true), '成立条件上报 memoryCitations 位').toBe(true);
  });
});

test('⑬ W1-e C08：压缩分隔行（compact 三态字段）→ .cmp-block（role/aria 按 phase、胶囊文案透传、summary 走 details+Md），transcript.compaction 上报', async () => {
  // 三次压缩事件的时序（done 早 / failed 中 / running 现行——都是真实会话可产生的序列；
  // useChatMessages 的 supersedes 归并只折叠「running 或空 content 行的正后方」——三次事件
  // 各有 content，行各自保留，与服务的归并语义一致）。摘要走真实形状：CLI 的 isCompactSummary
  // 行（服务端 kind:'text' + isCompactSummary）由转换层折叠进正前方的边界行。
  harness.historyMessages = [
    textMessage('m-0', 'user', '先压缩上下文再继续'),
    {
      id: 'm-1', kind: 'text', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:03:00.000Z',
      content: 'Compacted · manual · 335k → 10k tokens · 2m 22s',
      compact: { phase: 'done', trigger: 'manual', preTokens: 335000, postTokens: 10000, durationMs: 142000 },
    } as NormalizedMessage,
    {
      id: 'm-1s', kind: 'text', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:03:01.000Z', isCompactSummary: true,
      content: '已保留当前分支的修改上下文与未完成测试项。',
    } as NormalizedMessage,
    {
      id: 'm-2', kind: 'text', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:04:00.000Z', content: 'Compaction failed: context still over limit',
      compact: { phase: 'failed', error: 'context still over limit' },
    } as NormalizedMessage,
    {
      id: 'm-3', kind: 'text', role: 'assistant', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:05:00.000Z', content: 'Compacting conversation…',
      compact: { phase: 'running' },
    } as NormalizedMessage,
  ];
  const onTranscriptSup = vi.fn();
  const { container } = renderPane({ onTranscriptSup });

  const rows = await vi.waitFor(() => {
    const found = container.querySelectorAll('.cmp-block');
    expect(found.length, '三条压缩分隔行').toBe(3);
    return Array.from(found) as HTMLElement[];
  });
  const doneRow = rows[0];
  expect(doneRow.getAttribute('role'), 'done → role=separator（aria-label 必带）').toBe('separator');
  expect(doneRow.getAttribute('aria-label')).toBe('上下文压缩记录');
  expect(doneRow.querySelector('.cmp-pill')?.className, 'done 中性（无相位类）').not.toContain('running');
  expect(doneRow.querySelector('.cmp-txt')?.textContent, '胶囊文案 = 服务端 content 透传（不显示假数据）').toBe('Compacted · manual · 335k → 10k tokens · 2m 22s');
  expect(doneRow.querySelector('.cmp-details summary')?.textContent).toContain('完整摘要');
  fireEvent.click(doneRow.querySelector('.cmp-summary') as HTMLElement);
  expect(doneRow.querySelector('.cmp-summary-body .md')?.textContent, '摘要走 Md 真实管线').toContain('已保留当前分支的修改上下文');
  expect(rows[1].getAttribute('role')).toBe('status');
  expect(rows[1].querySelector('.cmp-pill')?.className, 'failed 高对比').toContain('failed');
  expect(rows[2].getAttribute('role'), 'running → role=status + aria-live=polite').toBe('status');
  expect(rows[2].getAttribute('aria-live')).toBe('polite');
  expect(rows[2].querySelector('.cmp-pill')?.className).toContain('running');

  await vi.waitFor(() => {
    expect(onTranscriptSup.mock.calls.some((call) => call[0].compaction === true), '成立条件上报 compaction 位').toBe(true);
  });
});

test('⑭ W1-e C09：任务通知行（task-notification XML 真解析）→ .tn-row 绿/琥珀两态 + 伴随结果行，transcript.taskNotification 上报', async () => {
  harness.historyMessages = [
    textMessage('m-0', 'user', '把扫描丢后台跑'),
    {
      id: 'm-1', kind: 'text', role: 'user', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:06:00.000Z',
      content: '<task-notification><status>completed</status><summary>后台扫描已完成</summary><result>23 项直接通过，仅 compactionRows.test.ts 需核对。</result></task-notification>',
    } as NormalizedMessage,
    {
      id: 'm-2', kind: 'text', role: 'user', provider: 'claude', sessionId: SESSION_ID,
      timestamp: '2026-12-01T10:07:00.000Z',
      content: '<task-notification><status>stopped</status><summary>基准采集进程已自动终止</summary></task-notification>',
    } as NormalizedMessage,
  ];
  const onTranscriptSup = vi.fn();
  const { container } = renderPane({ onTranscriptSup });

  const rows = await vi.waitFor(() => {
    const found = container.querySelectorAll('.tn-row');
    expect(found.length, '两条通知行').toBe(2);
    return Array.from(found) as HTMLElement[];
  });
  expect(rows[0].classList.contains('ok'), 'completed → 绿态').toBeTruthy();
  expect(rows[0].querySelector('.tn-tag')?.textContent).toBe('已完成');
  expect(rows[0].querySelector('.tn-text')?.textContent).toBe('后台扫描已完成');
  expect(rows[0].getAttribute('role')).toBe('status');
  expect(rows[1].classList.contains('warn'), '非 completed → 琥珀态（failed 同态归并——锚点语义）').toBeTruthy();
  expect(rows[1].querySelector('.tn-tag')?.textContent).toBe('已中止');
  // <result> 的伴随助手结果行（useChatMessages 的既有追加）在同一管线里照常出行。
  await screen.findByText('23 项直接通过，仅 compactionRows.test.ts 需核对。');

  await vi.waitFor(() => {
    expect(onTranscriptSup.mock.calls.some((call) => call[0].taskNotification === true), '成立条件上报 taskNotification 位').toBe(true);
  });
});
