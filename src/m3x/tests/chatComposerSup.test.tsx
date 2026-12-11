// src/m3x/tests/chatComposerSup.test.tsx —— W1-e 小批③（composer 类补稿进产品，2026-12-12）的
// jsdom 半边：SessionChatPane 产品模式消费逻辑层既有出口（useFileMentions 的
// showFileDropdown/filteredFiles/selectedFileIndex/selectFile、useInputHistory 经 readInputHistory
// 的真实条目、useChatSessionState 的滚动与「加载全部」浮层真值），把四条既有会话语义钉进产品 DOM
// （chatSupWiring 同款组装面——mock 只有基础设施，hook 全真）：
// ① C14 提及菜单（c14-file-mention 的产品呈现半边）：输入 @ → 真实文件表上弹（.menu.up.open），
//    键盘 ↓ 选中、Enter 走既有 selectFile 出口回填路径、菜单撤；
// ② C14 输入历史（c14-input-history 的产品呈现半边）：真实发送 → 空输入 ↑ → 徽标 + 弹层（真实
//    条目、「历史 N/M」显示位）；↓ 过最新位恢复草稿 → 徽标/弹层撤；
// ③ C16 滚动到底浮钮（c16-scroll-bottom）：上翻（jsdom 桩尺寸 + scroll 事件）→ 浮钮在
//    .composer 首孩子挂载 + composer 真值 scrollBottom 翻真；回底 → 撤；
// ④ C16「加载全部」（c16-load-all(-done)）：hasMore 会话滚到顶 → 胶囊挂载 + loadAll 翻真；点击
//    走既有 loadAllMessages 出口 → 完成窗 loadAllDone 翻真；hook 内 2500ms 自动淡出后回落。
// data-sup 计算归 supState.test（c16 段）；c14 两值不作 supStateFor 条件（supState.ts 头注
// 「W1-e 小批③」段——切片 #ta 隐藏与实时输入互斥，产品呈现 = 条件挂载 + .menu.open）。
// 可见半边（data-sup 切片、同屏互斥）归 reachability C28–C31。
import '@/modules/i18n';

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import i18n from '@/modules/i18n/config';
import { resetChatDrafts } from '@/shared/chatDrafts';
import { SessionProtectionProvider } from '@/shared/context/SessionProtectionContext';
import type { ComposerSupTruth } from '@/m3x/shell/supState';
import type { NormalizedMessage, Project, ProjectSession, ServerEvent } from '@/shared/types';

const harness = vi.hoisted(() => {
  return {
    /** GET /messages 的全量行（loadAllMessages 的 limit=null 拉取）。 */
    allMessages: [] as NormalizedMessage[],
    /** 首页行（limit=数字的分页拉取）。 */
    pageMessages: [] as NormalizedMessage[],
    /** 首页响应的 hasMore（上翻/浮层窗的真值源）。 */
    pageHasMore: false,
    /** GET 文件树（useFileMentions 的服务端半边——ProjectFileNode[]）。 */
    filesTree: [] as Array<{ name: string; type: 'file' | 'directory'; path?: string; children?: unknown[] }>,
    /** WebSocketContext.sendMessage 捕获的帧。 */
    sentFrames: [] as Array<Record<string, unknown>>,
    /** WebSocketContext.subscribe 注册的监听器。 */
    listeners: [] as Array<(event: ServerEvent) => void>,
  };
});

vi.mock('@/shared/api', () => {
  const emptyJsonFailure = () => Promise.resolve({ ok: false, json: async () => ({ success: false }) });
  return {
    api: {
      // useFileMentions 的服务端半边：每次 @ 弹层开（与挂载）都重读——返回 harness.filesTree 现值。
      getFiles: () =>
        Promise.resolve({ ok: true, json: async () => harness.filesTree }),
      runningSessions: emptyJsonFailure,
      commands: {
        list: emptyJsonFailure,
        execute: emptyJsonFailure,
      },
      assets: { uploadFiles: emptyJsonFailure },
      scheduledMessages: {
        list: () => Promise.resolve({ ok: true, json: async () => ({ data: [] }) }),
        create: emptyJsonFailure,
        cancel: emptyJsonFailure,
      },
      user: {
        appendQueuedMessage: () =>
          Promise.resolve({
            ok: true,
            json: async () => ({ queuedMessage: { content: '', attachments: [] }, appended: false }),
          }),
        clearQueuedMessage: () => Promise.resolve({ ok: true }),
        saveDraft: () => Promise.resolve({ ok: true }),
        drafts: () => Promise.resolve({ ok: true, json: async () => ({ drafts: [] }) }),
      },
      providers: {
        // 会话历史的两个拉取形态（sessionMessagesUrl：limit=null 无 query，分页带 ?limit=&offset=）。
        sessionMessages: (
          _sessionId: string,
          pagination?: { limit?: number | null; offset?: number },
        ) =>
          Promise.resolve({
            ok: true,
            json: async () => {
              if (pagination?.limit === null || pagination?.limit === undefined) {
                return { data: { messages: harness.allMessages, total: harness.allMessages.length, hasMore: false } };
              }
              return { data: { messages: harness.pageMessages, total: harness.allMessages.length, hasMore: harness.pageHasMore } };
            },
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

const SESSION_ID = 'session-w1e3';

const project: Project = {
  projectId: 'project-1',
  displayName: 'repo',
  fullPath: '/work/repo',
  path: '/work/repo',
  isStarred: false,
};

const session: ProjectSession = { id: SESSION_ID, provider: 'claude', name: 'composer 补稿接线' };

const userRow = (id: string, content: string): NormalizedMessage =>
  ({
    id,
    kind: 'text',
    role: 'user',
    provider: 'claude',
    sessionId: SESSION_ID,
    content,
    timestamp: '2026-12-01T10:00:00.000Z',
  }) as NormalizedMessage;

beforeEach(() => {
  harness.allMessages = [];
  harness.pageMessages = [];
  harness.pageHasMore = false;
  harness.filesTree = [];
  harness.sentFrames = [];
  harness.listeners = [];
  window.localStorage.removeItem('chat-input-history');
});

// 断言文案走 zh-CN 既有键（ssot 中文契约；jsdom 缺省语言是 en）。
beforeAll(async () => {
  await i18n.changeLanguage('zh-CN');
});

afterEach(() => {
  cleanup();
  resetChatDrafts();
  window.localStorage.removeItem('chat-input-history');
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
  fireEvent.change(ta, { target: { value: text } });
  fireEvent.click(document.getElementById('sendBtn') as HTMLButtonElement);
  await screen.findByText(text);
  // 回合收束（complete 终态帧——useChatRealtimeHandlers 的统一收尾）：复位 processing，
  // 下一次发送走正常分支（不入排队——排队路径卡在 compTop，历史读序与断言都会岔开）。
  act(() => {
    const frame = {
      id: `complete-${harness.sentFrames.length}`,
      kind: 'complete',
      sessionId: SESSION_ID,
      seq: harness.sentFrames.length + 10,
    } as unknown as ServerEvent;
    for (const listener of harness.listeners) listener(frame);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

/** jsdom 无布局：把滚动容器的三件尺寸桩成真实长对话形状（可写——scrollToBottom 的赋值要落）。 */
const stubScroller = (scrollTop: number, scrollHeight = 2000, clientHeight = 400): HTMLDivElement => {
  const scroller = document.getElementById('chatScroll') as HTMLDivElement;
  Object.defineProperty(scroller, 'scrollHeight', { value: scrollHeight, writable: true, configurable: true });
  Object.defineProperty(scroller, 'clientHeight', { value: clientHeight, writable: true, configurable: true });
  scroller.scrollTop = scrollTop;
  return scroller;
};

// ---------------- ① C14 提及菜单（c14-file-mention 产品呈现半边） ----------------

test('① C14 提及：输入 @ → 真实文件表上弹（锚容器内、inputcard 之前）→ ↓ 选中 → Enter 走 selectFile 回填路径 → 菜单撤', async () => {
  harness.filesTree = [
    { name: 'src', type: 'directory', children: [{ name: 'w1e3-mention-target.ts', type: 'file', path: 'src/w1e3-mention-target.ts' }] },
    { name: 'README.md', type: 'file', path: 'README.md' },
  ];
  const { container } = renderPane();

  // 静息：两弹层都不挂（产品只在数据在场时挂——c11 先例）；锚容器常显（sup-01 集成措施容器）。
  expect(container.querySelector('.c14-input-anchor'), 'sup-01 锚容器常显（包裹 inputcard）').toBeTruthy();
  expect(container.querySelector('.c14-input-anchor .inputcard'), 'inputcard 在锚容器内').toBeTruthy();
  expect(document.getElementById('c14MentionMenu'), '静息无提及菜单').toBeNull();
  expect(document.getElementById('c14HistoryMenu'), '静息无历史弹层').toBeNull();

  // 输入 '@w1e3'（handleInputChange 管线 → useFileMentions 过滤）→ 菜单挂载（.menu.up.open）。
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: '对比 @w1e3' } });
  const menu = await waitFor(() => {
    const found = document.getElementById('c14MentionMenu');
    expect(found, '@ 查询命中后菜单挂载').toBeTruthy();
    return found as HTMLElement;
  });
  // 产品实例 bare（c15 chip 类名归一先例）：根类摘 .sup token、其余逐字——免受 [data-sup] .sup
  // 基线隐藏（他态持有 data-sup 的窗口照常可见）；对账载体（带 .sup）归 chatSupplements.test。
  expect(menu.className, '产品实例 = bare 形态（.sup token 摘除、其余逐字）').toBe('menu up open c14-menu sup-c14-mention');
  expect(menu.getAttribute('aria-label'), '提及工作区文件').toBe('提及工作区文件');
  // 真实文件表：flattenFileTree 展开目录树后按查询过滤——目标文件在列、README 不在（不命中 w1e3）。
  const items = [...menu.querySelectorAll('button.mi')];
  expect(items.length, '只列命中项').toBe(1);
  expect(items[0].getAttribute('data-mention-path')).toBe('src/w1e3-mention-target.ts');
  // 菜单挂载位 = 锚容器内、inputcard 之前（sup-01 迁入段孩子序）。
  const anchor = container.querySelector('.c14-input-anchor') as HTMLElement;
  expect(anchor.firstElementChild, '菜单是锚容器首孩子').toBe(menu);

  // 键盘 ↓（handleFileMentionsKeyDown）→ 首行 .sel；Enter → 既有 selectFile 出口回填路径。
  fireEvent.keyDown(ta, { key: 'ArrowDown' });
  await waitFor(() => {
    expect(items[0].className, '↓ 后首行选中').toContain('sel');
  });
  fireEvent.keyDown(ta, { key: 'Enter' });
  await waitFor(() => {
    expect(ta.value, 'Tab/Enter 插入路径（useFileMentions selectFile 同链）').toBe('对比 src/w1e3-mention-target.ts ');
  });
  await waitFor(() => {
    expect(document.getElementById('c14MentionMenu'), '选择后菜单撤').toBeNull();
  });
});

// ---------------- ② C14 输入历史（c14-input-history 产品呈现半边） ----------------

test('② C14 历史：真实发送 → 空输入 ↑ → 徽标（历史 2/2）+ 弹层（真实条目）→ ↓ 恢复草稿 → 撤；点击回填另一条走输入管线', async () => {
  renderPane();

  // 真实发送两条（recordSentMessage 记入本会话历史——与读侧同一 scope；追加序 = 数组序）。
  const sentA = '小批③历史甲';
  const sentB = '小批③历史乙';
  await sendViaComposer(sentA);
  await sendViaComposer(sentB);

  // 清空输入 → ↑ → 徽标 + 弹层挂载（显示位 = 最新一条 B = 2/2）。
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: '' } });
  fireEvent.keyDown(ta, { key: 'ArrowUp' });
  const badge = await waitFor(() => {
    const found = document.getElementById('c14HistBox');
    expect(found, '回溯位在场 → 徽标挂载').toBeTruthy();
    return found as HTMLElement;
  });
  expect(badge.querySelector('#c14HistVal')!.textContent, '徽标文本 = 回填的条目原文').toBe(sentB);
  expect(badge.querySelector('#c14HistBadge')!.textContent, '显示位 = 最新一条（2/2）').toBe('历史 2/2');
  const menu = document.getElementById('c14HistoryMenu') as HTMLElement;
  expect(menu.className, '产品实例 = bare 形态（.sup token 摘除、其余逐字）').toBe('menu up open c14-menu sup-c14-history');
  const items = [...menu.querySelectorAll('button.mi')];
  expect(items.length, '两条真实历史（追加序）').toBe(2);
  expect(items.map((item) => item.getAttribute('data-hist-text'))).toStrictEqual([sentA, sentB]);
  expect(items[1].className, '当前回溯位 B 带选中').toContain('sel');
  expect(items[1].getAttribute('data-hist-idx')).toBe('2/2');
  expect(items[0].textContent, '副文本「第 N / M 条」（时间缀不可得——readInputHistory 只存文本）').toContain('第 1 / 2 条');
  // 徽标挂载位 = inputcard 内、#ta 之后（sup-01 迁入段同位）。
  const inputcard = document.querySelector('.c14-input-anchor .inputcard') as HTMLElement;
  const taIndex = [...inputcard.children].indexOf(ta);
  expect([...inputcard.children][taIndex + 1], '徽标紧随 #ta').toBe(badge);

  // ↓ 过最新位 → 草稿（空）恢复 → 徽标/弹层撤（hook 侧 navRef 恢复草稿，显示位自校正收起）。
  fireEvent.keyDown(ta, { key: 'ArrowDown' });
  await waitFor(() => {
    expect(ta.value, '↓ 过最新位恢复草稿（useInputHistory 同语义）').toBe('');
  });
  await waitFor(() => {
    expect(document.getElementById('c14HistBox'), '草稿恢复后徽标撤').toBeNull();
  });
  expect(document.getElementById('c14HistoryMenu'), '弹层同步撤').toBeNull();

  // 点击回填（Q22 批准形态）：再 ↑（B 位）→ 再 ↑ 走到 A 位 → 点 B 条目 → 输入管线回填 B
  // （inputValueRef 同步——立即 Enter 提交的是回填文本）+ 显示位收起（hook navRef 视为已编辑，
  // 申报事项）。
  fireEvent.keyDown(ta, { key: 'ArrowUp' });
  await waitFor(() => {
    expect(document.getElementById('c14HistBox'), '再 ↑ 重新唤出（B 位）').toBeTruthy();
  });
  fireEvent.keyDown(ta, { key: 'ArrowUp' });
  await waitFor(() => {
    expect((document.getElementById('ta') as HTMLTextAreaElement).value, '再 ↑ 走到更早一条 A').toBe(sentA);
  });
  fireEvent.click((document.getElementById('c14HistoryMenu') as HTMLElement).querySelectorAll('button.mi')[1]!);
  await waitFor(() => {
    expect(ta.value, '点击回填条目 B 原文').toBe(sentB);
  });
  await waitFor(() => {
    expect(document.getElementById('c14HistBox'), '回填后显示位收起').toBeNull();
  });
  // 立即 Enter：提交的是回填文本（chat.send 帧 content = 条目原文——inputValueRef 同步证明）。
  fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true });
  await waitFor(() => {
    const send = harness.sentFrames.filter((frame) => frame.type === 'chat.send').at(-1) as
      | { content?: { content?: string } }
      | undefined;
    expect(send, '回填后立即提交走 chat.send').toBeTruthy();
    expect(JSON.stringify(send), '提交内容 = 回填文本 B（非切换前的 A）').toContain(sentB);
  });
});

// ---------------- ③ C16 滚动到底浮钮（c16-scroll-bottom） ----------------

test('③ C16 浮钮：上翻（isUserScrolledUp）→ 浮钮在 .composer 首孩子挂载 + scrollBottom 翻真；回底 → 撤', async () => {
  harness.pageMessages = [userRow('m-1', '第一条历史'), userRow('m-2', '第二条历史')];
  const reports: ComposerSupTruth[] = [];
  renderPane((truth) => reports.push(truth));

  // 等历史渲染（两行在转录里）。
  await screen.findByText('第二条历史');

  // 静息：无浮钮（产品只在数据在场时挂）。
  expect(document.getElementById('c16ScrollWrap'), '静息无浮钮').toBeNull();

  // 上翻：桩尺寸 + scrollTop=800（nearBottom=false）→ scroll 事件 → hook 翻 isUserScrolledUp。
  const scroller = stubScroller(800);
  fireEvent.scroll(scroller);

  const wrap = await waitFor(() => {
    const found = document.getElementById('c16ScrollWrap');
    expect(found, '上翻后浮钮挂载').toBeTruthy();
    return found as HTMLElement;
  });
  expect(wrap.className, 'DOM 契约 = .sup c16-scroll-wrap sup-c16-scrollbtn').toBe('sup c16-scroll-wrap sup-c16-scrollbtn');
  // 挂载位 = .composer 首孩子（fixture Batch10dDemoComposer 同位；.c16-scroll-wrap 的绝对定位锚
  // = .composer 的 position:relative）。
  const composer = document.getElementById('composer') as HTMLElement;
  expect(composer.firstElementChild, '浮钮是 .composer 首孩子').toBe(wrap);
  await waitFor(() => {
    expect(reports.at(-1)?.scrollBottom, 'composer 真值 scrollBottom 翻真').toBe(true);
  });

  // 点击 → 既有 scrollToBottomAndReset 出口（scrollTop 落底）→ 随后 scroll 事件复位 → 撤。
  fireEvent.click(document.getElementById('c16ScrollBtn')!);
  expect(scroller.scrollTop, '点击回底（scrollTop = scrollHeight）').toBe(2000);
  fireEvent.scroll(scroller);
  await waitFor(() => {
    expect(document.getElementById('c16ScrollWrap'), '回底后浮钮撤').toBeNull();
  });
  await waitFor(() => {
    expect(reports.at(-1)?.scrollBottom, '回底后真值回落').toBe(false);
  });
});

// ---------------- ④ C16「加载全部」（c16-load-all(-done)） ----------------

test('④ C16 胶囊：hasMore 会话滚到顶 → 胶囊挂载 + loadAll 翻真；点击走 loadAllMessages → 完成窗 loadAllDone → 2500ms 自动淡出回落', async () => {
  // 首页 2 行 + total 30 + hasMore=true；全量 30 行（limit=null）。
  harness.pageMessages = [userRow('m-1', '首页第一行'), userRow('m-2', '首页第二行')];
  harness.allMessages = Array.from({ length: 30 }, (_, i) => userRow(`m-full-${i + 1}`, `全量第 ${i + 1} 行`));
  harness.pageHasMore = true;
  const reports: ComposerSupTruth[] = [];
  renderPane((truth) => reports.push(truth));

  await screen.findByText('首页第二行');
  expect(document.getElementById('c16LoadAllBtn'), '静息无胶囊').toBeNull();

  // 滚到顶（scrollTop=0 < 100）→ showLoadAllOverlay → 胶囊挂载（.chat-scroll 首孩子——sticky 须以
  // 滚动容器为父级）+ loadAll 翻真。滚到顶同时触发 loadOlderMessages（分页上翻——mock 恒 hasMore），
  // 与本用例判据正交。
  const scroller = stubScroller(0);
  fireEvent.scroll(scroller);

  await waitFor(() => {
    const found = document.querySelector('.chat-scroll > .c16-loadall-bar');
    expect(found, '浮层窗胶囊挂载在 .chat-scroll 首孩子').toBeTruthy();
  });
  expect(document.getElementById('c16LoadAllBtn')!.textContent, '胶囊文案带真实 total（服务端计数）').toContain('加载全部消息 (30)');
  await waitFor(() => {
    expect(reports.at(-1)?.loadAll, 'loadAll 翻真').toBe(true);
  });

  // 点击 → 既有 loadAllMessages 出口（limit=null 全量拉取）→ 完成窗（loadAllJustFinished）→
  // loadAllDone 翻真 + 完成态胶囊文本（i18n 既有键）。
  fireEvent.click(document.getElementById('c16LoadAllBtn')!);
  await waitFor(() => {
    expect(reports.at(-1)?.loadAllDone, '完成窗翻真').toBe(true);
  });
  expect(reports.at(-1)?.loadAll, '完成窗内 loadAll 回落（!loadAllDone 门）').toBe(false);
  expect(document.getElementById('c16LoadDoneBtn')!.textContent, '完成态文案 = i18n allLoaded').toContain('全部消息已加载');
  // 完成态 bar 组独立成枚（.sup-c16-loadall-done 由切片放出、idle 枚收起——可见半边归 reachability）。
  const doneBar = document.querySelector('.chat-scroll > .sup-c16-loadall-done');
  expect(doneBar, '完成态 bar 组在 .chat-scroll 首孩子').toBeTruthy();

  // 全量行落转录（分页窗打开——visibleMessageCount=Infinity）。
  await screen.findByText('全量第 1 行');
  await screen.findByText('全量第 30 行');

  // hook 内 2500ms 自动淡出（「完成态自动淡出归产品承接」= 既有定时器）→ loadAllDone 回落、胶囊撤。
  await waitFor(
    () => {
      expect(reports.at(-1)?.loadAllDone, '2500ms 后完成窗自动收').toBe(false);
    },
    { timeout: 6_000 },
  );
  await waitFor(() => {
    expect(document.querySelector('.chat-scroll > .c16-loadall-bar'), '淡出后胶囊撤').toBeNull();
  });
  // 数据仍全量在窗（loadAll 只换拉取窗，不清转录）。
  expect(screen.getByText('全量第 30 行'), '完成淡出不拆转录').toBeTruthy();
});
