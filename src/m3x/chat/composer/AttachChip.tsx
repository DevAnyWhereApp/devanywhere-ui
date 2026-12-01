// src/m3x/chat/composer/AttachChip.tsx —— 附件入口 chip（任务 5.7）。SSOT L1314 的 DOM 契约：
// tchip#btnAttach（aria「添加附件」逐字，i-clip）。SSOT L2552 的点击语义（attRow 置 display:flex
// + snack）归接线层——attRow 本体是任务 5.5 的 AttachRow（comp-top 插槽），选择器/拖放入口是
// useChatComposerState.ts:708 的 react-dropzone 逻辑层语义（任务 9 接线时经 openAttachmentPicker）。
import { Icon } from '@/m3x/ui/Icon'

type AttachChipProps = {
  /** aria-label 逐字（SSOT L1314）。 */
  ariaLabel?: string
  /** 点击（接线层语义键：开附件选择器/演示附件行）。 */
  onAttachPicker?: () => void
}

export const AttachChip = ({ ariaLabel = '添加附件', onAttachPicker }: AttachChipProps) => (
  <button className="tchip" id="btnAttach" aria-label={ariaLabel} onClick={() => onAttachPicker?.()}>
    <Icon id="i-clip" />
  </button>
)
