// src/m3x/tools/stats/StatsSurface.tsx —— Project Stats 第一方表面（X1-412 第 6 期任务 6，DEC-10）。
// DOM = SSOT design-X1-refine-412.html L1503-1523 的 React 化：.statswrap > .t-title + .t-body-s 副标题
// 原文 + .stats-grid 三 .stat-card + 「文件类型」五 .hbar-row（.hfill 内联 width 逐值 + accent 逐值）
// + 「最大文件」/「最近修改」两组 .list-row（lr-main title + lr-sub）。ID/class 名逐字符对照（DOM 契约
// §4.2），组件零样式规则（样式全部来自生成的切片 s11-stats.css）。
//
// DEC-10 数据来源与 mock 策略：
// - 真实数据：走既有插件 rpc 代理（statsApi.ts 的 `GET /api/plugins/project-stats/rpc/stats?path=…`，
//   不改服务端路由）；失败/插件停用时三卡显示「—」并 console.warn（SSOT 未画错误态——缺口随任务 8
//   的 C27 补稿一并请用户定，已登记报告/CP 清单）；载荷 → SSOT 同一 DOM 的映射见 ProductModel。
// - 演示模式（固定装置与对账）：渲染 SSOT 示意值字面量（L1505 副标题 + L1507-1523 三卡/五横条/
//   两组行），**不发网络请求**。
// - PluginTabContent（src/modules/plugins/PluginTabContent.tsx）宿主机制原样保留给其它插件；本表面
//   是第一方实现，不走插件 iframe 宿主。
//
// C27 产品接线（8b-4a 2026-12-12；批准草案 design-X1-412-sup-01-draft-c19-c27.html 的 c27 段，
// Q11 单状态 / Q12 neutral 变体 / Q13 产品模式不显示「数值为示意」——GATE-RECORD「预裁落地」
// p6 Q1–Q13 批准，Q13 为唯一例外项）：产品模式三件事照 sup-01 迁入段语义接真——
// ① 数据来源横幅 .sup-src-banner（真值源 = statsApi 的 rpc /stats 通道；真实项目路径进文案，
//    拿不到显示「—」；class 不带 .sup——产品元素类名归一先例 c15 chip，可见性由
//    #canvas[data-sup="c27-stats-source"] 的切片规则承担，真值经 onStatsSup 上报）；
// ② 加载中 .gh-loadbar.show 波浪进度（请求在途时在副标题下渲染，加载完成即消失）；
// ③ 兜底语义（既有行为原样：失败/停用三卡「—」+ console.warn；无路径静默空态不发请求不 warn）。
// Q13：产品模式副标题换成真实来源说明（数据真从哪来）；演示/对账保留 SSOT 原文（fixture
// states.tsx:1362 对账载体不动，statsPane.test 的演示 DOM 断言逐字符不变）。
import { useEffect, useState } from 'react'

import type { ToolsSupTruth } from '@/m3x/shell/supState'

import { fetchProjectStats, type ProjectStatsPayload } from './statsApi'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。演示无变体（SSOT 单一示意态）。 */
export type DemoStats = Record<string, never>

export type StatsSurfaceProps = {
  /** 产品模式的项目路径（rpc /stats 的 path 参数来源）；null = 不取数，三卡「—」静默空态。 */
  projectPath?: string | null
  /** 演示模式 props（不传 = 产品模式）。 */
  demo?: DemoStats
  /** c27 真值上报（8b-4a，c20 onGitSup 同款单写者通道的发射端）：产品面挂载即回执
   *  { statsSource: true }（数据来源横幅在场）、卸载回执假值；ToolPanes 透传 App 的
   *  useSupState 第 13 参（supState.ts 头注「c26/c27」段）。演示模式不消费。 */
  onStatsSup?: (truth: ToolsSupTruth) => void
}

export function StatsSurface(props: StatsSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <StatsDemoSurface />
  }
  return <StatsProductSurface projectPath={props.projectPath ?? null} onStatsSup={props.onStatsSup} />
}

// ---------------- 演示模式：SSOT L1503-1523 示意值字面量（不发请求） ----------------

// SSOT L1507-1523 的字面量（内联 width/accent 逐值、副标题原文、lr-main/lr-sub 逐字）。
const DEMO_CARDS: readonly [string, string][] = [
  ['文件数', '1,247'],
  ['代码行数', '186,420'],
  ['总大小', '42.6 MB'],
]
const DEMO_BARS: readonly { name: string; width: string; accent: string }[] = [
  { name: 'TypeScript', width: '58%', accent: 'var(--a1)' },
  { name: 'TSX', width: '22%', accent: 'var(--a2)' },
  { name: 'CSS', width: '9%', accent: 'var(--a4)' },
  { name: 'JSON', width: '6%', accent: 'var(--a6)' },
  { name: '其他', width: '5%', accent: 'var(--a3)' },
]
const DEMO_LARGEST: readonly { name: string; sub: string }[] = [
  { name: 'package-lock.json', sub: '962 KB' },
  { name: 'src/shared/types.ts', sub: '64 KB' },
  { name: 'server/index.ts', sub: '21 KB' },
]
const DEMO_RECENT: readonly { name: string; sub: string }[] = [
  { name: 'src/modules/chat/composer/SteeredMessageCard.tsx', sub: '2 小时前' },
  { name: 'src/modules/terminal/TerminalPanel.tsx', sub: '5 小时前' },
]

function StatsDemoSurface(): JSX.Element {
  return (
    <StatsShell
      cards={DEMO_CARDS}
      bars={DEMO_BARS}
      largest={DEMO_LARGEST}
      recent={DEMO_RECENT}
    />
  )
}

// ---------------- 产品模式：真实数据（statsApi → SSOT 同一 DOM 的映射） ----------------

/** 横条的 accent 位次（SSOT L1512-1516 的字面位次：a1/a2/a4/a6，第 5 行起 a3——「其他」行）。 */
const BAR_ACCENTS = ['var(--a1)', 'var(--a2)', 'var(--a4)', 'var(--a6)'] as const
const BAR_OTHER_ACCENT = 'var(--a3)'

/** 扩展名 → 展示名（SSOT 示意态用全名；未收录扩展名回退原名，'(none)' 归「其他」语义不在此列）。 */
const EXT_LABELS: Readonly<Record<string, string>> = {
  '.ts': 'TypeScript', '.mts': 'TypeScript', '.cts': 'TypeScript',
  '.tsx': 'TSX', '.css': 'CSS', '.scss': 'SCSS', '.json': 'JSON',
  '.js': 'JavaScript', '.jsx': 'JavaScript',
}

/** 千分位（'1,247'/'186,420' 的 SSOT 同款分组）。 */
const fmtInt = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** 字节数 → SSOT 同款体积文案（KB 取整、MB 一位小数、B 原值）。 */
const fmtSize = (bytes: number): string => {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024)
    return `${mb >= 100 ? String(Math.round(mb)) : String(Math.round(mb * 10) / 10)} MB`
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

/** mtimeMs → SSOT 同款相对时间（分钟/小时/天）。 */
const relTime = (mtime: number): string => {
  const mins = Math.max(1, Math.round((Date.now() - mtime) / 60000))
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.round(hours / 24)} 天前`
}

type BarRow = { name: string; width: string; accent: string }
type ListRow = { name: string; sub: string }

/** getStats 载荷 → 渲染模型（三卡 + 五横条 top4+其他 + 两组行 top3/top2）。 */
const toProductModel = (s: ProjectStatsPayload): {
  cards: readonly [string, string][]
  bars: readonly BarRow[]
  largest: readonly ListRow[]
  recent: readonly ListRow[]
} => {
  const heads = s.byExtension.slice(0, 4)
  const rest = s.byExtension.slice(4).reduce((sum, [, n]) => sum + n, 0)
  const bars: BarRow[] = heads.map(([ext, count], i) => ({
    name: EXT_LABELS[ext] ?? ext,
    width: `${Math.round((count / Math.max(1, s.totalFiles)) * 100)}%`,
    accent: BAR_ACCENTS[i] ?? BAR_OTHER_ACCENT,
  }))
  if (rest > 0) {
    bars.push({ name: '其他', width: `${Math.round((rest / Math.max(1, s.totalFiles)) * 100)}%`, accent: BAR_OTHER_ACCENT })
  }
  return {
    cards: [
      ['文件数', fmtInt(s.totalFiles)],
      ['代码行数', fmtInt(s.totalLines)],
      ['总大小', fmtSize(s.totalSize)],
    ],
    bars,
    largest: s.largest.slice(0, 3).map((f) => ({ name: f.name, sub: fmtSize(f.size) })),
    recent: s.recent.slice(0, 2).map((f) => ({ name: f.name, sub: relTime(f.mtime) })),
  }
}

function StatsProductSurface({ projectPath, onStatsSup }: { projectPath: string | null; onStatsSup?: (truth: ToolsSupTruth) => void }): JSX.Element {
  const [stats, setStats] = useState<ProjectStatsPayload | null>(null)
  // 兜底标记（C27 加载/兜底语义）：只在 rpc 的异步 catch 里置真（set-state-in-effect 纪律——
  // effect 体内不同步 setState；项目的切换经 ToolPanes 的 key=projectId 重挂载复位状态）。
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!projectPath) return
    let cancelled = false
    fetchProjectStats(projectPath)
      .then((payload) => {
        if (!cancelled) setStats(payload)
      })
      .catch((error: unknown) => {
        // 失败/插件停用兜底（C27 定稿语义：三卡「—」+ console.warn——横幅里如实说明）。
        if (cancelled) return
        setFailed(true)
        console.warn('[stats] project-stats rpc /stats 取数失败，三卡以「—」兜底', error)
      })
    return () => {
      cancelled = true
    }
  }, [projectPath])

  // c27 真值上报（c20 GitSurface.onGitSup 同款纪律）：产品面挂载即回执真值（数据来源横幅在场）、
  // 卸载回执假值复位；真值在组件内派生（横幅挂载是本组件的渲染事实），经 ToolPanes 透传到
  // App 的 useSupState 第 13 参（supState.ts 头注「c26/c27」段）。
  useEffect(() => {
    onStatsSup?.({ statsSource: true })
    return () => onStatsSup?.({ statsSource: false })
  }, [onStatsSup])

  // Q13 副标题（产品真值）：数据真从哪来——插件 rpc /stats 与真实项目路径；拿不到路径显示「—」。
  const subtitle = `bundled-plugins/project-stats · rpc /stats · ${projectPath ?? '—'}`
  // C27 数据来源横幅（Q12 neutral 变体，草案 .statswrap 首位同位；class 不带 .sup——产品元素
  // 类名归一先例 c15 chip，可见性由 #canvas[data-sup="c27-stats-source"] 切片规则承担）。
  const banner = (
    <div className="sup-src-banner" role="status">
      <svg className="ic"><use href="#i-info" /></svg>
      <span>数据来源：插件 rpc <b className="mono">/stats</b> · <span className="mono">GET /api/plugins/project-stats/rpc/stats?path={projectPath ?? '—'}</span> · 失败或插件停用时三卡以「—」兜底</span>
    </div>
  )
  // 加载语义（C27 三件事之二）：请求在途（有路径、未落定、未失败）时渲染波浪进度，落定即消失；
  // 无路径是静默空态（不发请求、不 warn、无进度条——fixture sup-empty-line 的产品对应）。
  const loading = !stats && !failed && projectPath != null

  if (!stats) {
    return (
      <StatsShell
        cards={[['文件数', '—'], ['代码行数', '—'], ['总大小', '—']]}
        bars={[]} largest={[]} recent={[]} banner={banner} subtitle={subtitle} loading={loading}
      />
    )
  }
  const model = toProductModel(stats)
  return <StatsShell cards={model.cards} bars={model.bars} largest={model.largest} recent={model.recent} banner={banner} subtitle={subtitle} />
}

// ---------------- 共享渲染壳（SSOT L1503-1523，两模式同一 DOM） ----------------

type StatsShellProps = {
  cards: readonly (readonly [string, string])[]
  bars: readonly BarRow[]
  largest: readonly ListRow[]
  recent: readonly ListRow[]
  /** C27 数据来源横幅（产品模式专用；演示/对账不传——l0.stats 既有对账 DOM 逐字符不变）。 */
  banner?: JSX.Element
  /** 副标题。缺省 = SSOT L1505 原文（演示/对账保留「数值为示意」——Q13 批准的对账侧口径）；
   *  产品模式传真实来源说明（Q13：不显示「数值为示意」）。 */
  subtitle?: string
  /** C27 加载语义（产品模式专用）：请求在途时在副标题下渲染 .gh-loadbar.show 波浪进度。 */
  loading?: boolean
}

const StatsShell = ({ cards, bars, largest, recent, banner, subtitle, loading }: StatsShellProps): JSX.Element => (
  <div className="statswrap">
    {banner}
    <div className="t-title">Project Stats</div>
    {/* SSOT L1505 副标题原文（演示/对账缺省）；产品模式经 subtitle 传真实来源说明（Q13）。 */}
    <div className="t-body-s" style={{ color: 'var(--on-surface-var)', margin: '2px 0 14px' }}>{subtitle ?? 'bundled-plugins/project-stats · 画布上的插件节点 · 数值为示意'}</div>
    {loading && (
      <div className="gh-loadbar show" role="status" aria-label="加载中">
        <svg className="wave-svg" width={72} height={16} viewBox="0 0 72 16" aria-hidden="true">
          <path className="wave-path" style={{ stroke: 'var(--primary)' }} d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0" />
        </svg>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700, color: 'var(--on-surface-var)' }}>加载中 · 正在读取项目统计（rpc /stats）…</span>
      </div>
    )}
    <div className="stats-grid">
      {cards.map(([label, value]) => (
        <div className="stat-card" key={label}>
          <div className="sl">{label}</div>
          <div className="sv">{value}</div>
        </div>
      ))}
    </div>
    <div className="set-sec">文件类型</div>
    {bars.map((bar) => (
      <div className="hbar-row" key={bar.name}>
        <span className="hn">{bar.name}</span>
        <span className="hbar">
          <span className="hfill" style={{ width: bar.width, background: bar.accent }} />
        </span>
        <span className="hv">{bar.width}</span>
      </div>
    ))}
    <div className="set-sec">最大文件</div>
    {largest.map((row) => (
      <div className="list-row" key={row.name}>
        <svg className="ic"><use href="#i-file" /></svg>
        <span className="lr-main" title={row.name}>{row.name}</span>
        <span className="lr-sub">{row.sub}</span>
      </div>
    ))}
    <div className="set-sec">最近修改</div>
    {recent.map((row) => (
      <div className="list-row" key={row.name}>
        <svg className="ic"><use href="#i-edit" /></svg>
        <span className="lr-main" title={row.name}>{row.name}</span>
        <span className="lr-sub">{row.sub}</span>
      </div>
    ))}
  </div>
)
