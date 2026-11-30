import type { ReactNode } from 'react'

import { DialogLayer } from '@/m3x/overlays/DialogLayer'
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

// 确认对话框（SSOT 的 #dlgConfirm，L1676–1681）：遮罩 + 居中的 .dlg[role=alertdialog]。
// 第 7 期起由 DialogLayer 承载（焦点陷阱 / Esc / 滚动锁 / [data-dlg-close] 与 scrim 关闭都在容器里），
// 这里只管内容结构——DOM 输出不变（ov.confirm 对账 12 例是硬门禁）。Esc / scrim / 取消钮统一走
// DialogLayer 的 onClose → onCancel（状态关闭，App 里是 canvas.cancelDelete）；确认钮不关容器
// （confirmDelete 的成败语义在持有者，§7.5 任务 7.3 复审）。
export const ConfirmDialog = ({
  id, open, ariaLabel, titleId, title, body, cancelLabel, confirmLabel, confirmId, onCancel, onConfirm,
}: ConfirmDialogProps) => (
  <DialogLayer id={id} open={open === true} role="alertdialog" ariaLabel={ariaLabel} onClose={() => onCancel?.()}>
    <h3 id={titleId}>{title}</h3>
    <div className="dlg-body">{body}</div>
    <div className="dlg-actions">
      <Btn variant="text" data-dlg-close="">{cancelLabel}</Btn>
      <Btn variant="err" id={confirmId} onClick={onConfirm}>{confirmLabel}</Btn>
    </div>
  </DialogLayer>
)
