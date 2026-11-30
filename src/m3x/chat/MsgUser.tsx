// src/m3x/chat/MsgUser.tsx —— 转录的用户行（任务 5.2）。SSOT L1183–1186 逐字契约：
// .msg-user 内是纯文本（不渲染 markdown）+ 隐藏的 svg（L1184 原样）+ .u-actions 两钮
// （fork L1185「Fork 此消息为新会话分支」、编辑并重发 L1186「编辑并重发」——title/aria
// 逐字取自 SSOT）。样式来自切片（.msg-user / .u-actions / .icon-btn），组件零样式规则。
import type { TranscriptMessage } from '@/m3x/chat/Transcript'
import { Icon } from '@/m3x/ui/Icon'

type MsgUserProps = {
  message: TranscriptMessage
  onFork?: (message: TranscriptMessage) => void
  onEditResend?: (message: TranscriptMessage) => void
}

export function MsgUser({ message, onFork, onEditResend }: MsgUserProps) {
  return (
    <div className="msg-user">
      {String(message.content || '')}
      <svg className="ic s16" style={{ display: 'none' }} />
      <span className="u-actions">
        <button
          className="icon-btn small"
          data-uact="fork"
          title="Fork 此消息为新会话分支"
          aria-label="Fork"
          onClick={onFork ? () => onFork(message) : undefined}
        >
          <Icon id="i-fork" size={16} />
        </button>
        <button
          className="icon-btn small"
          data-uact="resend"
          title="编辑并重发"
          aria-label="编辑并重发"
          onClick={onEditResend ? () => onEditResend(message) : undefined}
        >
          <Icon id="i-edit" size={16} />
        </button>
      </span>
    </div>
  )
}
