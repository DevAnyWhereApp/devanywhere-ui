// src/m3x/tools/board/BoardSurface.tsx —— GitHub 看板表面（X1-412 第 6 期任务 5）。
// DOM = SSOT design-X1-refine-412.html L1474-1497 的 React 化：.ghwrap > .gh-toolbar（#ghRepo/
// #ghLoad/#ghSearch/#ghLabel/#ghSort 两个 m3-select/#ghDir 方向/#ghRefresh）+ .gh-banner.show 只读
// 横幅 + .gh-loadbar（wave-svg + wavy-label；波浪是 CSS 动画，由 harness 冻结协议处理）+ .gh-cols
// 两列（gh-col-h 的 #cntOpen/#cntClosed 计数 + openList/closedList 的 ghCard——模板 L2692 逐字符串
// 移植，见 GhCard）。ID/class 名逐字符对照（DOM 契约 §4.2），组件零样式规则（样式全部来自生成的
// 切片 s10-board.css；wave-svg/wavy-label 来自 s06-chat.css）。
//
// 行为 = SSOT L2689-2717：搜索（L2710 input：标题子串或 #num 前缀——pickBoardIssues 移植；搜索
// 大小写口径 8b-4b② 按 GithubBoardPanel 更正为不敏感，见 boardModel.ts）；label 过滤（L2711）；
// 三键排序（L2712：更新时间=编号降序、编号/评论=升序）；方向翻转（L2713：data-asc ↔
// rotate(180deg)）；刷新不清空搜索与过滤（L2714）；Load 流程（L2715-2718：loadbar show→按钮禁用
// →数据就绪收起——产品真实走 hook.load，演示 = 固定 1300ms / RM 200ms 定时）；Issue 卡点击打开
// #dlgIssue 且回填（L2703-2707）。
// snack 车道口径（8b-4b② 收口）：统一反馈接 @/m3x/overlays/feedback 的 showSnackbar（模块级
// store 唯一入口，App 已挂 FeedbackHost——只消费）——产品路径的反馈走 snackbar（#ghRepo 格式
// 不符、Issues 拉取失败），演示模式保留 console.info（非产品路径形态）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 DEMO_BOARD 字面量（SSOT L2690-2691 的 GH_O/GH_C），不发网络请求；点卡后的
//   正文/评论按 SSOT 静态样例（DEMO_ISSUE，L1707-1710——原型点击后正文与评论不变）。
// - 产品模式：消费既有 useGithubIssuesColumns（src/modules/github-board/，逻辑层零改动——只消费
//   load/columns 接口面）；owner/repo 从 #ghRepo 输入解析（「owner/repo」格式，SSOT 行为；8b-4b②
//   repoOf 边界修复 = trim 后严格「owner/repo」，多斜杠/空段/URL 一律 null）；列数据经
//   toBoardIssues 映射进同一条 pickBoardIssues/GhCard 渲染路径。**Issue 详情（8b-4b② 首项）**：
//   点卡即开（卡面真值：编号/标题（剥引号——批 1 评审 P3-3）/label/列状态），详情经既有
//   api.githubIssues.issue（旧 GithubIssueDetailModal 同款出口，src/modules/github-board/ 既有
//   hook 链的取数通道）拉正文/评论真值，到达后合并进开着的对话框；拉取未到/失败显示「—」
//   （body=null / comments=null——IssueDialog 的 8b-4b② 语义），不显示假数据；状态 chip 用
//   detail 回包的真实 state（批 1 评审 P3-4）。**product prop（P3-6）已接线（8b-4b③
//   lane/8b4b3 2026-12-12）**：ToolPanes 传宿主项目，产品面的 #ghRepo 缺省仓从硬编码
//   'bai/devanywhere-ui' 换成 loadGithubBoardConfig(project.projectId) 回读（清一处 R-13 邻类
//   假数据——规则五②；无持久化配置 = 空输入，Load/刷新给格式 snackbar）；输入本体不动
//   （不受控、defaultValue 只在挂载时落），演示模式 defaultValue 不动（l0.board 对账逐字不变）。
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

import { showSnackbar } from '@/m3x/overlays/feedback'
import { IssueDialog, type IssueDialogComment, type IssueDialogIssue } from '@/m3x/overlays/IssueDialog'
import { useGithubIssuesColumns } from '@/modules/github-board/hooks/useGithubIssuesColumns'
import { loadGithubBoardConfig } from '@/modules/github-board/githubBoardStorage'
import { api, readApiJson } from '@/shared/api'
import type { GithubIssueDetail, GithubIssueView, Project } from '@/shared/types'

import { DEMO_BOARD, DEMO_ISSUE, pickBoardIssues, type BoardIssue } from './boardModel'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。issueOpen 装置通道已随并轨退役
 * （ov.issue 归 p7 的 IssueState 直出——fixture/states.tsx）。 */
export type DemoBoard = Record<string, never>

export type BoardSurfaceProps = {
  /** 表面家族公共签名（产物清单 <BoardSurface project demo? />）；P3-6（8b-4b③）起产品模式读
   *  project——#ghRepo 缺省仓经 loadGithubBoardConfig(projectId) 回读；演示模式忽略。 */
  project?: Project | null
  /** 演示模式 props（不传 = 产品模式）。 */
  demo?: DemoBoard
}

/** 卡点击的 #dlgIssue 载荷构造（L2703-2708 + 收口批 A3 裁定）：numText = data-num 原值（裸数字串）；
 * state 按列 Open/Closed（p6 口径，overlays 组件头注登记的 closed 映射；产品模式 detail 回包后
 * 换真实 state——P3-4）；label = 首个 label；title 剥引号（P3-3：GhCard 的 data-title/title 走
 * 同款 replace(/"/g,'')，对话框标题回填原来漏了——8b-4b② 补齐）；url 按 #ghRepo 的 owner/repo
 * 解析（解析不出 = null，「在 GitHub 查看」不动）。comments：演示 = SSOT 静态样例数组；产品 =
 * null（详情未到/失败 =「评论 · —」，IssueDialog 8b-4b② 语义）。 */
const issuePayloadOf = (x: BoardIssue, col: 'open' | 'closed', demoBody: string | null, demoComments: IssueDialogComment[] | null): IssueDialogIssue => {
  const repo = repoOf()
  return {
    number: x.n,
    numText: String(x.n),
    title: x.t.replace(/"/g, ''),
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
  return <BoardProductSurface project={props.project ?? null} />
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
      repoSeed="bai/devanywhere-ui"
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

/** #ghRepo 的「owner/repo」解析；格式不符返回 null（Load/刷新直接不动）。
 * 8b-4b② 边界修复（HANDOFF L136 的 repoOf 边界输入；定位勘正：函数在 BoardSurface 本地，不在
 * viewmodels.ts——报告登记）：trim 后严格「owner/repo」——两侧无空白、无多余「/」（owner/repo
 * 名都不含斜杠），首尾斜杠、多斜杠（'a/b/c'）、空段、完整 URL（'https://github.com/o/r'）一律
 * null。旧实现按第一个「/」切片：不 trim（前后空格进 owner/repo）、'a/b/c' 切出 repo='b/c'。 */
const repoOf = (): readonly [string, string] | null => {
  const raw = (document.getElementById('ghRepo') as HTMLInputElement | null)?.value ?? ''
  const m = /^([^/\s]+)\/([^/\s]+)$/.exec(raw.trim())
  return m ? [m[1], m[2]] : null
}

function BoardProductSurface({ project }: { project: Project | null }): JSX.Element {
  const { columns, load } = useGithubIssuesColumns()
  // P3-6（8b-4b③）：#ghRepo 的缺省仓 = 该项目持久化的 owner/repo（localStorage 的
  // githubBoard:config:<projectId>，旧壳 GithubBoardPanel 同一持久层——src/modules 既有出口只消费）；
  // 无配置 = 空输入（不落硬编码假仓——规则五②，Load/刷新走 repoOf 的格式 snackbar）。挂载时读
  // 一次（defaultValue 只在挂载落——不受控输入本体不动；面板不随项目 key 重建是 ToolPanes 的
  // 迁移期口径，换项目后输入保持用户上次的值）。
  const [repoSeed] = useState(() => {
    const config = project ? loadGithubBoardConfig(project.projectId) : null
    return config ? `${config.owner}/${config.repo}` : ''
  })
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
      // 8b-4b②：产品反馈走统一 snackbar（原 console.warn 用户不可见——演示模式才保留 console 口径）。
      showSnackbar('仓库需要「owner/repo」形式，已忽略本次 Load')
      return
    }
    setPendingLoad(true)
    load(repo[0], repo[1])
  }
  // 产品刷新 = 重拉两列（GithubBoardPanel.refresh 同语义）；搜索与过滤是 React 状态，天然不清空
  // （L2714 语义）。刷新时格式不符同样给出可见反馈（原实现静默 return）。
  const onRefresh = (): void => {
    const repo = repoOf()
    if (!repo) {
      showSnackbar('仓库需要「owner/repo」形式，已忽略本次刷新')
      return
    }
    load(repo[0], repo[1])
  }
  const onOpenCard = (x: BoardIssue, col: 'open' | 'closed'): void => {
    // 产品模式不挂 SSOT 样例正文/评论（收口批裁定）：点卡即开（卡面真值），comments=null =
    // 「详情未到」；真值由下方 detail effect 拉取后合并（8b-4b② 首项——旧 GithubIssueDetailModal
    // 同款 api.githubIssues.issue 出口）。拉取失败停在「—」（body=null / comments=null）。
    setIssue(issuePayloadOf(x, col, null, null))
  }
  const onCloseIssue = (): void => setIssue(null)

  // ---- Issue 详情真值（8b-4b② 首项）：api.githubIssues.issue（既有出口）拉正文/评论/真实状态，
  // 到达后合并进开着的对话框。递增序号丢弃旧响应（useGithubIssuesColumns 的 loadId 同款手法——
  // 连点两卡时后到先走）；失败静默停在「—」（规则五②：不显示假数据）。
  const openNumber = issue?.number ?? null
  const detailSeqRef = useRef(0)
  useEffect(() => {
    if (openNumber === null) return
    const repo = repoOf()
    if (!repo) return
    const seq = ++detailSeqRef.current
    api.githubIssues
      .issue(repo[0], repo[1], openNumber)
      .then((response) => readApiJson<GithubIssueDetail & { success: true }>(response))
      .then((data) => {
        if (seq !== detailSeqRef.current) return
        setIssue((prev) =>
          prev !== null && prev.number === openNumber
            ? {
                ...prev,
                body: data.issue.body,
                // P3-4：状态 chip 反映真实状态——detail 回包的 state（GitHub 的 open/closed）换
                // 展示文案；列映射只是 detail 到达前的即时值。
                state: data.issue.state.trim().toLowerCase() === 'open' ? 'Open' : 'Closed',
                comments: data.comments.map((c) => ({ user: c.user, body: c.body })),
              }
            : prev,
        )
      })
      .catch(() => {
        // 拉取失败：保持「—」（body=null / comments=null 已在点卡载荷上），不打假数据。
      })
  }, [openNumber])

  // ---- Issues 拉取失败的用户可见反馈（8b-4b② snackbar 面）：SSOT 未画错误态（不新画 DOM），
  // 统一反馈是既有通道。error 对象每次失败新建（hook 的 ApiRequestError），空依赖陷阱不存在。
  useEffect(() => {
    const error = columns.open.error ?? columns.closed.error
    if (error) showSnackbar(`Issues 拉取失败：${error.message}`)
  }, [columns.open.error, columns.closed.error])

  return (
    <BoardShell
      open={pickBoardIssues(toBoardIssues(columns.open.issues), q.trim(), label, sort, asc)}
      closed={pickBoardIssues(toBoardIssues(columns.closed.issues), q.trim(), label, sort, asc)}
      loading={loading}
      asc={asc}
      issue={issue}
      repoSeed={repoSeed}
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
  /** #ghRepo 的缺省值（SSOT L1476 字面 'bai/devanywhere-ui'）：演示模式 = 字面（l0.board 对账
   *  逐字不变）；产品模式 = 项目持久化配置回读（P3-6，无配置 = 空串）。 */
  repoSeed: string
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
  open, closed, loading, asc, issue, repoSeed, onSearch, onLabel, onSort, onDir, onLoad, onRefresh, onOpenCard, onCloseIssue,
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
        {/* SSOT L1475-1481：输入/select 皆非受控（DOM 持值，重渲染不丢；SSOT 同为 DOM 值驱动）。
            defaultValue：演示模式 = SSOT 字面 'bai/devanywhere-ui'（l0.board 对账逐字，BoardDemoSurface
            传入）；产品模式 = 项目持久化配置回读（P3-6，BoardProductSurface 传入），无配置 = 空串。 */}
        <input id="ghRepo" name="ghRepo" defaultValue={repoSeed} aria-label="owner/repo" title="owner/repo" style={{ minWidth: '0', flex: 1, maxWidth: '220px' }} />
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
