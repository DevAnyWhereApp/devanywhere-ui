// src/m3x/shell/composeConstellations.ts —— 深链解析回路的闭环（评审 I2；修复轮 1/2）。
// `/session/:id` 深链的解析产物由 useProjectsState 放进 `selectedProject` 与 `selectedSession`
// （合成条目/已加载项目本体都不回写 `projects`，旧壳的侧栏列表不能变），而导航引擎只吃 VM 列表，
// 所以在这里把解析出的会话并进引擎可见的列表。判定按「目标会话是否已在 VM 列表里」（修复轮 2
// 的复审裁定：不能用「项目是否在列表里」代替——项目已加载而会话超出首屏 20 条正是常态深链）。
// 纯函数，输入不可变（只展开生成新对象），nav.test 直接单测；放独立模块而非 App.tsx：App 是
// 组件文件，导出纯函数会触发 fast-refresh 的 only-export-components。
import type { Project, ProjectSession } from '@/shared/types'
import { toConstellationVM, type CanvasLayout, type ConstellationVM } from '@/m3x/viewmodels'

export function composeConstellations(
  projects: ReadonlyArray<Project>,
  selectedProject: Project | null,
  selectedSession: ProjectSession | null,
  opts: {
    isRunning: (sessionId: string) => boolean
    attention: ReadonlySet<string>
    layout: CanvasLayout
  },
): ConstellationVM[] {
  const base = projects.map((p, i) => toConstellationVM(p, i, { ...opts, total: projects.length }))
  if (!selectedProject || !selectedSession) return base
  // 解析出的会话不属于这个条目（理论上不会发生，防御一下）
  if (selectedSession.__projectId && selectedSession.__projectId !== selectedProject.projectId) return base

  const idx = base.findIndex((c) => c.id === selectedProject.projectId)
  if (idx === -1) {
    // 所属项目不在已加载列表（归档等）：合成条目 + 解析会话拼成单会话星座追加；
    // 落位按 placeProject 兜底（≤3 个项目仍走 SSOT 手摆槽位）
    const synthesized: Project = { ...selectedProject, sessions: [selectedSession] }
    const vm = toConstellationVM(synthesized, base.length, { ...opts, total: base.length + 1 })
    return [...base, vm]
  }
  // 所属项目已加载：按「会话是否已在它的 sessions 里」判定。会话已在首屏（普通深链命中 /
  // ws 已补）就原样返回；超出首屏（常态深链）就补到该项目 sessions 尾部整体重映射——落位走
  // 持久化布局 ?? nextNodePlacement，确定性可复算。
  const existing = base[idx]
  if (existing.sessions.some((s) => s.id === selectedSession.id)) return base
  const withSession: Project = { ...selectedProject, sessions: [...(selectedProject.sessions ?? []), selectedSession] }
  const remapped = toConstellationVM(withSession, idx, { ...opts, total: projects.length })
  return base.map((c, i) => (i === idx ? remapped : c))
}
