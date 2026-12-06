// src/m3x/shell/usePaletteModes.ts —— C18 任务 8b：⌘K 四模式的数据源 hook（App 装配进 Palette）。
//
// 边界（规则五第 6 条）：只消费既有导出，不改 src/modules/**。三个模式的数据出口逐一对账：
// - 最近对话：GET /api/providers/sessions/recent（api.recentConversations，shared/api 既有导出）——
//   分页（40/页，hasMore 来自 payload）与按 sessionId 去重的簿记是视图层状态（App 的 reloadArchived
//   直调 shared/api 的 8a 同款先例）；旧壳 hook 里的分页函数未导出，这里不复刻它的 hook 逻辑。
//   行内相对时间用 src/modules/sidebar 既有导出 formatCompactAge。
// - 对话内容：跨项目的 SSE 搜索出口在逻辑层不存在——旧壳的 SSE 协议解析（title-results/result/
//   progress 事件流 + 序号去重）只在 useSidebarController 内部，command-palette 的
//   useSessionMessageSearch 是按单项目过滤的另一形状。本批不改逻辑层（派单简报第 7 条），
//   content 数据恒缺省 → Palette 的对话内容块不渲染（BLOCKED 登记在批次报告）。
// - 已归档：会话组复用 App 的 archivedSessions 状态（api.getArchivedSessions 同源，进入模式时刷新）；
//   项目组用 api.archivedProjects（进入模式时取）+ api.restoreProject 恢复链（成功后刷新项目列表、
//   归档会话列表与本组列表——恢复的项目回星座，其归档会话随之回 L1 归档卡语义之外）。
//
// 取数触发纪律：effect 里只经 ref 中转调异步函数（setState 落在异步回调，不经 effect 直呼——
// App.tsx 的 reloadArchivedRef 同款；ref 的回填也走无依赖数组 effect，App 的 kbRef 同款——
// 渲染期写 ref 会被 react/refs 拦下）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { formatCompactAge } from '@/modules/sidebar/utils/sidebarProjectFormatting'
import { api } from '@/shared/api'
import type { ArchivedProjectListItem, ArchivedSessionListItem, RecentConversationListItem } from '@/shared/types'
import type { PaletteArchivedItem, PaletteMode, PaletteModeData, PaletteRecentItem } from '@/m3x/overlays/Palette'

/** sup-01 c18-search-recent 的分页口径（旧壳 hook 的 limit 同值）。 */
const RECENT_PAGE_SIZE = 40

export type UsePaletteModesDeps = {
  open: boolean
  mode: PaletteMode
  /** App 的归档会话列表（已归档模式的会话组；进入模式时由本 hook 触发 reloadArchived 刷新）。 */
  archivedSessions: ReadonlyArray<ArchivedSessionListItem>
  /** 归档会话列表刷新（进入已归档模式与恢复项目成功后调用；App 的 reloadArchived）。 */
  reloadArchived: () => Promise<void> | void
  /** 归档会话行的「恢复」（App 的 onRestoreSession：restoreSessionPure 链）。 */
  onRestoreArchivedSession: (sessionId: string) => void
  /** 数据层的项目列表静默刷新（恢复项目成功后调用；项目回星座）。 */
  refreshProjects: () => Promise<void> | void
  /** 最近对话行直达（nav.openNode——深链由数据层的后端查找兜底）。 */
  openNode: (sessionId: string) => void
  /** 恢复项目失败的统一反馈（App 传 showSnackbar）。 */
  notify: (message: string) => void
}

async function fetchRecentPage(offset: number): Promise<{ conversations: RecentConversationListItem[]; hasMore: boolean } | null> {
  const response = await api.recentConversations({ limit: RECENT_PAGE_SIZE, offset })
  if (!response.ok) return null
  const payload = (await response.json().catch(() => null)) as
    | { data?: { conversations?: RecentConversationListItem[]; hasMore?: boolean } }
    | null
  return { conversations: payload?.data?.conversations ?? [], hasMore: Boolean(payload?.data?.hasMore) }
}

async function fetchArchivedProjects(): Promise<ArchivedProjectListItem[]> {
  const response = await api.archivedProjects()
  if (!response.ok) return []
  const payload = (await response.json().catch(() => null)) as
    | { data?: { projects?: ArchivedProjectListItem[] } }
    | null
  return payload?.data?.projects ?? []
}

export function usePaletteModes(deps: UsePaletteModesDeps) {
  const { open, mode, archivedSessions, reloadArchived, onRestoreArchivedSession, refreshProjects, openNode, notify } = deps
  // 最近对话（分页 + 追加去重）与已归档的项目组
  const [recentItems, setRecentItems] = useState<RecentConversationListItem[]>([])
  const [recentHasMore, setRecentHasMore] = useState(false)
  const [archivedProjects, setArchivedProjects] = useState<ArchivedProjectListItem[]>([])

  const recentSeqRef = useRef(0)
  const loadRecentRef = useRef<(offset: number, append: boolean) => Promise<void>>(async () => {})
  useEffect(() => {
    loadRecentRef.current = async (offset: number, append: boolean) => {
      const seq = ++recentSeqRef.current
      try {
        const page = await fetchRecentPage(offset)
        if (seq !== recentSeqRef.current || !page) return
        setRecentItems((previous) => {
          if (!append) return page.conversations
          const known = new Set(previous.map((c) => c.sessionId))
          return [...previous, ...page.conversations.filter((c) => !known.has(c.sessionId))]
        })
        setRecentHasMore(page.hasMore)
      } catch {
        // 静默：模式列表拿不到数据显示为空（规则五第 2 条——不显示假数据也不抛到产品面）
      }
    }
  })
  const fetchArchivedProjectsRef = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    fetchArchivedProjectsRef.current = async () => {
      try {
        setArchivedProjects(await fetchArchivedProjects())
      } catch {
        setArchivedProjects([])
      }
    }
  })
  const restoreProjectRef = useRef<(projectId: string) => Promise<void>>(async () => {})
  useEffect(() => {
    restoreProjectRef.current = async (projectId: string) => {
      try {
        const response = await api.restoreProject(projectId)
        if (!response.ok) {
          notify('恢复项目失败，请稍后重试')
          return
        }
        await Promise.all([refreshProjects(), reloadArchived(), fetchArchivedProjectsRef.current()])
      } catch {
        notify('恢复项目失败，请稍后重试')
      }
    }
  })

  // 进入模式时取数（旧壳侧栏的「tab 打开时刷新」同款口径）：recent 重取第一页；archived 刷新
  // 会话 / 项目两组。open 关闭不取数。
  const enteredModeRef = useRef('')
  useEffect(() => {
    const key = open ? mode : ''
    if (enteredModeRef.current === key) return
    enteredModeRef.current = key
    if (!open) return
    if (mode === 'recent') void loadRecentRef.current(0, false)
    if (mode === 'archived') {
      void reloadArchived()
      void fetchArchivedProjectsRef.current()
    }
  }, [open, mode, reloadArchived])

  // 「加载更早的对话」（sup-01 行尾按钮）：offset = 现有行数，追加去重。
  const loadEarlier = useCallback(() => {
    void loadRecentRef.current(recentItems.length, true)
  }, [recentItems.length])

  const restoreArchivedProject = useCallback((projectId: string) => {
    void restoreProjectRef.current(projectId)
  }, [])

  // Palette 的 modeData（行模板映射；对话内容恒缺省——出口 BLOCKED，见文件头）。
  const modeData = useMemo<PaletteModeData>(() => {
    const recent: PaletteRecentItem[] = recentItems.map((c) => ({
      sessionId: c.sessionId,
      icon: c.provider === 'claude' ? 'i-claude' : c.provider === 'zcode' ? 'i-zcode' : 'i-chat',
      label: c.sessionTitle,
      sub: `${c.projectDisplayName} · ${formatCompactAge(c.lastActivity, new Date())}`,
      go: () => openNode(c.sessionId),
    }))
    const sessions: PaletteArchivedItem[] = archivedSessions.map((s) => ({
      id: s.sessionId,
      icon: s.provider === 'claude' ? 'i-claude' : s.provider === 'zcode' ? 'i-zcode' : 'i-chat',
      label: s.sessionTitle,
      sub: s.projectDisplayName,
      onRestore: () => onRestoreArchivedSession(s.sessionId),
    }))
    const projects: PaletteArchivedItem[] = archivedProjects.map((p) => ({
      id: p.projectId,
      icon: 'i-folder',
      label: p.displayName,
      sub: p.sessions?.length != null ? `${p.sessions.length} 个会话` : '',
      onRestore: () => restoreArchivedProject(p.projectId),
    }))
    return {
      recent: { items: recent, hasMore: recentHasMore, onLoadEarlier: loadEarlier },
      archived: { sessions, projects },
    }
  }, [recentItems, recentHasMore, loadEarlier, archivedSessions, archivedProjects, restoreArchivedProject, onRestoreArchivedSession, openNode])

  return { modeData }
}