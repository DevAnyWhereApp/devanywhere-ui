// src/m3x/viewmodels.ts —— 视图模型层：把 Project/ProjectSession 映射成与 SSOT 数据字面量
// 同构的 VM（design-proposals/m3x/design-X1-refine-412.html 是唯一事实源；行号注记都指向它）。
// 后续所有渲染任务只吃这里产出的形状。
import type { Project, ProjectSession } from '@/shared/types'
import {
  readUserPreference,
  writeUserPreference,
  type UserPreferenceKey,
} from '@/shared/userSettings'

// ---------------- 形状（签名锁定，见子计划任务 1 的 Produces 块） ----------------

export type AccentIndex = 0 | 1 | 2 | 3 | 4 | 5

export type NodeVM = {
  id: string
  title: string
  provider: string
  icon: string
  st: 'run' | 'idle' | 'attn'
  unread: number
  msgs: number
  accent: AccentIndex
  nx: number
  ny: number
  summary: string
}

export type ConstellationVM = {
  id: string
  name: string
  accent: AccentIndex
  x: number
  y: number
  w: number
  h: number
  sessions: NodeVM[]
}

export type ToolVM = { id: string; name: string; icon: string; accent: AccentIndex; sub: string; dashed: boolean }

export type CanvasLayout = {
  nodes: Record<string, { nx: number; ny: number; a: AccentIndex }>
  projects: Record<string, { x: number; y: number; w: number; h: number; a: AccentIndex }>
}

// ---------------- SSOT 常量（逐字移植） ----------------

// L1894-1895：PROV_IC 与 provIcon——只有 claude/zcode 有专名图标，其余走 i-chat 回退
const PROV_IC: Record<string, string> = { claude: 'i-claude', zcode: 'i-zcode' }
const provIcon = (p: string): string => PROV_IC[p] || 'i-chat'

// L1919-1921：ACC 与 acc
const ACC = ['--a1', '--a2', '--a3', '--a4', '--a5', '--a6']

/** accent 序号 → CSS 变量（SSOT L1920 原式）。 */
export const acc = (k: number): string => `var(${ACC[k % 6]})`

// ---------------- 项目落位（DEC-05 + C29 补稿，CP2 已批准） ----------------

/** SSOT L1896-1903 手摆的三个槽位，含 accent。 */
const FIXED_SLOTS: ReadonlyArray<{ x: number; y: number; w: number; h: number; a: AccentIndex }> = [
  { x: 3, y: 10, w: 52, h: 64, a: 0 },
  { x: 59, y: 6, w: 38, h: 44, a: 1 },
  { x: 58, y: 58, w: 39, h: 34, a: 3 },
]

const round2 = (v: number): number => Math.round(v * 100) / 100

/**
 * 项目星座落位（出处：补稿件 design-X1-412-sup-01.html L1443 插画 / L2363 说明；X1-412-REFACTOR-PLAN
 * DEC-05「第 4 个起改为网格」）：
 * - total ≤ 3：index 0/1/2 用 SSOT L1896-1903 手摆的三个槽位（FIXED_SLOTS，原值不动）。
 * - total ≥ 4：全部项目（含前三个）改排进等分网格——列数 = 项目数开平方向上取整（cols = ceil(sqrt(total))），
 *   行数随之（rows = ceil(total/cols)）；格间距 3%（rawW = (94−(cols−1)×3)/cols，
 *   rawH = (88−(rows−1)×3)/rows），四周留边与手摆的一致（左 3 / 上 6 / 右至 97 / 下至 94）。
 *   col = index%cols，row = floor(index/cols)；x = round2(3 + col×(rawW+3))，
 *   y = round2(6 + row×(rawH+3))（x/y 用未取整的 rawW/rawH 参与运算再取整）；
 *   w = round2(rawW)，h = round2(rawH)，a = index%6。
 *   rows ≤ 2 时与已批准的 C29 插画逐值相等（total=5 → 3×2，五个矩形即插画 sup0-sup4）。
 * total = projects.length，由调用方传入。
 */
export function placeProject(index: number, total: number): { x: number; y: number; w: number; h: number; a: AccentIndex } {
  if (total <= 3 && index < FIXED_SLOTS.length) {
    return { ...FIXED_SLOTS[index] }
  }

  const cols = Math.ceil(Math.sqrt(Math.max(total, 1)))
  const rows = Math.ceil(total / cols)
  const rawW = (94 - (cols - 1) * 3) / cols
  const rawH = (88 - (rows - 1) * 3) / rows
  const col = index % cols
  const row = Math.floor(index / cols)
  return {
    // x/y 用未取整的列宽/行高参与运算再取整：C29 插画的 67.67 = 3 + 2×(88/3 + 3)
    x: round2(3 + col * (rawW + 3)),
    y: round2(6 + row * (rawH + 3)),
    w: round2(rawW),
    h: round2(rawH),
    a: (index % 6) as AccentIndex,
  }
}

/**
 * 新会话节点落位（SSOT L2299 原式）：nx = 12+(n×9)%60，ny = 18+(n×13)%58，a = n%6。
 * n = 新会话压入之前项目里的会话数——SSOT L2299-2300 里对象字面量的 a/nx/ny 先于
 * p.sessions.push(n) 求值（任务 5 补充说明裁定 1 的口径改正，原「push 后的会话数」差一位）；
 * 拖动后的位置走 saveLayout 持久化。
 */
export function nextNodePlacement(sessionCount: number): { nx: number; ny: number; a: AccentIndex } {
  const n = sessionCount
  return {
    nx: 12 + ((n * 9) % 60),
    ny: 18 + ((n * 13) % 58),
    a: (n % 6) as AccentIndex,
  }
}

// ---------------- 节点 = 会话（§4.4 数据绑定） ----------------

/**
 * ProjectSession → NodeVM。
 * - title：title ?? name ?? summary（§4.4），全空则空串
 * - provider：provider ?? __provider；图标按 SSOT 规则 PROV_IC[p] || 'i-chat'
 * - st：run ⇔ isRunning；attn ⇔ needsAttention；否则 idle（run > attn > idle）
 * - unread：N12 的客户端派生计数，挂在 ProjectSession 的 index signature 上，缺省 0
 * - pos 缺省 (12,18)：SSOT 里 n=0 的首个落位；调用方（toConstellationVM）总会算好传入
 */
export function toNodeVM(
  s: ProjectSession,
  ctx: { isRunning: boolean; needsAttention: boolean; accent: AccentIndex; pos?: { nx: number; ny: number } },
): NodeVM {
  const provider = s.provider ?? s.__provider ?? ''
  const summary = typeof s.summary === 'string' ? s.summary : ''
  return {
    id: s.id,
    title: s.title ?? s.name ?? summary,
    provider,
    icon: provIcon(provider),
    st: ctx.isRunning ? 'run' : ctx.needsAttention ? 'attn' : 'idle',
    unread: typeof s.unread === 'number' ? s.unread : 0,
    msgs: typeof s.messageCount === 'number' ? s.messageCount : 0,
    accent: ctx.accent,
    nx: ctx.pos?.nx ?? 12,
    ny: ctx.pos?.ny ?? 18,
    summary,
  }
}

/**
 * Project → ConstellationVM。x/y/w/h/accent 已有项目取持久化（opts.layout），
 * 缺省按 placeProject(index, total)——total = projects.length 由调用方传入；
 * 不传时按「当前是第 index+1 个项目」兜底（三个固定槽位阶段不受影响）。
 * 会话无持久化布局时：accent 按项目内创建顺序 i%6（DEC-06「已有会话按创建顺序补齐」），
 * pos 按 nextNodePlacement(i)——n = 压入前项目里的会话数（SSOT L2299-2300 求值顺序，裁定 1）。
 */
export function toConstellationVM(
  p: Project,
  index: number,
  opts: {
    isRunning: (sessionId: string) => boolean
    attention: ReadonlySet<string>
    layout?: CanvasLayout
    total?: number
  },
): ConstellationVM {
  const slot = opts.layout?.projects[p.projectId] ?? placeProject(index, opts.total ?? index + 1)
  const sessions = p.sessions ?? []
  return {
    id: p.projectId,
    name: p.displayName,
    accent: slot.a,
    x: slot.x,
    y: slot.y,
    w: slot.w,
    h: slot.h,
    sessions: sessions.map((s: ProjectSession, i: number) => {
      const saved = opts.layout?.nodes[s.id]
      return toNodeVM(s, {
        isRunning: opts.isRunning(s.id),
        needsAttention: opts.attention.has(s.id),
        accent: saved?.a ?? ((i % 6) as AccentIndex),
        pos: saved ?? nextNodePlacement(i),
      })
    }),
  }
}

// ---------------- 工具节点（SSOT L1910-1916） ----------------

/** SSOT TOOLS 的静态三件（图标/accent/dashed）；展示名单独放在 TOOL_NAMES。 */
export const TOOL_META: Readonly<Record<string, { icon: string; accent: AccentIndex; dashed?: boolean }>> = {
  term: { icon: 'i-sqterm', accent: 1 },
  files: { icon: 'i-folder', accent: 4 },
  git: { icon: 'i-branch', accent: 5 },
  board: { icon: 'i-board', accent: 2 },
  stats: { icon: 'i-stats', accent: 3, dashed: true },
}

// SSOT TOOLS 字面量里的展示名；TOOL_META 按签名锁定只含静态三件，名字单独放这里
const TOOL_NAMES: Readonly<Record<string, string>> = {
  term: 'Terminal',
  files: 'Files',
  git: 'Git',
  board: '看板',
  stats: 'Stats',
}

// c26 泛化条目（8b-4a 2026-12-12；批准草案 design-X1-412-sup-01-draft-c19-c27.html data-note
// 「数据形状对照」原文：「泛化 = TOOL_META 追加 'plugin:docs': { icon:'i-file', accent:0,
// dashed:true } 形状的条目（构建时；键名 plugin:* 前缀即泛化机制），渲染零改动——
// .tool-node.dashed 既有规则直接生效」。插件名是运行时数据（Q9 批准：「泛化示例 Docs 只进演示，
// 产品显示真实插件」），静态键表放不下——泛化形状收在这里，toToolVM 按 plugin: 前缀取用；
// TOOL_META 本体不动（SSOT 静态五件的原值表，viewmodels.test toStrictEqual 锁定）。
export const PLUGIN_TOOL_META: { icon: string; accent: AccentIndex; dashed: true } = {
  icon: 'i-file',
  accent: 0,
  dashed: true,
}

/** 插件名 → 工具节点 id（草案 data-note 的键名前缀机制：plugin:docs 形状的真实插件对应）。 */
export const pluginToolId = (name: string): string => `plugin:${name}`

/** 真实插件 → ToolVM（c26 产品节点，App 从 usePlugins 的既有出口派生）：展示名 displayName
 *  （缺省回退 name），sub = 「插件页签 · plugin:<name>」（草案节点 sub「插件页签示例 ·
 *  plugin:docs」的动态副标题槽位对应——「示例」字样不进产品，规则五②）。停用插件不产节点
 *  （调用方按 enabled 过滤）。 */
export function toPluginToolVM(p: { name: string; displayName?: string }): ToolVM {
  return {
    id: pluginToolId(p.name),
    name: p.displayName || p.name,
    icon: PLUGIN_TOOL_META.icon,
    accent: PLUGIN_TOOL_META.accent,
    sub: `插件页签 · plugin:${p.name}`,
    dashed: PLUGIN_TOOL_META.dashed,
  }
}

/**
 * 工具节点的展示名（SSOT TOOLS 字面量里的 name；trail 的 #trailNode 与后续任务复用）。
 */
export const toolDisplayName = (id: string): string => TOOL_NAMES[id] ?? id

/**
 * 工具节点 → ToolVM。sub 是动态副标题（git 分支状态、files 改动数等），
 * 由调用方在后续期接入；本期固定装置直接用 demo-data 的 subs。
 */
export function toToolVM(id: string, sub: string): ToolVM {
  // c26 泛化条目（8b-4a）：plugin: 前缀的 id 取插件虚线节点形状（PLUGIN_TOOL_META——批准草案
  // data-note「键名 plugin:* 前缀即泛化机制」），其余照 SSOT 静态表。
  const meta = id.startsWith('plugin:') ? PLUGIN_TOOL_META : TOOL_META[id]
  return {
    id,
    name: TOOL_NAMES[id] ?? id,
    icon: meta?.icon ?? 'i-chat',
    accent: meta?.accent ?? 0,
    sub,
    dashed: meta?.dashed ?? false,
  }
}

// SSOT L1910-1916 TOOLS 字面量的副标题（s 字段）。副标题是动态数据的占位（git 分支状态、
// files 改动数等，后续期接入），本期产品入口与固定装置用同一组固定值（任务 6 补充说明裁定 2）；
// src/m3x/tests/l1.test.tsx 把这组值与 generated/demo-data.json 的 TOOLS 逐字段钉死。
// R-13①（2026-12-12）起产品入口经下方 withToolSubs 按真值重排（三段后缀接真，拿不到「—」）；
// 本组字面量仍逐字保留 = 固定装置播种的等值锚 + l1.test / demo-data.json 的钉子。
const FIXED_TOOL_SUBS: Readonly<Record<string, string>> = {
  term: 'v2 · 2 个标签 · zsh/bash',
  files: '树 + 编辑器 · 6 个改动文件',
  git: '四视图 · feat/terminal-v2 ↑2↓1',
  board: 'GitHub Issues · Open 5 · Closed 3',
  stats: 'bundled 插件节点',
}

/** 五个工具节点的 VM（SSOT TOOLS 的顺序：term/files/git/board/stats，经 toToolVM 组装）。 */
export const FIXED_TOOLS: ReadonlyArray<ToolVM> =
  Object.keys(FIXED_TOOL_SUBS).map((id) => toToolVM(id, FIXED_TOOL_SUBS[id]))

// ---------------- 工具格副标题接真（R-13① 2026-12-12；GATE-RECORD「12-12 收尾拍板」§五 R-13） ----------------

/**
 * 三段演示后缀的真值载荷（files「N 个改动文件」/ git「分支 ↑a↓b」/ board「Open N · Closed M」）。
 * 字段缺省 / null = 该面真值拿不到（接口失败 / 项目非 git 仓库 / 未配置看板仓库 / 请求在途）→
 * 副标题的后缀位显示「—」（规则五②不显示假数据；GATE-RECORD R-13「拿不到显示『—』或中性说明」）。
 * 真值出口 = src/m3x/shell/useToolSubTruth.ts（api.git.status / api.git.remoteStatus /
 * loadGithubBoardConfig + api.githubIssues.list，全部既有导出）。
 */
export type ToolSubTruth = {
  filesChanged?: number | null
  gitBranch?: string | null
  gitAheadBehind?: string | null
  boardOpen?: number | null
  boardClosed?: number | null
}

// 三段后缀的句式前缀（与 FIXED_TOOL_SUBS 的前缀逐字同源；等值由
// 「withToolSubs(FIXED_TOOLS, 播种真值) === FIXED_TOOLS」的测试钉死——前缀漂移当场红）。
const TOOL_SUB_PREFIX: Record<'files' | 'git' | 'board', string> = {
  files: '树 + 编辑器',
  git: '四视图',
  board: 'GitHub Issues',
}

/** 单个固定件的真值副标题；不在接真机制内的 id 返回 null（保持 VM 的 sub 原值）。 */
const toolSubOf = (id: string, truth: ToolSubTruth | undefined): string | null => {
  if (id === 'files') {
    const n = truth?.filesChanged
    return n == null ? `${TOOL_SUB_PREFIX.files} · —` : `${TOOL_SUB_PREFIX.files} · ${n} 个改动文件`
  }
  if (id === 'git') {
    const branch = truth?.gitBranch
    if (branch == null) return `${TOOL_SUB_PREFIX.git} · —`
    // 无 upstream（gitAheadBehind 为空串）时省略 ↑↓ 段——GitSurface branchChip 同语义。
    const aheadBehind = truth?.gitAheadBehind ? ` ${truth.gitAheadBehind}` : ''
    return `${TOOL_SUB_PREFIX.git} · ${branch}${aheadBehind}`
  }
  if (id === 'board') {
    const open = truth?.boardOpen
    const closed = truth?.boardClosed
    return open == null || closed == null
      ? `${TOOL_SUB_PREFIX.board} · —`
      : `${TOOL_SUB_PREFIX.board} · Open ${open} · Closed ${closed}`
  }
  return null
}

/**
 * 五固定件的副标题按真值重排（R-13① 施工面）：files/git/board 三段后缀由 ToolSubTruth 派生，
 * 格式与设计稿句式一致（design-X1-412-sup-01.html L2320 实测字面「树 + 编辑器 · 6 个改动文件」/
 * 「四视图 · feat/terminal-v2 ↑2↓1」/「GitHub Issues · Open 5 · Closed 3」）；term/stats 两段中性
 * 功能描述与 cli / plugin:* 节点不在此机制内，保持传入 VM 的 sub 原值。
 * 真值缺位（含加载中）的后缀位 = 「—」，拿到真值即换真数据。
 * 播种真值（固定装置喂 sup-01 设计稿字面还原的数据）时输出与 FIXED_TOOLS 逐字节相等——parity
 * 「固定装置播种复现设计稿字面字符串」的机制位（skeleton own 文本进比对签名，skeleton.ts:20-24；
 * lane6-report-8b4a Q13/c27 先例）。FIXED_TOOL_SUBS 本体不动（SSOT 字面量 + l1.test /
 * demo-data.json 逐字段钉）。
 */
export function withToolSubs(tools: ReadonlyArray<ToolVM>, truth: ToolSubTruth | undefined): ReadonlyArray<ToolVM> {
  return tools.map((t) => {
    const sub = toolSubOf(t.id, truth)
    return sub === null || sub === t.sub ? t : { ...t, sub }
  })
}

// ---------------- 画布布局偏好（拖动后的持久化，走 writeUserPreference 服务端同步） ----------------

export const LAYOUT_KEY = 'm3xCanvasLayout'

// m3xCanvasLayout 是新壳自己的偏好键，不进 shared 的 UserPreferences 声明表（本期不动共享文件），
// 运行时路径与普通偏好完全一致：preferences 是一张普通记录表。
const prefKey = LAYOUT_KEY as unknown as UserPreferenceKey

const DEFAULT_LAYOUT: CanvasLayout = { nodes: {}, projects: {} }

/** 读画布布局；从未保存过时返回空布局，不触发任何写入。返回深拷贝，调用方可随意改。 */
export function readLayout(): CanvasLayout {
  const stored = readUserPreference<CanvasLayout>(prefKey, DEFAULT_LAYOUT)
  return JSON.parse(JSON.stringify(stored)) as CanvasLayout
}

/** 保存画布布局；JSON 相等即跳过（writeUserPreference 自带）。 */
export function saveLayout(next: CanvasLayout): void {
  writeUserPreference(prefKey, next)
}
