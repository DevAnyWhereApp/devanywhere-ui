// src/m3x/chat/ChatPane.tsx —— #pane-chat 的组装根（任务 5.2）。SSOT L1179–1182 + L1259 的结构：
// .chat-scroll#chatScroll（转录区）→ composer 插槽；空会话时的 C02 选择器入口（sup-01 L1542）
// 在 .chat-scroll 之内、#transcript 之前（sup-01 同位）——W5 的可见元素成对比对按文档序，
// 位置必须与补稿逐位一致。composer 已是真身（任务 5.7，产品模式由 SessionChatPane 传；
// 固定装置仍给 sup-01 的静态演示 composer）；指示器（L1257）与排队/权限条（comp-top）随任务 5.4/5.6/5.7 进
// comp-top 槽（产品接线见 Chat 产品接线批 W1-a / W1-c）。选择器是 .sup 元素：#canvas[data-sup="c02-picker"] 时由切片 s22-sup.css 放出
// （PROP-007 机制）。
import type { RefObject, ReactNode } from 'react'

import { ProviderPicker } from '@/m3x/chat/ProviderPicker'
import { Transcript, type TranscriptMessage } from '@/m3x/chat/Transcript'
import { EmptySessionMissing, EmptyTranscript } from '@/m3x/shell/EmptyStates'

type ChatPaneProps = {
  messages: ReadonlyArray<TranscriptMessage>
  hasMore?: boolean
  /** composer 插槽（任务 5.7 前由调用方给占位；缺省渲染空的 composer 条）。 */
  composer?: ReactNode
  /** C02 空会话选择器入口（补稿件 .sup 载体，标记按 sup-01 L1544）。缺省：空会话即渲染——
      固定装置与 jsdom 契约用缺省。产品的成立条件「空会话还没有模型」已随 W1-d 补进 supStateFor
      （真实谓词 = 模型目录已加载而 OPTIONS 为空，supState.ts 头注 c02 段）：产品接线点只在
      条件成立时传 true，并经 picker 槽传功能化的 ProviderPicker（真实目录与选择链）。 */
  emptyPicker?: boolean
  /** 选择器槽（W1-d）：空会话且 emptyPicker 成立时渲染（缺省 = 静态对账载体 ProviderPicker，
      固定装置/既有 jsdom 不变；产品传功能化实例——真实模型目录与选择回调）。 */
  picker?: ReactNode
  /** 空转录卡槽（W1-d 2026-12-10）：空转录会话的本体卡（sup-01 L1532-1541 的
      sup-empty-transcript——固定装置 C24EmptyChatPane 同一块）。缺省 false 不渲染（既有
      jsdom/固定装置零变化——C24EmptyChatPane 是独立对账载体）；产品传 true。可见性仍由
      #canvas[data-sup="c24-transcript"] 的切片规则放出（c02/c10/c11/c12 赢时 CSS 藏它），
      挂载位与固定装置同序（chat-scroll 内、EmptySessionMissing 之后、#transcript 之前）。 */
  emptyTranscript?: boolean
  /** 空转录卡的三枚起手建议 → composer 的既有 setInput 出口（组件头注「点击行为随 composer
      进来」的落法）。 */
  onSuggestion?: (text: string) => void
  /** .chat-scroll 顶浮层槽（W1-e 小批③：C16「加载全部」双胶囊——fixture Batch10dState 同位
      （chat-scroll 首孩子、#transcript 之前），sticky top:10px 须以滚动容器为父级才有吸附空间，
      故不包 wrapper 直挂 fragment）。缺省空。 */
  topOverlay?: ReactNode
  /** 会话 404 的瞬态分支（任务 5.9）：调用方以「会话路由 + VM 查不到」为信号（App 侧与
      supStateFor 的 c24-chat 条件同一谓词）时渲染 sup-empty-chat 卡（sup-01 L1523 的标记，
      文案逐字；卡的放出 = #canvas[data-sup="c24-chat"] 的切片规则，data-sup 已由 useSupState
      如实设置——PROP-007 机制，CSS 一字不改）。 */
  sessionMissing?: boolean
  /** sup-empty-chat 卡的「返回画布」（导航引擎 toCanvas，App 接线）。 */
  onBackToCanvas?: () => void
  /** C18 任务 8b：sup-empty-chat 卡的「查看已归档」→ ⌘K 已归档模式（App 的 openPaletteInMode）。 */
  onViewArchived?: () => void
  /** 滚动容器的 ref（批 7 的产品接线）：useChatSessionState.scrollContainerRef 原样挂
      .chat-scroll#chatScroll——滚动/分页的所有权与原生 scroll 监听全在逻辑层 hook（初始贴底、
      近顶分页、stick-to-bottom），组件只提供容器，DOM 契约零改动。缺省不挂（固定装置/jsdom
      无滚动所有权）。 */
  scrollRef?: RefObject<HTMLDivElement>
  /** 容器的 wheel / touchmove 事件（对齐 ChatInterface L437–438：短转录不足以触发原生 scroll
      时，由滚轮/触摸把 handleScroll 送进顶部分页与 load-all 逻辑；原生 scroll 监听已由
      useChatSessionState 挂在 scrollContainerRef 上，不重复挂 onScroll）。 */
  onWheel?: () => void
  onTouchMove?: () => void
  onLoadEarlier?: () => void
  onFork?: (message: TranscriptMessage) => void
  onEditResend?: (message: TranscriptMessage) => void
  onCopyMd?: (message: TranscriptMessage) => void
  onCopyText?: (message: TranscriptMessage) => void
}

export function ChatPane({
  messages,
  hasMore,
  composer,
  topOverlay,
  picker,
  emptyTranscript,
  onSuggestion,
  emptyPicker = true,
  sessionMissing = false,
  onBackToCanvas,
  onViewArchived,
  scrollRef,
  onWheel,
  onTouchMove,
  onLoadEarlier,
  onFork,
  onEditResend,
  onCopyMd,
  onCopyText,
}: ChatPaneProps) {
  return (
    <>
      <div
        className="chat-scroll"
        id="chatScroll"
        ref={scrollRef}
        onWheel={onWheel}
        onTouchMove={onTouchMove}
      >
        {topOverlay}
        {sessionMissing && <EmptySessionMissing onBackToCanvas={onBackToCanvas} onViewArchived={onViewArchived} />}
        {/* 空转录卡（W1-d）：产品路径挂本体（固定装置的 C24EmptyChatPane 同序——chat-scroll 内、
            #transcript 之前；可见性由 data-sup=c24-transcript 的切片规则放出，c02/c10/c11/c12
            赢时 CSS 藏它）。 */}
        {messages.length === 0 && emptyTranscript && <EmptyTranscript onPickSuggestion={onSuggestion} />}
        {messages.length === 0 && emptyPicker && (picker ?? <ProviderPicker />)}
        <Transcript
          messages={messages}
          hasMore={hasMore}
          onLoadEarlier={onLoadEarlier}
          onFork={onFork}
          onEditResend={onEditResend}
          onCopyMd={onCopyMd}
          onCopyText={onCopyText}
        />
      </div>
      {composer ?? <div className="composer" id="composer" />}
    </>
  )
}
