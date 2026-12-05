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
// - Git / 文件 / 提交 · 分支三个 provider 是可选的（PaletteProviders.git?/files?/commits?）：
//   数据源随第 6 期面板落地（跨任务接线登记表行），注册前产品入口不渲染这三个分区；
//   固定装置喂 SSOT 同值演示数据做对账（fixture/states.tsx PaletteState）。
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'

import type { ConstellationVM, NodeVM, ToolVM } from '@/m3x/viewmodels'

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
  /** useM3xNav 的 openProject / openNode / openTool（openTool 第二参照 SSOT 固定第一个项目）。 */
  openProject: (projectId: string) => void
  openNode: (sessionId: string) => void
  openTool: (toolId: string, projectId?: string) => void
}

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
    // Git / 文件 / 提交（SSOT L2810–2820）不在此注册：数据源随第 6 期面板落地（接线登记表行），
    // 注册前产品入口不渲染这三个分区；固定装置的演示 provider 见 fixture/states.tsx PaletteState。
  }
}

export type PaletteProps = {
  open: boolean
  providers: PaletteProviders
  sources: PaletteSources
  /** togglePalette（open 状态在持有方）：paletteGo 的「先关再 go」与 open 翻转都经它（SSOT L2829-2846）。 */
  onToggle: (force?: boolean) => void
}

// paletteFilter（L2834–2839）：q.trim().toLowerCase() 对条目 textContent（= label+sub，svg 无文本）
// 做子串匹配；空查询全命中。命中 'flex'、不命中 'none'——SSOT 对每个条目都写 style.display，
// 空过滤后全部带 display:flex（对账态逐条目带这个内联样式，照 SSOT 原样，不「优化」成只在隐藏时写）。
const paletteFilterHit = (q: string, it: PaletteItem): boolean => {
  const needle = q.trim().toLowerCase()
  return !needle || (it.label + it.sub).toLowerCase().includes(needle)
}

export function Palette({ open, providers, sources, onToggle }: PaletteProps) {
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

  // Enter 只认 #svInput 上的 keydown（L2847–2849），触发第一个未隐藏条目
  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    const first = entries.find((en): en is PaletteItem => !isPaletteSection(en) && paletteFilterHit(query, en))
    if (first) goItem(first)
  }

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
      {/* SSOT L2821–2826：分区标题 .sv-sec + 条目 button.sv-item[data-pi]（扁平下标，含分区标题） */}
      <div className="sv-body" id="svBody">
        {entries.map((en, i) =>
          isPaletteSection(en) ? (
            <div key={`sec-${i}`} className="sv-sec">{en.sec}</div>
          ) : (
            <button
              key={i}
              className="sv-item"
              data-pi={i}
              style={{ display: paletteFilterHit(query, en) ? 'flex' : 'none' }}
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
