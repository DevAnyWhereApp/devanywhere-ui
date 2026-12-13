// src/m3x/tools/ToolPanes.tsx —— 六个工具表面的挂载总线（X1-412 第 6 期任务 1）。
// App.tsx 只加一行 <ToolPanes route={nav.route} pane={nav.pane} projects={constellations}
// legacyProjects={projects} />（接口合同的三 props 之外，legacyProjects 是产品模式 PTY 的
// fullPath 来源、demoTerminal 是固定装置的演示模式入口，均缺省不传）；
// 表面经 PanePortal（createPortal）挂进第 3 期 ImmersiveLayer 常驻渲染的 .l0pane#pane-<id> 容器，
// 不改 ImmersiveLayer 的六 pane 骨架。term/files/git/board/stats 五面已逐个接上（第 6 期任务 1–6）；
// CLI 面随 8b-4b 接上（C01 挂载方案 B 裁定 2：L1 工具格与 ⌘K 进入 → openTool('cli') → pane-cli
// 门户；产品面无演示模式——固定装置的 c01-cli 载体经 fixture/states.tsx 的 CliState 直挂
// PanePortal，不经本总线）。
import { useState } from 'react'

import type { GitSupTruth, ToolsSupTruth } from '@/m3x/shell/supState'
import type { M3xRoute } from '@/m3x/shell/useM3xNav'
import type { Project } from '@/shared/types'
import type { ConstellationVM } from '@/m3x/viewmodels'

import { PanePortal } from './PanePortal'
import { BoardSurface, type DemoBoard } from './board/BoardSurface'
import { CliSurface } from './cli/CliSurface'
import { FilesSurface, type DemoFiles } from './files/FilesSurface'
import { GitSurface, type DemoGit } from './git/GitSurface'
import { StatsSurface, type DemoStats } from './stats/StatsSurface'
import { TerminalSurface, type DemoTerminal } from './terminal/TerminalSurface'

export type ToolPanesProps = {
  route: M3xRoute
  pane: string
  projects: ConstellationVM[]
  /** 旧数据层项目表：产品模式 PTY（useShellRuntime.selectedProject）的 fullPath 来源；演示模式不传。 */
  legacyProjects?: ReadonlyArray<Project>
  /** 终端表面的演示模式 props（不传 = 产品模式）。 */
  demoTerminal?: DemoTerminal
  /** Files 表面的演示模式 props（不传 = 产品模式；任务 3 追加）。 */
  demoFiles?: DemoFiles
  /** Git 表面的演示模式 props（不传 = 产品模式；任务 4 追加）。 */
  demoGit?: DemoGit
  /** Board 表面的演示模式 props（不传 = 产品模式；任务 5 追加）。 */
  demoBoard?: DemoBoard
  /** Stats 表面的演示模式 props（不传 = 产品模式；任务 6 追加）。 */
  demoStats?: DemoStats
  /** c20 两态真值的上报透传（C20 施工批 2026-12-10）：GitSurface 弹窗开态 → App 的 useSupState
   *  第 8 参（interactive/composer 同款单写者通道；App 端接线随控制者跟进——本批不动 App.tsx，
   *  supState.ts 头注「c20 两态」段）。演示模式不消费。 */
  onGitSup?: (truth: GitSupTruth) => void
  /** c27 真值的上报透传（8b-4a 2026-12-12）：StatsSurface 产品面的数据来源横幅在挂布尔 →
   *  App 的 useSupState 第 13 参 tools（onGitSup 同款单写者通道；supState.ts 头注「c26/c27」段）。
   *  演示模式不消费。 */
  onStatsSup?: (truth: ToolsSupTruth) => void
  /** 8b-4b③（2026-12-12）：openTool 第三参的一次性 history hint（nav.gitViewHint）——⌘K 提交行
   *  的 switchGitView('history') 语义（SSOT L2818）经它落到 GitSurface 的 desiredView（「props
   *  变化调整 state」官方模式消费；无 hint = undefined，不动 Git 面的视图状态）。 */
  gitViewHint?: 'history' | null
}

export function ToolPanes(props: ToolPanesProps): JSX.Element {
  const isTermRoute = props.route.name === 'tool' && props.route.tool === 'terminal'
  // 产品模式的 keep-alive：SSOT 的 pane 内容不随 pane 切换清空（openTool 只切 .on，从不清 tmRoot），
  // 首次打开终端后保持挂载，切到别的 pane 不销毁 PTY/xterm（渲染期受守卫的 setState，
  // React 立即重渲染并丢弃第一次输出——App.tsx 的 l1Sticky 同款手法）。演示模式按路由直出，
  // 固定装置是静态对账，不需要 keep-alive。
  const [termVisited, setTermVisited] = useState(isTermRoute)
  if (isTermRoute && !termVisited) setTermVisited(true)
  const termMounted = props.demoTerminal !== undefined ? isTermRoute : termVisited

  // Files 表面（任务 3 追加）：与终端同款 keep-alive 口径——SSOT 的 openTool 只切 .on、从不清
  // pane 内容（编辑器的 data-files="editor" 是 #canvas 级属性，跨 pane 保留），首次打开后保持挂载。
  // 演示模式按路由直出（固定装置是静态对账，不需要 keep-alive）。
  const isFilesRoute = props.route.name === 'tool' && props.route.tool === 'files'
  const [filesVisited, setFilesVisited] = useState(isFilesRoute)
  if (isFilesRoute && !filesVisited) setFilesVisited(true)
  const filesMounted = props.demoFiles !== undefined ? isFilesRoute : filesVisited

  // Git 表面（任务 4 追加）：同一 keep-alive 口径（openTool 只切 .on，pane 内容保留）；
  // 演示模式按路由直出。
  const isGitRoute = props.route.name === 'tool' && props.route.tool === 'git'
  const [gitVisited, setGitVisited] = useState(isGitRoute)
  if (isGitRoute && !gitVisited) setGitVisited(true)
  const gitMounted = props.demoGit !== undefined ? isGitRoute : gitVisited

  // Board 表面（任务 5 追加）：同一 keep-alive 口径（openTool 只切 .on，pane 内容保留）；
  // 演示模式按路由直出。
  const isBoardRoute = props.route.name === 'tool' && props.route.tool === 'board'
  const [boardVisited, setBoardVisited] = useState(isBoardRoute)
  if (isBoardRoute && !boardVisited) setBoardVisited(true)
  const boardMounted = props.demoBoard !== undefined ? isBoardRoute : boardVisited

  // Stats 表面（任务 6 追加）：同一 keep-alive 口径（openTool 只切 .on，pane 内容保留）；
  // 演示模式按路由直出。
  const isStatsRoute = props.route.name === 'tool' && props.route.tool === 'stats'
  const [statsVisited, setStatsVisited] = useState(isStatsRoute)
  if (isStatsRoute && !statsVisited) setStatsVisited(true)
  const statsMounted = props.demoStats !== undefined ? isStatsRoute : statsVisited

  // CLI 表面（8b-4b 追加，C01 挂载方案 B 裁定 2）：同一 keep-alive 口径（openTool('cli') 只切
  // .on，pane 内容保留——选中的会话与 PTY 链路跨 pane 切换不销毁）。无 demo 模式（固定装置的
  // c01-cli 载体不经本总线，见文件头）；产品面 = 项目级会话列表 + 选中后的 CLI 会话。
  const isCliRoute = props.route.name === 'tool' && props.route.tool === 'cli'
  const [cliVisited, setCliVisited] = useState(isCliRoute)
  if (isCliRoute && !cliVisited) setCliVisited(true)
  const cliMounted = cliVisited

  // 当前路由项目的旧数据层 Project（PTY 用）：只有 project/tool 路由带 projectId；离开后保持
  // sticky（App.tsx 的 l1Sticky 同款官方模式）——L2 会话路由不清终端的宿主项目，keep-alive 不破。
  const [projectSticky, setProjectSticky] = useState<Project | null>(null)
  const routeProjectId = props.route.name === 'project' || props.route.name === 'tool' ? props.route.projectId : null
  const projectDesired = routeProjectId ? (props.legacyProjects?.find((p) => p.projectId === routeProjectId) ?? null) : null
  if (projectDesired && projectDesired !== projectSticky) setProjectSticky(projectDesired)
  const project = projectDesired ?? projectSticky

  return (
    <>
      {termMounted && (
        <PanePortal paneId="pane-term">
          {/* key = 项目 id：切换项目的终端时重建标签机（迁移期口径：标签不跨项目保留，
              旧 TerminalPanel 也是每面板实例一份标签）。 */}
          <TerminalSurface
            key={props.demoTerminal !== undefined ? 'demo' : project?.projectId ?? 'none'}
            project={project}
            active={props.pane === 'term'}
            demo={props.demoTerminal}
          />
        </PanePortal>
      )}
      {filesMounted && (
        <PanePortal paneId="pane-files">
          {/* key = 项目 id：切换项目重建树（迁移期口径：文件树不跨项目保留）。 */}
          <FilesSurface
            key={props.demoFiles !== undefined ? 'demo' : project?.projectId ?? 'none'}
            project={project}
            demo={props.demoFiles}
          />
        </PanePortal>
      )}
      {gitMounted && (
        <PanePortal paneId="pane-git">
          {/* key = 项目 id：切换项目重建四视图数据（迁移期口径：git 状态不跨项目保留）。 */}
          <GitSurface
            key={props.demoGit !== undefined ? 'demo' : project?.projectId ?? 'none'}
            project={project}
            demo={props.demoGit}
            onGitSup={props.onGitSup}
            desiredView={props.gitViewHint ?? undefined}
          />
        </PanePortal>
      )}
      {boardMounted && (
        <PanePortal paneId="pane-board">
          {/* 看板的 owner/repo 来自 #ghRepo 输入（SSOT 行为），不随项目 key 重建；演示模式按路由直出。
              project（8b-4b③ P3-6）：产品面的 #ghRepo 缺省仓经 loadGithubBoardConfig(projectId) 回读
              （项目持久化的 owner/repo 种子）；输入本体不动（不受控、defaultValue 只在挂载时落）。 */}
          <BoardSurface project={project} demo={props.demoBoard} />
        </PanePortal>
      )}
      {statsMounted && (
        <PanePortal paneId="pane-stats">
          {/* key = 项目 id：切换项目重取 /stats（DEC-10：rpc path 随项目路径，迁移期不跨项目保留）。 */}
          <StatsSurface
            key={props.demoStats !== undefined ? 'demo' : project?.projectId ?? 'none'}
            projectPath={project?.fullPath ?? null}
            demo={props.demoStats}
            onStatsSup={props.onStatsSup}
          />
        </PanePortal>
      )}
      {cliMounted && (
        <PanePortal paneId="pane-cli">
          {/* key = 项目 id：切换项目重建会话列表（迁移期口径同五面：CLI 是项目级工具，会话列表
              不跨项目保留；选中态与 PTY 随 remount 归零，回到「不自动选会话」的列表态——裁定①）。
              产品面只传 project：会话由用户在面内挑选（裁定①「不替用户自动选会话」）。 */}
          <CliSurface
            key={project?.projectId ?? 'none'}
            project={project}
          />
        </PanePortal>
      )}
    </>
  )
}
