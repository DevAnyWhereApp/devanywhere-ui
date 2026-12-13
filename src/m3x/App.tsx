import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom'
import { t as i18nT } from 'i18next'
import type { TFunction } from 'i18next'

import { AuthProvider } from '@/modules/auth'
import { useFileTreeData } from '@/modules/file-tree/hooks/useFileTreeData'
import { PluginsProvider, usePlugins } from '@/modules/plugins'
import { useProjectsState } from '@/modules/project-workspace/hooks/useProjectsState'
import { restoreSessionPure, toggleStarProjectPure } from '@/modules/sidebar/hooks/useSidebarController'
import { api } from '@/shared/api'
import { SessionChatPane, type ModelLibraryTruth } from '@/m3x/chat/SessionChatPane'
import { costRowsFromData } from '@/m3x/chat/costRows'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { CommandResultSup, PROVIDER_LABELS, type HelpCommand, type ProviderModelOptionSup, type StatusDatum } from '@/m3x/chat/supplements/CommandResultSup'
import { ModelLibrarySup, type ModelLibraryCustomModel, type ModelLibraryPredefinedModel, type ModelLibraryProvider } from '@/m3x/chat/supplements/ModelLibrarySup'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { RenameDialog } from '@/m3x/overlays/RenameDialog'
import { AuthGate } from '@/m3x/overlays/AuthGate'
import { FeedbackHost, showSnackbar } from '@/m3x/overlays/feedback'
import { Palette, makePaletteProviders, type PaletteFilesData, type PaletteGitSnapshot, type PaletteMode, type PaletteSources } from '@/m3x/overlays/Palette'
import { useDialogs, type DialogKind } from '@/m3x/overlays/useDialogs'
import { WizardDialog, type WizardWorkspaceType } from '@/m3x/overlays/WizardDialog'
import type { ArchivedSessionListItem, CommandModalPayload, CostCommandData, FileTreeNode, GitRemoteStatus, HelpCommandData, LLMProvider, ModelCommandData, StatusCommandData, WizardStep } from '@/shared/types'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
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
import { usePaletteModes } from '@/m3x/shell/usePaletteModes'
import { EMPTY_TRANSCRIPT_SUP, useSupState, type ComposerSupTruth, type DialogSupTruth, type GitSupTruth, type SettingsSupTruth, type SupStateId, type ToolsSupTruth, type TranscriptSupTruth } from '@/m3x/shell/supState'
import { useM3xTheme } from '@/m3x/context/M3xThemeContext'
import { THEMES } from '@/m3x/theme'
import { DELETE_CONFIRM_PROPS, archiveProjectPure, useCanvasActions, type CreateSessionArgs, type CreateSessionOutcome } from '@/m3x/shell/useCanvasActions'
import type { FabAction } from '@/m3x/shell/FabMenu'
import { seededRandom } from '@/m3x/motion/seededRandom'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { useWindowSize } from '@/m3x/shell/useWindowSize'
import { SessionProtectionProvider, useSessionProtectionActions } from '@/shared/context/SessionProtectionContext'
import { WebSocketProvider, useWebSocket } from '@/shared/context/WebSocketContext'
import { useDeviceSettings } from '@/shared/hooks/useDeviceSettings'
import { readLayout, saveLayout, FIXED_TOOLS, toPluginToolVM, withToolSubs, type ConstellationVM, type ToolSubTruth, type ToolVM } from '@/m3x/viewmodels'
import { useToolSubTruth } from '@/m3x/shell/useToolSubTruth'
import { composeConstellations } from '@/m3x/shell/composeConstellations'

/**
 * 迁移期的路由 basename（补充说明 §1.2）：BASE_URL 去掉尾斜杠后与 /m3x.html 拼接，
 * 不抢旧壳（index.html）的 /、/session/:id 等路径——开发期 /m3x.html/xxx 由 vite 的 dev
 * 中间件改写回 /m3x.html；第 10 期入口互换时把这条改成空串，五个 §4.3 路径的定义一个字不用动。
 */
const M3X_BASENAME = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/m3x.html`

// —— W1-e 小批②：补稿弹窗层（c03 模型库 + c04 命令结果三屏）的模块级换算 ——
// useDialogs 追加的四类（Esc ④ 认领序 = 数组序，挂载于 App 对话框家族末位）：命令结果三屏互斥、
// 模型库由「管理模型」就地切换——同一时刻只开一类（下方 openSup effect 保证）。
const SUP_DIALOG_KINDS = ['cmdhelp', 'cmdstatus', 'cmdmodels', 'modellib'] as const

// c03 胶囊的真实 provider 词表（useChatProviderState 的 PROVIDERS 同一集合；次序照批准草案迁入段
// 的胶囊序）。icon = 产品 sprite 里实际存在的两个 Provider 图标（i-claude / i-zcode，与
// ProviderPicker 的回退词表同一集合）；其余 provider 按批准草案的 .mg 静态标记传（'Cx'/'Cu'/
// 'OC'/'K'——补稿迁入段与 ProviderPicker L18-21 的同一回退词表，非本批新画）。P3-4（12-10
// 预裁⑧）的落点在 C04 命令结果屏的活动模型条——该图标引用由补稿组件硬编码（use #i-<provider>），
// 无 sprite 符号的 provider 由 <use> 解析为空、图标不渲染，布局由 .ic-l 底座撑住不塌、也不新画
// 首字母方块（裁定原文三要件逐一满足）。
const ML_PROVIDERS: ReadonlyArray<LLMProvider> = ['claude', 'codex', 'cursor', 'opencode', 'zcode', 'kimi']
const ML_PROVIDER_ICONS: ReadonlyArray<{ id: LLMProvider; icon?: string; mg?: string }> = [
  { id: 'claude', icon: 'i-claude' },
  { id: 'codex', mg: 'Cx' },
  { id: 'cursor', mg: 'Cu' },
  { id: 'opencode', mg: 'OC' },
  { id: 'zcode', icon: 'i-zcode' },
  { id: 'kimi', mg: 'K' },
]

// CLI 的 ⌘K 条目（8b-4b，C01 挂载方案 B 裁定 2 的「⌘K 进入」半边）：id='cli' 与 ProjectLayer 的
// sup 工具节点同词（go → nav.openTool('cli', 第一个项目)，与既有五工具同一条 SSOT paletteGo 口径）。
// icon/accent/sub = L1 sup 节点同款（i-terminal / a3 / sup-01 L1501 副标题原文——展示词一致）；
// viewmodels 的 TOOL_NAMES/TOOL_META 是 SSOT 静态五件的对账锁定表，不动（本车道不改 viewmodels），
// 条目就地组装。go 经 makePaletteProviders 的 tools provider 消费 sources.tools——无渲染期取数。
const CLI_PALETTE_TOOL: ToolVM = { id: 'cli', name: 'CLI', icon: 'i-terminal', accent: 2, sub: 'agent 命令行 · 会话名 · 绕过开关', dashed: false }

// R-13① 残留收口（三车道并后小项 2026-12-14）：⌘K 无项目态（L0 且 0 项目）用空播种抑制
// useToolSubTruth 的取数（seed 在场 = 直接返回、effect 早退），三段后缀位落「—」。
const NO_PROJECT_TOOL_TRUTH: ToolSubTruth = {}

// —— 8b-4b③（lane/8b4b3 2026-12-12）：⌘K 文件 / 提交 · 分支两分区的条目上限与快照回包形状 ——
// 上限登记口径（简报原文：文件 50 / 提交 10 / 本地分支 12）；上限的权威落点在 Palette 的 provider
// （PALETTE_FILES_CAP / PALETTE_COMMITS_CAP），快照装配按同口径截断（commits 的 limit 直接落在
// api 调用上）。回包形状 = git 端点的裸 JSON + error 字段（useGitPanelController 的 readJson 同款，
// 非 success 包封——readApiJson 是 envelope 通道，git 端点不走它）。
const PALETTE_FILES_CAP = 50
const PALETTE_COMMITS_LIMIT = 10
const PALETTE_LOCAL_BRANCHES_CAP = 12
type GitBranchesBody = { branches?: string[]; localBranches?: string[]; error?: string }
type GitCommitsBody = { commits?: ReadonlyArray<{ hash: string; message: string }>; error?: string }
const snapshotJson = async <T,>(response: Response): Promise<T | null> =>
  response.ok ? ((await response.json().catch(() => null)) as T | null) : null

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
// UiPreferencesProvider / ProjectsStateProvider / PaletteOpsProvider（旧工作区 UI 的依赖——
// Sidebar / WorkspaceMain / QuickSettingsPanel / WorkspaceTitle 等消费方，新壳产品树不渲染它们）。
// 例外（8b-4a 2026-12-12）：PluginsProvider 进产品树——c26-plugin-node 的产品成立条件是 L1 工具格
// 挂真实插件节点（Q9 批准「产品显示真实插件」），插件表经既有出口 usePlugins().plugins 派生；
// 挂载点在 AuthGate 内（api.plugins.list 带鉴权头）且在 DesignFixture 内层（固定装置页不挂——
// 固定装置不发网络请求的 §3.3 纪律不变，对账载体 PluginNodeSupState 是静态节点不吃 Context）。
// 旧壳 ThemeContext（useTheme）不在入口挂：第 5–7 期把旧壳组件挂进产品树后，产品路径上带守卫的
// 消费方由各表面在产品分支各自包一层被动挂载的 ThemeProvider（只读既有偏好、不写偏好库——不调
// setThemeMode / toggleDarkMode；文档级副作用两处：按偏好给 <html> 加/摘 .dark 类、改状态栏与
// theme-color 两个 meta。m3x.html 不带这两个 meta；切片样式无 .dark 规则，页面里唯一的 .dark
// 选择器是 chat/Md.tsx 注入的语法主题块，其 :root / .dark 两块引用同一批令牌、等值——可见面为零）
// ——TerminalSurface（6 期终端）、CliSurface（6 期 CLI，本批防御性包装、产品树尚未挂载它）、
// SettingsDialog（7 期设置）。新壳主题走入口的 M3xThemeProvider；X1-412 集成修复批
// 审计口径：产品树可达的旧壳守卫 Context 消费方只有这批 ThemeContext 调用点。
// 不挂旧壳的 ProtectedRoute：新壳的鉴权门由第 7 期的 AuthGate 承担（见下；与旧壳共享会话，
// 未登录时的接口行为由 api 层决定）。
// 鉴权门：第 7 期任务 5（§7.5 任务 7.4）在 AuthProvider 内挂 AuthGate（门序同 ProtectedRoute：
// isLoading → AuthLoadingScreen；needsSetup → C21 初始化卡；!user → 登录卡；user 就绪 → 工作区）。
// Esc 链第⑧条（#scrLogin.open）按裁定④在产品侧为 no-op：真实鉴权门不可 Esc 退出。
const onScrLoginEscNoop = () => {}

// dock FAB 菜单（SSOT fabAction L2314-2324 的 dock 分支）：project → 新建项目向导（第 7 期 C28，
// 任务 7.6 起经 openWizard 接通，不再占位）；terminal 分支自第 6 期任务 1 起接真实行为
//（onDockFabAction 里 openTool+setPane 之后经终端命令总线新建标签），不再需要占位回调。

// 键盘回调（补充说明 §1.3）：⌘K 面板第 7 期任务 7 起接 App 的 togglePalette（不再占位）；终端的
// 三快捷键自第 6 期任务 1 起在 kbRef 里接真实行为（终端命令总线 → ToolPanes 的 TerminalSurface）；
// Esc 链第⑥条的指示器停止回调已接真（W1-a）：链级命中 = #indicator 带 .show（运行中）——回调经
// #indStop 走产品的停止链（组件 onStop 是状态持有路径，running 翻转落类，键盘不摘类）；
// #indStop 不在（指示器未挂或未运行）时 no-op。指示器本体随 W1-c 进产品树（App.tsx L99 的
// 原登记），届时 onStop 接会话停止动作——本回调不需要再改。
const onIndicatorStop = () => {
  document.getElementById('indStop')?.click()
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
                {/* PluginsProvider（8b-4a）：c26 产品成立条件的插件表来源（usePlugins 既有出口）；
                    在 AuthGate 内挂载（api.plugins.list 带鉴权）、DesignFixture 内层（固定装置页
                    不挂、不发网络请求——§3.3 纪律，见上方 provider 注）。 */}
                <PluginsProvider>
                  <M3xWorkspace size={size} />
                </PluginsProvider>
              </SessionProtectionProvider>
            </WebSocketProvider>
          </AuthGate>
        </AuthProvider>
      </DesignFixture>
    </BrowserRouter>
  )
}

// 真实数据自第 3 期起进产品入口（补充说明 §1.8）：旧壳的数据层（useProjectsState）取项目与会话，
// 经 toConstellationVM 映射成画布 VM。三层的壳按 SSOT 静态骨架立起；#l1Body（第 3 期任务 6）与
// .l0-panes（第 3 期任务 7 起、chat 由第 5 期填）已就位，世界渲染的事件回调（节点点击 / 星座打开）
// 已接（第 3 期任务 5）。
function M3xWorkspace({ size }: { size: Size }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { isMobile } = useDeviceSettings({ trackPWA: false })
  // C15（W1-d2 2026-12-10）：connectionStatus 的产品侧消费通道在此建立（此前 m3x 产品树对
  // useWebSocket 只消费 subscribe——事件流；connectionStatus 零消费、仅测试 mock）。断线读语义
  // = 旧壳 WorkspaceConnectionStatus（connecting 的首帧握手与主动重连不显示断线，只认
  // disconnected）。真值两个去向：useSupState 第 9 参（data-sup 的 c15 链末登记）与
  // ImmersiveLayer/L0TrailTop 的 wsOffline prop（chip 的 React 挂载——可见性与 data-sup 解耦，
  // supState.ts 头注「c15 优先链裁决」段）。通道位置在此层（Provider 树内）而非 ZoomTrail：
  // 固定装置页在 Provider 树外，hook 下沉会在对账固定装置上抛错。
  const { subscribe, connectionStatus } = useWebSocket()
  const wsOffline = connectionStatus === 'disconnected'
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

  // 冷深链 404 的用户反馈（议程⑧ 预裁①，W1-d 接线）：引擎对未知会话维持 L2（回画布，N2
  // 钉死的既定口径），用户只看到「莫名回了画布」——补一条统一反馈 snackbar（.snackbar 是
  // SSOT 既有组件，不新增样式族；属产品行为不进对账）。文案逐字 = 议程⑧ 预裁原文（与
  // sup-empty-chat 卡标题同一句）。sessionMissing 的上升沿触发一次（深链解析竞态窗口里
  // 成立-清除的翻转不重复报）。
  const sessionMissingReportedRef = useRef(false)
  useEffect(() => {
    if (sessionMissing && !sessionMissingReportedRef.current) {
      showSnackbar('找不到这个会话')
    }
    sessionMissingReportedRef.current = sessionMissing
  }, [sessionMissing])

  // /cost 对话框的开态归 useDialogs 的 'cost' 类（集成收口批 CP5 议程⑨并入：第 7 期计划 L76
  // 「任务 3 交 dialogs.openDialog('cost')」——costOpen 局部状态退役；开入口 = SessionChatPane
  // 的 onShowCost → openDialog('cost')，关闭 = closeDialog/closeTopmost + DialogLayer 三通道）。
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
  // c10 两值的产品成立条件（W1-a）：SessionChatPane 从逻辑层 pendingPermissionRequests 派生的
  // 会话待答布尔对，上报给本状态后经 useSupState 透传 supStateFor（单写者通道；卸载/条件消失时
  // 组件回执假值复位）。固定装置的 c10 演示不走这里（演示星座没有真实待答，仍走 override）。
  // 透传走下方搬家后的 useSupState 调用（任务 8b 起 override 扩为 wizardSup ?? paletteSup）。
  const [interactivePending, setInteractivePending] = useState({ question: false, elicitation: false })
  const reportInteractivePending = useCallback((next: { question: boolean; elicitation: boolean }) => {
    setInteractivePending((prev) =>
      prev.question === next.question && prev.elicitation === next.elicitation ? prev : next,
    )
  }, [])

  // c24-transcript 的会话真值（W1-b 取证 2026-12-09）：WiredSessionChat 从 useChatSessionState 的
  // 转录消息数组派生并上报（interactive 同款单写者通道；VM 的 messageCount 三处硬编码 0，
  // supState.ts 头注——恒 0 曾让 c24-transcript 在有消息的会话上永久成立、转录永久隐藏）。
  // 卸载/清空时组件回执假值复位；透传走下方 useSupState 调用的第 6 参。
  const [sessionHasMessages, setSessionHasMessages] = useState(false)
  const reportSessionHasMessages = useCallback((has: boolean) => {
    setSessionHasMessages((prev) => (prev === has ? prev : has))
  }, [])

  // c11/c12 三态的 composer 真值（W1-c2）：SessionChatPane 从逻辑层既有出口派生（定时列表在挂 /
  // 排队卡在挂 / 待发附件在挂）并上报（interactive/sessionHasMessages 同款单写者通道）。卸载/
  // 条件消失时组件回执假值复位；透传走下方 useSupState 调用的第 7 参（supState.ts 头注
  // 「产品成立条件已随施工补进」段）。
  const [composerSup, setComposerSup] = useState<ComposerSupTruth>({
    scheduled: false,
    queued: false,
    attachments: false,
    picker: false,
    scrollBottom: false,
    loadAll: false,
    loadAllDone: false,
  })
  const reportComposerSup = useCallback((next: ComposerSupTruth) => {
    setComposerSup((prev) =>
      prev.scheduled === next.scheduled
      && prev.queued === next.queued
      && prev.attachments === next.attachments
      && prev.picker === next.picker
      && prev.scrollBottom === next.scrollBottom
      && prev.loadAll === next.loadAll
      && prev.loadAllDone === next.loadAllDone
        ? prev
        : next,
    )
  }, [])

  // c20 两态的 Git 面真值（C20 施工批 2026-12-10，控制者跟进批接线）：GitSurface 从自身弹窗开态
  // 派生并上报（GitSurface.onGitSup → ToolPanes onGitSup → 本状态 → useSupState 第 8 参 git）。
  // 等值守卫与 reportComposerSup 同款——布尔对不变时保身份，useSupState 的 effect 不空转。
  const [gitSup, setGitSup] = useState<GitSupTruth>({ confirm: false, newBranch: false })
  const reportGitSup = useCallback((next: GitSupTruth) => {
    setGitSup((prev) => (prev.confirm === next.confirm && prev.newBranch === next.newBranch ? prev : next))
  }, [])

  // c27 真值（8b-4a 2026-12-12）：StatsSurface 从自身挂载态派生（产品面挂载 = 数据来源横幅在场）
  // 并上报（onStatsSup → ToolPanes → 本状态 → useSupState 第 13 参 tools.statsSource）——
  // reportGitSup 同款等值守卫。
  const [statsSup, setStatsSup] = useState<ToolsSupTruth>({ statsSource: false })
  const reportStatsSup = useCallback((next: ToolsSupTruth) => {
    setStatsSup((prev) => (prev.statsSource === next.statsSource ? prev : next))
  }, [])

  // c26 产品节点（8b-4a，Q9 批准「产品显示真实插件」）：enabled 插件经 toPluginToolVM 组装成
  // L1 工具格的虚线节点（批准草案 data-note「键名 plugin:* 前缀即泛化机制，渲染零改动」——
  // ProjectLayer 的 tool-node 渲染按 ToolVM 原样出，泛化形状在 viewmodels.PLUGIN_TOOL_META）。
  // 插件表来自 PluginsContext 既有出口（usePlugins），「示例」字样不进产品（规则五②——
  // 草案 Docs 节点只进固定装置载体）。
  const { plugins } = usePlugins()
  const pluginTools = useMemo(() => plugins.filter((p) => p.enabled).map(toPluginToolVM), [plugins])
  // L1 工具格的 tools（五固定件在前、真实插件节点随其后——次序同固定装置 CLI→Docs 的末位追加
  // 口径）；无 enabled 插件时保持 FIXED_TOOLS 原身份（零节点，c26 不成立）。
  const l1Tools = useMemo<ReadonlyArray<ToolVM>>(
    () => (pluginTools.length > 0 ? [...FIXED_TOOLS, ...pluginTools] : FIXED_TOOLS),
    [pluginTools],
  )
  // c26 真值（tools.pluginNode）= L1 工具格挂着真实插件节点；与 c27 真值折成 tools 参（等值
  // memo 保身份，useSupState 的 effect 不空转——reportGitSup 同款纪律）。
  const toolsSup = useMemo<ToolsSupTruth>(
    () => ({ pluginNode: pluginTools.length > 0, statsSource: statsSup.statsSource }),
    [pluginTools.length, statsSup.statsSource],
  )

  // 五个转录行态的会话真值（W1-e 小批① 2026-12-10）：SessionChatPane 从转录消息数组派生并上报
  // （interactive/sessionHasMessages 同款单写者通道）——转录里挂着子代理容器 / 思考-推理 /
  // 记忆引用 / 压缩分隔 / 任务通知行形态时对应位为真，useSupState 第 10 参透传 supStateFor
  // （supState.ts 头注「W1-e 小批①」段）。行族的产品可见性不依赖 data-sup（行渲染不带 .sup
  // 类），上报只为 supStateFor 的契约完整；卸载/条件消失时组件回执全假值复位。
  const [transcriptSup, setTranscriptSup] = useState<TranscriptSupTruth>(EMPTY_TRANSCRIPT_SUP)
  const reportTranscriptSup = useCallback((next: TranscriptSupTruth) => {
    setTranscriptSup((prev) =>
      prev.subagent === next.subagent
        && prev.reasoning === next.reasoning
        && prev.memoryCitations === next.memoryCitations
        && prev.compaction === next.compaction
        && prev.taskNotification === next.taskNotification
        ? prev
        : next,
    )
  }, [])

  // 设置面五状态的真值（9b-乙 2026-12-11）：SettingsDialog 从自身状态派生（设置开 + 活动分区/
  // 子页签 + 三个内层对话框开态 + 设备确认态）并上报（interactive/git/wsOffline/transcript 同款
  // 单写者通道），useSupState 第 11 参透传 supStateFor（supState.ts 头注设置面段）。等值守卫与
  // reportGitSup 同款——逐字段比较保身份，useSupState 的 effect 不空转；null（设置关）如实放行。
  const [settingsSup, setSettingsSup] = useState<SettingsSupTruth | null>(null)
  const reportSettingsSup = useCallback((next: SettingsSupTruth | null) => {
    setSettingsSup((prev) =>
      prev !== null && next !== null
        && prev.open === next.open
        && prev.sec === next.sec
        && prev.sub === next.sub
        && prev.providerLogin === next.providerLogin
        && prev.mcpForm === next.mcpForm
        && prev.skills === next.skills
        && prev.deviceConfirming === next.deviceConfirming
        ? prev
        : next,
    )
  }, [])

  // /cost 的真实数据（W1-d，议程⑰ 预裁①）：SessionChatPane 的 showCostModal 执行链产出
  // （builtin /cost → 服务端按 context tokenUsage 换算 CostCommandData → commandModalPayload）
  // 经 onCostData 上报（interactive 同款单写者通道）；payload 清空/切走与本组件卸载回执 null
  // （对话框 rows 回落「—」，不残留上一会话的数字）。CostDialog 的 rows 由 costRowsFromData
  // 换算——输入/输出/上下文窗口三行真值、缓存命中与费用合计恒「—」（议程⑰：扩服务端归
  // 第 9 期），五行 DOM 不变只换文本。
  const [costData, setCostData] = useState<CostCommandData | null>(null)

  // —— W1-e 小批②：补稿弹窗层（c03 模型库 + c04 命令结果三屏）的产品接线 ——
  // 入口真值与数据源 = SessionChatPane 上报的既有出口（onCommandModal = useChatComposerState 的
  // commandModalPayload 非 cost 类——/help /status /models 命令执行链的服务端真结果
  // api.commands.execute，三形态按命令结果真值分支；onModelLibrary = ModelLibraryTruth，
  // useChatProviderState 的 providerModelCatalog + providerModelActions + selectProviderModel +
  // 会话当前 provider/模型/会话 id）。开态归 useDialogs 追加的四类（Esc ④ closeTopmost 认领——
  // 弹窗底栏「按 Esc 关闭弹窗」契约；四类互斥由下方 openSup effect 保证）；data-sup 的 c03/c04
  // 五态经 useSupState 第 11 参透传（dialogs——supState.ts 头注「W1-e 小批②」段）。挂载点照
  // 固定装置 DOM 层级 = #canvas 直接子级（App 对话框家族末位、后挂在上）；组件 props 全显式传
  // 真实数据（演示缺省不进产品——规则五②），拿不到的显示「—」/空，不显示假数。
  const [commandModal, setCommandModal] = useState<CommandModalPayload | null>(null)
  const [modelLib, setModelLib] = useState<ModelLibraryTruth | null>(null)
  // c03 的展示态（App 层持有——组件零开合状态）：当前胶囊 provider / 行内删确认目标 / 编辑目标。
  // 「管理模型」进入时以会话当前 provider 归位并清两个行内态（锚点 ModelsContent 的 managingModels
  // 切换语义 + ModelLibraryPanel selectProvider/startEditing 的复位同款）。
  const [mlProvider, setMlProvider] = useState<LLMProvider>('claude')
  const [mlConfirmDeleteId, setMlConfirmDeleteId] = useState<number | null>(null)
  const [mlEditing, setMlEditing] = useState<ModelLibraryCustomModel | null>(null)

  // 补稿弹窗开态派生（useDialogs 四类 → supStateFor 的 open 枚举；四类互斥由构造保证）。
  const supDialogKind: DialogSupTruth['open'] | null = dialogs.isOpen('cmdhelp')
    ? 'help'
    : dialogs.isOpen('cmdstatus')
      ? 'status'
      : dialogs.isOpen('cmdmodels')
        ? 'models'
        : dialogs.isOpen('modellib')
          ? 'modellib'
          : null

  // 开合出口取局部（hook 返回的稳定 useCallback——依赖数组按局部名登记，弹窗开态本身不进 deps）：
  // 命令结果 effect 的语义 = commandModal 引用变化时开对应屏/全关；用户关闭弹窗后该 effect 不重跑
  // （commandModal 引用未变），关了的弹窗不会被再弹开（/cost 先例的开合分工——开态在 App、数据在链）。
  const { closeDialog: closeSupDialog, openDialog: openSupDialog } = dialogs

  // 命令结果真值 → 开关（App 端 effect）：非 cost 类到达即开对应屏（关其它三类）、cost/清空即全关
  // （会话卸载的回执 null 同路径）。
  useEffect(() => {
    const kind = commandModal?.kind
    if (kind === 'help' || kind === 'status' || kind === 'models') {
      const target: DialogKind = `cmd${kind}`
      for (const k of SUP_DIALOG_KINDS) {
        if (k !== target) closeSupDialog(k)
      }
      openSupDialog(target)
    } else {
      for (const k of SUP_DIALOG_KINDS) closeSupDialog(k)
    }
  }, [commandModal, closeSupDialog, openSupDialog])

  // 模型库真值消失（会话卸载回执 null）→ 关模型库弹窗：真值 null 时弹窗无数据可显——弹窗挂载
  // 与真值同窗（c11 先例「产品只在数据在场时挂载」的弹窗变体）；commandModal effect 在同一路径
  // 上已关四类，这里是模型库侧的兜底（catalog 换真值不会经过它——真值 identity 变化但非 null）。
  useEffect(() => {
    if (!modelLib) closeSupDialog('modellib')
  }, [closeSupDialog, modelLib])

  // c03 模型库的目录切片（当前胶囊 provider 的真实目录）：custom / predefined 分列（锚点
  // ModelLibraryPanel 的 useMemo 同一过滤语义——custom 行带 recordId，行内二次确认以 recordId
  // 对齐；无 recordId 的行不可变更，如实不入列）；「仅我的模型」分支真值 = CUSTOM_MODELS_ONLY
  // 开且有自定义模型（锚点 builtInModelsHidden 同一谓词——内置隐藏提示与开关 on 位同一分支）。
  const mlDefinition = modelLib?.catalog[mlProvider]
  const mlCustomModels = useMemo<ModelLibraryCustomModel[]>(
    () => (mlDefinition?.OPTIONS ?? []).flatMap((option) => (
      option.isCustom && typeof option.recordId === 'number'
        ? [{ recordId: option.recordId, name: option.label, modelId: option.value }]
        : []
    )),
    [mlDefinition],
  )
  const mlPredefinedModels = useMemo<ModelLibraryPredefinedModel[]>(
    () => (mlDefinition?.OPTIONS ?? []).filter((option) => !option.isCustom).map((option) => ({ label: option.label, modelId: option.value })),
    [mlDefinition],
  )
  const mlCustomOnly = mlDefinition?.CUSTOM_MODELS_ONLY === true && mlCustomModels.length > 0

  // c03 胶囊词表（目录已到的 provider 如实入列——真实目录键；次序与标记见 ML_PROVIDER_ICONS 注）。
  const mlProviders = useMemo<ModelLibraryProvider[]>(
    () => ML_PROVIDERS.filter((id) => modelLib?.catalog[id] !== undefined).map((id) => {
      const mark = ML_PROVIDER_ICONS.find((entry) => entry.id === id)
      return { id, label: PROVIDER_LABELS[id], icon: mark?.icon, mg: mark?.mg }
    }),
    [modelLib],
  )

  // c04-help 的命令卡词表（命令结果真值 → 组件形状）：name/namespace/description 直传（namespace
  // 缺省 builtin——锚点 HelpContent 的 `command.namespace || 'builtin'` 同款）；keywords = 展示
  // 文案同文（锚点检索 haystack = name + description + namespace，data-cmd 三段拼接后同集——
  // 描述缺失时 keywords 如实空，description 显示「—」不显示假文案）。
  const helpCommands = useMemo<HelpCommand[]>(() => {
    if (commandModal?.kind !== 'help') return []
    const data = commandModal.data as HelpCommandData
    return (Array.isArray(data.commands) ? data.commands : []).map((command) => ({
      name: command.name,
      namespace: command.namespace ?? 'builtin',
      description: command.description ?? '—',
      keywords: command.description ?? '',
    }))
  }, [commandModal])

  // c04-status 的指标真值（StatusCommandData → 组件扁平形状——memoryUsage.rssMb 展平同锚点）。
  // 服务端 /status 恒带全部字段（process.* 直读）；缺省兜底按规则五②显示「—」（pid/rssMb 两个
  // number 形位以 0 兜——组件以模板串直渲染，服务端不存在缺字段的形状，兜底只为类型完整）。
  const statusDatum = useMemo<StatusDatum | null>(() => {
    if (commandModal?.kind !== 'status') return null
    const data = commandModal.data as StatusCommandData
    return {
      pid: typeof data.pid === 'number' ? data.pid : 0,
      packageName: data.packageName ?? '—',
      version: data.version ?? '—',
      uptime: data.uptime ?? '—',
      provider: modelLib?.provider ?? 'claude',
      model: data.model ?? '—',
      nodeVersion: data.nodeVersion ?? '—',
      platform: data.platform ?? '—',
      rssMb: typeof data.memoryUsage?.rssMb === 'number' ? data.memoryUsage.rssMb : 0,
    }
  }, [commandModal, modelLib])

  // c04-models 的选卡词表（锚点 ModelsContent availableOptions 同一优先序）：目录在场取目录
  // （变更后更新鲜——管理模型回来能看到新模型），否则命令结果真值回落（availableOptions →
  // availableModels 逐级，锚点同序）。keywords = data-mkey 可检索键（锚点检索 haystack 同文：
  // value + label + description）。
  const modelOptions = useMemo<ProviderModelOptionSup[]>(() => {
    if (modelLib && modelLib.catalog[modelLib.provider]?.OPTIONS.length) {
      return modelLib.catalog[modelLib.provider]!.OPTIONS.map((option) => ({
        value: option.value,
        title: option.label,
        description: option.description ?? '',
        keywords: `${option.value} ${option.label} ${option.description ?? ''}`,
        custom: option.isCustom,
      }))
    }
    if (commandModal?.kind === 'models') {
      const data = commandModal.data as ModelCommandData
      if (Array.isArray(data.availableOptions) && data.availableOptions.length > 0) {
        return data.availableOptions.map((option) => ({
          value: option.value,
          title: option.label || option.value,
          description: option.description ?? '',
          keywords: `${option.value} ${option.label || ''} ${option.description ?? ''}`,
          custom: option.isCustom,
        }))
      }
      const availableModels = Array.isArray(data.availableModels) ? data.availableModels : []
      return availableModels.map((value) => ({ value, title: value, description: '', keywords: value }))
    }
    return []
  }, [commandModal, modelLib])

  // data-sup 第 11 参的弹窗真值（useMemo 钉 identity——值不变则 useSupState 的 effect 不空转）。
  const dialogsSup = useMemo<DialogSupTruth | undefined>(
    () => (supDialogKind ? { open: supDialogKind, customOnly: mlCustomOnly } : undefined),
    [mlCustomOnly, supDialogKind],
  )

  // 补稿弹窗动作（锚点同语义的接线层换算）：
  // - 管理模型（ModelsContent managingModels 切换语义）：就地换挂模型库——胶囊以会话当前
  //   provider 归位、行内态清零。
  // - 返回模型列表（ModelLibraryPanel onDone 同语义）：就地切回命令结果屏。
  // - onConfirmDelete / onToggleOnly：既有变更出口（ProviderModelActions）按 recordId 对齐目录
  //   选项后派发（锚点 handleDelete / handleCustomModelsOnlyChange 同一出口）；失败静默保留
  //   行内态（确认行不关，可重试/取消——锚点的行内 error 无补稿呈现位，不发明）。
  const openModellib = useCallback(() => {
    setMlProvider(modelLib?.provider ?? 'claude')
    setMlConfirmDeleteId(null)
    setMlEditing(null)
    closeSupDialog('cmdmodels')
    openSupDialog('modellib')
  }, [closeSupDialog, modelLib, openSupDialog])
  const backToCmdModels = useCallback(() => {
    closeSupDialog('modellib')
    openSupDialog('cmdmodels')
  }, [closeSupDialog, openSupDialog])
  const onMlConfirmDelete = useCallback((model: ModelLibraryCustomModel) => {
    if (!modelLib) return
    const option = modelLib.catalog[mlProvider]?.OPTIONS.find((entry) => entry.recordId === model.recordId)
    if (!option) return
    void modelLib.actions.remove(mlProvider, option).then(() => setMlConfirmDeleteId(null)).catch((error: unknown) => {
      console.error('Error removing the custom model:', error)
    })
  }, [mlProvider, modelLib])
  const onMlToggleOnly = useCallback((next: boolean) => {
    if (!modelLib) return
    void modelLib.actions.setCustomModelsOnly(mlProvider, next).catch((error: unknown) => {
      console.error('Error changing the custom-models-only setting:', error)
    })
  }, [mlProvider, modelLib])

  // fork 成功后的导航（W1-d）：旧壳 onNavigateToSession 同位——引擎 openNode 切到 fork 出的
  // 新会话。服务端 fork 自带 session_upserted 广播（sessions.service.ts:344，
  // broadcastSessionUpserted——2026-12-10 评审 P1-a 更正：二批注释曾误判「不发广播」），广播
  // 到 VM 更新与 openNode 调用之间存在毫秒级竞态，而引擎 openNode 对未知节点静默返回
  // （useM3xNav L404，议程⑯同族）——按 B0-4 openTool「挂起-重放」语义做有界重试
  // （300ms×33 ≈ 10s）：每拍 refreshProjectsSilently（幂等拉列表）+ openNode（幂等），URL
  // 落位即停。广播正常时通常第一拍即落位，重试环只是竞态兜底（评审 P1-a 定性：无害）。
  const navigateToForkedSession = useCallback(
    (sessionId: string) => {
      let attempts = 0
      const timer = window.setInterval(() => {
        attempts += 1
        if (window.location.pathname.includes(sessionId) || attempts > 33) {
          window.clearInterval(timer)
          return
        }
        void refreshProjectsSilently()
        nav.openNode(sessionId)
      }, 300)
    },
    [nav, refreshProjectsSilently],
  )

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
    // C18 任务 8a：归档成功后刷新归档列表（归档计数进筛选胶囊）。
    reloadArchived: () => void reloadArchived(),
    // 任务 7.5（统一反馈）：新建会话成功的 snack 走模块级 store 的唯一入口。
    notify: showSnackbar,
    loadLayout: readLayout,
    saveLayout,
    openTerminal: openTerminalViaShortcut,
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
  // 归档项目：archiveProjectPure（api.deleteProject(id, false)，软删 = 归档，restoreProject 可逆）
  // → 成功后数据层摘除（会话随项目出画布）；失败出统一反馈 snack（批 8a 评审 P3-5）。
  const onArchiveProject = useCallback((projectId: string) => {
    void archiveProjectPure(api, {
      projectId,
      notify: showSnackbar,
      onArchived: () => sidebarSharedProps.onProjectDelete(projectId),
    })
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

  // dock FAB 菜单（fabAction L2314-2324）：session 同画布 FAB 的新建会话；project 接新建项目向导（第 7 期
  // 任务 7.6 的 openWizard）；terminal 与键盘 Ctrl+Shift+` 同款三连（第 6 期任务 1：openTool+setPane 后经命令总线新建标签）。
  const onDockFabAction = (k: FabAction) => {
    if (k === 'session') {
      void canvas.newSessionNode()
      return
    }
    if (k === 'project') {
      openWizard('new')
      return
    }
    openTerminalViaShortcut()
  }

  // ⌘K 空间搜索（第 7 期任务 7）：togglePalette（SSOT L2841-2846）的 React 化——open 状态在 App，
  // 「开时清空输入、重跑空过滤、聚焦 #svInput」由 Palette 在 open 翻转时做。三个入口都走它：
  // ⌘K（onPalette 无参翻转）/ Esc ③（onPaletteClose）/ btnSearch（CanvasTopBar onSearchClick）。
  // C18 任务 8b：范围模式也在 App（受控传给 Palette；open 时归位画布节点模式）——404 卡的
  // 「查看已归档」要经 openPaletteInMode('archived') 直接开进已归档模式（计划任务 8 的
  // EmptySessionMissing.onViewArchived 归宿），data-sup 的成立条件（面板开且处于模式）也由这对状态推导。
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('nodes')
  const togglePalette = (force?: boolean) => {
    const next = force === undefined ? !paletteOpen : force
    setPaletteOpen(next)
    if (next) setPaletteMode('nodes')
  }
  const openPaletteInMode = (m: PaletteMode) => {
    setPaletteMode(m)
    setPaletteOpen(true)
  }
  // ⌘K 模式的 data-sup override（c18-search-*，c28 两值的单写者通道同款）：面板开且处于三个
  // 模式之一时成立；画布节点模式与关闭态如实回到计算态（supStateFor）。
  const paletteSup: SupStateId | undefined =
    paletteOpen && paletteMode !== 'nodes'
      ? (`c18-search-${paletteMode}` as SupStateId)
      : undefined
  // 四模式的数据源（usePaletteModes：最近对话分页 / 已归档两组；对话内容出口 BLOCKED 恒缺省）。
  const paletteModeData = usePaletteModes({
    open: paletteOpen,
    mode: paletteMode,
    archivedSessions,
    reloadArchived,
    onRestoreArchivedSession: onRestoreSession,
    refreshProjects: refreshProjectsSilently,
    openNode: (sessionId) => nav.openNode(sessionId),
    notify: showSnackbar,
  }).modeData

  // 补稿件状态属性（任务 8，补充说明 §1.1 裁定 1 / PROP-007 的单写者通道）：位置在 wizardSup /
  // paletteSup / archivedSessions 都声明之后（任务 8b 起三个输入齐备）。
  // - C18 任务 8b：⌘K 模式态（c18-search-*）与向导两态共用 override 通道（互斥——面板与对话框
  //   不同时开）。
  // - 任务 8b 预裁口径：仅有归档的项目不出 c24-l1（空态卡只在活动与归档都为 0 时出现）——
  //   supStateFor 按项目计归档数。
  // - c10 两值（W1-a）随本调用透传（原调用点在 wizardSup 旁，8b 搬家后并入此处）。
  useSupState({
    projects: constellations,
    route: nav.route,
    pane: nav.pane,
    override: wizardSup ?? paletteSup,
    interactive: interactivePending,
    archivedSessionsCount: (projectId) => archivedSessions.filter((s) => s.projectId === projectId).length,
    sessionHasMessages,
    composer: composerSup,
    git: gitSup,
    wsOffline,
    transcript: transcriptSup,
    settings: settingsSup ?? undefined,
    dialogs: dialogsSup,
    tools: toolsSup,
  })

  // 切换主题（SSOT cycleTheme L2772 的 React 化）：按 THEMES 顺序循环，写偏好由 M3xThemeProvider 承担。
  // useCallback（批 7 评审 P3-1）：身份稳定后 paletteProviders 的 useMemo 不再因它每渲染重算。
  const { theme, setTheme } = useM3xTheme()
  const cycleTheme = useCallback(() => {
    setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])
  }, [theme, setTheme])

  // —— 8b-4b③（lane/8b4b3 2026-12-12）：⌘K 文件 / 提交 · 分支两分区的门控数据源 ——
  // 上下文项目解析（简报口径）：route project/tool → session 所属项目（constellations 查找）→
  // l1Sticky 记忆的上一个项目 → constellations[0]，再映射回 legacyProjects 的 Project（VM id =
  // projectId，viewmodels.toConstellationVM 的既定映射）。paletteOpen 门控：只在 ⌘K 打开时取数
  // （简报修订理由 1——预研否掉「App 级常驻 controller」方案：它会在每次进项目路由拉 status +
  // 逐文件 diff + branches + remoteStatus，与 GitSurface 自持实例双份请求，commits 还需
  // activeView='history' 常驻）。
  const paletteContextVm = useMemo(() => {
    const r = nav.route
    if (r.name === 'project' || r.name === 'tool') return findConstellation(constellations, r.projectId)
    if (r.name === 'session') return findNodeVM(constellations, r.sessionId)?.proj ?? null
    return l1Sticky ?? constellations[0] ?? null
  }, [constellations, l1Sticky, nav.route])
  const paletteContextProject = useMemo(
    () => (paletteContextVm ? projects.find((p) => p.projectId === paletteContextVm.id) ?? null : null),
    [paletteContextVm, projects],
  )
  const paletteContextProjectId = paletteContextProject?.projectId ?? null
  // 文件分区：useFileTreeData 的 paletteOpen 门控实例（null = 门控关/无项目——hook 内部清位、不发
  // 请求；hook 自带 abort 与「过期响应不落位」）。文件的 DFS 路径展开在 memo 里做（无副作用）。
  const paletteFilesProject = paletteOpen ? paletteContextProject : null
  const { files: paletteFileTree } = useFileTreeData(paletteFilesProject)
  const paletteFilesData = useMemo<PaletteFilesData | null>(() => {
    if (!paletteFilesProject) return null
    // 行文案 = 项目相对路径（SSOT L2814-2815 的 'src/modules/...' 形状）：服务端回包的 node.path
    // 是绝对路径，按项目 fullPath 前缀剥除；不在项目根下的（异常形状）如实保留原路径。
    const base = paletteFilesProject.fullPath.endsWith('/') ? paletteFilesProject.fullPath : `${paletteFilesProject.fullPath}/`
    const paths: string[] = []
    const walk = (nodes: ReadonlyArray<FileTreeNode>): void => {
      for (const node of nodes) {
        if (paths.length >= PALETTE_FILES_CAP) return
        if (node.type === 'file') paths.push(node.path.startsWith(base) ? node.path.slice(base.length) : node.path)
        if (node.children?.length) walk(node.children)
      }
    }
    walk(paletteFileTree)
    return { projectId: paletteFilesProject.projectId, paths }
  }, [paletteFileTree, paletteFilesProject])
  // 提交 · 分支分区：api 快照（branches / remoteStatus / commits limit 10）。abort + seq 守卫
  // （BoardSurface detail effect 先例）；setState 全落异步回调（usePaletteModes 的 ref 中转纪律
  // ——effect 不直呼 setState）；remote-status 的既有出口签名不收 signal，由 seq 守卫丢弃过期
  // 响应。取数触发走「打开中且有上下文项目」，每次打开重取（不残留上一次的过期行）。
  const [paletteGitSnapshot, setPaletteGitSnapshot] = useState<PaletteGitSnapshot | null>(null)
  const gitSnapshotSeqRef = useRef(0)
  const gitSnapshotLoadRef = useRef<(projectId: string, signal: AbortSignal) => Promise<void>>(async () => {})
  useEffect(() => {
    gitSnapshotLoadRef.current = async (projectId, signal) => {
      const seq = ++gitSnapshotSeqRef.current
      try {
        const [branchesBody, remoteBody, commitsBody] = await Promise.all([
          api.git.branches(projectId, { signal }).then((r) => snapshotJson<GitBranchesBody>(r)),
          api.git.remoteStatus(projectId).then((r) => snapshotJson<GitRemoteStatus>(r)),
          api.git.commits(projectId, { limit: PALETTE_COMMITS_LIMIT }, { signal }).then((r) => snapshotJson<GitCommitsBody>(r)),
        ])
        if (seq !== gitSnapshotSeqRef.current || signal.aborted) return
        setPaletteGitSnapshot({
          projectId,
          currentBranch: remoteBody?.branch ?? '',
          localBranches: (branchesBody?.localBranches ?? branchesBody?.branches ?? []).slice(0, PALETTE_LOCAL_BRANCHES_CAP),
          commits: (commitsBody?.commits ?? []).map((c) => ({ hash: c.hash, message: c.message })),
        })
      } catch {
        // 拉取失败/中止：分区如实空（规则五②不显示假数据）；被新序号顶掉的旧响应不回写。
        if (seq === gitSnapshotSeqRef.current) setPaletteGitSnapshot(null)
      }
    }
  })
  useEffect(() => {
    const ac = new AbortController()
    if (paletteOpen && paletteContextProjectId) {
      void gitSnapshotLoadRef.current(paletteContextProjectId, ac.signal)
    }
    return () => {
      ac.abort()
      gitSnapshotSeqRef.current += 1 // 关闭/换项目：作废在飞响应（重开重取）
    }
  }, [paletteOpen, paletteContextProjectId])
  // 快照按「打开中 + 项目对得上」门控进 providers：面板关闭或项目已切换时旧快照不进（行如实空，
  // 分区只有标题——不显示过期项目的行，规则五②）。
  const paletteGitForProviders =
    paletteOpen && paletteContextProjectId !== null && paletteGitSnapshot?.projectId === paletteContextProjectId
      ? paletteGitSnapshot
      : null

  // ⌘K 的 providers（makePaletteProviders 的现役回调组装；Git 三条快捷动作 8b-4b② 注册，文件 /
  // 提交 · 分支两分区 8b-4b③ 注册——真实数据 = 上方门控块的 deps.files / deps.gitSnapshot）。
  // 条目数据源与 providers 各自 useMemo：Palette 内部按它们记忆化条目列表，无渲染期取数 →
  // setState 的环。tools = 五固定件 + CLI 条目（8b-4b：裁定 2 的 ⌘K 进入半边；L1 工具格的插件
  // 节点不进 ⌘K 工具区——同前批口径）。
  // R-13① 残留收口（三车道并后小项 2026-12-14）：五固定件的 sub 原直读 FIXED_TOOLS 的 SSOT
  // 演示字面——改走 withToolSubs 真值重排（与 L1 工具格同一机制）。真值项目 = 条目的 go 目标
  // （tools provider 的 openTool 第二参固定 projects[0]，SSOT L2809 同参）——所见即所开。
  // 零项目以空播种抑制取数；term/stats/cli 不在机制内保持原 sub。⌘K 的 parity 态
  // （ov.palette / c18-search-*）由固定装置直喂 FIXED_TOOLS（fixture/states.tsx），不经过
  // 本 memo——对账零影响。
  const paletteProjectId = constellations[0]?.id ?? ''
  const paletteSubTruth = useToolSubTruth(paletteProjectId, paletteProjectId === '' ? NO_PROJECT_TOOL_TRUTH : undefined)
  const paletteTools = useMemo(() => withToolSubs(FIXED_TOOLS, paletteSubTruth), [paletteSubTruth])
  const paletteSources = useMemo<PaletteSources>(
    () => ({ projects: constellations, tools: [...paletteTools, CLI_PALETTE_TOOL] }),
    [constellations, paletteTools],
  )
  const paletteProviders = useMemo(
    () =>
      makePaletteProviders({
        constellations,
        tools: paletteTools,
        currentSession: () => (nav.route.name === 'session' ? findNodeVM(constellations, nav.route.sessionId) : null),
        newSessionNode: () => { void canvas.newSessionNode() },
        fabTerminal: () => onDockFabAction('terminal'),
        openSettings: () => dialogs.openDialog('settings'),
        cycleTheme,
        onBubble: (node, proj) => canvas.onBubbleRequest(node.id, proj.id),
        notify: showSnackbar,
        openProject: (projectId) => nav.openProject(projectId),
        openNode: (sessionId) => nav.openNode(sessionId),
        openTool: (toolId, projectId, opts) => nav.openTool(toolId, projectId, opts),
        files: paletteFilesData,
        gitSnapshot: paletteGitForProviders,
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [constellations, canvas, dialogs.openDialog, cycleTheme, nav.route, nav.openProject, nav.openNode, nav.openTool, onDockFabAction, paletteFilesData, paletteGitForProviders, paletteTools],
  )

  // 键盘（installKeyboard）：句柄经 ref 同步到最新（引擎回调的身份随 pane/route 变化；事件里只读），
  // 监听器只装一次。trailTo1 = Esc 链层级 0 分支的「等同点 [data-trail="1"]」；onPalette / onPaletteClose =
  // Esc 链第③条的状态开合（⌘K 面板 open 状态在本组件，第 7 期任务 7）；onDialogClose = Esc 链
  // 第④条的状态关闭（修复轮 1 I1）：由 React 状态持有的对话框必须经状态关闭，摘类会在重渲染/
  // 重挂载时复活——分发次序：先 dialogs.closeTopmost()（第 7 期通用状态机 settings→wizard→
  // worktree→issue→cost，SSOT DOM 顺序；/cost 的开态已并入本机——收口批 CP5 议程⑨），落空再按
  // 集成树的自持状态对话框收尾：#dlgRename（canvas.renameOpen）→ #dlgConfirm（canvas.cancelDelete）。
  // 打开的 DialogLayer 系对话框（第 7 期五类 + #dlgConfirm/#dlgRename 的 DialogLayer 版）在 capture
  // 阶段先拦 Esc（stopPropagation），本分发只在没有容器拦住时到达；多层叠开的 Esc 双关与滚动锁
  // 泄漏已由栈感知 Esc + 引用计数滚动锁修毕（CP5 议程⑩，task9pre `28219ec`）。挂载序（后挂在
  // 上）见下方 return 的注释。
  const kbRef = useRef<KeyboardHandlers>({
    onPalette: () => togglePalette(),
    onTermNew: () => {},
    onTermSearch: () => {},
    onTermSearchClose: () => {},
    toCanvas: () => {},
    backToL1: () => {},
    onPaletteClose: () => togglePalette(false),
    onDialogClose: () => {},
    onIndicatorStop,
    onScrLoginEsc: onScrLoginEscNoop,
  })
  useEffect(() => {
    kbRef.current = {
      onPalette: () => togglePalette(),
      onTermNew: openTerminalViaShortcut,
      onTermSearch: () => terminalCommands.openSearch(),
      onTermSearchClose: () => terminalCommands.closeSearch(),
      toCanvas: nav.toCanvas,
      backToL1: nav.trailTo1,
      onPaletteClose: () => togglePalette(false),
      onDialogClose: () => {
        if (dialogs.closeTopmost()) return
        if (canvas.renameOpen) canvas.cancelRename()
        else canvas.cancelDelete()
      },
      onIndicatorStop,
      onScrLoginEsc: onScrLoginEscNoop,
    }
  })
  useEffect(() => installKeyboard({
    onPalette: () => kbRef.current.onPalette(),
    onTermNew: () => kbRef.current.onTermNew(),
    onTermSearch: () => kbRef.current.onTermSearch(),
    onTermSearchClose: () => kbRef.current.onTermSearchClose(),
    toCanvas: (opts) => kbRef.current.toCanvas(opts),
    backToL1: () => kbRef.current.backToL1(),
    onPaletteClose: () => kbRef.current.onPaletteClose(),
    onDialogClose: () => kbRef.current.onDialogClose(),
    onIndicatorStop: () => kbRef.current.onIndicatorStop?.(),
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
          onArchiveProject={onArchiveProject}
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
          工具副标题 R-13① 起按真值重排（ProjectLayer 内 withToolSubs，「—」兜底；固定装置播种
          FIXTURE_TOOL_TRUTH）；8b-4a 起真实插件节点随 l1Tools 追加在五固定件之后
          （c26 产品成立条件，Q9「产品显示真实插件」——toPluginToolVM 泛化形状）。 */}
      <div id="l1">
        {/* SSOT 的 #l1ProjName（L1147/L2169）在 toCanvas 后不清——trail2 退场帧里名字还在（W4 实测）。
            与 l1Project 同一 sticky 语义，名字取 sticky 项目而不是按 route 清空（trailOf 的 canvas 分支
            返回空串，那只该管 L0 的 trail——L0 的挂起序列随第 5 期转录进来时一并裁定）。 */}
        <L1TrailTop name={l1Project?.name ?? ''} />
        {l1Project && (
          <ProjectLayer
            project={l1Project}
            tools={l1Tools}
            onOpenNode={(sessionId) => nav.openNode(sessionId)}
            onOpenTool={(toolId) => nav.openTool(toolId, l1Project.id)}
            /* supCli（8b-4b，C01 挂载方案 B 裁定 2）：产品 L1 工具格的 sup CLI 节点常驻（L1 的
               入口半边；点击 → onOpenTool('cli') → TOOL_PANE 的 cli 门户 → #pane-cli）。可见性
               仍按设计吃 data-sup 切片（c24-l1 空项目态 / ⌘K 模式态隐、c26/c01-cli 放出——
               [data-sup] .sup 基线与放出规则原样生效），App 只负责「产品树挂着这个节点」。 */
            supCli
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
          chat 的内容由第 5 期（composer / 转录）填进 #pane-chat；.on 由导航引擎的 setPane 驱动（L2261-2265）。
          wsOffline（C15，W1-d2）：L0 顶栏断线 chip 的真值——消费通道与裁决见上方 connectionStatus 注。 */}
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} wsOffline={wsOffline}>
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
            /cost 的开入口已接产品：onShowCost → dialogs.openDialog('cost')（开态归顶层状态机，
            Esc ④ 经 closeTopmost 关）。 */}
        {nav.route.name === 'session' && (
          <SessionChatPane
            isActive={nav.pane === 'chat'}
            selectedProject={selectedProject}
            selectedSession={selectedSession?.id === nav.route.sessionId ? selectedSession : null}
            sessionMissing={sessionMissing}
            onBackToCanvas={() => nav.toCanvas({ instant: false })}
            // C18 任务 8b：404 卡的「查看已归档」直接开进 ⌘K 已归档模式（计划任务 8 的登记归宿）。
            onViewArchived={() => openPaletteInMode('archived')}
            onShowCost={() => dialogs.openDialog('cost')}
            onInteractivePending={reportInteractivePending}
            onSessionHasMessages={reportSessionHasMessages}
            onComposerSup={reportComposerSup}
            onTranscriptSup={reportTranscriptSup}
            onCostData={setCostData}
            onCommandModal={setCommandModal}
            onModelLibrary={setModelLib}
            onNavigateSession={navigateToForkedSession}
          />
        )}
      </ImmersiveLayer>
      {/* 六个工具表面的挂载总线（第 6 期任务 1，SSOT L2226-2243 openTool 的落点）：经 PanePortal 进
          ImmersiveLayer 的 .l0pane 容器；term/files/git/board/stats 五面已全部接上，CLI 面随 8b-4b
          接上（C01 挂载方案 B 裁定 2）。onStatsSup（8b-4a）：c27 真值的单写者通道（StatsSurface →
          本状态 → useSupState 第 13 参 tools）。 */}
      <ToolPanes route={nav.route} pane={nav.pane} projects={constellations} legacyProjects={projects} onGitSup={reportGitSup} onStatsSup={reportStatsSup} gitViewHint={nav.gitViewHint} />
      {/* Compact 浮动工具 dock（SSOT L1538-1552）：display 由切片控制（仅 compact），高亮由引擎的
          updateDock 驱动（L2266-2272）；点击派发见 onDock / onDockFabAction。 */}
      <Dock onDock={onDock} onFabAction={onDockFabAction} />
      {/* ⌘K 空间搜索（第 7 期任务 7，SSOT L1557-1564 的 #searchview；与 SSOT 同位——dock 之后、
          对话框层之前）。open 状态在本组件（togglePalette）；Esc ③ 经 keyboard 的 onPaletteClose
          状态关闭（键盘链不摘类），条目命中先关面板再 go（paletteGo L2829-2833）。
          C18 任务 8b：mode 受控（.sv-modes 四胶囊 + 三个模式块；modeData 来自 usePaletteModes），
          data-sup 的模式态经上方 useSupState 的 override 写（成立条件 = 面板开且处于对应模式）。 */}
      <Palette
        open={paletteOpen}
        mode={paletteMode}
        onModeChange={setPaletteMode}
        modeData={paletteModeData}
        providers={paletteProviders}
        sources={paletteSources}
        onToggle={togglePalette}
      />
      {/* 删除会话节点的确认对话框（SSOT L1671-1678：#dlgConfirm 在 #canvas 之内；
          属性与文案复用 ov.confirm 对账通过的那套）。焦点陷阱与 Esc 由 DialogLayer 承担（第 7 期任务 1）。 */}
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
      {/* /cost 对话框（任务 8，SSOT L1715-1726；裁定②：chat 自带对话框，落 src/m3x/chat/；
          集成收口批：容器迁 DialogLayer、开态并入 useDialogs 的 'cost' 类——CP5 议程⑨）。
          在 #dlgConfirm / #dlgRename 之后挂载（后挂者在上）；开入口 = SessionChatPane 的
          onShowCost → openDialog('cost')；关闭 = DialogLayer 的 scrim/关闭钮/Esc（capture）+
          Esc ④ 的 closeTopmost。 */}
      <CostDialog
        open={dialogs.isOpen('cost')}
        onClose={() => dialogs.closeDialog('cost')}
        rows={costRowsFromData(costData)}
      />
      {/* 设置对话框（第 7 期任务 2，SSOT L1567-1672）：initialTab = useDialogs 的 settingsTab
          （openDialog('settings', {settingsTab}) 带初值、不带参数重开保持上一分区）；令牌删除确认
          已随 9b-乙 落 deleteGithubCredential 的既有 requestConfirm 链（不再经回调 prop）。
          9b-乙：projects 供 MCP/Skills 的项目 scope 选择器（旧数据层 Project[] 同形直通）；
          onSettingsSup 上报设置面五状态真值（useSupState 第 11 参，见上方 reportSettingsSup）。 */}
      <SettingsDialog
        open={dialogs.isOpen('settings')}
        initialTab={dialogs.settingsTab}
        onClose={() => dialogs.closeDialog('settings')}
        projects={projects}
        onSettingsSup={reportSettingsSup}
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
      {/* 补稿弹窗层（W1-e 小批②）：c04 命令结果三屏（CommandResultSup）与 c03 模型库
          （ModelLibrarySup），挂载点照固定装置 DOM 层级 = #canvas 直接子级、App 对话框家族
          末位（后挂在上——useDialogs KIND_ORDER 的追加序同序）。层壳常挂形态 = 固定装置同款
          （组件零开合状态、三/两状态分支同挂、可见性由 #canvas[data-sup] 切片规则放出——
          开态 data-sup 经 useSupState 第 11 参 dialogs），产品只在对应开态挂载（c11 先例
          「数据在场才挂载」的弹窗变体），无数据不挂壳。props 全显式传真实数据（演示缺省
          不进产品——规则五②）：非当前屏的兄弟层壳以「—」占位（不可见，DOM 不带演示样例）。
          管理模型 → 就地切模型库（锚点 ModelsContent managingModels 同语义）、返回模型列表
          → 就地切回；开态四类互斥，Esc ④ 经 useDialogs closeTopmost 认领。 */}
      {(supDialogKind === 'help' || supDialogKind === 'status' || supDialogKind === 'models') && (
        <CommandResultSup
          commands={helpCommands}
          status={statusDatum ?? {
            pid: 0,
            packageName: '—',
            version: '—',
            uptime: '—',
            provider: modelLib?.provider ?? 'claude',
            model: '—',
            nodeVersion: '—',
            platform: '—',
            rssMb: 0,
          }}
          activeProvider={modelLib?.provider ?? 'claude'}
          activeModel={modelLib?.model ?? '—'}
          models={modelOptions}
          onClose={() => dialogs.closeDialog(`cmd${supDialogKind}`)}
          onSelectModel={(value) => {
            if (!modelLib) return
            void modelLib.selectModel(modelLib.provider, value, modelLib.sessionId).catch((error: unknown) => {
              console.error('Error selecting the model:', error)
            })
          }}
          onManageModels={openModellib}
        />
      )}
      {supDialogKind === 'modellib' && modelLib && (
        <ModelLibrarySup
          providers={mlProviders}
          selectedProvider={mlProvider}
          customModels={mlCustomModels}
          predefinedModels={mlPredefinedModels}
          confirmDeleteRecordId={mlConfirmDeleteId}
          editing={mlEditing}
          editNotice={null}
          onBack={backToCmdModels}
          onClose={() => dialogs.closeDialog('modellib')}
          onCancelEdit={() => setMlEditing(null)}
          onProviderSelect={(id) => {
            setMlProvider(id)
            setMlConfirmDeleteId(null)
            setMlEditing(null)
          }}
          onToggleOnly={onMlToggleOnly}
          onEdit={(model) => {
            setMlEditing(model)
            setMlConfirmDeleteId(null)
          }}
          onDeleteRequest={(model) => setMlConfirmDeleteId(model.recordId)}
          onConfirmDelete={onMlConfirmDelete}
          onCancelDelete={() => setMlConfirmDeleteId(null)}
        />
      )}
      {/* 统一反馈 snackbar（第 7 期任务 4/7.5，SSOT L1743/L1889）：#snackbar 挂在 #canvas 之内
          （SSOT 同位），呈现模块级 store 的反馈——FileTree toast 替换与各处 showSnackbar /
          requestConfirm 都经它落 DOM。 */}
      {/* #dlgWorktree 的产品入口 = git 面板 btnWtNew（C20 施工批并轨：GitSurface 直接复用
          WorktreeDialog 带真项目上下文，本 App 占位实例已删——第 7 期注释「真项目上下文随第 6 期
          并轨替换占位」收口，9c 登记行的弹窗半边就此完成）。 */}
      <FeedbackHost />
    </CanvasRoot>
  )
}
