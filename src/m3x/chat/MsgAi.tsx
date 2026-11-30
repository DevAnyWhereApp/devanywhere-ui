// src/m3x/chat/MsgAi.tsx —— 转录的 AI 行（任务 5.2）。SSOT L1189–1252 逐字契约：
// .msg-ai（.ava + .ai-body）内按序放 .md 段（Md 组件，真实管线渲染）、.msg-actions
// 两钮（data-copy=md/text，L1193–1194）、工具卡（toolcard 家族，L1197 起；demoCard
// 逐字呈现——input→变体的注册表映射随任务 5.3 的 variants.ts 接管）、rich-more 组
// （「更早的工具卡」L1206–1251，含流式占位 #msgStream（L1248–1251）与 Bash 卡宿主
// #demoBashHost）。样式来自切片，组件零样式规则；.toolcard.open 的开合沿用 SSOT
// bindTranscript 的 class-即-状态语义（Esc 纪律：classList 即状态的层维持 DOM 检测）。
import { Fragment } from 'react'

import type { TranscriptMessage } from '@/m3x/chat/Transcript'
import { Md } from '@/m3x/chat/Md'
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

/** 工具卡的 SSOT DOM（demoCard 逐字驱动；plan-card 无 tc-head，直接 .plan-card）。 */
function ToolCard({ message }: { message: TranscriptMessage }) {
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
          <div className="msg-actions">
            <button
              className="icon-btn small"
              data-copy="md"
              title="复制 Markdown"
              aria-label="复制 Markdown"
              onClick={onCopyMd ? () => onCopyMd(textBlocks[textBlocks.length - 1]) : undefined}
            >
              <Icon id="i-copy" size={16} />
            </button>
            <button
              className="icon-btn small"
              data-copy="text"
              title="复制纯文本"
              aria-label="复制纯文本"
              onClick={onCopyText ? () => onCopyText(textBlocks[textBlocks.length - 1]) : undefined}
            >
              <Icon id="i-check" size={16} />
            </button>
          </div>
        )}
        {topCards.map((message, index) => (
          <ToolCard key={message.toolId ?? index} message={message} />
        ))}
        {richMoreCards.length > 0 && (
          <>
            <button className="btn btn-outlined sm" id="richMoreBtn" title="展开更早的工具卡（Edit diff / Checklist / Plan）">
              <Icon id="i-history" size={16} />
              展开更早的工具卡
            </button>
            <div className="rich-more" id="richMore">
              {richMoreCards.map((message, index) => (
                <ToolCard key={message.toolId ?? index} message={message} />
              ))}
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
