import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

export type RenameDialogProps = {
  open?: boolean
  /** 预填的当前标题（open 翻转为 true 时写进草稿并全选；Node article title 口径：title（项目名））。 */
  title: string
  /** 取消（取消钮 / scrim / Esc）：关闭不保存。 */
  onCancel?: () => void
  /** 保存（Enter / #renameSave）：交草稿给既有 renameSessionPure 消费链，trim 在纯函数里。 */
  onSave?: (summary: string) => void
}

// 重命名会话对话框（补稿件 sup-02 L544-555 的 #dlgRename，CP4 2026-11-30 批准；SSOT 无对应标记）。
// 与 #dlgConfirm / #dlgWorktree 同构（.dialog-layer/.dlg/.tfield/.dlg-actions/.btn-filled/.btn-text/
// .t-label-s 全是 SSOT 既有基元，零新增 CSS）；id/class/属性/静态文案逐个取自 sup-02，开合走
// .dialog-layer.open 切片规则（ConfirmDialog 同款，不抄设计稿冗余的 style="display:flex"）。
// 预填全选 = sup-02 openSup 的 field.focus()+field.select()；Esc 在输入框上就地接（stopPropagation，
// 设计稿同款），全局 Esc 链第④条在 App 的 onDialogClose 里分发（第 7 期才统一 keyboard 链）。
export const RenameDialog = ({ open, title, onCancel, onSave }: RenameDialogProps) => {
  const [draft, setDraft] = useState(title)
  // sup-02 openSup('c30-rename')：打开时预填当前标题（重置残留草稿）。草稿重置走「渲染期受守卫的
  // setState」官方模式（App.tsx 的 l1Sticky 同款，避开 set-state-in-effect 提示、lint 基线不增长）：
  // 开→关→重开（同目标）与开着换目标两个守卫都归到 setDraft(title)。
  const [lastOpen, setLastOpen] = useState(open)
  const [lastTitle, setLastTitle] = useState(title)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) setDraft(title)
  }
  if (open && title !== lastTitle) {
    setLastTitle(title)
    setDraft(title)
  }
  const fieldRef = useRef<HTMLInputElement | null>(null)

  // focus + 全选（sup-02 的 field.focus()+field.select()）：open 翻转与首挂即开（固定装置直出）都覆盖。
  useEffect(() => {
    if (!open) return
    const field = fieldRef.current
    field?.focus()
    field?.select()
  }, [open])

  const onFieldKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onSave?.(draft)
    if (e.key === 'Escape') {
      e.stopPropagation()
      onCancel?.()
    }
  }

  return (
    <div className={`dialog-layer${open ? ' open' : ''}`} id="dlgRename">
      <div className="dlg-scrim" data-dlg-close="" id="renameScrim" onClick={onCancel} />
      <div className="dlg" role="dialog" aria-modal="true" aria-label="重命名会话">
        <h3 id="renameTitle">重命名会话</h3>
        <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
          <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }} htmlFor="renameField">会话标题</label>
          <input
            ref={fieldRef}
            className="tfield"
            id="renameField"
            value={draft}
            aria-label="会话标题"
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onFieldKeyDown}
          />
          <div style={{ fontSize: '12px', color: 'var(--on-surface-var)' }}>Enter 保存 · Esc 取消</div>
        </div>
        <div className="dlg-actions">
          <button className="btn btn-text" data-dlg-close="" onClick={onCancel}>取消</button>
          <button className="btn btn-filled" id="renameSave" onClick={() => onSave?.(draft)}>保存</button>
        </div>
      </div>
    </div>
  )
}
