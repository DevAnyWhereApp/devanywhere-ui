// src/m3x/shell/useToolSubTruth.ts —— L1 工具格副标题的真值通道（R-13① 2026-12-12）。
// c27 先例（lane6-report-8b4a）：产品面自取真实出口；固定装置经 seed prop 播种设计稿字面数据；
// 拿不到的位 = ToolSubTruth 字段缺位 → 副标题后缀位「—」（规则五②不显示假数据）。
// 三个真值出口全部是 src/modules / src/shared 的既有导出（规则五⑥，零逻辑层改动）：
//   files = api.git.status + getChangedFileCount（@/modules/git-panel/utils/gitPanelUtils——
//           GitSurface changes 计数同源出口）；
//   git   = api.git.status.branch + api.git.remoteStatus（aheadBehind 拼「↑a↓b」，GitSurface
//           aheadBehindOf 同式：hasUpstream 才出段）；
//   board = loadGithubBoardConfig（@/modules/github-board/githubBoardStorage，localStorage 按
//           projectId 存 owner/repo）+ api.githubIssues.list 首页行数——行数口径与 BoardSurface
//           列头 #cntOpen/#cntClosed 的「 · ${issues.length}」同值（useGithubIssuesColumns
//           PER_PAGE=30 同值；该常量未导出，此处同值 + 注释锚定）。
// 播种态（seed 在场，固定装置 / 对账）零取数——计划 §3.3「固定装置不发任何网络请求」；
// 产品入口（App 不传 seed）在 ProjectLayer 挂载后按项目取一次，任一段失败只缺该段（其余真值照常）。
import { useEffect, useState } from 'react'

import { api, readApiJson } from '@/shared/api'
import { getChangedFileCount } from '@/modules/git-panel/utils/gitPanelUtils'
import { loadGithubBoardConfig } from '@/modules/github-board/githubBoardStorage'
import type { GitRemoteStatus, GitStatusResponse, GithubIssuesPage } from '@/shared/types'
import type { ToolSubTruth } from '@/m3x/viewmodels'

// useGithubIssuesColumns 的 PER_PAGE 同值（模块内常量未导出）：副标题计数 = 首页已载行数，
// 与看板列头显示口径一致（超过一页的余量两处都不计）。
const BOARD_PER_PAGE = 30

/**
 * 按项目取三段真值；逐段独立兜底——某段失败 / 缺出口只让该段缺位（→「—」），不拖垮其余段。
 * 全异步段都落定后一次性 resolve；调用方（hook）负责丢弃过期结果（切换项目时的 stale 守卫）。
 * 不抛错：所有失败路径都在段内消化（「—」兜底本身就是这些路径的产品语义）。
 */
export async function fetchToolSubTruth(projectId: string, signal?: AbortSignal): Promise<ToolSubTruth> {
  const truth: ToolSubTruth = {}

  // files + git 分支名：一次 git status（GitStatusResponse 的 error/notGitRepository 是 200 内联
  // 字段——useGitPanelController 同款判读；非 git 仓库 = 两段都缺位）。
  try {
    const response = await api.git.status(projectId, { signal })
    const status = (await response.json()) as GitStatusResponse
    if (!status.error && !status.notGitRepository) {
      truth.filesChanged = getChangedFileCount(status)
      truth.gitBranch = status.branch ?? null
    }
  } catch {
    // 请求失败 / abort：files 与 git 分支名缺位 →「—」。
  }

  // git ahead/behind：hasUpstream 才出「↑a↓b」段；无 upstream = 空串（副标题只留分支名，真值仍在）。
  try {
    const response = await api.git.remoteStatus(projectId)
    const remote = (await response.json()) as GitRemoteStatus
    truth.gitAheadBehind = !remote.error && remote.hasUpstream
      ? `↑${remote.ahead ?? 0}↓${remote.behind ?? 0}`
      : ''
  } catch {
    truth.gitAheadBehind = ''
  }

  // board 计数：项目配置了看板仓库才取（localStorage 读，无网络）；两列任一失败则该段整体缺位
  // （句式需要成对的 Open/Closed）。
  const config = loadGithubBoardConfig(projectId)
  if (config) {
    let open: number | undefined
    let closed: number | undefined
    try {
      const page = await readApiJson<GithubIssuesPage & { success: true }>(
        await api.githubIssues.list({ owner: config.owner, repo: config.repo, state: 'open', page: 1, perPage: BOARD_PER_PAGE }),
      )
      open = page.issues.length
    } catch {
      // open 列失败：保持 undefined。
    }
    try {
      const page = await readApiJson<GithubIssuesPage & { success: true }>(
        await api.githubIssues.list({ owner: config.owner, repo: config.repo, state: 'closed', page: 1, perPage: BOARD_PER_PAGE }),
      )
      closed = page.issues.length
    } catch {
      // closed 列失败：保持 undefined。
    }
    if (open !== undefined && closed !== undefined) {
      truth.boardOpen = open
      truth.boardClosed = closed
    }
  }

  return truth
}

/**
 * L1 工具格的真值 hook：播种态原样返回 seed（零取数，身份 = 传入引用）；产品态在项目变化时取一次
 * 真值（stale 守卫丢弃过期回包；status 段带 abort，卸载即断）。返回 undefined = 尚未取得（副标题
 * 「—」），拿到后逐段就位。jsdom / 无 fetch 的环境（任务级测试）保持 undefined 且不发请求——
 * ProjectLayer 的字节级对账测试必须显式播种，产品树不受影响。
 */
export function useToolSubTruth(projectId: string, seed?: ToolSubTruth): ToolSubTruth | undefined {
  const [truth, setTruth] = useState<ToolSubTruth | undefined>(undefined)
  useEffect(() => {
    if (seed !== undefined) return
    if (typeof globalThis.fetch !== 'function') return
    const ctrl = new AbortController()
    let stale = false
    void fetchToolSubTruth(projectId, ctrl.signal).then(
      (next) => {
        if (!stale) setTruth(next)
      },
      () => {
        // fetchToolSubTruth 不抛错，此处防御外部（fetch 缺失代理等）意外：保持「—」。
      },
    )
    return () => {
      stale = true
      ctrl.abort()
    }
  }, [projectId, seed])
  return seed ?? truth
}
