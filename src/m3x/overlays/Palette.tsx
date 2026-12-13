// src/m3x/overlays/Palette.tsx —— 第 7 期任务 7（= §7.5 任务 7.7）：⌘K 空间搜索。
//
// DOM 契约（组件零样式；全部视觉样式来自切片 s14-search.css）：#searchview 逐元素转录
// SSOT L1557–1564（.sv-bar：搜索图标 + #svInput + .kbd Esc；#svBody 由条目列表渲染）。
// 条目模板照 buildPalette 的渲染段 L2821–2826：button.sv-item[data-pi] > svg.ic > use + label
// 文本 + span.sub；data-pi 是含分区标题的扁平下标（SSOT PAL 数组的原始 index，W1 比 data-*）。
//
// 脚本移植（SSOT L2793–2851 逐函数，React 化的两处差异与既定裁定一致）：
// - buildPalette（L2796–2826）→ buildPaletteItems（纯数据组装，分区标题 = {sec} 项穿插在
//   条目之间，顺序照 L2798–2820 逐区）+ 组件的 useMemo 渲染。SSOT 的懒构建（首次 open 才
//   buildPalette）不需要：条目列表按数据源 useMemo，无副作用。
// - togglePalette（L2841–2846）→ open 状态在 App（paletteOpen），本组件吃 open prop；
//   「开时清空输入、重跑空过滤、聚焦 #svInput」（L2845）在 open 翻转时做——过滤本身由
//   query 状态直推导（paletteFilter L2834–2839 的等价：q.trim().toLowerCase() 对条目
//   textContent（= label+sub）做子串匹配，命中 flex / 不命中 none；分区标题不过滤）。
// - paletteGo（L2829–2833）→ goItem：先 onToggle(false)（状态关闭，同 Esc ③/④ 的纪律——
//   摘类会让 DOM 与状态失配）再 it.go()。
// - Enter（L2847–2849）→ #svInput 上的 keydown，触发第一个未隐藏条目。
// - Git / 文件 / 提交 · 分支三个 provider 是可选的（PaletteProviders.git?/files?/commits?）。
//   8b-4b②（2026-12-12）起产品入口注册 Git 分区（makePaletteProviders 内：fetch/pull/push 三个
//   快捷动作，go = 现役 openTool('git')——SSOT L2810-2813 的分区本体；原型 snack 文案带「演示」
//   字样属演示样例，产品不显示假文案，go 落到 Git 面的真实动作钮上）。8b-4b③ 跟进小批
//   （lane/8b4b3，2026-12-12）起文件 / 提交 · 分支两分区注册：真实数据（项目文件树路径 /
//   api 快照的提交·当前分支）由 App 的 paletteProviders 组装点门控注入（deps.files / deps.gitSnapshot，
//   ⌘K 打开才取——lane/8b4b-board 报告 §3 BLOCKED 的接续），两 provider 恒注册、分区标题无条件
//   穿插（与 Git 分区一致）；数据未到 = 分区空（只有标题），不显示假数据（规则五②）。固定装置
//   喂 SSOT 同值演示数据做对账（fixture/states.tsx PaletteState 的同名键覆盖本文件的注册，对账
//   DOM 不变）。
//
// C18 任务 8b（sup-01 c18-search-*，CP2 批准的补稿）：.sv-modes 四模式（画布节点 / 最近对话 /
// 对话内容 / 已归档，sup-01 L3546-3550 逐字）+ 三个模式列表块（.sup-sv-recent / .sup-sv-content /
// .sup-sv-archived，sup-01 L3552-3574 的行模板，数据经 modeData 注入）。模式是受控状态（mode prop，
// open 状态同款——App 持有，404 卡的「查看已归档」要直接开进已归档模式）；可见性走 PROP-007 的
// data-sup 通道：App 在「面板开且处于对应模式」时经 useSupState override 设 #canvas[data-sup=
// "c18-search-*"]，s22-sup.css 的切片规则放出行块、隐去画布节点列表、点亮当前模式胶囊——产品与
// 对账两侧同机制，CSS 一字不改。模式块只在对应模式渲染（画布节点模式下不进 DOM——[data-sup] .sup
// 的基线隐藏规则只在 data-sup 在场时生效，无属性时块会裸露）。画布节点列表的内联 display（ov.palette
// 对账要求的空过滤样式）只在画布节点模式写——模式态下若仍写 display:flex，L181 的隐藏规则
// （无 !important）压不过内联样式，两侧就分叉了。
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'

import type { ConstellationVM, NodeVM, ToolVM } from '@/m3x/viewmodels'

/** C18 任务 8b：⌘K 的四个范围（sup-01 data-svmode 逐字）。 */
export type PaletteMode = 'nodes' | 'recent' | 'content' | 'archived'

/** 「最近对话」行（sup-01 c18-search-recent 的 button.sv-item 行模板）。 */
export type PaletteRecentItem = { sessionId: string; icon: string; label: string; sub: string; go: () => void }

/** 「对话内容」命中行（sup-01 button.sv-hit：sh-t 正文分段（hl = .sv-hl 高亮段）+ sub 注）。 */
export type PaletteContentHit = {
  parts: ReadonlyArray<{ text: string; hl?: boolean }>
  sub: string
  go: () => void
}
/** 「对话内容」的会话分组（sup-01 的 .sv-sec 会话头 + 组内 .sv-hit）。 */
export type PaletteContentGroup = { sec: string; hits: ReadonlyArray<PaletteContentHit> }

/** 「已归档」行（sup-01 的 div.sv-item + .sv-act 行内「恢复」）。 */
export type PaletteArchivedItem = { id: string; icon: string; label: string; sub: string; onRestore: () => void }

/** 三个模式列表的数据源（App 经 usePaletteModes 注入真实数据；固定装置喂 sup-01 同值演示）。
 *  某模式缺数据时该模式块不渲染（规则五第 2 条：产品不显示假数据——对话内容的数据出口
 *  BLOCKED 期间产品侧没有 content 数据，模式胶囊可切、列表为空）。 */
export type PaletteModeData = {
  recent?: { items: ReadonlyArray<PaletteRecentItem>; hasMore: boolean; onLoadEarlier?: () => void }
  content?: { matched: number; scanned: number; elapsed?: string; groups: ReadonlyArray<PaletteContentGroup> }
  archived?: { sessions: ReadonlyArray<PaletteArchivedItem>; projects: ReadonlyArray<PaletteArchivedItem> }
}

/** SSOT PAL 条目（L2799 起）：icon/label/sub/go；sec 字段按计划 Produces 接口保留（分区标题是独立项）。 */
export type PaletteItem = { sec?: string; icon: string; label: string; sub: string; go: () => void }

/** SSOT PAL 的分区标题项（L2798：PAL.push({sec:'操作'}) 等）。 */
export type PaletteSection = { sec: string }

export type PaletteEntry = PaletteSection | PaletteItem

/** buildPaletteItems 的数据源：星座 VM（项目/会话）与工具节点（FIXED_TOOLS）。 */
export type PaletteSources = {
  projects: ReadonlyArray<ConstellationVM>
  tools: ReadonlyArray<ToolVM>
}

/** 文件分区的真实数据源（8b-4b③：App 组装点经 useFileTreeData 的 paletteOpen 门控实例注入）。
 *  paths = 项目文件树的 DFS 文件路径展开（目录不进行——SSOT 文件行是文件路径形状，L2814-2815）。 */
export type PaletteFilesData = { projectId: string; paths: ReadonlyArray<string> }

/** 提交 · 分支分区的真实数据源（8b-4b③：App 的 api 快照——api.git.branches / remoteStatus /
 *  commits limit 10，⌘K 打开才取）。currentBranch 出自 remote-status 回包的 branch 字段
 *  （服务端 getCurrentBranchName 真值）；hash 截 7 位 + message 首行拼行文案（SSOT L2818 的
 *  「a3f21c7 fix: 流式渲染抖动」形状）。 */
export type PaletteGitSnapshot = {
  projectId: string
  currentBranch: string
  /** 本地分支快照（上限 12 登记口径；现行产品形状只出当前分支一行——非当前分支没有真实的
   *  ahead/behind，不造假 sub，〔仅当前分支〕见简报）。 */
  localBranches: ReadonlyArray<string>
  commits: ReadonlyArray<{ hash: string; message: string }>
}

/** 计划 Produces 接口：四个必选 provider + 第 6 期落地后注册的三个可选 provider。 */
export type PaletteProviders = {
  operations: () => PaletteItem[]      // 新建会话节点/新建终端/打开设置/切换主题/Bubble 演示
  projects: (sources: PaletteSources) => PaletteItem[] // 星座 · 项目（VM）
  sessions: (sources: PaletteSources) => PaletteItem[] // 会话节点（VM）
  tools: (sources: PaletteSources) => PaletteItem[]    // 工具节点（FIXED_TOOLS）
  git?: () => PaletteItem[]            // 第 6 期落地后注册
  files?: () => PaletteItem[]
  commits?: () => PaletteItem[]
}

const isPaletteSection = (en: PaletteEntry): en is PaletteSection =>
  (en as Partial<PaletteItem>).icon === undefined

// oxlint-disable-next-line react/only-export-components
export function buildPaletteItems(providers: PaletteProviders, sources: PaletteSources): PaletteEntry[] {
  // SSOT L2798–2820 逐区：操作（5 项）→ 星座 · 项目 → 会话节点 → 工具节点 → Git → 文件 → 提交 · 分支。
  // 分区标题无条件穿插（SSOT 的 PAL.push({sec:…}) 不看条目数）；工具区标题是 SSOT L2808 的
  // 写死字面量「工具节点 · devanywhere-ui」，逐字保留。
  const entries: PaletteEntry[] = []
  entries.push({ sec: '操作' })
  entries.push(...providers.operations())
  entries.push({ sec: '星座 · 项目' })
  entries.push(...providers.projects(sources))
  entries.push({ sec: '会话节点' })
  entries.push(...providers.sessions(sources))
  entries.push({ sec: '工具节点 · devanywhere-ui' })
  entries.push(...providers.tools(sources))
  if (providers.git) {
    entries.push({ sec: 'Git' })
    entries.push(...providers.git())
  }
  if (providers.files) {
    entries.push({ sec: '文件' })
    entries.push(...providers.files())
  }
  if (providers.commits) {
    entries.push({ sec: '提交 · 分支' })
    entries.push(...providers.commits())
  }
  return entries
}

/** 产品 provider 的现役回调（App 组装；固定装置传 no-op 喂同一数据段）。 */
export type PaletteProductDeps = {
  constellations: ReadonlyArray<ConstellationVM>
  tools: ReadonlyArray<ToolVM>
  /** 当前会话节点（SSOT state.node/state.proj）：Bubble 演示的 go 依据（无 → snack，L2803 文案）。 */
  currentSession: () => { node: NodeVM; proj: ConstellationVM } | null
  /** 现役等价回调：canvas.newSessionNode / fabAction('terminal')（dock FAB 的 terminal 分支）/
   *  dialogs.openDialog('settings') / 主题引擎循环切主题 / canvas.onBubbleRequest / showSnackbar。 */
  newSessionNode: () => void
  fabTerminal: () => void
  openSettings: () => void
  cycleTheme: () => void
  onBubble: (node: NodeVM, proj: ConstellationVM) => void
  notify: (message: string) => void
  /** useM3xNav 的 openProject / openNode / openTool（openTool 第二参照 SSOT 固定第一个项目；
   *  第三可选参 = 8b-4b③ 的 history hint——提交行 go 要落 Git 面的 history 视图，SSOT L2818
   *  的 switchGitView('history') 语义，见 useM3xNav）。 */
  openProject: (projectId: string) => void
  openNode: (sessionId: string) => void
  openTool: (toolId: string, projectId?: string, opts?: { gitView?: 'history' }) => void
  /** 文件分区数据源（8b-4b③；null/缺省 = 门控关或未拿到——分区只有标题）。 */
  files?: PaletteFilesData | null
  /** 提交 · 分支分区数据源（8b-4b③ 的 api 快照；null/缺省 = 同上）。 */
  gitSnapshot?: PaletteGitSnapshot | null
}

// 8b-4b③ 两分区的条目上限（登记口径，简报原文：文件 50 / 提交 10 / 本地分支 12）。上限落在本
// 文件（provider 是唯一的数据出口）；本地分支 12 是快照数据的防御性边界——现行形状只出当前分支
// 一行（deps.gitSnapshot.localBranches 的截断在 App 组装点，这里不再二次截）。
const PALETTE_FILES_CAP = 50
const PALETTE_COMMITS_CAP = 10

// oxlint-disable-next-line react/only-export-components
export function makePaletteProviders(deps: PaletteProductDeps): PaletteProviders {
  return {
    // SSOT L2799–2803 逐项（icon/label/sub 逐字），go 接现役回调
    operations: () => [
      { icon: 'i-add', label: '新建会话节点', sub: '画布', go: () => { deps.newSessionNode() } },
      { icon: 'i-sqterm', label: '新建终端', sub: 'Terminal v2', go: () => { deps.fabTerminal() } },
      { icon: 'i-gear', label: '打开设置', sub: '8 节', go: () => { deps.openSettings() } },
      { icon: 'i-palette', label: '切换主题', sub: 'spring/sky/lime/lilac', go: () => { deps.cycleTheme() } },
      { icon: 'i-bubble', label: 'Bubble 演示', sub: 'Bubbles 多任务', go: () => {
        const cur = deps.currentSession()
        if (cur) deps.onBubble(cur.node, cur.proj)
        else deps.notify('先进入一个会话节点') // SSOT L2803 文案逐字
      } },
    ],
    // SSOT L2805：sub = `<N> 会话`
    projects: (s) => s.projects.map((p) => ({
      icon: 'i-folder-open', label: p.name, sub: `${p.sessions.length} 会话`, go: () => { deps.openProject(p.id) },
    })),
    // SSOT L2807：icon = provIcon（VM 已折进 n.icon），sub = 所属项目名
    sessions: (s) => s.projects.flatMap((p) => p.sessions.map((n) => ({
      icon: n.icon, label: n.title, sub: p.name, go: () => { deps.openNode(n.id) },
    }))),
    // SSOT L2809：取 FIXED_TOOLS 的 icon/name/sub；openTool 第二参固定 PROJECTS[0]
    tools: (s) => s.tools.map((t) => ({
      icon: t.icon, label: t.name, sub: t.sub, go: () => { deps.openTool(t.id, s.projects[0]?.id) },
    })),
    // SSOT L2810-2813 逐项（icon/label/sub 逐字）：Git 分区的三个快捷动作（8b-4b② 注册——第 6 期
    // Git 面已落地）。go = 现役 openTool('git')（不带项目 = nav 缺省，SSOT 同参）；原型的
    // snack('已 fetch（演示）') 等文案是演示样例（「演示」二字不进产品，规则五②），产品落点 =
    // Git 面里真实的 fetch/pull/push 动作钮，不预支未发生的动作结果。
    git: () => [
      { icon: 'i-fetch', label: '从远程获取', sub: 'fetch', go: () => { deps.openTool('git') } },
      { icon: 'i-pull', label: '拉取', sub: 'pull', go: () => { deps.openTool('git') } },
      { icon: 'i-push', label: '推送', sub: 'push', go: () => { deps.openTool('git') } },
    ],
    // SSOT L2814-2815（8b-4b③ 注册）：文件分区，行形状 i-file/路径/打开 逐字，go = openTool('files',
    // 上下文项目)。真实数据 = App 门控注入的文件树路径（deps.files）；未拿到 = 空（分区只有标题，
    // 规则五②）。条目上限 50（PALETTE_FILES_CAP，登记口径）。
    files: () => (deps.files?.paths ?? []).slice(0, PALETTE_FILES_CAP).map((p) => ({
      icon: 'i-file', label: p, sub: '打开', go: () => { deps.openTool('files', deps.files!.projectId) },
    })),
    // SSOT L2817-2820（8b-4b③ 注册）：提交 · 分支分区。提交行 = i-commit/短 hash+首行/commit，
    // go = openTool('git', 项目, { gitView: 'history' })——SSOT 的 switchGitView('history') 语义
    // （L2818）经 nav 的一次性 hint 落到 Git 面（不进 URL）；分支行 = i-branch/名/当前，仅当前
    // 分支出行（非当前分支没有真实的 ahead/behind——不造假 sub，简报口径）；条目上限：提交 10
    // （PALETTE_COMMITS_CAP）。数据未到 = 空（分区只有标题）。
    commits: () => {
      const snap = deps.gitSnapshot
      const rows: PaletteItem[] = (snap?.commits ?? []).slice(0, PALETTE_COMMITS_CAP).map((c) => ({
        icon: 'i-commit',
        label: `${c.hash.slice(0, 7)} ${c.message.split('\n', 1)[0] ?? ''}`,
        sub: 'commit',
        go: () => { deps.openTool('git', snap!.projectId, { gitView: 'history' }) },
      }))
      if (snap?.currentBranch) {
        rows.push({ icon: 'i-branch', label: snap.currentBranch, sub: '当前', go: () => { deps.openTool('git', snap.projectId) } })
      }
      return rows
    },
  }
}

export type PaletteProps = {
  open: boolean
  providers: PaletteProviders
  sources: PaletteSources
  /** togglePalette（open 状态在持有方）：paletteGo 的「先关再 go」与 open 翻转都经它（SSOT L2829-2846）。 */
  onToggle: (force?: boolean) => void
  /** C18 任务 8b：当前范围（受控，缺省 'nodes'）。App 持有（404 卡直接开进已归档模式），
   *  并据它经 useSupState override 设 data-sup（成立条件 = 面板开且处于对应模式）。 */
  mode?: PaletteMode
  /** 范围胶囊点击（.sv-modes 的 role=tab；受控组件回抛，App setState）。 */
  onModeChange?: (mode: PaletteMode) => void
  /** 三个模式列表的数据源（缺省 = 该模式块不渲染）。 */
  modeData?: PaletteModeData
}

/** sup-01 L3547-3550 逐字：四枚胶囊的文案（data-svmode 顺序即 DOM 顺序）。 */
const MODE_PILLS: ReadonlyArray<{ id: PaletteMode; label: string }> = [
  { id: 'nodes', label: '画布节点' },
  { id: 'recent', label: '最近对话' },
  { id: 'content', label: '对话内容' },
  { id: 'archived', label: '已归档' },
]

// paletteFilter（L2834–2839）：q.trim().toLowerCase() 对条目 textContent（= label+sub，svg 无文本）
// 做子串匹配；空查询全命中。命中 'flex'、不命中 'none'——SSOT 对每个条目都写 style.display，
// 空过滤后全部带 display:flex（对账态逐条目带这个内联样式，照 SSOT 原样，不「优化」成只在隐藏时写）。
const paletteFilterHit = (q: string, it: PaletteItem): boolean => {
  const needle = q.trim().toLowerCase()
  return !needle || (it.label + it.sub).toLowerCase().includes(needle)
}

export function Palette({ open, providers, sources, onToggle, mode = 'nodes', onModeChange, modeData }: PaletteProps) {
  // 条目列表按数据源记忆化（批 6 浏览面板的教训：provider 只在 useMemo 里取数，不渲染期 setState）
  const entries = useMemo(() => buildPaletteItems(providers, sources), [providers, sources])

  // open 翻转时清空输入（SSOT L2845 的 value=''+paletteFilter('')；query 是过滤的唯一状态源，
  // 清空即重跑空过滤）。用 React 官方「props 变化时调整 state」模式（App 的 l1Sticky 同款），
  // 不经 effect setState。
  const [query, setQuery] = useState('')
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setQuery('')
  }

  // 聚焦 #svInput（SSOT L2845）：DOM 副作用进 effect
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // paletteGo（L2829–2833）：先 togglePalette(false) 再 go
  const goItem = (it: PaletteItem): void => {
    onToggle(false)
    it.go()
  }

  // Enter 只认 #svInput 上的 keydown（L2847–2849），触发第一个未隐藏条目。只对画布节点模式生效：
  // 三个模式列表的行是各自的数据源行（点击直达），SSOT 的 Enter 直达语义定义在 PAL 条目上。
  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter' || mode !== 'nodes') return
    const first = entries.find((en): en is PaletteItem => !isPaletteSection(en) && paletteFilterHit(query, en))
    if (first) goItem(first)
  }

  // 画布节点条目的内联 display：只在画布节点模式写（ov.palette 对账要求的空过滤样式；
  // 模式态不写——见文件头「C18 任务 8b」段的说明）。
  const nodesDisplay = (hit: boolean): { display: 'flex' | 'none' } | undefined =>
    mode === 'nodes' ? { display: hit ? 'flex' : 'none' } : undefined

  const recent = modeData?.recent
  const content = modeData?.content
  const archived = modeData?.archived

  return (
    <div id="searchview" className={open ? 'open' : undefined}>
      {/* SSOT L1558–1562。搜索图标的 color 内联样式是 SSOT 标记自己的（W1 比内联样式，照抄）。 */}
      <div className="sv-bar">
        <svg className="ic s20" style={{ color: 'var(--on-surface-var)' }}><use href="#i-search" /></svg>
        <input
          ref={inputRef}
          id="svInput"
          placeholder="空间搜索：输入过滤节点名，回车 zoom 直达…"
          aria-label="空间搜索"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onInputKeyDown}
        />
        <span className="kbd">Esc</span>
      </div>
      {/* C18 任务 8b（sup-01 L3546-3550 逐字）：范围切换四胶囊。胶囊不带 on 类、aria-selected 随
          受控 mode——点亮样式来自 #canvas[data-sup="c18-search-*"] .sv-modes [data-svmode=…] 的
          切片规则（两侧同机制），aria-* 不进 W1 比对。 */}
      <div className="sv-modes" role="tablist" aria-label="搜索范围">
        {MODE_PILLS.map((m) => (
          <button
            key={m.id}
            className="ppill"
            role="tab"
            data-svmode={m.id}
            aria-selected={mode === m.id}
            onClick={() => onModeChange?.(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>
      {/* SSOT L2821–2826：分区标题 .sv-sec + 条目 button.sv-item[data-pi]（扁平下标，含分区标题）。
          三个模式块在前（sup-01 L3552-3574 的 #svBody 孩子序），画布节点列表随后。 */}
      <div className="sv-body" id="svBody">
        {/* 最近对话（sup-01 c18-search-recent）：跨项目按更新时间，行尾「加载更早的对话」接分页。 */}
        {mode === 'recent' && recent && (
          <div className="sup sup-sv-recent">
            <div className="sv-sec">最近对话 · 跨项目</div>
            {recent.items.map((it) => (
              <button key={it.sessionId} className="sv-item" onClick={() => { onToggle(false); it.go() }}>
                <svg className="ic"><use href={`#${it.icon}`} /></svg>{it.label}<span className="sub">{it.sub}</span>
              </button>
            ))}
            {recent.hasMore && (
              <button className="sv-item" onClick={recent.onLoadEarlier}>
                <svg className="ic"><use href="#i-down" /></svg>加载更早的对话
              </button>
            )}
          </div>
        )}
        {/* 对话内容（sup-01 c18-search-content）：汇总行（.sv-sum + 耗时 chip）+ 按会话分组的命中
            （.sv-hit，sh-t 正文内 .sv-hl 高亮段）。数据出口 BLOCKED 期间 modeData.content 缺省
            → 整块不渲染（不显示假数据）。 */}
        {mode === 'content' && content && (
          <div className="sup sup-sv-content">
            <div className="sv-sum">
              {/* 汇总行必须是单文本节点（模板字面量，palette.test.tsx 钉住）：设计侧是单 text
                  node；JSX 插值会拆成 5 个 node，Blink 分 run 排版、在 run 边界取整，宽度差
                  1/64px——parity W2 的 width 就翻（批 8b 门禁实测 170.171875 vs 170.1875）。 */}
              <span>{`找到 ${content.matched} 条匹配 · 扫描了 ${content.scanned} 个项目`}</span>
              {content.elapsed && <span className="statuschip ok">{content.elapsed}</span>}
            </div>
            {content.groups.map((g) => (
              <Fragment key={g.sec}>
                <div className="sv-sec">{g.sec}</div>
                {g.hits.map((h, hi) => (
                  <button key={hi} className="sv-hit" onClick={() => { onToggle(false); h.go() }}>
                    <span className="sh-t">
                      {h.parts.map((p, pi) =>
                        p.hl ? <span key={pi} className="sv-hl">{p.text}</span> : <Fragment key={pi}>{p.text}</Fragment>,
                      )}
                    </span>
                    <span className="sub">{h.sub}</span>
                  </button>
                ))}
              </Fragment>
            ))}
          </div>
        )}
        {/* 已归档（sup-01 c18-search-archived）：已归档的会话 / 已归档的项目两组，行内「恢复」。
            恢复钮 = sup-01 的 .btn.btn-text.sm；行本体是 div（非整行按钮，与补稿一致）。 */}
        {mode === 'archived' && archived && (
          <div className="sup sup-sv-archived">
            <div className="sv-sec">已归档的会话</div>
            {archived.sessions.map((s) => (
              <div key={s.id} className="sv-item">
                <svg className="ic"><use href={`#${s.icon}`} /></svg>{s.label}
                <span className="sv-act"><button className="btn btn-text sm" onClick={s.onRestore}>恢复</button></span>
                <span className="sub">{s.sub}</span>
              </div>
            ))}
            <div className="sv-sec">已归档的项目</div>
            {archived.projects.map((p) => (
              <div key={p.id} className="sv-item">
                <svg className="ic"><use href={`#${p.icon}`} /></svg>{p.label}
                <span className="sv-act"><button className="btn btn-text sm" onClick={p.onRestore}>恢复</button></span>
                <span className="sub">{p.sub}</span>
              </div>
            ))}
          </div>
        )}
        {entries.map((en, i) =>
          isPaletteSection(en) ? (
            <div key={`sec-${i}`} className="sv-sec">{en.sec}</div>
          ) : (
            <button
              key={i}
              className="sv-item"
              data-pi={i}
              style={nodesDisplay(paletteFilterHit(query, en))}
              onClick={() => goItem(en)}
            >
              <svg className="ic"><use href={`#${en.icon}`} /></svg>{en.label}<span className="sub">{en.sub}</span>
            </button>
          ),
        )}
      </div>
    </div>
  )
}
