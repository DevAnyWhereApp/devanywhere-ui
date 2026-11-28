// src/m3x/shell/composeConstellations.ts —— 深链解析回路的闭环（评审 I2，任务 4 修复轮 1 追加）。
// `/session/:id` 指向的会话不在已加载分页里时，`useProjectsState` 的后端查找把结果放进
// `selectedProject`（合成条目，`sessions: []`，故意不进 `projects`——旧壳的侧栏不能多出一行）与
// `selectedSession`，不回写 `projects`。导航引擎只吃 VM 列表，所以在这里把「合成条目 + 解析出的
// 会话」拼成一条单会话星座注入列表——旧数据层零改动，缺省行为对旧 App 无影响（只有新壳调用）。
// 纯函数，nav.test 直接单测；放独立模块而非 App.tsx：App 是组件文件，导出纯函数会触发
// fast-refresh 的 only-export-components。
// fast-refresh 的 only-export-components。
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
  // 所属项目已在已加载分页里（普通深链）：不需要合成条目
  if (base.some((c) => c.id === selectedProject.projectId)) return base
  const synthesized: Project = { ...selectedProject, sessions: [selectedSession] }
  // 落位按 placeProject 兜底：index = 追在列表尾，total = 列表长 + 1（≤3 个项目仍走 SSOT 手摆槽位）
  const vm = toConstellationVM(synthesized, base.length, { ...opts, total: base.length + 1 })
  return [...base, vm]
}
