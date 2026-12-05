// src/m3x/shell/useCanvasActions.ts —— 画布动作接线（任务 5）：节点菜单四动作、FAB 菜单三动作、
// 新建会话节点（SSOT newSessionNode L2294-2312 的产品化）与删除确认链（pendingDelete →
// #dlgConfirm → deleteSessionPure）。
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

import { archiveSessionPure, deleteSessionPure, type DeleteSessionResult } from '@/modules/sidebar/hooks/useSidebarController'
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

export type CreateSessionArgs = { provider: string; projectPath: string }
export type CreateSessionOutcome = { ok: boolean; sessionId: string | null; status?: number }
export type RegisterSessionArgs = { sessionId: string; provider: LLMProvider; project: Project; summary?: string | null }

export type CanvasActionsDeps = {
  constellations: ConstellationVM[]
  /** 当前路由（useM3xNav 的 route）：L2 ⇔ name==='canvas'。 */
  route: M3xRoute
  /** 旧数据层的项目列表（目标项目的 path/fullPath 与 registerSession 的 project 参数）。 */
  projects: ReadonlyArray<Project>
  /** api.deleteSession（deleteSessionPure 用现有接口）。 */
  api: { deleteSession: (sessionId: string, hardDelete: boolean) => Promise<Response> }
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
}

// 属性选择器里的值转义（useM3xNav 同款：jsdom 没有 CSS.escape）
const attrSel = (v: string): string => `"${v.replace(/["\\]/g, '\\$&')}"`

export function useCanvasActions(deps: CanvasActionsDeps) {
  const [pendingDelete, setPendingDelete] = useState<{ sessionId: string; projectId: string } | null>(null)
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

  const onRenameRequest = (_nodeId: string, _projectId: string) => {
    // rename 的行内编辑界面设计稿没画（裁定 4：接到回调为止，缺口由控制者登记 CP3）。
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
    // terminal：openTool + setPane 随第 6 期（工具节点）进来，回调占位（裁定 5）。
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
  }
}
