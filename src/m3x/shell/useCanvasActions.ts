// src/m3x/shell/useCanvasActions.ts —— 画布动作接线（任务 5）：节点菜单四动作、FAB 菜单三动作、
// 新建会话节点（SSOT newSessionNode L2294-2312 的产品化）、删除确认链（pendingDelete →
// #dlgConfirm → deleteSessionPure）与重命名对话框链（pendingRename → #dlgRename →
// renameSessionPure，补稿件 sup-02 的 C30，CP4 裁定③后半句）。
//
// SSOT 逐处对照：
// - L2296 目标项目：lv2 → PROJECTS[0]，否则 state.proj（这里按 route 推导当前项目）。
// - L2299-2300 落位：a/nx/ny 用「压入前的 sessions.length」求值（补充说明裁定 1 的口径），
//   新会话的默认标题（裁定 2）：`新会话 · 第 N 号`，N 从 1 起跨项目连续（SSOT 演示桩先自增
//   再拼接的差一已登记 PROP-006，见 X1-412-DEVIATIONS）。
// - L2309 settle：新节点加 .settle、520ms 后摘掉（减弱动效同样处理）。
// - L2312 snack：任务 7.5 起接统一反馈——新建成功弹 notify（App 注入 showSnackbar），
//   文案「已新建「<标题>」」（对账状态 ov.snackbar 的 designSetup 同款字符串）。
// - L1962 delete：pendingDelete=hit; openDlg('#dlgConfirm')——对话框 DOM 复用 ConfirmDialog
//   （ov.confirm 对账通过的那套属性与文案），确认后调用 deleteSessionPure（旧数据层的既有流程）。
//
// 数据层依赖全部经 deps 注入（App.tsx 里 registerSession = useProjectsState 的
// registerOptimisticSession、onSessionDeleted = sidebarSharedProps.onSessionDelete、createSession
// 是 api.providers.createSession 的一层薄适配）；固定装置（补充说明裁定 7：不连真实数据，
// 新建会话只改固定装置自己的内存副本）与单测传假实现，不另起一套 API 调用。
import { useLayoutEffect, useRef, useState } from 'react'
import { t as i18nT } from 'i18next'
import type { TFunction } from 'i18next'

import { archiveSessionPure, deleteSessionPure, renameSessionPure, type DeleteSessionResult, type RenameSessionResult } from '@/modules/sidebar/hooks/useSidebarController'
import { findConstellation, findNodeVM, type M3xRoute } from '@/m3x/shell/useM3xNav'
import type { FabAction } from '@/m3x/shell/FabMenu'
import type { NodeMenuAction } from '@/m3x/shell/Node'
import { nextNodePlacement, type AccentIndex, type CanvasLayout, type ConstellationVM } from '@/m3x/viewmodels'
import type { LLMProvider, Project } from '@/shared/types'

/** ov.confirm 对账通过的那套属性与文案（SSOT L1671-1678），App / 固定装置 / 测试共用。 */
export const DELETE_CONFIRM_PROPS = {
  ariaLabel: '删除确认',
  titleId: 'confirmTitle',
  title: '永久删除此会话节点？',
  body: '会话及其历史将从画布移除，此操作不可撤销。',
  cancelLabel: '取消',
  confirmLabel: '永久删除',
  confirmId: 'confirmDelete',
} as const

/** SSOT L2299 新会话的演示 provider（原样）。 */
const NEW_SESSION_PROVIDER: LLMProvider = 'claude'
/** SSOT L2310：settimeout(…,520) 摘 .settle。 */
const SETTLE_MS = 520

// ---------------- 项目归档的纯函数（C18 任务 8b，批 8a 评审 P3-5） ----------------
//
// 归档项目 = api.deleteProject(id, false)（软删 = 归档，restoreProject 可逆）→ 成功回调交数据层
// 摘除（项目与会话一起出画布）；失败/抛错出统一反馈 snack（原实现只有 console.error——P3-5），
// onArchived 不回调。签名沿用 deleteSessionPure 的 (api, args) 形状（三个纯函数族同款）。
export type ArchiveProjectResult = { kind: 'archived' } | { kind: 'failed'; status: number } | { kind: 'error' }

export async function archiveProjectPure(
  api: { deleteProject: (projectId: string, hardDelete: boolean) => Promise<Response> },
  args: {
    projectId: string
    notify: (message: string) => void
    /** response.ok：数据层摘除（sidebarSharedProps.onProjectDelete）。 */
    onArchived: () => void
  },
): Promise<ArchiveProjectResult> {
  let response: Response
  try {
    response = await api.deleteProject(args.projectId, false)
  } catch (error) {
    console.error('[m3x] 归档项目失败', error)
    args.notify('归档项目失败，请稍后重试')
    return { kind: 'error' }
  }
  if (response.ok) {
    args.onArchived()
    return { kind: 'archived' }
  }
  console.error('[m3x] 归档项目失败', response.status)
  args.notify('归档项目失败，请稍后重试')
  return { kind: 'failed', status: response.status }
}

export type CreateSessionArgs = { provider: string; projectPath: string }
export type CreateSessionOutcome = { ok: boolean; sessionId: string | null; status?: number }
export type RegisterSessionArgs = { sessionId: string; provider: LLMProvider; project: Project; summary?: string | null }

export type CanvasActionsDeps = {
  constellations: ConstellationVM[]
  /** 当前路由（useM3xNav 的 route）：L2 ⇔ name==='canvas'。 */
  route: M3xRoute
  /** 旧数据层的项目列表（目标项目的 path/fullPath 与 registerSession 的 project 参数）。 */
  projects: ReadonlyArray<Project>
  /** api.deleteSession / api.renameSession（两个纯函数用现有接口；renameSession 供重命名链，测试/固定装置可缺省）。 */
  api: {
    deleteSession: (sessionId: string, hardDelete: boolean) => Promise<Response>
    renameSession?: (sessionId: string, summary: string) => Promise<Response>
  }
  /** 重命名成功后的数据层刷新（旧壳侧栏同名链路的 onRefresh 对应物；App 传 refreshProjectsSilently）。 */
  onRenamed?: (sessionId: string, summary: string) => Promise<void> | void
  /** 既有新建会话流程的第一步：POST /api/providers/sessions（api.providers.createSession 的适配）。 */
  createSession: (args: CreateSessionArgs) => Promise<CreateSessionOutcome>
  /** 既有新建会话流程的第二步：registerOptimisticSession（落库后进入 VM）。 */
  registerSession: (args: RegisterSessionArgs) => void
  /** 删除成功后把会话从数据层摘除（sidebarSharedProps.onSessionDelete）。 */
  onSessionDeleted: (sessionId: string) => void
  /** C18 任务 8a：归档成功后刷新归档列表（App 传自己的 reloadArchived；归档计数进筛选胶囊）。 */
  reloadArchived?: () => void
  /** 任务 7.5（统一反馈）：新建会话成功的 snack（App 传 showSnackbar；测试传 spy）。 */
  notify: (message: string) => void
  /** 画布布局偏好（DEC-05）：读 / 写均为注入——App 传 viewmodels 的 readLayout/saveLayout。 */
  loadLayout: () => CanvasLayout
  saveLayout: (next: CanvasLayout) => void
  /** 任务 7.6（新建项目向导）：画布 FAB 菜单「project」项打开向导（App 传 openWizard）。 */
  onNewProject?: () => void
  /** deleteSessionPure 的告警文案走 i18n；缺省 i18next 全局 t（m3x 入口已 init），测试传假 t。 */
  t?: TFunction
  /** FAB terminal 动作（任务 1，跨任务接线登记表第一行）：App 注入 SSOT L2862 的三连
   *  （openTool('term')+setPane('term')+新建标签）。缺省 = 迁移期前行为（no-op）。 */
  openTerminal?: () => void
}

// 属性选择器里的值转义（useM3xNav 同款：jsdom 没有 CSS.escape）
const attrSel = (v: string): string => `"${v.replace(/["\\]/g, '\\$&')}"`

export function useCanvasActions(deps: CanvasActionsDeps) {
  const [pendingDelete, setPendingDelete] = useState<{ sessionId: string; projectId: string } | null>(null)
  // 重命名对话框的目标会话（sup-02 #dlgRename；开/关与目标由本 hook 持有，App 照 canvas.confirmOpen
  // 先例消费）。title 是预填值：Node article title 同口径（title（项目名），sup-02 L550 CP4 确认的那份）。
  const [pendingRename, setPendingRename] = useState<{ sessionId: string; projectId: string; title: string } | null>(null)
  // 新建会话序号（裁定 2：从 1 起、跨项目连续、内存计数——SSOT L2296 的 var newSeq=1，
  // 页面装载即复位，等价于本 hook 所属工作区的挂载）
  const seqRef = useRef(0)
  // 待播放 settle 动画的会话 id（落库进入 VM 后由布局 effect 补类，SSOT L2309 同款时序）
  const pendingSettleRef = useRef<Set<string>>(new Set())

  // L2309：新节点渲染提交后加 .settle（首帧前），520ms 摘掉；减弱动效同样处理（裁定 6）。
  useLayoutEffect(() => {
    if (pendingSettleRef.current.size === 0) return
    for (const id of [...pendingSettleRef.current]) {
      const el = document.querySelector<HTMLElement>(`[data-node=${attrSel(id)}]`)
      if (!el) continue // 尚未进入 VM：等下一次 constellations 变化
      pendingSettleRef.current.delete(id)
      el.classList.add('settle')
      window.setTimeout(() => el.classList.remove('settle'), SETTLE_MS)
    }
  }, [deps.constellations])

  /** SSOT L2296：lv2 → PROJECTS[0]；否则当前项目（按 route 推导）。 */
  const targetProject = (): ConstellationVM | null => {
    const { constellations: ps, route } = deps
    if (route.name === 'canvas') return ps[0] ?? null
    if (route.name === 'project' || route.name === 'tool') return findConstellation(ps, route.projectId)
    return findNodeVM(ps, route.sessionId)?.proj ?? null
  }

  /**
   * newSessionNode（L2294-2312）的产品入口：经既有流程创建会话（createSession → registerSession）
   * → 落位按裁定 1（n = 压入前的会话数）写进布局偏好 → 会话进入 VM 后新节点带 .settle。
   * L2312 的提示条（snack）：任务 7.5 起统一反馈，创建成功弹「已新建「<标题>」」；失败不弹。
   */
  const newSessionNode = async (): Promise<void> => {
    const target = targetProject()
    if (!target) return
    const project = deps.projects.find((p) => p.projectId === target.id)
    if (!project) return
    const n = target.sessions.length // 压入前的会话数（裁定 1）
    const placement = nextNodePlacement(n)
    seqRef.current += 1
    const title = `新会话 · 第 ${seqRef.current} 号`

    const outcome = await deps.createSession({
      provider: NEW_SESSION_PROVIDER,
      projectPath: project.fullPath || project.path || '',
    })
    if (!outcome.ok || !outcome.sessionId) {
      console.error('[m3x] 新建会话失败', outcome.status ?? outcome)
      return
    }
    const sessionId = outcome.sessionId

    // 先写布局再登记：registerSession 触发的 VM 重算（composeConstellations）要读到新坐标。
    // 新对象合并，不动 loadLayout() 返回值（裁定 6）。
    const cur = deps.loadLayout()
    deps.saveLayout({
      nodes: { ...cur.nodes, [sessionId]: placement },
      projects: { ...cur.projects },
    })
    deps.registerSession({ sessionId, provider: NEW_SESSION_PROVIDER, project, summary: title })
    pendingSettleRef.current.add(sessionId)
    deps.notify(`已新建「${title}」`)
  }

  // ---- 节点回调（World → Constellation → Node） ----
  // onOpenNode 不经本 hook：节点点击与菜单「打开节点」在 App 直接接 nav.openNode（导航引擎，任务 4）。

  /** rename → 开 #dlgRename（sup-02 L544-555 的 C30）：预填该节点标题（title（项目名））并开对话框。 */
  const onRenameRequest = (nodeId: string, projectId: string) => {
    const hit = findNodeVM(deps.constellations, nodeId)
    if (!hit) return
    const projectName = findConstellation(deps.constellations, projectId)?.name ?? ''
    setPendingRename({ sessionId: nodeId, projectId, title: `${hit.node.title}（${projectName}）` })
  }

  const onProjectRenameRequest = (_projectId: string) => {
    // C18 项目菜单「重命名项目」的落点（sup-01 c18-l1）：口径同节点重命名的裁定 4——
    // 接到回调为止，行内编辑界面缺口由控制者登记 CP3。
  }

  const onBubbleRequest = (_nodeId: string, _projectId: string) => {
    // Bubbles 第 8 期，回调占位（裁定 3）。
  }

  /**
   * 拖动落盘（任务 4.3；SSOT 无对应函数——上位计划 4.3「松手后把 nx, ny 存回偏好」的锁定范围）：
   * loadLayout() 浅合并 nodes（accent 取当前 VM 值保留），saveLayout 一次写入；不改 projects、
   * 不动 loadLayout() 返回值（第 3 期裁定 6 与 deferred minor 的浅克隆纪律）。调用时机由 Node 的
   * pointer 层保证：pointerup 且 moved 时一次写入（writeUserPreference 是服务端同步请求，不在
   * pointermove 高频写）。nx/ny 已是 Node 侧 dragPxToLayoutPos 换算好的 % 值（round2，placeProject 同口径）。
   */
  const onNodeMoved = (nodeId: string, _projectId: string, nx: number, ny: number) => {
    const cur = deps.loadLayout()
    const accent = findNodeVM(deps.constellations, nodeId)?.node.accent ?? cur.nodes[nodeId]?.a ?? (0 as AccentIndex)
    deps.saveLayout({
      nodes: { ...cur.nodes, [nodeId]: { nx, ny, a: accent } },
      projects: { ...cur.projects },
    })
  }

  /** delete → 开 #dlgConfirm（SSOT L1962）；archive → archiveSessionPure（C18 补稿，非破坏性
   * 无确认：成功即交数据层摘除（会话出 VM）+ 刷新归档列表（归档计数进筛选胶囊））；
   * 其余动作 Node 直接分发到上面各回调，不经这里。 */
  const onNodeMenuAction = (action: NodeMenuAction, nodeId: string, projectId: string) => {
    if (action === 'delete') {
      setPendingDelete({ sessionId: nodeId, projectId })
      return
    }
    if (action === 'archive') {
      void archiveSessionPure(deps.api, {
        sessionId: nodeId,
        t: deps.t ?? (i18nT as TFunction),
        onSessionDeleted: deps.onSessionDeleted,
        onRemoved: () => {},          // recents 是旧壳侧栏的状态，新壳没有
        reloadArchived: () => deps.reloadArchived?.(),
      })
    }
  }

  const cancelDelete = () => setPendingDelete(null)

  const cancelRename = () => setPendingRename(null)

  /**
   * 确认重命名：renameSessionPure（旧数据层既有分支，侧栏 updateSessionSummary 同款注入）。
   * 成功：await onRenamed（数据层刷新）→ 关对话框；空草稿：不调 api、直接收尾关闭（纯函数的
   * onEmptyDraft = 侧栏 setActiveRename(null) 同款语义）；失败（!ok / 抛错）：alert 走纯函数既有
   * 文案、对话框保留（可改后重试）——侧栏的收尾（onSettled = setActiveRename(null)）在这里由
   * 上面两个分支承担，故注入 no-op，失败分支因此保留对话框。
   */
  const confirmRename = async (summary: string): Promise<RenameSessionResult | null> => {
    if (!pendingRename) return null
    const { sessionId } = pendingRename
    const { renameSession } = deps.api
    if (!renameSession) {
      // 防呆：api 为可选注入（fixture 追加纪律），生产入口恒传；缺省时静默 return null 会让
      // 保存钮无响应且无信号，故至少告警（评审 P3-3）。
      console.warn('confirmRename: deps.api.renameSession 未注入，保存被忽略')
      return null
    }
    return renameSessionPure({ renameSession }, {
      sessionId,
      summary,
      t: deps.t ?? (i18nT as TFunction),
      onEmptyDraft: () => setPendingRename(null),
      onSuccess: async (trimmed) => {
        await deps.onRenamed?.(sessionId, trimmed)
        setPendingRename(null)
      },
      onSettled: () => {},
    })
  }

  /** 确认删除：deleteSessionPure（旧数据层既有分支）→ 成功后交数据层摘除并关闭对话框。 */
  const confirmDelete = async (): Promise<DeleteSessionResult | null> => {
    if (!pendingDelete) return null
    const { sessionId } = pendingDelete
    setPendingDelete(null)
    return deleteSessionPure(deps.api, {
      sessionId,
      hardDelete: true,
      t: deps.t ?? (i18nT as TFunction),
      onSessionDeleted: deps.onSessionDeleted,
      onRemoved: () => {},          // recents 是旧壳侧栏的状态，新壳没有
      reloadArchived: () => {},     // 同上；旧壳打开时由服务端广播 / 刷新兜底
    })
  }

  // ---- FAB 三动作（fabAction L2314-2323） ----

  const onFabAction = (k: FabAction) => {
    if (k === 'session') {
      void newSessionNode()
      return
    }
    if (k === 'project') {
      deps.onNewProject?.()
      return
    }
    // terminal（任务 1，SSOT L2862 同款）：openTool + setPane + 新建标签——由 App 注入的
    // openTerminal 承担（键盘 Ctrl+Shift+` 的三连共用同一实现）。
    deps.openTerminal?.()
  }

  return {
    onRenameRequest,
    onProjectRenameRequest,
    onNodeMenuAction,
    onBubbleRequest,
    onNodeMoved,
    onFabAction,
    newSessionNode,
    confirmOpen: pendingDelete !== null,
    cancelDelete,
    confirmDelete,
    renameOpen: pendingRename !== null,
    renameTitle: pendingRename?.title ?? '',
    cancelRename,
    confirmRename,
  }
}
