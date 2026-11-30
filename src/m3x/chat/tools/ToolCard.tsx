// src/m3x/chat/tools/ToolCard.tsx —— 工具卡全家族的卡壳与路由（任务 5.3）。SSOT
// design-X1-refine-412.html L307–323 + L1197 起实例标记的 DOM 契约：.toolcard
// （tc-run/tc-bad 左缘色）> button.tc-head[data-toggle]（tc-ic + 包裹 span（tc-name/
// tc-sub/diff-badges，:nth-of-type(2) 吃 flex:1）+ tc-badge + tc-chev）+ .tc-body，
// 体按 variants.ts 解析的 kind 走子组件（tc-cmd/tc-out、DiffBlock、ChecklistCard+Wavy、
// PlanCard）。开合沿用 SSOT bindTranscript 的 class-即-状态语义（Esc 纪律：classList
// 即状态的层维持 DOM 检测，MsgAi 同款）。分组卡 .toolcard.tc-group 头按
// ToolGroupContainer 语义（label/x 计数/preview/diff 合计），孩子收进 .tc-children。
// 数据来源：注册表（toolConfigs，原样复用）的 getValue/title/getContentProps +
// 逻辑层 diff 计算（calculateDiff/summarizeDiff）；demoCard（任务 5.2 的演示呈现字段）
// 退役后，真实会话的工具行由本组件接管。
import type { DiffCalculator, TodoItem, ToolGroupItem } from '@/shared/types'
import { calculateDiff, parseToolPayload } from '@/modules/chat/utils/messageTransforms'
import { getToolConfig, type ToolDisplayConfig } from '@/modules/chat/tools/configs/toolConfigs'
import { ChecklistCard } from '@/m3x/chat/tools/ChecklistCard'
import { DiffBadges, DiffBlock } from '@/m3x/chat/tools/DiffBlock'
import { PlanCard } from '@/m3x/chat/tools/PlanCard'
import { badgesFromDiffLines, checklistProgress, deriveStatus, displayNameFor, iconFor, resolveVariant, rowsFromDiffLines, type DiffRow, type ToolStatusKind } from '@/m3x/chat/tools/variants'
import { Icon } from '@/m3x/ui/Icon'

type ParsedRecord = Record<string, unknown>

const asRecord = (value: unknown): ParsedRecord =>
  value && typeof value === 'object' ? (value as ParsedRecord) : {}

/** 结果文本的行（tc-out 逐行；空行不出卡）。 */
const resultLines = (toolResult?: { content?: unknown } | null): string[] => {
  if (!toolResult || toolResult.content == null) return []
  return String(toolResult.content)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)
}

/** 徽标推导：显式 label > 状态（运行中/错误）> kind 计数（3/5、已应用）> 结果首行。 */
const badgeOf = (
  kind: ReturnType<typeof resolveVariant>,
  status: ToolStatusKind,
  resultLines_: ReadonlyArray<string>,
  input: ParsedRecord,
): { kind: 'ok' | 'run' | 'bad'; label: string } | undefined => {
  if (status === 'running') return { kind: 'run', label: '运行中' }
  if (status === 'error' || status === 'denied') {
    return { kind: 'bad', label: resultLines_[0] ?? '失败' }
  }
  if (kind === 'checklist') {
    const todos = Array.isArray(input.todos) ? (input.todos as TodoItem[]) : []
    const progress = checklistProgress(todos)
    return { kind: 'ok', label: `${progress.done}/${progress.total}` }
  }
  if (kind === 'diff') return { kind: 'ok', label: '已应用' }
  if (resultLines_.length > 0) return { kind: 'ok', label: resultLines_[0] }
  return undefined
}

/** tc-sub：one-line 走注册表 getValue，其余走 title（函数按输入求值）。 */
const subOf = (config: ToolDisplayConfig['input'], input: ParsedRecord): string | undefined => {
  const value = config.type === 'one-line' ? config.getValue?.(input) : undefined
  const title = typeof config.title === 'function' ? config.title(input) : config.title
  const text = String(value ?? title ?? '').trim()
  return text.length > 0 ? text : undefined
}

// SSOT bindTranscript（L2427–2431）同款：data-toggle 点按开合 .open（class-即-状态）。
const toggleCard = (event: React.MouseEvent<HTMLButtonElement>) => {
  event.currentTarget.closest('.toolcard')?.classList.toggle('open')
}

/** tc-cmd：命令族（Bash/PowerShell）单行 `$ 命令`（SSOT 运行卡 L2543 同款）。 */
const commandOf = (toolName: string, input: ParsedRecord): string | undefined => {
  if (toolName !== 'Bash' && toolName !== 'PowerShell') return undefined
  const command = input.command
  return typeof command === 'string' && command.trim() ? `$ ${command}` : undefined
}

type ToolCardProps = {
  toolName: string
  toolInput?: unknown
  toolResult?: { content?: unknown; isError?: boolean } | null
  /** diff 变体的行计算器（会话缓存实例；缺省用逻辑层 calculateDiff）。 */
  createDiff?: DiffCalculator
}

export function ToolCard({ toolName, toolInput, toolResult, createDiff }: ToolCardProps) {
  const config = getToolConfig(toolName)
  const input = asRecord(parseToolPayload(toolInput))
  const status = deriveStatus(toolResult)
  const kind = resolveVariant(toolName, toolResult)
  const lines = resultLines(toolResult)

  if (kind === 'plan') {
    const contentProps = config.input.getContentProps?.(input) ?? {}
    const planText = String(contentProps.content ?? '')
    const items = planText.split('\n').map((line) => line.trim()).filter(Boolean)
    const title = typeof config.input.title === 'function' ? config.input.title(input) : config.input.title
    return <PlanCard title={String(title ?? 'Plan')} items={items} />
  }

  // diff 变体：注册表 getContentProps 的 old/new 经逻辑层 diff 计算映到 SSOT 行与徽标
  let diffRows: ReadonlyArray<DiffRow> = []
  let diffStats: ReturnType<typeof badgesFromDiffLines> | undefined
  if (kind === 'diff') {
    const contentProps = config.input.getContentProps?.(input) ?? {}
    const oldContent = String(contentProps.oldContent ?? '')
    const newContent = String(contentProps.newContent ?? '')
    const diff = (createDiff ?? calculateDiff)(oldContent, newContent)
    diffRows = rowsFromDiffLines(diff)
    diffStats = badgesFromDiffLines(diff)
  }

  // checklist 变体：注册表 getContentProps 的 todos（回退直接读输入，二者同一形状）
  let todos: ReadonlyArray<TodoItem> = []
  if (kind === 'checklist') {
    const contentProps = config.input.getContentProps?.(input) ?? {}
    if (Array.isArray(contentProps.todos)) todos = contentProps.todos as TodoItem[]
    else if (Array.isArray(input.todos)) todos = input.todos as TodoItem[]
  }

  const badge = badgeOf(kind, status, lines, input)
  const sub = subOf(config.input, input)
  const command = commandOf(toolName, input)
  const cardClass = [
    'toolcard',
    status === 'running' ? 'tc-run' : '',
    status === 'error' || status === 'denied' ? 'tc-bad' : '',
    config.input.defaultOpen === true ? 'open' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={cardClass}>
      <button className="tc-head" data-toggle="" onClick={toggleCard}>
        <span className="tc-ic"><Icon id={iconFor(toolName)} size={16} /></span>
        <span>
          <span className="tc-name">{displayNameFor(toolName)}</span>
          {sub !== undefined && <span className="tc-sub">{` ${sub}`}</span>}
          {diffStats && <DiffBadges stats={diffStats} />}
        </span>
        {badge && (
          <span className={`tc-badge ${badge.kind}`}>
            <Icon id={badge.kind === 'run' ? 'i-loader' : 'i-check'} className={badge.kind === 'run' ? 'spin' : undefined} />
            {badge.label}
          </span>
        )}
        <Icon id="i-down" size={18} className="tc-chev" />
      </button>
      <div className="tc-body">
        {command !== undefined && <div className="tc-cmd">{command}</div>}
        {kind !== 'diff' && kind !== 'checklist' &&
          lines.map((line, index) => (
            <div className="tc-out" key={`${index}-${line}`}>{line}</div>
          ))}
        {kind === 'diff' && <DiffBlock rows={diffRows} />}
        {kind === 'checklist' && <ChecklistCard todos={todos} />}
      </div>
    </div>
  )
}

/** 分组卡：.toolcard.tc-group，头按 ToolGroupContainer 语义（label / x 计数 / preview /
    diff 合计），孩子收进 .tc-children（.tc-group.open 显示，切片 L337–338）。 */
export function ToolGroupCard({ group, createDiff }: { group: ToolGroupItem; createDiff?: DiffCalculator }) {
  const config = getToolConfig(group.toolName)
  const label = config.input.label || group.toolName

  // useGroupDiffStats 同族：分组合计只对 diff 工具存在，逐条 old/new 累加
  let diffStats: ReturnType<typeof badgesFromDiffLines> | undefined
  if (config.input.contentType === 'diff' && config.input.getContentProps) {
    let added = 0
    let removed = 0
    let counted = 0
    for (const message of group.messages) {
      const contentProps = config.input.getContentProps(asRecord(parseToolPayload(message.toolInput)))
      if (typeof contentProps?.oldContent !== 'string' || typeof contentProps?.newContent !== 'string') continue
      const stats = badgesFromDiffLines((createDiff ?? calculateDiff)(contentProps.oldContent, contentProps.newContent))
      added += stats.added
      removed += stats.removed
      counted += 1
    }
    if (counted > 0) diffStats = { added, removed }
  }

  return (
    <div className="toolcard tc-group">
      <button className="tc-head" data-toggle="" onClick={toggleCard}>
        <span className="tc-ic"><Icon id={iconFor(group.toolName)} size={16} /></span>
        <span>
          <span className="tc-name">{displayNameFor(label)}</span>
          {group.preview && <span className="tc-sub">{` ${group.preview}`}</span>}
          {diffStats && <DiffBadges stats={diffStats} />}
        </span>
        <span className="tc-badge">{`x${group.messages.length}`}</span>
        <Icon id="i-down" size={18} className="tc-chev" />
      </button>
      <div className="tc-children">
        {group.messages.map((message, index) => (
          <ToolCard
            key={message.toolId ?? index}
            toolName={message.toolName ?? group.toolName}
            toolInput={message.toolInput}
            toolResult={message.toolResult}
            createDiff={createDiff}
          />
        ))}
      </div>
    </div>
  )
}
