import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'
import { t as i18nT } from 'i18next'
import type { TFunction } from 'i18next'

import { AuthProvider } from '@/modules/auth'
import { useProjectsState } from '@/modules/project-workspace/hooks/useProjectsState'
import { restoreSessionPure, toggleStarProjectPure } from '@/modules/sidebar/hooks/useSidebarController'
import { api } from '@/shared/api'
import { AuthGate } from '@/m3x/overlays/AuthGate'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { CostDialog, type SessionUsage } from '@/m3x/overlays/CostDialog'
import { FeedbackHost, showSnackbar } from '@/m3x/overlays/feedback'
import { IssueDialog } from '@/m3x/overlays/IssueDialog'
import { Palette, makePaletteProviders, type PaletteSources } from '@/m3x/overlays/Palette'
import { useDialogs } from '@/m3x/overlays/useDialogs'
import { WizardDialog, type WizardWorkspaceType } from '@/m3x/overlays/WizardDialog'
import { WorktreeDialog } from '@/m3x/overlays/WorktreeDialog'
import type { ArchivedSessionListItem, WizardStep } from '@/shared/types'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
import { DesignFixture } from '@/m3x/fixture/DesignFixtureRoute'
import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { CanvasRoot, type Size } from '@/m3x/shell/CanvasRoot'
import { L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { Dock, type DockKey } from '@/m3x/shell/Dock'
import { installKeyboard, type KeyboardHandlers } from '@/m3x/shell/keyboard'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { findConstellation, findNodeVM, parseM3xPath, trailOf, useM3xNav } from '@/m3x/shell/useM3xNav'
import { useSupState } from '@/m3x/shell/supState'
import { useM3xTheme } from '@/m3x/context/M3xThemeContext'
import { THEMES } from '@/m3x/theme'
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
// 鉴权门：第 7 期任务 5（§7.5 任务 7.4）在 AuthProvider 内挂 AuthGate（门序同 ProtectedRoute：
// isLoading → AuthLoadingScreen；needsSetup → C21 初始化卡；!user → 登录卡；user 就绪 → 工作区）。
// Esc 链第⑧条（#scrLogin.open）按裁定④在产品侧为 no-op：真实鉴权门不可 Esc 退出。
const onScrLoginEscNoop = () => {}

// dock FAB 菜单的终端标签占位回调（SSOT fabAction L2314-2324 的 dock 分支）：
// project 已在任务 7.6 接通新建项目向导（C28）；terminal → 新建终端标签（第 6 期 TM.tabs；
// openTool+setPane 已在 onDockFabAction 里按 SSOT 接好）。
const onNewTerminalRequest = () => {}

// 键盘的两个占位回调（补充说明 §1.3「占位回调」）：Ctrl+Shift+` 的终端标签与 Ctrl+Shift+F 的
// 终端内搜索随第 6 期进来（⌘K 面板已在第 7 期任务 7 接 togglePalette，不再占位）；
// preventDefault 在 installKeyboard 里照做。
const onTermNewPlaceholder = () => {}
const onTermSearchPlaceholder = () => {}

// /cost 对话框的用量展示值（SSOT L1720–1724 字面量同值）：触发源 #tokenChip / data-cost 菜单项随
// 第 5 期 5.8 接线（跨任务接线登记表行），真实数据源随 5.x 并轨时替换；在此之前产品入口无触发
// （固定装置可开）。
const COST_USAGE_PLACEHOLDER: SessionUsage = {
  inputTokens: '8,214',
  outputTokens: '4,187',
  cacheHit: '61%',
  contextWindow: '160k（VITE_CONTEXT_WINDOW 默认）',
  totalCost: '$0.08',
}

export function M3xApp() {
  const size = useWindowSize()

  return (
    <BrowserRouter basename={M3X_BASENAME}>
      {/* Provider 树包在 DesignFixture 的内层：固定装置页不发任何网络请求（计划 §3.3）——
          Auth/WS/SessionProtection 一挂就有 auth 探测、/ws 连接与每 5s 的运行会话对账，
          48 个对账状态每个都开一份会把这个套件压垮。只有真实数据外壳吃它们（补充说明 §1.8）。 */}
      <DesignFixture>
        <AuthProvider>
          <AuthGate size={size}>
            <WebSocketProvider>
              <SessionProtectionProvider>
                <M3xWorkspace size={size} />
              </SessionProtectionProvider>
            </WebSocketProvider>
          </AuthGate>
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

  // 顶层对话框状态机（第 7 期任务 1）：Esc 链第④条先关 useDialogs 里最上层开着的对话框
  // （settings→wizard→worktree→issue→cost，SSOT DOM 顺序）；全关落空再回退到 #dlgConfirm 的
  // 状态关闭（canvas.cancelDelete）。
  const dialogs = useDialogs()

  // 任务 7.6（新建项目向导 C28）：画布 FAB / dock FAB / 空态「新建项目」与「添加现有工作区」
  // 四处入口统一经 openWizard 打开同一向导（「添加现有工作区」预选 existing）；wizardStep 由
  // WizardDialog 的 onStepChange 上报，喂下面 useSupState 的 override。
  const [wizardInitialType, setWizardInitialType] = useState<WizardWorkspaceType>('new')
  const [wizardStep, setWizardStep] = useState<WizardStep>(1)
  const openWizard = (workspaceType: WizardWorkspaceType = 'new') => {
    setWizardInitialType(workspaceType)
    setWizardStep(1)
    dialogs.openDialog('wizard')
  }

  // 补稿件状态属性（任务 8，补充说明 §1.1 裁定 1 / PROP-007）：某个 C24 状态成立时在 #canvas
  // 上如实设 data-sup、不成立时摘掉——s22-sup.css 的全部状态规则以它为作用域，CSS 一字不改。
  // 引擎对「会话不存在」深链维持 L2（既定口径），所以 c24-chat 在产品里目前只在属性上成立，
  // 可见呈现随第 5 期 5.9「会话 404」。
  // 任务 7.6：向导打开期间 data-sup 单写者归 useSupState（override = 当前向导步骤的 c28 状态）——
  // 抗 projects 5s 对账重渲染（useSupState 重跑时仍写 override 值），关闭（undefined）后如实回到
  // c24 计算态。c28 两值已进 SupStateId（批 6 评审 P2-1），调用点不再需要断言。
  const wizardSup = dialogs.isOpen('wizard') ? (wizardStep === 1 ? 'c28-wizard1' : 'c28-wizard2') : undefined
  useSupState({
    projects: constellations,
    route: nav.route,
    pane: nav.pane,
    override: wizardSup,
  })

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

  // C18 任务 8a：归档会话列表（L1 的 sess-filters 已归档计数与归档卡）。
  // 数据源 = api.getArchivedSessions（GET /api/providers/sessions/archived，旧侧栏同源）；
  // 归档 / 恢复成功后经 reloadArchived 刷新（归档计数进筛选胶囊、恢复后卡片消失）。
  const [archivedSessions, setArchivedSessions] = useState<ArchivedSessionListItem[]>([])
  const reloadArchived = useCallback(async () => {
    const response = await api.getArchivedSessions()
    if (!response.ok) return
    const payload = (await response.json().catch(() => null)) as { data?: { sessions?: ArchivedSessionListItem[] } } | null
    setArchivedSessions(payload?.data?.sessions ?? [])
  }, [])
  // mount 取数经 ref 中转调用（WizardDialog loadFoldersRef 同款形状）——避免 effect 直呼
  // 组件内 setState（react/set-state-in-effect；lint 基线不增长）。
  const reloadArchivedRef = useRef<() => Promise<void>>()
  useEffect(() => {
    reloadArchivedRef.current = reloadArchived
  }, [reloadArchived])
  useEffect(() => {
    void reloadArchivedRef.current?.()
  }, [])

  // 任务 5 的画布动作接线（节点菜单五动作 / FAB 三动作 / 新建会话 / 删除确认链）：
  // 依赖全部来自旧数据层（补充说明 §1.6：复用既有新建会话流程，不另起一套 API 调用）。
  const canvas = useCanvasActions({
    constellations,
    route: nav.route,
    projects,
    api,
    createSession: createSessionViaApi,
    registerSession: registerOptimisticSession,
    onSessionDeleted: sidebarSharedProps.onSessionDelete,
    // C18 任务 8a：归档成功后刷新归档列表（归档计数进筛选胶囊）。
    reloadArchived: () => void reloadArchived(),
    // 任务 7.5（统一反馈）：新建会话成功的 snack 走模块级 store 的唯一入口。
    notify: showSnackbar,
    loadLayout: readLayout,
    saveLayout,
    // 任务 7.6：画布 FAB 菜单「新建项目」接通向导。
    onNewProject: () => openWizard('new'),
  })

  // 装饰随机按 DEV-009：产品运行时用按 id 播种的伪随机源（重渲染不跳变）
  const starsRng = useMemo(() => seededRandom('m3x:stars'), [])
  const worldRng = useMemo(() => seededRandom('m3x:world'), [])

  // ---------------- C18 任务 8a：星座头星标与项目菜单（sup-01 c18-l1） ----------------
  // 星标态来自数据层 Project.isStarred（星座头 const-star 的 aria-pressed / data-starred）；
  // 切换星标 = toggleStarProjectPure（api.toggleProjectStar）→ 成功 / 回滚都静默刷新项目列表，
  // isStarred 随之回真值（App 无乐观副本，旧侧栏的乐观序号机制在数据层刷新下不必要）。
  const starredProjectIds = useMemo(
    () => new Set(projects.filter((p) => p.isStarred).map((p) => p.projectId)),
    [projects],
  )
  const onToggleProjectStar = useCallback((projectId: string) => {
    void toggleStarProjectPure(api, {
      projectId,
      t: i18nT as TFunction,
      previousStarState: starredProjectIds.has(projectId),
      isLatestSequence: () => true,
      onOptimisticToggle: () => {},
      onServerState: () => void refreshProjectsSilently(),
      onRollback: () => void refreshProjectsSilently(),
    })
  }, [starredProjectIds, refreshProjectsSilently])
  // 重命名项目：口径同节点重命名的裁定 4——接到占位回调为止（canvas.onProjectRenameRequest）。
  // 归档项目：api.deleteProject(id, false)（软删 = 归档，restoreProject 可逆）→ 数据层摘除（会话随项目出画布）。
  const onArchiveProject = useCallback(async (projectId: string) => {
    const response = await api.deleteProject(projectId, false)
    if (response.ok) sidebarSharedProps.onProjectDelete(projectId)
    else console.error('[m3x] 归档项目失败', response.status)
  }, [sidebarSharedProps])
  // L1 归档卡的恢复：restoreSessionPure → 刷新项目列表与归档列表（卡片消失、会话回列表）。
  const onRestoreSession = useCallback((sessionId: string) => {
    void restoreSessionPure(api, {
      sessionId,
      t: i18nT as TFunction,
      onSuccess: async () => {
        await Promise.all([refreshProjectsSilently(), reloadArchived()])
      },
    })
  }, [refreshProjectsSilently, reloadArchived])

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

  // dock FAB 菜单（fabAction L2314-2324）：session 同画布 FAB 的新建会话；project 接新建项目向导；terminal 占位
  const onDockFabAction = (k: FabAction) => {
    if (k === 'session') {
      void canvas.newSessionNode()
      return
    }
    if (k === 'project') {
      openWizard('new')
      return
    }
    nav.openTool('term')
    nav.setPane('term')
    onNewTerminalRequest()
  }

  // ⌘K 空间搜索（第 7 期任务 7）：togglePalette（SSOT L2841-2846）的 React 化——open 状态在 App，
  // 「开时清空输入、重跑空过滤、聚焦 #svInput」由 Palette 在 open 翻转时做。三个入口都走它：
  // ⌘K（onPalette 无参翻转）/ Esc ③（onPaletteClose）/ btnSearch（CanvasTopBar onSearchClick）。
  const [paletteOpen, setPaletteOpen] = useState(false)
  const togglePalette = (force?: boolean) => {
    setPaletteOpen((prev) => (force === undefined ? !prev : force))
  }

  // 切换主题（SSOT cycleTheme L2772 的 React 化）：按 THEMES 顺序循环，写偏好由 M3xThemeProvider 承担。
  // useCallback（批 7 评审 P3-1）：身份稳定后 paletteProviders 的 useMemo 不再因它每渲染重算。
  const { theme, setTheme } = useM3xTheme()
  const cycleTheme = useCallback(() => {
    setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])
  }, [theme, setTheme])

  // ⌘K 的 providers（makePaletteProviders 的现役回调组装；Git/文件/提交不注册——第 6 期面板落地前
  // 产品入口不渲染这三个分区，跨任务接线登记表行）。条目数据源与 providers 各自 useMemo：
  // Palette 内部按它们记忆化条目列表，无渲染期取数 → setState 的环。
  const paletteSources = useMemo<PaletteSources>(
    () => ({ projects: constellations, tools: FIXED_TOOLS }),
    [constellations],
  )
  const paletteProviders = useMemo(
    () =>
      makePaletteProviders({
        constellations,
        tools: FIXED_TOOLS,
        currentSession: () => (nav.route.name === 'session' ? findNodeVM(constellations, nav.route.sessionId) : null),
        newSessionNode: () => { void canvas.newSessionNode() },
        fabTerminal: () => onDockFabAction('terminal'),
        openSettings: () => dialogs.openDialog('settings'),
        cycleTheme,
        onBubble: (node, proj) => canvas.onBubbleRequest(node.id, proj.id),
        notify: showSnackbar,
        openProject: (projectId) => nav.openProject(projectId),
        openNode: (sessionId) => nav.openNode(sessionId),
        openTool: (toolId, projectId) => nav.openTool(toolId, projectId),
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [constellations, canvas, dialogs.openDialog, cycleTheme, nav.route, nav.openProject, nav.openNode, nav.openTool, onDockFabAction],
  )

  // 键盘（installKeyboard）：句柄经 ref 同步到最新（引擎回调的身份随 pane/route 变化；事件里只读），
  // 监听器只装一次。trailTo1 = Esc 链层级 0 分支的「等同点 [data-trail="1"]」；onPalette / onPaletteClose =
  // Esc 链第③条的状态开合（⌘K 面板 open 状态在本组件，任务 7）；onDialogClose = Esc 链
  // 第④条的状态关闭（修复轮 1 I1）：由 React 状态持有的对话框必须经状态关闭，摘类会在重渲染/
  // 重挂载时复活——现在先 closeTopmost()（通用对话框层），落空才轮到 #dlgConfirm（canvas.cancelDelete）。
  // 打开的对话框本身由 DialogLayer 的 capture 先拦 Esc（stopPropagation），第④条只在没有容器拦住时到达。
  const kbRef = useRef<KeyboardHandlers>({
    onPalette: () => togglePalette(),
    onTermNew: onTermNewPlaceholder,
    onTermSearch: onTermSearchPlaceholder,
    toCanvas: () => {},
    backToL1: () => {},
    onPaletteClose: () => togglePalette(false),
    onDialogClose: () => {},
    onScrLoginEsc: onScrLoginEscNoop,
  })
  useEffect(() => {
    kbRef.current = {
      onPalette: () => togglePalette(),
      onTermNew: onTermNewPlaceholder,
      onTermSearch: onTermSearchPlaceholder,
      toCanvas: nav.toCanvas,
      backToL1: nav.trailTo1,
      onPaletteClose: () => togglePalette(false),
      onDialogClose: () => { if (!dialogs.closeTopmost()) canvas.cancelDelete() },
      onScrLoginEsc: onScrLoginEscNoop,
    }
  })
  useEffect(() => installKeyboard({
    onPalette: () => kbRef.current.onPalette(),
    onTermNew: () => kbRef.current.onTermNew(),
    onTermSearch: () => kbRef.current.onTermSearch(),
    toCanvas: (opts) => kbRef.current.toCanvas(opts),
    backToL1: () => kbRef.current.backToL1(),
    onPaletteClose: () => kbRef.current.onPaletteClose(),
    onDialogClose: () => kbRef.current.onDialogClose(),
    onScrLoginEsc: () => kbRef.current.onScrLoginEsc(),
  }), [])

  return (
    // CanvasRoot 受控写法：不传 level → #canvas 不带 data-level，层级由导航引擎直接写（补充说明 §1.9）
    <CanvasRoot size={size}>
      <div id="l2">
        {/* gearBtn → openSettings('settings')（SSOT L2761 的 openSettings；对话框开合由
            useDialogs 状态持有，Esc 第④条经 closeTopmost 状态关闭——不摘类）。
            btnSearch → togglePalette(true)（SSOT L2851，任务 7 接线）。 */}
        <CanvasTopBar onGearClick={() => dialogs.openDialog('settings')} onSearchClick={() => togglePalette(true)} />
        <Stars rng={starsRng} />
        <World
          constellations={constellations}
          rng={worldRng}
          onOpenProject={nav.openProject}
          onOpenNode={(nodeId) => nav.openNode(nodeId)}
          onOpenTool={(toolId, projectId) => nav.openTool(toolId, projectId)}
          // C18 任务 8a：星座头星标与项目菜单（重命名占位 / toggleStarProjectPure / api 归档项目）。
          starredProjectIds={starredProjectIds}
          onToggleProjectStar={onToggleProjectStar}
          onRenameProject={canvas.onProjectRenameRequest}
          onArchiveProject={(projectId) => void onArchiveProject(projectId)}
          onRenameRequest={canvas.onRenameRequest}
          onNodeMenuAction={canvas.onNodeMenuAction}
          onBubbleRequest={canvas.onBubbleRequest}
          onSaveNodePosition={(nodeId, projectId, nx, ny) => {
            // 拖动落盘（任务 4.3）：一次写入偏好 + bump layoutVersion 重算 VM（VM 真值与落盘一致）
            canvas.onNodeMoved(nodeId, projectId, nx, ny)
            setLayoutVersion((v) => v + 1)
          }}
          onFabAction={canvas.onFabAction}
          onNewProject={() => openWizard('new')}
          onAddWorkspace={() => openWizard('existing')}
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
            // C18 任务 8a：本项目的归档会话（sess-filters 计数与归档卡；无归档则不渲染）。
            // msgs 无数据源（archived 接口不带计数）→ 不渲染计数；accent 缺省 a1。
            archivedSessions={archivedSessions
              .filter((s) => s.projectId === l1Project.id)
              .map((s) => ({
                id: s.sessionId,
                title: s.sessionTitle,
                provider: s.provider,
                icon: s.provider === 'claude' ? 'i-claude' : s.provider === 'zcode' ? 'i-zcode' : 'i-chat',
                accent: 0 as const,
              }))}
            onRestoreSession={onRestoreSession}
          />
        )}
      </div>
      {/* L0 沉浸层的壳（SSOT L1159-1174）：顶栏 trail + .l0-panes 六个面板容器（chat/term/files/git/board/stats）。
          chat 的内容由第 5 期（composer / 转录）填进 #pane-chat；.on 由导航引擎的 setPane 驱动（L2261-2265）。 */}
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} />
      {/* Compact 浮动工具 dock（SSOT L1538-1552）：display 由切片控制（仅 compact），高亮由引擎的
          updateDock 驱动（L2266-2272）；点击派发见 onDock / onDockFabAction。 */}
      <Dock onDock={onDock} onFabAction={onDockFabAction} />
      {/* ⌘K 空间搜索（第 7 期任务 7，SSOT L1557-1564 的 #searchview；与 SSOT 同位——dock 之后、
          对话框层之前）。open 状态在本组件（togglePalette）；Esc ③ 经 keyboard 的 onPaletteClose
          状态关闭（键盘链不摘类），条目命中先关面板再 go（paletteGo L2829-2833）。 */}
      <Palette open={paletteOpen} providers={paletteProviders} sources={paletteSources} onToggle={togglePalette} />
      {/* 删除会话节点的确认对话框（SSOT L1671-1678：#dlgConfirm 在 #canvas 之内；
          属性与文案复用 ov.confirm 对账通过的那套）。焦点陷阱与 Esc 随第 7 期。 */}
      <ConfirmDialog
        id="dlgConfirm"
        open={canvas.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={canvas.cancelDelete}
        onConfirm={() => void canvas.confirmDelete()}
      />
      {/* 设置对话框（第 7 期任务 2，SSOT L1567-1672）：initialTab = useDialogs 的 settingsTab
          （openDialog('settings', {settingsTab}) 带初值、不带参数重开保持上一分区）；令牌删除确认
          随任务 5 的 requestConfirm 接线（先留回调 prop）。 */}
      <SettingsDialog
        open={dialogs.isOpen('settings')}
        initialTab={dialogs.settingsTab}
        onClose={() => dialogs.closeDialog('settings')}
      />
      {/* 新建项目向导（第 7 期任务 6，sup-01 L2223–2252）：四处入口（画布/FAB/dock/空态）统一经
          openWizard 打开；「添加现有工作区」预选 existing；创建成功后静默刷新项目列表。
          onStepChange 上报步骤给 useSupState 的 override（data-sup 单写者口径，见上方注）。 */}
      <WizardDialog
        open={dialogs.isOpen('wizard')}
        initialWorkspaceType={wizardInitialType}
        onStepChange={setWizardStep}
        onClose={() => dialogs.closeDialog('wizard')}
        onProjectCreated={() => {
          void refreshProjectsSilently()
        }}
      />
      {/* 新建 worktree 对话框（第 7 期任务 3，SSOT L1685–1698）：产品入口 = git 面板的 btnWtNew
          （SSOT L2688；git 面板属第 6 期——本树未并轨，入口未触发属登记表现状，固定装置可开）。
          onCreate 注入 git 侧创建流程：与旧 NewWorktreeModal 同一服务端端点（api.worktrees.create，
          openAfter 时 api.worktrees.open，见 WorktreesView/useWorktreesController）；真项目上下文
          （branch/base/branches/repositoryRoot 与真 onCreate）随第 6 期并轨替换占位。 */}
      <WorktreeDialog
        open={dialogs.isOpen('worktree')}
        branch=""
        base={null}
        branches={[]}
        repositoryRoot=""
        onClose={() => dialogs.closeDialog('worktree')}
        onCreate={async () => false}
      />
      {/* Issue 详情对话框（第 7 期任务 3，SSOT L1702–1711）：数据源 = github-board 的 issue detail
          （第 6 期；p6 车道另有 tools/board 最小版待集成期并轨）——issue=null 占位，入口未触发属
          登记表现状。 */}
      <IssueDialog
        open={dialogs.isOpen('issue')}
        issue={null}
        onClose={() => dialogs.closeDialog('issue')}
      />
      {/* /cost 会话用量对话框（第 7 期任务 3，SSOT L1715–1726）：触发源接线归 5.8（登记表）。 */}
      <CostDialog
        open={dialogs.isOpen('cost')}
        usage={COST_USAGE_PLACEHOLDER}
        onClose={() => dialogs.closeDialog('cost')}
      />
      {/* 统一反馈 snackbar（第 7 期任务 4/7.5，SSOT L1743/L1889）：#snackbar 挂在 #canvas 之内
          （SSOT 同位），呈现模块级 store 的反馈——FileTree toast 替换与各处 showSnackbar /
          requestConfirm 都经它落 DOM。 */}
      <FeedbackHost />
    </CanvasRoot>
  )
}
