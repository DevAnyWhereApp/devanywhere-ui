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
import { useSupState } from '@/m3x/shell/supState'
import { STRESS_KINDS, TOOL_FILES_STRESS_KINDS, TOOL_GIT_STRESS_KINDS, type StressKind, type ToolFilesStressKind, type ToolGitStressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { FIXED_TOOLS, type ConstellationVM } from '@/m3x/viewmodels'
import { C24EmptyChatPane, CliState, ConfirmState, FabMenuState, FilesState, GitState, BoardState, ModelMenuState, StatsState, StressState, TerminalState, ToolStressState, WorldState } from '@/m3x/fixture/states'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']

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
  // C24 的补稿状态有自己所在的层级（sup-01 SUPS 表：c24-l1 → level 1、c24-chat/c24-transcript/c01-cli → level 0）
  const level: ZoomLevel =
    state.startsWith('l1.') || state === 'c24-l1' ? 1
    : state.startsWith('l0.') || state === 'c24-chat' || state === 'c24-transcript' || state === 'c01-cli' ? 0
    : 2
  // 压力装置态的数据档（l2.stress 专用）：白名单校验，非法值回落 sessions50
  const kind = oneOf<StressKind>(q.get('kind'), STRESS_KINDS, 'sessions50')
  // 工具面压力档的数据档（l0.stress-git / l0.stress-files，任务 7）：同一个 kind 参数、各自的白名单
  // （一次 URL 只会有一个状态在跑，互不相扰）；非法值各回落自己档位的首个 kind。
  const gitStressKind = oneOf<ToolGitStressKind>(q.get('kind'), TOOL_GIT_STRESS_KINDS, 'changes30')
  const filesStressKind = oneOf<ToolFilesStressKind>(q.get('kind'), TOOL_FILES_STRESS_KINDS, 'nodes2000')

  const demoConstellations = useFixtureConstellations()
  // C24 状态的构造星座列表（补充说明 §1.3：固定装置里用构造好的星座列表实现，不手写 class 冒充）：
  //   c24-l2 → 0 个项目；c24-l1 → 第一个项目摘掉全部会话；c24-chat / c24-transcript / c01-cli → 只留
  //   第一个项目与它的第一个会话（会话必须在列表里：L0 的 trail 三个名字与设计侧一致），transcript 版
  //   把消息数归零让 c24-transcript 的成立条件为真；c24-chat / c01-cli 的会话保留演示消息数，成立条件
  //   算不出「会话不存在」，data-sup 由 URL 声明的状态名 override（supState.ts / 报告「裁定」一节；
  //   c01-cli 本就没有产品侧成立条件，同为 override）。
  const c24Constellations = useMemo(() => {
    if (state === 'c24-l2') return []
    if (state === 'c24-l1') return demoConstellations.length > 0 ? [{ ...demoConstellations[0], sessions: [] }] : []
    if (state === 'c24-chat' || state === 'c24-transcript' || state === 'c01-cli') {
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
    // 第 6 期任务 4（l0.git 五状态）：与 states.ts 的 designSetup 同款——openTool('git', 第一个项目)。
    // （批 3 评审 P3-2 预登记的常设 scoped 例外：l0.term/l0.files 同构的三处追加之一。）
    if (state.startsWith('l0.git')) {
      const proj = constellations[0]
      if (!proj) return
      drivenRef.current = state
      nav.openTool('git', proj.id)
      return
    }
    // 第 6 期任务 5（l0.board / l0.board.loading / ov.issue）：与 states.ts 的 designSetup 同款——
    // openTool('board', 第一个项目)（ov.issue 的 openDlg 由 BoardState 的 demo.issueOpen 直出同态，
    // 设计侧在 designSetup 里调 openDlg）。必须在泛化的 l0.* 分支之前拦截（那条走 openNode，pane
    // 落 chat）。
    if (state.startsWith('l0.board') || state === 'ov.issue') {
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
    if (state === 'c24-chat' || state === 'c24-transcript') {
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
  }, [state, constellations, nav])

  // 补稿件状态属性（任务 8）：对 C24 状态由成立条件算出（c24-chat 用 URL 声明的状态名 override，
  // 见上面对星座列表的注释）；其余状态四个条件都为假，属性保持摘除——设计侧 SSOT 没有 data-sup。
  // c01-cli（任务 2）同 override 口径：URL 声明状态名，useSupState 如实设 data-sup。
  useSupState({
    projects: constellations,
    route: nav.route,
    pane: nav.pane,
    override: state === 'c24-chat' ? 'c24-chat' : state === 'c01-cli' ? 'c01-cli' : undefined,
  })

  const sel = trailOf(constellations, nav.route)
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
            FabMenuState 挂 FabMenu 并把三动作接在演示副本上（补充说明裁定 7）。 */}
        {state === 'l2.topbar' || state === 'l2.world' || state === 'l2.node-menu' || state === 'l1.project' || state.startsWith('l0.') ? <WorldState /> : null}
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
            supCli={state === 'c01-cli'} // C01 补稿：c01-cli 状态在 #l1Tools 末位放出 sup CLI 工具节点
          />
        )}
      </div>
      {/* L0 沉浸层的壳（任务 7，SSOT L1159-1174）：ImmersiveLayer = 顶栏 trail + .l0-panes 六个容器，
          pane 显隐由引擎的 setPane 驱动；menu-model 状态的 composer 那一段放进真实的 #pane-chat
          （补充说明 §1.4，不再自带手写的 #l0）。 */}
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} supCli={state === 'c01-cli'}>
        {state === 'l0.chat.menu-model' && <ModelMenuState />}
        {/* C24 的 L0 内容（任务 8）：两个空态块 + 演示 composer（states.tsx 的对账载体）；「返回画布」
            接导航引擎（补充说明 §1.2 的 toCanvas(false)）。 */}
        {(state === 'c24-chat' || state === 'c24-transcript') && (
          <C24EmptyChatPane onBackToCanvas={() => nav.toCanvas({ instant: false })} />
        )}
      </ImmersiveLayer>
      {/* 第 6 期任务 1（l0.term 四状态）：TerminalState 经 ToolPanes/PanePortal 挂进 #pane-term；
          变体由状态名给出（search/reopen/empty，缺省 = SSOT 初始两标签）。 */}
      {state.startsWith('l0.term') && (
        <TerminalState
          variant={state === 'l0.term.search' ? 'search' : state === 'l0.term.reopen' ? 'reopen' : state === 'l0.term.empty' ? 'empty' : undefined}
        />
      )}
      {/* 第 6 期任务 2（c01-cli）：CliState 经 PanePortal 挂进 #pane-cli（演示 = sup-01 L1773-1781 字面量）。 */}
      {state === 'c01-cli' && <CliState />}
      {/* 第 6 期任务 3（l0.files）：FilesState 经 ToolPanes/PanePortal 挂进 #pane-files（演示 = SSOT L1350-1393 字面量）。 */}
      {state.startsWith('l0.files') && <FilesState />}
      {/* 第 6 期任务 4（l0.git 五状态）：GitState 经 ToolPanes/PanePortal 挂进 #pane-git
          （演示 = SSOT L1399-1466 字面量）；变体 = 视图名，缺省 changes。 */}
      {state.startsWith('l0.git') && (
        <GitState
          variant={state === 'l0.git.history' ? 'history' : state === 'l0.git.branches' ? 'branches' : state === 'l0.git.worktrees' ? 'worktrees' : undefined}
        />
      )}
      {/* 第 6 期任务 5（l0.board / l0.board.loading / ov.issue）：BoardState 经 ToolPanes/PanePortal
          挂进 #pane-board（演示 = SSOT L1474-1497 字面量）；ov.issue 经 demo.issueOpen 直出
          #dlgIssue 的 .open 同态（states.ts 的 designSetup openDlg 同源）。 */}
      {(state.startsWith('l0.board') || state === 'ov.issue') && <BoardState issueOpen={state === 'ov.issue'} />}
      {/* 第 6 期任务 6（l0.stats）：StatsState 经 ToolPanes/PanePortal 挂进 #pane-stats
          （演示 = SSOT L1503-1523 示意值字面量，DEC-10：对账不发网络请求）。 */}
      {state.startsWith('l0.stats') && <StatsState />}
      {/* 第 6 期任务 7（l0.stress-git / l0.stress-files）：ToolStressState 把压力工厂的数据
          （fixture/stress.ts 的 makeStressGit / makeStressFiles）经 ToolPanes 挂进 #pane-git /
          #pane-files。只进 geometry 的 W5 审计（stress.spec.ts），没有 SSOT 一侧、不进 parity。 */}
      {state.startsWith('l0.stress-git') && <ToolStressState tool="git" kind={gitStressKind} />}
      {state.startsWith('l0.stress-files') && <ToolStressState tool="files" kind={filesStressKind} />}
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
      {state === 'ov.confirm' && <ConfirmState />}
    </CanvasRoot>
  )
}
