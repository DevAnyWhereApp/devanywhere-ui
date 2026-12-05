// src/m3x/tools/board/BoardSurface.tsx —— GitHub 看板表面（X1-412 第 6 期任务 5）。
// DOM = SSOT design-X1-refine-412.html L1474-1497 的 React 化：.ghwrap > .gh-toolbar（#ghRepo/
// #ghLoad/#ghSearch/#ghLabel/#ghSort 两个 m3-select/#ghDir 方向/#ghRefresh）+ .gh-banner.show 只读
// 横幅 + .gh-loadbar（wave-svg + wavy-label；波浪是 CSS 动画，由 harness 冻结协议处理）+ .gh-cols
// 两列（gh-col-h 的 #cntOpen/#cntClosed 计数 + openList/closedList 的 ghCard——模板 L2692 逐字符串
// 移植，见 GhCard）。ID/class 名逐字符对照（DOM 契约 §4.2），组件零样式规则（样式全部来自生成的
// 切片 s10-board.css；wave-svg/wavy-label 来自 s06-chat.css）。
//
// 行为 = SSOT L2689-2717：搜索（L2710 input：标题子串或 #num 前缀——pickBoardIssues 字面移植）；
// label 过滤（L2711）；三键排序（L2712：更新时间=编号降序、编号/评论=升序）；方向翻转（L2713：
// data-asc ↔ rotate(180deg)）；刷新不清空搜索与过滤（L2714）；Load 流程（L2715-2718：loadbar
// show→按钮禁用→数据就绪收起——产品真实走 hook.load，演示 = 固定 1300ms / RM 200ms 定时）；Issue
// 卡点击打开 #dlgIssue 且回填（L2703-2707）。
// snack 车道口径：一律 console.info + 预留 onSnack 回调 prop（snackbar 本体随第 7 期 7.5 并轨）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 DEMO_BOARD 字面量（SSOT L2690-2691 的 GH_O/GH_C），不发网络请求；点卡后的
//   正文/评论按 SSOT 静态样例（DEMO_ISSUE，L1707-1710——原型点击后正文与评论不变）。
// - 产品模式：消费既有 useGithubIssuesColumns（src/modules/github-board/，逻辑层零改动——只消费
//   load/columns 接口面）；owner/repo 从 #ghRepo 输入解析（「owner/repo」格式，SSOT 行为）；列数据
//   经 toBoardIssues 映射进同一条 pickBoardIssues/GhCard 渲染路径；点卡载荷 body=null/comments=[]
// （收口批裁定：产品模式不把 SSOT 样例正文/评论挂在真实 issue 上；真实 detail 拉取不在收口范围，
// 旧 GithubIssueDetailModal 用的是 api.githubIssues.issue——见合并报告「后续」）。
//
// #dlgIssue 的落位与并轨（集成收口批 CP5 议程⑨）：对话框本体 = p7 的 overlays/IssueDialog
//（DialogLayer 基座，收起态不渲染 DOM；p6 的 tools/board 最小版已退役），开态留在本表面的局部
// 状态。SSOT 里它是 #canvas 的直接子元素（L1702，与 #dlgConfirm 等同层）——dialog-layer 的
// inset:0 尺寸、--cw/--frame-r 等自定义属性继承都挂在 #canvas 上；表面本体在 #pane-board 里，
// DialogLayer 是就地渲染（无 portal），若把对话框内联在 pane 内，l0.board 的 W1 会在 pane 根多出
// 元素、ov.issue 的 W2 会因继承链/定宽容器不同而翻（首轮 parity 24 例全红的两个指纹）。因此
// BoardShell 经 createPortal 挂到 #canvas（PanePortal 同款 uSES 手法；服务端渲染返回 null，SSR
// 静态对账只覆盖 .ghwrap，对话框标记由 dialogs.test/IssueState 钉住）；挂载点在开合之间保持
// 挂载（DialogLayer 的关闭还焦靠 open true→false 的 effect）。
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

import { IssueDialog, type IssueDialogIssue } from '@/m3x/overlays/IssueDialog'
import { useGithubIssuesColumns } from '@/modules/github-board/hooks/useGithubIssuesColumns'
import type { GithubIssueView, Project } from '@/shared/types'

import { DEMO_BOARD, DEMO_ISSUE, pickBoardIssues, type BoardIssue } from './boardModel'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。issueOpen 装置通道已随并轨退役
 * （ov.issue 归 p7 的 IssueState 直出——fixture/states.tsx）。 */
export type DemoBoard = Record<string, never>

export type BoardSurfaceProps = {
  /** 表面家族公共签名（产物清单 <BoardSurface project demo? />）；看板的 owner/repo 来自 #ghRepo
   * 输入（SSOT 行为），产品模式不读 project，演示模式忽略。 */
  project?: Project | null
  /** 演示模式 props（不传 = 产品模式）。 */
  demo?: DemoBoard
}

/** 卡点击的 #dlgIssue 载荷构造（L2703-2708 + 收口批 A3 裁定）：numText = data-num 原值（裸数字串）；
 * state 按列 Open/Closed（p6 口径，overlays 组件头注登记的 closed 映射）；label = 首个 label；
 * url 按 #ghRepo 的 owner/repo 解析（解析不出 = null，「在 GitHub 查看」不动）。 */
const issuePayloadOf = (x: BoardIssue, col: 'open' | 'closed', demoBody: string | null, demoComments: IssueDialogIssue['comments']): IssueDialogIssue => {
  const repo = repoOf()
  return {
    number: x.n,
    numText: String(x.n),
    title: x.t,
    state: col === 'open' ? 'Open' : 'Closed',
    label: x.l[0] ?? '',
    body: demoBody,
    url: repo ? `https://github.com/${repo[0]}/${repo[1]}/issues/${x.n}` : null,
    comments: demoComments,
  }
}

export function BoardSurface(props: BoardSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <BoardDemoSurface />
  }
  return <BoardProductSurface />
}

// ---------------- 演示模式：SSOT L2690-2691 字面量（不发请求） ----------------

function BoardDemoSurface(): JSX.Element {
  const [q, setQ] = useState('')
  const [label, setLabel] = useState('全部 label')
  const [sort, setSort] = useState('更新时间')
  const [asc, setAsc] = useState(false)
  const [loading, setLoading] = useState(false)
  // #dlgIssue 的开态留在看板（收口批 A1）；收起态不渲染 DOM（overlays 版 DialogLayer）。
  const [issue, setIssue] = useState<IssueDialogIssue | null>(null)
  // Load 的未决定时器（L2718 的 setTimeout）；卸载时清掉，避免收起回调落在已卸载实例上。
  const loadTimer = useRef<number | null>(null)
  useEffect(() => () => {
    if (loadTimer.current !== null) window.clearTimeout(loadTimer.current)
  }, [])

  // L2715-2718（演示档）：show→禁用→定时收起；RM（prefers-reduced-motion）时 200ms，否则 1300ms。
  const onLoad = (): void => {
    if (loading) return
    setLoading(true)
    const rm = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    loadTimer.current = window.setTimeout(() => {
      setLoading(false)
      console.info('已加载（演示数据 · perPage=30 · 波浪进度 = wavy progress）')
    }, rm ? 200 : 1300)
  }
  // L2714：刷新只重渲染（演示数据原地不动），不清空搜索与过滤。
  const onRefresh = (): void => {
    console.info('已刷新（不清空搜索与过滤——与代码一致）')
  }
  // L2703-2707：回填（numText = data-num 原值，不带 #——SSOT 字面行为）+ openDlg 同态；
  // 演示正文/评论 = SSOT 静态样例（DEMO_ISSUE 同源，原型点击后正文与评论不变）。
  const onOpenCard = (x: BoardIssue, col: 'open' | 'closed'): void => {
    setIssue(issuePayloadOf(x, col, DEMO_ISSUE.body, DEMO_ISSUE.comments.map((c) => ({ ...c }))))
  }
  const onCloseIssue = (): void => setIssue(null)

  return (
    <BoardShell
      open={pickBoardIssues(DEMO_BOARD.open, q.trim(), label, sort, asc)}
      closed={pickBoardIssues(DEMO_BOARD.closed, q.trim(), label, sort, asc)}
      loading={loading}
      asc={asc}
      issue={issue}
      onSearch={setQ}
      onLabel={setLabel}
      onSort={setSort}
      onDir={() => setAsc(!asc)}
      onLoad={onLoad}
      onRefresh={onRefresh}
      onOpenCard={onOpenCard}
      onCloseIssue={onCloseIssue}
    />
  )
}

// ---------------- 产品模式：真实两列数据（消费 useGithubIssuesColumns，逻辑层零改动） ----------------

/** GithubIssueView → BoardIssue（同一条 pickBoardIssues/GhCard 渲染路径）。 */
const toBoardIssues = (issues: readonly GithubIssueView[]): BoardIssue[] =>
  issues.map((i) => ({
    n: i.number,
    t: i.title,
    l: i.labels.map((l) => l.name),
    a: i.assignees[0] ?? '',
    c: i.comments,
  }))

/** #ghRepo 的「owner/repo」解析；格式不符返回 null（Load/刷新直接不动）。 */
const repoOf = (): readonly [string, string] | null => {
  const raw = (document.getElementById('ghRepo') as HTMLInputElement | null)?.value ?? ''
  const at = raw.indexOf('/')
  return at > 0 && at < raw.length - 1 ? [raw.slice(0, at), raw.slice(at + 1)] : null
}

function BoardProductSurface(): JSX.Element {
  const { columns, load } = useGithubIssuesColumns()
  const [q, setQ] = useState('')
  const [label, setLabel] = useState('全部 label')
  const [sort, setSort] = useState('更新时间')
  const [asc, setAsc] = useState(false)
  const [issue, setIssue] = useState<IssueDialogIssue | null>(null)
  // Load 流程（SSOT L2715-2718 同态，收起条件 = hook 两列 isLoading 双落）：点下 pendingLoad 置位
  // （show + 禁用立即直出），hook 拉完（isLoading 双落）后收起。清位走渲染期调整（React 官方的
  // 「props 变更时调整 state」模式——ToolPanes 的 visited 同款；不经 effect，避免 setState-in-effect）。
  const [pendingLoad, setPendingLoad] = useState(false)
  const hookLoading = columns.open.isLoading || columns.closed.isLoading
  if (pendingLoad && !hookLoading) setPendingLoad(false)
  const loading = pendingLoad || hookLoading

  const onLoad = (): void => {
    const repo = repoOf()
    if (!repo) {
      console.warn('[board] #ghRepo 需要「owner/repo」形式，已忽略本次 Load')
      return
    }
    setPendingLoad(true)
    load(repo[0], repo[1])
  }
  // 产品刷新 = 重拉两列（GithubBoardPanel.refresh 同语义）；搜索与过滤是 React 状态，天然不清空
  // （L2714 语义）。产品 snack 通道随 7.5 并轨（P3-1 缝，GitSurface 同款）。
  const onRefresh = (): void => {
    const repo = repoOf()
    if (!repo) return
    load(repo[0], repo[1])
  }
  const onOpenCard = (x: BoardIssue, col: 'open' | 'closed'): void => {
    // 产品模式不挂 SSOT 样例正文/评论（收口批裁定：body=null / comments=[]；真实 detail 拉取
    // 属「后续」——旧 GithubIssueDetailModal 用 api.githubIssues.issue，见合并报告）。
    setIssue(issuePayloadOf(x, col, null, []))
  }
  const onCloseIssue = (): void => setIssue(null)

  return (
    <BoardShell
      open={pickBoardIssues(toBoardIssues(columns.open.issues), q.trim(), label, sort, asc)}
      closed={pickBoardIssues(toBoardIssues(columns.closed.issues), q.trim(), label, sort, asc)}
      loading={loading}
      asc={asc}
      issue={issue}
      onSearch={setQ}
      onLabel={setLabel}
      onSort={setSort}
      onDir={() => setAsc(!asc)}
      onLoad={onLoad}
      onRefresh={onRefresh}
      onOpenCard={onOpenCard}
      onCloseIssue={onCloseIssue}
    />
  )
}

// ---------------- 共享渲染壳 + ghCard 模板移植（SSOT L1474-1497 / L2692，两模式同一 DOM） ----------------

type BoardShellActions = {
  onSearch: (v: string) => void
  onLabel: (v: string) => void
  onSort: (v: string) => void
  onDir: () => void
  onLoad: () => void
  onRefresh: () => void
  onOpenCard: (x: BoardIssue, col: 'open' | 'closed') => void
  onCloseIssue: () => void
}

type BoardShellProps = {
  open: readonly BoardIssue[]
  closed: readonly BoardIssue[]
  loading: boolean
  asc: boolean
  issue: IssueDialogIssue | null
} & BoardShellActions

const GhCard = ({ x, col, onOpen }: { x: BoardIssue; col: 'open' | 'closed'; onOpen: BoardShellActions['onOpenCard'] }): JSX.Element => (
  // ghCard 模板（SSOT L2692）逐字符串移植：data-title/title 走同款引号剥离（replace(/"/g,'')）；
  // gh-num/@as 的内插一律单串模板字面量（W2 相位漂移教训，单一文本节点）。
  <button
    className="gh-card"
    data-issue=""
    data-num={x.n}
    data-title={x.t.replace(/"/g, '')}
    data-label={x.l[0] ?? ''}
    title={x.t.replace(/"/g, '')}
    onClick={() => onOpen(x, col)}
  >
    <span className="gh-num">{`#${x.n}`}</span>
    <span className="gh-title">{x.t}</span>
    <span className="gh-meta">
      {x.l.map((l, i) => (
        <span key={`${i}.${l}`} className={i % 2 ? 'lpill alt' : 'lpill'}>{l}</span>
      ))}
      <span className="gh-as">{`@${x.a}`}</span>
      <span className="gh-cmts"><svg className="ic s14"><use href="#i-chat" /></svg>{x.c}</span>
    </span>
  </button>
)

const BoardShell = ({
  open, closed, loading, asc, issue, onSearch, onLabel, onSort, onDir, onLoad, onRefresh, onOpenCard, onCloseIssue,
}: BoardShellProps): JSX.Element => {
  // #dlgIssue 挂到 #canvas（SSOT L1702 同层；uSES 快照在每次提交后复查，宿主出现即重挂——
  // PanePortal 同款手法；服务端快照恒 null，SSR 不产出对话框标记）。
  const canvasHost = useSyncExternalStore(
    subscribeCanvas,
    () => document.getElementById('canvas'),
    () => null,
  )
  return (
    <>
    <div className="ghwrap">
      <div className="gh-toolbar">
        {/* SSOT L1475-1481：输入/select 皆非受控（DOM 持值，重渲染不丢；SSOT 同为 DOM 值驱动）。 */}
        <input id="ghRepo" name="ghRepo" defaultValue="bai/devanywhere-ui" aria-label="owner/repo" title="owner/repo" style={{ minWidth: '0', flex: 1, maxWidth: '220px' }} />
        <button className="btn btn-filled sm" id="ghLoad" disabled={loading} onClick={onLoad}>
          <svg className="ic s16"><use href="#i-download" /></svg>
          Load
        </button>
        <input id="ghSearch" name="ghSearch" placeholder="搜索 issue…" aria-label="搜索 issue" style={{ minWidth: '0', flex: 1 }} onChange={(e) => onSearch(e.target.value)} />
        <select className="m3-select" id="ghLabel" name="ghLabel" aria-label="按 label 过滤" onChange={(e) => onLabel(e.target.value)}>
          <option>全部 label</option>
          <option>bug</option>
          <option>feature</option>
          <option>refactor</option>
          <option>chore</option>
        </select>
        <select className="m3-select" id="ghSort" name="ghSort" aria-label="排序" onChange={(e) => onSort(e.target.value)}>
          <option>更新时间</option>
          <option>编号</option>
          <option>评论</option>
        </select>
        {/* L2713：asc ↔ data-asc 与 rotate(180deg) 同步（初始 data-asc="0"、无内联 transform）。 */}
        <button className="icon-btn small" id="ghDir" data-asc={asc ? '1' : '0'} title="排序方向" aria-label="排序方向" style={asc ? { transform: 'rotate(180deg)' } : undefined} onClick={onDir}>
          <svg className="ic s16"><use href="#i-down" /></svg>
        </button>
        <button className="icon-btn small" id="ghRefresh" title="刷新（不清空搜索与过滤）" aria-label="刷新" onClick={onRefresh}>
          <svg className="ic s16"><use href="#i-refresh" /></svg>
        </button>
      </div>
      {/* SSOT L1483：只读横幅原文（.show 常显）。 */}
      <div className="gh-banner show" id="ghBanner">
        <svg className="ic s16"><use href="#i-key" /></svg>
        只读看板 · Phase 1 · 每页 30 条（perPage=30）· 完整读写需配置 GitHub 令牌（设置 → GitHub 令牌）
      </div>
      {/* SSOT L1484-1487：loadbar（wave-svg 内联 viewBox/path d 逐字；波浪动画由切片 CSS 承担）。 */}
      <div className={loading ? 'gh-loadbar show' : 'gh-loadbar'} id="ghLoadBar" role="status" aria-label="加载中">
        <svg className="wave-svg" width={72} height={16} viewBox="0 0 72 16" aria-hidden="true">
          <path className="wave-path" style={{ stroke: 'var(--primary)' }} d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0" />
        </svg>
        <span className="wavy-label">正在加载 issues（GitHub API · perPage=30）…</span>
      </div>
      {/* SSOT L1488-1497：两列 + 计数（计数内插单串模板字面量——单一文本节点，W2 防复发）。 */}
      <div className="gh-cols" id="ghCols">
        <div className="gh-col">
          <div className="gh-col-h"><span className="cdot" />Open<span className="ccount" id="cntOpen">{` · ${open.length}`}</span></div>
          <div id="openList" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {open.map((x) => <GhCard key={x.n} x={x} col="open" onOpen={onOpenCard} />)}
          </div>
        </div>
        <div className="gh-col closed">
          <div className="gh-col-h"><span className="cdot" />Closed<span className="ccount" id="cntClosed">{` · ${closed.length}`}</span></div>
          <div id="closedList" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {closed.map((x) => <GhCard key={x.n} x={x} col="closed" onOpen={onOpenCard} />)}
          </div>
        </div>
      </div>
    </div>
    {/* #dlgIssue 挂 #canvas 层（SSOT L1702 同层；overlays 版 DialogLayer 基座，收起态不渲染 DOM）：
          挂载点在开合之间保持挂载（关闭还焦靠 open true→false 的 effect）。 */}
      {canvasHost && createPortal(
        <IssueDialog
          open={issue !== null}
          issue={issue}
          onClose={onCloseIssue}
        />,
        canvasHost,
      )}
    </>
  )
}

// 宿主出现/消失不来自可订阅的事件流：uSES 在每次提交后复查 getSnapshot（PanePortal 同款注释）。
const subscribeCanvas = (): (() => void) => () => {}
