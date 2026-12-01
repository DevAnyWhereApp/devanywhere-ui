// src/m3x/chat/composer/TokenChip.tsx —— 用量 Token chip（任务 5.7）。SSOT L1315 的 DOM 契约：
// tchip#tokenChip（i-token + span 数值 + title 逐字）。点击语义 = SSOT L2553 的 openDlg('#dlgCost')，
// 对齐逻辑层 showCostModal（useChatComposerState 返回值；/cost 同源）——对话框本体是任务 8 的
// CostDialog，本组件只派发回调（PermCard 纪律：snack/开 dlg 归接线层）。
import { Icon } from '@/m3x/ui/Icon'

type TokenChipProps = {
  /** span 的用量文本（SSOT 演示 12.4k；接线层传真实用量）。 */
  label?: string
  /** title 逐字（SSOT L1315）；缺省按演示值。 */
  title?: string
  /** 点击（接线层语义键：showCostModal / openDlg('#dlgCost')）。 */
  onShowCost?: () => void
}

export const TokenChip = ({
  label = '12.4k',
  title = '已用量 12.4k · 点击打开 /cost',
  onShowCost,
}: TokenChipProps) => (
  <button className="tchip" id="tokenChip" title={title} onClick={() => onShowCost?.()}>
    <Icon id="i-token" />
    <span>{label}</span>
  </button>
)
