// src/m3x/fixture/demoGit.ts —— Git 四视图的演示数据常量（X1-412 第 6 期任务 4）。
// SSOT design-X1-refine-412.html 字面量（更改 L1430-1435 / 历史 L1440-1442 / 分支 L1446-1451 /
// worktree L1454-1456），声明成与 GitSurface 的视图模型（DemoGit）同构的常量；gitPane.test 逐字段
// 比对。独立模块的原因：fast-refresh 的 only-export-components 规则让 states.tsx 只能导组件
// （fixture/stress.ts 先例同款拆分）；GitState（states.tsx）与测试从这里取同一份常量。
import type { DemoGit } from '@/m3x/tools/git/GitSurface'

// 逐字要点：+38 −6 的 − 是 U+2212、「未跟踪」nums、worktree 的 …/ 缩写路径、docs-site 行
// 「打开」不禁用而「合并」带 opacity:.45 禁用态（SSOT L1456 原样）。
export const DEMO_GIT: DemoGit = {
  branch: 'feat/terminal-v2',
  aheadBehind: '↑2↓1',
  remoteName: 'origin',
  staged: [{ path: 'src/modules/terminal/TerminalPanel.tsx', status: 'M', nums: '+38 −6' }],
  changes: [
    { path: 'src/modules/github-board/GithubBoardPanel.tsx', status: 'A' },
    { path: 'src/modules/chat/composer/SteeredMessageCard.tsx', status: 'M' },
    { path: 'scripts/e2e/machines.json', status: 'U', nums: '未跟踪' },
  ],
  commits: [
    { hash: 'a3f21c7', message: 'fix: 流式渲染抖动（块级缓存）', date: '刚刚' },
    { hash: '8ce04d2', message: 'chore: 升级 Vite 依赖', date: '昨天' },
    { hash: '41c09ab', message: 'feat: GitHub Issues 看板 Phase 1', date: '3 天前' },
  ],
  localBranches: [
    { name: 'feat/terminal-v2', current: true, mark: '当前 · ↑2↓1', deletable: true, menuSub: '↑2↓1 origin' },
    { name: 'main', mark: '落后 2', switchable: true },
    { name: 'feat/github-board', switchable: true },
  ],
  remoteBranches: ['origin/main', 'origin/feat/github-board'],
  worktrees: [
    { key: 'main', icon: 'i-folder', name: 'main', path: '…/devanywhere-ui', main: true, current: true },
    { key: 'feat-terminal-v2', icon: 'i-branch', name: 'feat/terminal-v2', path: '…/worktrees/feat-terminal-v2', current: true, canMerge: true, canRemove: true },
    { key: 'docs-site', icon: 'i-lock', name: 'docs-site', path: '…/worktrees/docs-site', locked: true, canOpen: true, canMerge: true, mergeDisabled: true },
  ],
}
