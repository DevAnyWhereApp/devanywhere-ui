// src/m3x/chat/Transcript.tsx —— 转录区（任务 5.2）。SSOT L1181–1253 的 DOM 逐字契约：
// .chat-inner#transcript 容器、#btnLoadEarlier（L1182）、msg-user（u-actions：fork L1185、
// 编辑并重发 L1186）、msg-ai（ava + .md + msg-actions + 工具卡）、流式占位 #msgStream 结构
// （L1248，随演示的 rich-more 组一起进 DOM）。样式全部来自切片 s06-chat.css，组件零样式规则。
// 滚动与分页的所有权不变：滚动容器是 .chat-scroll#chatScroll（ChatPane），Transcript 只画内容。
import type { ChatMessage } from '@/shared/types'
import { MsgAi } from '@/m3x/chat/MsgAi'
import { MsgUser } from '@/m3x/chat/MsgUser'

/** 工具卡的 SSOT 呈现字段（任务 5.3 的 variants.ts 接管前，由演示数据逐字携带）。 */
export type DemoToolCard = {
  /** tc-ic 的 sprite id。 */
  ic: string
  /** tc-sub 文本（逐字，含 SSOT 的前导空格）。 */
  sub?: string
  /** diff-badges（Edit 卡的 +6 / −2）。 */
  diffBadges?: ReadonlyArray<{ add?: string; del?: string }>
  /** tc-badge 徽标。 */
  badge?: { kind: 'ok' | 'run' | 'bad'; label: string }
  /** tc-cmd 单行。 */
  cmd?: string
  /** tc-out 行（可多行）。 */
  out?: ReadonlyArray<string>
  /** .diff 块（Edit 卡）。 */
  diff?: ReadonlyArray<{ kind: 'hunk' | 'add' | 'del' | 'ctx'; text: string }>
  /** Checklist 卡的 todo 行。 */
  todos?: ReadonlyArray<{ state: 'done' | 'doing' | 'todo'; text: string; tag: string }>
  /** wavy 进度（Checklist 卡）。 */
  wavy?: { value: number; label: string; ariaLabel: string }
  /** plan-card（ExitPlanMode 的呈现，无 tc-head）。 */
  plan?: { title: string; items: ReadonlyArray<string> }
}

/** 转录消息：useChatMessages 的消息形状 + 演示呈现字段（index signature 携带）。 */
export type TranscriptMessage = ChatMessage & {
  demoCard?: DemoToolCard
  /** 演示转录里「更早的工具卡」（SSOT rich-more 组）；真实会话不携带。 */
  demoRichMore?: boolean
}

export type TranscriptProps = {
  messages: ReadonlyArray<TranscriptMessage>
  /** 有更早的分页段时显示 #btnLoadEarlier（SSOT L1182）。 */
  hasMore?: boolean
  onLoadEarlier?: () => void
  onFork?: (message: TranscriptMessage) => void
  onEditResend?: (message: TranscriptMessage) => void
  onCopyMd?: (message: TranscriptMessage) => void
  onCopyText?: (message: TranscriptMessage) => void
}

type Turn = { kind: 'user' | 'ai'; messages: TranscriptMessage[] }

/** 仅合并相邻非 user 侧（assistant/tool）消息为同一 .ai-body 转录行（SSOT L1189–1245）；
    user 消息每条独立成 Turn，避免连续用户消息被合并后静默丢弃。 */
const groupTurns = (messages: ReadonlyArray<TranscriptMessage>): Turn[] => {
  const turns: Turn[] = []
  for (const message of messages) {
    if (message.type === 'user') {
      turns.push({ kind: 'user', messages: [message] })
      continue
    }
    const last = turns[turns.length - 1]
    if (last && last.kind === 'ai') last.messages.push(message)
    else turns.push({ kind: 'ai', messages: [message] })
  }
  return turns
}

export function Transcript({
  messages,
  hasMore,
  onLoadEarlier,
  onFork,
  onEditResend,
  onCopyMd,
  onCopyText,
}: TranscriptProps) {
  return (
    <div className="chat-inner" id="transcript">
      {hasMore && (
        <button
          className="btn btn-outlined sm"
          id="btnLoadEarlier"
          style={{ alignSelf: 'center' }}
          title="滚动近顶自动分页"
          onClick={onLoadEarlier}
        >
          加载更早消息
        </button>
      )}
      {groupTurns(messages).map((turn, index) =>
        turn.kind === 'user' ? (
          <MsgUser
            key={turn.messages[0].toolId ?? index}
            message={turn.messages[0]}
            onFork={onFork}
            onEditResend={onEditResend}
          />
        ) : (
          <MsgAi
            key={turn.messages[0].toolId ?? index}
            messages={turn.messages}
            onCopyMd={onCopyMd}
            onCopyText={onCopyText}
          />
        ),
      )}
    </div>
  )
}
