// src/m3x/tests/boardPane.test.tsx —— 第 6 期任务 5：GitHub 看板表面（BoardSurface）。
// 事实源 = SSOT design-X1-refine-412.html：
// - 演示数据常量（tools/board/boardModel.ts 的 DEMO_BOARD，与 ghRender 的 GH_O/GH_C 同构）逐字段
//   比对 SSOT 字面（L2690-2691）；
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L1474-1497（.gh-toolbar 全家 / .gh-banner.show /
//   .gh-loadbar wave-svg + wavy-label / .gh-cols 两列 ghCard 模板 L2692 逐字符串）逐字符相等；
//   #dlgIssue 的 DOM 契约由 dialogs.test.tsx 钉住（overlays/IssueDialog 单份钉，避免双份钉）——
//   本文件钉产品接线：看板卡点击 → #dlgIssue 开（BoardSurface 经 createPortal 挂 overlays 版，
//   集成收口批 CP5 议程⑨并轨，p6 最小版已退役）+ 回填/正文/评论/开合（L2703-2708）；
// - pickBoardIssues 纯函数四条（L2695-2698：搜索标题子串或 #num 前缀、label 过滤、三键排序 + 方向翻转）；
// - 刷新不清空搜索与过滤（L2714）；#ghDir 方向翻转（L2713：data-asc + rotate(180deg)）；
// - Load 流程状态机（L2715-2718：show→禁用→收起，演示 = 固定 1300ms / RM 200ms）；
// - Issue 卡点击打开 #dlgIssue 且回填（L2704-2707：num 不带 # / title / label；演示正文与两条评论
//   是 SSOT 静态样例 L1707-1710；产品模式 body=null / comments=[]，url 按 #ghRepo 解析——
//   「产品模式的真实正文 / 评论拉取」不在收口范围）；
// - 产品模式消费 useGithubIssuesColumns（load/columns 接口面，逻辑层零改动）；
// - 8b-4b② 产品接线：点卡即开（body=null →「—」/ comments=null →「评论 · —」）+ 详情真值经
//   api.githubIssues.issue（既有出口）合并（正文/评论/真实状态——P3-4；标题剥引号——P3-3；
//   失败停在「—」不显示假数据）；repoOf 边界修复（trim + 严格「owner/repo」）与产品反馈走统一
//   snackbar（格式不符 / 拉取失败——FeedbackHost 挂载呈现 .snackbar.show）；搜索大小写口径
//   （P3-5：与 GithubBoardPanel 一致的不敏感匹配）。
// - s10-board.css / s06-chat.css / s15-dialogs.css 切片锚点（组件零样式）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import { installKeyboard, type KeyboardHandlers } from '@/m3x/shell/keyboard'
import { FeedbackHost } from '@/m3x/overlays/feedback'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { saveGithubBoardConfig } from '@/modules/github-board/githubBoardStorage'
import { BoardSurface } from '@/m3x/tools/board/BoardSurface'
import { DEMO_BOARD, DEMO_ISSUE, pickBoardIssues } from '@/m3x/tools/board/boardModel'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import type { GithubIssueDetail, GithubIssueView, Project } from '@/shared/types'

// ToolPanes / fixture/states 静态引入 TerminalSurface → useShellRuntime → useShellTerminal →
// @xterm 全链；本文件不渲染终端表面，惰性桩把 @xterm 的 jsdom canvas 探针 stderr 挡掉
// （gitPane/filesPane 同款测试隔离口径；桩体不会被调用，仅断开模块图）。
vi.mock('@/modules/shell/hooks/useShellTerminal', () => ({
  useShellTerminal: () => ({ isInitialized: false, clearTerminalScreen() {}, disposeTerminal() {} }),
}))

// 8b-4b②：详情拉取通道的定向桩（api.githubIssues.issue 既有出口）。缺省拒绝 = 「—」路径
// （拉取失败/未到不显示假数据）；详情合并用例用 mockResolvedValue 喂 GithubIssueDetail 同形载荷
// （readApiJson 吃 Response 形状：{ ok, status, json }）。
const { issueApi } = vi.hoisted(() => {
  const issue = vi.fn((): Promise<Response> => Promise.reject(new Error('api.githubIssues.issue 未在本用例 mock（缺省拒绝 = 「—」路径）')))
  return { issueApi: { issue } }
})
vi.mock('@/shared/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/api')>()
  return {
    ...actual,
    api: { ...actual.api, githubIssues: { ...actual.api.githubIssues, issue: issueApi.issue } },
  }
})

/** 详情应答的 Response 形状（readApiJson 契约：ok + json().success）。 */
const detailResponse = (detail: GithubIssueDetail): Response =>
  ({ ok: true, status: 200, json: async () => ({ success: true, ...detail }) }) as unknown as Response

// ---------------- 产品模式的注入桩（useGithubIssuesColumns 接口面，逻辑层零改动） ----------------

const { hookMode, fakeHook } = vi.hoisted(() => {
  const hookMode = { current: 'fake' as 'fake' | 'real' }
  const noop = () => {}
  const fakeHook = {
    load: null as unknown as ReturnType<typeof vi.fn>,
    columns: null as { open: Record<string, unknown>; closed: Record<string, unknown> } | null,
    install(): void {
      this.load = vi.fn(noop)
      issueApi.issue.mockClear()
    },
    column(issues: unknown[], isLoading: boolean, error: unknown = null): Record<string, unknown> {
      return { issues, page: 1, hasMore: false, isLoading, error, loaded: issues.length > 0 || isLoading }
    },
    result(columns: { open: Record<string, unknown>; closed: Record<string, unknown> }): Record<string, unknown> {
      return { columns, rateLimit: null, load: this.load, loadMore: vi.fn(noop) }
    },
  }
  return { hookMode, fakeHook }
})

vi.mock('@/modules/github-board/hooks/useGithubIssuesColumns', async () => {
  const actual = await import('@/modules/github-board/hooks/useGithubIssuesColumns')
  return {
    useGithubIssuesColumns: (() =>
      hookMode.current === 'fake'
        ? (fakeHook.result(fakeHook.columns!) as ReturnType<typeof actual.useGithubIssuesColumns>)
        : actual.useGithubIssuesColumns()) as typeof actual.useGithubIssuesColumns,
  }
})

// 产品模式的两列演示载荷（GithubIssueView 形状 = shared/types 契约）。
const productIssue = (over: Partial<GithubIssueView>): GithubIssueView => ({
  number: 301,
  title: 'feat: 产品模式看板',
  state: 'open',
  labels: [{ name: 'feature', color: null }],
  assignees: ['bai'],
  comments: 4,
  updatedAt: '2026-12-01T00:00:00Z',
  url: 'https://github.com/bai/devanywhere-ui/issues/301',
  body: null,
  ...over,
})
let productColumns: { open: Record<string, unknown>; closed: Record<string, unknown> } | null

/** 产品模式的宿主项目桩（P3-6，8b-4b③：#ghRepo 缺省仓经 loadGithubBoardConfig(projectId) 从
 *  localStorage 回读——旧壳 GithubBoardPanel 同一持久层）。 */
const PRODUCT_PROJECT: Project = { projectId: 'board-prod-proj', displayName: '看板项目', fullPath: '/demo/board-prod' }

/** 产品模式挂载（先整表换入假 hook 载荷）。8b-4b② 起同树挂 FeedbackHost：产品反馈走统一
 *  snackbar（格式不符 / 拉取失败 / 详情「—」路径的可见断言都吃 #snackbar）。repoSeed（P3-6）：
 *  项目持久化配置的种子，缺省 = bai/devanywhere-ui（既有 url/load 断言原值）；null = 无配置
 *  （#ghRepo 空串——产品不显示硬编码假仓）。 */
const renderProduct = (
  openIssues: GithubIssueView[],
  closedIssues: GithubIssueView[] = [],
  isLoading = false,
  repoSeed: { owner: string; repo: string } | null = { owner: 'bai', repo: 'devanywhere-ui' },
): void => {
  fakeHook.install()
  hookMode.current = 'fake'
  productColumns = { open: fakeHook.column(openIssues, isLoading), closed: fakeHook.column(closedIssues, isLoading) }
  fakeHook.columns = productColumns
  if (repoSeed === null) window.localStorage.removeItem(`githubBoard:config:${PRODUCT_PROJECT.projectId}`)
  else saveGithubBoardConfig(PRODUCT_PROJECT.projectId, repoSeed)
  // 产品模式同样先种 #canvas 宿主（#dlgIssue portal 落位）。
  document.body.innerHTML = '<div id="canvas"></div>'
  render(
    <div id="paneBoardHost">
      <BoardSurface project={PRODUCT_PROJECT} />
      <FeedbackHost />
    </div>,
  )
}

/** 演示模式挂载（先种 #canvas 宿主：#dlgIssue 经 createPortal 挂到 #canvas——SSOT L1702 同层）。 */
const mountBoard = (): void => {
  document.body.innerHTML = '<div id="canvas"></div>'
  render(<BoardSurface demo={{}} />)
}

// 原生 keydown（不走 React 合成）：DialogLayer 的 Esc 在 document capture 阶段接（同 dialogs.test）。
// 事件经 fireEvent 包 act——同步冲刷 React 状态后再断言 DOM（执行规则四.5）。
const pressEscOnBody = (): void => {
  fireEvent.keyDown(document.body, { key: 'Escape' })
}

// 键盘链的全字段间谍（字段给齐，参照 keyboard.test 的 makeSpies）：回归用例断言 DialogLayer
// capture 先拦后 onDialogClose 不被调。
const makeKeyboardSpies = (): KeyboardHandlers & Record<keyof KeyboardHandlers, ReturnType<typeof vi.fn>> => ({
  onPalette: vi.fn(),
  onTermNew: vi.fn(),
  onTermSearch: vi.fn(),
  onTermSearchClose: vi.fn(),
  toCanvas: vi.fn(),
  backToL1: vi.fn(),
  onDialogClose: vi.fn(),
  onPaletteClose: vi.fn(),
  onIndicatorStop: vi.fn(),
  onScrLoginEsc: vi.fn(),
})

// ---------------- 演示数据常量：SSOT GH_O/GH_C（L2690-2691）逐字段比对 ----------------

test('DEMO_BOARD = SSOT GH_O/GH_C 字面量（L2690-2691 逐字段）；DEMO_ISSUE = #dlgIssue 静态样例（L1704-1710：字段 + 正文 + 两评论）', () => {
  expect(DEMO_BOARD.open).toStrictEqual([
    { n: 214, t: '会话列表虚拟化', l: ['refactor'], a: 'bai', c: 8 },
    { n: 207, t: 'fix: run stop 后附件未回填输入框', l: ['bug'], a: 'bai', c: 3 },
    { n: 192, t: 'feat: i18n 第二语言 en', l: ['feature'], a: 'lin', c: 12 },
    { n: 188, t: 'chore: Tasks 内嵌 Shell 方案退役', l: ['chore'], a: 'bai', c: 1 },
    { n: 169, t: 'feat: 快速设置抽屉拖拽把手回归', l: ['feature'], a: 'lin', c: 5 },
  ])
  expect(DEMO_BOARD.closed).toStrictEqual([
    { n: 169, t: 'feat: 快速设置抽屉拖拽把手回归', l: ['feature'], a: 'lin', c: 5 },
    { n: 136, t: 'fix: 流式 Markdown 抖动', l: ['bug'], a: 'bai', c: 2 },
    { n: 121, t: 'chore: Vite 7 升级', l: ['chore'], a: 'bai', c: 0 },
  ])
  // #dlgIssue 的静态样例（SSOT L1704-1710 原文；numText = 静态稿的 #214，卡点击另传裸数字串）。
  expect(DEMO_ISSUE).toStrictEqual({
    numText: '#214',
    state: 'Open',
    label: 'refactor',
    title: '会话列表虚拟化',
    body: '长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。\n验收：长会话滚动稳定 60fps。',
    comments: [
      { user: 'bai', body: '先用 IntersectionObserver 兜底，再看虚拟化收益。' },
      { user: 'lin', body: '回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。' },
    ],
  })
})

// ---------------- pickBoardIssues 纯函数：L2695-2698 四条 ----------------

test('pickBoardIssues：搜索 = 标题子串或 #num 前缀（裸数字不命中——L2696 字面）', () => {
  const open = DEMO_BOARD.open
  // 标题子串
  expect(pickBoardIssues(open, '虚拟', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([214])
  // #num 前缀：#2 命中 214/207，不命中 192/188/169
  expect(pickBoardIssues(open, '#2', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([214, 207])
  // 裸数字 207 不命中（('#'+n).indexOf('207')===0 只认 # 前缀）
  expect(pickBoardIssues(open, '207', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([])
})

test('pickBoardIssues：label 过滤（「全部」前缀豁免——L2697 字面）', () => {
  const open = DEMO_BOARD.open
  expect(pickBoardIssues(open, '', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([214, 207, 192, 188, 169])
  expect(pickBoardIssues(open, '', 'bug', '更新时间', false).map((x) => x.n)).toStrictEqual([207])
  expect(pickBoardIssues(DEMO_BOARD.closed, '', 'feature', '更新时间', false).map((x) => x.n)).toStrictEqual([169])
})

test('pickBoardIssues：搜索大小写不敏感（8b-4b② P3-5——旧壳 GithubBoardPanel 同口径；#num 前缀照旧）', () => {
  const open = DEMO_BOARD.open
  // 大写查询命中小写标题（'FIX' → 207 的 'fix: run stop…'）
  expect(pickBoardIssues(open, 'FIX', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([207])
  // 混合大小写命中（'FEAT' → 192/169 的 'feat: …'，更新时间键 = 编号降序）
  expect(pickBoardIssues(open, 'FEAT', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([192, 169])
  // 大小写不敏感不改变 #num 前缀语义（'#2' 命中 214/207；裸数字仍不命中）
  expect(pickBoardIssues(open, '#2', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([214, 207])
  expect(pickBoardIssues(open, '207', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([])
})

test('pickBoardIssues：三键排序（更新时间=编号降序、编号/评论=升序——L2698 字面）', () => {
  const open = DEMO_BOARD.open
  // 更新时间（缺省）：d=b.n-a.n（降序）
  expect(pickBoardIssues(open, '', '全部 label', '更新时间', false).map((x) => x.n)).toStrictEqual([214, 207, 192, 188, 169])
  // 编号：d=a.n-b.n（升序）
  expect(pickBoardIssues(open, '', '全部 label', '编号', false).map((x) => x.n)).toStrictEqual([169, 188, 192, 207, 214])
  // 评论：d=a.c-b.c（升序）
  expect(pickBoardIssues(open, '', '全部 label', '评论', false).map((x) => x.n)).toStrictEqual([188, 207, 169, 214, 192])
})

test('pickBoardIssues：方向翻转 = 逐键取反（asc ? -d : d——L2698 字面）', () => {
  const open = DEMO_BOARD.open
  expect(pickBoardIssues(open, '', '全部 label', '更新时间', true).map((x) => x.n)).toStrictEqual([169, 188, 192, 207, 214])
  expect(pickBoardIssues(open, '', '全部 label', '编号', true).map((x) => x.n)).toStrictEqual([214, 207, 192, 188, 169])
})

// ---------------- 演示模式：DOM 与 SSOT L1474-1497（手抄）逐字符相等 ----------------

test('演示模式 DOM 与 SSOT L1474-1497（.ghwrap 手抄，含 ghCard 模板 L2692 逐字符串）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(BoardSurface, { demo: {} }))
  expect(
    html,
  ).toBe(
    '<div class="ghwrap">'
    // ---- .gh-toolbar（L1474-1482）----
    + '<div class="gh-toolbar">'
    + '<input id="ghRepo" name="ghRepo" aria-label="owner/repo" title="owner/repo" style="min-width:0;flex:1;max-width:220px" value="bai/devanywhere-ui"/>'
    + '<button class="btn btn-filled sm" id="ghLoad"><svg class="ic s16"><use href="#i-download"></use></svg>Load</button>'
    + '<input id="ghSearch" name="ghSearch" placeholder="搜索 issue…" aria-label="搜索 issue" style="min-width:0;flex:1"/>'
    + '<select class="m3-select" id="ghLabel" name="ghLabel" aria-label="按 label 过滤"><option>全部 label</option><option>bug</option><option>feature</option><option>refactor</option><option>chore</option></select>'
    + '<select class="m3-select" id="ghSort" name="ghSort" aria-label="排序"><option>更新时间</option><option>编号</option><option>评论</option></select>'
    + '<button class="icon-btn small" id="ghDir" data-asc="0" title="排序方向" aria-label="排序方向"><svg class="ic s16"><use href="#i-down"></use></svg></button>'
    + '<button class="icon-btn small" id="ghRefresh" title="刷新（不清空搜索与过滤）" aria-label="刷新"><svg class="ic s16"><use href="#i-refresh"></use></svg></button>'
    + '</div>'
    // ---- .gh-banner.show（L1483）----
    + '<div class="gh-banner show" id="ghBanner"><svg class="ic s16"><use href="#i-key"></use></svg>只读看板 · Phase 1 · 每页 30 条（perPage=30）· 完整读写需配置 GitHub 令牌（设置 → GitHub 令牌）</div>'
    // ---- .gh-loadbar（L1484-1487）----
    + '<div class="gh-loadbar" id="ghLoadBar" role="status" aria-label="加载中">'
    + '<svg class="wave-svg" width="72" height="16" viewBox="0 0 72 16" aria-hidden="true"><path class="wave-path" style="stroke:var(--primary)" d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0"></path></svg>'
    + '<span class="wavy-label">正在加载 issues（GitHub API · perPage=30）…</span>'
    + '</div>'
    // ---- .gh-cols 两列（L1488-1497，ghCard 模板 L2692 逐字符串移植）----
    + '<div class="gh-cols" id="ghCols">'
    + '<div class="gh-col">'
    + '<div class="gh-col-h"><span class="cdot"></span>Open<span class="ccount" id="cntOpen"> · 5</span></div>'
    + '<div id="openList" style="display:flex;flex-direction:column;gap:8px">'
    + '<button class="gh-card" data-issue="" data-num="214" data-title="会话列表虚拟化" data-label="refactor" title="会话列表虚拟化"><span class="gh-num">#214</span><span class="gh-title">会话列表虚拟化</span><span class="gh-meta"><span class="lpill">refactor</span><span class="gh-as">@bai</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>8</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="207" data-title="fix: run stop 后附件未回填输入框" data-label="bug" title="fix: run stop 后附件未回填输入框"><span class="gh-num">#207</span><span class="gh-title">fix: run stop 后附件未回填输入框</span><span class="gh-meta"><span class="lpill">bug</span><span class="gh-as">@bai</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>3</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="192" data-title="feat: i18n 第二语言 en" data-label="feature" title="feat: i18n 第二语言 en"><span class="gh-num">#192</span><span class="gh-title">feat: i18n 第二语言 en</span><span class="gh-meta"><span class="lpill">feature</span><span class="gh-as">@lin</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>12</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="188" data-title="chore: Tasks 内嵌 Shell 方案退役" data-label="chore" title="chore: Tasks 内嵌 Shell 方案退役"><span class="gh-num">#188</span><span class="gh-title">chore: Tasks 内嵌 Shell 方案退役</span><span class="gh-meta"><span class="lpill">chore</span><span class="gh-as">@bai</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>1</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="169" data-title="feat: 快速设置抽屉拖拽把手回归" data-label="feature" title="feat: 快速设置抽屉拖拽把手回归"><span class="gh-num">#169</span><span class="gh-title">feat: 快速设置抽屉拖拽把手回归</span><span class="gh-meta"><span class="lpill">feature</span><span class="gh-as">@lin</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>5</span></span></button>'
    + '</div>'
    + '</div>'
    + '<div class="gh-col closed">'
    + '<div class="gh-col-h"><span class="cdot"></span>Closed<span class="ccount" id="cntClosed"> · 3</span></div>'
    + '<div id="closedList" style="display:flex;flex-direction:column;gap:8px">'
    + '<button class="gh-card" data-issue="" data-num="169" data-title="feat: 快速设置抽屉拖拽把手回归" data-label="feature" title="feat: 快速设置抽屉拖拽把手回归"><span class="gh-num">#169</span><span class="gh-title">feat: 快速设置抽屉拖拽把手回归</span><span class="gh-meta"><span class="lpill">feature</span><span class="gh-as">@lin</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>5</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="136" data-title="fix: 流式 Markdown 抖动" data-label="bug" title="fix: 流式 Markdown 抖动"><span class="gh-num">#136</span><span class="gh-title">fix: 流式 Markdown 抖动</span><span class="gh-meta"><span class="lpill">bug</span><span class="gh-as">@bai</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>2</span></span></button>'
    + '<button class="gh-card" data-issue="" data-num="121" data-title="chore: Vite 7 升级" data-label="chore" title="chore: Vite 7 升级"><span class="gh-num">#121</span><span class="gh-title">chore: Vite 7 升级</span><span class="gh-meta"><span class="lpill">chore</span><span class="gh-as">@bai</span><span class="gh-cmts"><svg class="ic s14"><use href="#i-chat"></use></svg>0</span></span></button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>',
  )
})

// ---------------- 交互：过滤/排序/方向/刷新（L2710-2714） ----------------

test('搜索与 label 过滤驱动两列重渲染 + 计数 #cntOpen/#cntClosed 单一文本节点（L2710-2711）', () => {
  mountBoard()
  const cntOpen = document.getElementById('cntOpen')!
  // W2 内插合一钉：计数内插处必须是单一文本节点（单串模板字面量）。
  expect(cntOpen.childNodes.length, 'cntOpen 内插合一 = 单一文本节点（W2 防复发）').toBe(1)
  expect(cntOpen.textContent).toBe(' · 5')
  const cards = () => document.querySelectorAll('#openList .gh-card').length
  const closedCards = () => document.querySelectorAll('#closedList .gh-card').length
  // 搜索子串
  const search = document.getElementById('ghSearch')! as HTMLInputElement
  fireEvent.change(search, { target: { value: '虚拟' } })
  expect(cards()).toBe(1)
  expect(closedCards()).toBe(0)
  expect(document.getElementById('cntOpen')!.textContent).toBe(' · 1')
  expect(document.getElementById('cntClosed')!.textContent).toBe(' · 0')
  // #num 前缀
  fireEvent.change(search, { target: { value: '#2' } })
  expect(cards()).toBe(2)
  // label 过滤与搜索叠加
  fireEvent.change(document.getElementById('ghLabel')! as HTMLSelectElement, { target: { value: 'bug' } })
  expect(cards(), '#207（bug）与 #214（refactor）中仅 bug 通过').toBe(1)
})

test('刷新不清空搜索与过滤（L2714）+ snack 原文走 console.info（7.5 并轨口径）', () => {
  const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
  mountBoard()
  fireEvent.change(document.getElementById('ghSearch')! as HTMLInputElement, { target: { value: '虚拟' } })
  expect(document.querySelectorAll('#openList .gh-card').length).toBe(1)
  fireEvent.click(document.getElementById('ghRefresh')!)
  expect((document.getElementById('ghSearch')! as HTMLInputElement).value, '搜索不清空').toBe('虚拟')
  expect((document.getElementById('ghLabel')! as HTMLSelectElement).value, 'label 不清空').toBe('全部 label')
  expect(document.querySelectorAll('#openList .gh-card').length, '过滤结果保持').toBe(1)
  expect(
    infoSpy.mock.calls.some((call) => String(call[0]).includes('已刷新（不清空搜索与过滤——与代码一致）')),
    'SSOT L2714 的 snack 文案走 console.info（snackbar 本体随第 7 期 7.5 并轨）',
  ).toBeTruthy()
})

test('#ghDir 方向翻转：data-asc ↔ transform rotate(180deg) + 排序反转（L2713）', () => {
  mountBoard()
  const dir = document.getElementById('ghDir')! as HTMLElement
  const order = () => [...document.querySelectorAll('#openList .gh-card')].map((c) => (c as HTMLElement).dataset.num)
  expect(order()).toStrictEqual(['214', '207', '192', '188', '169'])
  expect(dir.getAttribute('data-asc')).toBe('0')
  expect(dir.style.transform, '初始无内联 transform（SSOT 静态原样）').toBe('')
  fireEvent.click(dir)
  expect(dir.getAttribute('data-asc')).toBe('1')
  expect(dir.style.transform).toBe('rotate(180deg)')
  expect(order(), '更新时间键反向 = 编号升序').toStrictEqual(['169', '188', '192', '207', '214'])
  fireEvent.click(dir)
  expect(dir.getAttribute('data-asc')).toBe('0')
  expect(dir.style.transform, '回程清空内联 transform（L2713 字面 a ? \'\' : …）').toBe('')
})

test('#ghSort 三键切换：编号/评论排序生效（L2712）', () => {
  mountBoard()
  const order = () => [...document.querySelectorAll('#openList .gh-card')].map((c) => (c as HTMLElement).dataset.num)
  fireEvent.change(document.getElementById('ghSort')! as HTMLSelectElement, { target: { value: '编号' } })
  expect(order()).toStrictEqual(['169', '188', '192', '207', '214'])
  fireEvent.change(document.getElementById('ghSort')! as HTMLSelectElement, { target: { value: '评论' } })
  expect(order()).toStrictEqual(['188', '207', '169', '214', '192'])
})

// ---------------- 交互：Load 流程状态机（L2715-2718） ----------------

test('Load 流程（演示 1300ms）：show→禁用→收起 + snack 原文（L2715-2718）', () => {
  vi.useFakeTimers()
  try {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
    mountBoard()
    const bar = document.getElementById('ghLoadBar')!
    const btn = document.getElementById('ghLoad')! as HTMLButtonElement
    expect(bar.classList.contains('show')).toBe(false)
    expect(btn.disabled).toBe(false)
    fireEvent.click(btn)
    expect(bar.classList.contains('show'), 'L2717：show').toBe(true)
    expect(btn.disabled, 'L2717：禁用').toBe(true)
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(bar.classList.contains('show'), 'L2718：收起').toBe(false)
    expect(btn.disabled, 'L2718：恢复').toBe(false)
    expect(
      infoSpy.mock.calls.some((call) => String(call[0]).includes('已加载（演示数据 · perPage=30 · 波浪进度 = wavy progress）')),
      'SSOT L2718 的 snack 文案走 console.info',
    ).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

test('Load 流程（RM 200ms）：prefers-reduced-motion 时走 200ms 档（RM?200:1300 字面）', () => {
  vi.useFakeTimers()
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
  try {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    mountBoard()
    const bar = document.getElementById('ghLoadBar')!
    const btn = document.getElementById('ghLoad')! as HTMLButtonElement
    fireEvent.click(btn)
    act(() => {
      vi.advanceTimersByTime(199)
    })
    expect(bar.classList.contains('show'), '199ms 时仍在加载').toBe(true)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(bar.classList.contains('show'), '200ms 档收起').toBe(false)
    expect(btn.disabled).toBe(false)
  } finally {
    window.matchMedia = original
    vi.useRealTimers()
  }
})

// ---------------- 交互：Issue 卡 → #dlgIssue 开合与回填（L2703-2708） ----------------
// overlays 版收起态不渲染 DOM（DialogLayer open=false 返回 null——p6 最小版的常驻 .dialog-layer
// 骨架随并轨退役）；组件（BoardShell 的 portal 挂载点）在开合之间保持挂载，DialogLayer 的
// 关闭还焦靠 open true→false 的 effect。

test('Issue 卡点击：#dlgIssue 开（.dialog-layer.open）且回填 L2704-2707 + 演示正文/评论 = SSOT 静态样例（L1707-1710）', () => {
  mountBoard()
  expect(document.getElementById('dlgIssue'), '收起态不在 DOM（DialogLayer open=false 不渲染）').toBeNull()
  const card = document.querySelector('#openList [data-num="192"]')! as HTMLElement
  fireEvent.click(card)
  const dlg = document.getElementById('dlgIssue')!
  expect(dlg.classList.contains('open'), 'openDlg 同态').toBe(true)
  expect(dlg.parentElement!.id, 'portal 落位 = #canvas 直接子元素（SSOT L1702 同层）').toBe('canvas')
  // L2704-2706：textContent = data-* 原值（num 不带 #，SSOT 字面行为）
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('192')
  expect(document.getElementById('dlgIssueTitle')!.textContent).toBe('feat: i18n 第二语言 en')
  expect(document.getElementById('dlgIssueLabel')!.textContent).toBe('feature')
  expect(document.getElementById('dlgIssueState')!.textContent, 'state 按列（p6 口径保持）').toBe('Open')
  // 演示模式：正文与两条评论按 SSOT 静态样例（L1707-1710，与 DEMO_ISSUE 同源）
  expect(dlg.querySelector('.dlg-body')!.textContent).toBe(DEMO_ISSUE.body.replace('\n', ''))
  expect(dlg.querySelector('.set-sec')!.textContent).toBe('评论 · 2')
  expect([...dlg.querySelectorAll('.set-row .rn')].map((r) => r.textContent)).toStrictEqual(['bai', 'lin'])
  // closed 列的卡 → Closed（p6 既有口径，p7 组件头注登记的 closed 映射）
  fireEvent.click(document.querySelector('#closedList [data-num="136"]')!)
  expect(document.getElementById('dlgIssueState')!.textContent).toBe('Closed')
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('136')
})

test('#dlgIssue 收起：Esc / 遮罩 / 关闭钮三通道各关一次、关后不在 DOM；键盘链在场时 Esc 不落 onDialogClose（回归：p6 bubble 双派发已除）', () => {
  const spies = makeKeyboardSpies()
  const uninstall = installKeyboard(spies)
  try {
    mountBoard()
    // Esc：DialogLayer 在 document capture 阶段先拦（stopPropagation）——键盘链④收不到
    fireEvent.click(document.querySelector('#openList [data-num="214"]')!)
    expect(document.getElementById('dlgIssue'), '前置：开着').toBeTruthy()
    pressEscOnBody()
    expect(document.getElementById('dlgIssue'), 'Esc 经状态关闭（open=false 不渲染）').toBeNull()
    expect(spies.onDialogClose.mock.calls.length, 'capture 先拦——键盘链不双派发（p6 版在此双派发）').toBe(0)
    // 遮罩（data-dlg-close 的 .dlg-scrim）
    fireEvent.click(document.querySelector('#closedList [data-num="136"]')!)
    expect(document.getElementById('dlgIssue'), '前置：开着').toBeTruthy()
    fireEvent.click(document.querySelector('#dlgIssue .dlg-scrim')!)
    expect(document.getElementById('dlgIssue')).toBeNull()
    // 关闭钮（.dlg-actions 的 data-dlg-close）
    fireEvent.click(document.querySelector('#closedList [data-num="136"]')!)
    expect(document.getElementById('dlgIssue'), '前置：开着').toBeTruthy()
    fireEvent.click(document.querySelector('#dlgIssue .dlg-actions [data-dlg-close]')!)
    expect(document.getElementById('dlgIssue')).toBeNull()
    expect(spies.onDialogClose.mock.calls.length, '三通道全程键盘链零派发').toBe(0)
  } finally {
    uninstall()
  }
})

// ---------------- 产品模式：消费 useGithubIssuesColumns（load/columns 接口面） ----------------

test('产品模式：columns 两列 + 点卡新载荷（正文空 / 评论·0 / url 按 #ghRepo 解析）+ Load 派发 hook.load + 加载中 loadbar', () => {
  const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  renderProduct(
    [productIssue({ number: 301, title: 'feat: 产品模式看板', labels: [{ name: 'feature', color: null }] })],
    [productIssue({ number: 260, title: 'fix: 产品列已关闭', state: 'closed', comments: 1 })],
  )
  const cards = () => [...document.querySelectorAll('#openList .gh-card')].map((c) => (c as HTMLElement).dataset.num)
  expect(cards()).toStrictEqual(['301'])
  expect(document.getElementById('cntOpen')!.textContent).toBe(' · 1')
  expect(document.getElementById('cntClosed')!.textContent).toBe(' · 1')
  expect(document.getElementById('dlgIssue'), '收起态不在 DOM').toBeNull()
  fireEvent.click(document.querySelector('#openList [data-num="301"]')!)
  const dlg = document.getElementById('dlgIssue')!
  expect(dlg.classList.contains('open'), 'openDlg 同态').toBe(true)
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('301')
  expect(document.getElementById('dlgIssueTitle')!.textContent).toBe('feat: 产品模式看板')
  expect(document.getElementById('dlgIssueLabel')!.textContent).toBe('feature')
  // 产品模式不许把 SSOT 样例正文/评论挂在真实 issue 上：点卡载荷 body=null / comments=null——
  // 8b-4b② 语义 = 详情未到/不可得显示「—」（规则五②），不显示假数据。
  expect(dlg.querySelector('.dlg-body')!.textContent, '详情未到：正文「—」').toBe('—')
  expect(dlg.querySelector('.set-sec')!.textContent, '详情未到：评论不可得「评论 · —」').toBe('评论 · —')
  // url 按 #ghRepo 解析（默认值 bai/devanywhere-ui）：外链按钮派发 window.open
  fireEvent.click(dlg.querySelector('.dlg-actions [data-demo]')!)
  expect(openSpy.mock.calls[0]).toStrictEqual(['https://github.com/bai/devanywhere-ui/issues/301', '_blank', 'noopener,noreferrer'])
  // Load：hook.load 收到 #ghRepo 的 owner/repo 解析
  fireEvent.click(document.getElementById('ghLoad')!)
  expect(fakeHook.load).toHaveBeenCalledWith('bai', 'devanywhere-ui')
})

test('产品模式：columns.isLoading → loadbar show + Load 禁用（加载中态直出）', () => {
  renderProduct([], [], true)
  expect(document.getElementById('ghLoadBar')!.classList.contains('show')).toBe(true)
  expect((document.getElementById('ghLoad')! as HTMLButtonElement).disabled).toBe(true)
})

// ---------------- 8b-4b② 产品接线：Issue 详情真值 / repoOf 边界 / 统一 snackbar ----------------

test('产品 Issue 详情（8b-4b② 首项）：api.githubIssues.issue 真值合并——正文/评论进对话框、状态 chip 换真实 state（P3-4）、标题剥引号（P3-3）', async () => {
  renderProduct(
    [productIssue({ number: 301, title: 'feat: "引号" 标题', state: 'open', body: null, comments: 2 })],
    [],
  )
  issueApi.issue.mockResolvedValueOnce(detailResponse({
    issue: productIssue({ number: 301, title: 'feat: "引号" 标题', state: 'closed', body: '真实正文第一行\n第二行', comments: 2 }),
    comments: [
      { id: 1, user: 'bai', createdAt: '2026-12-01T00:00:00Z', body: '真实评论一' },
      { id: 2, user: 'lin', createdAt: '2026-12-02T00:00:00Z', body: null },
    ],
    rateLimit: { limit: null, remaining: null, resetAt: null },
  }))
  fireEvent.click(document.querySelector('#openList [data-num="301"]')!)
  // 点卡即开（卡面真值；真值到达前「—」/「评论 · —」）；title 回填剥引号（P3-3）
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('301')
  expect(document.getElementById('dlgIssueTitle')!.textContent, 'P3-3：对话框标题剥引号').toBe('feat: 引号 标题')
  expect(document.getElementById('dlgIssueState')!.textContent, 'detail 到达前 = 列映射即时值').toBe('Open')
  // detail 真值合并（api.githubIssues.issue 的既有出口；owner/repo 取 #ghRepo 解析）
  await waitFor(() => expect(document.getElementById('dlgIssueState')!.textContent, 'P3-4：状态 chip 反映真实状态').toBe('Closed'))
  expect(document.getElementById('dlgIssueState')!.className, 'closed → off 修饰类').toBe('statuschip off')
  expect(document.querySelector('.dlg-body')!.textContent).toBe('真实正文第一行第二行')
  expect(document.querySelector('.set-sec')!.textContent).toBe('评论 · 2')
  expect([...document.querySelectorAll('.set-row .rn')].map((r) => r.textContent)).toStrictEqual(['bai', 'lin'])
  expect([...document.querySelectorAll('.set-row .rs')].map((r) => r.textContent)).toStrictEqual(['真实评论一', ''])
  expect(issueApi.issue.mock.calls, '既有出口按（owner, repo, number）调用一次').toStrictEqual([['bai', 'devanywhere-ui', 301]])
})

test('产品 Issue 详情拉取失败（8b-4b②）：停在「—」（规则五②不显示假数据），对话框本体不吞', async () => {
  renderProduct([productIssue({ number: 302 })], [])
  issueApi.issue.mockRejectedValueOnce(new Error('boom'))
  fireEvent.click(document.querySelector('#openList [data-num="302"]')!)
  expect(document.getElementById('dlgIssue'), '对话框已开').toBeTruthy()
  await waitFor(() => expect(issueApi.issue.mock.calls.length).toBe(1))
  expect(document.querySelector('.dlg-body')!.textContent, '正文「—」').toBe('—')
  expect(document.querySelector('.set-sec')!.textContent, '评论不可得「评论 · —」').toBe('评论 · —')
})

test('repoOf 边界（8b-4b②）：多斜杠/空段/URL 一律 null（Load 不派发 + snackbar 可见反馈）；trim 后合法值放行', () => {
  renderProduct([], [])
  const repoInput = document.getElementById('ghRepo')! as HTMLInputElement
  const setRepo = (v: string): void => { fireEvent.change(repoInput, { target: { value: v } }) }
  for (const bad of ['a/b/c', '/repo', 'owner/', ' ', 'https://github.com/o/r']) {
    setRepo(bad)
    fireEvent.click(document.getElementById('ghLoad')!)
    expect(fakeHook.load.mock.calls.length, `${bad} 不派发 load`).toBe(0)
    expect(document.getElementById('snackbar')!.className, `${bad} → snackbar 呈现`).toBe('snackbar show')
  }
  expect(document.getElementById('snackText')!.textContent).toBe('仓库需要「owner/repo」形式，已忽略本次 Load')
  setRepo('  bai/devanywhere-ui  ')
  fireEvent.click(document.getElementById('ghLoad')!)
  expect(fakeHook.load.mock.calls, 'trim 后的合法值放行').toStrictEqual([['bai', 'devanywhere-ui']])
})

test('Issues 拉取失败（8b-4b②）：hook 列错误 → snackbar 可见反馈（SSOT 未画错误态，不新画 DOM）', () => {
  fakeHook.install()
  hookMode.current = 'fake'
  productColumns = {
    open: fakeHook.column([], false, new Error('rate limit exceeded')),
    closed: fakeHook.column([], false),
  }
  fakeHook.columns = productColumns
  document.body.innerHTML = '<div id="canvas"></div>'
  render(<div id="paneBoardHost"><BoardSurface project={null} /><FeedbackHost /></div>)
  expect(document.getElementById('snackbar')!.className, '失败反馈可见').toBe('snackbar show')
  expect(document.getElementById('snackText')!.textContent).toBe('Issues 拉取失败：rate limit exceeded')
})

// ---------------- P3-6（8b-4b③）：#ghRepo 缺省仓 = 项目持久化配置回读 ----------------

test('P3-6 缺省仓回读：有配置 → owner/repo 进 #ghRepo 并驱动 Load；无配置 → 空输入（不显示硬编码假仓）+ Load 给格式反馈', () => {
  // 有配置（旧壳 GithubBoardPanel 同一持久层 githubBoard:config:<projectId>）：
  renderProduct([], [], false, { owner: 'acme', repo: 'widget' })
  expect((document.getElementById('ghRepo')! as HTMLInputElement).value, '持久化配置回读为缺省值').toBe('acme/widget')
  fireEvent.click(document.getElementById('ghLoad')!)
  expect(fakeHook.load, 'Load 消费回读值').toHaveBeenCalledWith('acme', 'widget')
  // 无配置：空输入（原硬编码 'bai/devanywhere-ui' 已清——规则五②），Load 走格式 snackbar。
  renderProduct([], [], false, null)
  const reinstalledLoad = fakeHook.load // install 重建 mock（上段的调用不并入本段计数）
  expect((document.getElementById('ghRepo')! as HTMLInputElement).value, '无配置 = 空串').toBe('')
  fireEvent.click(document.getElementById('ghLoad')!)
  expect(reinstalledLoad.mock.calls.length, '空输入不派发 load（格式反馈是唯一的反馈面）').toBe(0)
  expect(document.getElementById('snackText')!.textContent).toBe('仓库需要「owner/repo」形式，已忽略本次 Load')
})

// ---------------- 切片锚点：样式全来自生成切片（组件零样式规则） ----------------

test('s10-board.css / s06-chat.css / s15-dialogs.css 切片锚点在场（无 JS 参与）', () => {
  const s10 = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s10-board.css'), 'utf8')
  expect(s10.includes('.gh-banner.show{display:flex}')).toBeTruthy()
  expect(s10.includes('.gh-loadbar.show{display:flex}')).toBeTruthy()
  expect(s10.includes('.gh-card{'), 'ghCard 卡片规则在切片').toBeTruthy()
  expect(s10.includes('.lpill.alt{'), 'lpill 交替色在切片').toBeTruthy()
  const s06 = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s06-chat.css'), 'utf8')
  expect(s06.includes('.wave-svg{display:block}')).toBeTruthy()
  expect(s06.includes('.wavy-label{'), 'wavy-label 规则在切片（波浪动画 CSS 承担）').toBeTruthy()
  const s15 = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s15-dialogs.css'), 'utf8')
  expect(s15.includes('.dialog-layer.open{display:flex}')).toBeTruthy()
  expect(s15.includes('.dlg-scrim{')).toBeTruthy()
})

// ---------------- ToolPanes 挂载冒烟（board 路由 + demoBoard → #pane-board 有内容） ----------------

test('ToolPanes：board 路由 + demoBoard → .ghwrap 挂进 #pane-board（PanePortal，不改六 pane 骨架）', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"></div>'
  render(
    <>
      <ImmersiveLayer pane="board" projName="devanywhere-ui" nodeName="修复 Chat 流式 Markdown 抖动" />
      <ToolPanes
        route={{ name: 'tool', projectId: 'dui', tool: 'board' }}
        pane="board"
        projects={[]}
        demoBoard={{}}
      />
    </>,
  )
  expect(document.querySelector('#pane-board .ghwrap'), 'BoardSurface 经 PanePortal 挂进 #pane-board').toBeTruthy()
  expect(document.querySelector('#pane-board #ghCols'), '两列容器在 pane 里').toBeTruthy()
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  window.localStorage.clear() // P3-6 的配置种子按用例自清（不串用例）
  hookMode.current = 'fake'
  productColumns = null
  fakeHook.columns = null
  vi.restoreAllMocks()
})
