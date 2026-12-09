// src/m3x/tests/chatCostWiring.test.tsx —— W1-d 一批（2026-12-10，用量胶囊 / /cost 真实数据 /
// 斜杠菜单真实命令表）的 jsdom 半边：SessionChatPane 产品模式消费逻辑层既有出口
// （useChatSessionState 的 tokenBudget、useChatComposerState 的 showCostModal /
// filteredCommands / handleCommandSelect），把三条既有语义钉进产品 DOM（chatSupWiring 同款
// 组装面——mock 只有基础设施，hook 全真）：
// ① costRowsFromData 换算（议程⑰ 预裁①）：输入/输出/上下文窗口三行真值、缓存命中与费用合计
//    恒「—」（服务端 /cost 不产出，扩服务端归第 9 期）、无数据全「—」不显示演示值（规则五②）、
//    上下文窗口行带旧壳 CostContent 同款 total>used 守卫；
// ② TokenChip 真实值：无数据「—」（不显示 12.4k 演示），token_budget 帧（useChatRealtimeHandlers
//    既有收链）后 K/M 格式化（TokenUsageSummary 同语义）；
// ③ TokenChip 点击 → openCost 双通道（onShowCost 开 #dlgCost + showCostModal 执行链）→
//    builtin /cost 结果经 commandModalPayload → onCostData 上报（App 喂 CostDialog rows 的
//    单写者通道真值半边；data-sup 的 rows 渲染半边归 CostDialog/costRows 单测与 reachability）；
// ④ 斜杠菜单真实命令表（api.commands.list 的 builtIn/custom → filteredCommands → 菜单词表）：
//    SSOT 演示词表只在固定装置缺省，产品不出假命令；/cost 项带 data-cost 语义键走 openCost，
//    其余命令走既有执行链 handleCommandSelect（旧壳 CommandMenu 同款）。
import '@/modules/i18n';

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { resetChatDrafts } from '@/shared/chatDrafts';
import { SessionProtectionProvider } from '@/shared/context/SessionProtectionContext';
import type { CostCommandData, Project, ProjectSession, ServerEvent } from '@/shared/types';
import { costRowsFromData } from '@/m3x/chat/costRows';

const harness = vi.hoisted(() => ({
  /** GET /messages 的页数据（每用例自设；空页 = 新会话无历史）。 */
  historyMessages: [] as unknown[],
  /** GET /api/commands 的命令表（useSlashCommands.fetchCommands 的数据源）。 */
  commandTable: { builtIn: [] as Array<Record<string, unknown>>, custom: [] as Array<Record<string, unknown>> },
  /** api.commands.execute 捕获的调用与预置应答（builtin 结果驱动 commandModalPayload）。 */
  executeCalls: [] as Array<Record<string, unknown>>,
  executeResult: {} as Record<string, unknown>,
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
      commands: {
        list: () => Promise.resolve({ ok: true, json: async () => harness.commandTable }),
        execute: (body: Record<string, unknown>) => {
          harness.executeCalls.push(body);
          return Promise.resolve({ ok: true, json: async () => harness.executeResult });
        },
      },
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

const SESSION_ID = 'session-w1d';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: 'cost 接线' };

const COST_RESULT: Record<string, unknown> = {
  type: 'builtin',
  action: 'cost',
  data: {
    tokenUsage: { used: 12_345, total: 200_000 },
    tokenBreakdown: { input: 8_000, output: 4_345 },
    provider: 'claude',
    model: 'claude-sonnet-4-5',
  } satisfies CostCommandData,
};

beforeEach(() => {
  harness.historyMessages = [];
  harness.commandTable = { builtIn: [], custom: [] };
  harness.executeCalls = [];
  harness.executeResult = {};
  harness.sentFrames = [];
  harness.listeners = [];
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const renderPane = (channels?: {
  onShowCost?: () => void
  onCostData?: (data: CostCommandData | null) => void
}) =>
  render(
    <SessionProtectionProvider>
      <SessionChatPane
        isActive
        selectedProject={project}
        selectedSession={session}
        sessionMissing={false}
        onBackToCanvas={() => {}}
        onShowCost={channels?.onShowCost ?? (() => {})}
        onCostData={channels?.onCostData}
      />
    </SessionProtectionProvider>,
  );

const tokenChip = (): HTMLButtonElement => document.getElementById('tokenChip') as HTMLButtonElement;

// —— ① 换算纯函数（costRows.ts）——

test('① costRowsFromData：三行真值 + 缓存命中/费用合计恒「—」；无数据全「—」；窗口行 total>used 守卫（议程⑰）', () => {
  // 无数据（payload 清空/卸载回执 null 后的常驻形态）：五行全「—」，不回落 SSOT 演示值。
  const emptyRows = costRowsFromData(null);
  expect(emptyRows.map((row) => row.value), '无数据显示「—」不显示假数（规则五②）').toEqual([
    '—',
    '—',
    '—',
    '—',
    '—',
  ]);
  expect(emptyRows[4].highlight, '费用行保持强调形态（SSOT 末行 b.mono 内联）').toBe(true);

  // 真值：输入/输出 toLocaleString（旧壳 CostContent 的 formatNumber 同语义）、上下文窗口
  // total > used 时出真值、缓存命中与费用合计恒「—」（服务端 /cost 不产出，议程⑰ ②）。
  const rows = costRowsFromData({ tokenUsage: { used: 12_345, total: 200_000 }, tokenBreakdown: { input: 8_000, output: 4_345 } });
  expect(rows.map((row) => row.label), '五行 DOM 定长：标签逐字（SSOT L1719–1723，只换文本）').toEqual([
    '输入 tokens',
    '输出 tokens',
    '缓存命中',
    '上下文窗口',
    '费用合计',
  ]);
  expect(rows[0].value).toBe('8,000');
  expect(rows[1].value).toBe('4,345');
  expect(rows[2].value).toBe('—');
  expect(rows[3].value, 'total > used → 上下文窗口真值').toBe('200,000');
  expect(rows[4]).toEqual({ label: '费用合计', value: '—', highlight: true });

  // total <= used 的读数矛盾格（旧壳 CostContent 同款守卫：「used 404,009 / window 160,000」
  // 比没有更糟）→ 窗口行「—」。
  const guarded = costRowsFromData({ tokenUsage: { used: 404_009, total: 160_000 }, tokenBreakdown: { input: 400_000, output: 4_009 } });
  expect(guarded[3].value).toBe('—');
});

// —— ② TokenChip 真实值（无数据「—」/ token_budget 帧后 K 格式化）——

test('② 用量胶囊真实值：无数据「—」不显示 12.4k 演示；token_budget 帧 → TokenUsageSummary 同语义 K 格式化', async () => {
  renderPane();

  // 静息（无 tokenBudget）：真实「—」，不是组件缺省的演示值 12.4k（规则五②）。
  expect(tokenChip().textContent, '无数据显示「—」').toBe('—');
  expect(tokenChip().title, 'title 同步真实值（SSOT L1315 契约槽位）').toBe('已用量 — · 点击打开 /cost');

  // useChatRealtimeHandlers 既有收链的 token_budget 帧（claude buildTokenBudget 同形状：
  // used/total/breakdown）→ K 格式化（12345 → 12K，阈值 9,950 与旧壳 TokenUsageSummary 逐字
  // 同语义）。派帧前先等挂载异步链（历史加载响应的 setTokenBudget(slot ?? null) 复位）落定，
  // 防止复位竞态吞掉帧后的读数。
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  const budgetFrame: ServerEvent = {
    kind: 'status',
    text: 'token_budget',
    sessionId: SESSION_ID,
    tokenBudget: { used: 12_345, total: 200_000, inputTokens: 8_000, outputTokens: 4_345, breakdown: { input: 8_000, output: 4_345 } },
  };
  act(() => {
    harness.listeners.forEach((listener) => listener(budgetFrame));
  });
  await waitFor(() => {
    expect(tokenChip().textContent, '帧后真实读数 K 格式化').toBe('12K');
    expect(tokenChip().title, 'title 与读数同一渲染（不回「—」）').toBe('已用量 12K · 点击打开 /cost');
  });

  // 空对象 budget（服务端 messages 页对无用量会话回全 0 非空 tokenUsage，经 slot 进
  // tokenBudget——2026-12-10 C12 取证实测）：无可读读数 = 无数据，显示「—」不显示假 0
  // （规则五②；C12 首轮失败的根因）。
  const emptyBudgetFrame: ServerEvent = { kind: 'status', text: 'token_budget', sessionId: SESSION_ID, tokenBudget: {} };
  act(() => {
    harness.listeners.forEach((listener) => listener(emptyBudgetFrame));
  });
  await waitFor(() => {
    expect(tokenChip().textContent, '全 0 budget = 无数据，不显示假 0').toBe('—');
  });
  expect(tokenChip().title).toBe('已用量 — · 点击打开 /cost');
});

// —— ③ TokenChip 点击 → openCost 双通道 → onCostData 上报 ——

test('③ TokenChip 点击：onShowCost（开 #dlgCost）+ showCostModal 执行链双通道；builtin /cost 结果 → onCostData 上报；卸载回执 null', async () => {
  const showCostCalls: number[] = [];
  const costReports: Array<CostCommandData | null> = [];
  harness.executeResult = COST_RESULT;
  const { unmount } = renderPane({
    onShowCost: () => showCostCalls.push(1),
    onCostData: (data) => costReports.push(data),
  });

  fireEvent.click(tokenChip());

  await waitFor(() => {
    expect(showCostCalls.length, '开对话框半边（useDialogs 的 cost 类归 App）').toBe(1);
  });
  await waitFor(() => {
    expect(harness.executeCalls.length, '执行链半边（showCostModal 的 builtin /cost）').toBe(1);
  });
  expect(harness.executeCalls[0].commandName, '执行的是 /cost').toBe('/cost');
  expect(harness.executeCalls[0].context, 'context 带会话与 provider（服务端按 tokenUsage 换算）').toMatchObject({
    sessionId: SESSION_ID,
    provider: 'claude',
  });

  // 执行链结果 → commandModalPayload{kind:'cost'} → onCostData 如实上报（App 喂 rows 的
  // 单写者通道真值半边）。
  await waitFor(() => {
    expect(costReports.at(-1), 'cost 数据上报').toEqual(COST_RESULT.data);
  });

  // 卸载回执 null（对话框 rows 回落「—」，不残留上一会话的数字）。
  unmount();
  await waitFor(() => {
    expect(costReports.at(-1), '卸载回执 null').toBeNull();
  });
});

// —— ④ 斜杠菜单真实命令表 ——

test('④ 斜杠菜单真实命令表：api.commands.list 的 builtIn/custom 上菜单（演示词表只在固定装置）；/cost 项走 openCost 双通道', async () => {
  const showCostCalls: number[] = [];
  harness.commandTable = {
    builtIn: [
      { name: '/cost', description: 'Display token usage information', namespace: 'builtin', metadata: { type: 'builtin' } },
      { name: '/help', description: 'Show help documentation for Claude Code', namespace: 'builtin', metadata: { type: 'builtin' } },
    ],
    custom: [{ name: '/deploy', description: '部署到 staging', namespace: 'project', metadata: { type: 'custom' } }],
  };
  renderPane({ onShowCost: () => showCostCalls.push(1) });

  // 命令表到达：nbadge 与 menu-label = 真实表长（slashCommandsCount 同一出口）。
  const badge = await waitFor(() => {
    const found = document.querySelector('#btnSlash .nbadge');
    expect(found, 'nbadge = 真实命令数').toBeTruthy();
    return found as HTMLElement;
  });
  expect(badge.textContent).toBe('3');

  // 菜单词表 = 真实表（三项）；演示 12 项不出现（SSOT 演示词表只在固定装置缺省）。
  const menu = document.getElementById('slashMenu')!;
  const items = Array.from(menu.querySelectorAll('.mi'));
  expect(items.length, '真实表三项').toBe(3);
  const labels = items.map((item) => item.querySelector('.mi-t')?.textContent ?? '');
  expect(labels.some((text) => text.includes('/deploy') && text.includes('部署到 staging')), 'custom 命令带真实描述').toBe(true);
  expect(labels.some((text) => text.includes('/help')), 'builtin 命令在表').toBe(true);
  expect(labels.some((text) => text.includes('/pr-comments')), '演示词表的 /pr-comments 不出现在产品').toBe(false);
  expect(labels.some((text) => text.includes('/compact')), '演示词表的 /compact 不出现在产品').toBe(false);

  // /cost 项带 data-cost 语义键（SSOT L1310 契约），点击 → openCost 双通道。
  const costItem = menu.querySelector('.mi[data-cost]') as HTMLButtonElement;
  expect(costItem, '/cost 项带 data-cost').toBeTruthy();
  fireEvent.click(costItem);
  await waitFor(() => {
    expect(showCostCalls.length, '/cost 开对话框半边').toBe(1);
  });
  await waitFor(() => {
    expect(harness.executeCalls.map((call) => call.commandName), '/cost 执行链半边').toEqual(['/cost']);
  });
});

test('⑤ 菜单非 cost 命令 → 既有执行链 handleCommandSelect；help payload 到达时 cost 数据回落 null（通道清半边）', async () => {
  const costReports: Array<CostCommandData | null> = [];
  harness.commandTable = {
    builtIn: [
      { name: '/cost', description: 'Display token usage information', namespace: 'builtin', metadata: { type: 'builtin' } },
      { name: '/help', description: 'Show help documentation for Claude Code', namespace: 'builtin', metadata: { type: 'builtin' } },
    ],
    custom: [],
  };
  harness.executeResult = COST_RESULT;
  renderPane({ onCostData: (data) => costReports.push(data) });

  // 命令表先到达（fetchCommands 异步；点菜单前等 nbadge = 真实表长）。
  await waitFor(() => {
    expect(document.querySelector('#btnSlash .nbadge')?.textContent, '命令表到达').toBe('2');
  });

  // 先经菜单点 /cost：cost 数据上报（与用例④同一入口链，这里建立「先 cost 后 help」的序列）。
  fireEvent.click(document.getElementById('btnSlash')!);
  fireEvent.click(document.getElementById('slashMenu')!.querySelector('.mi[data-cost]')!);
  await waitFor(() => {
    expect(costReports.at(-1), 'cost 数据先上报').toEqual(COST_RESULT.data);
  });

  // 再点 /help：handleCommandSelect → executeNonSkillCommand 既有执行链（旧壳 CommandMenu
  // 同款；help 结果 → payload kind='help' → cost 数据回落 null——对话框 rows 回「—」）。
  harness.executeResult = { type: 'builtin', action: 'help', data: { commands: [] } };
  fireEvent.click(document.getElementById('btnSlash')!);
  const helpItem = Array.from(document.getElementById('slashMenu')!.querySelectorAll('.mi')).find((item) =>
    item.textContent?.includes('/help'),
  ) as HTMLButtonElement;
  fireEvent.click(helpItem);
  await waitFor(() => {
    expect(harness.executeCalls.map((call) => call.commandName), '/help 走既有执行链').toEqual(['/cost', '/help']);
  });
  await waitFor(() => {
    expect(costReports.at(-1), 'payload 非 cost → cost 数据回落 null（不残留）').toBeNull();
  });
});
