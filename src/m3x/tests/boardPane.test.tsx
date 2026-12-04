// src/m3x/tests/boardPane.test.tsx —— 第 6 期任务 5：GitHub 看板表面（BoardSurface + IssueDialog）。
// 事实源 = SSOT design-X1-refine-412.html：
// - 演示数据常量（tools/board/boardModel.ts 的 DEMO_BOARD，与 ghRender 的 GH_O/GH_C 同构）逐字段
//   比对 SSOT 字面（L2690-2691）；
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L1474-1497（.gh-toolbar 全家 / .gh-banner.show /
//   .gh-loadbar wave-svg + wavy-label / .gh-cols 两列 ghCard 模板 L2692 逐字符串）逐字符相等；
//   #dlgIssue（L1702-1712）由 IssueDialog 单件转录钉住（SSOT 里对话框是 #canvas 层元素，React 侧
//   经 createPortal 挂回 #canvas——服务端渲染不出 portal，机械对账因此分两截，落位裁定见
//   BoardSurface.tsx 头注与 states.ts 注释）；
// - pickBoardIssues 纯函数四条（L2695-2698：搜索标题子串或 #num 前缀、label 过滤、三键排序 + 方向翻转）；
// - 刷新不清空搜索与过滤（L2714）；#ghDir 方向翻转（L2713：data-asc + rotate(180deg)）；
// - Load 流程状态机（L2715-2718：show→禁用→收起，演示 = 固定 1300ms / RM 200ms）；
// - Issue 卡点击打开 #dlgIssue 且三字段回填（L2703-2707：num/title/label；Esc/遮罩/关闭钮收回）；
// - 产品模式消费 useGithubIssuesColumns（load/columns 接口面，逻辑层零改动）；
// - s10-board.css / s06-chat.css / s15-dialogs.css 切片锚点（组件零样式）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { BoardSurface } from '@/m3x/tools/board/BoardSurface'
import { IssueDialog } from '@/m3x/tools/board/IssueDialog'
import { DEMO_BOARD, DEMO_ISSUE, pickBoardIssues } from '@/m3x/tools/board/boardModel'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import type { GithubIssueView } from '@/shared/types'

// ToolPanes / fixture/states 静态引入 TerminalSurface → useShellRuntime → useShellTerminal →
// @xterm 全链；本文件不渲染终端表面，惰性桩把 @xterm 的 jsdom canvas 探针 stderr 挡掉
// （gitPane/filesPane 同款测试隔离口径；桩体不会被调用，仅断开模块图）。
vi.mock('@/modules/shell/hooks/useShellTerminal', () => ({
  useShellTerminal: () => ({ isInitialized: false, clearTerminalScreen() {}, disposeTerminal() {} }),
}))

// ---------------- 产品模式的注入桩（useGithubIssuesColumns 接口面，逻辑层零改动） ----------------

const { hookMode, fakeHook } = vi.hoisted(() => {
  const hookMode = { current: 'fake' as 'fake' | 'real' }
  const noop = () => {}
  const fakeHook = {
    load: null as unknown as ReturnType<typeof vi.fn>,
    columns: null as { open: Record<string, unknown>; closed: Record<string, unknown> } | null,
    install(): void {
      this.load = vi.fn(noop)
    },
    column(issues: unknown[], isLoading: boolean): Record<string, unknown> {
      return { issues, page: 1, hasMore: false, isLoading, error: null, loaded: issues.length > 0 || isLoading }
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

/** 产品模式挂载（先整表换入假 hook 载荷）。 */
const renderProduct = (openIssues: GithubIssueView[], closedIssues: GithubIssueView[] = [], isLoading = false): void => {
  fakeHook.install()
  hookMode.current = 'fake'
  productColumns = { open: fakeHook.column(openIssues, isLoading), closed: fakeHook.column(closedIssues, isLoading) }
  fakeHook.columns = productColumns
  // 产品模式同样先种 #canvas 宿主（#dlgIssue portal 落位）。
  document.body.innerHTML = '<div id="canvas"></div>'
  render(
    <div id="paneBoardHost">
      <BoardSurface />
    </div>,
  )
}

/** 演示模式挂载（先种 #canvas 宿主：#dlgIssue 经 createPortal 挂到 #canvas——SSOT L1702 同层）。 */
const mountBoard = (demo: { issueOpen?: boolean } = {}): void => {
  document.body.innerHTML = '<div id="canvas"></div>'
  render(<BoardSurface demo={demo} />)
}

// ---------------- 演示数据常量：SSOT GH_O/GH_C（L2690-2691）逐字段比对 ----------------

test('DEMO_BOARD = SSOT GH_O/GH_C 字面量（L2690-2691 逐字段）', () => {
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
  // #dlgIssue 的静态默认字段（SSOT L1705-1706 原文）。
  expect(DEMO_ISSUE).toStrictEqual({ num: '#214', state: 'Open', label: 'refactor', title: '会话列表虚拟化' })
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

// ---------------- 演示模式：DOM 与 SSOT L1474-1497 + L1702-1712（手抄）逐字符相等 ----------------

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

// #dlgIssue（L1702-1712）由 IssueDialog 单件转录钉住（SSOT 里对话框是 #canvas 层元素——React 侧
// 经 createPortal 挂回 #canvas，服务端渲染不出 portal，机械对账分两截；落位裁定见 BoardSurface 头注）。
test('IssueDialog 单件 DOM 与 SSOT L1702-1712（#dlgIssue 手抄，静态默认字段）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(IssueDialog, {
    num: '#214', state: 'Open', label: 'refactor', title: '会话列表虚拟化', onClose: () => {},
  }))
  expect(
    html,
  ).toBe(
    '<div class="dialog-layer" id="dlgIssue">'
    + '<div class="dlg-scrim" data-dlg-close=""></div>'
    + '<div class="dlg" role="dialog" aria-modal="true" aria-label="Issue 详情" style="width:min(600px,100%);max-height:min(640px,90%);overflow:auto">'
    + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="gh-num" style="font-size:13px" id="dlgIssueNum">#214</span><span class="statuschip ok" id="dlgIssueState">Open</span><span class="lpill" id="dlgIssueLabel">refactor</span></div>'
    + '<h3 style="margin-top:8px" id="dlgIssueTitle">会话列表虚拟化</h3>'
    + '<div class="dlg-body" style="margin-top:6px">长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。<br/>验收：长会话滚动稳定 60fps。</div>'
    + '<div class="set-sec">评论 · 2</div>'
    + '<div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-person"></use></svg></span><span class="rt"><span class="rn">bai</span><span class="rs">先用 IntersectionObserver 兜底，再看虚拟化收益。</span></span></div>'
    + '<div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-person"></use></svg></span><span class="rt"><span class="rn">lin</span><span class="rs">回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。</span></span></div>'
    + '<div class="dlg-actions"><button class="btn btn-text" data-dlg-close="">关闭</button><button class="btn btn-outlined sm" data-demo="">在 GitHub 查看</button></div>'
    + '</div>'
    + '</div>',
  )
})

test('ov.issue 装置（demo.issueOpen）：#dlgIssue 挂 #canvas 层且以 .open 直出（openDlg 同态）', () => {
  mountBoard({ issueOpen: true })
  const dlg = document.getElementById('dlgIssue')!
  expect(dlg, '对话框常驻 DOM（挂 #canvas——SSOT L1702 同层）').toBeTruthy()
  expect(dlg.parentElement!.id, 'portal 落位 = #canvas 直接子元素').toBe('canvas')
  expect(dlg.classList.contains('open'), '.open 直出（designSetup 的 openDlg 同态）').toBe(true)
  expect(document.getElementById('dlgIssueNum')!.textContent, '静态默认字段').toBe('#214')
  expect(document.querySelector('#pane-board .ghwrap') === null, '本用例直接挂 BoardSurface（.ghwrap 的 pane 落位由冒烟用例钉）').toBeTruthy()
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

// ---------------- 交互：Issue 卡 → #dlgIssue 三字段回填 + 开/关（L2703-2708） ----------------

test('Issue 卡点击：#dlgIssue 打开且 num/title/label 三字段回填（L2704-2707）', () => {
  mountBoard()
  const dlg = document.getElementById('dlgIssue')!
  expect(dlg.classList.contains('open'), '初始收起').toBe(false)
  const card = document.querySelector('#openList [data-num="192"]')! as HTMLElement
  fireEvent.click(card)
  expect(dlg.classList.contains('open'), 'openDlg 同态').toBe(true)
  // L2704-2706：textContent = data-* 原值（num 不带 #，SSOT 字面行为）
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('192')
  expect(document.getElementById('dlgIssueTitle')!.textContent).toBe('feat: i18n 第二语言 en')
  expect(document.getElementById('dlgIssueLabel')!.textContent).toBe('feature')
  expect(document.getElementById('dlgIssueState')!.textContent).toBe('Open')
})

test('#dlgIssue 收起：Esc / 遮罩 / .dlg-actions 关闭钮（最小对话框三通道）', () => {
  mountBoard()
  const dlg = document.getElementById('dlgIssue')!
  // Esc（React 状态持有层 → Esc 必须经状态关闭，第 3 期任务 7 I1 裁定同款）
  fireEvent.click(document.querySelector('#openList [data-num="214"]')!)
  expect(dlg.classList.contains('open')).toBe(true)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(dlg.classList.contains('open'), 'Esc 经状态关闭').toBe(false)
  // 遮罩（data-dlg-close 的 .dlg-scrim）
  fireEvent.click(document.querySelector('#closedList [data-num="136"]')!)
  fireEvent.click(dlg.querySelector('.dlg-scrim')!)
  expect(dlg.classList.contains('open')).toBe(false)
  // 关闭钮（.dlg-actions 的 data-dlg-close）
  fireEvent.click(document.querySelector('#closedList [data-num="136"]')!)
  fireEvent.click(dlg.querySelector('.dlg-actions [data-dlg-close]')!)
  expect(dlg.classList.contains('open')).toBe(false)
})

// ---------------- 产品模式：消费 useGithubIssuesColumns（load/columns 接口面） ----------------

test('产品模式：columns 数据渲染两列 + Load 派发 hook.load(owner/repo)（#ghRepo 解析）+ 加载中 loadbar show/禁用', () => {
  renderProduct(
    [productIssue({ number: 301, title: 'feat: 产品模式看板', labels: [{ name: 'feature', color: null }] })],
    [productIssue({ number: 260, title: 'fix: 产品列已关闭', state: 'closed', comments: 1 })],
  )
  const cards = () => [...document.querySelectorAll('#openList .gh-card')].map((c) => (c as HTMLElement).dataset.num)
  expect(cards()).toStrictEqual(['301'])
  expect(document.getElementById('cntOpen')!.textContent).toBe(' · 1')
  expect(document.getElementById('cntClosed')!.textContent).toBe(' · 1')
  expect(document.getElementById('dlgIssueNum')!.textContent, '初始字段 = 静态默认').toBe('#214')
  fireEvent.click(document.querySelector('#openList [data-num="301"]')!)
  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('301')
  expect(document.getElementById('dlgIssueTitle')!.textContent).toBe('feat: 产品模式看板')
  expect(document.getElementById('dlgIssueLabel')!.textContent).toBe('feature')
  // Load：hook.load 收到 #ghRepo 的 owner/repo 解析
  fireEvent.click(document.getElementById('ghLoad')!)
  expect(fakeHook.load).toHaveBeenCalledWith('bai', 'devanywhere-ui')
})

test('产品模式：columns.isLoading → loadbar show + Load 禁用（加载中态直出）', () => {
  renderProduct([], [], true)
  expect(document.getElementById('ghLoadBar')!.classList.contains('show')).toBe(true)
  expect((document.getElementById('ghLoad')! as HTMLButtonElement).disabled).toBe(true)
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
  hookMode.current = 'fake'
  productColumns = null
  fakeHook.columns = null
  vi.restoreAllMocks()
})
