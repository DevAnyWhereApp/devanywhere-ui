// src/m3x/chat/MsgAi.tsx —— 转录的 AI 行（任务 5.2）。SSOT L1189–1252 逐字契约：
// .msg-ai（.ava + .ai-body）内按序放 .md 段（Md 组件，真实管线渲染）、.msg-actions
// 两钮（data-copy=md/text，L1193–1194；任务 5.8 起由 MsgActions 组件挂出——copied 态
// 与 copy-seg 格式段在其内）、工具卡（toolcard 家族，L1197 起）、rich-more 组
// （「更早的工具卡」L1206–1251，含流式占位 #msgStream（L1248–1251）与 Bash 卡宿主
// #demoBashHost）。样式来自切片，组件零样式规则；.toolcard.open 的开合沿用 SSOT
// bindTranscript 的 class-即-状态语义（Esc 纪律：classList 即状态的层维持 DOM 检测）。
// W1-b（Chat 产品接线批）接线：工具卡改由变体注册表（chat/tools/ToolCard.tsx，任务 5.3
// 已对账）接管——真实会话的工具行按 toolConfigs 的 input.type 映射变体（diff / Checklist /
// plan / 分组 / 通用；5.9 的加载中/出错形态随注册表卡的 run/bad 既有形态接上，不新画），
// demoCard 独占路径退役。演示路径保留：demoCard 在场的行逐字走演示卡（固定装置逐字符
// 断言保真；demo 数据在场即演示路径的拆分语义同 8b-1 的 demo={} 先例）。连续同名真实行
// 按 ToolGroupContainer 语义收进分组卡——groupConsecutiveTools 既有导出（旧壳
// ChatMessagesPane 同一数据变换），分组只收非 subagent 容器的真实行。
// W1-e 小批①（转录行类补稿进产品 2026-12-10）接线：① 子代理容器行（isSubagentContainer，
// 此前在注册表路径里跳过不可见）→ tools/SubagentCard 的产品卡（C05，sup-01 迁入段类结构）；
// ② 思考行（isThinking）→ C06 推理卡（.toolcard.tc-reason：折叠 + 点按展开正文与复制钮——
// 秒数未知时按锚点 Reasoning duration=undefined 分支的中文呈现「思考了片刻」）；③ 记忆引用
// （memoryCitations）→ 正文/卡之后的 .mc-wrap 脚注（C07，锚点 MessageComponent.tsx:381-385
// 的挂位：普通回复与计划卡双挂载——卡路径在 ToolCardList 里带）。行级 DOM 类结构照 sup-01
// 迁入段 C05/C06/C07；产品行不带 .sup 包装类（c15 chip 先例——可见性由「数据在场才渲染」
// 承载，data-sup 不吃行可见性，supState.ts 头注「W1-e 小批①」段）。
// C06 的另外两形态不在产品行族：路径 B（回答前置伴随推理 message.reasoning）的转换层
// normalizedToChatMessages 不携带 reasoning 字段（逻辑层只读，字段缺口申报报告）、路径流式
// （shimmer/caret）的思考增量流通道未建——两形态的对账载体在固定装置 override（supState.ts
// 头注「W1-e 小批①」段），产品只在真实可产生的形态上接线。
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

import type { MemoryCitation } from '@/shared/types'
import { copyTextToClipboard } from '@/shared/utils'
import { groupConsecutiveTools, isToolGroupItem } from '@/modules/chat/utils/toolGrouping'
import type { TranscriptMessage } from '@/m3x/chat/Transcript'
import { ToolCard, ToolGroupCard } from '@/m3x/chat/tools/ToolCard'
import { SubagentCard } from '@/m3x/chat/tools/SubagentCard'
import { Md } from '@/m3x/chat/Md'
import { MsgActions } from '@/m3x/chat/MsgActions'
import { Icon } from '@/m3x/ui/Icon'

type MsgAiProps = {
  messages: ReadonlyArray<TranscriptMessage>
  providerIcon?: string
  onCopyMd?: (message: TranscriptMessage) => void
  onCopyText?: (message: TranscriptMessage) => void
}

// SSOT bindTranscript（L2427–2431）同款：data-toggle 点按开合 .open（class-即-状态）。
const toggleCard = (event: React.MouseEvent<HTMLButtonElement>) => {
  event.currentTarget.closest('.toolcard')?.classList.toggle('open')
}

const DIFF_SIGNS = { add: '+', del: '−' } as const

/** 工具卡的 SSOT DOM（demoCard 逐字驱动；plan-card 无 tc-head，直接 .plan-card）。
    W1-b 起仅供演示路径（demoCard 在场的行）；真实行走注册表（ToolCardList）。 */
function DemoToolCard({ message }: { message: TranscriptMessage }) {
  const card = message.demoCard
  if (!card) return null
  if (card.plan) {
    return (
      <div className="plan-card">
        <div className="pc-t">
          <Icon id="i-checklist" size={18} />
          {card.plan.title}
        </div>
        <ol>
          {card.plan.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </div>
    )
  }
  return (
    <div
      className={
        card.badge?.kind === 'run' ? 'toolcard tc-run' : card.badge?.kind === 'bad' ? 'toolcard tc-bad' : 'toolcard'
      }
    >
      <button className="tc-head" data-toggle="" onClick={toggleCard}>
        <span className="tc-ic"><Icon id={card.ic} size={16} /></span>
        <span>
          <span className="tc-name">{message.toolName || 'Tool'}</span>
          {card.sub !== undefined && <span className="tc-sub">{card.sub}</span>}
          {card.diffBadges && (
            <span className="diff-badges">
              {card.diffBadges.map((badge, index) => (
                <Fragment key={index}>
                  {badge.add !== undefined && <span className="db add">{badge.add}</span>}
                  {badge.del !== undefined && <span className="db del">{badge.del}</span>}
                </Fragment>
              ))}
            </span>
          )}
        </span>
        {card.badge && (
          <span className={`tc-badge ${card.badge.kind}`}>
            <Icon id={card.badge.kind === 'run' ? 'i-loader' : 'i-check'} className={card.badge.kind === 'run' ? 'spin' : undefined} />
            {card.badge.label}
          </span>
        )}
        <Icon id="i-down" size={18} className="tc-chev" />
      </button>
      <div className="tc-body">
        {card.cmd !== undefined && <div className="tc-cmd">{card.cmd}</div>}
        {card.out?.map((line) => (
          <div className="tc-out" key={line}>{line}</div>
        ))}
        {card.diff && (
          <div className="diff">
            {card.diff.map((row, index) => (
              <div className={`dl ${row.kind}`} key={index}>
                {(row.kind === 'add' || row.kind === 'del') && (
                  <span className="g">{DIFF_SIGNS[row.kind]}</span>
                )}
                {row.text}
              </div>
            ))}
          </div>
        )}
        {card.todos && (
          <div className="todo-rows">
            {card.todos.map((todo) => (
              <div
                className={todo.state === 'todo' ? 'todo' : `todo ${todo.state}`}
                key={todo.text}
              >
                <span className="tic">
                  <Icon id={todo.state === 'done' ? 'i-check-circle' : todo.state === 'doing' ? 'i-loader' : 'i-checklist'} />
                </span>
                <span className="tt">{todo.text}</span>
                <span className="tag">{todo.tag}</span>
              </div>
            ))}
          </div>
        )}
        {card.wavy && (
          <div
            className="wavy"
            role="progressbar"
            aria-valuenow={card.wavy.value}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={card.wavy.ariaLabel}
          >
            <svg className="wave-svg" width="56" height="16" viewBox="0 0 56 16" aria-hidden="true">
              <path className="wave-path" d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0" />
            </svg>
            <div className="wavy-track">
              <div className="wavy-fill" style={{ width: `${card.wavy.value}%` }} />
            </div>
            <span className="wavy-label">{card.wavy.label}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/** 工具卡序列（W1-b 接线）：按文档序走卡——demoCard 在场的行逐字走演示卡；真实行走变体
    注册表（ToolCard，input.type → 变体；5.9 加载中/出错形态 = 注册表卡的 run/bad 既有形态），
    连续同名真实行经 groupConsecutiveTools（旧壳 ChatMessagesPane 同一数据变换）收进
    ToolGroupCard。subagent 容器行走 SubagentCard（W1-e 小批①——容器家族的呈现 = C05 产品卡，
    不进注册表变体路径、不进分组）；带 memoryCitations 的卡行（plan 卡等）在卡后带 C07 脚注
    （锚点 MessageComponent.tsx:381-385 的「分支外挂载」同位——分组卡是聚合呈现，引用归属
    不进分组）。 */
function ToolCardList({ messages }: { messages: ReadonlyArray<TranscriptMessage> }) {
  const nodes: ReactNode[] = []
  let run: TranscriptMessage[] = []
  let cursor = 0
  const runKey = (message: TranscriptMessage): string => String(message.toolId ?? `card-${cursor}`)
  const citationsOf = (message: TranscriptMessage): ReadonlyArray<MemoryCitation> | undefined => {
    const citations = message.memoryCitations
    return Array.isArray(citations) && citations.length > 0 ? citations : undefined
  }
  const flushRun = () => {
    for (const item of groupConsecutiveTools([...run])) {
      if (isToolGroupItem(item)) {
        nodes.push(<ToolGroupCard key={`group-${runKey(item.messages[0])}`} group={item} />)
        continue
      }
      if (item.isSubagentContainer) {
        const citations = citationsOf(item)
        nodes.push(
          <Fragment key={`subagent-${runKey(item)}`}>
            <SubagentCard message={item} />
            {citations && <MemoryCitationsFootnote citations={citations} />}
          </Fragment>,
        )
        continue
      }
      const citations = citationsOf(item)
      nodes.push(
        <Fragment key={runKey(item)}>
          <ToolCard
            toolName={item.toolName ?? 'UnknownTool'}
            toolInput={item.toolInput}
            toolResult={item.toolResult}
          />
          {citations && <MemoryCitationsFootnote citations={citations} />}
        </Fragment>,
      )
    }
    run = []
  }
  for (const message of messages) {
    cursor += 1
    if (message.demoCard !== undefined) {
      flushRun()
      nodes.push(<DemoToolCard key={runKey(message)} message={message} />)
      continue
    }
    run.push(message)
  }
  flushRun()
  return <>{nodes}</>
}

// —— W1-e 小批①：行级行组件（C06 推理卡 / C07 记忆引用脚注）——

// 思考时长的缺省呈现：锚点 Reasoning.tsx L139-141 的 duration === undefined 分支
// （「Thought for a few seconds」）的中文呈现——真实转录行不带思考计时（服务端行只有单时间戳，
// 锚点的秒数只由客户端流式计时产生），不显示假秒数。
const REASONING_FALLBACK_TITLE = '思考了片刻'

// rs-actions 的复制钮（C06 路径 A 展开态的 DOM 契约；复制语义 = MsgActions 同款——
// copyTextToClipboard 既有出口 + copied 态 2s 复位、title/aria 置换 SSOT 文案逐字）。
const REASONING_COPIED_TEXT = { md: '已复制 Markdown', text: '已复制纯文本' } as const

function ReasoningCopyActions({ content }: { content: string }) {
  const [copied, setCopied] = useState<'md' | 'text' | null>(null)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
  }, [])
  const copy = (format: 'md' | 'text') => {
    // 思考正文无 md/text 双形态（纯文本）——两钮同一载荷，契约保留两钮（补稿 rs-actions 逐字）。
    const payload = content
    if (!payload.trim()) return
    void copyTextToClipboard(payload).then((didCopy) => {
      if (!didCopy) return
      setCopied(format)
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopied(null), 2000)
    })
  }
  const titleOf = (format: 'md' | 'text') => (copied === format ? REASONING_COPIED_TEXT[format] : format === 'md' ? '复制 Markdown' : '复制纯文本')
  return (
    <div className="rs-actions">
      <button className="icon-btn small" title={titleOf('md')} aria-label={titleOf('md')} onClick={() => copy('md')}>
        <Icon id={copied === 'md' ? 'i-check' : 'i-copy'} size={16} />
      </button>
      <button className="icon-btn small" title={titleOf('text')} aria-label={titleOf('text')} onClick={() => copy('text')}>
        <Icon id="i-check" size={16} />
      </button>
    </div>
  )
}

/** C06 推理卡（.toolcard.tc-reason，sup-01 迁入段类结构）：折叠 + tc-head 点按展开
 *  （data-toggle，class-即-状态——ToolCard 同款）。正文走 Md（markdown）+ rs-actions 复制钮
 *  （补稿稳态展开样例的契约件）。 */
function ReasoningCard({ body }: { body: string }) {
  return (
    <div className="toolcard tc-reason">
      <button className="tc-head" data-toggle="" onClick={toggleCard}>
        <span className="tc-ic"><Icon id="i-sparkles" size={16} /></span>
        <span><span className="rs-title">{REASONING_FALLBACK_TITLE}</span></span>
        <Icon id="i-down" size={18} className="tc-chev" />
      </button>
      <div className="tc-body">
        <div className="rs-body">
          <Md>{body}</Md>
          <ReasoningCopyActions content={body} />
        </div>
      </div>
    </div>
  )
}

/** C07 记忆引用脚注（.mc-wrap，挂 .ai-body 内正文/卡之后——锚点 MessageComponent.tsx:381-385
    的挂位与开关语义：折叠单行胶囊、点按展开清单；计数派生文案「引用了 N 条记忆」为补稿
    中文化形态的单串模板）。 */
function MemoryCitationsFootnote({ citations }: { citations: ReadonlyArray<MemoryCitation> }) {
  const [open, setOpen] = useState(false)
  if (citations.length === 0) return null
  return (
    <div className={`mc-wrap${open ? ' open' : ''}`} data-mc="">
      <button className="mc-trigger" type="button" aria-expanded={open} onClick={() => setOpen((previous) => !previous)}>
        <Icon id="i-archive" />
        <span>{`引用了 ${citations.length} 条记忆`}</span>
        <Icon id="i-chev-r" className="mc-chev" />
      </button>
      {open && (
        <ul className="mc-list">
          {citations.map((citation, index) => (
            <li className="mc-item" key={index}>
              <span className="mc-src">{citation.source}</span>
              {citation.note !== undefined && <span className="mc-note">{citation.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function MsgAi({ messages, providerIcon = 'i-claude', onCopyMd, onCopyText }: MsgAiProps) {
  // 思考行（C06 路径 A）独立成卡，不再当正文 .md 出行（此前 isThinking 行混进 textBlocks 被
  // 当普通正文渲染）；textBlocks = 非工具、非思考且有正文的行（MsgActions 的载荷语义不变——
  // 锚点 assistantCopyControl 对 isThinking 显式排除）。
  const thinkingRows = messages.filter((message) => message.isThinking && Boolean(message.content?.trim()))
  const textBlocks = messages.filter((message) => !message.isToolUse && !message.isThinking && Boolean(message.content?.trim()))
  const toolMessages = messages.filter((message) => message.isToolUse)
  const topCards = toolMessages.filter((message) => !message.demoRichMore)
  const richMoreCards = toolMessages.filter((message) => message.demoRichMore)
  const lastTextBlock = textBlocks[textBlocks.length - 1]

  return (
    <div className="msg-ai">
      <span className="ava"><Icon id={providerIcon} size={18} /></span>
      <div className="ai-body">
        {thinkingRows.map((message, index) => (
          <ReasoningCard
            key={message.toolId ?? `thinking-${index}`}
            body={String(message.content ?? '')}
          />
        ))}
        {textBlocks.map((message, index) => {
          const citations = Array.isArray(message.memoryCitations) && message.memoryCitations.length > 0 ? message.memoryCitations : undefined
          return (
            <Fragment key={message.toolId ?? `text-${index}`}>
              <Md>{String(message.content)}</Md>
              {/* C07：普通回复的记忆引用脚注（正文之后、msg-actions 之前——锚点同位）。 */}
              {citations && <MemoryCitationsFootnote citations={citations} />}
            </Fragment>
          )
        })}
        {lastTextBlock && (
          <MsgActions
            md={String(lastTextBlock.content ?? '')}
            onCopied={
              onCopyMd || onCopyText
                ? (format) => (format === 'md' ? onCopyMd?.(lastTextBlock) : onCopyText?.(lastTextBlock))
                : undefined
            }
          />
        )}
        <ToolCardList messages={topCards} />
        {richMoreCards.length > 0 && (
          <>
            <button className="btn btn-outlined sm" id="richMoreBtn" title="展开更早的工具卡（Edit diff / Checklist / Plan）">
              <Icon id="i-history" size={16} />
              展开更早的工具卡
            </button>
            <div className="rich-more" id="richMore">
              <ToolCardList messages={richMoreCards} />
              {/* 流式占位（SSOT L1248–1251）：流式回合由消息行自身的 data-stream md 呈现，
                  这个隐藏结构是静态演示的 DOM 契约。 */}
              <div className="msg-ai" id="msgStream" style={{ display: 'none' }}>
                <span className="ava"><Icon id={providerIcon} size={18} /></span>
                <div className="ai-body"><div className="md" id="streamBody" /></div>
              </div>
              {/* Bash 卡宿主（SSOT L1252 的静态空卡）。 */}
              <div className="toolcard" id="demoBashHost" />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
