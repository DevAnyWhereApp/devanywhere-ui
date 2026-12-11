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
// 空壳行为（sup-empty-chat 卡）。C02 选择器（W1-d 2026-12-10）已接：真实谓词 = 空会话且模型
// 目录已加载（providerModelsLoading 落定）而当前 provider 的 OPTIONS 为空（providerModels 有
// FALLBACK 默认值、模型字面为空不可达——supState.ts 头注 c02 段），经 onComposerSup 的 picker
// 位上报；选择器经 ChatPane 的 picker 槽喂功能化 ProviderPicker（真实目录 + 旧壳
// ProviderSelectionEmptyState 的 handleModelSelect 分支语义：tab 浏览、模型行提交）。
// W1-a（Chat 产品接线批）接线：comp-top 槽（Composer 的 compTop prop）挂权限卡——真实会话的
// permission_request 经 useChatProviderState 的 pendingPermissionRequests 派生（决策走
// useChatComposerState 的既有 handlePermissionDecision / handleGrantToolPermission，与旧壳
// PermissionRequestsBanner 同一应答语义）；AskUserQuestion / MCP elicitation 的待答请求换挂
// 补稿的 QuestionPanel / ElicitationPanel（composer 槽内、composer 之前——sup-01 的面板同位，
// s22-sup 以 data-sup=c10-* 放出并整体隐藏 composer）。面板挂载与 data-sup 的成立条件同源：
// 本组件把布尔对经 onInteractivePending 上报 App，supStateFor 据此算 c10 两值（单写者通道，
// supState.ts 头注）。ExitPlanMode 的待答不入本层（转录内 PlanDisplay 的呈现域，W1-b）。
// W1-c1（Chat 产品接线批 2026-12-10）接线：指示器进 composer 插槽（SSOT L1258 的 #indicator
// 同位——转录区尾、.composer 之前；running = processingSessions 派生的回合运行中真值，
// onStop 接既有停止出口 handleAbortSession（chat.abort），Esc ⑥ 经 App 的 onIndicatorStop →
// #indStop 点击汇入同一回调）；排队卡/转向卡进 compTop（steerArea → qcard → permcard 的
// SSOT comp-top 顺序，与 W1-a 权限卡并存——数据源 useChatComposerState 的 queuedDraft /
// pendingSteers 既有出口，转向接 steerQueuedDraft + 既有 steer 链）。
// W1-c2（Chat 产品接线批 2026-12-10）接线：定时列表进 compTop（sup-01 迁入段孩子序：
// steer-slot → .sched-list → qcard → permcard → attRow 中的列表位——ScheduledListSup 以真实
// 数据挂载，数据源 = 逻辑层既有出口 useScheduledMessages（旧壳 ChatInterface 同款组装面：
// currentSessionId || selectedSession.id + WebSocketContext 的 subscribe；呈现语义 = 旧壳
// ScheduledMessageList——只渲染 pending/failed、取消走 cancel 出口）；定时菜单（SplitSend 四档）
// 的固定三档接 schedule 出口（ChatInterface handleScheduleMessage 同款：当前输入 + provider
// 设置入 options），「自定义时间…」无产品拾时器不派帧（申报事项）。附件行进 compTop 尾位
// （AttachRow，#attRow 的内联 display 契约）：chips = attachedFiles 文件名、移除走
// setAttachedFiles（旧壳 ChatInterface onRemoveAttachment 同款 filter 语义）、拖放 = 逻辑层
// useChatComposerState 既有 useDropzone 出口（getRootProps 经 Composer 的 textareaProps 展开——
// react-dropzone 自带 role=presentation + aria-label 契约属性在后展开，conflict-resolution 下
// 文本域语义保持；getInputProps 的隐藏 input 渲染在 composer 插槽，btnAttach 经
// openAttachmentPicker 走同一 input），supportsAttachments 能力矩阵 gate（旧壳同款——无能力
// 不铺拖放入口，避免静默丢文件路径）。三态（c11-scheduled(-with-qcard) / c12-composer-attachments）
// 的产品成立条件经 onComposerSup 上报 App 透传 supStateFor 第 7 参（W1-a onInteractivePending
// 同款单写者通道）。
// W1-d（Chat 产品接线批 2026-12-10）接线：用量胶囊喂真实值（tokenBudget 的读数与 K/M 格式化
// 与旧壳 TokenUsageSummary 同语义的值换算，无数据显示「—」不显示假数——规则五②）；TokenChip
// 与斜杠 /cost 的开入口走「开对话框 + 既有 showCostModal 执行链」双通道（服务端按 context
// tokenUsage 换算 CostCommandData → commandModalPayload → onCostData 上报 App 喂 CostDialog
// rows 三行真值，缓存命中与费用合计恒「—」= 议程⑰ 预裁原文，扩服务端归第 9 期）；斜杠菜单
// 数据源换真实命令表（useChatComposerState 既有出口 filteredCommands / handleCommandSelect，
// SSOT 演示词表只在固定装置缺省）。
// fork/编辑重发（W1-d 二批 2026-12-10）：fork 挂用户消息侧（MsgUser 的 [data-uact=fork]，审计
// 结论「fork 挂用户消息非 AI 消息」）——旧壳 ChatInterface handleForkFromMessage 同款组装面
// （api.forkSession(source, {upToAnchorId: anchorId}) → onNavigateSession(forkedSessionId)），
// gate = supportsAnchoredForking（per-message fork 只给锚定 fork 的 runtime，kimi 整会话 fork
// 不出钮回调）；编辑并重发 = useChatComposerState 既有 beginEditMessage 出口（editingAnchorId
// → 提交走 chat.edit-send），gate = supportsMessageEditing && !isProcessing（旧壳
// ChatInterface L476 同款）。取消编辑无设计面（SSOT composer 无编辑态元素，不发明）——重发
// 或重选消息即换锚（hook 语义）。复制按钮维持缺省（MsgActions 的 copied 链 W1-b 已接）。
// W1-e 小批①（转录行类补稿进产品 2026-12-10）：五个转录行态（c05/c06/c07/c08/c09）的成立
// 条件上报——真值从转录消息数组（visibleMessages，历史行 + 活跃流同一数组）派生，经
// onTranscriptSup 上报 App 透传 supStateFor 第 10 参（interactive/sessionHasMessages 同款
// 单写者通道，等值守卫防流式 tick 空转）。行本体在 Transcript/MsgAi 行族渲染（C05 卡 /
// C06 推理卡 / C07 记忆引用 / C08 分隔行 / C09 通知行——数据在场才渲染，可见性不依赖
// data-sup；c05-open/c08-summary/c06-streaming 是交互/瞬态形态不进真值，supState.ts 头注
// 「W1-e 小批①」段）。
// W1-e 小批②（对话框类补稿进产品 2026-12-11）接线：c04 命令结果三屏与 c03 模型库的真实
// 数据源经两条既有形态的上报通道送 App（弹窗本体由 App 挂载在 #canvas 直接子级，App 端
// 持开态与 data-sup）——onCommandModal = useChatComposerState 的 commandModalPayload 非
// cost 类（/help /status /models 命令执行链的服务端真结果，api.commands.execute；三形态按
// 命令结果真值分支）；onModelLibrary = ModelLibraryTruth（useChatProviderState 的
// providerModelCatalog 分 provider 真实目录 + providerModelActions 既有变更出口 +
// selectProviderModel 既有选择出口 + 会话当前 provider/模型/会话 id——c03 的目录胶囊与
// custom-only 分支真值、c04-models 的当前模型条同源）。两条通道都是
// interactive/sessionHasMessages/cost 同款单写者形态：变化即上报、卸载/清空回执 null。
// 本组件不渲染弹窗（层壳在 #canvas 层），只供真值。
// W1-e 小批③（composer 类补稿进产品 2026-12-12）接线：C14 文件提及/输入历史与 C16 滚动浮层。
// C14 两态（c14-file-mention / c14-input-history）：产品以「数据在场才挂载」承载实时 assist 窗
// （c11 先例）——提及菜单 = MentionMenuSup（真实 filteredFiles/selectedFileIndex，点击走既有
// selectFile 出口）、历史弹层与徽标 = HistoryMenuSup/HistoryBadgeSup（readInputHistory(scope)
// 真实条目 + 显示位镜像，键盘回溯链全在逻辑层 useInputHistory 的 handleKeyDown 既有入口），
// 可见性经 .menu.open（[data-sup] .sup 基线只在 data-sup 在场时生效）；**data-sup 的 c14 两值
// 产品不作 supStateFor 条件**（supState.ts 头注「W1-e 小批③」段：状态切片的 #ta 隐藏规则与实时
// 输入互斥——focus 随 display:none 丢失打断输入；镜面组件是静态演示句式不可投影真实输入），
// 仅固定装置 override（c06-streaming / c01-cli 先例）。挂载位照 sup-01 迁入段 = .c14-input-anchor
// 内（Composer 常显锚容器）+ #ta 后替位槽（仅徽标；镜面不挂）。历史「第 N / M 条 · 时间」的
// 时间缀不可得（readInputHistory 只存文本，逻辑层禁改）——副文本如实省略；点击切换回填经真实
// 输入管线 handleInputChange（同步 inputValueRef，立即 Enter 提交的是回填文本），点击后回溯
// 显示位收起（hook 的 navRef 已落后、键盘链按已编辑处理——申报事项）。
// C16 三态（c16-scroll-bottom / c16-load-all / c16-load-all-done）：成立条件经 composer 真值
// 通道上报（scrollBottom/loadAll/loadAllDone 三位——同源同窗、追加成员不重排，选择依据见报告）：
// scrollBottom ⟺ isUserScrolledUp && 转录非空（ChatInterface.tsx:486-498 锚语义）；loadAll ⟺
// showLoadAllOverlay||isLoadingAllMessages 且非完成窗；loadAllDone ⟺ loadAllJustFinished（2500ms
// 自动淡出的定时器在 hook 内既有）。浮钮/胶囊本体 = ScrollBottomSup/LoadAllOverlaySup（既有
// loadAllMessages/scrollToBottomAndReset 出口），挂载位照 fixture = .composer 首孩子与
// .chat-scroll 首孩子（sticky 须以滚动容器为父级）。data-sup 的 c16 三值让位序在 c10 之后、
// c11/c12 之前（设计侧 c16 态本身收起 comp-top 的 .sup 托盘——states.ts c16 fixture 同构；
// 附件 chips 可见性是 AttachRow 内联 display 不吃 data-sup，无损）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { useScheduledMessages } from '@/modules/chat/composer/useScheduledMessages'
import { useChatComposerState } from '@/modules/chat/hooks/useChatComposerState'
import { readInputHistory } from '@/modules/chat/hooks/useInputHistory'
import { useChatProviderState } from '@/modules/chat/hooks/useChatProviderState'
import { useChatRealtimeHandlers } from '@/modules/chat/hooks/useChatRealtimeHandlers'
import { useChatSessionState } from '@/modules/chat/hooks/useChatSessionState'
import { useSessionStore } from '@/modules/chat/hooks/useSessionStore'
import { buildClaudeToolPermissionEntry, formatToolInputForDisplay } from '@/modules/chat/utils/chatPermissions'
import { getClaudeSettings } from '@/modules/chat/utils/chatStorage'
import {
  useProcessingSessions,
  useSessionProtectionActions,
} from '@/shared/context/SessionProtectionContext'
import { useWebSocket } from '@/shared/context/WebSocketContext'
import { MCP_ELICITATION_TOOL_NAME } from '@/shared/constants'
import { api } from '@/shared/api'
import { writeSelectedProvider } from '@/shared/selectedProvider'
import type {
  CommandModalPayload,
  CostCommandData,
  LLMProvider,
  PermissionMode,
  Project,
  ProjectSession,
  ProviderModelActions,
  ProviderModelsDefinition,
  Question,
} from '@/shared/types'
import { ChatPane } from '@/m3x/chat/ChatPane'
import { Composer } from '@/m3x/chat/composer/Composer'
import { Indicator } from '@/m3x/chat/Indicator'
import { ProviderPicker } from '@/m3x/chat/ProviderPicker'
import { AttachRow } from '@/m3x/chat/queue/AttachRow'
import { QueueCard } from '@/m3x/chat/queue/QueueCard'
import { SteerCard } from '@/m3x/chat/queue/SteerCard'
import {
  HistoryBadgeSup,
  HistoryMenuSup,
  MentionMenuSup,
  type HistoryItemData,
  type MentionItemData,
} from '@/m3x/chat/supplements/InputAssistSup'
import { LoadAllOverlaySup, ScrollBottomSup } from '@/m3x/chat/supplements/LoadAllMessagesSup'
import { ScheduledListSup, type ScheduledCardData } from '@/m3x/chat/supplements/ScheduledListSup'
import { EMPTY_TRANSCRIPT_SUP, type ComposerSupTruth, type TranscriptSupTruth } from '@/m3x/shell/supState'
import { ElicitationPanel, type ElicitationField, type ElicitationPanelDecision } from '@/m3x/chat/perm/ElicitationPanel'
import { PermCard, type PermDecision } from '@/m3x/chat/perm/PermCard'
import { QuestionPanel, type QuestionPanelDecision } from '@/m3x/chat/perm/QuestionPanel'
import type { TranscriptMessage } from '@/m3x/chat/Transcript'
import type { EffortOption, ModelOption } from '@/m3x/chat/ModelMenuAnchor'

/** 模型库弹窗的真值（W1-e 小批②）：分 provider 真实目录 + 既有变更/选择出口 + 会话当前
 * provider/模型/会话 id——App 挂载 ModelLibrarySup（c03 的胶囊、custom-only 分支真值、变更
 * 动作）与 CommandResultSup 的 /models 屏（当前模型条、选卡、onSelectModel）的数据源。
 * 全部来自 useChatProviderState 的既有出口（src/modules/** 只读消费）。 */
export type ModelLibraryTruth = {
  /** 分 provider 真实模型目录（loadProviderModels 加载、变更出口的 applyProviderCatalog 同一 state）。 */
  catalog: Partial<Record<LLMProvider, ProviderModelsDefinition>>
  /** 自定义模型的既有变更出口（create/update/remove/setCustomModelsOnly——锚点 ModelLibraryPanel actions 同源）。 */
  actions: ProviderModelActions
  /** 模型选择的既有出口（锚点 CommandResultModal onSelectProviderModel 同源——/models 选卡提交）。 */
  selectModel: (provider: LLMProvider, model: string, sessionId?: string | null) => Promise<{ scope: 'default' | 'session'; model: string }>
  /** 会话当前 provider（c03 选中胶囊缺省 / c04-models 当前模型条的提供者）。 */
  provider: LLMProvider
  /** 会话当前模型（锚点 activeProviderModel 同源）。 */
  model: string
  /** 当前会话 id（模型选择按会话写活动模型——锚点 currentSessionId 同源；null = 默认档）。 */
  sessionId: string | null
}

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
  /** c10 两值的产品成立条件上报（W1-a）：会话挂着 AskUserQuestion / MCP elicitation 的待答请求时
      对应位为真；App 经 supStateFor 把 data-sup 如实设到 #canvas（单写者通道）。条件消失与本组件
      卸载时以假值回执（App 的状态复位，防止残留串会话）。 */
  onInteractivePending?: (pending: { question: boolean; elicitation: boolean }) => void
  /** c24-transcript 的会话真值上报（W1-b 取证 2026-12-09）：转录消息数组非空 = 会话有消息——
      VM 的 messageCount 三处硬编码 0 不能作真值（supState.ts 头注）。App 经 supStateFor 第 6 参
      消费；清空与本组件卸载时以假值回执（空会话的空态卡照常成立）。 */
  onSessionHasMessages?: (has: boolean) => void
  /** c11/c12 三态的 composer 真值上报（W1-c2；小批③ 追加 scrollBottom/loadAll/loadAllDone
      三位）：定时列表在挂 / 排队卡在挂 / 待发附件在挂 / 滚动与「加载全部」浮层窗在挂——
      App 经 supStateFor 第 7 参消费（supState.ts 头注「产品成立条件已随施工补进」段与小批③段）。
      条件消失与本组件卸载时以假值回执（App 状态复位，防止残留串会话）。 */
  onComposerSup?: (truth: ComposerSupTruth) => void
  /** 五个转录行态的会话真值上报（W1-e 小批①）：转录里挂着子代理容器 / 思考-推理 /
      记忆引用 / 压缩分隔 / 任务通知行形态的在场布尔组——App 经 supStateFor 第 10 参消费
      （supState.ts 头注「W1-e 小批①」段）。条件消失与本组件卸载时以全假值回执（App 状态
      复位，防止残留串会话）。 */
  onTranscriptSup?: (truth: TranscriptSupTruth) => void
  /** /cost 的真实数据上报（W1-d）：showCostModal 执行链的 builtin 结果（CostCommandData，
      src/shared/types.ts:662-673 的 tokenUsage/tokenBreakdown——服务端按 context tokenUsage
      换算）→ App 喂 CostDialog rows 三行真值。payload 清空与本组件卸载时回执 null（对话框
      由 useDialogs 持有，rows 回落「—」不残留上一会话的数据）。 */
  onCostData?: (data: CostCommandData | null) => void
  /** c04 命令结果三屏的入口真值上报（W1-e 小批②）：commandModalPayload 的非 cost 类
      （/help /status /models 的命令执行链服务端真结果）如实上报——App 据此开对应补稿弹窗
      （三形态按命令结果真值分支）并喂真实数据；cost 走 onCostData 既有通道、其余类不上报。
      清空与本组件卸载时回执 null（App 关闭补稿弹窗——useDialogs 追加四类的开态归零）。 */
  onCommandModal?: (payload: CommandModalPayload | null) => void
  /** c03 模型库 / c04-models 的数据真值上报（W1-e 小批②）：分 provider 真实目录 + 既有
      变更/选择出口 + 会话当前 provider/模型/会话 id（ModelLibraryTruth）——App 挂载
      ModelLibrarySup / CommandResultSup 的 props 数据源。identity 经 useMemo 钉稳（目录/
      出口/当前值不变则不上报）；卸载时回执 null（App 关闭模型库弹窗）。 */
  onModelLibrary?: (truth: ModelLibraryTruth | null) => void
  /** fork 成功后的导航回调（W1-d）：旧壳 handleForkFromMessage 的 onNavigateToSession 同位——
      App 接 nav.openNode(forkedSessionId)（画布数据经 session upsert 广播自会跟上）。 */
  onNavigateSession?: (sessionId: string) => void
}

// SplitSend 的 onSend 无事件参数；handleSubmit 只消费 preventDefault（useChatComposerState
// 内部 createFakeSubmitEvent 同形——DOM 事件源适配，非规则复制）。
const asSubmitEvent = (): FormEvent<HTMLFormElement> =>
  ({ preventDefault: () => undefined }) as unknown as FormEvent<HTMLFormElement>

// Composer 的 onTextareaKeyDown 参数类型（组件侧同款别名——React 键盘事件，避免与 DOM 同名混淆）。
type ReactKeyboardEvent = Parameters<NonNullable<HTMLAttributes<HTMLTextAreaElement>['onKeyDown']>>[0]

// —— W1-d：tokenBudget 的展示读数（值换算，不改逻辑规则）——
// 读数与格式化均与旧壳 TokenUsageSummary 同语义（used ?? breakdown.input+output；K/M 阈值
// 9,950/999,500——该组件不导出，接线层按同语义重算，键位出处 modules/chat/composer/
// TokenUsageSummary.tsx L10-48）。无可读读数显示「—」不显示假数（规则五②）——「无读数」
// 比 TokenUsageSummary 的呈现宽一档：budget 在场但 used/breakdown 全 0 时（服务端 messages
// 页对无用量会话回全 0 的非空 tokenUsage，经 useSessionStore 的 slot 进 useChatSessionState
// 的 tokenBudget——2026-12-10 C12 取证实测），旧壳显示 0，本组件按 SSOT chip 契约显示「—」；
// 值换算规则本身（used 直读、缺直读取 input+output）与旧壳一致。
const readUsageNumber = (value: unknown): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const formatTokenCount = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) {
    return '0'
  }
  if (value >= 999_500) {
    return `${(value / 1_000_000).toFixed(value >= 9_950_000 ? 0 : 1)}M`
  }
  if (value >= 9_950) {
    return `${Math.round(value / 1_000)}K`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`
  }
  return value.toLocaleString()
}

const tokenBudgetUsed = (budget: Record<string, unknown> | null): number | null => {
  if (!budget) return null
  const breakdown =
    budget.breakdown && typeof budget.breakdown === 'object'
      ? (budget.breakdown as Record<string, unknown>)
      : null
  const direct = readUsageNumber(budget.used)
  if (direct > 0) return direct
  const summed = readUsageNumber(breakdown?.input) + readUsageNumber(breakdown?.output)
  return summed > 0 ? summed : null
}

// MCP elicitation 的请求 input（Agent SDK onElicitation 转发形状，McpElicitationPanel 同一读取口径；
// requestedSchema → 面板字段的解析属接线层——逻辑层 readFields 不导出，禁改）。
type ElicitationToolInput = {
  serverName?: string
  displayName?: string
  title?: string
  message?: string
  mode?: 'form' | 'url'
  requestedSchema?: { properties?: Record<string, unknown>; required?: unknown }
}

// requestedSchema 的单属性 schema（接线层映射只认展示规格支持的形状）。
type SchemaProperty = {
  type?: string
  title?: string
  enum?: unknown[]
  enumNames?: unknown[]
  oneOf?: Array<Record<string, unknown>>
  anyOf?: Array<Record<string, unknown>>
  default?: unknown
}

// choice 词表（逻辑层 readChoices 同语义）：enum（有 enumNames 时仅取值串——面板展示与提交
// 同一串，display label 通道留给补稿扩展）或 oneOf/anyOf 的 const+title。
const readElicitationChoices = (schema: SchemaProperty): ReadonlyArray<string> | null => {
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum.map((value) => String(value))
  }
  const alternatives = Array.isArray(schema.oneOf)
    ? schema.oneOf
    : Array.isArray(schema.anyOf)
      ? schema.anyOf
      : null
  if (
    alternatives
    && alternatives.length > 0
    && alternatives.every((entry) => entry && typeof entry === 'object' && 'const' in entry)
  ) {
    return alternatives.map((entry) => String((entry as Record<string, unknown>).const))
  }
  return null
}

/**
 * requestedSchema → ElicitationPanel 字段（接线层最小映射；逻辑层禁改）。覆盖展示规格支持的
 * 三种：text（string / 无 type）、boolean、choice（enum 或 const 备选）。number / integer /
 * array(multi) 暂不入表——面板提交串型内容无法满足这些 schema 的类型约束，等真实触发链
 * （BLOCKED：环境无 MCP 服务器配置）核验后随补稿扩展；缺字段比错型答案诚实。
 */
const readElicitationFields = (requestedSchema: ElicitationToolInput['requestedSchema']): ElicitationField[] => {
  const properties = requestedSchema?.properties ?? {}
  return Object.entries(properties).flatMap((([key, raw]): ElicitationField[] => {
    const schema: SchemaProperty =
      raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as SchemaProperty) : {}
    const label = typeof schema.title === 'string' && schema.title ? schema.title : key
    const choices = readElicitationChoices(schema)
    if (choices) {
      const defaultIndex = schema.default !== undefined
        ? choices.findIndex((choice) => choice === String(schema.default))
        : -1
      return [{ key, label, kind: 'choice', choices, initial: defaultIndex >= 0 ? defaultIndex : undefined }]
    }
    if (schema.type === 'boolean') {
      return [{ key, label, kind: 'boolean', initial: schema.default === true }]
    }
    if (schema.type === undefined || schema.type === 'string') {
      const initial = typeof schema.default === 'string' ? schema.default : ''
      return [{ key, label, kind: 'text', initial: initial || undefined }]
    }
    return []
  }))
}

export function SessionChatPane({
  isActive,
  selectedProject,
  selectedSession,
  sessionMissing,
  onBackToCanvas,
  onViewArchived,
  onShowCost,
  onInteractivePending,
  onSessionHasMessages,
  onComposerSup,
  onTranscriptSup,
  onCostData,
  onCommandModal,
  onModelLibrary,
  onNavigateSession,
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
      onInteractivePending={onInteractivePending}
      onSessionHasMessages={onSessionHasMessages}
      onComposerSup={onComposerSup}
      onTranscriptSup={onTranscriptSup}
      onCostData={onCostData}
      onCommandModal={onCommandModal}
      onModelLibrary={onModelLibrary}
      onNavigateSession={onNavigateSession}
    />
  )
}

function WiredSessionChat({
  isActive,
  selectedProject,
  selectedSession,
  onShowCost,
  onInteractivePending,
  onSessionHasMessages,
  onComposerSup,
  onTranscriptSup,
  onCostData,
  onCommandModal,
  onModelLibrary,
  onNavigateSession,
}: {
  isActive: boolean
  selectedProject: Project
  selectedSession: ProjectSession
  onShowCost: () => void
  onInteractivePending?: (pending: { question: boolean; elicitation: boolean }) => void
  onSessionHasMessages?: (has: boolean) => void
  onComposerSup?: (truth: ComposerSupTruth) => void
  onTranscriptSup?: (truth: TranscriptSupTruth) => void
  onCostData?: (data: CostCommandData | null) => void
  onCommandModal?: (payload: CommandModalPayload | null) => void
  onModelLibrary?: (truth: ModelLibraryTruth | null) => void
  onNavigateSession?: (sessionId: string) => void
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
    setProvider,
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
    providerModelCatalog,
    providerModelsLoading,
    providerModelActions,
    selectProviderModel,
    selectProviderEffort,
    supportsSteering,
    supportsAttachments,
    supportsAnchoredForking,
    supportsMessageEditing,
  } = useChatProviderState({ selectedSession, selectedProject })

  const {
    visibleMessages,
    addMessage,
    currentSessionId,
    hasMoreMessages,
    loadEarlierMessages,
    isProcessing,
    canAbortSession,
    isUserScrolledUp,
    setIsUserScrolledUp,
    tokenBudget,
    setTokenBudget,
    scrollContainerRef,
    scrollToBottom,
    scrollToBottomAndReset,
    handleScroll,
    requestLatestMessages,
    totalMessages,
    showLoadAllOverlay,
    isLoadingAllMessages,
    loadAllJustFinished,
    loadAllMessages,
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
    setInput,
    textareaRef,
    handleSubmit,
    handleInputChange,
    handleKeyDown,
    handlePaste,
    handleTextareaClick,
    handleTextareaInput,
    handleSteerOutcome,
    handlePermissionDecision,
    handleGrantToolPermission,
    slashCommandsCount,
    filteredCommands,
    handleCommandSelect,
    commandModalPayload,
    showCostModal,
    beginEditMessage,
    queuedDraft,
    pendingSteers,
    steerQueuedDraft,
    handleAbortSession,
    attachedFiles,
    setAttachedFiles,
    getRootProps,
    getInputProps,
    openAttachmentPicker,
    showFileDropdown,
    filteredFiles,
    selectedFileIndex,
    selectFile,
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

  // 定时列表的数据源（W1-c2）：逻辑层既有出口 useScheduledMessages——旧壳 ChatInterface L347
  // 同款组装面（currentSessionId || selectedSession.id；subscribe 供 scheduled_messages_changed /
  // 重连的活更新）。呈现语义 = 旧壳 ScheduledMessageList：只渲染 pending/failed；取消/关闭失败
  // 提示同走 cancel 出口（服务端同一端点）。
  const { scheduledMessages, schedule: scheduleMessage, cancel: cancelScheduledMessage } = useScheduledMessages(
    currentSessionId || selectedSession.id,
    subscribe,
  )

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

  // —— W1-a 接线：待批权限与问答（逻辑层既有待答状态 → 产品界面）——

  // 可呈现的待答请求 = 逻辑层全量待答滤掉 ExitPlanMode（useChatRealtimeHandlers /
  // PermissionRequestsBanner 的同一过滤语义——plan 工具的应答界面在转录内 PlanDisplay，W1-b）。
  const actionableRequests = useMemo(
    () =>
      pendingPermissionRequests.filter(
        (request) => request.toolName !== 'ExitPlanMode' && request.toolName !== 'exit_plan_mode',
      ),
    [pendingPermissionRequests],
  )
  // 三路呈现各取首个（SSOT 的 #permPending 单卡契约 / c10 面板串行应答同口径）：普通工具请求
  // 走权限卡；AskUserQuestion / McpElicitation 各自换挂补稿面板（注册表路由的接线层同构）。
  const permRequest = actionableRequests.find(
    (request) => request.toolName !== 'AskUserQuestion' && request.toolName !== MCP_ELICITATION_TOOL_NAME,
  )
  const questionRequest = actionableRequests.find((request) => request.toolName === 'AskUserQuestion')
  const elicitationRequest = actionableRequests.find((request) => request.toolName === MCP_ELICITATION_TOOL_NAME)

  // 权限卡的展示换算（值换算不改规则；与 PermissionRequestsBanner 同一工具函数）：
  // rulechip 的规则串走 buildClaudeToolPermissionEntry（claude 工具语义，Bash 特判命令前缀）。
  // 换算与应答句柄都是普通派生（React Compiler 口径：无语义需求的手动记忆化不写——lint 基线不增长）。
  const permRawInput = permRequest ? formatToolInputForDisplay(permRequest.input) : undefined
  const permEntry = permRequest ? buildClaudeToolPermissionEntry(permRequest.toolName, permRawInput) : undefined
  const permCommand = (() => {
    if (!permRequest) return undefined
    const record = permRequest.input && typeof permRequest.input === 'object' && !Array.isArray(permRequest.input)
      ? (permRequest.input as Record<string, unknown>)
      : undefined
    const command = typeof record?.command === 'string' ? record.command.trim() : ''
    return command || undefined
  })()

  // 三动作应答（PermissionRequestsBanner 的同语义接线）：deny 带 userDeniedTool 文案；once 裸允许；
  // remember 先写 Claude 设置的允许规则（claude-only，逻辑层 handleGrantToolPermission 自查 provider）
  // 再带 rememberEntry 应答——同规则的多请求一并应答（matchingRequestIds 语义在接线层用同一
  // 工具函数重算）。
  const onPermDecide = (decision: PermDecision) => {
    if (!permRequest) return
    if (decision === 'deny') {
      handlePermissionDecision(permRequest.requestId, { allow: false, message: t('misc.userDeniedTool') })
      return
    }
    if (decision === 'once') {
      handlePermissionDecision(permRequest.requestId, { allow: true })
      return
    }
    const entry = buildClaudeToolPermissionEntry(permRequest.toolName, formatToolInputForDisplay(permRequest.input))
    if (entry && !getClaudeSettings().allowedTools.includes(entry)) {
      handleGrantToolPermission({ entry, toolName: permRequest.toolName })
    }
    const matchingIds = entry
      ? actionableRequests
          .filter(
            (request) =>
              buildClaudeToolPermissionEntry(request.toolName, formatToolInputForDisplay(request.input)) === entry,
          )
          .map((request) => request.requestId)
      : [permRequest.requestId]
    handlePermissionDecision(matchingIds, { allow: true, rememberEntry: entry })
  }

  // AskUserQuestion 的应答换算（AskUserQuestionPanel 同语义）：提交/跳过都是 allow，answers 塞回
  // updatedInput（原 input 保留，只并 answers）。
  const questionInput = questionRequest?.input as { questions?: Question[] } | undefined
  const onQuestionDecide = (decision: QuestionPanelDecision) => {
    if (!questionRequest) return
    handlePermissionDecision(questionRequest.requestId, {
      allow: decision.allow,
      updatedInput: { ...(questionInput ?? {}), answers: decision.answers },
    })
  }

  // MCP elicitation 的应答换算（McpElicitationPanel 同语义）：提交 = allow + { content }；
  // 拒绝（头部 ✕ / footer）= allow:false。
  const elicitationInput = elicitationRequest?.input as ElicitationToolInput | undefined
  const onElicitationDecide = (decision: ElicitationPanelDecision) => {
    if (!elicitationRequest) return
    handlePermissionDecision(
      elicitationRequest.requestId,
      decision.allow ? { allow: true, updatedInput: { content: decision.content } } : { allow: false },
    )
  }

  // c10 两值的成立条件上报（App → supStateFor → data-sup 单写者）：派生布尔对进 deps，
  // 变化即上报；卸载/条件消失回执假值（App 状态复位，防止残留串到别的会话）。
  const questionPending = questionRequest !== undefined
  const elicitationPending = elicitationRequest !== undefined
  useEffect(() => {
    onInteractivePending?.({ question: questionPending, elicitation: elicitationPending })
    return () => onInteractivePending?.({ question: false, elicitation: false })
  }, [elicitationPending, onInteractivePending, questionPending])

  // c24-transcript 的会话真值上报（W1-b 取证 2026-12-09，interactive 同款单写者通道）：
  // 转录消息数组非空 = 会话有消息（VM 的 messageCount 三处硬编码 0，supState.ts 头注）。
  // 变化即上报；卸载/清空回执假值——切换会话时旧值随 deps 变化复位，空态卡照常成立。
  const hasTranscriptMessages = visibleMessages.length > 0
  useEffect(() => {
    onSessionHasMessages?.(hasTranscriptMessages)
    return () => onSessionHasMessages?.(false)
  }, [hasTranscriptMessages, onSessionHasMessages])

  // 五个转录行态的成立条件派生（W1-e 小批①，interactive/sessionHasMessages 同款单写者通道）：
  // 行形态判定 = 消息流既有派生字段（isSubagentContainer / isThinking / reasoning /
  // memoryCitations / compact / isTaskNotification——useChatMessages 已归一），历史行与活跃流
  // 同一数组（可见窗口即真值窗，与渲染同源）。c06 的流式位不进真值——现管线思考行以整行
  // 到达、isStreaming 只在回复流缓冲行上（supState.ts 头注「W1-e 小批①」段）。
  // 等值守卫在 App 侧（reportTranscriptSup），流式 tick 的对象重建不会空转 useSupState。
  const transcriptSup = useMemo<TranscriptSupTruth>(() => {
    let subagent = false
    let reasoning = false
    let memoryCitations = false
    let compaction = false
    let taskNotification = false
    for (const message of visibleMessages) {
      if (message.isSubagentContainer) subagent = true
      if (message.isThinking) reasoning = true
      if (typeof message.reasoning === 'string' && message.reasoning.trim().length > 0) reasoning = true
      if (Array.isArray(message.memoryCitations) && message.memoryCitations.length > 0) memoryCitations = true
      if (message.compact) compaction = true
      if (message.isTaskNotification) taskNotification = true
    }
    return { subagent, reasoning, memoryCitations, compaction, taskNotification }
  }, [visibleMessages])
  useEffect(() => {
    onTranscriptSup?.(transcriptSup)
    return () => onTranscriptSup?.(EMPTY_TRANSCRIPT_SUP)
  }, [onTranscriptSup, transcriptSup])

  // C02 选择器的真实谓词（W1-d 二批）：空会话且模型目录已加载（loading 门关掉目录异步到达
  // 前的瞬态窗）而当前 provider 的 OPTIONS 为空——providerModels 有 FALLBACK 默认值、模型字面
  // 为空不可达（useChatProviderState.ts:150-160），目录空 = 模型菜单无项、发送无目标的真实
  // 「还没有模型」态。经 onComposerSup 的 picker 位上报（下方 composer 真值 effect）。
  const pickerVisible = visibleMessages.length === 0 && !providerModelsLoading && currentProviderModelOptions.length === 0

  // —— W1-c2 接线：定时列表 / 附件行 ——

  // 定时卡（ScheduledListSup 的卡数据 = 旧壳 ScheduledMessageList 的呈现语义换算，值换算不改
  // 规则）：只取 pending/failed（sent/cancelled 不上卡——旧壳同一过滤）；pending 的 when =
  // scheduledFor 的本地串（旧壳 toLocaleString 同款）、failed 的 reason = failureReason。
  // onDismiss = 既有 cancel 出口（pending 取消 / failed 关闭失败提示同一端点）。
  const scheduledCards = useMemo<ScheduledCardData[]>(
    () =>
      scheduledMessages.flatMap((message): ScheduledCardData[] => {
        if (message.status === 'pending') {
          return [
            {
              status: 'pending',
              when: new Date(message.scheduledFor).toLocaleString(),
              message: message.content,
              onDismiss: () => {
                void cancelScheduledMessage(message.id)
              },
            },
          ]
        }
        if (message.status === 'failed') {
          return [
            {
              status: 'failed',
              reason: message.failureReason ?? '',
              message: message.content,
              onDismiss: () => {
                void cancelScheduledMessage(message.id)
              },
            },
          ]
        }
        return []
      }),
    [cancelScheduledMessage, scheduledMessages],
  )

  // 定时菜单（SplitSend 四档 → 既有 schedule 出口）：固定三档按 data-sched 语义键换算发送时间
  // （ChatInterface handleScheduleMessage 同款——当前输入 + provider 设置入 options，成功清输入）；
  // 「自定义时间…」需要拾时器（旧壳 ScheduleMessagePopover 为 tailwind 组件，不在本批）——不派
  // 帧维持缺省（申报事项，见 lane5-report-w1c2）。
  const SCHEDULE_OFFSETS_MS: Record<string, number> = {
    '10 秒后发送': 10_000,
    '30 秒后发送': 30_000,
    '1 分钟后发送': 60_000,
  }
  const onPickSchedule = (sched: string) => {
    const offsetMs = SCHEDULE_OFFSETS_MS[sched]
    const content = input.trim()
    if (!offsetMs || !content) return
    void scheduleMessage({
      content,
      scheduledFor: new Date(Date.now() + offsetMs),
      options: { model: currentProviderModel, effort: currentProviderEffort, permissionMode },
    }).then((scheduled) => {
      if (scheduled) setInput('')
    })
  }

  // c11/c12 三态的成立条件上报（App → supStateFor 第 7 参 → data-sup 单写者）：派生布尔三元组
  // 进 deps，变化即上报；卸载/条件消失回执假值（interactive/c24 同款回执纪律）。queued 单独
  // 在场不上报成立位以外的东西——排队卡的呈现走 .show（W1-c1），queued 只参与 c11-withq 共存。
  // picker 位（W1-d）：C02 选择器的真实谓词（上方 pickerVisible）。
  // c16 三位（W1-e 小批③，追加成员不重排）：scrollBottom = isUserScrolledUp && 转录非空
  // （ChatInterface.tsx:486-498 锚语义）；loadAll = 「加载全部」浮层窗（showLoadAllOverlay 或
  // 加载中）且非完成窗；loadAllDone = loadAllJustFinished（2500ms 自动淡出定时器在 hook 内既有，
  // 「完成态自动淡出归产品承接」即此——胶囊撤除与 data-sup 同窗）。
  const scheduledMounted = scheduledCards.length > 0
  const attachmentsMounted = attachedFiles.length > 0
  const scrollBottomActive = isUserScrolledUp && visibleMessages.length > 0
  const loadAllDone = loadAllJustFinished
  const loadAllWindow = (showLoadAllOverlay || isLoadingAllMessages) && !loadAllDone
  useEffect(() => {
    onComposerSup?.({
      scheduled: scheduledMounted,
      queued: queuedDraft !== null,
      attachments: attachmentsMounted,
      picker: pickerVisible,
      scrollBottom: scrollBottomActive,
      loadAll: loadAllWindow,
      loadAllDone,
    })
    return () =>
      onComposerSup?.({
        scheduled: false,
        queued: false,
        attachments: false,
        picker: false,
        scrollBottom: false,
        loadAll: false,
        loadAllDone: false,
      })
  }, [
    attachmentsMounted,
    loadAllDone,
    loadAllWindow,
    onComposerSup,
    pickerVisible,
    queuedDraft,
    scrollBottomActive,
    scheduledMounted,
  ])

  // —— W1-e 小批③ 接线：C14 提及菜单 / 输入历史（真实数据、逻辑层既有链） ——

  // 提及菜单的成立窗 = hook 既有派生（useFileMentions：@ 后按名称/路径过滤最多 10 项；无匹配
  // 不渲染弹层）。菜单项词表 = filteredFiles 的形状换算；选中行 = selectedFileIndex 原样
  // （键盘 ↑↓/Tab/Enter/Esc 全在 hook 的 handleKeyDown 既有链——本组件只补呈现与点击出口）。
  const mentionMenuOpen = showFileDropdown && filteredFiles.length > 0
  const mentionChoices = useMemo<MentionItemData[]>(
    () => filteredFiles.map((file) => ({ name: file.name, path: file.path })),
    [filteredFiles],
  )
  const onPickMention = useCallback(
    (item: MentionItemData) => {
      const match = filteredFiles.find((file) => file.path === item.path)
      if (match) selectFile(match)
    },
    [filteredFiles, selectFile],
  )

  // 输入历史的显示位镜像：逻辑层 useInputHistory 的 navRef 是 ref（不重渲染、不导出——Q22 的
  // 可视弹层按批准形态由接线层派生显示位，行为链仍在 hook 的 handleKeyDown 既有入口）。派生
  // 规则与 hook 逐条同构（见 onComposerKeyDown 包装器）；渲染值以「input === 条目文本」自校正
  // （用户一改写即收起——hook 的 untouched 判定同款语义）。
  const historyScope = currentSessionId || selectedSession.id
  // 每渲染现读（localStorage ≤100 条/scope，parse 微秒级）：条目只在发送时增长（recordSentMessage），
  // 而发送本身即重渲染——memo 记账反而要造「已用依赖」。切会话不另立复位 effect（lint
  // set-state-in-effect 纪律）：显示位 recalledIndex 以「input === 条目文本」自校正，空输入下恒 null。
  const historyEntries = readInputHistory(historyScope)
  const [recallIndex, setRecallIndex] = useState<number | null>(null)
  const recalledIndex = recallIndex !== null && historyEntries[recallIndex] === input ? recallIndex : null
  const historyChoices = useMemo<HistoryItemData[]>(
    () =>
      historyEntries.map((text, index) => ({
        text,
        idx: `${index + 1}/${historyEntries.length}`,
        // 「第 N / M 条 · 时间」的时间缀不可得（readInputHistory 只存文本，逻辑层禁改）——如实省略。
        sub: `第 ${index + 1} / ${historyEntries.length} 条`,
      })),
    [historyEntries],
  )

  const onComposerKeyDown = useCallback(
    (event: ReactKeyboardEvent) => {
      // 显示位镜像（行为链不在这里）：与 useInputHistory.handleHistoryKeyDown 的同构规则——
      // 无修饰键的 ↑ 在空输入或未改写的回溯位上前进/后退，↓ 在未改写回溯位上前进、过最新位
      // 恢复草稿；其余键不碰显示位。
      if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const value = event.currentTarget.value
        const untouched = recalledIndex !== null && value === historyEntries[recalledIndex]
        if (event.key === 'ArrowUp') {
          if (value === '' || untouched) {
            if (!(untouched && recalledIndex === 0) && historyEntries.length > 0) {
              setRecallIndex(untouched ? recalledIndex! - 1 : historyEntries.length - 1)
            }
          }
        } else if (event.key === 'ArrowDown' && untouched) {
          setRecallIndex(recalledIndex! >= historyEntries.length - 1 ? null : recalledIndex! + 1)
        }
      }
      handleKeyDown(event)
    },
    [handleKeyDown, historyEntries, recalledIndex],
  )

  const onComposerInputChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      // 用户改写即出回溯（hook 的「box differs the user has edited」同款语义）——键盘回溯的
      // setInput 不经这里， untouched 位不受影响。
      if (recalledIndex !== null && event.target.value !== historyEntries[recalledIndex]) {
        setRecallIndex(null)
      }
      handleInputChange(event)
    },
    [handleInputChange, historyEntries, recalledIndex],
  )

  // 历史项点击回填（Q22 落定的「点击切换回填」批准形态）：经真实输入管线 handleInputChange
  // （同步 inputValueRef——立即 Enter 提交的是回填文本；与键盘回溯的 setInputFromHistory 同一
  // 仓库对）+ caret 落末尾（hook recall 同款 rAF）。回填后显示位收起：hook 的 navRef 不认识
  // 这次写入（视为已编辑），↑↓ 链按已编辑语义走——显示位与行为保持一致（申报事项）。
  const onPickHistory = useCallback(
    (item: HistoryItemData) => {
      if (!historyEntries.includes(item.text)) return
      onComposerInputChange({
        target: { value: item.text, selectionStart: item.text.length },
      } as ChangeEvent<HTMLTextAreaElement>)
      requestAnimationFrame(() => {
        textareaRef.current?.setSelectionRange(item.text.length, item.text.length)
      })
    },
    [historyEntries, onComposerInputChange, textareaRef],
  )

  // —— W1-d 接线：用量胶囊 / /cost 真实数据 / 斜杠菜单真实命令表 ——

  // 用量胶囊（#tokenChip）的真实值：tokenBudget 读数（模块尾注的 TokenUsageSummary 同语义
  // 值换算）→ K/M 格式化；无数据显示「—」（规则五②不显示假数）。title 同步真实值（SSOT
  // L1315 的 title 契约槽位）。
  const tokenLabel = useMemo(() => {
    const used = tokenBudgetUsed(tokenBudget)
    return used === null ? '—' : formatTokenCount(used)
  }, [tokenBudget])
  const tokenTitle = `已用量 ${tokenLabel} · 点击打开 /cost`

  // /cost 的开入口（W1-d 双通道）：onShowCost 开 #dlgCost（useDialogs 'cost' 类，Esc ④ 归
  // closeTopmost）+ 既有 showCostModal 执行链（useChatComposerState——/cost 同源，服务端按
  // context tokenUsage 换算 CostCommandData → commandModalPayload → 下方 onCostData 上报）。
  // TokenChip 点击与斜杠 /cost 项汇入同一处理器（SSOT L2553 的 openDlg('#dlgCost') 语义）。
  const openCost = useCallback(() => {
    onShowCost()
    showCostModal()
  }, [onShowCost, showCostModal])

  // /cost 数据上报（App 喂 CostDialog rows 的单写者通道）：payload 为 cost 类时如实上报
  // CostCommandData；清空/卸载回执 null（rows 回落「—」，不残留上一会话的数字）。
  useEffect(() => {
    onCostData?.(commandModalPayload?.kind === 'cost' ? (commandModalPayload.data as CostCommandData) : null)
    return () => onCostData?.(null)
  }, [commandModalPayload, onCostData])

  // —— W1-e 小批② 接线：c04 命令结果三屏入口真值 / c03 模型库数据真值 ——

  // c04 三屏的入口真值上报：commandModalPayload 的非 cost 类如实上报（/help /status /models
  // 命令执行链的服务端真结果，api.commands.execute）——App 据此开对应补稿弹窗（三形态按命令
  // 结果真值分支）；cost 走上方 onCostData 既有通道、其余类不上报（null）。清空/卸载回执 null。
  useEffect(() => {
    const kind = commandModalPayload?.kind
    onCommandModal?.(kind === 'help' || kind === 'status' || kind === 'models' ? commandModalPayload : null)
    return () => onCommandModal?.(null)
  }, [commandModalPayload, onCommandModal])

  // c03/c04-models 的数据真值上报：分 provider 目录 + 既有变更/选择出口 + 会话当前
  // provider/模型/会话 id（ModelLibraryTruth，src/modules/** 既有出口的原样再包装——
  // 值换算不改规则）。identity 经 useMemo 钉稳（目录/出口/当前值不变则对象引用不变，
  // 上报 effect 不空转——transcriptSup 的等值守卫同款手法）；卸载回执 null（App 关闭
  // 模型库弹窗，防止残留串会话）。
  const modelLibraryTruth = useMemo<ModelLibraryTruth>(() => ({
    catalog: providerModelCatalog,
    actions: providerModelActions,
    selectModel: selectProviderModel,
    provider,
    model: currentProviderModel,
    sessionId: currentSessionId || selectedSession.id,
  }), [currentProviderModel, currentSessionId, provider, providerModelActions, providerModelCatalog, selectProviderModel, selectedSession.id])
  useEffect(() => {
    onModelLibrary?.(modelLibraryTruth)
    return () => onModelLibrary?.(null)
  }, [modelLibraryTruth, onModelLibrary])

  // 斜杠菜单的真实命令表（W1-d）：filteredCommands = useSlashCommands 的现过滤输出（无输入
  // 查询 = 全表；按输入前缀过滤时与旧壳 CommandMenu 同一数据源）。SlashCommand → SlashMenu
  // 词表形状（label = 命令名、sub = 描述——缺省空串不显示假描述；cost = data-cost 语义键）。
  // 空表（命令清单未到达/取数失败）如实空——nbadge 的 count 本就是同一出口的 slashCommandsCount。
  const slashChoices = useMemo(
    () =>
      filteredCommands.map((command) => ({
        label: command.name,
        sub: command.description ?? '',
        cost: command.name === '/cost' || undefined,
      })),
    [filteredCommands],
  )

  // —— W1-d 二批接线：fork / 编辑并重发 / C02 选择器 ——

  // fork（旧壳 ChatInterface handleForkFromMessage L329-346 同款组装面，只换导航出口）：
  // api.forkSession(source, { upToAnchorId: anchorId }) → onNavigateSession(forkedSessionId)。
  // gate = supportsAnchoredForking（per-message fork 只给锚定 fork 的 runtime——kimi 等整会话
  // fork 的不出回调，MsgUser 的 fork 钮保持无 onClick 的 DOM 常驻形态）。
  const onForkFromMessage = supportsAnchoredForking
    ? async (message: TranscriptMessage) => {
        const anchorId = message.transcriptAnchorId
        if (!anchorId) return
        try {
          const response = await api.forkSession(selectedSession.id, { upToAnchorId: anchorId })
          const payload = (await response.json()) as { data?: { sessionId?: string }; message?: string }
          const forkedSessionId = payload?.data?.sessionId
          if (!response.ok || typeof forkedSessionId !== 'string') {
            throw new Error(payload?.message || `HTTP ${response.status}`)
          }
          onNavigateSession?.(forkedSessionId)
        } catch (error) {
          console.error('Error forking session:', error)
        }
      }
    : undefined

  // 编辑并重发 = 既有 beginEditMessage 出口（editingAnchorId → 提交走 chat.edit-send，
  // hook L1040-1071 的语义——输入回填 + 焦点，提交后锚清）。gate = supportsMessageEditing
  // && !isProcessing（旧壳 ChatInterface L476 同款）。取消编辑无设计面（SSOT composer 无编辑态
  // 元素，不发明）——重选消息即换锚、提交后锚清（hook 语义）。
  const onEditResend = supportsMessageEditing && !isProcessing ? beginEditMessage : undefined

  // C02 选择器的分 provider 真实模型表（providerModelCatalog → 组件词表形状；目录未覆盖的
  // provider 如实空——组件内不回落演示词表）。选择器本体的谓词（pickerVisible）与上报在上方
  // c24-transcript 段之后。
  const pickerModels = useMemo(
    () =>
      Object.entries(providerModelCatalog).map(([providerId, catalog]) => ({
        provider: providerId,
        models: catalog.OPTIONS.map((option) => ({ id: option.value, label: option.label })),
      })),
    [providerModelCatalog],
  )

  // 模型行提交（旧壳 ProviderSelectionEmptyState handleModelSelect 同语义：选好就记住——
  // writeSelectedProvider + setProvider 切 provider，selectProviderModel 持久化模型并按会话
  // 写活动模型；提交后聚焦输入框——同组件的 setTimeout(focus) 收尾，评审 P3-f 补）。
  // 提交后当前 provider 的 OPTIONS 非空 → pickerVisible 翻假 → 选择器撤。
  const onPickerPickModel = useCallback(
    (modelId: string, providerId: string) => {
      const target = providerId as LLMProvider
      writeSelectedProvider(target)
      setProvider(target)
      void selectProviderModel(target, modelId, currentSessionId || selectedSession.id)
      window.setTimeout(() => textareaRef.current?.focus(), 100)
    },
    [currentSessionId, selectProviderModel, selectedSession.id, setProvider, textareaRef],
  )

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
      topOverlay={
        /* 「加载全部」双胶囊（C16）：浮层窗（待触发/加载中）或完成窗在场才挂（c11 先例）。
           total = totalMessages 真值（胶囊「加载全部消息 (N)」的服务端计数）；完成态文案走
           i18n 既有键（锚点 LoadAllMessagesOverlay 同源）；点击 = 既有 loadAllMessages 出口。
           sticky top:10px 须以滚动容器为父级——ChatPane 直挂为 .chat-scroll 首孩子（fixture
           Batch10dState 同位），组件产出两枚胶囊、可见性由 data-sup 的 c16-load-all(-done)
           切片规则各放出一枚。 */
        loadAllWindow || loadAllDone ? (
          <LoadAllOverlaySup total={totalMessages} doneText={t('session.messages.allLoaded')} onLoadAll={loadAllMessages} />
        ) : null
      }
      composer={
        <>
          {/* c10 两面板（W1-a）：待答请求在场才挂载（产品不渲染无数据的面板），可见性由
              data-sup=c10-* 的切片规则放出并整体隐藏 composer——挂载位 = composer 槽内、
              .composer 之前（sup-01 面板同位）。 */}
          {questionRequest && (
            <QuestionPanel
              questions={questionInput?.questions ?? []}
              onDecide={onQuestionDecide}
            />
          )}
          {elicitationRequest && (
            <ElicitationPanel
              title={elicitationInput?.displayName || elicitationInput?.serverName || 'MCP'}
              tag="MCP"
              message={elicitationInput?.message ?? ''}
              fields={readElicitationFields(elicitationInput?.requestedSchema)}
              onDecide={onElicitationDecide}
            />
          )}
          {/* 指示器（W1-c1）：SSOT L1258 的 #indicator 同位——转录区尾（.chat-scroll 之后）、
              .composer 之前（composer 插槽内、c10 面板之后、Composer 之前；固定装置
              ChatThinkingState 同款）。静息 display:none 由切片 .indicator 规则落（class-即-状态，
              .show 随 running）。running = useChatSessionState 的 isProcessing（processingSessions
              派生的「本会话回合运行中」真值）；onStop = 既有停止出口 handleAbortSession
              （chat.abort，canAbortSession 内闸）——indStop 点击与 Esc ⑥（App 的 onIndicatorStop
              → #indStop 点击）汇入同一回调。计时不传 seconds——组件按头注口径自跑
              （running 时每秒 +1，indStop 语义由回调承担，组件不发 snack）。 */}
          <Indicator running={isProcessing} onStop={handleAbortSession} />
          {/* 拖放的隐藏 file input（W1-c2）：逻辑层 useChatComposerState 既有 useDropzone 出口的
              getInputProps（自带视觉隐藏的内联样式，react-dropzone 契约）；btnAttach 的
              openAttachmentPicker 与拖放共用同一 input。supportsAttachments 能力矩阵 gate——
              无能力不铺拖放入口（旧壳 ChatComposer 同款，避免静默丢文件路径）。 */}
          {supportsAttachments && <input {...getInputProps()} />}
          <Composer
            topFloat={
              /* 滚动到底浮钮（C16）：isUserScrolledUp && 转录非空才挂（ChatInterface.tsx:486-498
                 锚语义；产品不渲染无数据的钮，c11 先例）。点击 = 既有 scrollToBottomAndReset 出口
                 （回底 + 复位 isUserScrolledUp——旧壳同名链）。 */
              scrollBottomActive ? (
                <ScrollBottomSup label={t('input.scrollToBottom')} onScrollToBottom={scrollToBottomAndReset} />
              ) : null
            }
            assistMenus={
              /* C14 两弹层（sup-01 迁入段同位 = .c14-input-anchor 内、inputcard 之前；互斥由
                 构造保证——回溯位的 input 非空时提及窗已关）。bare = 产品实例摘 .sup token
                 （c15 chip 类名归一先例）：assist 窗的可见性由「数据在场才挂载 + .menu.open」
                 承载，免受 [data-sup] .sup 基线隐藏（他态持有 data-sup 的窗口——如转录挂着
                 c06 推理行——弹层照常可见）；c14 两值不作 supStateFor 条件——见组件头注。 */
              mentionMenuOpen ? (
                <MentionMenuSup bare items={mentionChoices} selected={selectedFileIndex} onPick={onPickMention} />
              ) : recalledIndex !== null ? (
                <HistoryMenuSup bare items={historyChoices} selected={recalledIndex} onPick={onPickHistory} />
              ) : null
            }
            assistInline={
              /* 历史回溯徽标（sup-01 迁入段同位 = inputcard 内、#ta 后）：回溯位在场才挂；
                 文本 = 当前回填的条目原文，徽标 = 「历史 N/M」显示位；bare 同上。 */
              recalledIndex !== null ? (
                <HistoryBadgeSup bare text={input} badge={`历史 ${recalledIndex + 1}/${historyEntries.length}`} />
              ) : null
            }
            compTop={
              <>
                {/* 转向卡（W1-c1）：本 tab 已派发进运行回合、agent 未读的转向消息
                    （useChatComposerState 的 pendingSteers——按会话过滤后的 visiblePendingSteers）。
                    挂载位 = SSOT comp-top 首孩子 #steerArea（.steer-slot，fixture ChatDemoComposer
                    同款）。文案按既有 steer 链的 status 落：sending = L2544 注入态「发送中…」、
                    accepted = L2546 读达文案「· 将在下一个工具调用边界读取」；delivered 移除与
                    refused 回队列由 hook 的 handleSteerOutcome 承担（useChatRealtimeHandlers 的
                    chat_steer_accepted / live echo / STEER_UNAVAILABLE 既有帧，不发明新帧）。 */}
                {pendingSteers.length > 0 && (
                  <div className="steer-slot" id="steerArea">
                    {pendingSteers.map((steer) => (
                      <SteerCard
                        key={steer.messageId}
                        text={steer.status === 'accepted' ? '· 将在下一个工具调用边界读取' : '发送中…'}
                      />
                    ))}
                  </div>
                )}
                {/* 定时列表（W1-c2）：pending/failed 定时消息在场才挂（sup-01 迁入段孩子序：
                    steer-slot → .sched-list → qcard → permcard → attRow 的列表位；产品不渲染
                    无数据的列表）。真实卡数据 = useScheduledMessages 换算（ScheduledMessageList
                    旧壳语义）；两个 .sched-list 同喂真实卡（可见性由 data-sup=c11-* 决定放哪个——
                    sup-01 同机制）。withQCard=false（2026-12-10 控制者裁决 P2-a，评审确认）：
                    c11-withq 成立时真实 QueueCard 必在场（composer 真值定义），那张真实卡就是
                    设计稿的 #qcard——产品不重复渲染 sup 化骨架，双 #qcard/#qMsg/#qSteer 重复
                    id 的隐患随之消除（lane5-report-w1c2 申报②的裁决落法）。 */}
                {scheduledCards.length > 0 && (
                  <ScheduledListSup
                    onlyCards={scheduledCards}
                    withQCards={scheduledCards}
                    withQCard={false}
                  />
                )}
                {/* 排队卡（W1-c1）：queuedDraft 在场才挂（W1-a 权限卡同款的条件挂载——产品不渲染
                    无数据的卡；静息骨架由固定装置 l0.chat.queue 承载）。文案 = SSOT L2533 的拼接
                    格式「排队中 · +草稿」；转向动作按能力矩阵 gate（chat.steer 的 supportsSteering）
                    + 回合运行中（旧壳 ChatComposer 同款：回合已结束由排队派发接管），
                    steerQueuedDraft 内层再闸一次。 */}
                {queuedDraft && (
                  <QueueCard
                    visible
                    message={`排队中 · ${queuedDraft.content}`}
                    onSteer={supportsSteering && isProcessing ? steerQueuedDraft : undefined}
                  />
                )}
                {/* 权限卡（W1-a）：普通工具请求在场才挂（SSOT #permPending 单卡契约；pop =
                   showPerm 进场动画——每次挂载即进场）。展示串是真实请求的换算，非演示文案。 */}
                {permRequest ? (
                  <PermCard
                    title={`${permRequest.toolName} 请求权限`}
                    description={permCommand}
                    rule={permEntry ? `规则：${permEntry}` : undefined}
                    input={permRawInput || undefined}
                    visible
                    pop
                    onDecide={onPermDecide}
                  />
                ) : undefined}
                {/* 附件行（W1-c2）：待发附件在场才亮（SSOT L1276 的 #attRow 内联 display 契约，
                    comp-top 尾位——sup-01 迁入段与 SSOT comp-top 段同序）。chips = attachedFiles
                    文件名；移除走 setAttachedFiles（旧壳 ChatInterface onRemoveAttachment 同款
                    filter 语义，回调带 chip 下标）。可见性是内联 display 不吃 data-sup——c11 态
                    赢时 chips 照常可见。 */}
                <AttachRow
                  visible={attachmentsMounted}
                  attachments={attachedFiles.map((file) => file.name)}
                  onRemove={(index) =>
                    setAttachedFiles((previous) => previous.filter((_, currentIndex) => currentIndex !== index))
                  }
                />
              </>
            }
            input={input}
            textareaRef={textareaRef}
            // 拖放（W1-c2）：逻辑层 useDropzone 的 getRootProps 经 textareaProps 展开到 #ta
            // （Composer 契约属性在展开序之后不被覆盖；react-dropzone 自带 role=presentation，
            // aria-label 全局属性按 ARIA conflict-resolution 使呈现回退文本域隐含语义）。
            // onAttachPicker = btnAttach（#i-clip）→ openAttachmentPicker 既有出口；定时菜单
            // = SplitSend 四档 → 既有 schedule 出口（onPickSchedule 内换算发送时间）。
            textareaProps={supportsAttachments ? (getRootProps() as HTMLAttributes<HTMLTextAreaElement>) : undefined}
            onAttachPicker={supportsAttachments ? openAttachmentPicker : undefined}
            onPickSchedule={onPickSchedule}
            placeholder={t('input.placeholder', { provider: providerLabel })}
            onTextareaKeyDown={onComposerKeyDown}
            onInputChange={onComposerInputChange}
            onTextareaInput={handleTextareaInput}
            onTextareaClick={handleTextareaClick}
            onTextareaPaste={supportsAttachments ? handlePaste : undefined}
            sendLabel={t('input.send')}
            onSend={() => void handleSubmit(asSubmitEvent())}
            slashCount={String(slashCommandsCount)}
            // 斜杠菜单（W1-d 真实命令表）：/cost 的语义键（data-cost）走「开对话框 + showCostModal
            // 执行链」双通道（上方 openCost）；其余命令走既有执行链 handleCommandSelect（旧壳
            // CommandMenu 同款——skill 命令插输入、其余 executeNonSkillCommand，真实执行语义
            // 全在逻辑层）。菜单词表 = slashChoices（filteredCommands 映射，上方）。
            slashCommands={slashChoices}
            onPickCommand={(command) => {
              if (command.cost) {
                openCost()
                return
              }
              const match = filteredCommands.find((entry) => entry.name === command.label)
              if (match) handleCommandSelect(match, -1, false)
            }}
            onShowCost={openCost}
            tokenLabel={tokenLabel}
            tokenTitle={tokenTitle}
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
        </>
      }
      emptyPicker={pickerVisible}
      // 空转录卡（W1-d）：空转录会话的本体卡（sup-empty-transcript）+ 三枚起手建议接 composer
      // 的既有 setInput 出口（组件头注「点击行为随 composer 进来」）。
      emptyTranscript
      onSuggestion={setInput}
      picker={
        <ProviderPicker
          activeProvider={provider}
          modelsByProvider={pickerModels}
          selectedModel={currentProviderModel}
          onPickModel={onPickerPickModel}
        />
      }
      onFork={onForkFromMessage}
      onEditResend={onEditResend}
      scrollRef={scrollContainerRef}
      onWheel={handleScroll}
      onTouchMove={handleScroll}
      onLoadEarlier={loadEarlierMessages}
    />
  )
}
