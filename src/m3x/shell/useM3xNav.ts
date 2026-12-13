// src/m3x/shell/useM3xNav.ts —— 缩放层级状态机 + trail + URL 路由的导航引擎（任务 4）。
// SSOT 是 design-proposals/m3x/design-X1-refine-412.html，逐函数移植：
//   zoomShow/zoomHide/showInstant/hideInstant（L2153-2164）、openProject（L2165-2177）、
//   openNode（L2209-2225）、openTool（L2226-2243）、toCanvas（L2244-2252）、
//   trail 点击绑定（L2253-2259）、setPane（L2261-2265）、updateDock（L2266-2272）。
// React 化裁定（补充说明 §1.9）：.show/.zpre/.zfocus 与 data-level 用 ref + classList/setAttribute
// 直接操作 DOM——动画时序不能走重渲染；data-level 是唯一真值，就在 #canvas 上读。
//
// 与 SSOT 的不同（补充说明 §1.5 的裁定，SSOT 是有 bug 的原型）：
//   过渡进行中再来一次导航时，SSOT 会漏清未触发的隐藏定时器（zoomHide 里 classList.contains('show')
//   还为 true，调用方就不再 zoomShow，等定时器一到 l1 被摘掉而 data-level 停在新层）。
//   这里每次 zoomShow/zoomHide/hideInstant 都先清掉该层尚未触发的隐藏定时器；zoomShow 遇到
//   「.show 已加、.zpre 待摘」的退场预备态时先回到显示的稳定态再重播入场。
//
// URL（REFACTOR-PLAN §4.3 / 补充说明 §1.2）：basename = BASE_URL 去尾 + '/m3x.html'（迁移期，
// 第 10 期入口互换时改空串）。应用内导航一律 push，state 里带单调递增 idx；POP 到更小 idx 是
// 后退 → 播退场动画（等同点 trail），到更大 idx 是前进 → instant；第一条记录后退不动作。
// data-size / data-bubble 不入 URL。
//
// 不在本任务：renderL1（任务 6）、loadTranscript 与 .l0-panes（任务 7）、气泡模式 exitBubbles（任务 8）、
// prShowFor/prLoop 的预览环跟随（任务 5）——这里只留安全的占位（元素不存在时 no-op）。
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

import { prefersReducedMotion } from '@/m3x/motion/reducedMotion'
import { toolDisplayName, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'

// ---------------- URL ↔ SSOT 词表 ----------------

/** URL 里的工具段（§4.3 表锁定）：SSOT 的 term 在 URL 里是 terminal，其余同名。cli 为 8b-4b
 *  追加（C01 CLI 挂载方案 B 的裁定 2 原文：「CLI 只从 L1 工具格与 ⌘K 进入」——L1 节点点击走
 *  openTool('cli')，需要一条工具路由落 #pane-cli；SSOT §4.3 只画了五工具，本段按裁定扩一词）。 */
export type M3xTool = 'terminal' | 'files' | 'git' | 'board' | 'stats' | 'cli'

export type M3xRoute =
  | { name: 'canvas' }                                  // /
  | { name: 'project'; projectId: string }              // /project/:projectId
  | { name: 'session'; sessionId: string }              // /session/:sessionId
  | { name: 'tool'; projectId: string; tool: M3xTool }  // /project/:projectId/:tool

// SSOT L1917：TOOL_PANE={term:'term',files:'files',git:'git',board:'board',stats:'stats'}。
// cli: 'cli' 为 8b-4b 追加（C01 挂载方案 B 裁定 2：L1 工具格与 ⌘K 进入 → openTool('cli') 要能
// 落 #pane-cli；dock 无 cli 钮，五钮不变——updateDock 的映射表不含 cli，pane='cli' 时五钮全灭，
// 与设计侧一致）。fixture 的 c01-cli 驱动分支（openNode + setPane('cli')）不受影响。
const TOOL_PANE: Readonly<Record<string, string>> = { term: 'term', files: 'files', git: 'git', board: 'board', stats: 'stats', cli: 'cli' }

const ROUTE_TOOL_TO_TID: Readonly<Record<M3xTool, string>> = { terminal: 'term', files: 'files', git: 'git', board: 'board', stats: 'stats', cli: 'cli' }
const TID_TO_ROUTE_TOOL: Readonly<Record<string, M3xTool>> = { term: 'terminal', files: 'files', git: 'git', board: 'board', stats: 'stats', cli: 'cli' }

export function parseM3xPath(pathname: string): M3xRoute {
  const seg = pathname.split('?')[0].split('/').filter(Boolean)
  if (seg[0] === 'project' && seg[1]) {
    const tool = seg[2] as M3xTool | undefined
    if (tool && tool in ROUTE_TOOL_TO_TID) return { name: 'tool', projectId: seg[1], tool }
    return { name: 'project', projectId: seg[1] }
  }
  if (seg[0] === 'session' && seg[1]) return { name: 'session', sessionId: seg[1] }
  return { name: 'canvas' }
}

const routeToUrl = (r: M3xRoute): string =>
  r.name === 'canvas' ? '/'
    : r.name === 'project' ? `/project/${r.projectId}`
      : r.name === 'session' ? `/session/${r.sessionId}`
        : `/project/${r.projectId}/${r.tool}`

const routesEqual = (a: M3xRoute, b: M3xRoute): boolean => JSON.stringify(a) === JSON.stringify(b)

// 属性选择器里的值转义：jsdom 没有 CSS.escape，产品与测试环境都走这条（会话/项目 id 是普通字串，
// 只需处理引号与反斜杠）
const attrSel = (v: string): string => `"${v.replace(/["\\]/g, '\\$&')}"`

// ---------------- 查找辅助（App 的顶栏也用它们派生 trail 文案） ----------------

export const findConstellation = (projects: ReadonlyArray<ConstellationVM>, projectId: string): ConstellationVM | null =>
  projects.find((p) => p.id === projectId) ?? null

export const findNodeVM = (projects: ReadonlyArray<ConstellationVM>, sessionId: string): { node: NodeVM; proj: ConstellationVM } | null => {
  for (const proj of projects) {
    const node = proj.sessions.find((s) => s.id === sessionId)
    if (node) return { node, proj }
  }
  return null
}

/** 顶栏 trail 的三段文案（#l1ProjName / #trailProj / #trailNode），由路由 + 视图模型派生（补充说明 §1.4）。 */
export function trailOf(projects: ReadonlyArray<ConstellationVM>, route: M3xRoute): { l1Name: string; trailProj: string; trailNode: string } {
  if (route.name === 'project') {
    const p = findConstellation(projects, route.projectId)
    return { l1Name: p?.name ?? '', trailProj: p?.name ?? '', trailNode: '' }
  }
  if (route.name === 'session') {
    const hit = findNodeVM(projects, route.sessionId)
    return { l1Name: hit?.proj.name ?? '', trailProj: hit?.proj.name ?? '', trailNode: hit?.node.title ?? '' }
  }
  if (route.name === 'tool') {
    const p = findConstellation(projects, route.projectId)
    // cli 的 trail 末段用设计侧标签「CLI」（sup-01 的 #trailNodeCli 文案；产品不设 data-sup=c01-cli
    // ——切片换轨不可用，#trailNode 直出同一标签。TOOL_NAMES 在 viewmodels 且不含 cli，这里就地取）。
    const node = route.tool === 'cli' ? 'CLI' : toolDisplayName(ROUTE_TOOL_TO_TID[route.tool])
    return { l1Name: p?.name ?? '', trailProj: p?.name ?? '', trailNode: node }
  }
  return { l1Name: '', trailProj: '', trailNode: '' }
}

// ---------------- 引擎 ----------------

const HIDE_MS = 720   // SSOT L2161：非 RM 的退场摘除定时器
const RM_HIDE_MS = 30 // SSOT L2161：RM 分支

type Level = 0 | 1 | 2
type Mode = 'instant' | 'animate' | 'back' | 'trail'

export function useM3xNav(projects: ConstellationVM[]) {
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType() // POP / PUSH / REPLACE（评审 I1：区分「POP 回首条」与「外部替换」）

  const [route, setRoute] = useState<M3xRoute>(() => parseM3xPath(location.pathname))
  const [pane, setPaneState] = useState('chat')
  // 8b-4b③：openTool 第三参的一次性 history hint（⌘K 提交行 → Git 面 history 视图直达）。
  // 状态而非 ref：hint 要作为 props 流到 ToolPanes → GitSurface（desiredView），消费方用
  // 「props 变化调整 state」模式吃它的变化；null = 本次 openTool 不带 view 诉求。
  const [gitViewHint, setGitViewHint] = useState<'history' | null>(null)
  // pane 的同步镜像：updateDock（L2266-2272）在动作里同步调用，而 setPaneState 的提交要等渲染——
  // SSOT 的 setPane 是 state.pane=id 之后再 updateDock，读到的已是新值；闭包里的 pane 是旧值。
  // setPaneDom 的每个调用点（applyOpenNode / applyOpenTool / setPane）都伴一次 setPaneState，
  // 所以镜像在那里同步更新（任务 7：dock 高亮随 pane 即时正确，不差一拍）。
  const paneRef = useRef('chat')

  const idxRef = useRef(0)                        // 当前历史记录的 idx（location.state）
  const firstRunRef = useRef(true)                // 首次 location effect：直接落地按 instant
  const ownedRef = useRef<boolean | null>(null)   // data-level 是否归引擎管（补充说明 §1.9）
  const pendingRef = useRef<{ route: M3xRoute; mode: Mode } | null>(null)
  const fallbackRouteRef = useRef<M3xRoute | null>(null)   // 因项目列表未到而暂落 L2 的路由，列表到达后重试
  const pendingToolRef = useRef<string | null>(null)        // 项目列表未到时挂起的 openTool（tid），列表到达后重放（议程⑯）
  const hideTimersRef = useRef<Map<Element, number>>(new Map())
  const lastLocationRef = useRef<typeof location | null>(null)

  const projectsRef = useRef(projects)
  const routeRef = useRef<M3xRoute>(route)
  // oxlint react/refs 禁渲染期写 ref：每次渲染后在 effect 里同步「最新值 ref」（事件回调要读当下值）
  useEffect(() => {
    projectsRef.current = projects
    routeRef.current = route
  })

  // ---- DOM（SSOT L1885 的 $ 系列等价：按 id 找，元素缺失时安全跳过） ----

  const dom = useCallback(() => {
    const canvas = document.getElementById('canvas')
    const world = document.getElementById('world')
    const l1 = document.getElementById('l1')
    const l0 = document.getElementById('l0')
    return canvas && world && l1 && l0 ? { canvas, world, l1, l0 } : null
  }, [])

  /** data-level 是唯一真值（补充说明 §1.5）：当前层级从 #canvas 读。 */
  const currentLevel = useCallback((): Level => {
    const v = Number(document.getElementById('canvas')?.getAttribute('data-level') ?? 2)
    return (v === 0 || v === 1) ? v : 2
  }, [])

  const clearHideTimer = useCallback((el: HTMLElement) => {
    const t = hideTimersRef.current.get(el)
    if (t !== undefined) {
      clearTimeout(t)
      hideTimersRef.current.delete(el)
    }
  }, [])

  // L2153-2157 zoomShow；退场预备态（.show + 待摘的 .zpre）先回稳定态再重播（§1.5）
  const zoomShow = useCallback((el: HTMLElement, ox?: number | null, oy?: number | null) => {
    clearHideTimer(el)
    el.style.transformOrigin = `${ox ?? 50}% ${oy ?? 50}%`
    if (el.classList.contains('show')) el.classList.remove('zpre')
    el.classList.add('show', 'zpre')
    void el.offsetHeight // .zpre 强制 reflow（SSOT 原样）
    el.classList.remove('zpre')
  }, [clearHideTimer])

  // L2158-2162 zoomHide；重复 zoomHide 先清掉尚未触发的定时器再排新的（§1.5）
  const zoomHide = useCallback((el: HTMLElement, ox?: number | null, oy?: number | null, cb?: () => void) => {
    clearHideTimer(el)
    el.style.transformOrigin = `${ox ?? 50}% ${oy ?? 50}%`
    el.classList.add('zpre')
    hideTimersRef.current.set(el, window.setTimeout(() => {
      hideTimersRef.current.delete(el)
      el.classList.remove('show', 'zpre')
      cb?.()
    }, prefersReducedMotion() ? RM_HIDE_MS : HIDE_MS))
  }, [clearHideTimer])

  const showInstant = useCallback((el: HTMLElement) => { // L2163
    clearHideTimer(el)
    el.classList.add('show')
    el.classList.remove('zpre')
  }, [clearHideTimer])

  const hideInstant = useCallback((el: HTMLElement) => { // L2164
    clearHideTimer(el)
    el.classList.remove('show', 'zpre')
  }, [clearHideTimer])

  const setLevel = useCallback((l: Level) => {
    document.getElementById('canvas')?.setAttribute('data-level', String(l))
  }, [])

  const prHide = useCallback(() => {
    // prShowFor/prHide（L2100-2105）的预览环已随第 4 期任务 4.2 进树；元素不存在时 no-op
    document.getElementById('previewRing')?.classList.remove('show')
  }, [])

  const updateDock = useCallback(() => {
    // L2266-2272 原样（state.pane → paneRef，见其注释）；#dock 已随第 3 期任务 7 的 L0 壳进树，元素不存在时循环体不执行
    document.querySelectorAll('#dock .dock-btn').forEach((b) => {
      const k = b.getAttribute('data-dock')
      const lv = currentLevel()
      const on = (k === 'canvas' && lv === 2) || (k !== 'canvas' && lv !== 2 && paneRef.current === ({ term: 'term', files: 'files', git: 'git', board: 'board' }[k ?? ''] ?? k))
      b.classList.toggle('on', on)
    })
  }, [currentLevel])

  // L2261-2265 setPane 的 DOM 段；.l0pane 容器已随第 3 期任务 7 进树，不存在时循环体不执行。
  // 同时同步 paneRef（见其注释）：每个调用点都伴一次 setPaneState(id)，镜像在这里保持一致。
  const setPaneDom = useCallback((id: string) => {
    paneRef.current = id
    document.querySelectorAll('.l0pane').forEach((p) => p.classList.toggle('on', p.id === `pane-${id}`))
  }, [])

  /** 某层需要「进入显示」的判定：没显示，或正处在退场预备态（.show+.zpre 待摘，§1.5 要先回稳定态再继续）。 */
  const needsShow = (el: HTMLElement): boolean =>
    !el.classList.contains('show') || el.classList.contains('zpre')

  // origin：有 originEl 时按其中心相对基准矩形的百分比，钳到 8–92（SSOT L2172 / L2219 / L2236 同式）；
  // 基准宽为 0 时保留缺省值（SSOT 的 if(wr.width) 守卫）。
  const centeredOrigin = (base: HTMLElement, el: Element, ox: number, oy: number): { ox: number; oy: number } => {
    const br = base.getBoundingClientRect()
    const er = el.getBoundingClientRect()
    if (br.width) {
      ox = Math.max(8, Math.min(92, (er.left + er.width / 2 - br.left) / br.width * 100))
      oy = Math.max(8, Math.min(92, (er.top + er.height / 2 - br.top) / br.height * 100))
    }
    return { ox, oy }
  }

  // ---- 逐函数移植（结构对照 SSOT 源码） ----

  // L2244-2252 toCanvas（bubbleMode/exitBubbles 属气泡模式，任务 8）
  const applyCanvas = useCallback((instant: boolean) => {
    const d = dom()
    if (!d) return
    if (!instant && d.l0.classList.contains('show')) zoomHide(d.l0)
    else hideInstant(d.l0)
    if (!instant && d.l1.classList.contains('show')) zoomHide(d.l1)
    else hideInstant(d.l1)
    d.world.classList.remove('zfocus')
    setLevel(2)
    prHide()
    updateDock()
  }, [dom, hideInstant, prHide, setLevel, updateDock, zoomHide])

  // L2254-2259 trail=1 的点击语义（renderL1 属任务 6，这里不重画内容）
  const applyTrail1 = useCallback(() => {
    const d = dom()
    if (!d) return
    if (!d.l0.classList.contains('show')) return
    zoomHide(d.l0)
    if (needsShow(d.l1)) {
      zoomShow(d.l1, 50, 45)
      d.world.classList.add('zfocus')
    }
    setLevel(1)
    prHide()
  }, [dom, prHide, setLevel, zoomHide, zoomShow])

  // L2165-2177 openProject（名字文案由 React 按 route 渲染，见 trailOf）
  const applyOpenProject = useCallback((proj: ConstellationVM, originEl: Element | null) => {
    void proj
    const d = dom()
    if (!d) return
    const { ox, oy } = originEl ? centeredOrigin(d.world, originEl, 50, 40) : { ox: 50, oy: 40 }
    if (!d.world.classList.contains('zfocus')) d.world.classList.add('zfocus')
    if (currentLevel() === 0) zoomHide(d.l0)
    if (needsShow(d.l1)) zoomShow(d.l1, ox, oy)
    setLevel(1)
    prHide()
  }, [currentLevel, dom, prHide, setLevel, zoomHide, zoomShow])

  // L2209-2225 openNode（loadTranscript 属任务 7）
  const applyOpenNode = useCallback((node: NodeVM, instant: boolean) => {
    const d = dom()
    if (!d) return
    setPaneState('chat')
    setPaneDom('chat')
    const el = d.world.querySelector(`[data-node=${attrSel(node.id)}]`)
    const { ox, oy } = el ? centeredOrigin(d.canvas, el, 50, 50) : { ox: 50, oy: 50 }
    if (!instant) d.world.classList.add('zfocus')
    if (!d.l1.classList.contains('show') && currentLevel() === 2) zoomShow(d.l1, ox, oy)
    if (d.l1.classList.contains('show')) zoomHide(d.l1, ox, oy)
    if (instant) showInstant(d.l0)
    else zoomShow(d.l0, ox, oy)
    setLevel(0)
    prHide()
    updateDock()
  }, [currentLevel, dom, prHide, setPaneDom, setLevel, showInstant, updateDock, zoomHide, zoomShow])

  // L2226-2243 openTool（TM.tabs/tmRender 属任务 7；工具 sub 待后续期接入，见报告）
  const applyOpenTool = useCallback((tid: string, proj: ConstellationVM, instant: boolean) => {
    void proj
    const d = dom()
    if (!d) return
    const paneId = TOOL_PANE[tid] ?? 'chat'
    setPaneState(paneId)
    setPaneDom(paneId)
    const el = d.l1.querySelector(`[data-tool=${attrSel(tid)}]`) ?? d.world.querySelector(`[data-open-proj=${attrSel(proj.id)}]`)
    const { ox, oy } = el ? centeredOrigin(d.canvas, el, 50, 50) : { ox: 50, oy: 50 }
    d.world.classList.add('zfocus')
    if (!d.l1.classList.contains('show') && currentLevel() === 2) zoomShow(d.l1, ox, oy)
    if (d.l1.classList.contains('show')) zoomHide(d.l1, ox, oy)
    if (needsShow(d.l0)) {
      if (instant) showInstant(d.l0)
      else zoomShow(d.l0, ox, oy)
    }
    setLevel(0)
    prHide()
    updateDock()
  }, [currentLevel, dom, prHide, setPaneDom, setLevel, showInstant, updateDock, zoomHide, zoomShow])

  // ---- 位置改变时的统一应用入口 ----

  const applyRoute = useCallback((target: M3xRoute, mode: Mode) => {
    const ps = projectsRef.current
    if (target.name === 'canvas') {
      applyCanvas(mode === 'instant')
      return
    }
    if (target.name === 'project') {
      const proj = findConstellation(ps, target.projectId)
      // 找不到：项目列表还在加载（真实数据异步进来，首帧/前进后退应用时可能为空）或会话深链的
      // 查找还没回来（评审 I2：合成条目不回写 projects，由 App 的 composeConstellations 补进 VM
      // 列表）→ 挂起待重试；永远解析不了（真未知 id）就维持 L2（补充说明 §2 冒烟口径）。
      if (!proj) {
        fallbackRouteRef.current = target
        applyCanvas(true)
        return
      }
      fallbackRouteRef.current = null
      // 后退 / trail=1 到项目：l0 正显示时走 trail 语义（50/45），否则同 openProject（50/40）
      if ((mode === 'back' || mode === 'trail') && document.getElementById('l0')?.classList.contains('show')) applyTrail1()
      else applyOpenProject(proj, null)
      return
    }
    if (target.name === 'session') {
      const hit = findNodeVM(ps, target.sessionId)
      if (!hit) {
        fallbackRouteRef.current = target
        applyCanvas(true)
        return
      }
      fallbackRouteRef.current = null
      applyOpenNode(hit.node, mode === 'instant')
      return
    }
    const proj = findConstellation(ps, target.projectId)
    if (!proj) {
      fallbackRouteRef.current = target
      applyCanvas(true)
      return
    }
    fallbackRouteRef.current = null
    applyOpenTool(ROUTE_TOOL_TO_TID[target.tool], proj, mode === 'instant')
  }, [applyCanvas, applyOpenNode, applyOpenProject, applyOpenTool, applyTrail1])

  // fallback 的重放（评审 I2）：挂着 fallback 的路由（深链刷新、前进/后退、会话深链的查找回路）
  // 在 VM 列表解析到位后按 instant 重放一次。挂起不因「列表非空仍找不到」而放下——会话深链的
  // 合成条目是查找完成后才由 App 的 composeConstellations 补进列表的，中间那几帧必须熬过去；
  // 「路由已被新导航顶掉」的清理在 location effect 里做（那里才看得到新路由）。
  useEffect(() => {
    const pending = fallbackRouteRef.current
    if (!pending || pendingRef.current) return
    const resolvable =
      (pending.name === 'project' && !!findConstellation(projects, pending.projectId))
      || (pending.name === 'session' && !!findNodeVM(projects, pending.sessionId))
      || (pending.name === 'tool' && !!findConstellation(projects, pending.projectId))
    if (resolvable) {
      fallbackRouteRef.current = null
      applyRoute(pending, 'instant')
    }
  }, [projects, applyRoute])

  const push = useCallback((target: M3xRoute, mode: Mode) => {
    pendingRef.current = { route: target, mode }
    navigate(routeToUrl(target), { state: { idx: idxRef.current + 1 } })
  }, [navigate])

  const currentProject = useCallback((): ConstellationVM | null => {
    const r = routeRef.current
    const ps = projectsRef.current
    if (r.name === 'project') return findConstellation(ps, r.projectId)
    if (r.name === 'session') return findNodeVM(ps, r.sessionId)?.proj ?? null
    if (r.name === 'tool') return findConstellation(ps, r.projectId)
    return null
  }, [])

  // ---- 应用内导航动作（一律 push；DOM 过渡在动作里同步开始，SSOT 同款时序） ----

  const openProject = useCallback((projectId: string, originEl?: Element | null) => {
    const proj = findConstellation(projectsRef.current, projectId)
    if (!proj) return
    const target: M3xRoute = { name: 'project', projectId: proj.id }
    applyOpenProject(proj, originEl ?? null)
    push(target, 'animate')
  }, [applyOpenProject, push])

  const openNode = useCallback((sessionId: string, opts?: { instant?: boolean }) => {
    const hit = findNodeVM(projectsRef.current, sessionId)
    if (!hit) return
    const instant = opts?.instant ?? false
    const target: M3xRoute = { name: 'session', sessionId }
    applyOpenNode(hit.node, instant)
    push(target, instant ? 'instant' : 'animate')
  }, [applyOpenNode, push])

  const openTool = useCallback((tool: string, projectId?: string, opts?: { gitView?: 'history' }) => {
    const tid = tool === 'terminal' ? 'term' : tool
    // 'cli' 自 8b-4b 起在 TOOL_PANE（C01 挂载方案 B 裁定 2：L1 工具格与 ⌘K 进入）——ProjectLayer
    // 的 sup CLI 节点与 ⌘K 工具条目都走这里落 #pane-cli；dock 无 cli 钮，五钮不变。
    if (!(tid in TOOL_PANE)) return
    // 8b-4b③ 的 history hint（⌘K 提交行 go 的 switchGitView('history') 语义，SSOT L2818）：一次性
    // 值挂在 nav 的状态上（不进 URL——M3xRoute 是 URL 派生联合，view 不入 route），经 ToolPanes
    // 透传给 GitSurface 的 desiredView prop（官方「props 变化调整 state」模式消费）。无 opts 的
    // openTool（dock/L1 节点等）如实清 null——hint 不跨调用残留。
    setGitViewHint(opts?.gitView ?? null)
    const proj = (projectId ? findConstellation(projectsRef.current, projectId) : null) ?? currentProject() ?? projectsRef.current[0] ?? null
    if (!proj) {
      // 启动窗口内项目列表未到（CP5 议程⑯登记的产品边角：FAB「终端」点了没反应）——不带显式
      // projectId 的调用挂起，列表到达后重放一次（见下面的重放 effect）；带显式 projectId 的
      // 调用不挂起——那个 id 永远解析不了是调用方的 bug，静默返回照旧。
      if (!projectId) pendingToolRef.current = tid
      return
    }
    pendingToolRef.current = null
    const target: M3xRoute = { name: 'tool', projectId: proj.id, tool: TID_TO_ROUTE_TOOL[tid] }
    applyOpenTool(tid, proj, false)
    push(target, 'animate')
  }, [applyOpenTool, currentProject, push])

  // openTool 挂起请求的重放（议程⑯）：列表非空后重放一次。重放经 openTool 本体走，若再次
  // 解析不了（列表又空了）会重新挂起，等下一次 projects 变化——语义是「到达后重放」，不是轮询。
  useEffect(() => {
    const tid = pendingToolRef.current
    if (!tid || projects.length === 0) return
    pendingToolRef.current = null
    openTool(tid)
  }, [projects, openTool])

  const toCanvas = useCallback((opts?: { instant?: boolean }) => {
    const instant = opts?.instant ?? false
    const target: M3xRoute = { name: 'canvas' }
    applyCanvas(instant)
    push(target, instant ? 'instant' : 'animate')
  }, [applyCanvas, push])

  const setPane = useCallback((id: string) => {
    setPaneState(id)
    setPaneDom(id)
    updateDock()
  }, [setPaneDom, updateDock])

  // trail=1 的点击语义（L2254-2259）：l0 在显示时收起并上到 L1，URL push 到所属项目（mode 'trail'，
  // 与后退共用「等同点 trail」的退场动画语义，见 applyRoute）。
  const trailTo1 = useCallback(() => {
    const d = dom()
    if (!d || !d.l0.classList.contains('show')) return // SSOT L2255：不在 L0 时 trail=1 不动作
    const proj = currentProject()
    if (!proj) return
    applyTrail1()
    push({ name: 'project', projectId: proj.id }, 'trail')
  }, [applyTrail1, currentProject, dom, push])

  // trail 点击绑定（L2253-2259）：委托在 document 上（React 重渲染不摘、两层顶栏一起覆盖）。
  // oxlint react/refs 禁渲染期写 ref：句柄在 effect 里同步成最新（点击事件只读不写）。
  const actionsRef = useRef<{ toCanvas: typeof toCanvas; trailTo1: typeof trailTo1 }>({ toCanvas, trailTo1 })
  useEffect(() => {
    actionsRef.current.toCanvas = toCanvas
    actionsRef.current.trailTo1 = trailTo1
  })

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest?.('[data-trail]')
      if (!btn) return
      if (btn.getAttribute('data-trail') === '2') actionsRef.current.toCanvas({ instant: false })
      else actionsRef.current.trailTo1()
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  // ---- 位置变化的统一入口：push 已同步应用过就只记账；POP 按 idx 判方向（补充说明 §1.6） ----

  useEffect(() => {
    // 只在 location 真正变化时走一遍：applyRoute 等依赖（如 pane 状态）引发的 effect 重跑
    // 不代表一次导航，重放会把进行中的动画按 instant 掀掉。
    if (lastLocationRef.current === location) return
    lastLocationRef.current = location
    const parsed = parseM3xPath(location.pathname)
    setRoute(parsed)
    routeRef.current = parsed
    // 挂着的 fallback 属于被顶掉的旧路由时放下（如列表未到时用户导航去了别处）——不重放过期路由
    if (fallbackRouteRef.current && !routesEqual(fallbackRouteRef.current, parsed)) {
      fallbackRouteRef.current = null
    }

    const st = location.state as { idx?: number } | null
    const idx = typeof st?.idx === 'number' ? st.idx : undefined
    const navType = navigationType

    if (pendingRef.current) {
      const p = pendingRef.current
      pendingRef.current = null
      idxRef.current = idx ?? idxRef.current
      if (!routesEqual(p.route, parsed)) applyRoute(parsed, p.mode)
      return
    }

    if (firstRunRef.current) {
      firstRunRef.current = false
      idxRef.current = idx ?? 0
      // data-level 归属：#canvas 已带 data-level（固定装置由 React 按 state 前缀写，补充说明 §1.9）
      // 就不碰初始层级；产品入口（CanvasRoot 受控写法）没有该属性，引擎按当前路由 instant 落地。
      ownedRef.current = ownedRef.current ?? !document.getElementById('canvas')?.hasAttribute('data-level')
      if (ownedRef.current) applyRoute(parsed, 'instant')
      return
    }

    // POP 回到无 idx 的记录（评审 I1）：应用内 push 都带 idx，所以挂载前就存在的历史只可能是
    // 栈底首条——方向必为后退，按退场动画处理（§4.3「后退 = 逐层退场动画」），并把 idxRef 归位
    // 到 0，让后续前进/后退的序号比较继续成立。外部替换（REPLACE，无 idx）不是 POP，仍走
    // instant（保持「外部替换按前进」的语义）。
    if (navType === 'POP' && idx === undefined) {
      idxRef.current = 0
      applyRoute(parsed, 'back')
      return
    }

    const prev = idxRef.current
    idxRef.current = idx ?? prev
    if (idx === undefined || idx === prev) {
      // 外部替换（无 idx 记录）：按前进处理（instant 重进）
      applyRoute(parsed, 'instant')
      return
    }
    if (idx > prev) applyRoute(parsed, 'instant')
    else applyRoute(parsed, 'back')
    // navigationType 与 location 同源于一次导航，加进依赖不会引发额外重跑（上面有 lastLocation 守卫）
  }, [location, applyRoute, navigationType])

  const level: Level = route.name === 'canvas' ? 2 : route.name === 'project' ? 1 : 0

  // trailTo1 随任务 7 暴露：键盘 Esc 链的层级 0 分支「等同点 [data-trail="1"]」（补充说明 §1.3）；
  // gitViewHint 随 8b-4b③ 暴露（ToolPanes 透传给 GitSurface 的 desiredView）。
  return { route, level, openProject, openNode, openTool, toCanvas, setPane, pane, trailTo1, gitViewHint }
}
