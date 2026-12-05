import { useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'

import { AuthProvider } from '@/modules/auth'
import { useProjectsState } from '@/modules/project-workspace/hooks/useProjectsState'
import { api } from '@/shared/api'
import { SessionChatPane } from '@/m3x/chat/SessionChatPane'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { RenameDialog } from '@/m3x/overlays/RenameDialog'
import { DesignFixture } from '@/m3x/fixture/DesignFixtureRoute'
import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { CanvasRoot, type Size } from '@/m3x/shell/CanvasRoot'
import { L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { Dock, type DockKey } from '@/m3x/shell/Dock'
import { installKeyboard, type KeyboardHandlers } from '@/m3x/shell/keyboard'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import { terminalCommands } from '@/m3x/tools/terminal/terminalCommands'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { findConstellation, findNodeVM, parseM3xPath, trailOf, useM3xNav } from '@/m3x/shell/useM3xNav'
import { useSupState } from '@/m3x/shell/supState'
import { DELETE_CONFIRM_PROPS, useCanvasActions, type CreateSessionArgs, type CreateSessionOutcome } from '@/m3x/shell/useCanvasActions'
import type { FabAction } from '@/m3x/shell/FabMenu'
import { seededRandom } from '@/m3x/motion/seededRandom'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { useWindowSize } from '@/m3x/shell/useWindowSize'
import { SessionProtectionProvider, useSessionProtectionActions } from '@/shared/context/SessionProtectionContext'
import { WebSocketProvider, useWebSocket } from '@/shared/context/WebSocketContext'
import { useDeviceSettings } from '@/shared/hooks/useDeviceSettings'
import { readLayout, saveLayout, FIXED_TOOLS, type ConstellationVM } from '@/m3x/viewmodels'
import { composeConstellations } from '@/m3x/shell/composeConstellations'

/**
 * 迁移期的路由 basename（补充说明 §1.2）：BASE_URL 去掉尾斜杠后与 /m3x.html 拼接，
 * 不抢旧壳（index.html）的 /、/session/:id 等路径——开发期 /m3x.html/xxx 由 vite 的 dev
 * 中间件改写回 /m3x.html；第 10 期入口互换时把这条改成空串，五个 §4.3 路径的定义一个字不用动。
 */
const M3X_BASENAME = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/m3x.html`

// 新建会话流程第一步的适配（任务 5）：与旧壳 composer 同一端点（POST /api/providers/sessions，
// initialMessage 缺省不传——画布上的新会话节点不带首条消息），返回值收窄成 useCanvasActions 的形状。
// 第二步（registerOptimisticSession）与删除（sidebarSharedProps.onSessionDelete）直接复用 useProjectsState。
const createSessionViaApi = async ({ provider, projectPath }: CreateSessionArgs): Promise<CreateSessionOutcome> => {
  const response = await api.providers.createSession({ provider, projectPath })
  if (!response.ok) {
    return { ok: false, sessionId: null, status: response.status }
  }
  const body = (await response.json().catch(() => null)) as { data?: { sessionId?: string } } | null
  return { ok: true, sessionId: body?.data?.sessionId || null }
}

// 本期真实外壳：Provider 只包 useM3xNav / useProjectsState 真正消费的三个（能少包就少包，补充说明 §1.8）：
// - AuthProvider：WebSocketProvider 内部 useAuth 取连接凭据（auth token / bypass）；
// - WebSocketProvider：useProjectsState 只用它的 subscribe（统一事件流的会话/项目增量）；
// - SessionProtectionProvider：isSessionProcessing——运行状态 isRunning 的来源（api.runningSessions
//   每 5s 对账 + ws status 帧），attention 用 useProjectsState 自己维护的 attentionSessionIds。
// 不包：I18nextProvider（i18n 在 main.tsx 的模块导入里已对默认实例 init，useTranslation 可用）、
// ThemeProvider / UiPreferencesProvider（新壳有自己的 M3xThemeProvider，已在入口挂）、
// PluginsProvider / ProjectsStateProvider / PaletteOpsProvider（旧工作区 UI 的依赖，新壳本期不渲染它们）。
// 不挂 ProtectedRoute：新壳本期不做自己的鉴权门（与旧壳共享会话，未登录时的接口行为由 api 层决定）。
// dock FAB 菜单的两个占位回调（SSOT fabAction L2314-2324 的 dock 分支，补充说明 §1.2「这里只到回调」）：
// project → 新建项目向导（第 7 期 C28）；terminal 分支自任务 1 起接真实行为（openDockFabAction 里
// openTool+setPane 之后经终端命令总线新建标签），不再需要占位回调。
const onNewProjectRequest = () => {}

// 键盘的占位回调（补充说明 §1.3）：⌘K 面板第 7 期仍是占位；终端的三个快捷键自任务 1 起在
// kbRef 里接真实行为（终端命令总线 → ToolPanes 的 TerminalSurface）。
const onPalettePlaceholder = () => {}
// Esc 链第⑥条的指示器停止回调（任务 6 的登记接线）：show class 由 React 状态持有（Indicator 的
// running），键盘必须走状态回调而不是摘类。真实会话指示器的 running 状态随任务 5.9 的会话接线，
// 本期产品树尚无 #indicator——占位回调与 onPalette 同款（Esc ⑥ 在产品里命中不了）。
const onIndicatorStopPlaceholder = () => {}

export function M3xApp() {
  const size = useWindowSize()

  return (
    <BrowserRouter basename={M3X_BASENAME}>
      {/* Provider 树包在 DesignFixture 的内层：固定装置页不发任何网络请求（计划 §3.3）——
          Auth/WS/SessionProtection 一挂就有 auth 探测、/ws 连接与每 5s 的运行会话对账，
          48 个对账状态每个都开一份会把这个套件压垮。只有真实数据外壳吃它们（补充说明 §1.8）。 */}
      <DesignFixture>
        <AuthProvider>
          <WebSocketProvider>
            <SessionProtectionProvider>
              <M3xWorkspace size={size} />
            </SessionProtectionProvider>
          </WebSocketProvider>
        </AuthProvider>
      </DesignFixture>
    </BrowserRouter>
  )
}

// 真实数据从本任务起进产品入口（补充说明 §1.8）：旧壳的数据层（useProjectsState）取项目与会话，
// 经 toConstellationVM 映射成画布 VM。三层的壳按 SSOT 静态骨架立起来；#l1Body（任务 6）与
// .l0-panes（任务 7）本任务不画。世界渲染的事件回调（节点点击 / 星座打开）随任务 5 的交互接线。
function M3xWorkspace({ size }: { size: Size }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { isMobile } = useDeviceSettings({ trackPWA: false })
  const { subscribe } = useWebSocket()
  const { isSessionProcessing } = useSessionProtectionActions()

  // 深链的 sessionId（/session/:id）交给旧数据层做「不在分页项目里」的后端查找
  const sessionId = useMemo(() => {
    const route = parseM3xPath(pathname)
    return route.name === 'session' ? route.sessionId : undefined
  }, [pathname])

  const { projects, selectedProject, selectedSession, sidebarSharedProps, registerOptimisticSession, refreshProjectsSilently } = useProjectsState({
    sessionId,
    navigate,
    subscribe,
    isMobile,
    isSessionProcessing,
    // 新壳的 URL 即状态（DEC-04）：'/' 就是画布，旧壳的 W-B② 位置记忆恢复（落地后重定向到
    // 上次会话）在这里关掉——深链恢复由 URL 本身承担。
    restoreLocation: false,
  })

  // 画布布局：拖动重排的持久化（DEC-05）。layoutVersion（任务 4.3，Review Focus 3）进依赖数组：
  // 拖动落盘后 bump 重算 VM——真值与落盘一致；落盘前的无关重渲染不覆盖拖拽位置（Node 直写
  // el.style 的 px 位置，React 的 style prop 无 diff 不清理，拖动 × 重渲染分析见子计划要点 3）。
  const [layoutVersion, setLayoutVersion] = useState(0)
  const constellations = useMemo(
    () =>
      composeConstellations(projects, selectedProject, selectedSession, {
        isRunning: (id) => isSessionProcessing(id),
        attention: sidebarSharedProps.attentionSessionIds,
        layout: readLayout(),
      }),
    // layoutVersion 是刻意的缓存失效键（拖动落盘后 bump 重算 VM，子计划任务 3 Step 3）：
    // composeConstellations 不直接消费它，linter 视为 unnecessary——在此豁免一条。
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [projects, selectedProject, selectedSession, sidebarSharedProps.attentionSessionIds, isSessionProcessing, layoutVersion],
  )

  const nav = useM3xNav(constellations)
  const sel = trailOf(constellations, nav.route)

  // 会话 404 的瞬态分支信号（任务 5.9 的登记接线）：与 supStateFor 的 c24-chat 条件同一谓词
  // （会话路由 + VM 查不到）——卡与 data-sup=c24-chat 同生同灭，切片规则放出卡片的前提属性
  // 与渲染树一致（PROP-007；「查找完成且为空」的精确信号在数据层占位条目，但卡片只在 #l0 可见
  // 时才见得到，而引擎对未知会话维持 L2（nav.test 钉死的既定口径）→ 深链解析竞态窗口里两者
  // 同时成立又同时清除，不可见的渲染树不需要更细的信号）。
  const sessionMissing =
    nav.route.name === 'session' && !findNodeVM(constellations, nav.route.sessionId)

  // /cost 对话框的开态（任务 8 的登记接线）：React 状态持有（Esc 链第④条经 onDialogClose 走
  // 状态关闭——摘类会失配复活）。开入口（tokenChip / 斜杠 /cost → showCostModal 语义）随
  // composer 的产品接线进来；本期先立结构（Esc 可关、onDialogClose 泛化的持有层）。
  const [costOpen, setCostOpen] = useState(false)

  // 补稿件状态属性（任务 8，补充说明 §1.1 裁定 1 / PROP-007）：某个 C24 状态成立时在 #canvas
  // 上如实设 data-sup、不成立时摘掉——s22-sup.css 的全部状态规则以它为作用域，CSS 一字不改。
  // 引擎对「会话不存在」深链维持 L2（既定口径），所以 c24-chat 在产品里目前只在属性上成立，
  // 可见呈现随第 5 期 5.9「会话 404」。
  useSupState({ projects: constellations, route: nav.route, pane: nav.pane })

  // L1 项目星座的当前项目（任务 6 立框架；任务 8/CP3 修正为 sticky）。SSOT renderL1（L2178-2211）
  // 的产出在路由离开后仍留在 DOM——openProject/openTool 只摘 #l1 的 .show，从不清内容；W4 trail2
  // 定格帧实测（2026-11-29）：退场过渡 0-340ms 里 #l1 仍不透明地盖在画布上，设计侧会话列还在，
  // 按 route 当场清空则两侧帧必不等（6.5% 像素差）。所以：按路由算「想要的项目」，非空时固化；
  // 路由回 canvas 后 sticky 继续喂给 ProjectLayer，内容随 #l1 一起淡出，而不是瞬间消失。
  // sticky 只在「有过打开」后非空——从未打开时 #l1Body 为空（设计稿同）。
  // 固化用 React 官方的「从上一次渲染存储信息」模式（You Might Not Need an Effect → Adjusting
  // state when a prop changes）：渲染期受守卫的 setState，React 立即重渲染并丢弃第一次输出，
  // 不经 effect——避开 set-state-in-effect 与 refs 两条 React Compiler 提示（lint 基线 162 不增长）。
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

  // 任务 5 的画布动作接线（节点菜单四动作 / FAB 三动作 / 新建会话 / 删除确认链）：
  // 依赖全部来自旧数据层（补充说明 §1.6：复用既有新建会话流程，不另起一套 API 调用）。
  // openTerminal（任务 1，跨任务接线登记表第一行）：canvas FAB 的 terminal 分支走 SSOT L2862
  // 的三连——与键盘 Ctrl+Shift+` 共用同一实现（下面 openTerminalViaShortcut）。
  const openTerminalViaShortcut = () => {
    nav.openTool('term')
    nav.setPane('term')
    terminalCommands.newTab()
  }
  const canvas = useCanvasActions({
    constellations,
    route: nav.route,
    projects,
    api,
    createSession: createSessionViaApi,
    registerSession: registerOptimisticSession,
    onSessionDeleted: sidebarSharedProps.onSessionDelete,
    // 重命名成功后的数据层刷新（侧栏 updateSessionSummary 的 onRefresh 对应物；服务端 rename
    // 不广播 upsert——sessions.service.ts renameSessionById 无 broadcast，侧栏也是显式刷新）。
    onRenamed: refreshProjectsSilently,
    loadLayout: readLayout,
    saveLayout,
    openTerminal: openTerminalViaShortcut,
  })

  // 装饰随机按 DEV-009：产品运行时用按 id 播种的伪随机源（重渲染不跳变）
  const starsRng = useMemo(() => seededRandom('m3x:stars'), [])
  const worldRng = useMemo(() => seededRandom('m3x:world'), [])

  // dock 的五钮点击（SSOT L2273-2279）：canvas → toCanvas(false)；其余 → openTool(k) + setPane(k)
  // （引擎的 openTool 内部已带 setPane 语义，这里照 SSOT 再显式调一次 setPane，幂等）。
  const onDock = (k: DockKey) => {
    if (k === 'canvas') {
      nav.toCanvas({ instant: false })
      return
    }
    nav.openTool(k)
    nav.setPane(k)
  }

  // dock FAB 菜单（fabAction L2314-2324）：session 同画布 FAB 的新建会话；project 仍占位（第 7 期）；
  // terminal 与键盘 Ctrl+Shift+` 同款三连（任务 1：openTool+setPane 后经命令总线新建标签）。
  const onDockFabAction = (k: FabAction) => {
    if (k === 'session') {
      void canvas.newSessionNode()
      return
    }
    if (k === 'project') {
      onNewProjectRequest()
      return
    }
    openTerminalViaShortcut()
  }

  // 键盘（installKeyboard）：句柄经 ref 同步到最新（引擎回调的身份随 pane/route 变化；事件里只读），
  // 监听器只装一次。trailTo1 = Esc 链层级 0 分支的「等同点 [data-trail="1"]」；onDialogClose = Esc 链
  // 第④条的状态关闭（修复轮 1 I1）：由 React 状态持有的对话框（#dlgConfirm ← canvas.confirmOpen、
  // #dlgRename ← canvas.renameOpen、#dlgCost ← costOpen）必须经状态关闭，摘类会在重渲染/重挂载时
  // 复活。三个对话框各由各自的 React 状态持有，这里「关最上层的 .dialog-layer.open」：层检测仍是
  // keyboard.ts 的 DOM 查询，这里只决定「关谁」与「怎么关」（一律经状态回调，Esc 纪律）。上下序 =
  // 挂载序（后挂者在上）：下方按 #dlgConfirm → #dlgRename → #dlgCost 挂载，所以开着的那一层里
  // 先 cost、再 rename、最后 confirm（输入框上的 Esc 在 RenameDialog 里就地接并 stopPropagation，
  // sup-02 同款；全局链只收输入框之外的 Esc）。任务 1：onTermNew/onTermSearch 接终端命令总线
  // （Ctrl+Shift+` 的三连与 FAB 分支共用 openTerminalViaShortcut）；onTermSearchClose = Esc 链第⑤条
  // 的状态关闭（终端搜索条是 React 状态，同 I1 口径，keyboard.ts 不再摘类）。
  const kbRef = useRef<KeyboardHandlers>({
    onPalette: onPalettePlaceholder,
    onTermNew: () => {},
    onTermSearch: () => {},
    onTermSearchClose: () => {},
    toCanvas: () => {},
    backToL1: () => {},
    onDialogClose: () => {},
    onIndicatorStop: onIndicatorStopPlaceholder,
  })
  useEffect(() => {
    kbRef.current = {
      onPalette: onPalettePlaceholder,
      onTermNew: openTerminalViaShortcut,
      onTermSearch: () => terminalCommands.openSearch(),
      onTermSearchClose: () => terminalCommands.closeSearch(),
      toCanvas: nav.toCanvas,
      backToL1: nav.trailTo1,
      onDialogClose: () => {
        if (costOpen) {
          setCostOpen(false)
          return
        }
        if (canvas.renameOpen) canvas.cancelRename()
        else canvas.cancelDelete()
      },
      onIndicatorStop: onIndicatorStopPlaceholder,
    }
  })
  useEffect(() => installKeyboard({
    onPalette: () => kbRef.current.onPalette(),
    onTermNew: () => kbRef.current.onTermNew(),
    onTermSearch: () => kbRef.current.onTermSearch(),
    onTermSearchClose: () => kbRef.current.onTermSearchClose(),
    toCanvas: (opts) => kbRef.current.toCanvas(opts),
    backToL1: () => kbRef.current.backToL1(),
    onDialogClose: () => kbRef.current.onDialogClose(),
    onIndicatorStop: () => kbRef.current.onIndicatorStop?.(),
  }), [])

  return (
    // CanvasRoot 受控写法：不传 level → #canvas 不带 data-level，层级由导航引擎直接写（补充说明 §1.9）
    <CanvasRoot size={size}>
      <div id="l2">
        <CanvasTopBar />
        <Stars rng={starsRng} />
        <World
          constellations={constellations}
          rng={worldRng}
          onOpenProject={nav.openProject}
          onOpenNode={(nodeId) => nav.openNode(nodeId)}
          onOpenTool={(toolId, projectId) => nav.openTool(toolId, projectId)}
          onRenameRequest={canvas.onRenameRequest}
          onNodeMenuAction={canvas.onNodeMenuAction}
          onBubbleRequest={canvas.onBubbleRequest}
          onSaveNodePosition={(nodeId, projectId, nx, ny) => {
            // 拖动落盘（任务 4.3）：一次写入偏好 + bump layoutVersion 重算 VM（VM 真值与落盘一致）
            canvas.onNodeMoved(nodeId, projectId, nx, ny)
            setLayoutVersion((v) => v + 1)
          }}
          onFabAction={canvas.onFabAction}
          onNewProject={onNewProjectRequest}
        />
      </div>
      {/* L1 项目星座的壳（SSOT L1140-1158）：#l1Body（会话列 + 工具格）= 任务 6 的 ProjectLayer。
          工具副标题本期用 SSOT 的固定值（FIXED_TOOLS，缺口记任务报告）。 */}
      <div id="l1">
        {/* SSOT 的 #l1ProjName（L1147/L2169）在 toCanvas 后不清——trail2 退场帧里名字还在（W4 实测）。
            与 l1Project 同一 sticky 语义，名字取 sticky 项目而不是按 route 清空（trailOf 的 canvas 分支
            返回空串，那只该管 L0 的 trail——L0 的挂起序列随第 5 期转录进来时一并裁定）。 */}
        <L1TrailTop name={l1Project?.name ?? ''} />
        {l1Project && (
          <ProjectLayer
            project={l1Project}
            tools={FIXED_TOOLS}
            onOpenNode={(sessionId) => nav.openNode(sessionId)}
            onOpenTool={(toolId) => nav.openTool(toolId, l1Project.id)}
            onNewSession={() => void canvas.newSessionNode()}
          />
        )}
      </div>
      {/* L0 沉浸层的壳（SSOT L1159-1174）：顶栏 trail + .l0-panes 六个面板容器（chat/term/files/git/board/stats）。
          chat 的内容由第 5 期（composer / 转录）填进 #pane-chat；.on 由导航引擎的 setPane 驱动（L2261-2265）。 */}
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode}>
        {/* 任务 5.2 的登记接线点：会话路由的 L0 chat 面挂真实 ChatPane（转录 + composer 插槽）。
            真实会话消息的数据接线已随批 7 接线（批 6 评审 P2-1 的裁定补批）：SessionChatPane 消费
            既有逻辑链（useChatSessionState 的滚动/分页所有权在 #chatScroll、发送走
            useChatComposerState 的既有 handleSubmit、收链经 useChatRealtimeHandlers——组件内注释
            有组装面全录），转录与发送复用 5.2 的管线与既有会话链，src/modules/chat/** 零改动。
            emptyPicker=false：C02 选择器是补稿件 .sup 载体，产品的成立条件「空会话还没有模型」
            仍随选择器逻辑接线补进 supStateFor（supState.ts 头注登记事项）——接前不在产品渲染
            （EmptyStates 的「本期只由固定装置渲染」同款先例），对账载体在固定装置的 c02-picker。
            任务 5.9 的 404 瞬态分支接线：sessionMissing 成立时 ChatPane 渲染 sup-empty-chat 卡
            （supState.ts L16-18 注释承诺收口；「返回画布」接导航引擎），链不挂（空壳行为不变）。
            /cost 的开入口随 composer 接线进来：onShowCost 置 costOpen（Esc ④ 走状态关闭）。 */}
        {nav.route.name === 'session' && (
          <SessionChatPane
            isActive={nav.pane === 'chat'}
            selectedProject={selectedProject}
            selectedSession={selectedSession?.id === nav.route.sessionId ? selectedSession : null}
            sessionMissing={sessionMissing}
            onBackToCanvas={() => nav.toCanvas({ instant: false })}
            onShowCost={() => setCostOpen(true)}
          />
        )}
      </ImmersiveLayer>
      {/* 五个工具表面的挂载总线（任务 1，SSOT L2226-2243 openTool 的落点）：经 PanePortal 进
          ImmersiveLayer 的 .l0pane 容器；files/git/board/stats 随任务 3–6 逐个填。 */}
      <ToolPanes route={nav.route} pane={nav.pane} projects={constellations} legacyProjects={projects} />
      {/* Compact 浮动工具 dock（SSOT L1538-1552）：display 由切片控制（仅 compact），高亮由引擎的
          updateDock 驱动（L2266-2272）；点击派发见 onDock / onDockFabAction。 */}
      <Dock onDock={onDock} onFabAction={onDockFabAction} />
      {/* 删除会话节点的确认对话框（SSOT L1671-1678：#dlgConfirm 在 #canvas 之内；
          属性与文案复用 ov.confirm 对账通过的那套）。焦点陷阱与 Esc 随第 7 期。 */}
      <ConfirmDialog
        id="dlgConfirm"
        open={canvas.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={canvas.cancelDelete}
        onConfirm={() => void canvas.confirmDelete()}
      />
      {/* 重命名会话对话框（sup-02 的 #dlgRename，CP4 裁定③后半句）：开/关与目标会话在
          useCanvasActions（canvas.renameOpen 先例同 confirmOpen），保存走既有 renameSessionPure
          消费链；Esc 同 #dlgConfirm 走全局链的 onDialogClose 分发（第 7 期统一 keyboard 链）。 */}
      <RenameDialog
        open={canvas.renameOpen}
        title={canvas.renameTitle}
        onCancel={canvas.cancelRename}
        onSave={(summary) => void canvas.confirmRename(summary)}
      />
      {/* /cost 对话框（任务 8，SSOT L1715-1726；裁定②：chat 自带对话框，落 src/m3x/chat/）。
          在 #dlgConfirm / #dlgRename 之后挂载（后挂者在上）——Esc ④ 的分发按此序先关它。
          开入口随 composer 的产品接线进来；闭口走状态（Esc ④ + scrim/关闭钮）。 */}
      <CostDialog open={costOpen} onClose={() => setCostOpen(false)} />
    </CanvasRoot>
  )
}
