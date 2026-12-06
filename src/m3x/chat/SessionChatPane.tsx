// src/m3x/chat/SessionChatPane.tsx —— 会话路由的产品模式组装根（批 7 = 批 6 评审 P2-1 的登记接线）。
// 真实会话的数据链经既有逻辑层 hook 原样接出（src/modules/chat/** 只读消费、零改动——与旧壳
// ChatInterface 同一组装面，不重写任何规则）：转录渲染与发送链复用 5.2 的管线（ChatPane →
// Transcript → MsgUser/MsgAi → Md，与演示模式同一条渲染路径）与既有会话链——滚动/分页所有权在
// useChatSessionState（scrollContainerRef 挂 ChatPane 的 #chatScroll，原生 scroll 监听由 hook
// 持有，onWheel/onTouchMove 对齐 ChatInterface 透传 handleScroll，transcriptScrollOwnership 判定的
// 所有权不变）、发送走 useChatComposerState 的既有
// handleSubmit（chat.send 帧 + 本地回显行）、收链经 useChatRealtimeHandlers（挂载即
// chat.subscribe，ws 帧 → sessionStore → 同一条渲染管线）。
// 链的挂载条件 = 会话路由 + 项目/会话在场 + 非 404：深链解析竞态窗口与 404 维持 dcf2bb5 的
// 空壳行为（sup-empty-chat 卡）。C02 选择器的产品成立条件「空会话还没有模型」仍未接
// （supState.ts 头注的登记事项，随选择器逻辑接线补进 supStateFor），产品 emptyPicker 维持
// false 只立结构。comp-top 槽（排队/转向/权限卡的产品接线）与转录行动作回调（fork/编辑重发/
// 复制）不在本批判据（「发一条消息 → 行出现」）内，维持缺省。
import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useChatComposerState } from '@/modules/chat/hooks/useChatComposerState'
import { useChatProviderState } from '@/modules/chat/hooks/useChatProviderState'
import { useChatRealtimeHandlers } from '@/modules/chat/hooks/useChatRealtimeHandlers'
import { useChatSessionState } from '@/modules/chat/hooks/useChatSessionState'
import { useSessionStore } from '@/modules/chat/hooks/useSessionStore'
import {
  useProcessingSessions,
  useSessionProtectionActions,
} from '@/shared/context/SessionProtectionContext'
import { useWebSocket } from '@/shared/context/WebSocketContext'
import type { PermissionMode, Project, ProjectSession } from '@/shared/types'
import { ChatPane } from '@/m3x/chat/ChatPane'
import { Composer } from '@/m3x/chat/composer/Composer'
import type { EffortOption, ModelOption } from '@/m3x/chat/ModelMenuAnchor'

type SessionChatPaneProps = {
  /** L0 chat 面在场（App：nav.pane === 'chat'）——历史加载与滚动的可见性门（与旧壳 isActive 同义）。 */
  isActive: boolean
  selectedProject: Project | null
  selectedSession: ProjectSession | null
  /** 会话 404（任务 5.9 的登记谓词）：成立时空壳 ChatPane 渲染 sup-empty-chat 卡，链不挂。 */
  sessionMissing: boolean
  onBackToCanvas: () => void
  /** C18 任务 8b：404 卡的「查看已归档」→ ⌘K 已归档模式（App 的 openPaletteInMode('archived')；
      卡的可见性随引擎的 L2 口径与 p5 W1-d 的暖路径，本批接回调）。 */
  onViewArchived?: () => void
  /** /cost 开入口（TokenChip 与斜杠 /cost 的 showCostModal 语义键 → App 的 dialogs.openDialog('cost')
      ——开态归 useDialogs 状态机，Esc ④ 经 closeTopmost 关：收口批 CP5 议程⑨）。 */
  onShowCost: () => void
}

// SplitSend 的 onSend 无事件参数；handleSubmit 只消费 preventDefault（useChatComposerState
// 内部 createFakeSubmitEvent 同形——DOM 事件源适配，非规则复制）。
const asSubmitEvent = (): FormEvent<HTMLFormElement> =>
  ({ preventDefault: () => undefined }) as unknown as FormEvent<HTMLFormElement>

export function SessionChatPane({
  isActive,
  selectedProject,
  selectedSession,
  sessionMissing,
  onBackToCanvas,
  onViewArchived,
  onShowCost,
}: SessionChatPaneProps) {
  // 链的挂载门（hook 不可条件调用，故拆内外两层）：项目/会话在场且非 404 才挂既有链；
  // 其余情形与 dcf2bb5 的空壳逐字同款（messages=[] + sessionMissing 卡）。
  if (!selectedProject || !selectedSession || sessionMissing) {
    return (
      <ChatPane
        messages={[]}
        hasMore={false}
        emptyPicker={false}
        sessionMissing={sessionMissing}
        onBackToCanvas={onBackToCanvas}
        onViewArchived={onViewArchived}
      />
    )
  }
  return (
    <WiredSessionChat
      isActive={isActive}
      selectedProject={selectedProject}
      selectedSession={selectedSession}
      onShowCost={onShowCost}
    />
  )
}

function WiredSessionChat({
  isActive,
  selectedProject,
  selectedSession,
  onShowCost,
}: {
  isActive: boolean
  selectedProject: Project
  selectedSession: ProjectSession
  onShowCost: () => void
}) {
  const { t } = useTranslation('chat')
  const { ws, sendMessage, subscribe } = useWebSocket()
  const processingSessions = useProcessingSessions()
  const { markSessionProcessing, markSessionIdle } = useSessionProtectionActions()

  const sessionStore = useSessionStore()
  const streamTimerRef = useRef<number | null>(null)
  const accumulatedStreamRef = useRef('')
  // 与 ChatInterface 同一组装面：statusCheckSentAtRef（过期的 idle ack 丢弃）与
  // lastSeqRef（chat.subscribe 的断线重放水位）由收链与订阅共用。
  const statusCheckSentAtRef = useRef(new Map<string, number>())
  const lastSeqRef = useRef(new Map<string, number>())

  const resetStreamingState = useCallback(() => {
    if (streamTimerRef.current) {
      clearTimeout(streamTimerRef.current)
      streamTimerRef.current = null
    }
    accumulatedStreamRef.current = ''
  }, [])

  const {
    provider,
    permissionMode,
    pendingPermissionRequests,
    setPendingPermissionRequests,
    availablePermissionModes,
    selectPermissionMode,
    cyclePermissionMode,
    resolvePermissionModeForProvider,
    currentProviderModel,
    currentProviderEffort,
    currentProviderModelOptions,
    currentProviderEffortOptions,
    selectProviderModel,
    selectProviderEffort,
    supportsSteering,
    supportsAttachments,
  } = useChatProviderState({ selectedSession, selectedProject })

  const {
    visibleMessages,
    addMessage,
    currentSessionId,
    hasMoreMessages,
    loadEarlierMessages,
    isProcessing,
    canAbortSession,
    setIsUserScrolledUp,
    tokenBudget,
    setTokenBudget,
    scrollContainerRef,
    scrollToBottom,
    handleScroll,
    requestLatestMessages,
  } = useChatSessionState({
    isActive,
    selectedProject,
    selectedSession,
    ws,
    sendMessage,
    processingSessions,
    onSessionIdle: markSessionIdle,
    resetStreamingState,
    statusCheckSentAtRef,
    lastSeqRef,
    sessionStore,
  })

  // WS 重连后的收链重放（ChatInterface 同款）：有界尾部刷新 + 重订阅——chat_subscribed ack
  // 恢复/清除活动指示并补放错过的事件。
  const handleWebSocketReconnect = useCallback(async () => {
    if (!selectedProject || !selectedSession) return
    await requestLatestMessages(selectedSession.id, isActive)
    statusCheckSentAtRef.current.set(selectedSession.id, Date.now())
    sendMessage({
      type: 'chat.subscribe',
      sessions: [{
        sessionId: selectedSession.id,
        lastSeq: lastSeqRef.current.get(selectedSession.id) ?? 0,
      }],
    })
  }, [isActive, requestLatestMessages, selectedProject, selectedSession, sendMessage])

  const {
    input,
    textareaRef,
    handleSubmit,
    handleInputChange,
    handleKeyDown,
    handlePaste,
    handleTextareaClick,
    handleTextareaInput,
    handleSteerOutcome,
    slashCommandsCount,
  } = useChatComposerState({
    selectedProject,
    selectedSession,
    currentSessionId,
    provider,
    permissionMode,
    cyclePermissionMode,
    resolvePermissionModeForProvider,
    currentProviderModel,
    currentProviderEffort,
    isLoading: isProcessing,
    processingSessions,
    canAbortSession,
    tokenBudget,
    sendMessage,
    supportsSteering,
    onSessionProcessing: markSessionProcessing,
    scrollToBottom,
    addMessage,
    setIsUserScrolledUp,
    setPendingPermissionRequests,
  })

  useChatRealtimeHandlers({
    isActive,
    subscribe,
    provider,
    selectedSession,
    currentSessionId,
    setTokenBudget,
    pendingPermissionRequests,
    setPendingPermissionRequests,
    streamTimerRef,
    accumulatedStreamRef,
    lastSeqRef,
    statusCheckSentAtRef,
    onSessionProcessing: markSessionProcessing,
    onSessionIdle: markSessionIdle,
    onWebSocketReconnect: handleWebSocketReconnect,
    requestLatestMessages,
    sessionStore,
    onSteerOutcome: handleSteerOutcome,
  })

  // 卸载清扫流式缓冲定时器（对齐 ChatInterface L319–323）。
  useEffect(() => () => resetStreamingState(), [resetStreamingState])

  // —— 展示层适配（值与标签的换算，不改逻辑规则）——

  // provider 的展示名（ChatInterface 同款三元；zh messageTypes 键）。
  const providerLabel =
    provider === 'cursor'
      ? t('messageTypes.cursor')
      : provider === 'codex'
        ? t('messageTypes.codex')
        : provider === 'opencode'
          ? t('messageTypes.opencode', { defaultValue: 'OpenCode' })
          : t('messageTypes.claude')

  // 目录选项 → 菜单词表（ProviderModelOption{value,label} → ModelOption{id,label}；
  // effort 的 SSOT 呈现即档位值本身——演示词表 medium/high 同款）。
  const models = useMemo<ModelOption[]>(
    () => currentProviderModelOptions.map((option) => ({ id: option.value, label: option.label })),
    [currentProviderModelOptions],
  )
  const efforts = useMemo<EffortOption[]>(
    () => currentProviderEffortOptions.map((option) => ({ id: option.value, label: option.value })),
    [currentProviderEffortOptions],
  )

  const onSelectModel = useCallback(async (model: string) => {
    try {
      await selectProviderModel(provider, model, currentSessionId || selectedSession.id)
    } catch (error) {
      console.error('Error changing the active session model:', error)
    }
  }, [currentSessionId, provider, selectProviderModel, selectedSession.id])

  const onSelectEffort = useCallback(async (effort: string) => {
    try {
      await selectProviderEffort(provider, effort, currentSessionId || selectedSession.id)
    } catch (error) {
      console.error('Error changing the active session effort:', error)
    }
  }, [currentSessionId, provider, selectProviderEffort, selectedSession.id])

  const onSelectPermissionMode = useCallback(
    (mode: string) => selectPermissionMode(mode as PermissionMode),
    [selectPermissionMode],
  )

  return (
    <ChatPane
      messages={visibleMessages}
      hasMore={hasMoreMessages}
      composer={
        <Composer
          input={input}
          textareaRef={textareaRef}
          placeholder={t('input.placeholder', { provider: providerLabel })}
          onTextareaKeyDown={handleKeyDown}
          onInputChange={handleInputChange}
          onTextareaInput={handleTextareaInput}
          onTextareaClick={handleTextareaClick}
          onTextareaPaste={supportsAttachments ? handlePaste : undefined}
          sendLabel={t('input.send')}
          onSend={() => void handleSubmit(asSubmitEvent())}
          slashCount={String(slashCommandsCount)}
          onPickCommand={(command) => {
            // 斜杠菜单的语义键（批 5 纪律）：/cost（data-cost）开 #dlgCost——snack/其余命令
            // 的产品执行链不在本批判据内，维持菜单缺省词表。
            if (command.cost) onShowCost()
          }}
          onShowCost={onShowCost}
          providerLabel={providerLabel}
          models={models}
          selectedModel={currentProviderModel}
          efforts={efforts}
          selectedEffort={currentProviderEffort}
          onSelectModel={(id) => void onSelectModel(id)}
          onSelectEffort={(id) => void onSelectEffort(id)}
          permissionMode={permissionMode}
          permModes={availablePermissionModes}
          onSelectMode={onSelectPermissionMode}
        />
      }
      emptyPicker={false}
      scrollRef={scrollContainerRef}
      onWheel={handleScroll}
      onTouchMove={handleScroll}
      onLoadEarlier={loadEarlierMessages}
    />
  )
}
