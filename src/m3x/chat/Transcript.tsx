// src/m3x/chat/Transcript.tsx —— 转录区（任务 5.2）。SSOT L1181–1253 的 DOM 逐字契约：
// .chat-inner#transcript 容器、#btnLoadEarlier（L1182）、msg-user（u-actions：fork L1185、
// 编辑并重发 L1186）、msg-ai（ava + .md + msg-actions + 工具卡）、流式占位 #msgStream 结构
// （L1248，随演示的 rich-more 组一起进 DOM）。样式全部来自切片 s06-chat.css，组件零样式规则。
// 滚动与分页的所有权不变：滚动容器是 .chat-scroll#chatScroll（ChatPane），Transcript 只画内容。
// W1-e 小批①（转录行类补稿进产品 2026-12-10）：压缩分隔行（message.compact，C08）与任务
// 通知行（message.isTaskNotification，C09）是**不带头像的独立事件行**（sup-01 迁入段里
// .cmp-block / .tn-row 是 .msg-ai 的兄弟、#transcript 的直接孩子）——groupTurns 给它们单列
// event 回合，行本体 = 本文件的两个行级组件（补稿 CompactionSup / TaskNotificationSup 的
// 行级形态，DOM 类结构照 sup-01 迁入段；产品行不带 .sup 包装类——c15 chip 的类名归一先例，
// 可见性由「数据在场才渲染」承载，data-sup 不吃行可见性，supState.ts 头注「W1-e 小批①」段）。
// 压缩行的胶囊文案 = 服务端 message.content 透传（claude CLI 的 Compacted · manual · … 事实
// 串——CompactionSup 头注①的「透传 vs 结构化中文格式化」归本批裁决：透传，不显示假数据），
// 空 content 回退 misc.compacted 同语义的「已压缩」（旧壳 MessageComponent 同款回退）；摘要
// （compactSummary）走 <details> 原生开合 + Md 真实管线渲染。通知行状态色与徽标按 taskStatus
// 派生（completed 绿态，其余琥珀态——锚点 MessageComponent.tsx:192-199 的同款归并语义）。
import type { ChatMessage } from '@/shared/types'
import { Md } from '@/m3x/chat/Md'
import { Icon } from '@/m3x/ui/Icon'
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

type Turn = { kind: 'user' | 'ai' | 'event'; messages: TranscriptMessage[] }

/** 仅合并相邻非 user 侧（assistant/tool）消息为同一 .ai-body 转录行（SSOT L1189–1245）；
    user 消息每条独立成 Turn，避免连续用户消息被合并后静默丢弃。
    W1-e 小批①：压缩分隔行与任务通知行单列 event 回合——它们是 #transcript 的直接孩子
    （不进 .ai-body、不合并；sup-01 迁入段的行位），且自身就是回合分隔（后续消息不再并入
    前一个 ai 回合，与设计稿的叙事序一致）。 */
const groupTurns = (messages: ReadonlyArray<TranscriptMessage>): Turn[] => {
  const turns: Turn[] = []
  for (const message of messages) {
    if (message.type === 'user') {
      turns.push({ kind: 'user', messages: [message] })
      continue
    }
    if (message.compact || message.isTaskNotification) {
      turns.push({ kind: 'event', messages: [message] })
      continue
    }
    const last = turns[turns.length - 1]
    if (last && last.kind === 'ai') last.messages.push(message)
    else turns.push({ kind: 'ai', messages: [message] })
  }
  return turns
}

// —— W1-e 小批①：事件行（C08 压缩分隔行 / C09 任务通知行）——
// 行级 DOM 照 sup-01 迁入段（CompactionSup 的 CmpRow / TaskNotificationSup 的 TnRow），
// 产品行不带 .sup 包装类（c15 chip 先例）；数据换算照逻辑锚点
// （MessageComponent.tsx:162-199 / useChatMessages 的 compact 归并与 taskStatus 语义）。

/** C08 压缩分隔行：done → role=separator（aria-label 必带）、running/failed → role=status
    （running 带 aria-live=polite——补稿 CompactionRowData 的契约字段）；胶囊类随 phase 派生
    （done 中性 / running 脉冲 / failed 高对比——s22-sup 切片职责）。 */
function CompactionEventRow({ message }: { message: TranscriptMessage }) {
  const phase = message.compact?.phase === 'running' || message.compact?.phase === 'failed' ? message.compact.phase : 'done'
  const summary = typeof message.compactSummary === 'string' ? message.compactSummary.trim() : ''
  return (
    <div
      className="cmp-block"
      role={phase === 'done' ? 'separator' : 'status'}
      aria-label={phase === 'done' ? '上下文压缩记录' : undefined}
      aria-live={phase === 'running' ? 'polite' : undefined}
    >
      <div className="cmp-line">
        <span className={`cmp-pill${phase !== 'done' ? ` ${phase}` : ''}`}>
          <span className="cmp-dot" aria-hidden="true"></span>
          <span className="cmp-txt">{String(message.content ?? '').trim() || '已压缩'}</span>
        </span>
      </div>
      {summary.length > 0 && (
        <details className="cmp-details">
          <summary className="cmp-summary">
            <Icon id="i-chev-r" />
            <span>完整摘要</span>
          </summary>
          <div className="cmp-summary-body">
            <Md>{summary}</Md>
          </div>
        </details>
      )}
    </div>
  )
}

/** C09 任务通知行：taskStatus === 'completed' 走绿态（.ok），其余琥珀态（.warn）——锚点的
    归并语义（failed 沿用琥珀态不单独分流，补稿头注②）；状态徽标按 completed 派生
    （已完成 / 已中止——批准草案的色弱可读形态）。 */
function TaskNotificationEventRow({ message }: { message: TranscriptMessage }) {
  const completed = message.taskStatus === 'completed'
  return (
    <div className={`tn-row ${completed ? 'ok' : 'warn'}`} role="status">
      <span className="tn-dot" aria-hidden="true"></span>
      <span className="tn-tag">{completed ? '已完成' : '已中止'}</span>
      <span className="tn-text">{String(message.content ?? '')}</span>
    </div>
  )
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
        ) : turn.kind === 'event' ? (
          turn.messages[0].compact ? (
            <CompactionEventRow key={turn.messages[0].toolId ?? `cmp-${index}`} message={turn.messages[0]} />
          ) : (
            <TaskNotificationEventRow key={turn.messages[0].toolId ?? `tn-${index}`} message={turn.messages[0]} />
          )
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
