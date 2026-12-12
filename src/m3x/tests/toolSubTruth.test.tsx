// src/m3x/tests/toolSubTruth.test.tsx —— R-13①（2026-12-12）：L1 工具格副标题真值通道。
// 三件套：① fetchToolSubTruth 的逐段真值/兜底（api 全 mock，零网络）；② ProjectLayer 播种态
// 渲染 = sup-01 设计稿逐字字符串（parity「固定装置播种复现设计稿字面」的产品面等值证据）；
// ③ ProjectLayer 产品态（不播种）= 先「—」后真值（useToolSubTruth 按项目取数、失败兜底）。
import { render, waitFor, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { fetchToolSubTruth, useToolSubTruth } from '@/m3x/shell/useToolSubTruth'
import { FIXED_TOOLS, type ConstellationVM, type ToolSubTruth } from '@/m3x/viewmodels'
import { api } from '@/shared/api'

// ---------------- api mock（readApiJson 按真身语义：吃 Response 形状、解析 json 载荷） ----------------

vi.mock('@/shared/api', () => ({
  readApiJson: vi.fn(async (response: { json: () => Promise<unknown> }) => {
    const data = (await response.json()) as Record<string, unknown>
    if (data.success === false) throw new Error('request failed')
    return data
  }),
  api: {
    git: {
      status: vi.fn(),
      remoteStatus: vi.fn(),
    },
    githubIssues: {
      list: vi.fn(),
    },
  },
}))

const statusMock = api.git.status as unknown as ReturnType<typeof vi.fn>
const remoteMock = api.git.remoteStatus as unknown as ReturnType<typeof vi.fn>
const listMock = api.githubIssues.list as unknown as ReturnType<typeof vi.fn>

// 真值出口的消费前提：ConstellationVM.id = Project.projectId（toConstellationVM 同一映射），
// api.git.status / loadGithubBoardConfig 都吃这个 id——演示 VM 沿用 l1.test 的 dui。
const DUI: ConstellationVM = {
  id: 'dui',
  name: 'devanywhere-ui',
  accent: 0,
  x: 3,
  y: 10,
  w: 52,
  h: 64,
  sessions: [],
}

const noop = () => {}

const jsonOf = (payload: unknown) => ({ json: async () => payload })

// 播种真值 = sup-01 设计稿实测字面（L2320）还原的数据（DesignFixturePage / l1.test 同值）。
const SEED: ToolSubTruth = {
  filesChanged: 6,
  gitBranch: 'feat/terminal-v2',
  gitAheadBehind: '↑2↓1',
  boardOpen: 5,
  boardClosed: 3,
}

const boardStatus = (payload: Record<string, unknown>) => ({
  ok: true,
  json: async () => ({ success: true, ...payload }),
})

beforeEach(() => {
  statusMock.mockReset()
  remoteMock.mockReset()
  listMock.mockReset()
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
})

// ---------------- ① fetchToolSubTruth：逐段真值与兜底 ----------------

test('全段在手：status→files/git 分支名，remoteStatus→↑↓ 段，配置仓库→两列首页行数', async () => {
  statusMock.mockResolvedValue(
    jsonOf({ branch: 'feat/terminal-v2', modified: ['a', 'b'], added: ['c'], deleted: [], untracked: ['d', 'e', 'f'], staged: [] }),
  )
  remoteMock.mockResolvedValue(jsonOf({ hasUpstream: true, ahead: 2, behind: 1 }))
  window.localStorage.setItem('githubBoard:config:dui', JSON.stringify({ owner: 'acme', repo: 'demo' }))
  listMock.mockImplementation(async (params: { state: string }) =>
    boardStatus({ issues: Array.from({ length: params.state === 'open' ? 5 : 3 }, (_, i) => ({ number: i + 1 })), pagination: { page: 1, perPage: 30, hasMore: false } }),
  )

  await expect(fetchToolSubTruth('dui')).resolves.toStrictEqual(SEED)
  expect(listMock.mock.calls.map((c) => (c[0] as { state: string }).state)).toStrictEqual(['open', 'closed'])
  expect(listMock.mock.calls[0]![0]).toMatchObject({ owner: 'acme', repo: 'demo', page: 1, perPage: 30 })
})

test('项目非 git 仓库（200 内联 notGitRepository）：files / git 分支名缺位，其余段照常', async () => {
  statusMock.mockResolvedValue(jsonOf({ notGitRepository: true, error: 'not a git repository' }))
  remoteMock.mockResolvedValue(jsonOf({ error: 'no upstream' }))

  await expect(fetchToolSubTruth('dui')).resolves.toStrictEqual({ gitAheadBehind: '' })
  expect(listMock).not.toHaveBeenCalled()
})

test('无 upstream：gitAheadBehind = 空串（副标题只留分支名）；未配置看板仓库：不发 issues 请求', async () => {
  statusMock.mockResolvedValue(jsonOf({ branch: 'main', modified: ['x'] }))
  remoteMock.mockResolvedValue(jsonOf({ hasUpstream: false, ahead: 0, behind: 0 }))

  await expect(fetchToolSubTruth('dui')).resolves.toStrictEqual({ filesChanged: 1, gitBranch: 'main', gitAheadBehind: '' })
  expect(listMock).not.toHaveBeenCalled()
})

test('逐段兜底：status 拒绝 → files/分支名缺位；issues 列表拒绝 → board 缺位而 git 真值保留', async () => {
  statusMock.mockRejectedValue(new TypeError('network down'))
  remoteMock.mockResolvedValue(jsonOf({ hasUpstream: true, ahead: 1, behind: 0 }))
  window.localStorage.setItem('githubBoard:config:dui', JSON.stringify({ owner: 'acme', repo: 'demo' }))
  listMock.mockRejectedValue(new TypeError('rate limited'))

  await expect(fetchToolSubTruth('dui')).resolves.toStrictEqual({ gitAheadBehind: '↑1↓0' })
})

// ---------------- ② ProjectLayer 播种态：设计稿逐字字符串 ----------------

test('播种态（固定装置口径）：.tn-s = sup-01 L2320 设计稿逐字字符串，且零 api 调用（§3.3 对账不发请求）', () => {
  render(<ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={noop} onOpenTool={noop} toolSubTruth={SEED} />)
  const subs = [...document.querySelectorAll('#l1Tools .tn-s')].map((el) => el.textContent)
  expect(subs).toStrictEqual([
    'v2 · 2 个标签 · zsh/bash',
    '树 + 编辑器 · 6 个改动文件',
    '四视图 · feat/terminal-v2 ↑2↓1',
    'GitHub Issues · Open 5 · Closed 3',
    'bundled 插件节点',
  ])
  expect(statusMock).not.toHaveBeenCalled()
  expect(remoteMock).not.toHaveBeenCalled()
  expect(listMock).not.toHaveBeenCalled()
})

// ---------------- ③ ProjectLayer 产品态：先「—」后真值 ----------------

test('产品态（不播种）：真值未到 = 三段「—」；到货即换真数据；失败兜底不弹假数据', async () => {
  statusMock.mockResolvedValue(
    jsonOf({ branch: 'feat/terminal-v2', modified: ['a', 'b'], added: ['c'], deleted: [], untracked: ['d', 'e', 'f'], staged: [] }),
  )
  remoteMock.mockResolvedValue(jsonOf({ hasUpstream: true, ahead: 2, behind: 1 }))
  // 不配置看板仓库 → board 段缺位 → board「—」持续。

  render(<ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={noop} onOpenTool={noop} />)

  const subs = () => [...document.querySelectorAll('#l1Tools .tn-s')].map((el) => el.textContent)
  expect(subs()).toStrictEqual([
    'v2 · 2 个标签 · zsh/bash',
    '树 + 编辑器 · —',
    '四视图 · —',
    'GitHub Issues · —',
    'bundled 插件节点',
  ])

  await waitFor(() => {
    expect(subs()).toStrictEqual([
      'v2 · 2 个标签 · zsh/bash',
      '树 + 编辑器 · 6 个改动文件',
      '四视图 · feat/terminal-v2 ↑2↓1',
      'GitHub Issues · —',
      'bundled 插件节点',
    ])
  })
})

test('useToolSubTruth：播种态原样返回 seed 引用（身份稳定，渲染层 memo 不空转）', () => {
  let seen: ToolSubTruth | undefined
  const Probe = (): JSX.Element => {
    seen = useToolSubTruth('dui', SEED)
    return <div />
  }
  render(<Probe />)
  expect(seen).toBe(SEED)
  expect(statusMock).not.toHaveBeenCalled()
})
