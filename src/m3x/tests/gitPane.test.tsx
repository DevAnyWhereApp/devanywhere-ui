// src/m3x/tests/gitPane.test.tsx —— 第 6 期任务 4：Git 四视图表面（GitSurface）。
// 事实源 = SSOT design-X1-refine-412.html：
// - 演示数据常量（fixture/states.tsx 的 DEMO_GIT，与 VM 同构）逐字段比对 SSOT 字面
//   （更改 L1430-1435、历史 L1440-1442、分支 L1446-1451、worktree L1454-1456）；
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L1399-1466（.gitwrap 整段）逐字符相等
//   （初始态：changes 视图 .on、#commitBox.show、#branchMenu 收起、首条已暂存行 .sel）；
// - 四视图切换互斥 + #commitBox.show 仅 changes（switchGitView L2657-2661）；
// - AI 提交（mock api）首次接 generateCommitMessage：成功填 textarea + #btnCommit.disabled 解除，
//   失败路径返回 null 按钮不动（L2663-2668 语义 + controller :612-638）；
// - textarea input ↔ #btnCommit.disabled（L2669）+ 提交走 controller.commitChanges；
// - data-gop 全家族（L2677-2684）每键派发到假 controller 对应动作（确认类键走既有 modals 外壳）；
// - data-branch / data-act 分支菜单（L2671-2676：sel 迁移、#branchTxt、worktrees 跳视图、newbranch snack）；
// - .chg 单选（L2685-2687，跨视图全部 .chg）；.chg .st 四态徽章映射表（L547-551）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import { DEMO_GIT } from '@/m3x/fixture/demoGit'
import { FeedbackHost } from '@/m3x/overlays/feedback'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { GitMergeWorktreeDialog, GitRemoveWorktreeDialog } from '@/m3x/tools/git/dialogs'
import { GitSurface } from '@/m3x/tools/git/GitSurface'
import { STATUS_BADGE_CLASS } from '@/m3x/tools/git/statusBadge'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import type { Project, WorktreeInfo } from '@/shared/types'

// ToolPanes / fixture/states 静态引入 TerminalSurface/CliSurface → useShellRuntime →
// useShellTerminal → @xterm 全链；本文件不渲染终端/CLI 表面，惰性桩把 @xterm 的 jsdom canvas
// 探针 stderr 挡掉（filesPane.test 同款测试隔离口径；桩体不会被调用，仅断开模块图）。
vi.mock('@/modules/shell/hooks/useShellTerminal', () => ({
  useShellTerminal: () => ({ isInitialized: false, clearTerminalScreen() {}, disposeTerminal() {} }),
}))

// ---------------- 产品模式的注入桩 ----------------

// @/shared/api：AI 提交用例（mock api + 真实 controller）的取数层；generateCommitMessage /
// commit 是逐用例改写的 spy，其余只读端点回稳定载荷（controller 挂载 effect 会拉 status/branches/
// remote-status，worktrees controller 拉 worktrees.list）。
const { apiSpies, jsonResponse } = vi.hoisted(() => {
  const jsonResponse = (payload: unknown): Response =>
    new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  return {
    jsonResponse,
    apiSpies: {
      generateCommitMessage: vi.fn(),
      commit: vi.fn(),
    },
  }
})

const STATUS_PAYLOAD = {
  branch: 'feat/terminal-v2',
  hasCommits: true,
  staged: ['src/modules/terminal/TerminalPanel.tsx'],
  modified: ['src/modules/chat/composer/SteeredMessageCard.tsx'],
  added: ['src/modules/github-board/GithubBoardPanel.tsx'],
  untracked: ['scripts/e2e/machines.json'],
}

vi.mock('@/shared/api', () => ({
  api: {
    git: {
      status: async () => jsonResponse(STATUS_PAYLOAD),
      branches: async () =>
        jsonResponse({
          branches: ['feat/terminal-v2', 'main', 'feat/github-board'],
          localBranches: ['feat/terminal-v2', 'main', 'feat/github-board'],
          remoteBranches: ['origin/main', 'origin/feat/github-board'],
        }),
      remoteStatus: async () =>
        jsonResponse({ hasRemote: true, hasUpstream: true, branch: 'feat/terminal-v2', ahead: 2, behind: 1, isUpToDate: false }),
      generateCommitMessage: (...args: unknown[]) => apiSpies.generateCommitMessage(...args),
      commit: (...args: unknown[]) => apiSpies.commit(...args),
    },
    worktrees: {
      list: async () =>
        jsonResponse({
          success: true,
          data: {
            repositoryRoot: '/repo',
            baseBranch: 'main',
            worktrees: [
              {
                path: '/repo', branch: 'main', headSha: 'a3f21c7', isMain: true, isCurrent: false, isLocked: false,
                isDetached: false, changedFileCount: 0, ahead: 0, behind: 0, lastCommitSubject: null, lastCommitDate: null,
                linkedProjectId: null, linkedProjectArchived: false,
              },
              {
                path: '/repo/worktrees/feat-terminal-v2', branch: 'feat/terminal-v2', headSha: '8ce04d2', isMain: false,
                isCurrent: false, isLocked: false, isDetached: false, changedFileCount: 0, ahead: 2, behind: 1,
                lastCommitSubject: null, lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
              },
              {
                path: '/repo/worktrees/docs-site', branch: 'docs-site', headSha: '41c09ab', isMain: false,
                isCurrent: false, isLocked: true, isDetached: false, changedFileCount: 0, ahead: 0, behind: 0,
                lastCommitSubject: null, lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
              },
            ],
          },
        }),
    },
  },
}))

// 假 controller（Step 1 清单口径）：派发表用例整表换入真实 hook 的位置；real 模式放行真实现
// （AI 提交用例走真实 controller + mock api，验证 generateCommitMessage 首次接线的完整链路）。
const { ctrlMode, fake } = vi.hoisted(() => {
  const ctrlMode = { current: 'fake' as 'fake' | 'real' }
  const noop = () => {}
  const fake = {
    controller: null as Record<string, unknown> | null,
    worktrees: null as Record<string, unknown> | null,
    install(): void {
      const bool = async (): Promise<boolean> => true
      this.controller = {
        gitStatus: {
          branch: 'feat/terminal-v2', hasCommits: true,
          staged: ['src/modules/terminal/TerminalPanel.tsx'],
          modified: ['src/modules/chat/composer/SteeredMessageCard.tsx'],
          added: ['src/modules/github-board/GithubBoardPanel.tsx'],
          untracked: ['scripts/e2e/machines.json'],
        },
        gitDiff: {},
        isLoading: false,
        isLoadingCommits: false,
        currentBranch: 'feat/terminal-v2',
        branches: ['feat/terminal-v2', 'main', 'feat/github-board'],
        localBranches: ['feat/terminal-v2', 'main', 'feat/github-board'],
        remoteBranches: ['origin/main', 'origin/feat/github-board'],
        recentCommits: [],
        commitDiffs: {},
        remoteStatus: { hasRemote: true, hasUpstream: true, ahead: 2, behind: 1, isUpToDate: false },
        isCreatingBranch: false,
        isFetching: false,
        isPulling: false,
        isPushing: false,
        isPublishing: false,
        isCreatingInitialCommit: false,
        isInitializingRepository: false,
        operationError: null,
        clearOperationError: vi.fn(noop),
        refreshAll: vi.fn(noop),
        switchBranch: vi.fn(bool),
        createBranch: vi.fn(bool),
        deleteBranch: vi.fn(bool),
        handleFetch: vi.fn(async () => {}),
        handlePull: vi.fn(async () => {}),
        handlePush: vi.fn(async () => {}),
        handlePublish: vi.fn(async () => {}),
        discardChanges: vi.fn(async () => {}),
        deleteUntrackedFile: vi.fn(async () => {}),
        stageFiles: vi.fn(bool),
        unstageFiles: vi.fn(bool),
        fetchCommitDiff: vi.fn(async () => {}),
        generateCommitMessage: vi.fn(async (): Promise<string | null> => null),
        commitChanges: vi.fn(bool),
        createInitialCommit: vi.fn(async (): Promise<boolean> => true),
        initRepository: vi.fn(async (): Promise<boolean> => true),
        openFile: vi.fn(async () => {}),
      }
      this.worktrees = {
        worktreeData: {
          repositoryRoot: '/repo',
          baseBranch: 'main',
          worktrees: [
            {
              path: '/repo', branch: 'main', headSha: 'a3f21c7', isMain: true, isCurrent: false, isLocked: false,
              isDetached: false, changedFileCount: 0, ahead: 0, behind: 0, lastCommitSubject: null,
              lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
            },
            {
              path: '/repo/worktrees/feat-terminal-v2', branch: 'feat/terminal-v2', headSha: '8ce04d2', isMain: false,
              isCurrent: false, isLocked: false, isDetached: false, changedFileCount: 0, ahead: 2, behind: 1,
              lastCommitSubject: null, lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
            },
            {
              path: '/repo/worktrees/docs-site', branch: 'docs-site', headSha: '41c09ab', isMain: false,
              isCurrent: false, isLocked: true, isDetached: false, changedFileCount: 0, ahead: 0, behind: 0,
              lastCommitSubject: null, lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
            },
          ],
        },
        isLoading: false,
        isCreatingWorktree: false,
        busyWorktreePath: null,
        actionError: null,
        clearActionError: vi.fn(noop),
        refreshWorktrees: vi.fn(async () => {}),
        createWorktree: vi.fn(bool),
        openWorktree: vi.fn(bool),
        mergeWorktree: vi.fn(bool),
        removeWorktree: vi.fn(bool),
      }
    },
  }
  return { ctrlMode, fake }
})

vi.mock('@/modules/git-panel/hooks/useGitPanelController', async () => {
  const actual = await import('@/modules/git-panel/hooks/useGitPanelController')
  return {
    useGitPanelController: ((args: Parameters<typeof actual.useGitPanelController>[0]) =>
      ctrlMode.current === 'fake'
        ? (fake.controller as unknown as ReturnType<typeof actual.useGitPanelController>)
        : actual.useGitPanelController(args)) as typeof actual.useGitPanelController,
  }
})

vi.mock('@/modules/git-panel/hooks/useWorktreesController', async () => {
  const actual = await import('@/modules/git-panel/hooks/useWorktreesController')
  return {
    useWorktreesController: ((args: Parameters<typeof actual.useWorktreesController>[0]) =>
      ctrlMode.current === 'fake'
        ? (fake.worktrees as unknown as ReturnType<typeof actual.useWorktreesController>)
        : actual.useWorktreesController(args)) as typeof actual.useWorktreesController,
  }
})

const LEGACY_PROJECT: Project = { projectId: 'dui', displayName: 'devanywhere-ui', fullPath: '/repo' }

// C20 评审 P1 跟进：GitMergeWorktreeDialog / GitRemoveWorktreeDialog 直接组件契约的夹具。
// shape 与 fake.worktrees.worktreeData.worktrees 的行同构（WorktreeInfo）。
const noop = (): void => {}
const WT: WorktreeInfo = {
  path: '/repo/worktrees/feat-terminal-v2', branch: 'feat/terminal-v2', headSha: '8ce04d2', isMain: false,
  isCurrent: false, isLocked: false, isDetached: false, changedFileCount: 0, ahead: 2, behind: 1,
  lastCommitSubject: null, lastCommitDate: null, linkedProjectId: null, linkedProjectArchived: false,
}
/** 两弹窗经组件内 CanvasHost（PanePortal）落 #canvas 层，直接渲染时同形提供宿主。 */
const renderInCanvas = (ui: React.ReactElement): ReturnType<typeof render> =>
  render(<div id="canvas">{ui}</div>)
const lastActionBtn = (): HTMLButtonElement =>
  [...document.querySelectorAll('#dlgMergeWorktree .dlg-actions button, #dlgRemoveWorktree .dlg-actions button')]
    .at(-1)! as HTMLButtonElement

/** 产品模式挂载（假 controller 模式：先整表换入）。 */
const renderProduct = (): void => {
  fake.install()
  ctrlMode.current = 'fake'
  // 外层 #canvas：C20 施工批起 Git 面弹窗经组件内 CanvasHost（PanePortal）落 #canvas 层
  // （dialogs.tsx 头注「容器与落位」——与设计稿/固定装置的 dialog-layer 同位），测试挂载树
  // 同形提供宿主。
  render(
    <div id="canvas">
      <div id="paneGitHost">
        <GitSurface project={LEGACY_PROJECT} />
      </div>
      {/* 8b-4b② snackbar 面的产品反馈断言宿主（#snackbar.show） */}
      <FeedbackHost />
    </div>,
  )
}

/** AI 提交用例：真实 controller + mock api。 */
const renderProductReal = (): void => {
  fake.install()
  ctrlMode.current = 'real'
  // 外层 #canvas：同 renderProduct（C20 弹窗的 CanvasHost 宿主）。
  render(
    <div id="canvas">
      <div id="paneGitHost">
        <GitSurface project={LEGACY_PROJECT} />
      </div>
      {/* 8b-4b② snackbar 面的产品反馈断言宿主（#snackbar.show） */}
      <FeedbackHost />
    </div>,
  )
}

const viewButton = (name: string) =>
  [...document.querySelectorAll('#gviews button')].find((b) => b.getAttribute('data-gview') === name)! as HTMLElement
const gview = (name: string) => document.getElementById(`gview-${name}`)! as HTMLElement
const chgRow = (key: string) =>
  [...document.querySelectorAll('.chg')].find((el) => el.getAttribute('data-chg') === key || el.textContent!.includes(key))! as HTMLElement

// ---------------- 演示数据常量：与 VM 同构的字面量逐字段比对 ----------------

test('DEMO_GIT = SSOT 字面量（更改 L1430-1435 / 历史 L1440-1442 / 分支 L1446-1451 / worktree L1454-1456 逐字段）', () => {
  expect(DEMO_GIT.branch).toBe('feat/terminal-v2')
  expect(DEMO_GIT.aheadBehind).toBe('↑2↓1')
  expect(DEMO_GIT.remoteName).toBe('origin')
  // 更改：已暂存 1（TerminalPanel.tsx M +38 −6）+ 更改 3（A / M / U 未跟踪）
  expect(DEMO_GIT.staged).toStrictEqual([
    { path: 'src/modules/terminal/TerminalPanel.tsx', status: 'M', nums: '+38 −6' },
  ])
  expect(DEMO_GIT.changes).toStrictEqual([
    { path: 'src/modules/github-board/GithubBoardPanel.tsx', status: 'A' },
    { path: 'src/modules/chat/composer/SteeredMessageCard.tsx', status: 'M' },
    { path: 'scripts/e2e/machines.json', status: 'U', nums: '未跟踪' },
  ])
  // 历史：三提交各带相对时间
  expect(DEMO_GIT.commits).toStrictEqual([
    { hash: 'a3f21c7', message: 'fix: 流式渲染抖动（块级缓存）', date: '刚刚' },
    { hash: '8ce04d2', message: 'chore: 升级 Vite 依赖', date: '昨天' },
    { hash: '41c09ab', message: 'feat: GitHub Issues 看板 Phase 1', date: '3 天前' },
  ])
  // 分支：本地 3（当前 ↑2↓1 / main 落后 2 / github-board）+ 远程 2
  expect(
    DEMO_GIT.localBranches,
  ).toStrictEqual(
    [
    { name: 'feat/terminal-v2', current: true, mark: '当前 · ↑2↓1', deletable: true, menuSub: '↑2↓1 origin' },
    { name: 'main', mark: '落后 2', switchable: true },
    { name: 'feat/github-board', switchable: true },
  ],
  )
  expect(DEMO_GIT.remoteBranches).toStrictEqual(['origin/main', 'origin/feat/github-board'])
  // worktree：main 主工作树/当前、feat-terminal-v2 可合并可移除、docs-site 锁定（打开 + 合并禁用）
  expect(
    DEMO_GIT.worktrees,
  ).toStrictEqual(
    [
    { key: 'main', icon: 'i-folder', name: 'main', path: '…/devanywhere-ui', main: true, current: true },
    { key: 'feat-terminal-v2', icon: 'i-branch', name: 'feat/terminal-v2', path: '…/worktrees/feat-terminal-v2', current: true, canMerge: true, canRemove: true },
    { key: 'docs-site', icon: 'i-lock', name: 'docs-site', path: '…/worktrees/docs-site', locked: true, canOpen: true, canMerge: true, mergeDisabled: true },
  ],
  )
})

// ---------------- 演示模式：DOM 与 SSOT L1399-1466（.gitwrap 手抄）逐字符相等 ----------------

test('演示模式 DOM 与 SSOT L1399-1466（.gitwrap 手抄）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(GitSurface, { demo: DEMO_GIT }))
  expect(
    html,
  ).toBe(
    '<div class="gitwrap">'
    // ---- .git-bar（L1400-1423）----
    + '<div class="git-bar">'
    + '<div class="anchor">'
    + '<button class="branch-chip" id="branchChip" aria-expanded="false" title="当前分支 feat/terminal-v2"><svg class="ic"><use href="#i-branch"></use></svg><span id="branchTxt">feat/terminal-v2</span><span class="mono t-label-s" style="color:var(--on-surface-var)">↑2↓1</span><svg class="ic s14"><use href="#i-down"></use></svg></button>'
    + '<div class="menu" id="branchMenu" style="min-width:260px;top:calc(100% + 8px)">'
    + '<button class="mi sel" data-branch="feat/terminal-v2"><svg class="ic"><use href="#i-branch"></use></svg><span class="mi-t">feat/terminal-v2<span class="mi-sub">↑2↓1 origin</span></span><svg class="ic ck"><use href="#i-check"></use></svg></button>'
    + '<button class="mi" data-branch="main"><svg class="ic"><use href="#i-branch"></use></svg><span class="mi-t">main<svg class="ic ck"><use href="#i-check"></use></svg></span></button>'
    + '<button class="mi" data-branch="feat/github-board"><svg class="ic"><use href="#i-branch"></use></svg><span class="mi-t">feat/github-board<svg class="ic ck"><use href="#i-check"></use></svg></span></button>'
    + '<div class="menu-sep"></div>'
    + '<button class="mi" data-act="newbranch"><svg class="ic"><use href="#i-add"></use></svg><span class="mi-t">新建分支…</span></button>'
    + '<button class="mi" data-act="worktrees"><svg class="ic"><use href="#i-tree"></use></svg><span class="mi-t">打开工作树视图</span></button>'
    + '</div>'
    + '</div>'
    + '<button class="gbtn" data-gop="fetch" title="从远程获取" aria-label="从远程获取"><svg class="ic s18"><use href="#i-fetch"></use></svg></button>'
    + '<button class="gbtn" data-gop="pull" title="拉取" aria-label="拉取"><svg class="ic s18"><use href="#i-pull"></use></svg></button>'
    + '<button class="gbtn" data-gop="push" title="推送" aria-label="推送"><svg class="ic s18"><use href="#i-push"></use></svg></button>'
    + '<button class="gbtn" data-gop="publish" title="发布分支" aria-label="发布分支"><svg class="ic s18"><use href="#i-upload"></use></svg></button>'
    + '<button class="gbtn" data-gop="refresh" title="刷新" aria-label="刷新"><svg class="ic s18"><use href="#i-refresh"></use></svg></button>'
    + '<div class="bgroup" id="gviews" role="group" aria-label="Git 视图">'
    + '<button class="on" data-gview="changes">更改</button>'
    + '<button data-gview="history">提交</button>'
    + '<button data-gview="branches">分支</button>'
    + '<button data-gview="worktrees">工作树</button>'
    + '</div>'
    + '</div>'
    // ---- .git-main（L1424-1466）----
    + '<div class="git-main">'
    + '<div class="git-scroll" id="gview-changes">'
    + '<div style="display:flex;align-items:center;justify-content:space-between">'
    + '<div class="sec-label" style="padding-top:0">已暂存 · 1 个文件</div>'
    + '<button class="btn btn-text sm" style="height:28px" data-gop="unstage">全部取消暂存</button>'
    + '</div>'
    + '<button class="chg sel" data-chg="" title="src/modules/terminal/TerminalPanel.tsx"><span class="st m">M</span><span class="nm">src/modules/terminal/TerminalPanel.tsx</span><span class="nums">+38 −6</span></button>'
    + '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px">'
    + '<div class="sec-label" style="padding-top:0">更改 · 3 个文件</div>'
    + '<button class="btn btn-text sm" style="height:28px" data-gop="stage">全部暂存</button>'
    + '</div>'
    + '<button class="chg" data-chg="" title="src/modules/github-board/GithubBoardPanel.tsx"><span class="st a">A</span><span class="nm">src/modules/github-board/GithubBoardPanel.tsx</span></button>'
    + '<button class="chg" data-chg="" title="src/modules/chat/composer/SteeredMessageCard.tsx"><span class="st m">M</span><span class="nm">src/modules/chat/composer/SteeredMessageCard.tsx</span></button>'
    + '<button class="chg" data-chg="" title="scripts/e2e/machines.json"><span class="st u">U</span><span class="nm">scripts/e2e/machines.json</span><span class="nums">未跟踪</span></button>'
    + '</div>'
    + '<div class="git-scroll" id="gview-history" style="display:none">'
    + '<div class="commit-row"><span class="graph"><span class="gl"></span><span class="gd"></span></span><span class="hash">a3f21c7</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">fix: 流式渲染抖动（块级缓存）</span><span class="nums" style="margin-left:auto;font-family:var(--font-mono);font-size:12px;color:var(--on-surface-var)">刚刚</span></div>'
    + '<div class="commit-row"><span class="graph"><span class="gl"></span><span class="gd"></span></span><span class="hash">8ce04d2</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">chore: 升级 Vite 依赖</span><span class="nums" style="margin-left:auto;font-family:var(--font-mono);font-size:12px;color:var(--on-surface-var)">昨天</span></div>'
    + '<div class="commit-row"><span class="graph"><span class="gl"></span><span class="gd"></span></span><span class="hash">41c09ab</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">feat: GitHub Issues 看板 Phase 1</span><span class="nums" style="margin-left:auto;font-family:var(--font-mono);font-size:12px;color:var(--on-surface-var)">3 天前</span></div>'
    + '</div>'
    + '<div class="git-scroll" id="gview-branches" style="display:none">'
    + '<div class="sec-label" style="padding-top:0">本地</div>'
    + '<div class="chg"><span class="st a">✓</span><span class="nm">feat/terminal-v2</span><span class="nums">当前 · ↑2↓1</span><span class="wt-acts"><button class="icon-btn small" data-gop="branchdel" title="删除分支" aria-label="删除分支"><svg class="ic s16"><use href="#i-delete"></use></svg></button></span></div>'
    + '<div class="chg"><span class="st u">·</span><span class="nm">main</span><span class="nums">落后 2</span><button class="btn btn-text sm" style="height:26px;margin-left:auto" data-gop="checkout">切换</button></div>'
    + '<div class="chg"><span class="st u">·</span><span class="nm">feat/github-board</span><button class="btn btn-text sm" style="height:26px;margin-left:auto" data-gop="checkout">切换</button></div>'
    + '<div class="sec-label">远程 · origin</div>'
    + '<div class="chg"><span class="st u">·</span><span class="nm">origin/main</span></div>'
    + '<div class="chg"><span class="st u">·</span><span class="nm">origin/feat/github-board</span></div>'
    + '</div>'
    + '<div class="git-scroll" id="gview-worktrees" style="display:none">'
    + '<div class="wt-row"><span class="ic-l"><svg class="ic s18"><use href="#i-folder"></use></svg></span><span style="flex:1;min-width:0"><span class="wt-name">main</span><span class="wt-path" style="display:block">…/devanywhere-ui</span></span><span class="wt-badge main">主工作树</span><span class="wt-badge">当前</span></div>'
    + '<div class="wt-row"><span class="ic-l"><svg class="ic s18"><use href="#i-branch"></use></svg></span><span style="flex:1;min-width:0"><span class="wt-name">feat/terminal-v2</span><span class="wt-path" style="display:block">…/worktrees/feat-terminal-v2</span></span><span class="wt-badge">当前</span><span class="wt-acts"><button class="btn btn-text sm" style="height:28px" data-gop="merge">合并</button><button class="icon-btn small" data-gop="wtdel" title="移除" aria-label="移除"><svg class="ic s16"><use href="#i-delete"></use></svg></button></span></div>'
    + '<div class="wt-row"><span class="ic-l"><svg class="ic s18"><use href="#i-lock"></use></svg></span><span style="flex:1;min-width:0"><span class="wt-name">docs-site</span><span class="wt-path" style="display:block">…/worktrees/docs-site</span></span><span class="wt-badge lock">已锁定</span><span class="wt-acts"><button class="btn btn-text sm" style="height:28px" data-gop="wtopen">打开</button><button class="btn btn-text sm" style="height:28px;opacity:.45" data-gop="merge">合并</button></span></div>'
    + '<button class="btn btn-tonal sm" id="btnWtNew" style="margin-top:8px"><svg class="ic s16"><use href="#i-add"></use></svg>新建 worktree</button>'
    + '</div>'
    + '<div class="commit-box show" id="commitBox">'
    + '<textarea placeholder="提交信息（Ctrl+Enter 提交）" name="commitMsg" aria-label="提交信息"></textarea>'
    + '<div class="commit-foot">'
    + '<span class="cnt2">已选择 4 个文件</span>'
    + '<button class="ai-commit" id="aiCommit"><svg class="ic s16"><use href="#i-sparkles"></use></svg>AI 生成提交信息</button>'
    + '<button class="btn btn-filled sm" id="btnCommit" disabled=""><svg class="ic s16"><use href="#i-commit"></use></svg>提交</button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>',
  )
})

// ---------------- s09 切片锚点：bgroup :active 动画与 commit-box 开合由切片承担（无 JS） ----------------

test('s09-git.css：bgroup :active flex-grow（L537-539）与 commit-box 开合（L554-555）由切片承担', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s09-git.css'), 'utf8')
  expect(css.includes('.bgroup button:active{flex-grow:1.35}'), ':active flex-grow 动画在切片，无 JS 参与').toBeTruthy()
  expect(css.includes('.commit-box{flex:none;border-top:1px solid var(--outline-var);padding:10px 12px;display:none;flex-direction:column;gap:8px}')).toBeTruthy()
  expect(css.includes('.commit-box.show{display:flex}')).toBeTruthy()
  // .chg .st 四态徽章（L547-551）：M/A/D/U → m/a/d/u
  expect(css.includes('.chg .st.m{'), 'm 徽章规则在场').toBeTruthy()
  expect(css.includes('.chg .st.a{'), 'a 徽章规则在场').toBeTruthy()
  expect(css.includes('.chg .st.d{'), 'd 徽章规则在场').toBeTruthy()
  expect(css.includes('.chg .st.u{'), 'u 徽章规则在场').toBeTruthy()
})

// ---------------- .chg .st 徽章映射表（产品模式 status → class） ----------------

test('STATUS_BADGE_CLASS：M/A/D/U → m/a/d/u（映射表进测试，L547-551）', () => {
  expect(STATUS_BADGE_CLASS).toStrictEqual({ M: 'm', A: 'a', D: 'd', U: 'u' })
})

// W2 相位漂移防复发（批 4 评审 P2-1 的防回归钉）：JSX 内插处必须单串模板字面量——
// `远程 · ${remoteName}` 编译为单一文本节点，与设计侧 ghRender 的字符串拼接逐字同形；
// 若退回「静态文案 + {内插}」会拆成两个文本节点（W2 样式指纹按文本节点相位取值，有翻滚风险）。
test('分支视图 sec-label「远程 · origin」是单一文本节点（W2 内插合一钉）', () => {
  render(<GitSurface demo={DEMO_GIT} />)
  fireEvent.click(viewButton('branches'))
  const label = [...document.querySelectorAll('#gview-branches .sec-label')]
    .find((el) => el.textContent!.startsWith('远程'))!
  expect(label.textContent).toBe('远程 · origin')
  expect(label.childNodes.length, '内插合一 = 单一文本节点（P2-1 防复发）').toBe(1)
  expect(label.childNodes[0]!.nodeType).toBe(3)
})

// ---------------- 交互：四视图切换互斥 + commit-box 仅 changes（switchGitView L2657-2661） ----------------

test('四视图切换互斥：bgroup .on 独占、四 gview 显隐、#commitBox.show 仅 changes', () => {
  render(<GitSurface demo={DEMO_GIT} />)
  const commitBox = document.getElementById('commitBox')!
  // 初始 = changes
  expect(viewButton('changes').classList.contains('on')).toBe(true)
  expect(gview('changes').style.display).toBe('')
  expect(gview('history').style.display).toBe('none')
  expect(commitBox.classList.contains('show')).toBe(true)
  // history：on 迁移 + 显隐翻转 + commitBox 收起（switchGitView 后激活视图带内联 display:block）
  fireEvent.click(viewButton('history'))
  expect(viewButton('changes').classList.contains('on')).toBe(false)
  expect(viewButton('history').classList.contains('on')).toBe(true)
  expect(gview('changes').style.display).toBe('none')
  expect(gview('history').style.display, '激活视图内联 display:block（SSOT L2659）').toBe('block')
  expect(commitBox.classList.contains('show'), 'commit-box 仅 changes 视图显示').toBe(false)
  // branches / worktrees 同语义
  fireEvent.click(viewButton('branches'))
  expect(gview('branches').style.display).toBe('block')
  expect(gview('history').style.display).toBe('none')
  expect(commitBox.classList.contains('show')).toBe(false)
  fireEvent.click(viewButton('worktrees'))
  expect(gview('worktrees').style.display).toBe('block')
  expect(gview('branches').style.display).toBe('none')
  // 回 changes：commit-box 回来（回到初始标记形态，无内联 display）
  fireEvent.click(viewButton('changes'))
  expect(gview('changes').style.display).toBe('')
  expect(commitBox.classList.contains('show')).toBe(true)
})

// ---------------- 交互：分支菜单 data-branch / data-act（L2671-2676） ----------------

test('分支菜单：chip 开合、data-branch 切换（sel 迁移 + #branchTxt + snack）、data-act worktrees 跳视图、newbranch snack', () => {
  const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
  render(<GitSurface demo={DEMO_GIT} />)
  const chip = document.getElementById('branchChip')!
  const menu = document.getElementById('branchMenu')!
  // 初始收起
  expect(menu.classList.contains('open')).toBe(false)
  expect(chip.getAttribute('aria-expanded')).toBe('false')
  // 点 chip → .open + aria-expanded
  fireEvent.click(chip)
  expect(menu.classList.contains('open')).toBe(true)
  expect(chip.getAttribute('aria-expanded')).toBe('true')
  // data-branch=main：sel 迁移 + #branchTxt 更新 + snack 原文 + 菜单收起
  const mainItem = menu.querySelector('[data-branch="main"]')! as HTMLElement
  fireEvent.click(mainItem)
  expect(menu.classList.contains('open'), 'L2672：选择后菜单收起').toBe(false)
  expect(mainItem.classList.contains('sel')).toBe(true)
  expect(menu.querySelector('[data-branch="feat/terminal-v2"]')!.classList.contains('sel')).toBe(false)
  expect(document.getElementById('branchTxt')!.textContent).toBe('main')
  expect(
    infoSpy.mock.calls.some((call) => String(call[0]).includes('已切换分支：main')),
    'SSOT L2673 的 snack 文案走 console.info（snackbar 本体随第 7 期 7.5 并轨）',
  ).toBeTruthy()
  // data-act=worktrees：跳工作树视图（L2674）
  fireEvent.click(chip)
  fireEvent.click(menu.querySelector('[data-act="worktrees"]')! as HTMLElement)
  expect(viewButton('worktrees').classList.contains('on')).toBe(true)
  expect(gview('worktrees').style.display).toBe('block')
  expect(document.getElementById('commitBox')!.classList.contains('show')).toBe(false)
  // data-act=newbranch：snack 原文（L2675）
  fireEvent.click(chip)
  fireEvent.click(menu.querySelector('[data-act="newbranch"]')! as HTMLElement)
  expect(infoSpy.mock.calls.some((call) => String(call[0]).includes('新建分支…'))).toBeTruthy()
})

// ---------------- 交互：.chg 单选（L2685-2687，跨视图全部 .chg） ----------------

test('.chg 单选：点击迁移 .sel（changes 行与分支行同一互斥语义）', () => {
  render(<GitSurface demo={DEMO_GIT} />)
  // 初始：SSOT L1430 首条已暂存行 .sel
  expect(chgRow('src/modules/terminal/TerminalPanel.tsx').classList.contains('sel')).toBe(true)
  // 点更改区第二行 → sel 迁移
  fireEvent.click(chgRow('src/modules/github-board/GithubBoardPanel.tsx'))
  expect(chgRow('src/modules/terminal/TerminalPanel.tsx').classList.contains('sel')).toBe(false)
  expect(chgRow('src/modules/github-board/GithubBoardPanel.tsx').classList.contains('sel')).toBe(true)
  // 分支视图的 .chg 行同一互斥（SSOT 把 #pane-git 全部 .chg 绑进同一段单选）
  fireEvent.click(viewButton('branches'))
  fireEvent.click(chgRow('main'))
  expect(chgRow('main').classList.contains('sel')).toBe(true)
  expect(chgRow('src/modules/github-board/GithubBoardPanel.tsx').classList.contains('sel')).toBe(false)
})

// ---------------- 产品模式：AI 提交首次接 generateCommitMessage（真实 controller + mock api） ----------------

test('AI 提交（mock api）成功：generateCommitMessage 填 textarea + #btnCommit.disabled 解除', async () => {
  renderProductReal()
  const message = 'fix: 流式渲染抖动（settled/pending 块级缓存）'
  apiSpies.generateCommitMessage.mockResolvedValueOnce(jsonResponse({ message }))
  // controller 首拉完成后再点（等待真实数据层就位）
  await waitFor(() => expect(document.getElementById('branchTxt')!.textContent).toBe('feat/terminal-v2'))
  const textarea = document.querySelector('#commitBox textarea')! as HTMLTextAreaElement
  const btnCommit = document.getElementById('btnCommit')! as HTMLButtonElement
  expect(textarea.value, '初始为空').toBe('')
  expect(btnCommit.disabled, '空信息时提交钮禁用').toBe(true)
  fireEvent.click(document.getElementById('aiCommit')!)
  await waitFor(() => expect(btnCommit.disabled, '填入信息后 disabled 解除').toBe(false))
  expect(textarea.value, 'AI 信息填入 textarea').toBe(message)
  // 首次接 UI：generateCommitMessage 收到全部更改文件（api 形参 = projectId, files, provider）。
  expect(apiSpies.generateCommitMessage.mock.calls[0]?.[1]).toStrictEqual([
    'src/modules/terminal/TerminalPanel.tsx',
    'src/modules/chat/composer/SteeredMessageCard.tsx',
    'src/modules/github-board/GithubBoardPanel.tsx',
    'scripts/e2e/machines.json',
  ])
})

test('AI 提交失败路径：generateCommitMessage 返回 null → textarea 与按钮不动', async () => {
  renderProductReal()
  apiSpies.generateCommitMessage.mockResolvedValueOnce(jsonResponse({ error: '生成失败' }))
  await waitFor(() => expect(document.getElementById('branchTxt')!.textContent).toBe('feat/terminal-v2'))
  const textarea = document.querySelector('#commitBox textarea')! as HTMLTextAreaElement
  const btnCommit = document.getElementById('btnCommit')! as HTMLButtonElement
  fireEvent.click(document.getElementById('aiCommit')!)
  await act(async () => {
    await Promise.resolve()
  })
  expect(textarea.value, '失败路径不填 textarea').toBe('')
  expect(btnCommit.disabled, '失败路径按钮状态不动').toBe(true)
})

test('textarea input ↔ #btnCommit.disabled；提交走 controller.commitChanges（mock api）', async () => {
  renderProductReal()
  await waitFor(() => expect(document.getElementById('branchTxt')!.textContent).toBe('feat/terminal-v2'))
  apiSpies.commit.mockResolvedValueOnce(jsonResponse({ success: true }))
  const textarea = document.querySelector('#commitBox textarea')! as HTMLTextAreaElement
  const btnCommit = document.getElementById('btnCommit')! as HTMLButtonElement
  expect(btnCommit.disabled).toBe(true)
  fireEvent.change(textarea, { target: { value: 'fix: 测试提交' } })
  expect(btnCommit.disabled, '有信息即可提交').toBe(false)
  fireEvent.change(textarea, { target: { value: '   ' } })
  expect(btnCommit.disabled, '纯空白等同空（trim 口径）').toBe(true)
  fireEvent.change(textarea, { target: { value: 'fix: 测试提交' } })
  fireEvent.click(btnCommit)
  await waitFor(() => expect(apiSpies.commit.mock.calls.length > 0, '提交请求已发出').toBeTruthy())
  expect(apiSpies.commit.mock.calls[0]?.slice(1)).toStrictEqual([
    'fix: 测试提交',
    [
      'src/modules/terminal/TerminalPanel.tsx',
      'src/modules/chat/composer/SteeredMessageCard.tsx',
      'src/modules/github-board/GithubBoardPanel.tsx',
      'scripts/e2e/machines.json',
    ],
  ])
})

// ---------------- 产品模式：data-gop 全家族派发（假 controller） ----------------

test('data-gop 直接键派发：fetch/pull/push/publish/refresh/stage/unstage → 假 controller 对应动作', () => {
  renderProduct()
  const c = fake.controller!
  const clickGop = (key: string) => {
    const btn = [...document.querySelectorAll('#paneGitHost [data-gop]')].find((b) => b.getAttribute('data-gop') === key)! as HTMLElement
    fireEvent.click(btn)
  }
  clickGop('fetch')
  expect(c.handleFetch).toHaveBeenCalledTimes(1)
  clickGop('pull')
  expect(c.handlePull).toHaveBeenCalledTimes(1)
  clickGop('push')
  expect(c.handlePush).toHaveBeenCalledTimes(1)
  clickGop('publish')
  expect(c.handlePublish).toHaveBeenCalledTimes(1)
  clickGop('refresh')
  expect(c.refreshAll).toHaveBeenCalledTimes(1)
  // stage/unstage：全量口径（未暂存 3 → stage；已暂存 1 → unstage）
  clickGop('stage')
  expect(c.stageFiles).toHaveBeenCalledWith([
    'src/modules/chat/composer/SteeredMessageCard.tsx',
    'src/modules/github-board/GithubBoardPanel.tsx',
    'scripts/e2e/machines.json',
  ])
  clickGop('unstage')
  expect(c.unstageFiles).toHaveBeenCalledWith(['src/modules/terminal/TerminalPanel.tsx'])
})

// ---------------- 8b-4b②：产品动作反馈走统一 snackbar ----------------

test('8b-4b② snackbar 面：controller.operationError 变化 → snackbar 可见反馈；提交成功 →「已提交」+ 清 textarea；切换失败 →「分支切换失败」', async () => {
  // 树用工厂每次新建：rerender 传同一元素引用会触发 React bail out（不重渲 → hook 不重跑 →
  // effect 依赖不重估 → snack 永不发）。12-12 行窗口鉴别实验：隔离单跑第一段 className =
  // 'snackbar'（snack 未呈现），全文件串跑又被前用例「已提交」残留（模块级 store 2600ms 只摘
  // .show 不清文本，feedback.test 隔离先例 = 不信任跨用例 store 状态）遮成假过——两处一并修：
  // rerender 传新元素 + waitFor 文本判别（effect 不发则超时败，比假绿诚实）。
  const productTreeOf = (): JSX.Element => (
    <div id="canvas">
      <div id="paneGitHost">
        <GitSurface project={LEGACY_PROJECT} />
      </div>
      <FeedbackHost />
    </div>
  )
  // operationError：挂载后模拟 controller 置错误 + 重渲染（hook 的 setState 等价驱动）→ effect 看到
  // 非空且异于上次值 → snack 一次
  fake.install()
  const h = render(productTreeOf())
  ;(fake.controller as { operationError: string | null }).operationError = 'Push failed'
  h.rerender(productTreeOf())
  await waitFor(() => expect(document.getElementById('snackText')!.textContent).toBe('Git 操作失败：Push failed'))
  expect(document.getElementById('snackbar')!.className, '操作失败反馈呈现').toBe('snackbar show')

  // 提交成功：填 textarea → 点提交 → snack「已提交」+ textarea 清空。mock 必须放在
  // renderProduct() 之后——它内部第一行就是 fake.install()，先设的 mock 会被整表抹掉
  // （第二段原写法靠「默认值恰好同为 true」侥幸过，第三段则是真败）。
  cleanup()
  renderProduct()
  const c = fake.controller as unknown as { commitChanges: (m: string, f: string[]) => Promise<boolean> }
  c.commitChanges = vi.fn(async () => true)
  const textarea = document.querySelector('#commitBox textarea')! as HTMLTextAreaElement
  fireEvent.change(textarea, { target: { value: 'fix: 测试提交' } })
  fireEvent.click(document.getElementById('btnCommit')!)
  await waitFor(() => expect(document.getElementById('snackText')!.textContent).toBe('已提交'))
  expect(textarea.value, '成功后 textarea 清空（既有语义）').toBe('')

  // 切换失败：switchBranch 返回 false → snack（switchBranch 不走 operationError 通道）
  cleanup()
  renderProduct()
  const c2 = fake.controller as unknown as { switchBranch: (n: string) => Promise<boolean> }
  c2.switchBranch = vi.fn(async () => false)
  fireEvent.click(viewButton('branches'))
  fireEvent.click(chgRow('main').querySelector('[data-gop="checkout"]')! as HTMLElement)
  await waitFor(() => expect(document.getElementById('snackText')!.textContent).toBe('分支切换失败：main'))
})

test('data-gop checkout / branchdel：切换直接调 switchBranch；删除走既有确认弹窗（DEC-13）后 deleteBranch', async () => {
  renderProduct()
  const c = fake.controller!
  fireEvent.click(viewButton('branches'))
  // checkout：main 行的「切换」钮
  const mainRow = chgRow('main')
  fireEvent.click(mainRow.querySelector('[data-gop="checkout"]')! as HTMLElement)
  expect(c.switchBranch).toHaveBeenCalledWith('main')
  // branchdel：icon-btn → GitConfirmDialog（C20 .dlg 外观，sup-01 Git 变体契约）→ 确认 → deleteBranch
  const delBtn = document.querySelector('[data-gop="branchdel"]')! as HTMLElement
  fireEvent.click(delBtn)
  const confirmBtn = await waitFor(() => {
    // DOM 契约锚点：#dlgConfirm .sup-c20-git 内的 h3#confirmTitle 与 btn-err#confirmDelete
    // （sup-01 L3845-3849 逐字）。
    const variant = document.querySelector('#dlgConfirm .sup-c20-git')
    expect(variant, '确认弹窗出现（.dlg.sup.sup-c20-git 变体）').toBeTruthy()
    expect(variant!.querySelector('#confirmTitle'), 'h3#confirmTitle 在 Git 变体内').toBeTruthy()
    const btn = variant!.querySelector('#confirmDelete') as HTMLButtonElement | null
    expect(btn, 'btn-err#confirmDelete 在 Git 变体内').toBeTruthy()
    return btn!
  })
  fireEvent.click(confirmBtn)
  await waitFor(() => expect(c.deleteBranch).toHaveBeenCalled())
  expect(c.deleteBranch).toHaveBeenCalledWith('feat/terminal-v2', false)
})

test('data-gop merge / wtdel / wtopen：合并与移除走既有 modals 后调假 controller；打开直接调', async () => {
  renderProduct()
  const wt = fake.worktrees!
  fireEvent.click(viewButton('worktrees'))
  const findGopIn = (rowKey: string, gop: string) => {
    const row = [...document.querySelectorAll('.wt-row')].find((r) => r.textContent!.includes(rowKey))!
    return row.querySelector(`[data-gop="${gop}"]`)! as HTMLElement
  }
  // wtopen：docs-site 行「打开」→ openWorktree(真实 path)
  fireEvent.click(findGopIn('docs-site', 'wtopen'))
  expect(wt.openWorktree).toHaveBeenCalledWith('/repo/worktrees/docs-site')
  // merge：feat-terminal-v2 行「合并」→ MergeWorktreeModal → 提交 → mergeWorktree(path, options)
  fireEvent.click(findGopIn('feat/terminal-v2', 'merge'))
  const mergeBtn = await waitFor(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      /git:merge\.squashAndMerge|压缩并合并/.test(b.textContent ?? ''))
    expect(btn, '合并弹窗出现（MergeWorktreeModal）').toBeTruthy()
    return btn! as HTMLElement
  })
  await act(async () => {
    fireEvent.click(mergeBtn)
  })
  await waitFor(() => expect(wt.mergeWorktree).toHaveBeenCalled())
  const mergeMock = wt.mergeWorktree as unknown as { mock: { calls: unknown[][] } }
  const mergeArgs = mergeMock.mock.calls[0] as unknown[]
  expect(mergeArgs[0]).toBe('/repo/worktrees/feat-terminal-v2')
  const options = mergeArgs[1] as { squash: boolean; message: string; removeAfterMerge: boolean }
  expect(typeof options.message).toBe('string')
  expect(options.message.length > 0, '提交信息非空（弹窗默认信息）').toBeTruthy()
  expect(options.squash).toBe(true)
  // wtdel：feat-terminal-v2 行「移除」→ RemoveWorktreeModal → 提交 → removeWorktree(path, options)
  fireEvent.click(findGopIn('feat/terminal-v2', 'wtdel'))
  const removeBtn = await waitFor(() => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      /git:remove\.remove|移除$/.test((b.textContent ?? '').trim()))
    expect(btn, '移除弹窗出现（RemoveWorktreeModal）').toBeTruthy()
    return btn! as HTMLElement
  })
  await act(async () => {
    fireEvent.click(removeBtn)
  })
  await waitFor(() => expect(wt.removeWorktree).toHaveBeenCalled())
  const removeMock = wt.removeWorktree as unknown as { mock: { calls: unknown[][] } }
  const removeArgs = removeMock.mock.calls[0] as unknown[]
  expect(removeArgs[0]).toBe('/repo/worktrees/feat-terminal-v2')
  expect(removeArgs[1]).toStrictEqual({ force: false, deleteBranch: true })
})

// ---------------- 产品模式：data-branch / data-act（假 controller） ----------------

test('data-branch（产品模式）：switchBranch 派发 + #branchTxt 更新；newbranch/#btnWtNew 走 C20 .dlg 弹窗', async () => {
  renderProduct()
  const c = fake.controller!
  const wt = fake.worktrees!
  const chip = document.getElementById('branchChip')!
  fireEvent.click(chip)
  fireEvent.click(document.querySelector('#branchMenu [data-branch="main"]')! as HTMLElement)
  expect(c.switchBranch).toHaveBeenCalledWith('main')
  expect(document.getElementById('branchTxt')!.textContent, '分支名乐观更新（SSOT L2673 语义）').toBe('main')
  // data-act=newbranch（产品）：GitNewBranchDialog（C20 .dlg 外观，sup-01 #dlgNewBranch 契约）
  // → 填分支名 → 创建 → createBranch
  fireEvent.click(chip)
  fireEvent.click(document.querySelector('#branchMenu [data-act="newbranch"]')! as HTMLElement)
  const nameInput = await waitFor(() => {
    // DOM 契约锚点：#dlgNewBranch 内的 .tfield#nbName 与 btn-filled#nbCreate（sup-01 L3852-3864）。
    const layer = document.querySelector('#dlgNewBranch')
    expect(layer, '新建分支弹窗出现（#dlgNewBranch）').toBeTruthy()
    const input = layer!.querySelector('#nbName') as HTMLInputElement | null
    expect(input, '.tfield#nbName 在 #dlgNewBranch 内').toBeTruthy()
    return input!
  })
  fireEvent.change(nameInput, { target: { value: 'feat/next' } })
  const createBtn = document.querySelector('#dlgNewBranch #nbCreate')! as HTMLElement
  fireEvent.click(createBtn)
  await waitFor(() => expect(c.createBranch).toHaveBeenCalled())
  expect(c.createBranch).toHaveBeenCalledWith('feat/next')
  // #btnWtNew：WorktreeDialog（第 7 期 #dlgWorktree 的 SSOT 直录外观，C20 施工批起由 GitSurface
  // 复用——NewWorktreeModal 退役）→ 填分支名 → 创建 → createWorktree
  fireEvent.click(document.getElementById('btnWtNew')!)
  const wtInput = await waitFor(() => {
    const input = document.querySelector('#dlgWorktree input[name="wtBranch"]') as HTMLInputElement | null
    expect(input, '新建 worktree 弹窗出现（#dlgWorktree）').toBeTruthy()
    return input!
  })
  fireEvent.change(wtInput, { target: { value: 'feat/wt-next' } })
  const wtBtn = document.querySelector('#dlgWorktree .dlg-actions .btn-filled')! as HTMLElement
  fireEvent.click(wtBtn)
  await waitFor(() => expect(wt.createWorktree).toHaveBeenCalled())
})

// ---------------- GitMergeWorktreeDialog / GitRemoveWorktreeDialog：直接组件契约 ----------------
// C20 评审 P1 跟进（2026-12-10）：两件为「产品侧扩展、同族外观」（DEV-041，裁定 7），此前
// 仅产品 click-through（上面 data-gop merge/wtdel 用例）覆盖派发，DOM 合成 / 信息派生 /
// 开关门禁无契约钉。以下按 dialogs.test 的 WorktreeDialog 四例样式补齐。

test('GitMergeWorktreeDialog：#dlgMergeWorktree DOM 契约（alertdialog 族 role、rulechip branch→base + ahead、两开关缺省 on、默认信息派生、动作条）', () => {
  renderInCanvas(
    <GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging={false} onClose={noop} onMerge={async () => true} />,
  )
  const layer = document.getElementById('dlgMergeWorktree')!
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.getAttribute('role')).toBe('dialog')
  expect(dlg.getAttribute('aria-label')).toBe('合并工作树')
  expect(dlg.querySelector('h3')!.textContent).toBe('合并工作树')
  // branch → base 概要行（rulechip ×2 + 真实 ahead）
  const chips = [...dlg.querySelectorAll('.rulechip')]
  expect(chips.map((c) => c.textContent)).toStrictEqual(['feat/terminal-v2', 'main'])
  expect(dlg.textContent).toContain('2 个提交')
  expect(dlg.textContent).toContain('将全部 2 个提交合并为 main 上的单个提交')
  // 两开关（squash / removeAfterMerge）缺省 on
  const switches = [...dlg.querySelectorAll('[role="switch"]')] as HTMLElement[]
  expect(switches.map((s) => s.getAttribute('aria-label'))).toStrictEqual(['压缩提交', '合并后清理'])
  expect(switches.every((s) => s.getAttribute('aria-checked') === 'true'), '两开关缺省 on').toBe(true)
  // 默认信息 = squash 案的派生（旧模态 defaultMessage 同值；分支名是数据）
  const msg = dlg.querySelector<HTMLTextAreaElement>('#merge-worktree-message')!
  expect(msg.value).toBe(`压缩合并分支 'feat/terminal-v2'`)
  // 动作条：取消（data-dlg-close）+ 合并
  const actions = dlg.querySelector('.dlg-actions')!
  expect(actions.querySelector('[data-dlg-close]')!.textContent).toBe('取消')
  expect(lastActionBtn().textContent).toBe('压缩并合并')
  expect(lastActionBtn().className).toContain('btn-filled')
})

test('GitMergeWorktreeDialog：squash 切换换默认信息、用户编辑不被覆盖（DEC-13 messageEdited 同语义）', () => {
  renderInCanvas(
    <GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging={false} onClose={noop} onMerge={async () => true} />,
  )
  const msg = () => document.querySelector<HTMLTextAreaElement>('#merge-worktree-message')!
  const squashSw = () => document.querySelector('#dlgMergeWorktree [aria-label="压缩提交"]')! as HTMLElement
  // squash off → 默认信息切非 squash 文案
  fireEvent.click(squashSw())
  expect(msg().value).toBe(`合并分支 'feat/terminal-v2'`)
  expect(lastActionBtn().textContent, '按钮文案随 squash').toBe('合并')
  // 用户编辑后切 squash → 编辑保持（不被默认覆盖）
  fireEvent.change(msg(), { target: { value: '自定义信息' } })
  fireEvent.click(squashSw())
  expect(msg().value).toBe('自定义信息')
  expect(lastActionBtn().textContent).toBe('压缩并合并')
})

test('GitMergeWorktreeDialog：合并 → onMerge(path, {squash, message, removeAfterMerge})、成功 onClose；isMerging 禁用 + 文案；空信息禁用', async () => {
  const onMerge = vi.fn(async () => true)
  const onClose = vi.fn()
  const h = renderInCanvas(
    <GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging={false} onClose={onClose} onMerge={onMerge} />,
  )
  fireEvent.click(lastActionBtn())
  expect(onMerge.mock.calls[0]).toStrictEqual([
    '/repo/worktrees/feat-terminal-v2',
    { squash: true, message: `压缩合并分支 'feat/terminal-v2'`, removeAfterMerge: true },
  ])
  await act(async () => {})
  expect(onClose.mock.calls.length, '成功 → 关闭（旧模态同语义）').toBe(1)
  // 空信息（纯空白 trim 口径）：按钮禁用
  fireEvent.change(document.querySelector('#merge-worktree-message')!, { target: { value: '   ' } })
  expect(lastActionBtn().disabled, '空信息禁用').toBe(true)
  // isMerging：禁用 + 进行中文案
  h.rerender(<div id="canvas"><GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging onClose={onClose} onMerge={onMerge} /></div>)
  expect(lastActionBtn().disabled, 'isMerging 禁用').toBe(true)
  expect(lastActionBtn().textContent).toBe('正在合并...')
})

test('GitMergeWorktreeDialog：换目标 worktree 复位字段（旧模态 messageWorktreeRef 效应同语义）；worktree=null 不渲染', () => {
  const WT2: WorktreeInfo = { ...WT, path: '/repo/worktrees/docs-site', branch: 'docs-site', ahead: 3 }
  const h = renderInCanvas(
    <GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging={false} onClose={noop} onMerge={async () => true} />,
  )
  // 用户改掉默认态：squash off + 自定义信息
  fireEvent.click(document.querySelector('#dlgMergeWorktree [aria-label="压缩提交"]')!)
  fireEvent.change(document.querySelector('#merge-worktree-message')!, { target: { value: '自定义信息' } })
  // 换目标 → 全字段回默认
  h.rerender(<div id="canvas"><GitMergeWorktreeDialog worktree={WT2} baseBranch="main" isMerging={false} onClose={noop} onMerge={async () => true} /></div>)
  expect(document.querySelector<HTMLTextAreaElement>('#merge-worktree-message')!.value).toBe(`压缩合并分支 'docs-site'`)
  expect(document.querySelector('#dlgMergeWorktree [aria-label="压缩提交"]')!.getAttribute('aria-checked')).toBe('true')
  expect(document.querySelector('#dlgMergeWorktree [aria-label="合并后清理"]')!.getAttribute('aria-checked')).toBe('true')
  // 关闭形态：worktree=null → 壳不存在
  h.rerender(<div id="canvas"><GitMergeWorktreeDialog worktree={null} baseBranch="main" isMerging={false} onClose={noop} onMerge={async () => true} /></div>)
  expect(document.getElementById('dlgMergeWorktree')).toBeNull()
})

test('GitRemoveWorktreeDialog：#dlgRemoveWorktree DOM 契约（role=alertdialog、正文分支名、非脏无警告无 force、btn-err 移除可用）', () => {
  renderInCanvas(<GitRemoveWorktreeDialog worktree={WT} isRemoving={false} onClose={noop} onRemove={async () => true} />)
  const dlg = document.querySelector('#dlgRemoveWorktree .dlg')!
  expect(dlg.getAttribute('role')).toBe('alertdialog')
  expect(dlg.getAttribute('aria-label')).toBe('移除工作树')
  expect(dlg.querySelector('h3')!.textContent).toBe('移除工作树')
  expect(dlg.querySelector('.dlg-body')!.textContent)
    .toBe('移除 feat/terminal-v2 的工作树？其文件夹将被删除，关联的项目将被归档——聊天会话仍可恢复。')
  // 非脏：无警告行、无 force 开关、移除可用
  expect(dlg.textContent).not.toContain('未提交的更改')
  const switches = [...dlg.querySelectorAll('[role="switch"]')] as HTMLElement[]
  expect(switches.map((s) => s.getAttribute('aria-label'))).toStrictEqual(['同时删除分支'])
  expect(lastActionBtn().className).toContain('btn-err')
  expect(lastActionBtn().textContent).toBe('移除')
  expect(lastActionBtn().disabled).toBe(false)
})

test('GitRemoveWorktreeDialog：脏工作树——警告行 + force 开关；未勾 force 禁用、勾选解除、options.force=true', () => {
  const DIRTY: WorktreeInfo = { ...WT, changedFileCount: 3 }
  const onRemove = vi.fn(async () => true)
  renderInCanvas(<GitRemoveWorktreeDialog worktree={DIRTY} isRemoving={false} onClose={noop} onRemove={onRemove} />)
  const dlg = document.querySelector('#dlgRemoveWorktree .dlg')!
  expect(dlg.textContent).toContain('此工作树有 3 处未提交的更改将丢失。')
  const switches = [...dlg.querySelectorAll('[role="switch"]')] as HTMLElement[]
  expect(switches.map((s) => s.getAttribute('aria-label'))).toStrictEqual(['同时删除分支', '放弃未提交的更改'])
  expect(lastActionBtn().disabled, 'isDirty && !force → 禁用').toBe(true)
  fireEvent.click(switches[1]!)
  expect(lastActionBtn().disabled, '勾 force 后解除禁用').toBe(false)
  fireEvent.click(lastActionBtn())
  expect(onRemove.mock.calls[0]).toStrictEqual([
    '/repo/worktrees/feat-terminal-v2',
    { force: true, deleteBranch: true },
  ])
})

test('GitRemoveWorktreeDialog：移除 → onRemove(path, {force, deleteBranch})、成功 onClose；isRemoving 禁用 + 文案', async () => {
  const onRemove = vi.fn(async () => true)
  const onClose = vi.fn()
  const h = renderInCanvas(<GitRemoveWorktreeDialog worktree={WT} isRemoving={false} onClose={onClose} onRemove={onRemove} />)
  fireEvent.click(lastActionBtn())
  expect(onRemove.mock.calls[0]).toStrictEqual([
    '/repo/worktrees/feat-terminal-v2',
    { force: false, deleteBranch: true },
  ])
  await act(async () => {})
  expect(onClose.mock.calls.length, '成功 → 关闭（旧模态同语义）').toBe(1)
  h.rerender(<div id="canvas"><GitRemoveWorktreeDialog worktree={WT} isRemoving onClose={onClose} onRemove={onRemove} /></div>)
  expect(lastActionBtn().disabled, 'isRemoving 禁用').toBe(true)
  expect(lastActionBtn().textContent).toBe('正在移除...')
})

test('GitRemoveWorktreeDialog：换目标复位开关；branch=null（分离头）不给「同时删除分支」；worktree=null 不渲染', () => {
  const h = renderInCanvas(<GitRemoveWorktreeDialog worktree={WT} isRemoving={false} onClose={noop} onRemove={async () => true} />)
  // 关掉「同时删除分支」后换目标 → 回默认 on
  fireEvent.click(document.querySelector('#dlgRemoveWorktree [aria-label="同时删除分支"]')!)
  h.rerender(<div id="canvas"><GitRemoveWorktreeDialog worktree={{ ...WT, path: '/repo/worktrees/w2', branch: 'w2' }} isRemoving={false} onClose={noop} onRemove={async () => true} /></div>)
  expect(document.querySelector('#dlgRemoveWorktree [aria-label="同时删除分支"]')!.getAttribute('aria-checked')).toBe('true')
  // 分离头（branch=null）：正文用「分离头指针」、不给删除分支开关
  h.rerender(<div id="canvas"><GitRemoveWorktreeDialog worktree={{ ...WT, path: '/repo/worktrees/det', branch: null }} isRemoving={false} onClose={noop} onRemove={async () => true} /></div>)
  const dlg = document.querySelector('#dlgRemoveWorktree .dlg')!
  expect(dlg.querySelector('.dlg-body')!.textContent).toContain('移除 分离头指针 的工作树')
  expect(dlg.querySelector('[aria-label="同时删除分支"]')).toBeNull()
  h.rerender(<div id="canvas"><GitRemoveWorktreeDialog worktree={null} isRemoving={false} onClose={noop} onRemove={async () => true} /></div>)
  expect(document.getElementById('dlgRemoveWorktree')).toBeNull()
})

test('GitMergeWorktreeDialog / GitRemoveWorktreeDialog：Esc（DialogLayer capture）与 data-dlg-close 都触发 onClose（dialogs.test CLOSE_CASES 同语义）', () => {
  const pressKey = (target: Element, init: KeyboardEventInit) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
  }
  // merge：Esc + data-dlg-close
  const mergeClose = vi.fn()
  renderInCanvas(<GitMergeWorktreeDialog worktree={WT} baseBranch="main" isMerging={false} onClose={mergeClose} onMerge={async () => true} />)
  pressKey(document.body, { key: 'Escape' })
  expect(mergeClose.mock.calls.length, 'Esc → onClose').toBe(1)
  fireEvent.click(document.querySelector('#dlgMergeWorktree [data-dlg-close]')!)
  expect(mergeClose.mock.calls.length, 'data-dlg-close → onClose').toBe(2)
  // remove：Esc + data-dlg-close
  const removeClose = vi.fn()
  renderInCanvas(<GitRemoveWorktreeDialog worktree={WT} isRemoving={false} onClose={removeClose} onRemove={async () => true} />)
  pressKey(document.body, { key: 'Escape' })
  expect(removeClose.mock.calls.length, 'Esc → onClose').toBe(1)
  fireEvent.click(document.querySelector('#dlgRemoveWorktree [data-dlg-close]')!)
  expect(removeClose.mock.calls.length, 'data-dlg-close → onClose').toBe(2)
})

// ---------------- 产品模式数据映射：status → .chg .st 徽章 + 分支/worktree 行 ----------------

test('产品模式：status 字段映射 .chg .st 徽章（M/A/D/U），worktree 行从 WorktreeInfo 派生', async () => {
  renderProduct()
  // changes 视图：staged 1 + 未暂存 3，徽章按 FILE_STATUS_GROUPS 映射
  await waitFor(() => expect(document.querySelectorAll('#gview-changes .chg').length).toBe(4))
  const stOf = (path: string) =>
    (chgRow(path).querySelector('.st') as HTMLElement).className.replace('st', '').trim()
  expect(stOf('src/modules/terminal/TerminalPanel.tsx')).toBe('m')
  expect(stOf('src/modules/chat/composer/SteeredMessageCard.tsx')).toBe('m')
  expect(stOf('src/modules/github-board/GithubBoardPanel.tsx')).toBe('a')
  expect(stOf('scripts/e2e/machines.json')).toBe('u')
  // worktrees 视图：main 无动作钮；feat-terminal-v2 合并+移除；docs-site 打开+合并禁用（锁定）
  fireEvent.click(viewButton('worktrees'))
  const rowActs = (rowKey: string) => {
    const row = [...document.querySelectorAll('.wt-row')].find((r) => r.textContent!.includes(rowKey))!
    return {
      open: row.querySelector('[data-gop="wtopen"]') !== null,
      merge: row.querySelector('[data-gop="merge"]') as HTMLButtonElement | null,
      remove: row.querySelector('[data-gop="wtdel"]') !== null,
    }
  }
  const main = rowActs('main')
  expect(main.open, '非当前工作树给「打开」（既有 WorktreesView 语义）').toBe(true)
  expect(main.merge, '主工作树不给合并').toBeNull()
  expect(main.remove, '主工作树不给移除').toBe(false)
  const feat = rowActs('feat/terminal-v2')
  expect(feat.open, '非当前工作树给「打开」').toBe(true)
  expect(feat.merge!.style.opacity, '可合并工作树无禁用态（SSOT opacity 内联只在锁定行）').toBe('')
  expect(feat.remove).toBe(true)
  const docs = rowActs('docs-site')
  expect(docs.merge!.style.opacity, '锁定工作树合并禁用态 = opacity:.45（SSOT L1456 原样，无 disabled 属性）').toBe('0.45')
  expect(docs.remove, '锁定工作树不给移除').toBe(false)
  // 分支视图：当前分支 ✓ + branchdel；其余行切换钮
  fireEvent.click(viewButton('branches'))
  const featRow = chgRow('feat/terminal-v2')
  expect((featRow.querySelector('.st') as HTMLElement).textContent).toBe('✓')
  expect(featRow.querySelector('[data-gop="branchdel"]')).toBeTruthy()
  const mainRow = chgRow('main')
  expect((mainRow.querySelector('.st') as HTMLElement).textContent).toBe('·')
  expect(mainRow.querySelector('[data-gop="checkout"]')).toBeTruthy()
})

// ---------------- ToolPanes 挂载冒烟（git 路由 + demoGit → #pane-git 有内容） ----------------

test('ToolPanes：git 路由 + demoGit → .gitwrap 挂进 #pane-git（PanePortal，不改六 pane 骨架）', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"></div>'
  render(
    <>
      <ImmersiveLayer pane="git" projName="devanywhere-ui" nodeName="修复 Chat 流式 Markdown 抖动" />
      <ToolPanes
        route={{ name: 'tool', projectId: 'dui', tool: 'git' }}
        pane="git"
        projects={[]}
        demoGit={DEMO_GIT}
      />
    </>,
  )
  expect(document.querySelector('#pane-git .gitwrap'), 'GitSurface 经 PanePortal 挂进 #pane-git').toBeTruthy()
  expect(document.querySelector('#pane-git #gviews'), '四视图按钮组在 pane 里').toBeTruthy()
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  ctrlMode.current = 'fake'
  vi.restoreAllMocks()
})
