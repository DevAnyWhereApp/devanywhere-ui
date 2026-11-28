import type { ReactNode } from 'react'

import { Btn } from '@/m3x/ui/Btn'

type ConfirmDialogProps = {
  id: string                  // .dialog-layer 的 id
  open?: boolean
  ariaLabel: string
  titleId: string
  title: ReactNode
  body: ReactNode
  cancelLabel: ReactNode
  confirmLabel: ReactNode
  confirmId?: string
  onCancel?: () => void
  onConfirm?: () => void
}

// 确认对话框（SSOT 的 #dlgConfirm，L1671–1678）：遮罩 + 居中的 .dlg[role=alertdialog]。
// 焦点陷阱与 Esc 在第 7 期接进通用的对话框容器；这里只管结构。
export const ConfirmDialog = ({
  id, open, ariaLabel, titleId, title, body, cancelLabel, confirmLabel, confirmId, onCancel, onConfirm,
}: ConfirmDialogProps) => (
  <div className={`dialog-layer${open ? ' open' : ''}`} id={id}>
    <div className="dlg-scrim" data-dlg-close="" onClick={onCancel} />
    <div className="dlg" role="alertdialog" aria-modal="true" aria-label={ariaLabel}>
      <h3 id={titleId}>{title}</h3>
      <div className="dlg-body">{body}</div>
      <div className="dlg-actions">
        <Btn variant="text" data-dlg-close="" onClick={onCancel}>{cancelLabel}</Btn>
        <Btn variant="err" id={confirmId} onClick={onConfirm}>{confirmLabel}</Btn>
      </div>
    </div>
  </div>
)
