// src/m3x/tools/git/dialogs.tsx —— Git 面五弹窗的 .dlg 外观（X1-412 第 6 期任务 8 / C20 施工批
// 2026-12-10，派单简报 2026-12-10-c20-brief）。旧壳 src/modules/git-panel/modals/ 的五个 Tailwind
// 模态（ConfirmActionModal / NewBranchModal / MergeWorktreeModal / RemoveWorktreeModal /
// NewWorktreeModal）在产品通道换成 SSOT 对话框体系；src/modules 本体不动（旧壳 GitPanel 家族
// 继续用它们，第 10 期入口互换时收口）。DEC-13：确认行为保留现状——props 形状与旧模态同签名，
// GitSurface 的接线（确认请求 / 创建 / 合并 / 移除出口）零变化，只换外观。
//
// DOM 契约（§4.2：class/id 与设计稿一字不改）：
// - GitConfirmDialog = sup-01 L3845-3849 的 Git 变体逐字：#dlgConfirm > .dlg.sup.sup-c20-git
//   [role=alertdialog]，h3#confirmTitle + .dlg-body + .dlg-actions（btn-text 取消 / btn-err
//   #confirmDelete 带 i-delete 图标）。Q7 一稿代表全部确认弹窗：其余确认类型走同一骨架，仅
//   标题/动作文案/按钮变体（破坏性 = btn-err，其余 = btn-filled）与图标随类型取值。
// - GitNewBranchDialog = sup-01 L3852-3864 的 #dlgNewBranch 逐字：h3 + .dlg-body（flex 列：
//   t-label-s 分支名称 / .tfield#nbName / 12px 提示行「这将从当前分支（…）… · Enter 创建 ·
//   Esc 取消」）+ .dlg-actions（取消 / btn-filled#nbCreate 带 i-add，空名禁用）。
// - GitMergeWorktreeDialog / GitRemoveWorktreeDialog：设计稿未画（Q7 一稿代表制不另立对账状态，
//   data-note「逻辑锚点」明示「不另立对账状态，构建时同构迁移」）——按 #dlgNewBranch/#dlgWorktree
//   的表单模式合成（SSOT 原语：.tfield / .switch / .rulechip / .dlg-actions），宿主 id 沿
//   dlgCamelCase 家族命名（#dlgMergeWorktree / #dlgRemoveWorktree，产品侧扩展，无对账状态）。
// - NewWorktree 不在本文件：第 7 期任务 3 的 WorktreeDialog（#dlgWorktree，ov.worktree 对账过）
//   就是 SSOT 直录的 .dlg 外观——GitSurface 产品模式直接复用它（不是手写第二份），上下文
//   （branch/base/branches/repositoryRoot/onCreate）与旧 NewWorktreeModal 同源传值。
//
// 容器与落位：统一走第 7 期 DialogLayer（焦点陷阱 / Esc 栈感知 / 滚动锁 / [data-dlg-close] 与
// scrim 关闭都在容器里；旧模态自带的 window keydown Esc 由容器的 capture 链接管）。经 PanePortal
// 落到 #canvas 层（PanePortal 按元素 id 找宿主，机制同 .l0pane 门户）——设计稿/固定装置的
// dialog-layer 都是 #canvas 直接子元素（GitConfirmC20State 同位），产品同位才与对账载体同构。
//
// 文案口径：chrome 文案按 SSOT 中文逐字硬编码（GitSurface / WorktreeDialog 同款口径——对账语言
// 即产品语言；旧壳 i18n 的 en 文案归旧壳，第 10 期收口）。请求携带的数据（message、alternate
// 确认文案、分支名、提交信息默认值）来自真实数据，不硬编码。
import { useState, type ReactNode } from 'react'

import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { PanePortal } from '@/m3x/tools/PanePortal'
import { Btn } from '@/m3x/ui/Btn'
import { cx } from '@/m3x/ui/cx'
import type { ConfirmationRequest, MergeWorktreeOptions, RemoveWorktreeOptions, WorktreeInfo } from '@/shared/types'

// 对话框族共用的宿主落位（见文件头注「容器与落位」）。#canvas 由 CanvasRoot 常驻渲染，
// useSyncExternalStore 在同批提交后复查到宿主即重挂（PanePortal 既有语义）。
const CanvasHost = ({ children }: { children: ReactNode }): JSX.Element | null => (
  <PanePortal paneId="canvas">{children}</PanePortal>
)

// ---------------- GitConfirmDialog（sup-01 C20 Git 变体；一稿代表全部确认弹窗） ----------------

/** 确认类型的 chrome 文案与外观映射（SSOT 中文 = zh-CN git.json 的既有值；一稿代表全部）。 */
const CONFIRM_CHROME: Record<ConfirmationRequest['type'], {
  title: string
  action: string
  destructive: boolean
  icon: string
}> = {
  discard: { title: '放弃更改', action: '放弃', destructive: true, icon: 'i-delete' },
  delete: { title: '删除文件', action: '删除', destructive: true, icon: 'i-delete' },
  commit: { title: '确认操作', action: '确认', destructive: false, icon: 'i-commit' },
  pull: { title: '确认拉取', action: '拉取', destructive: false, icon: 'i-pull' },
  push: { title: '确认推送', action: '推送', destructive: false, icon: 'i-push' },
  publish: { title: '发布分支', action: '发布', destructive: false, icon: 'i-upload' },
  revertLocalCommit: { title: '还原本地提交', action: '还原提交', destructive: false, icon: 'i-refresh' },
  deleteBranch: { title: '删除分支', action: '删除', destructive: true, icon: 'i-delete' },
}

export type GitConfirmDialogProps = {
  /** 确认请求；null = 关闭（旧 ConfirmActionModal 同语义，open 由它派生）。 */
  action: ConfirmationRequest | null
  onCancel: () => void
  /** useAlternateConfirmation：旧模态同签名（DEC-13 行为保留）。 */
  onConfirm: (useAlternateConfirmation: boolean) => void
}

export function GitConfirmDialog({ action, onCancel, onConfirm }: GitConfirmDialogProps): JSX.Element | null {
  // 附加确认勾选按请求本体派生（旧模态「关闭沿复位」同语义，不经 effect）：勾选记录绑在
  // 具体请求上，请求换新/清空（action 引用变）即自然回落 false——不残留上一单的勾选。
  const [altChoice, setAltChoice] = useState<{ req: ConfirmationRequest; checked: boolean } | null>(null)
  const useAlternate = altChoice !== null && altChoice.req === action && altChoice.checked
  const chrome = action ? CONFIRM_CHROME[action.type] : null

  if (!action || !chrome) return null

  const confirm = (): void => {
    const useAlt = useAlternate && Boolean(action.alternateConfirmation)
    setAltChoice(null)
    onConfirm(useAlt)
  }

  return (
    <CanvasHost>
      <DialogLayer
        id="dlgConfirm"
        open
        role="alertdialog"
        ariaLabel={chrome.title}
        dlgClassName="sup sup-c20-git"
        onClose={onCancel}
      >
        <h3 id="confirmTitle">{chrome.title}</h3>
        <div className="dlg-body">{action.message}</div>
        {action.alternateConfirmation && (
          // 附加确认行（旧模态同款条件渲染；设计稿未画——数据来自请求本体，仅容器样式产品侧合成）。
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              margin: '12px 0 0',
              padding: '10px 12px',
              border: '1px solid color-mix(in srgb, var(--error) 30%, transparent)',
              borderRadius: 'var(--sh-m)',
              background: 'var(--err-cont)',
              color: 'var(--on-err-cont)',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={useAlternate}
              onChange={(e) => setAltChoice({ req: action, checked: e.target.checked })}
              style={{ margin: '2px 0 0' }}
            />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                <svg className="ic s14"><use href="#i-shield-alert" /></svg>
                {action.alternateConfirmation.label}
              </span>
              <span style={{ display: 'block', marginTop: '4px', fontSize: '12px', lineHeight: 1.5 }}>
                {action.alternateConfirmation.description}
              </span>
            </span>
          </label>
        )}
        <div className="dlg-actions">
          <Btn variant="text" data-dlg-close="">取消</Btn>
          <Btn
            variant={chrome.destructive ? 'err' : 'filled'}
            id="confirmDelete"
            onClick={confirm}
          >
            <svg className="ic s16"><use href={`#${chrome.icon}`} /></svg>
            {useAlternate && action.alternateConfirmation ? action.alternateConfirmation.actionLabel : chrome.action}
          </Btn>
        </div>
      </DialogLayer>
    </CanvasHost>
  )
}

// ---------------- GitNewBranchDialog（sup-01 #dlgNewBranch 逐字） ----------------

export type GitNewBranchDialogProps = {
  isOpen: boolean
  /** 提示行的「当前分支」（真实值；Enter 创建 / Esc 取消的行为随 DialogLayer 链）。 */
  currentBranch: string
  isCreatingBranch: boolean
  onClose: () => void
  onCreateBranch: (branchName: string) => Promise<boolean>
}

export function GitNewBranchDialog({
  isOpen, currentBranch, isCreatingBranch, onClose, onCreateBranch,
}: GitNewBranchDialogProps): JSX.Element | null {
  const [name, setName] = useState('')
  // 关闭沿清空输入（旧 NewBranchModal isOpen=false 复位同语义）——渲染期守卫 setState（React
  // 官方「adjusting state when a prop changes」模式，App.tsx l1Sticky / ToolPanes keep-alive
  // 同款；不经 effect，set-state-in-effect 口径）。
  const [prevOpen, setPrevOpen] = useState(isOpen)
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (!isOpen) setName('')
  }

  const create = (): void => {
    const trimmed = name.trim()
    if (!trimmed || isCreatingBranch) return
    void onCreateBranch(trimmed).then((ok) => {
      if (ok) onClose()
    })
  }

  if (!isOpen) return null

  return (
    <CanvasHost>
      <DialogLayer id="dlgNewBranch" open ariaLabel="创建新分支" onClose={onClose}>
        <h3>创建新分支</h3>
        <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
          <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }} htmlFor="nbName">分支名称</label>
          <input
            className="tfield"
            id="nbName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              // Enter 创建（旧模态同行为；Esc 归 DialogLayer 的 capture 链，这里不重复处理）。
              if (e.key === 'Enter') {
                e.preventDefault()
                create()
              }
            }}
            placeholder="feature/new-feature"
            aria-label="分支名称"
          />
          <div style={{ fontSize: '12px', color: 'var(--on-surface-var)' }}>
            {`这将从当前分支（${currentBranch}）创建一个新分支 · Enter 创建 · Esc 取消`}
          </div>
        </div>
        <div className="dlg-actions">
          <Btn variant="text" data-dlg-close="">取消</Btn>
          <Btn variant="filled" id="nbCreate" disabled={!name.trim() || isCreatingBranch} onClick={create}>
            {isCreatingBranch ? (
              '正在创建...'
            ) : (
              <>
                <svg className="ic s16"><use href="#i-add" /></svg>
                创建分支
              </>
            )}
          </Btn>
        </div>
      </DialogLayer>
    </CanvasHost>
  )
}

// ---------------- GitMergeWorktreeDialog（表单模式合成；无设计稿直画） ----------------

export type GitMergeWorktreeDialogProps = {
  /** Worktree being merged; null keeps the dialog closed. */
  worktree: WorktreeInfo | null
  /** Merge target — the branch checked out in the main worktree. */
  baseBranch: string | null
  isMerging: boolean
  onClose: () => void
  onMerge: (worktreePath: string, options: MergeWorktreeOptions) => Promise<boolean>
}

export function GitMergeWorktreeDialog({
  worktree, baseBranch, isMerging, onClose, onMerge,
}: GitMergeWorktreeDialogProps): JSX.Element | null {
  const [squash, setSquash] = useState(true)
  const [removeAfterMerge, setRemoveAfterMerge] = useState(true)
  /** 用户改过的提交信息；null = 未改，渲染期从 squash 派生默认值（旧模态 messageEdited +
   *  effect 重写默认信息的同语义——未改动时切 squash 自动换默认，改动后不动——这里以派生
   *  表达，不经 effect）。 */
  const [editedMessage, setEditedMessage] = useState<string | null>(null)
  // 换目标 worktree 时复位全部字段（旧模态 messageWorktreeRef 效应同语义）——渲染期守卫
  // setState（React 官方 adjusting-state 模式，不经 effect）。
  const [prevWorktree, setPrevWorktree] = useState<WorktreeInfo | null>(null)
  if (worktree !== prevWorktree) {
    setPrevWorktree(worktree)
    setSquash(true)
    setRemoveAfterMerge(true)
    setEditedMessage(null)
  }

  // Default commit message for the current branch/squash combination（旧模态 defaultMessage 同值；
  // chrome 文案口径见文件头注——SSOT 中文硬编码，分支名是数据）。
  const defaultMessage = (branch: string | null, nextSquash: boolean): string => {
    if (!branch) return ''
    return nextSquash ? `压缩合并分支 '${branch}'` : `合并分支 '${branch}'`
  }
  const message = editedMessage ?? defaultMessage(worktree?.branch ?? null, squash)

  const handleMerge = (): void => {
    if (!worktree) return
    void onMerge(worktree.path, {
      squash,
      message: message.trim(),
      removeAfterMerge,
    }).then((ok) => {
      if (ok) onClose()
    })
  }

  if (!worktree) return null

  return (
    <CanvasHost>
      <DialogLayer id="dlgMergeWorktree" open ariaLabel="合并工作树" onClose={onClose}>
        <h3>合并工作树</h3>
        <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
          {/* branch → base 概要行（旧模态同信息；原语换 .rulechip + mono，提交数是真实 ahead）。 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="rulechip" style={{ fontFamily: 'var(--font-mono)' }}>{worktree.branch}</span>
            <span style={{ color: 'var(--on-surface-var)' }}>→</span>
            <span className="rulechip" style={{ fontFamily: 'var(--font-mono)' }}>{baseBranch}</span>
            <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--on-surface-var)' }}>
              {`${worktree.ahead} 个提交`}
            </span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
            <button
              className={cx('switch', squash && 'on')}
              role="switch"
              aria-checked={squash}
              aria-label="压缩提交"
              onClick={() => setSquash(!squash)}
            >
              <span className="thumb" />
            </button>
            压缩提交
          </label>
          <div style={{ fontSize: '12px', color: 'var(--on-surface-var)' }}>
            {`将全部 ${worktree.ahead} 个提交合并为 ${baseBranch} 上的单个提交`}
          </div>
          <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }} htmlFor="merge-worktree-message">提交信息</label>
          <textarea
            id="merge-worktree-message"
            className="tfield"
            style={{ height: 'auto', minHeight: '64px', padding: '8px 12px', resize: 'vertical' }}
            value={message}
            onChange={(e) => {
              setEditedMessage(e.target.value)
            }}
            rows={2}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
            <button
              className={cx('switch', removeAfterMerge && 'on')}
              role="switch"
              aria-checked={removeAfterMerge}
              aria-label="合并后清理"
              onClick={() => setRemoveAfterMerge(!removeAfterMerge)}
            >
              <span className="thumb" />
            </button>
            合并后清理
            <span style={{ fontSize: '12px', color: 'var(--on-surface-var)' }}>合并完成后移除工作树并删除其分支</span>
          </label>
        </div>
        <div className="dlg-actions">
          <Btn variant="text" data-dlg-close="">取消</Btn>
          <Btn variant="filled" disabled={isMerging || !message.trim()} onClick={handleMerge}>
            {isMerging ? '正在合并...' : squash ? '压缩并合并' : '合并'}
          </Btn>
        </div>
      </DialogLayer>
    </CanvasHost>
  )
}

// ---------------- GitRemoveWorktreeDialog（表单模式合成；无设计稿直画） ----------------

export type GitRemoveWorktreeDialogProps = {
  /** Worktree being removed; null keeps the dialog closed. */
  worktree: WorktreeInfo | null
  isRemoving: boolean
  onClose: () => void
  onRemove: (worktreePath: string, options: RemoveWorktreeOptions) => Promise<boolean>
}

export function GitRemoveWorktreeDialog({
  worktree, isRemoving, onClose, onRemove,
}: GitRemoveWorktreeDialogProps): JSX.Element | null {
  const [deleteBranch, setDeleteBranch] = useState(true)
  const [force, setForce] = useState(false)
  // 打开/换目标复位两开关（旧模态 worktree 效应同语义）——渲染期守卫 setState（同上，不经 effect）。
  const [prevWorktree, setPrevWorktree] = useState<WorktreeInfo | null>(null)
  if (worktree !== prevWorktree) {
    setPrevWorktree(worktree)
    if (worktree) {
      setDeleteBranch(true)
      setForce(false)
    }
  }

  const handleRemove = (): void => {
    if (!worktree) return
    void onRemove(worktree.path, { force, deleteBranch }).then((ok) => {
      if (ok) onClose()
    })
  }

  if (!worktree) return null

  const isDirty = worktree.changedFileCount > 0

  return (
    <CanvasHost>
      <DialogLayer id="dlgRemoveWorktree" open role="alertdialog" ariaLabel="移除工作树" onClose={onClose}>
        <h3>移除工作树</h3>
        <div className="dlg-body">
          {`移除 ${worktree.branch ?? '分离头指针'} 的工作树？其文件夹将被删除，关联的项目将被归档——聊天会话仍可恢复。`}
        </div>
        {isDirty && (
          <div className="dlg-body" style={{ marginTop: '8px', color: 'var(--warn)' }}>
            {`此工作树有 ${worktree.changedFileCount} 处未提交的更改将丢失。`}
          </div>
        )}
        <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
          {worktree.branch && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
              <button
                className={cx('switch', deleteBranch && 'on')}
                role="switch"
                aria-checked={deleteBranch}
                aria-label="同时删除分支"
                onClick={() => setDeleteBranch(!deleteBranch)}
              >
                <span className="thumb" />
              </button>
              同时删除分支
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{worktree.branch}</span>
            </label>
          )}
          {isDirty && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
              <button
                className={cx('switch', force && 'on')}
                role="switch"
                aria-checked={force}
                aria-label="放弃未提交的更改"
                onClick={() => setForce(!force)}
              >
                <span className="thumb" />
              </button>
              放弃未提交的更改
            </label>
          )}
        </div>
        <div className="dlg-actions">
          <Btn variant="text" data-dlg-close="">取消</Btn>
          <Btn variant="err" disabled={isRemoving || (isDirty && !force)} onClick={handleRemove}>
            {isRemoving ? '正在移除...' : '移除'}
          </Btn>
        </div>
      </DialogLayer>
    </CanvasHost>
  )
}
