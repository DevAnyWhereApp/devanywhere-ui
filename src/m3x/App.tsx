import { useMemo } from 'react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'

import { AuthProvider } from '@/modules/auth'
import { useProjectsState } from '@/modules/project-workspace/hooks/useProjectsState'
import { api } from '@/shared/api'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { DesignFixture } from '@/m3x/fixture/DesignFixtureRoute'
import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { CanvasRoot, type Size } from '@/m3x/shell/CanvasRoot'
import { L0TrailTop, L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { findConstellation, findNodeVM, parseM3xPath, trailOf, useM3xNav } from '@/m3x/shell/useM3xNav'
import { DELETE_CONFIRM_PROPS, useCanvasActions, type CreateSessionArgs, type CreateSessionOutcome } from '@/m3x/shell/useCanvasActions'
import { seededRandom } from '@/m3x/motion/seededRandom'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { useWindowSize } from '@/m3x/shell/useWindowSize'
import { SessionProtectionProvider, useSessionProtectionActions } from '@/shared/context/SessionProtectionContext'
import { WebSocketProvider, useWebSocket } from '@/shared/context/WebSocketContext'
import { useDeviceSettings } from '@/shared/hooks/useDeviceSettings'
import { readLayout, saveLayout, FIXED_TOOLS } from '@/m3x/viewmodels'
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

  const { projects, selectedProject, selectedSession, sidebarSharedProps, registerOptimisticSession } = useProjectsState({
    sessionId,
    navigate,
    subscribe,
    isMobile,
    isSessionProcessing,
    // 新壳的 URL 即状态（DEC-04）：'/' 就是画布，旧壳的 W-B② 位置记忆恢复（落地后重定向到
    // 上次会话）在这里关掉——深链恢复由 URL 本身承担。
    restoreLocation: false,
  })

  // 画布布局：拖动重排的持久化（DEC-05）；本任务只读不写（拖动随任务 5）
  const constellations = useMemo(
    () =>
      composeConstellations(projects, selectedProject, selectedSession, {
        isRunning: (id) => isSessionProcessing(id),
        attention: sidebarSharedProps.attentionSessionIds,
        layout: readLayout(),
      }),
    [projects, selectedProject, selectedSession, sidebarSharedProps.attentionSessionIds, isSessionProcessing],
  )

  const nav = useM3xNav(constellations)
  const sel = trailOf(constellations, nav.route)

  // L1 项目星座的当前项目（任务 6）：L1 在 project 路由显示，session / tool 路由时 #l1 虽已让位
  // L0 但内容保持在 DOM 里（SSOT openNode/openTool 只摘 #l1 的 .show，不清 renderL1 的产出），
  // 所以这三种路由都挂 ProjectLayer；canvas 路由不挂（#l1 整层隐藏）。
  const l1Project = useMemo(() => {
    const r = nav.route
    if (r.name === 'project') return findConstellation(constellations, r.projectId)
    if (r.name === 'session') return findNodeVM(constellations, r.sessionId)?.proj ?? null
    if (r.name === 'tool') return findConstellation(constellations, r.projectId)
    return null
  }, [constellations, nav.route])

  // 任务 5 的画布动作接线（节点菜单四动作 / FAB 三动作 / 新建会话 / 删除确认链）：
  // 依赖全部来自旧数据层（补充说明 §1.6：复用既有新建会话流程，不另起一套 API 调用）。
  const canvas = useCanvasActions({
    constellations,
    route: nav.route,
    projects,
    api,
    createSession: createSessionViaApi,
    registerSession: registerOptimisticSession,
    onSessionDeleted: sidebarSharedProps.onSessionDelete,
    loadLayout: readLayout,
    saveLayout,
  })

  // 装饰随机按 DEV-009：产品运行时用按 id 播种的伪随机源（重渲染不跳变）
  const starsRng = useMemo(() => seededRandom('m3x:stars'), [])
  const worldRng = useMemo(() => seededRandom('m3x:world'), [])

  return (
    // CanvasRoot 受控写法：不传 level → #canvas 不带 data-level，层级由导航引擎直接写（补充说明 §1.9）
    <CanvasRoot size={size}>
      <div id="l2">
        <CanvasTopBar />
        <Stars rng={starsRng} />
        <World
          constellations={constellations}
          rng={worldRng}
          onOpenNode={(nodeId) => nav.openNode(nodeId)}
          onRenameRequest={canvas.onRenameRequest}
          onNodeMenuAction={canvas.onNodeMenuAction}
          onBubbleRequest={canvas.onBubbleRequest}
          onFabAction={canvas.onFabAction}
        />
      </div>
      {/* L1 项目星座的壳（SSOT L1140-1158）：#l1Body（会话列 + 工具格）= 任务 6 的 ProjectLayer。
          工具副标题本期用 SSOT 的固定值（FIXED_TOOLS，缺口记任务报告）。 */}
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
      {/* L0 沉浸层的壳（SSOT L1161-1173）：.l0-panes（chat/term/files/git/board/stats）随任务 7 进来 */}
      <div id="l0">
        <L0TrailTop projName={sel.trailProj} nodeName={sel.trailNode} />
      </div>
      {/* 删除会话节点的确认对话框（SSOT L1671-1678：#dlgConfirm 在 #canvas 之内；
          属性与文案复用 ov.confirm 对账通过的那套）。焦点陷阱与 Esc 随第 7 期。 */}
      <ConfirmDialog
        id="dlgConfirm"
        open={canvas.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={canvas.cancelDelete}
        onConfirm={() => void canvas.confirmDelete()}
      />
    </CanvasRoot>
  )
}
