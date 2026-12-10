import { useEffect, useMemo, useRef, useState } from 'react'

import { sanitizeBranchForFolder } from '@/modules/git-panel/modals/NewWorktreeModal'
import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { Btn } from '@/m3x/ui/Btn'
import { cx } from '@/m3x/ui/cx'

export type WorktreeDialogProps = {
  open: boolean
  /** 分支名初值（SSOT 静态稿的 value="feat/expressive-ui"；产品入口随第 6 期 git 面板传真值）。 */
  branch: string
  /** 默认基于分支（旧 NewWorktreeModal.baseBranch 语义：主 worktree 检出的分支）。 */
  base: string | null
  branches: string[]
  /** 仓库根。旧模态用仓库名拼预览前缀；SSOT 的目标文件夹前缀是字面量「…/worktrees/」（L1695），
      DOM 契约逐字照它渲染——本 prop 按 plan 的签名保留，第 6 期并轨 git 侧流程时作真值来源。 */
  repositoryRoot: string
  onClose: () => void
  /** App 注入 git 侧创建流程（与旧 NewWorktreeModal.onCreate 同一服务端端点：api.worktrees.create，
      openAfter 时 api.worktrees.open）；返回 true = 创建成功 → 关闭（旧模态同语义）。 */
  onCreate: (branch: string, base: string | null, openAfter: boolean) => Promise<boolean>
}

// 第 7 期任务 3：新建 worktree 对话框（SSOT L1685–1698 的 #dlgWorktree 逐元素转录）。
// 容器 = 任务 1 的 DialogLayer（焦点陷阱 / Esc / 滚动锁 / scrim 与 [data-dlg-close] 关闭都在那里，
// 状态关闭经 onClose——App 里是 dialogs.closeDialog('worktree')）。
// 分支名 → 文件夹名预览用 NewWorktreeModal 导出的同一份 sanitizeBranchForFolder（逻辑复用不改）；
// 预览格式照 SSOT 字面量「…/worktrees/<folder>」。创建 / 基于 / 创建后打开的选中态在对话框内自持
// （plan 的 props 只有初值；旧模态的 isOpen 效应语义同款：每次打开按 props 重置一次）。
// 产品入口 = git 面板的 btnWtNew（SSOT L2688，第 6 期）——本树未并轨，入口未触发属登记表现状。
export function WorktreeDialog({ open, branch, base, branches, onClose, onCreate }: WorktreeDialogProps) {
  const [branchName, setBranchName] = useState(branch)
  const [baseBranch, setBaseBranch] = useState(() => (base && branches.includes(base) ? base : branches[0] ?? ''))
  const [openAfter, setOpenAfter] = useState(true)
  // 创建中 busy 守卫（C20 评审 P2 跟进：旧 NewWorktreeModal isCreating 禁用的 DOM 中性等价——
  // 请求在飞不重复派发，重开沿复位；不改 DOM 契约，不挂 disabled 属性）。
  const [isCreating, setIsCreating] = useState(false)
  const wasOpenRef = useRef(false)

  // 打开边沿（open: false→true）重置 branchName / openAfter，open 期间父级重渲染（如传入新
  // branches 引用）不抹除用户输入；base 归一保留原依赖（与旧 NewWorktreeModal.tsx:46-56 同语义）。
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      return
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true
      setBranchName(branch)
      setOpenAfter(true)
      setIsCreating(false)
    }
    setBaseBranch(base && branches.includes(base) ? base : branches[0] ?? '')
  }, [open, branch, base, branches])

  const trimmedBranch = branchName.trim()
  const branchExists = branches.includes(trimmedBranch)

  // 目标文件夹预览：真 sanitizeBranchForFolder（与旧模态同一份函数，逐字符一致）；
  // 前缀照 SSOT L1695 字面量（旧模态的「<仓库名>-worktrees/」格式不采用——DOM 契约以 SSOT 为准）。
  const folderPreview = useMemo(() => {
    const folder = sanitizeBranchForFolder(trimmedBranch)
    return folder ? `…/worktrees/${folder}` : null
  }, [trimmedBranch])

  const handleCreate = () => {
    if (!trimmedBranch || isCreating) return
    // 旧模态同语义：既有分支直接挂 worktree（base 传 null），新分支才带基于分支；成功 → 关闭。
    setIsCreating(true)
    void onCreate(trimmedBranch, branchExists ? null : baseBranch || null, openAfter).then((ok) => {
      if (ok) onClose()
    }).finally(() => {
      setIsCreating(false)
    })
  }

  return (
    <DialogLayer id="dlgWorktree" open={open} ariaLabel="新建 worktree" onClose={onClose}>
      <h3>新建 worktree</h3>
      <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
        <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }}>分支名</label>
        <input
          className="tfield"
          value={branchName}
          onChange={(e) => setBranchName(e.target.value)}
          onKeyDown={(e) => {
            // Enter 创建（旧 NewWorktreeModal 同行为，C20 评审 P2 跟进恢复；Esc 归 DialogLayer
            // capture 链，这里不重复处理）。
            if (e.key === 'Enter') {
              e.preventDefault()
              handleCreate()
            }
          }}
          name="wtBranch"
          aria-label="分支名"
        />
        <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }}>基于</label>
        <select
          className="m3-select"
          style={{ width: '100%' }}
          name="wtBase"
          aria-label="基于分支"
          value={baseBranch}
          onChange={(e) => setBaseBranch(e.target.value)}
        >
          {branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }}>目标文件夹</label>
        {folderPreview && <div className="rulechip" style={{ alignSelf: 'flex-start' }}>{folderPreview}</div>}
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
          <button
            className={cx('switch', openAfter && 'on')}
            role="switch"
            aria-checked={openAfter}
            aria-label="创建后打开"
            onClick={() => setOpenAfter(!openAfter)}
          >
            <span className="thumb" />
          </button>
          创建后打开
        </label>
      </div>
      <div className="dlg-actions">
        <Btn variant="text" data-dlg-close="">取消</Btn>
        <Btn variant="filled" data-demo="" onClick={handleCreate}>创建</Btn>
      </div>
    </DialogLayer>
  )
}
