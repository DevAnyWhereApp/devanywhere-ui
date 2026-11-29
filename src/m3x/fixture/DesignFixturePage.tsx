import { useEffect, useRef } from 'react'

import { THEMES } from '@/m3x/theme'
import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { Dock, type DockKey } from '@/m3x/shell/Dock'
import { L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { useM3xNav, trailOf } from '@/m3x/shell/useM3xNav'
import { STRESS_KINDS, type StressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { FIXED_TOOLS } from '@/m3x/viewmodels'
import { ConfirmState, FabMenuState, ModelMenuState, StressState, WorldState } from '@/m3x/fixture/states'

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
  const level: ZoomLevel = state.startsWith('l1.') ? 1 : state.startsWith('l0.') ? 0 : 2
  // 压力装置态的数据档（l2.stress 专用）：白名单校验，非法值回落 sessions50
  const kind = oneOf<StressKind>(q.get('kind'), STRESS_KINDS, 'sessions50')

  const constellations = useFixtureConstellations()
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
    if (state.startsWith('l0.')) {
      const node = constellations[0]?.sessions[0]
      if (!node) return
      drivenRef.current = state
      nav.openNode(node.id, { instant: true })
    }
  }, [state, constellations, nav])

  const sel = trailOf(constellations, nav.route)
  // l1.project 的内容项目（星座列表第一个）；其余状态 #l1Body 保持为空（l2./l0./ov. 不受影响）
  const l1Project = state === 'l1.project' ? constellations[0] ?? null : null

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
      </div>
      {/* L1 项目星座的壳：#l1Body（会话列 + 工具格）随任务 6 进来，内容 = 星座列表第一个项目。
          事件接在同一个导航引擎上（与产品入口同款接线；对账是静态比，不点）。 */}
      <div id="l1">
        <L1TrailTop name={sel.l1Name} />
        {l1Project && (
          <ProjectLayer
            project={l1Project}
            tools={FIXED_TOOLS}
            onOpenNode={(sessionId) => nav.openNode(sessionId)}
            onOpenTool={(toolId) => nav.openTool(toolId, l1Project.id)}
          />
        )}
      </div>
      {/* L0 沉浸层的壳（任务 7，SSOT L1159-1174）：ImmersiveLayer = 顶栏 trail + .l0-panes 六个容器，
          pane 显隐由引擎的 setPane 驱动；menu-model 状态的 composer 那一段放进真实的 #pane-chat
          （补充说明 §1.4，不再自带手写的 #l0）。 */}
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode}>
        {state === 'l0.chat.menu-model' && <ModelMenuState />}
      </ImmersiveLayer>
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
