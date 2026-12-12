import { useEffect, useMemo, useRef, useState } from 'react'

import { THEMES } from '@/m3x/theme'
import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'
import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { Dock, type DockKey } from '@/m3x/shell/Dock'
import { L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { findConstellation, findNodeVM, useM3xNav, trailOf } from '@/m3x/shell/useM3xNav'
import { useSupState, type SupStateId } from '@/m3x/shell/supState'
import { STRESS_KINDS, STRESS_TRANSCRIPT_KINDS, TOOL_FILES_STRESS_KINDS, TOOL_GIT_STRESS_KINDS, type StressKind, type StressTranscriptKind, type ToolFilesStressKind, type ToolGitStressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { FIXED_TOOLS, type ConstellationVM, type ToolSubTruth } from '@/m3x/viewmodels'
import { C24EmptyChatPane, BoardState, ChatBatch10dState, ChatPanelState, ChatPermState, ChatQueueState, ChatScheduledState, ChatState, ChatStressTranscriptState, ChatSupplementsState, ChatThinkingState, CliState, ConfirmState, ConstHeadState, CostState, FabMenuState, FilesState, GitConfirmC20State, GitNewBranchC20State, GitState, IssueState, LoginState, ModelMenuState, PaletteSearchState, PaletteState, PluginNodeSupState, RenameState, SettingsState, SettingsSupState, SetupState, SnackbarState, StatsState, StatsSupState, StressState, TerminalState, ToolStressState, WizardStep1State, WizardStep2State, WorktreeState, WorldState } from '@/m3x/fixture/states'
import { CommandResultSup } from '@/m3x/chat/supplements/CommandResultSup'
import { ImageLightboxSup } from '@/m3x/chat/supplements/MessageMediaSup'
import { ModelLibrarySup } from '@/m3x/chat/supplements/ModelLibrarySup'
import type { SettingsSectionId } from '@/m3x/settings/sections'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']

// C18 任务 8a：sup-01 c18-l1 的两张归档卡（L1482-1487 逐字：标题 / provider / 条数 / accent）。
// 走 ProjectLayer 的 archivedSessions prop（产品入口由 App 从 api.getArchivedSessions 喂真数据）；
// 演示条数（14 / 6）是补稿字面量——真实归档接口不带计数，产品侧不渲染 node-msgs。
// 放在本文件：它是唯一的消费点（states.tsx 的 only-export-components 禁组件文件导出非常量组件）。
const C18_DEMO_ARCHIVED = [
  { id: 'demo-arch-1', title: '调研：流式渲染的帧预算', provider: 'claude', icon: 'i-claude', msgs: 14, accent: 1 as const },
  { id: 'demo-arch-2', title: '整理 CI 的缓存策略', provider: 'zcode', icon: 'i-zcode', msgs: 6, accent: 3 as const },
]

// R-13①（2026-12-12）：L1 工具格副标题的播种真值 = sup-01 设计稿实测字面（L2320）还原的数据——
// 「6 个改动文件 / feat/terminal-v2 ↑2↓1 / Open 5 · Closed 3」。产品渲染面（ProjectLayer →
// withToolSubs）喂这组值即逐字节复现设计稿字符串：skeleton 比对含元素直接文本
// （tests/design-parity/skeleton.ts:20-24，own 进签名），产品单侧改文案 = 含 #l1Tools 的钉子全红，
// 因此 parity 侧走「固定装置播种复现设计稿字面」（lane6-report-8b4a Q13/c27 先例）。
// 播种在场时 useToolSubTruth 零取数——固定装置不发任何网络请求（计划 §3.3）不变。
// 产品入口（App 的 ProjectLayer）不传此 prop → 副标题走真实出口，拿不到的段显示「—」（规则五②）。
// 放在本文件：唯一消费点在下方 ProjectLayer 挂载（states.tsx 的 only-export-components 约束，C18_DEMO_ARCHIVED 同款口径）。
const FIXTURE_TOOL_TRUTH: ToolSubTruth = {
  filesChanged: 6,
  gitBranch: 'feat/terminal-v2',
  gitAheadBehind: '↑2↓1',
  boardOpen: 5,
  boardClosed: 3,
}

// 压力装置态首帧测量的起点（l2.stress 专用）：固定装置页是懒加载的独立 chunk，本模块开始求值
// 就是固定装置挂载流程的起点——从这里到 StressState 的 useLayoutEffect 强制布局完成，
// 量到的是「渲染 + 样式 + 布局」，不含页面加载（补充说明 §3）。取在模块作用域、不经渲染期，
// 避开 react/purity 的渲染期不纯函数禁令。
const T0 = performance.now()

// 固定装置的 URL 配置在模块求值时定格（每次页面加载只求值一次，同上面的 T0）。导航引擎的动作会
// push 新路径（/project/:id 等，query 不随 push 保留）——若每次渲染都重读 location.search，
// l1.project 经 openProject 进 L1 之后 state/size/theme 会塌回默认值，补充说明 §1.6 的
// 「openProject 之后」稳定态（data-level=1、trail 项目名已填、ProjectLayer 挂着）就立不住。
// 对既有状态零影响：它们从不导航，URL 配置本来就一字不变。
const FIXTURE_PARAMS = new URLSearchParams(location.search)

const oneOf = <T extends string>(v: string | null, all: ReadonlyArray<T>, fallback: T): T =>
  all.includes(v as T) ? (v as T) : fallback

// 固定装置页：把纯展示组件配上生成的演示数据渲染出来，不发任何网络请求（计划 §3.3）。
// 每个状态对应 tests/design-parity/states.ts 里的一个 ParityState；这里只管"画什么"，开合等瞬态由两侧同一段 interact 驱动。
//
// 任务 4 起：三层的壳（#l1 / #l0 + 各自顶栏）也在这里立起来（补充说明 §1.4），l1./l0. 状态的内容
// 随任务 6 / 7 挂进对应容器；#l1 / #l0 默认无 .show，CSS 让它们整层隐藏，对既有状态零影响。
// 导航引擎在固定装置里只作为 W4 定格帧的驱动入口（window.__m3xNav，补充说明 §1.7）：
// 层级仍由 URL 的 state 前缀经 CanvasRoot 的 level prop 写（React 管 data-level，§1.9「固定装置维持现状」），
// 引擎探测到 #canvas 已带 data-level 就不接管初始层级；经 __m3xNav 驱动时照常做过渡。
// l0.chat.menu-model 自带展示用的 #l0（states.tsx 的 ModelMenuState），此时不再多渲染一个空壳。
export default function DesignFixturePage() {
  const q = FIXTURE_PARAMS
  const size = oneOf(q.get('size'), SIZES, 'expanded')
  const theme = oneOf(q.get('theme'), THEMES, 'spring')
  const state = q.get('state') ?? ''
  // C24 的补稿状态有自己所在的层级（sup-01 SUPS 表：c24-l1 → level 1、c24-chat/c24-transcript/c01-cli → level 0；
  // c02-picker → level 0，任务 5.2 登记；c10-question/c10-elicitation → level 0，任务 5.4 登记；
  // c03-modellib(-custom-only) / c04-help|status|models → level 0 pane-chat，批 10a 登记；
  // c05-subagent(-open) / c06-reasoning(-streaming) → level 0 pane-chat，批 10b 登记；
  // c07-/c08-/c09-/c11- → level 0 pane-chat，批 10c 登记；c12-/c13-/c14-/c16- → level 0 pane-chat，批 10d 登记）
  // c18-l1 → level 1、c18-node-menu → level 2 缺省（C18 两态，第 7 期任务 8a；不进前两个分支即落 2）
  // c26-plugin-node → level 1（工具节点呈现面在 L1 工具格，SUPS 表 Q10 起草者建议，8b-3 登记 2026-12-12）
  // c19-editor-* → level 0 pane-files（C19 三态，8b-1 登记）
  // c20-git-confirm / c20-git-newbranch → level 0 pane-git（C20 两态，8b-2 登记 2026-12-07）
  // c27-stats-source → level 0 pane-stats（8b-3 登记 2026-12-12）
  // c17-/c22-/c23- → level 0 pane-chat（设置面五状态，9b-甲 2026-12-11；SUPS 表 pane-chat 衬底——
  // pane 只驱动草案页衬底与 dock 高亮，parity 只比 #dlgSettingsLayer .dlg / 整画布）
  const level: ZoomLevel =
    state.startsWith('l1.') || state === 'c24-l1' || state === 'c18-l1' || state === 'c26-plugin-node' ? 1
    : state.startsWith('l0.') || state === 'c24-chat' || state === 'c24-transcript' || state === 'c01-cli' || state === 'c02-picker'
      || state === 'c10-question' || state === 'c10-elicitation'
      || state.startsWith('c03-') || state.startsWith('c04-')
      || state.startsWith('c05-') || state.startsWith('c06-')
      || state.startsWith('c07-') || state.startsWith('c08-') || state.startsWith('c09-') || state.startsWith('c11-')
      || state.startsWith('c12-') || state.startsWith('c13-') || state.startsWith('c14-') || state.startsWith('c16-')
      || state.startsWith('c19-editor-') || state.startsWith('c20-git-') || state === 'c15-offline'
      || state === 'c27-stats-source'
      || state.startsWith('c17-') || state.startsWith('c22-') || state.startsWith('c23-') ? 0
    : 2
  // 压力装置态的数据档（l2.stress 专用）：白名单校验，非法值回落 sessions50。
  // 任务 5.9 的转录压力档（l0.chat-stress）用独立白名单（几何 stress.spec 全档迭代 world 档，
  // 转录档不进 geometry——两份白名单分开，扩其一时不动另一份）。
  const kind = oneOf<StressKind>(q.get('kind'), STRESS_KINDS, 'sessions50')
  const tKind = oneOf<StressTranscriptKind>(q.get('kind'), STRESS_TRANSCRIPT_KINDS, 'msgs500')
  // 工具面压力档的数据档（l0.stress-git / l0.stress-files，任务 7）：同一个 kind 参数、各自的白名单
  // （一次 URL 只会有一个状态在跑，互不相扰）；非法值各回落自己档位的首个 kind。
  const gitStressKind = oneOf<ToolGitStressKind>(q.get('kind'), TOOL_GIT_STRESS_KINDS, 'changes30')
  const filesStressKind = oneOf<ToolFilesStressKind>(q.get('kind'), TOOL_FILES_STRESS_KINDS, 'nodes2000')

  const demoConstellations = useFixtureConstellations()
  // C24 状态的构造星座列表（补充说明 §1.3：固定装置里用构造好的星座列表实现，不手写 class 冒充）：
  //   c24-l2 → 0 个项目；c24-l1 → 第一个项目摘掉全部会话；c24-chat / c24-transcript / c01-cli /
  //   c15-offline / c22-*（设置面三态的整画布背景，9b-甲 2026-12-11）→ 只留第一个项目与它的第一个
  //   会话（会话必须在列表里：L0 的 trail 三个名字与设计侧一致），transcript 版把消息数归零让
  //   c24-transcript 的成立条件为真；c24-chat / c01-cli / c15-offline 的会话保留演示消息数，成立
  //   条件算不出「会话不存在」，data-sup 由 URL 声明的状态名 override（supState.ts / 报告「裁定」
  //   一节；c01-cli 本就没有产品侧成立条件，同为 override；
  //   c15-offline 的产品成立条件是连接真值、对账演示同样走 override——W1-d2 2026-12-10）。
  const c24Constellations = useMemo(() => {
    if (state === 'c24-l2') return []
    if (state === 'c24-l1') return demoConstellations.length > 0 ? [{ ...demoConstellations[0], sessions: [] }] : []
    if (state === 'c24-chat' || state === 'c24-transcript' || state === 'c01-cli' || state === 'c15-offline'
      || state.startsWith('c22-')) {
      const proj = demoConstellations[0]
      const node = proj?.sessions[0]
      if (!proj || !node) return null
      return [{ ...proj, sessions: [state === 'c24-transcript' ? { ...node, msgs: 0 } : node] }]
    }
    return null
  }, [state, demoConstellations])
  const constellations = c24Constellations ?? demoConstellations
  const nav = useM3xNav(constellations)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    // 给测试用的标记，放在 <html> 上：对账只比 #canvas 子树，不碰 DOM 契约
    document.documentElement.setAttribute('data-design-fixture', '1')
  }, [theme])

  // W4 定格帧驱动 App 一侧的动作入口（补充说明 §1.7）：固定装置专用，产品入口不挂。
  // 只在开发态存在：本组件本身经 DesignFixture 的 DEV 懒加载门进来，生产构建不含它。
  useEffect(() => {
    const w = window as unknown as { __m3xNav?: unknown }
    w.__m3xNav = nav
    return () => {
      delete w.__m3xNav
    }
  }, [nav])

  // l1.project（任务 6，补充说明 §1.6）与 l0.*（任务 7，补充说明 §1.5）：挂载后用任务 4 的导航引擎
  // 走到各自动作之后的稳定态（l1.project：openProject 之后，#l1 带 show、trail 项目名已填；
  // l0.*：openNode(…, instant) 之后，#l0 带 show、#l1 不带 show、data-level="0"、trail 三个名字已填、
  // dock 高亮随层级与面板），不手写 class 冒充。项目 / 会话取固定装置星座列表的第一个。
  // guard 记「已经驱动过的状态名」：引擎的动作会 push 路由，重渲染再来一遍会无限循环；
  // StrictMode 双挂载时 ref 保留，动作只跑一次。
  const drivenRef = useRef<string | null>(null)
  useEffect(() => {
    if (drivenRef.current === state) return
    if (state === 'l1.project') {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openProject(proj.id)
      return
    }
    // 第 6 期任务 1（l0.term 四状态）：与 states.ts 的 designSetup 同款——openTool('term', 第一个
    // 项目)。必须在泛化的 l0.* 分支之前拦截（那条走 openNode，pane 落 chat）。
    if (state.startsWith('l0.term')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('term', proj.id)
      return
    }
    // 第 6 期任务 3（l0.files）：与 states.ts 的 designSetup 同款——openTool('files', 第一个项目)。
    if (state.startsWith('l0.files')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('files', proj.id)
      return
    }
    // C19（8b-1）：与 l0.files 同款——openTool('files', 第一个项目)。三状态的差异只在 data-sup
    // （override）与 C19 演示字面量（FilesState 的 sup 变体），层级 / trail / pane 同一条走出。
    if (state.startsWith('c19-editor-')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('files', proj.id)
      return
    }
    // C20（8b-2 登记批，2026-12-07）：与 l0.git 同款——openTool('git', 第一个项目)。两态的差异只在
    // data-sup（override）与弹窗载体（GitConfirmC20State / GitNewBranchC20State），branches 视图由
    // 载体 variant 走出（设计侧由放出规则切换），层级 / trail / pane 同一条走出。
    if (state.startsWith('c20-git-')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('git', proj.id)
      return
    }
    // C26（8b-3 登记批 2026-12-12）：SUPS 表 level 1——同 c18-l1 走 openProject 稳定态（#l1.show /
    // trail 已填），差异只在 data-sup（override）与工具格 sup 节点（CLI 节点由下方 ProjectLayer 的
    // supCli 随 c26 一并挂载——放出规则 #l1Tools .tool-node.sup 对两个 sup 节点同有效，设计侧
    // openSup 同机；Docs 节点 = PluginNodeSupState 经 PanePortal 进 #l1Tools 末位）。
    if (state === 'c26-plugin-node') {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openProject(proj.id)
      return
    }
    // C27（8b-3 登记批 2026-12-12）：SUPS 表 level 0 pane-stats——与 l0.stats 同款
    // openTool('stats', 第一个项目)。差异只在 data-sup（override）与载体（StatsSupState——
    // sup-01 pane-stats 迁入段逐字经 PanePortal 进常驻空容器，StatsSurface 产品组件零触碰，
    // 8b-4 接线）。层级 / trail / pane / dock 高亮同一条走出（设计侧 = openSup 的 pane 切换）。
    if (state === 'c27-stats-source') {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('stats', proj.id)
      return
    }
    // 第 6 期任务 4（l0.git 五状态）：与 states.ts 的 designSetup 同款——openTool('git', 第一个项目)。
    // （批 3 评审 P3-2 预登记的常设 scoped 例外：l0.term/l0.files 同构的三处追加之一。）
    if (state.startsWith('l0.git')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('git', proj.id)
      return
    }
    // 第 6 期任务 5（l0.board / l0.board.loading）：与 states.ts 的 designSetup 同款——
    // openTool('board', 第一个项目)。必须在泛化的 l0.* 分支之前拦截（那条走 openNode，pane 落 chat）。
    // ov.issue 不在此驱动：集成后 ov.issue 归 p7 登记（designSetup 只有 openDlg('#dlgIssue')，
    // IssueState 在壳外直出、无 board 前置——见合并报告 C）。
    if (state.startsWith('l0.board')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('board', proj.id)
      return
    }
    // 第 6 期任务 6（l0.stats）：同款——openTool('stats', 第一个项目)；同样在泛化 l0.* 之前拦截。
    if (state.startsWith('l0.stats')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('stats', proj.id)
      return
    }
    // 第 6 期任务 7（l0.stress-git / l0.stress-files）：同款——openTool('git' | 'files', 第一个项目)。
    // 必须在泛化的 l0.* 分支之前拦截（那条走 openNode，pane 落 chat）。
    if (state.startsWith('l0.stress-git')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('git', proj.id)
      return
    }
    if (state.startsWith('l0.stress-files')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('files', proj.id)
      return
    }
    if (state.startsWith('l0.')) {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // C24（任务 8）：用导航引擎走到对应层级并让成立条件为真（补充说明 §1.3）。c24-l2 的
    // toCanvas 是为了让 updateDock 跑一遍——openSup 在设计侧给 compact 档的 dock 点亮画布钮
    // （SUPS 表 level 2），引擎首挂因 #canvas 已带 data-level 而不接管（§1.9），不驱动就没人写 .on。
    if (state === 'c24-l2') {
      drivenRef.current = state
      nav.toCanvas({ instant: true })
      return
    }
    if (state === 'c24-l1') {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openProject(proj.id)
      return
    }
    // C18 任务 8a：c18-l1 与 l1.project 同款——openProject 走到 L1 稳定态（#l1.show / trail 已填），
    // 筛选条与归档卡由 ProjectLayer 按 archivedSessions prop 渲染；c18-node-menu 不用驱动
    // （世界静态挂着，菜单由 #canvas[data-sup] 的切片规则放出，两侧同机制）。
    if (state === 'c18-l1') {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openProject(proj.id)
      return
    }
    if (state === 'c24-chat' || state === 'c24-transcript') {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // C15（W1-d2 登记批 2026-12-10）：SUPS 表 level 0——同 c24-chat 走 openNode 稳定态；差异只在
    // data-sup（override）与顶栏 chip 的 wsOffline prop（下方 ImmersiveLayer 按 URL 状态名折算）。
    if (state === 'c15-offline') {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // C22（设置面三态，9b-甲 2026-12-11）：SUPS 表 level 0——同 c24-chat 走 openNode 稳定态（整画布
    // 背景还原 sup-01 静态 L0 会话面，trail 三个名字与设计一致，归一 interact 见 states.ts C22 段）；
    // 差异只在 data-sup（override）与设置面对话框载体（SettingsSupState，#canvas 层与设计稿
    // dialog-layer 同位）。c17-appearance / c23-remote-confirm 不在此驱动：比对根是设置对话框本体，
    // 背后衬底不入对账（ov.settings.* 同款口径）。
    if (state.startsWith('c22-')) {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // c02-picker（任务 5.2）：SUPS 表 level 0——openNode 走到 L0 稳定态，C02 选择器入口由
    // ChatState 渲染（data-sup 由 useSupState 的 override 按 URL 声明的状态名设置）。
    if (state === 'c02-picker') {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // c10-question / c10-elicitation（任务 5.4）：SUPS 表 level 0——同 c02-picker 走 openNode
    // 稳定态，qpanel 面板由 ChatPanelState 渲染（data-sup 走 override）。
    if (state === 'c10-question' || state === 'c10-elicitation') {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
    // C01（第 6 期任务 2）：同样走 openNode 到 L0（trail 名字与设计一致），再 nav.setPane('cli')
    // 把面板切到 CLI 面（#pane-cli.on 由 setPane 的 DOM 段与 React 状态两侧同值写出；设计侧 =
    // openSup('c01-cli') 的 $$('.l0pane') 切换）。updateDock 对 'cli' 无匹配 → dock 五钮全灭，
    // 与设计侧一致（TOOL_PANE 无 cli，裁定②）。
    if (state === 'c01-cli') {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
      nav.setPane('cli')
    }
    // c05-subagent(-open) / c06-reasoning(-streaming)（批 10b）与 c07-/c08-/c09-（批 10c）：SUPS 表
    // level 0——同 c10-* 走 openNode 稳定态，转录内补稿由 ChatSupplementsState 渲染（data-sup 走
    // override）。c11-scheduled(-with-qcard)（批 10c）：同 level 0，composer 上方补稿由
    // ChatScheduledState 渲染（data-sup 走 override）。c12-/c13-/c14-/c16-（批 10d）：同 level 0，
    // 四族补稿统一由 ChatBatch10dState 渲染（data-sup 走 override；c12-lightbox 的灯箱本体另在
    // 壳外挂 ImageLightboxSup）。
    if (state.startsWith('c05-') || state.startsWith('c06-')
      || state.startsWith('c07-') || state.startsWith('c08-') || state.startsWith('c09-') || state.startsWith('c11-')
      || state.startsWith('c12-') || state.startsWith('c13-') || state.startsWith('c14-') || state.startsWith('c16-')) {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
  }, [state, constellations, nav])

  // 补稿件状态属性（任务 8）：对 C24 状态由成立条件算出（c24-chat 用 URL 声明的状态名 override，
  // 见上面对星座列表的注释）；C28 向导两态（第 7 期任务 6）同样经 override 透传——WizardDialog
  // 固定装置态自身也直写同一值（子组件 effect 先于父组件 useSupState 运行，同值覆盖无冲突）；
  // c01-cli（任务 2）同 override 口径：URL 声明状态名，useSupState 如实设 data-sup。
  // 见上面对星座列表的注释）；其余状态四个条件都为假，属性保持摘除——设计侧 SSOT 没有 data-sup。
  useSupState({
    projects: constellations,
    route: nav.route,
    pane: nav.pane,
    // c02-picker（任务 5.2）：产品的「空会话无模型」成立条件随选择器逻辑接线（fixture 演示
    // 与 c24-chat 同款，走 URL 声明的状态名 override）。c10-*（任务 5.4）：产品成立条件已随
    // W1-a 补进 supStateFor（会话挂着待答请求，App 经 interactive 参数透传）——fixture 演示
    // 没有真实待答，override 维持（c24-chat 同款先例）。c01-cli（第 6 期任务 2）同走 override，但原因不同：产品侧本阶段没有自然
    // 成立条件（CLI 入口接线不在第 6 期，见 supState.ts 头注）。c03-/c04-（批 10a）同款：产品成立条件随命令面板
    // 与模型库的接线，本期 override。c05-/c06-（批 10b）同款：产品成立条件随转录内
    // SubagentPanel / Reasoning 的接线，本期 override。c07-/c08-/c09-/c11-（批 10c）同款：
    // 产品成立条件随 MemoryCitations / MessageComponent / ScheduledMessageList 的接线，本期 override。
    // c28-wizard1/2（第 7 期任务 6）与 c18-l1 / c18-node-menu（任务 8a）同款：演示状态经 override
    // 透传（C28 的 WizardDialog 固定装置自身也直写同值——子组件 effect 先于父 useSupState，同值覆盖无冲突）。
    // c19-editor-*（8b-1）同口径：能力常驻、产品不依赖 data-sup（supState.ts 头注），三值只作
    // 固定装置 override 的对账把手。
    // c17-/c22-/c23-（设置面五状态，9b-甲 2026-12-11）同口径：产品成立条件 = 设置对话框开着并落到
    // 对应分区/子页签（C22 再加内层对话框开）——依赖设置面接线，归 9b-乙（supState.ts 头注），
    // 本批只作固定装置 override 的对账把手（C20 首步同款）。
    // c26-plugin-node / c27-stats-source（工具面 8b-3 2026-12-12）同口径：产品成立条件 =
    // TOOL_META 泛化条目与 PluginTabContent 宿主 / StatsSurface 数据源横幅与兜底语义的接线，
    // 归 8b-4（supState.ts 头注；supStateFor 本批零改动——9b-甲 / C20 首步同款）。
    override: state === 'c24-chat' ? 'c24-chat'
      : state === 'c01-cli' ? 'c01-cli'
      : state === 'c15-offline' ? 'c15-offline'
      : state === 'c02-picker' ? 'c02-picker'
      : state === 'c10-question' || state === 'c10-elicitation'
        || state === 'c03-modellib' || state === 'c03-modellib-custom-only'
        || state === 'c04-help' || state === 'c04-status' || state === 'c04-models'
        || state === 'c05-subagent' || state === 'c05-subagent-open'
        || state === 'c06-reasoning' || state === 'c06-reasoning-streaming'
        || state === 'c07-memory-citations' || state === 'c08-compaction' || state === 'c08-compaction-summary'
        || state === 'c09-task-notification' || state === 'c11-scheduled' || state === 'c11-scheduled-with-qcard'
        || state === 'c12-transcript-media' || state === 'c12-composer-attachments' || state === 'c12-lightbox'
        || state === 'c13-md-mermaid' || state === 'c13-md-katex' || state === 'c13-md-table'
        || state === 'c14-file-mention' || state === 'c14-input-history'
        || state === 'c16-scroll-bottom' || state === 'c16-load-all' || state === 'c16-load-all-done' ? state
      : state === 'c28-wizard1' || state === 'c28-wizard2' || state === 'c18-l1' || state === 'c18-node-menu' || state === 'c18-consthead'
        || state === 'c19-editor-views' || state === 'c19-editor-search' || state === 'c19-editor-menu'
        || state === 'c20-git-confirm' || state === 'c20-git-newbranch' ? state
      : state === 'c17-appearance' || state === 'c22-provider-login' || state === 'c22-mcp-form'
        || state === 'c22-skills' || state === 'c23-remote-confirm'
        || state === 'c26-plugin-node' || state === 'c27-stats-source' ? state
      : state.startsWith('c18-search-') ? state as SupStateId
      : undefined,
  })
  // C21 首账户初始化（第 7 期任务 5，PROP-007）：在 useSupState 之后同序写入 data-sup="c21-setup"，
  // 驱动 s22-sup.css 放出 #scrLogin .login-card.sup（与 AuthGate 产品态同一机制）。
  useEffect(() => {
    if (state !== 'c21-setup') return
    const canvas = document.getElementById('canvas')
    canvas?.setAttribute('data-sup', 'c21-setup')
    return () => {
      if (canvas?.getAttribute('data-sup') === 'c21-setup') {
        canvas.removeAttribute('data-sup')
      }
    }
  }, [state, constellations, nav.route, nav.pane])

  const sel = trailOf(constellations, nav.route)
  // L0 trail 文本的 sticky（任务 9，App.tsx 的 l1Sticky 同款先例）：SSOT 的 #trailProj/#trailNode
  // 只在 openNode 时写入（L2213-2215），openProject / trail 返回都不清空——原型里退场层的 trail
  // 文本保留。按 route 派生会在 L0 退场帧里当场清空（W4 L0-L1-trail1 @0 定格实测：两侧 trail
  // 文本一空一留，0.135% 集中在顶栏 trail 行）——固化最后一次 openNode 写入的值（渲染期受守卫的
  // setState，l1Sticky 同款；只在会话路由（trailNode 非空）时更新，openProject 不碰它）。
  const [l0TrailSticky, setL0TrailSticky] = useState<{ proj: string; node: string }>({ proj: '', node: '' })
  if (sel.trailNode && (sel.trailProj !== l0TrailSticky.proj || sel.trailNode !== l0TrailSticky.node)) {
    setL0TrailSticky({ proj: sel.trailProj, node: sel.trailNode })
  }
  const l0Trail = sel.trailNode ? { proj: sel.trailProj, node: sel.trailNode } : l0TrailSticky
  // L1 的内容项目：与产品入口同款 sticky（App.tsx 同注，含 React Compiler 规避的说明）——
  // SSOT renderL1 的产出路由离开后不清，trail2 退场过渡里会话列要随 #l1 一起淡出。
  const [l1Sticky, setL1Sticky] = useState<ConstellationVM | null>(null)
  const l1Desired = useMemo(() => {
    const r = nav.route
    if (r.name === 'project') return findConstellation(constellations, r.projectId)
    if (r.name === 'session') return findNodeVM(constellations, r.sessionId)?.proj ?? null
    if (r.name === 'tool') return findConstellation(constellations, r.projectId)
    return null
  }, [constellations, nav.route])
  if (l1Desired && l1Desired !== l1Sticky) setL1Sticky(l1Desired)
  const l1Project = l1Desired ?? l1Sticky

  return (
    <CanvasRoot size={size} level={level}>
      {/* l2.topbar 与 l2.world 用同一个 WorldState：顶栏背后是已移植的世界（星尘 + 星座 + 轨道条），
          compact 档顶栏背后透出的星座图鉴 / 轨道条因此两侧一致（states.ts l2.topbar 的 W3 已不再挂起）。
          l1.project / l0.* 也要世界在背后：SSOT 里 #world 永远在 DOM 里（openProject / openNode 的
          zfocus / origin 基准都指向它），导航引擎的 dom() 找不到 #world 会整体不动作；
          比对根隔离后这些都进不了截图。 */}
      <div id="l2">
        {/* l2.node-menu：与世界态同一份演示世界（比对根是第一个节点，任务 5）；l2.fab-menu：
            FabMenuState 挂 FabMenu 并把三动作接在演示副本上（补充说明裁定 7）。c02-picker
            （任务 5.2）与 l0.* 同款：L0 的引擎动作（openNode 的 zfocus / origin 基准）指向 #world，
            没有它导航引擎整体不动作。 */}
        {state === 'l2.topbar' || state === 'l2.world' || state === 'l2.node-menu' || state === 'l1.project' || state === 'c18-node-menu' || state === 'c18-l1' || state.startsWith('l0.') || state === 'c02-picker' || state === 'c10-question' || state === 'c10-elicitation' || state.startsWith('c05-') || state.startsWith('c06-') || state.startsWith('c07-') || state.startsWith('c08-') || state.startsWith('c09-') || state.startsWith('c11-')
          || state.startsWith('c12-') || state.startsWith('c13-') || state.startsWith('c14-') || state.startsWith('c16-') || state.startsWith('c19-editor-') || state === 'c15-offline' || state.startsWith('c22-') || state === 'c26-plugin-node' || state === 'c27-stats-source' ? <WorldState /> : null}
        {/* c18-consthead（R1 修订批）：WorldState 同款世界 + 首个项目已星标（states.tsx 的
            ConstHeadState）——星座头正向对账的 App 侧载体 */}
        {state === 'c18-consthead' ? <ConstHeadState /> : null}
        {state === 'l2.fab-menu' ? <FabMenuState /> : null}
        {/* 压力装置态：同一个世界组合，星座来自压力数据工厂（§7.5 任务 3.8）；t0 供首帧测量 */}
        {state === 'l2.stress' ? <StressState kind={kind} t0={T0} /> : null}
        {/* C24 空态（任务 8）：顶栏 + 星尘 + 构造好的星座列表（c24-l2 是空列表 → World 内渲染
            sup-empty-canvas；World 挂 FabMenu，与设计侧 #l2 尾部的 .cv-fab.anchor 同位）。
            c01-cli（任务 2）同块复用：L0 驱动同样要 #world 做引擎的 zfocus / origin 基准
            （引擎 dom() 找不到 #world 会整体不动作），level 0 定格后 #l2 整层 visibility:hidden，
            内容不进对账（c24 四态同款口径，见 states.ts 的 visibleOnly 注释）。 */}
        {state === 'c24-l2' || state === 'c24-l1' || state === 'c24-chat' || state === 'c24-transcript' || state === 'c01-cli' ? (
          <>
            <CanvasTopBar />
            <Stars />
            <World constellations={constellations} level={2} onOpenProject={nav.openProject} />
          </>
        ) : null}
        {/* Medium 轨道视图 + 详情面板 / Expanded 预览环（第 4 期任务 4.1/4.2，与 c24 状态同款写法）：
            顶栏 + 星尘 + 全接线的世界；详情态由 parity interact 的同一段真实 click 驱动 OrbitView
            内部 state（l1.project「走引擎」同一纪律，不手写 class 冒充）。l2.preview-ring 分支随
            任务 4.2 一起在 states.ts 登记（snippet 已含，先接线不登记即不跑用例）。 */}
        {(state === 'l2.orbit-detail' || state === 'l2.preview-ring') && (
          <>
            <CanvasTopBar />
            <Stars />
            <World constellations={constellations} level={2}
              onOpenProject={nav.openProject} onOpenNode={(id) => nav.openNode(id)}
              onOpenTool={(t, p) => nav.openTool(t, p)} />
          </>
        )}
      </div>
      {/* L1 项目星座的壳：#l1Body（会话列 + 工具格）随任务 6 进来，内容 = 星座列表第一个项目。
          事件接在同一个导航引擎上（与产品入口同款接线；对账是静态比，不点）。 */}
      <div id="l1">
        {/* 与产品入口同款：L1 trail 名字取 sticky 的 l1Project（SSOT #l1ProjName 不随 toCanvas 清空，
            W4 trail2 @0 实测——按 route 清空则两侧帧必不等） */}
        <L1TrailTop name={l1Project?.name ?? ''} />
        {l1Project && (
          <ProjectLayer
            project={l1Project}
            tools={FIXED_TOOLS}
            onOpenNode={(sessionId) => nav.openNode(sessionId)}
            onOpenTool={(toolId) => nav.openTool(toolId, l1Project.id)}
            onNewSession={() => {}} // 固定装置不建真实会话（c24-l1 的「新建会话」按钮到回调即可）
            // C18 任务 8a：c18-l1 喂 sup-01 同值的归档卡（states.tsx 的 C18_DEMO_ARCHIVED）；
            // 其余状态不喂（无归档 → 不渲染筛选条与归档卡，渲染规则见 ProjectLayer）。
            // 对账是静态比，bn-restore 到回调即可（固定装置 no-op）。
            archivedSessions={state === 'c18-l1' ? C18_DEMO_ARCHIVED : undefined}
            onRestoreSession={() => {}}
            // C01/8b-3：c01-cli / c26-plugin-node 在 #l1Tools 放出 sup CLI 工具节点——两状态的放出
            // 规则同为 #canvas[data-sup=…] #l1Tools .tool-node.sup（c26 一并放出 Docs 节点，见下方
            // PluginNodeSupState），React 侧按状态名一并门控（[data-sup] .sup 基线在无属性时不生效，
            // 缺省不渲染，l1 既有对账不受影响）。
            supCli={state === 'c01-cli' || state === 'c26-plugin-node'}
            // R-13①：副标题播种真值（FIXTURE_TOOL_TRUTH = sup-01 设计稿字面还原的数据）——
            // ProjectLayer 渲染出与设计稿逐字节相同的 .tn-s 文本；缺省时产品侧才走真实出口。
            toolSubTruth={FIXTURE_TOOL_TRUTH}
          />
        )}
        {/* C26（8b-3 登记批 2026-12-12）：Docs 插件节点经 PanePortal 进 #l1Tools 末位（React 子级
            CLI 节点之后，与设计侧 cli→docs 次序一致；载体注释见 states.tsx）。 */}
        {state === 'c26-plugin-node' && <PluginNodeSupState />}
      </div>
      {/* L0 沉浸层的壳（任务 7，SSOT L1159-1174）：ImmersiveLayer = 顶栏 trail + .l0-panes 六个容器，
          pane 显隐由引擎的 setPane 驱动；menu-model 状态的 composer 那一段放进真实的 #pane-chat
          （补充说明 §1.4，不再自带手写的 #l0）。 */}
      <ImmersiveLayer pane={nav.pane} projName={l0Trail.proj} nodeName={l0Trail.node} supCli={state === 'c01-cli'} wsOffline={state === 'c15-offline'}>
        {state === 'l0.chat.menu-model' && <ModelMenuState />}
        {/* 任务 5.2 的转录演示：真实 ChatPane 挂进 #pane-chat（chatDemo 数据 / c02-picker 为空）。
            l0.chat* 走引擎 openNode 后由 states.ts 的 interact 呈现瞬态，不手写 class 冒充。
            l0.chat.tool-open（任务 5.3）：同一份 chatDemo，开合由 parity interact 两侧同段点按。
            l0.chat.menu-slash / l0.chat.menu-perm（任务 5.7）：同一 ChatState——真实 Composer 的
            #slashMenu/#permMenu 由两侧同段 interact 呈现展开态（menu-model 既有写法）。
            l0.chat.menu-sched（任务 5.7 脚手架替换）：批 4 该状态用的 QueueDemoComposer splitbtn
            脚手架位由真实 Composer 直出同态（SplitSend 同以 SCHEDULE_CHOICES 渲染，DOM 与脚手架
            逐字同构——chatComposer.test ① 手抄对账覆盖），比对根 .anchor:has(#sbArrow) 换真身。 */}
        {(state === 'l0.chat' || state === 'l0.chat.hover-actions' || state === 'l0.chat.copied' || state === 'l0.chat.tool-open'
          || state === 'l0.chat.menu-slash' || state === 'l0.chat.menu-perm' || state === 'l0.chat.menu-sched') && (
          <ChatState />
        )}
        {/* C22 设置面三态（9b-甲 2026-12-11）：整画布对账（root '#canvas'）的背景 = sup-01 静态 L0
            会话面——真实 ChatPane + chatDemo（l0.chat 同款，任务 2 已对齐的同一 DOM），openNode 走出
            稳定态后设置对话框载体叠上（#canvas 层，见下方 SettingsSupState 块）。 */}
        {state.startsWith('c22-') && <ChatState />}
        {/* 任务 5.9 的登记接线点（zoom-frames W4 L0 两条序列转正）：l2.world 的固定装置全程挂
            ChatState——zoom-frames 经 window.__m3xNav 走 openProject/openNode/trail，L0 帧里
            #pane-chat 两侧 = SSOT 演示转录 vs chatDemo（任务 2 已对齐的同一 DOM）。常挂不随路由
            卸载：L0→L1 退场过渡（0–720ms）里 #l0 仍带 .show 在淡出，SSOT 侧 pane 内容静态在
            DOM，App 侧此刻卸载会出空面板帧差。#l0 的 display 由切片管（无 .show 即整层隐藏），
            L2/L1 帧里挂着的 ChatState 不进像素；parity 的 l2.world 状态（比对根 #world、
            #l0 隐藏）零影响。 */}
        {state === 'l2.world' && <ChatState />}
        {/* c02-picker（任务 5.2 登记）：C02 选择器入口 + 空转录（data-sup 走 override）。
            任务 5.7 恢复：本分支在 f4d903e（任务 5.4 的 perm/C10 分支落位）时被连带删去，
            c02-picker 的 App 侧自此只剩 L0 壳（parity W1 首差「元素 #21 SSOT: chatScroll / App: <无>」，
            基点 e531643 复测 12 例同签名失败）；此处按 27f540f 原文一行原样恢复，composer 随
            ChatState 换真实 ChatDemoComposer（DOM 与 sup-01 静态移植逐字同构）。 */}
        {state === 'c02-picker' && <ChatState empty />}
        {/* 任务 5.4 的权限卡演示：comp-top 挂 PermCard（visible + pop，SSOT showPerm 之后的稳定态），
            转录照常（root 是 .comp-top，不参与比对但保持同构）。 */}
        {state === 'l0.chat.perm' && <ChatPermState />}
        {/* 任务 5.5 的排队/转向/附件三态：同一份 QueueDemoComposer（comp-top 演示位；splitbtn 段
            在 menu-sched 换真身后只作这三态的同构背景，不在比对根内），
            瞬态由 states.ts 的 interact 两侧同段驱动（queue 加 .show / steer 点 #qSteer → onSteer 回调
            渲染 SteerCard / attach 置 display:flex）。 */}
        {(state === 'l0.chat.queue' || state === 'l0.chat.steer' || state === 'l0.chat.attach') && (
          <ChatQueueState />
        )}
        {/* 任务 5.6 的思考指示器：#pane-chat 里 chat-scroll 之后、composer 之前（SSOT L1258 同位），
            钉帧演示态（morph 关、受控 seconds=0）；逐相位定格见 thinking-frames.spec.ts。 */}
        {state === 'l0.chat.thinking' && <ChatThinkingState />}
        {/* 任务 5.9 的压力转录装置（l0.chat-stress，固定装置专用不入产品）：三档数据由
            makeStressTranscript 直出（kind 查询参数选档，独立白名单）；判据是渲染冒烟 +
            滚动到底/回顶不抛错（chatStress.test.tsx），不进 parity/geometry 登记。 */}
        {state === 'l0.chat-stress' && <ChatStressTranscriptState kind={tKind} />}
        {/* 任务 5.4 的 C10 两面板（补稿）：面板 .sup 常挂、可见性由 data-sup 的切片规则决定
            （sup-01 同机制），data-sup 走上面的 override；composer 同挂但被规则隐藏。 */}
        {(state === 'c10-question' || state === 'c10-elicitation') && <ChatPanelState />}
        {/* 批 10b 的 C05 子代理面板与 C06 推理行 + 批 10c 的 C07 记忆引用 / C08 压缩行 / C09 任务通知
            （c05-subagent(-open) / c06-reasoning(-streaming) / c07-memory-citations / c08-compaction(-summary) /
            c09-task-notification）：真实 #transcript 壳内常挂五个转录补稿组件（sup-01 迁入段同位，
            各状态分支同挂），可见性与分支由 data-sup（上面的 override）的切片规则放出；默认转录
            #transcriptDefault 空占位、由同一规则收起（states.tsx ChatSupplementsState 注释）。组件 DOM
            由 chatSupplements.test 对 sup-01 迁入段手抄逐树钉死；比对根 = #transcript（states.ts
            批 10b/10c 段注释）。 */}
        {(state.startsWith('c05-') || state.startsWith('c06-')
          || state.startsWith('c07-') || state.startsWith('c08-') || state.startsWith('c09-')) && <ChatSupplementsState />}
        {/* 批 10c 的 C11 定时发送列表（c11-scheduled(-with-qcard)）：composer 上方补稿常挂于真实
            .comp-top（sup-01 迁入段同位同序），默认转录保留作上下文（批准草案注释）——真实 ChatPane
            + chatDemo（l0.chat.queue 同款），比对根 = .comp-top（states.ts 批 10c 段注释）。 */}
        {state.startsWith('c11-') && <ChatScheduledState />}
        {/* 批 10d 的 C12 附件与媒体 / C13 Markdown 扩展 / C14 文件提及与输入历史 / C16 加载更早
            （c12-transcript-media / c12-composer-attachments / c13-* / c14-* / c16-*，c12-lightbox
            亦同壳——灯箱本体在下方壳外单独挂）：chat-scroll 顶 C16 双浮层 + #transcript 内补稿四件
            常挂（sup-01 迁入段同位，transcriptDefault 空占位由同一规则收起）+ composer 照迁入段
            孩子序（浮钮 → comp-top 托盘 → .c14-input-anchor 包裹 inputcard），可见性由 data-sup
            （上面的 override）的切片规则放出；比对根 = #transcript / .comp-top / #composer /
            '#pane-chat'（states.ts 批 10d 段注释）。组件 DOM 由 chatSupplements.test 对 sup-01
            迁入段手抄逐树钉死。 */}
        {(state.startsWith('c12-') || state.startsWith('c13-') || state.startsWith('c14-') || state.startsWith('c16-')) && <ChatBatch10dState />}
        {/* C24 的 L0 内容（任务 8）：两个空态块 + 演示 composer（states.tsx 的对账载体）；「返回画布」
            接导航引擎（补充说明 §1.2 的 toCanvas(false)）。 */}
        {(state === 'c24-chat' || state === 'c24-transcript') && (
          <C24EmptyChatPane onBackToCanvas={() => nav.toCanvas({ instant: false })} />
        )}
      </ImmersiveLayer>
      {/* 批 10d 的 C12 全屏图片灯箱（c12-lightbox）：#canvas 层常挂、紧随 #l0 之后（sup-01 迁入段
          同位——#l0 之后、dock 之前；W1 是有序骨架，compact 档 dock 可见时灯箱必须在 dock 之前，
          expanded/medium dock 隐藏不暴露次序），可见性由 data-sup 的切片规则放出；比对根 =
          '#canvas'（遮罩半透明 + blur，背后 L0 语境一体进对账，states.ts 批 10d 段注释）。 */}
      {state === 'c12-lightbox' && <ImageLightboxSup />}
      {/* 第 6 期任务 1（l0.term 四状态）：TerminalState 经 ToolPanes/PanePortal 挂进 #pane-term；
          变体由状态名给出（search/reopen/empty，缺省 = SSOT 初始两标签）。 */}
      {state.startsWith('l0.term') && (
        <TerminalState
          variant={state === 'l0.term.search' ? 'search' : state === 'l0.term.reopen' ? 'reopen' : state === 'l0.term.empty' ? 'empty' : undefined}
        />
      )}
      {/* 第 6 期任务 2（c01-cli）：CliState 经 PanePortal 挂进 #pane-cli（演示 = sup-01 L1773-1781 字面量）。 */}
      {state === 'c01-cli' && <CliState />}
      {/* 第 6 期任务 3（l0.files）：FilesState 经 ToolPanes/PanePortal 挂进 #pane-files（演示 = SSOT L1350-1393 字面量）。
          C19（8b-1）：c19-editor-* 三状态走同一个 FilesState，sup 变体切 C19 演示字面量（states.tsx）。 */}
      {(state.startsWith('l0.files') || state.startsWith('c19-editor-')) && (
        <FilesState
          sup={state === 'c19-editor-views' || state === 'c19-editor-search' || state === 'c19-editor-menu' ? state : undefined}
        />
      )}
      {/* 第 6 期任务 4（l0.git 五状态）：GitState 经 ToolPanes/PanePortal 挂进 #pane-git
          （演示 = SSOT L1399-1466 字面量）；变体 = 视图名，缺省 changes。 */}
      {state.startsWith('l0.git') && (
        <GitState
          variant={state === 'l0.git.history' ? 'history' : state === 'l0.git.branches' ? 'branches' : state === 'l0.git.worktrees' ? 'worktrees' : undefined}
        />
      )}
      {/* 第 6 期任务 5（l0.board / l0.board.loading）：BoardState 经 ToolPanes/PanePortal
          挂进 #pane-board（演示 = SSOT L1474-1497 字面量）。ov.issue 不再走 BoardState：
          集成后归 p7 的 IssueState 直出（同状态双挂 #dlgIssue 会撞 DOM，见合并报告 C）。 */}
      {state.startsWith('l0.board') && <BoardState />}
      {/* 第 6 期任务 6（l0.stats）：StatsState 经 ToolPanes/PanePortal 挂进 #pane-stats
          （演示 = SSOT L1503-1523 示意值字面量，DEC-10：对账不发网络请求）。 */}
      {state.startsWith('l0.stats') && <StatsState />}
      {/* C27 Stats 数据源（8b-3 登记批 2026-12-12）：StatsSupState 把 sup-01 pane-stats 迁入段
          （基座面 + C27 增量三件）逐字经 PanePortal 挂进常驻空容器 #pane-stats（CliState 同款；
          l0.stats 的 StatsState 与本载体互斥挂载，既有对账零触碰）。比对根 = '#pane-stats'
          （states.ts c27 段注释）。 */}
      {state === 'c27-stats-source' && <StatsSupState />}
      {/* 第 6 期任务 7（l0.stress-git / l0.stress-files）：ToolStressState 把压力工厂的数据
          （fixture/stress.ts 的 makeStressGit / makeStressFiles）经 ToolPanes 挂进 #pane-git /
          #pane-files。只进 geometry 的 W5 审计（stress.spec.ts），没有 SSOT 一侧、不进 parity。 */}
      {state.startsWith('l0.stress-git') && <ToolStressState tool="git" kind={gitStressKind} />}
      {state.startsWith('l0.stress-files') && <ToolStressState tool="files" kind={filesStressKind} />}
      {/* C20 Git 确认弹窗两态（8b-2 登记批 2026-12-07 → 施工批 2026-12-10 换真组件）：GitState(branches)
          + 产品真组件（tools/git/dialogs.tsx 的 GitConfirmDialog / GitNewBranchDialog——sup-01 手抄
          镜像退役，对账走真组件；组件经 CanvasHost 落 #canvas 层与设计稿 dialog-layer 同位）。
          data-sup 走上面的 override，显隐由切片放出规则承担（两侧同机制）；对账根 = .sup-c20-git /
          #dlgNewBranch .dlg（P2-1 真摘后 #dlgConfirm 底版无 id 职责、不入对账根）。 */}
      {(state === 'c20-git-confirm' || state === 'c20-git-newbranch') && (
        state === 'c20-git-confirm' ? <GitConfirmC20State /> : <GitNewBranchC20State />
      )}
      {/* Compact 浮动工具 dock（任务 7，SSOT L1538-1552）：display 由切片控制（仅 compact），高亮由
          引擎的 updateDock 驱动；对账是静态比，动作接线与产品入口同款（回调是固定装置的 no-op）。 */}
      <Dock
        onDock={(k: DockKey) => {
          if (k === 'canvas') {
            nav.toCanvas({ instant: false })
            return
          }
          nav.openTool(k)
          nav.setPane(k)
        }}
        onFabAction={() => {}}
      />
      {/* ⌘K 空间搜索（第 7 期任务 7）：#searchview 与 SSOT 同位（dock 之后、对话框层之前）；
          PaletteState 以 open 挂载 = designSetup togglePalette(true) 之后的稳定态。 */}
      {state === 'ov.palette' && <PaletteState />}
      {/* C18 任务 8b 的三个 ⌘K 模式态（c18-search-*）：open + 对应模式的 PaletteState（sup-01
          L3546-3574 同值演示数据）；data-sup 走上面的 override，切片规则放出行块、隐画布节点
          列表并点亮当前模式胶囊（两侧同机制）。SUPS 表 level 2（世界缺省挂载不进隔离根）。 */}
      {(state === 'c18-search-recent' || state === 'c18-search-content' || state === 'c18-search-archived') && (
        <PaletteSearchState variant={state === 'c18-search-recent' ? 'recent' : state === 'c18-search-content' ? 'content' : 'archived'} />
      )}
      {state === 'ov.confirm' && <ConfirmState />}
      {/* C30 会话重命名对话框（补稿件 sup-02，CP4 裁定③后半句）：与 ov.confirm 同款在壳外直出。 */}
      {state === 'c30-rename' && <RenameState />}
      {/* 任务 5.8 的 /cost 对话框（ov.cost）：App 侧开态直接挂出（ConfirmState 同款——React
          状态持有，不手写 class 冒充）；比对面 .dlg 的 DOM 由 CostDialog 直出（chatMsgActions.test
          的手抄对账覆盖）。 */}
      {state === 'ov.cost' && <CostState />}
      {/* 批 10a 的 C03 模型库（c03-modellib / c03-modellib-custom-only）与 C04 命令结果三屏
          （c04-help / c04-status / c04-models）：层壳常挂、零开合状态，可见性与分支由 data-sup
          （上面的 override）的切片规则放出（sup-01 同机制）；对话框是 #canvas 直接子级
          （sup-01 迁入段同位），比对根 = 各 .dlg。组件 DOM 由 chatSupplements.test 对批准草案
          手抄逐树钉死。 */}
      {(state === 'c03-modellib' || state === 'c03-modellib-custom-only') && <ModelLibrarySup />}
      {(state === 'c04-help' || state === 'c04-status' || state === 'c04-models') && <CommandResultSup />}
      {/* 统一反馈 snackbar（第 7 期任务 4）：真实 FeedbackHost + 真实 showSnackbar（states.tsx）。 */}
      {state === 'ov.snackbar' && <SnackbarState />}
      {/* worktree / Issue 两个对话框（第 7 期任务 3）：states.tsx 喂 SSOT 同值演示数据
          （worktree 自任务 1 的静态占位换成 WorktreeDialog 真组件；ov.cost 在上方 ours 块——按
          裁定暂留 p5 版 CostState，集成取舍见报告）。 */}
      {state === 'ov.worktree' && <WorktreeState />}
      {state === 'ov.issue' && <IssueState />}
      {/* 设置 8 分区（第 7 期任务 2）：SettingsDialog 对账路径，状态 id 的后缀 = SSOT 的 data-sec
          （ov.settings.agents → section 'agents'），theme 用 URL 的（设计侧 setTheme 同源）。 */}
      {state.startsWith('ov.settings.') && (
        <SettingsState section={state.slice('ov.settings.'.length) as SettingsSectionId} theme={theme} />
      )}
      {/* 设置面补稿五状态（9b-甲首步 2026-12-11）：c17-appearance / c22-* / c23-remote-confirm 的
          载体 = SettingsSupState（设置对话框壳 sup-01 逐字 + C17/C23 sup 增量段同位 + C22 三个内嵌
          对话框画布尾段逐字；产品接线归 9b-乙，10a 补稿先例）。层壳常挂、显隐由 data-sup（上面的
          override）的切片放出规则承担（设计侧 openSup 同样不加 .open——W1 骨架比 class，两侧同类
          = 两侧都裸壳，sup-01 脚本段裁定），#canvas 直接子级与设计稿 dialog-layer 同位
          （c03/c04 块同款注释），比对根 = '#dlgSettingsLayer .dlg'（c17/c23 单层）/'#canvas'
          （c22 两层入镜，states.ts C22 段）。 */}
      {(state === 'c17-appearance' || state === 'c22-provider-login' || state === 'c22-mcp-form'
        || state === 'c22-skills' || state === 'c23-remote-confirm') && (
        <SettingsSupState
          variant={state === 'c17-appearance' ? 'c17-appearance'
            : state === 'c22-provider-login' ? 'c22-provider-login'
            : state === 'c22-mcp-form' ? 'c22-mcp-form'
            : state === 'c22-skills' ? 'c22-skills'
            : 'c23-remote-confirm'}
        />
      )}
      {/* 登录屏与 C21 首账户初始化（第 7 期任务 5）：SSOT L1731–1741 / sup-01 L2210–2220。 */}
      {state === 'ov.login' && <LoginState />}
      {state === 'c21-setup' && <SetupState />}
      {/* C28 新建项目向导两态（第 7 期任务 6）：sup-01 L2223–2252；data-sup 由 WizardDialog 按步骤写入。 */}
      {state === 'c28-wizard1' && <WizardStep1State />}
      {state === 'c28-wizard2' && <WizardStep2State />}
    </CanvasRoot>
  )
}
