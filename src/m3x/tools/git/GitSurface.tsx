// src/m3x/tools/git/GitSurface.tsx —— Git 四视图表面（X1-412 第 6 期任务 4）。
// DOM = SSOT design-X1-refine-412.html L1398-1467 的 React 化：.gitwrap > .git-bar（.anchor 的
// #branchChip/#branchMenu、5 个 .gbtn[data-gop]、.bgroup#gviews 四键 connected button group）+
// .git-main（四个 .git-scroll#gview-* + .commit-box#commitBox）。ID/class 名逐字符对照（DOM 契约
// §4.2），组件零样式规则（样式全部来自生成的切片 s09-git.css；bgroup 的 :active flex-grow 动画
// L537-539 同样在切片，无 JS 参与）。
//
// 行为 = SSOT L2656-2686：switchGitView（L2657-2661：bgroup .on 互斥、四视图显隐、#commitBox.show
// 仅 changes；产品视图状态另接 desiredView prop——8b-4b③ 起 nav 的 openTool 第三参一次性 history
// hint 经 ToolPanes 透传，⌘K 提交行的 switchGitView('history') 语义直达，见 GitProductSurface）；
// #aiCommit（L2663-2668：演示 = L2665 固定文案 + L2667 snack 原文；产品 = 首次接真实
// generateCommitMessage，useGitPanelController.ts:612-638，失败路径返回 null 时按钮不动）；textarea
// input ↔ #btnCommit.disabled（L2669）；提交（L2670）；分支菜单（L2671-2676：sel 迁移 + #branchTxt +
// data-act 跳视图/newbranch）；data-gop 全家族（L2677-2684）；.chg 单选（L2685-2687，#pane-git 全部
// .chg 同一互斥）；#btnWtNew（L2688 openDlg——通用对话框体系归第 7 期 7.1，产品模式接既有
// NewWorktreeModal，演示模式 console.info 记录并轨点）。
// snack 车道口径（8b-4b② 收口）：产品动作反馈接统一反馈 @/m3x/overlays/feedback 的 showSnackbar
// （controller 的 operationError 通道 + commit / 分支切换结果——原「预留接线随 7.5 并轨」的缝）；
// 演示模式保留 console.info + 预留 onSnack 回调 prop（非产品路径形态）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 fixture/states.tsx 的 DEMO_GIT 字面量（SSOT L1430-1456 的更改/历史/分支/worktree
//   样例），不发网络请求；demo.view 驱动初始视图（l0.git.history 等对账变体）。
// - 产品模式：接既有模块叶子（useGitPanelController 的 status/stage/unstage/commit/branches +
//   generateCommitMessage 首次接 UI；useWorktreesController 的 open/merge/remove/create）；确认类
//   动作（删分支/合并/移除/新建）已换 .dlg 外观（C20 施工批 2026-12-10：tools/git/dialogs.tsx 四
//   组件 + WorktreeDialog 复用；DEC-13 确认行为保留，props 同签名，见 dialogs.tsx 头注）。
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useGitPanelController } from '@/modules/git-panel/hooks/useGitPanelController'
import { useWorktreesController } from '@/modules/git-panel/hooks/useWorktreesController'
import { getAllChangedFiles } from '@/modules/git-panel/utils/gitPanelUtils'
import { showSnackbar } from '@/m3x/overlays/feedback'
import { WorktreeDialog } from '@/m3x/overlays/WorktreeDialog'
import type { GitSupTruth } from '@/m3x/shell/supState'
import { GitConfirmDialog, GitMergeWorktreeDialog, GitNewBranchDialog, GitRemoveWorktreeDialog } from '@/m3x/tools/git/dialogs'
import { STATUS_BADGE_CLASS } from '@/m3x/tools/git/statusBadge'
import { FILE_STATUS_GROUPS } from '@/shared/constants'
import type {
  ConfirmationRequest,
  FileStatusCode,
  GitCommitSummary,
  GitRemoteStatus,
  GitStatusResponse,
  Project,
  WorktreeInfo,
} from '@/shared/types'

// ---------------- 视图模型（演示常量与产品映射共同输入，走同一条渲染壳） ----------------

export type GitView = 'changes' | 'history' | 'branches' | 'worktrees'

export type DemoGitChange = { path: string; status: FileStatusCode; nums?: string }
export type DemoGitCommit = { hash: string; message: string; date: string }
export type DemoGitBranch = {
  name: string
  /** 当前分支行：st a ✓ 徽章（SSOT L1446）。 */
  current?: boolean
  /** nums 段展示文案（「当前 · ↑2↓1」/「落后 2」，SSOT L1446-1447）。 */
  mark?: string
  /** 分支菜单首项的 mi-sub（SSOT L1404「↑2↓1 origin」）。 */
  menuSub?: string
  /** 删除分支 icon-btn（data-gop=branchdel）。 */
  deletable?: boolean
  /** 「切换」钮（data-gop=checkout）。 */
  switchable?: boolean
}
export type DemoGitWorktree = {
  /** 行 key；产品模式 = 真实 worktree 路径（动作派发的定位键）。 */
  key: string
  /** ic-l 图标（#i-folder 主工作树 / #i-branch / #i-lock 锁定，SSOT L1454-1456）。 */
  icon: string
  name: string
  /** 展示路径（演示 = SSOT 的 …/ 缩写；产品 = 真实路径）。 */
  path: string
  main?: boolean
  current?: boolean
  locked?: boolean
  canOpen?: boolean
  canMerge?: boolean
  /** 合并禁用态（SSOT L1456 的 opacity:.45 内联）。 */
  mergeDisabled?: boolean
  canRemove?: boolean
}

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。数据 = fixture/states.tsx 的 DEMO_GIT。 */
export type DemoGit = {
  /** 初始视图（l0.git.history 等对账变体用；缺省 changes = SSOT 初始态）。 */
  view?: GitView
  branch?: string
  /** branchChip 的 ahead/behind 段（SSOT L1402「↑2↓1」）。 */
  aheadBehind?: string
  /** 「远程 · origin」sec-label 的远程名（SSOT L1449）。 */
  remoteName?: string
  staged?: DemoGitChange[]
  changes?: DemoGitChange[]
  commits?: DemoGitCommit[]
  localBranches?: DemoGitBranch[]
  remoteBranches?: string[]
  worktrees?: DemoGitWorktree[]
}

export type GitSurfaceProps = {
  /** 产品模式的宿主项目（旧数据层 Project：controller 的 projectId 来源）。演示模式忽略。 */
  project?: Project | null
  demo?: DemoGit
  /** snack 回调（演示模式的非产品口径预留：缺省仅 console.info；产品路径走 showSnackbar 统一
   *  反馈——8b-4b② 收口，本 prop 不再承载产品通道）。 */
  onSnack?: (msg: string) => void
  /** c20 两态真值上报（C20 施工批，interactive/sessionHasMessages 同款单写者通道的发射端）：
   *  Git 面确认弹窗 / 新建分支弹窗开即回执真值、关与卸载回执假值（supState.ts 头注「c20 两态」
   *  段）。ToolPanes 透传；App 端接入 useSupState 第 8 参随控制者跟进。 */
  onGitSup?: (truth: GitSupTruth) => void
  /** 8b-4b③（2026-12-12）：nav 的 openTool 第三参一次性 history hint（⌘K 提交行的
   *  switchGitView('history') 语义，SSOT L2818）经 ToolPanes 透传。产品面用「props 变化调整
   *  state」官方模式消费（Palette prevOpen / ToolPanes visited 同款，不经 effect setState）；
   *  演示模式忽略（demo.view 是固定装置的初始视图通道）。 */
  desiredView?: GitView
}

/** data-gop 动作的行上下文：changes/分支行带 branch，worktree 行带 path（产品模式定位键）。 */
type GopContext = { path?: string; branch?: string }

type GitShellModel = {
  branch: string
  aheadBehind: string
  menuBranches: ReadonlyArray<{ name: string; sub?: string }>
  view: GitView
  staged: ReadonlyArray<DemoGitChange>
  changes: ReadonlyArray<DemoGitChange>
  selectedCount: number
  commits: ReadonlyArray<DemoGitCommit>
  localBranches: ReadonlyArray<DemoGitBranch>
  remoteBranches: ReadonlyArray<string>
  remoteName: string
  worktrees: ReadonlyArray<DemoGitWorktree>
  commitMsg: string
}

type GitShellActions = {
  onView: (v: GitView) => void
  onChipToggle: () => void
  onBranchSelect: (name: string) => void
  onNewBranch: () => void
  onOpenWorktreesView: () => void
  onGop: (key: string, ctx: GopContext) => void
  /** .chg 单选（L2685-2687）：行 key = 变更路径 / 分支名（含分支行冒泡的同一互斥语义）。 */
  onSelChg: (key: string) => void
  onCommitMsg: (v: string) => void
  onAiCommit: () => void
  onCommit: () => void
  onWtNew: () => void
}

export function GitSurface(props: GitSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <GitDemoSurface demo={props.demo} onSnack={props.onSnack} />
  }
  // 产品模式动作反馈走统一 snackbar（8b-4b② 收口）：GitProductSurface 内接 controller 的
  // operationError 通道与 commit / 分支切换结果（见该组件内的 snack 注记）。
  return <GitProductSurface project={props.project ?? null} onGitSup={props.onGitSup} desiredView={props.desiredView} />
}

// ---------------- 共享渲染壳：.gitwrap 整段（SSOT L1399-1466，两模式同一 DOM） ----------------

const GOP_BUTTONS: ReadonlyArray<{ key: string; icon: string; title: string }> = [
  { key: 'fetch', icon: 'i-fetch', title: '从远程获取' },
  { key: 'pull', icon: 'i-pull', title: '拉取' },
  { key: 'push', icon: 'i-push', title: '推送' },
  { key: 'publish', icon: 'i-upload', title: '发布分支' },
  { key: 'refresh', icon: 'i-refresh', title: '刷新' },
]

const VIEWS: ReadonlyArray<{ key: GitView; label: string }> = [
  { key: 'changes', label: '更改' },
  { key: 'history', label: '提交' },
  { key: 'branches', label: '分支' },
  { key: 'worktrees', label: '工作树' },
]

/** SSOT L2587-2590 的 document 级收起：点击落在 .anchor 之外时收起菜单（aria-expanded 随状态）。 */
const useMenuOutsideClose = (close: () => void): void => {
  useEffect(() => {
    const handler = (e: MouseEvent): void => {
      const target = e.target instanceof Element ? e.target : null
      if (!target?.closest('.anchor')) close()
    }
    document.addEventListener('click', handler)
    return () => document.removeEventListener('click', handler)
  }, [close])
}

const gitBar = (model: GitShellModel, actions: GitShellActions, menuOpen: boolean): JSX.Element => (
  <div className="git-bar">
    <div className="anchor">
      {/* SSOT L1402：branch-chip（aria-expanded + 当前分支 title + branchTxt + ↑↓ 段 + chevron）。 */}
      <button
        className="branch-chip"
        id="branchChip"
        aria-expanded={menuOpen}
        title={`当前分支 ${model.branch}`}
        onClick={actions.onChipToggle}
      >
        <svg className="ic"><use href="#i-branch" /></svg>
        <span id="branchTxt">{model.branch}</span>
        {model.aheadBehind !== '' && (
          <span className="mono t-label-s" style={{ color: 'var(--on-surface-var)' }}>{model.aheadBehind}</span>
        )}
        <svg className="ic s14"><use href="#i-down" /></svg>
      </button>
      {/* SSOT L1403-1410：#branchMenu（mi sel = 当前分支、ck 位置随 mi-sub 有无逐字复刻）。 */}
      <div className={menuOpen ? 'menu open' : 'menu'} id="branchMenu" style={{ minWidth: '260px', top: 'calc(100% + 8px)' }}>
        {model.menuBranches.map((b) => (
          <button
            key={b.name}
            className={b.name === model.branch ? 'mi sel' : 'mi'}
            data-branch={b.name}
            onClick={() => actions.onBranchSelect(b.name)}
          >
            <svg className="ic"><use href="#i-branch" /></svg>
            {b.sub === undefined ? (
              <span className="mi-t">{b.name}<svg className="ic ck"><use href="#i-check" /></svg></span>
            ) : (
              <>
                <span className="mi-t">{b.name}<span className="mi-sub">{b.sub}</span></span>
                <svg className="ic ck"><use href="#i-check" /></svg>
              </>
            )}
          </button>
        ))}
        <div className="menu-sep" />
        <button className="mi" data-act="newbranch" onClick={actions.onNewBranch}>
          <svg className="ic"><use href="#i-add" /></svg><span className="mi-t">新建分支…</span>
        </button>
        <button className="mi" data-act="worktrees" onClick={actions.onOpenWorktreesView}>
          <svg className="ic"><use href="#i-tree" /></svg><span className="mi-t">打开工作树视图</span>
        </button>
      </div>
    </div>
    {/* SSOT L1412-1416：5 个 .gbtn[data-gop]。 */}
    {GOP_BUTTONS.map((g) => (
      <button key={g.key} className="gbtn" data-gop={g.key} title={g.title} aria-label={g.title} onClick={() => actions.onGop(g.key, {})}>
        <svg className="ic s18"><use href={`#${g.icon}`} /></svg>
      </button>
    ))}
    {/* SSOT L1417-1422：#gviews connected button group（:active flex-grow 动画在切片，无 JS）。 */}
    <div className="bgroup" id="gviews" role="group" aria-label="Git 视图">
      {VIEWS.map((v) => (
        <button key={v.key} className={model.view === v.key ? 'on' : undefined} data-gview={v.key} onClick={() => actions.onView(v.key)}>
          {v.label}
        </button>
      ))}
    </div>
  </div>
)

const gitScrollStyle = (isActive: boolean, isInitialMarkup: boolean): { display: string } | undefined => {
  // SSOT 语义（L1425/1439/1444/1453 静态标记 + switchGitView L2657-2659）：初始态 changes 无内联
  // display（标记原样），其余三视图 display:none；switchGitView 切换后四视图都有内联 display
  // （激活 = block、其余 = none）——W1 逐元素比对的是内联属性串，两侧必须同形。
  if (!isActive) return { display: 'none' }
  return isInitialMarkup ? undefined : { display: 'block' }
}

const changesView = (model: GitShellModel, actions: GitShellActions, selChg: string | null): JSX.Element => (
  <div className="git-scroll" id="gview-changes" style={gitScrollStyle(model.view === 'changes', model.view === 'changes')}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      {/* 计数内插用单串模板字面量（单一文本节点）：拆成多个文本节点会改变 Chrome 的文本
          度量相位，W2 的 width 指纹会差一个 1/64px LayoutUnit（探针实测 104.406 vs 104.422）。 */}
      <div className="sec-label" style={{ paddingTop: '0' }}>{`已暂存 · ${model.staged.length} 个文件`}</div>
      <button className="btn btn-text sm" style={{ height: '28px' }} data-gop="unstage" onClick={() => actions.onGop('unstage', {})}>全部取消暂存</button>
    </div>
    {model.staged.map((row) => (
      <button key={row.path} className={selChg === row.path ? 'chg sel' : 'chg'} data-chg="" title={row.path} onClick={() => actions.onSelChg(row.path)}>
        <span className={`st ${STATUS_BADGE_CLASS[row.status]}`}>{row.status}</span>
        <span className="nm">{row.path}</span>
        {row.nums !== undefined && <span className="nums">{row.nums}</span>}
      </button>
    ))}
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px' }}>
      <div className="sec-label" style={{ paddingTop: '0' }}>{`更改 · ${model.changes.length} 个文件`}</div>
      <button className="btn btn-text sm" style={{ height: '28px' }} data-gop="stage" onClick={() => actions.onGop('stage', {})}>全部暂存</button>
    </div>
    {model.changes.map((row) => (
      <button key={row.path} className={selChg === row.path ? 'chg sel' : 'chg'} data-chg="" title={row.path} onClick={() => actions.onSelChg(row.path)}>
        <span className={`st ${STATUS_BADGE_CLASS[row.status]}`}>{row.status}</span>
        <span className="nm">{row.path}</span>
        {row.nums !== undefined && <span className="nums">{row.nums}</span>}
      </button>
    ))}
  </div>
)

const historyView = (model: GitShellModel): JSX.Element => (
  <div className="git-scroll" id="gview-history" style={gitScrollStyle(model.view === 'history', model.view === 'changes')}>
    {/* SSOT L1440-1442：commit-row（graph 的 gl+gd + hash + 省略号主题 + 相对时间）。 */}
    {model.commits.map((cm) => (
      <div className="commit-row" key={cm.hash}>
        <span className="graph"><span className="gl" /><span className="gd" /></span>
        <span className="hash">{cm.hash}</span>
        <span style={{ minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cm.message}</span>
        <span className="nums" style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--on-surface-var)' }}>{cm.date}</span>
      </div>
    ))}
  </div>
)

const branchesView = (model: GitShellModel, actions: GitShellActions, selChg: string | null): JSX.Element => (
  <div className="git-scroll" id="gview-branches" style={gitScrollStyle(model.view === 'branches', model.view === 'changes')}>
    <div className="sec-label" style={{ paddingTop: '0' }}>本地</div>
    {model.localBranches.map((b) => (
      // SSOT L1446-1448：分支行同为 .chg（单选监听覆盖 #pane-git 全部 .chg，含分支行）。
      <div key={b.name} className={selChg === b.name ? 'chg sel' : 'chg'} onClick={() => actions.onSelChg(b.name)}>
        <span className={b.current ? 'st a' : 'st u'}>{b.current ? '✓' : '·'}</span>
        <span className="nm">{b.name}</span>
        {b.mark !== undefined && <span className="nums">{b.mark}</span>}
        {b.deletable && (
          <span className="wt-acts">
            <button className="icon-btn small" data-gop="branchdel" title="删除分支" aria-label="删除分支" onClick={() => actions.onGop('branchdel', { branch: b.name })}>
              <svg className="ic s16"><use href="#i-delete" /></svg>
            </button>
          </span>
        )}
        {b.switchable && (
          <button className="btn btn-text sm" style={{ height: '26px', marginLeft: 'auto' }} data-gop="checkout" onClick={() => actions.onGop('checkout', { branch: b.name })}>切换</button>
        )}
      </div>
    ))}
    {/* W2 相位漂移教训（批 4 评审 P2-1）：内插处一律单串模板字面量——单一文本节点。 */}
    <div className="sec-label">{`远程 · ${model.remoteName}`}</div>
    {model.remoteBranches.map((name) => (
      <div key={name} className={selChg === name ? 'chg sel' : 'chg'} onClick={() => actions.onSelChg(name)}>
        <span className="st u">·</span>
        <span className="nm">{name}</span>
      </div>
    ))}
  </div>
)

const worktreesView = (model: GitShellModel, actions: GitShellActions): JSX.Element => (
  <div className="git-scroll" id="gview-worktrees" style={gitScrollStyle(model.view === 'worktrees', model.view === 'changes')}>
    {model.worktrees.map((w) => (
      // SSOT L1454-1456：wt-row（ic-l + wt-name/wt-path + wt-badge 家族 + wt-acts）。
      <div className="wt-row" key={w.key}>
        <span className="ic-l"><svg className="ic s18"><use href={`#${w.icon}`} /></svg></span>
        <span style={{ flex: '1', minWidth: '0' }}>
          <span className="wt-name">{w.name}</span>
          <span className="wt-path" style={{ display: 'block' }}>{w.path}</span>
        </span>
        {w.main && <span className="wt-badge main">主工作树</span>}
        {w.current && <span className="wt-badge">当前</span>}
        {w.locked && <span className="wt-badge lock">已锁定</span>}
        {(w.canOpen || w.canMerge || w.canRemove) && (
          <span className="wt-acts">
            {w.canOpen && (
              <button className="btn btn-text sm" style={{ height: '28px' }} data-gop="wtopen" onClick={() => actions.onGop('wtopen', { path: w.key })}>打开</button>
            )}
            {w.canMerge && (
              <button
                className="btn btn-text sm"
                style={w.mergeDisabled ? { height: '28px', opacity: '.45' } : { height: '28px' }}
                data-gop="merge"
                onClick={() => actions.onGop('merge', { path: w.key })}
              >合并</button>
            )}
            {w.canRemove && (
              <button className="icon-btn small" data-gop="wtdel" title="移除" aria-label="移除" onClick={() => actions.onGop('wtdel', { path: w.key })}>
                <svg className="ic s16"><use href="#i-delete" /></svg>
              </button>
            )}
          </span>
        )}
      </div>
    ))}
    <button className="btn btn-tonal sm" id="btnWtNew" style={{ marginTop: '8px' }} onClick={actions.onWtNew}>
      <svg className="ic s16"><use href="#i-add" /></svg>新建 worktree
    </button>
  </div>
)

const GitShell = ({
  model, actions, menuOpen, selChg,
}: {
  model: GitShellModel
  actions: GitShellActions
  menuOpen: boolean
  selChg: string | null
}): JSX.Element => (
  <div className="gitwrap">
    {gitBar(model, actions, menuOpen)}
    <div className="git-main">
      {changesView(model, actions, selChg)}
      {historyView(model)}
      {branchesView(model, actions, selChg)}
      {worktreesView(model, actions)}
      {/* SSOT L1459-1465：#commitBox.show 仅 changes（switchGitView L2660）。 */}
      <div className={model.view === 'changes' ? 'commit-box show' : 'commit-box'} id="commitBox">
        <textarea
          placeholder="提交信息（Ctrl+Enter 提交）"
          name="commitMsg"
          aria-label="提交信息"
          value={model.commitMsg}
          onChange={(e) => actions.onCommitMsg(e.target.value)}
        />
        <div className="commit-foot">
          <span className="cnt2">{`已选择 ${model.selectedCount} 个文件`}</span>
          <button className="ai-commit" id="aiCommit" onClick={actions.onAiCommit}>
            <svg className="ic s16"><use href="#i-sparkles" /></svg>AI 生成提交信息
          </button>
          <button className="btn btn-filled sm" id="btnCommit" disabled={!model.commitMsg.trim()} onClick={actions.onCommit}>
            <svg className="ic s16"><use href="#i-commit" /></svg>提交
          </button>
        </div>
      </div>
    </div>
  </div>
)

// ---------------- 演示模式：fixture 的 DEMO_GIT 字面量（不发请求，snack 走 console.info） ----------------

/** SSOT L2679-2682 的 data-gop 演示文案表（publish 按当前分支名拼接 = L2680 的 branchTxt 语义）。 */
const demoGopMsg = (key: string, branch: string): string => {
  const MSG: Record<string, string> = {
    fetch: '已 fetch（演示）· 与远程比对完成',
    pull: '已 pull：fast-forward 2 个提交',
    push: '已 push：feat/terminal-v2 → origin',
    publish: `已发布分支：git push -u origin ${branch}`,
    refresh: '已刷新（四视图为演示样例数据）',
    stage: '已全部暂存',
    unstage: '已全部取消暂存',
    checkout: '已切换分支（演示）',
    branchdel: '删除分支需确认（真实应用弹确认）',
    merge: '合并：演示样例',
    wtopen: '打开 worktree（演示）',
    wtdel: '移除 worktree 需确认（真实应用弹确认）',
  }
  return MSG[key] ?? key
}

function GitDemoSurface({ demo, onSnack }: { demo: DemoGit; onSnack?: (msg: string) => void }): JSX.Element {
  const [view, setView] = useState<GitView>(demo.view ?? 'changes')
  const [menuOpen, setMenuOpen] = useState(false)
  const [branch, setBranch] = useState(demo.branch ?? '')
  const [commitMsg, setCommitMsg] = useState('')
  // SSOT 初始态：首条已暂存行 .sel（L1430）。
  const [selChg, setSelChg] = useState<string | null>(demo.staged?.[0]?.path ?? null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useMenuOutsideClose(closeMenu)

  // 车道口径：snack = console.info + 预留 onSnack 回调（snackbar 本体随第 7 期 7.5 并轨）。
  const snack = useCallback(
    (msg: string) => {
      console.info(msg)
      onSnack?.(msg)
    },
    [onSnack],
  )

  const staged = demo.staged ?? []
  const changes = demo.changes ?? []
  const localBranches = demo.localBranches ?? []

  const model: GitShellModel = {
    branch,
    aheadBehind: demo.aheadBehind ?? '',
    menuBranches: localBranches.map((b) => ({ name: b.name, sub: b.menuSub })),
    view,
    staged,
    changes,
    selectedCount: staged.length + changes.length,
    commits: demo.commits ?? [],
    localBranches,
    remoteBranches: demo.remoteBranches ?? [],
    remoteName: demo.remoteName ?? 'origin',
    worktrees: demo.worktrees ?? [],
    commitMsg,
  }
  const actions: GitShellActions = {
    // switchGitView（L2657-2661）：bgroup .on、四视图显隐、commit-box 显隐全部由 view 状态派生。
    onView: setView,
    onChipToggle: () => setMenuOpen((open) => !open),
    // L2671-2673：sel 迁移 + #branchTxt 更新 + snack 原文 + 菜单收起。
    onBranchSelect: (name) => {
      closeMenu()
      setBranch(name)
      snack(`已切换分支：${name}`)
    },
    // L2675：新建分支（演示 = snack 原文；产品模式接 NewBranchModal）。
    onNewBranch: () => {
      closeMenu()
      snack('新建分支…')
    },
    // L2674：data-act="worktrees" 跳工作树视图。
    onOpenWorktreesView: () => {
      closeMenu()
      setView('worktrees')
    },
    onGop: (key) => snack(demoGopMsg(key, branch)),
    onSelChg: setSelChg,
    onCommitMsg: setCommitMsg,
    // L2663-2667：固定文案填入 + snack 原文。
    onAiCommit: () => {
      setCommitMsg('fix: 流式渲染抖动（settled/pending 块级缓存）')
      snack('AI 生成提交信息（api.git.generateCommitMessage）')
    },
    // L2670：清空 textarea（disabled 随 trim 派生回到 true）+ snack 原文。
    onCommit: () => {
      setCommitMsg('')
      snack('已提交（演示）· 四视图数据为样例')
    },
    // L2688 openDlg('#dlgWorktree')：对话框体系随第 7 期 7.1 并轨，本期不实现弹窗本体。
    onWtNew: () => console.info('#dlgWorktree（openDlg）——通用对话框体系随第 7 期 7.1 并轨'),
  }

  return <GitShell model={model} actions={actions} menuOpen={menuOpen} selChg={selChg} />
}

// ---------------- 产品模式：真实 controller + 既有 modals（确认外观随 C20/任务 8） ----------------

/** gitStatus 的分组字段 → FileStatusCode（FILE_STATUS_GROUPS 顺序首中）。 */
const rowStatusOf = (path: string, status: GitStatusResponse | null): FileStatusCode => {
  if (status) {
    for (const group of FILE_STATUS_GROUPS) {
      if (status[group.key]?.includes(path)) return group.status
    }
  }
  return 'M'
}

const aheadBehindOf = (remoteStatus: GitRemoteStatus | null): string =>
  remoteStatus?.hasUpstream ? `↑${remoteStatus.ahead ?? 0}↓${remoteStatus.behind ?? 0}` : ''

function GitProductSurface({ project, onGitSup, desiredView }: { project: Project | null; onGitSup?: (truth: GitSupTruth) => void; desiredView?: GitView }): JSX.Element {
  const { t } = useTranslation()
  // 初始视图吃挂载时在场的 hint（⌘K 提交行首次直开 = history 在位）；后续到达的 hint 用「props
  // 变化调整 state」官方模式消费（渲染期受守卫的 setState——React 立即重渲染并丢弃第一次输出，
  // App 的 l1Sticky / ToolPanes 的 visited 同款；不经 effect setState）。
  const [view, setView] = useState<GitView>(desiredView ?? 'changes')
  const [prevDesiredView, setPrevDesiredView] = useState<GitView | undefined>(desiredView)
  if (desiredView !== undefined && desiredView !== prevDesiredView) {
    setPrevDesiredView(desiredView)
    setView(desiredView)
  }
  const [menuOpen, setMenuOpen] = useState(false)
  // 分支名的乐观更新（SSOT L2673 语义）：切换即更 #branchTxt，controller 回值到达后（事件回调里）
  // 对齐回落——不走 effect setState（set-state-in-effect 口径）。
  const [branchOverride, setBranchOverride] = useState('')
  const [commitMsg, setCommitMsg] = useState('')
  const [selChg, setSelChg] = useState<string | null>(null)
  const [confirmReq, setConfirmReq] = useState<ConfirmationRequest | null>(null)
  const [mergeTarget, setMergeTarget] = useState<WorktreeInfo | null>(null)
  const [removeTarget, setRemoveTarget] = useState<WorktreeInfo | null>(null)
  const [newBranchOpen, setNewBranchOpen] = useState(false)
  const [newWtOpen, setNewWtOpen] = useState(false)

  const controller = useGitPanelController({ selectedProject: project, activeView: view })
  const worktrees = useWorktreesController({ selectedProject: project })
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useMenuOutsideClose(closeMenu)

  // 8b-4b② snackbar 面：controller 的 operationError 是 fetch/pull/push/stage/unstage/删分支等
  // 动作失败的用户反馈通道（原先只在 controller 里置值、壳里无人消费——完全不可见）。变化即
  // snack（ref 记上一次值防重放；effect 里只写外部 store、不 setState）。
  const prevOpErrorRef = useRef<string | null>(null)
  useEffect(() => {
    const message = controller.operationError
    if (message !== null && message !== prevOpErrorRef.current) {
      showSnackbar(`Git 操作失败：${message}`)
    }
    prevOpErrorRef.current = message
  }, [controller.operationError])

  // c20 两态真值上报（C20 施工批，W1-c2 的 onComposerSup 同款单写者纪律）：Git 面确认弹窗 /
  // 新建分支弹窗开即回执真值，关闭沿与卸载回执假值；真值在 GitSurface 内派生（弹窗开态是本组件
  // 的 state），经 ToolPanes 的 onGitSup 透传到 App 的 useSupState 第 8 参（supState.ts 头注
  // 「c20 两态」段；App 端接线随控制者跟进——本批不动 App.tsx）。合并/移除/新建 worktree 三
  // 弹窗无对账状态（Q7 一稿代表制不另立），不上报。
  useEffect(() => {
    onGitSup?.({ confirm: confirmReq !== null, newBranch: newBranchOpen })
    return () => onGitSup?.({ confirm: false, newBranch: false })
  }, [confirmReq, newBranchOpen, onGitSup])

  const branch = branchOverride !== '' ? branchOverride : controller.currentBranch

  const status = controller.gitStatus
  const stagedPaths = status?.staged ?? []
  const staged: DemoGitChange[] = stagedPaths.map((path) => ({ path, status: rowStatusOf(path, status) }))
  const changes: DemoGitChange[] = getAllChangedFiles(status)
    .filter((path) => !stagedPaths.includes(path))
    .map((path) => ({ path, status: rowStatusOf(path, status) }))
  const allPaths = [...staged, ...changes].map((row) => row.path)
  const commits: DemoGitCommit[] = controller.recentCommits.map((cm: GitCommitSummary) => ({
    hash: cm.hash,
    message: cm.message,
    date: cm.date,
  }))
  const rawWorktrees = worktrees.worktreeData?.worktrees ?? []
  const rawByPath = new Map(rawWorktrees.map((w) => [w.path, w]))
  const demoWorktrees: DemoGitWorktree[] = rawWorktrees.map((w) => ({
    // key = 真实路径：data-gop 动作按它回查 WorktreeInfo（open/merge/remove 都吃路径）。
    key: w.path,
    icon: w.isMain ? 'i-folder' : w.isLocked ? 'i-lock' : 'i-branch',
    name: w.branch ?? w.path,
    path: w.path,
    main: w.isMain,
    current: w.isCurrent,
    locked: w.isLocked,
    canOpen: !w.isCurrent,
    canMerge: !w.isMain && !w.isCurrent,
    mergeDisabled: w.isLocked || w.ahead === 0 || w.branch === null,
    canRemove: !w.isMain && !w.isCurrent && !w.isLocked,
  }))
  const branchRows: DemoGitBranch[] = controller.localBranches.map((name) => ({
    name,
    current: name === branch,
    deletable: name === branch,
    switchable: name !== branch,
  }))

  const model: GitShellModel = {
    branch,
    aheadBehind: aheadBehindOf(controller.remoteStatus),
    menuBranches: controller.localBranches.map((name) => ({ name })),
    view,
    staged,
    changes,
    selectedCount: allPaths.length,
    commits,
    localBranches: branchRows,
    remoteBranches: controller.remoteBranches,
    remoteName: 'origin',
    worktrees: demoWorktrees,
    commitMsg,
  }

  const onGop = (key: string, ctx: GopContext): void => {
    switch (key) {
      case 'fetch': void controller.handleFetch(); break
      case 'pull': void controller.handlePull(); break
      case 'push': void controller.handlePush(); break
      case 'publish': void controller.handlePublish(); break
      case 'refresh': controller.refreshAll(); break
      case 'stage': void controller.stageFiles(changes.map((row) => row.path)); break
      case 'unstage': void controller.unstageFiles(staged.map((row) => row.path)); break
      case 'checkout':
        // 与 onBranchSelect 同语义（8b-4b② 行窗口补——首跑 gitPane snackbar 面用例抓到的缺口：
        // 行按钮路径原先 fire-and-forget，切换失败完全静默；chip 菜单路径有反馈、行按钮没有）。
        // 成功对齐 controller 回值（override 复用同一复位），失败保留乐观值并 snack（switchBranch
        // 不走 operationError 通道）。
        if (ctx.branch) {
          const target = ctx.branch
          void controller.switchBranch(target).then((ok) => {
            if (ok) setBranchOverride('')
            else showSnackbar(`分支切换失败：${target}`)
          })
        }
        break
      // DEC-13：保留既有确认行为——删分支走 ConfirmActionModal（BranchesView 同款请求形状）。
      case 'branchdel':
        if (ctx.branch) {
          const target = ctx.branch
          setConfirmReq({
            type: 'deleteBranch',
            message: t('git:branches.confirmDelete', { branch: target }),
            onConfirm: async () => {
              await controller.deleteBranch(target, false)
            },
          })
        }
        break
      case 'merge': setMergeTarget(rawByPath.get(ctx.path ?? '') ?? null); break
      case 'wtopen': if (ctx.path) void worktrees.openWorktree(ctx.path); break
      case 'wtdel': setRemoveTarget(rawByPath.get(ctx.path ?? '') ?? null); break
      default: break
    }
  }

  const actions: GitShellActions = {
    onView: setView,
    onChipToggle: () => setMenuOpen((open) => !open),
    onBranchSelect: (name) => {
      closeMenu()
      setBranchOverride(name)
      void controller.switchBranch(name).then((ok) => {
        // 成功即对齐 controller 回值（currentBranch 已更新）；失败保留乐观值并 snack（switchBranch
        // 不走 operationError 通道——8b-4b② 起失败可见）。
        if (ok) setBranchOverride('')
        else showSnackbar(`分支切换失败：${name}`)
      })
    },
    onNewBranch: () => {
      closeMenu()
      setNewBranchOpen(true)
    },
    onOpenWorktreesView: () => {
      closeMenu()
      setView('worktrees')
    },
    onGop,
    onSelChg: setSelChg,
    onCommitMsg: setCommitMsg,
    // generateCommitMessage 首次接 UI（useGitPanelController.ts:612-638）：返回 null（失败/空文件）
    // 时不动按钮与 textarea——SSOT L2664-2666 的「成功才填入」语义。
    onAiCommit: () => {
      void controller.generateCommitMessage(allPaths).then((message) => {
        if (message !== null) setCommitMsg(message)
      })
    },
    onCommit: () => {
      void controller.commitChanges(commitMsg, allPaths).then((ok) => {
        // SSOT L2670 的提交反馈语义（演示文案是样例；产品用真实结果文案——规则五②）：
        // 成功清 textarea + snack「已提交」；失败 snack（commitChanges 不走 operationError 通道）。
        if (ok) {
          setCommitMsg('')
          showSnackbar('已提交')
        } else {
          showSnackbar('提交失败')
        }
      })
    },
    onWtNew: () => setNewWtOpen(true),
  }
  return (
    <>
      <GitShell model={model} actions={actions} menuOpen={menuOpen} selChg={selChg} />
      {/* C20 施工批（2026-12-10）：五弹窗换 .dlg 外观（DEC-13 确认行为保留，props 同签名）——
          GitConfirmDialog/GitNewBranchDialog/GitMergeWorktreeDialog/GitRemoveWorktreeDialog 见
          tools/git/dialogs.tsx；新建 worktree 复用第 7 期的 WorktreeDialog（#dlgWorktree 的 SSOT
          直录外观，ov.worktree 对账过，不是手写第二份），上下文与旧 NewWorktreeModal 同源传值
          （branch传真值 = WorktreeDialog 头注的产品入口约定；isCreating prop 无对应——创建中按钮
          文案随 dialogs 组件族口径省略，禁用语义由 onCreate 失败不关承载）。弹窗经组件内的
          CanvasHost 落 #canvas 层（与设计稿/固定装置 dialog-layer 同位）。 */}
      <GitConfirmDialog
        action={confirmReq}
        onCancel={() => setConfirmReq(null)}
        onConfirm={(useAlternate) => {
          const request = confirmReq
          setConfirmReq(null)
          if (!useAlternate) void request?.onConfirm()
        }}
      />
      <GitMergeWorktreeDialog
        worktree={mergeTarget}
        baseBranch={worktrees.worktreeData?.baseBranch ?? null}
        isMerging={mergeTarget !== null && worktrees.busyWorktreePath === mergeTarget.path}
        onClose={() => setMergeTarget(null)}
        onMerge={(path, options) => worktrees.mergeWorktree(path, options)}
      />
      <GitRemoveWorktreeDialog
        worktree={removeTarget}
        isRemoving={removeTarget !== null && worktrees.busyWorktreePath === removeTarget.path}
        onClose={() => setRemoveTarget(null)}
        onRemove={(path, options) => worktrees.removeWorktree(path, options)}
      />
      <GitNewBranchDialog
        isOpen={newBranchOpen}
        currentBranch={branch}
        isCreatingBranch={controller.isCreatingBranch}
        onClose={() => setNewBranchOpen(false)}
        onCreateBranch={(name) => controller.createBranch(name)}
      />
      <WorktreeDialog
        open={newWtOpen}
        branch={branch}
        base={worktrees.worktreeData?.baseBranch ?? null}
        branches={controller.localBranches}
        repositoryRoot={worktrees.worktreeData?.repositoryRoot ?? ''}
        onClose={() => setNewWtOpen(false)}
        onCreate={(name, baseBranch, openAfterCreate) => worktrees.createWorktree(name, baseBranch, openAfterCreate)}
      />
    </>
  )
}
