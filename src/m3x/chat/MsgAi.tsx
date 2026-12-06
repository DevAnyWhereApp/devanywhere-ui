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
// ChatMessagesPane 同一数据变换），分组只收非 subagent 容器的真实行（容器家族的呈现
// 不在工具卡范围，维持缺省）。
import { Fragment, type ReactNode } from 'react'

import { groupConsecutiveTools, isToolGroupItem } from '@/modules/chat/utils/toolGrouping'
import type { TranscriptMessage } from '@/m3x/chat/Transcript'
import { ToolCard, ToolGroupCard } from '@/m3x/chat/tools/ToolCard'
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
    ToolGroupCard。subagent 容器行不进注册表路径（容器家族的呈现不在工具卡范围，维持缺省）。 */
function ToolCardList({ messages }: { messages: ReadonlyArray<TranscriptMessage> }) {
  const nodes: ReactNode[] = []
  let run: TranscriptMessage[] = []
  let cursor = 0
  const runKey = (message: TranscriptMessage): string => String(message.toolId ?? `card-${cursor}`)
  const flushRun = () => {
    for (const item of groupConsecutiveTools([...run])) {
      if (isToolGroupItem(item)) {
        nodes.push(<ToolGroupCard key={`group-${runKey(item.messages[0])}`} group={item} />)
        continue
      }
      if (item.isSubagentContainer) continue
      nodes.push(
        <ToolCard
          key={runKey(item)}
          toolName={item.toolName ?? 'UnknownTool'}
          toolInput={item.toolInput}
          toolResult={item.toolResult}
        />,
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

export function MsgAi({ messages, providerIcon = 'i-claude', onCopyMd, onCopyText }: MsgAiProps) {
  const textBlocks = messages.filter((message) => !message.isToolUse && Boolean(message.content?.trim()))
  const toolMessages = messages.filter((message) => message.isToolUse)
  const topCards = toolMessages.filter((message) => !message.demoRichMore)
  const richMoreCards = toolMessages.filter((message) => message.demoRichMore)

  return (
    <div className="msg-ai">
      <span className="ava"><Icon id={providerIcon} size={18} /></span>
      <div className="ai-body">
        {textBlocks.map((message, index) => (
          <Md key={message.toolId ?? index}>{String(message.content)}</Md>
        ))}
        {textBlocks.length > 0 && (
          <MsgActions
            md={String(textBlocks[textBlocks.length - 1].content ?? '')}
            onCopied={
              onCopyMd || onCopyText
                ? (format) => (format === 'md' ? onCopyMd?.(textBlocks[textBlocks.length - 1]) : onCopyText?.(textBlocks[textBlocks.length - 1]))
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
