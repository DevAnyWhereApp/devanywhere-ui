// src/m3x/chat/queue/AttachRow.tsx —— 附件行（任务 5.5）。SSOT L1276 的 #attRow DOM 契约：
// chip x（文件名文本节点 + cx 移除钮，L115–121 切片）。显隐是内联 display（静息 none →
// L2552 btnAttach 置 flex——不走 class，对账 W1 比内联样式，与 permcard 同一落法）。
// 移除回调带 index（谁被点由接线层决定；拖放入口与上传是 useChatComposerState.ts:708 的
// react-dropzone 逻辑层语义，本任务不动）。
import { Icon } from '@/m3x/ui/Icon'

type AttachRowProps = {
  /** 内联 display：静息 none（SSOT L1276），呈现 flex（L2552）。 */
  visible?: boolean
  /** chip 文本（文件名）；顺序即 DOM 序。 */
  attachments: ReadonlyArray<string>
  /** cx 移除钮（L1276 的 aria-label 逐字）；回调带 chip 下标。 */
  onRemove?: (index: number) => void
}

export function AttachRow({ visible = false, attachments, onRemove }: AttachRowProps) {
  return (
    <div className="att-row" id="attRow" style={{ display: visible ? 'flex' : 'none' }}>
      {attachments.map((name, index) => (
        // key 用下标合成（评审 P3-b）：同名文件两枚 chip 时 key={name} 会重复（移除钮按
        // 下标寻址，顺序即 DOM 序——合成键不改变任何行为，只消重）。
        <span key={`${index}-${name}`} className="chip x">
          {name}
          {/* SSOT 的 button 无 type 属性——DOM 逐字优先，不加 type="button" */}
          <button className="cx" aria-label="移除附件" onClick={() => onRemove?.(index)}>
            <Icon id="i-close" size={14} />
          </button>
        </span>
      ))}
    </div>
  )
}
