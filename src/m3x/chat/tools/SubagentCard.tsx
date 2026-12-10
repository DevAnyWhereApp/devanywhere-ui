// src/m3x/chat/tools/SubagentCard.tsx —— W1-e 小批①（转录行类补稿进产品 2026-12-10）：C05
// 子代理面板的产品行。补稿 SubagentSup 的两个静态 .sup（折叠四态 / 展开时间线）在产品里收拢为
// **一张可交互卡**（tc-head 折叠态 + tc-body 展开态内容，data-toggle 点按开合——ToolCard 同款
// class-即-状态；展开态内容 = 展开时间线状态的 sup-01 迁入段结构）。DOM 类结构照 sup-01 迁入段
// C05 两态（.toolcard.tc-subagent(.tc-run/.tc-bad/.tc-stopped) + sa-meta/sa-box/sa-prompt/
// sa-timeline/sa-note/sa-more-row/sa-trunc + prov-chip.sa-nick）；产品行不带 .sup 包装类
// （c15 chip 的类名归一先例——可见性由「数据在场才渲染」承载，data-sup 不吃行可见性，
// supState.ts 头注「W1-e 小批①」段）。
// 数据源 = 消息流既有派生（isSubagentContainer 行的 subagent / subagentActivity / toolInput /
// toolResult——useChatMessages 的 normalizedToChatMessages 已归一），形状换算照逻辑锚点
// src/modules/chat/tools/SubagentPanel.tsx 的字段语义（label = type ?? subagent_type ?? 'Agent'、
// nickname = name ≠ type、description = subagent.description ?? input.description、
// prompt = input.prompt、status 缺省 = 有结果即 completed、untransmittedCount =
// activityCount − 收到条数）；时间线的工具条目经 ToolCard 注册表路径渲染（锚点 SubagentPanel
// 同款决策——子代理的 shell/diff 卡与主线程同构），旁白条目 = sa-note 两变体（thinking 斜体）。
// 逻辑层只读禁改；与补稿逐字常量的对账仍归 chatSupplements.test（本组件不进固定装置）。
import { useState } from 'react'

import type { ChatMessage, SubagentActivity } from '@/shared/types'
import { parseToolPayload } from '@/modules/chat/utils/messageTransforms'
import { ToolCard } from '@/m3x/chat/tools/ToolCard'
import { Md } from '@/m3x/chat/Md'
import { Icon } from '@/m3x/ui/Icon'

// 结果文本的解包（锚点 SubagentPanel.readResultText 的展示层移植——模块私有禁改不导出，
// MsgActions 的 toPlainText 同款「纯文本转换属呈现语义」先例）：块数组形状
// [{type:'text',text}] 拼接为 markdown，包裹数组先 JSON 解包。
const readResultText = (content: unknown): string => {
  if (Array.isArray(content)) {
    return content
      .filter((part) => typeof part === 'object' && part !== null && (part as { type?: string }).type === 'text')
      .map((part) => String((part as { text?: string }).text ?? ''))
      .join('\n\n')
  }
  const text = typeof content === 'string' ? content : content == null ? '' : JSON.stringify(content)
  const trimmed = text.trim()
  if (trimmed.startsWith('[')) {
    try {
      return readResultText(JSON.parse(trimmed))
    } catch {
      return text
    }
  }
  return text
}

// 分页上限（锚点 INITIALLY_RENDERED_ACTIVITIES 同值：长回合的百级工具渲染器不随卡挂载全量进
// DOM，「显示其余 N 步」逐段放开）。步进 = 锚点的 ×4 同值。
const INITIALLY_RENDERED_ACTIVITIES = 25
const RENDER_LIMIT_STEP = INITIALLY_RENDERED_ACTIVITIES * 4

// status → 卡类与徽标（SubagentSup 的 SUBAGENT_STATUS_BADGE 同表——completed 徽标文案按
// 工具次数派生：N 次工具 / 完成）。
const SUBAGENT_STATUS_BADGE: Record<string, { card: string; badge: string; icon: string; spin?: boolean }> = {
  running: { card: ' tc-run', badge: ' run', icon: 'i-loader', spin: true },
  completed: { card: '', badge: ' ok', icon: 'i-check' },
  failed: { card: ' tc-bad', badge: ' bad', icon: 'i-shield-alert' },
  stopped: { card: ' tc-stopped', badge: '', icon: 'i-stop' },
}

// SSOT bindTranscript（L2427–2431）同款：data-toggle 点按开合 .open（class-即-状态）。
const toggleCard = (event: React.MouseEvent<HTMLButtonElement>) => {
  event.currentTarget.closest('.toolcard')?.classList.toggle('open')
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

const asString = (value: unknown): string => (typeof value === 'string' ? value : '')

/** 时间线条目（锚点 SubagentActivity）：tool 条目经 ToolCard 注册表路径；text/thinking 条目 =
 * sa-note 两变体（thinking 斜体——切片职责）。 */
function SubagentTimeline({ entries }: { entries: ReadonlyArray<SubagentActivity> }) {
  return (
    <div className="sa-timeline">
      {entries.map((entry, index) =>
        entry.kind === 'tool' ? (
          <ToolCard
            key={entry.toolId ?? `activity-${index}`}
            toolName={entry.toolName || 'UnknownTool'}
            toolInput={entry.toolInput}
            toolResult={entry.toolResult}
          />
        ) : (
          <div className={`sa-note${entry.kind === 'thinking' ? ' thinking' : ''}`} key={`activity-${index}`}>
            <svg className="ic"><use href={entry.kind === 'thinking' ? '#i-sparkles' : '#i-chat'} /></svg>
            <span>{asString(entry.content)}</span>
          </div>
        ),
      )}
    </div>
  )
}

/** C05 子代理卡：isSubagentContainer 行的产品呈现（折叠 = tc-head 摘要；展开 = 任务 prompt +
 * 时间线 + 结果——sup-01 C05 展开态的结构）。 */
export function SubagentCard({ message }: { message: ChatMessage }) {
  const parsed = asRecord(parseToolPayload(message.toolInput))
  const subagent = message.subagent
  const status = subagent?.status ?? (message.toolResult ? 'completed' : 'running')
  const badge = SUBAGENT_STATUS_BADGE[status] ?? SUBAGENT_STATUS_BADGE.completed!
  // Claude 命名代理预设（Explore/Plan）；Codex 无 type → 中性 'Agent' 承载、昵称并列（锚点语义；
  // 昵称比较对齐补稿的 resolvedType 口径——name 等于回退型不重复亮胶囊）。
  const label = asString(subagent?.type) || asString(parsed.subagent_type) || 'Agent'
  const nickname = subagent?.name !== undefined && subagent.name !== label ? subagent.name : undefined
  const description = asString(subagent?.description) || asString(parsed.description)
  const prompt = asString(parsed.prompt)
  const model = asString(subagent?.model)
  const entries = Array.isArray(message.subagentActivity) ? message.subagentActivity : []
  const [renderLimit, setRenderLimit] = useState(INITIALLY_RENDERED_ACTIVITIES)
  const visibleEntries = entries.slice(0, renderLimit)
  const hiddenCount = entries.length - visibleEntries.length
  // 服务端为传输截断很长的回合（activityCount > 收到条数）：如实说，不暗示代理停在这里（锚点语义）。
  const untransmittedCount = Math.max(0, (subagent?.activityCount ?? entries.length) - entries.length)
  const toolCount = entries.filter((entry) => entry.kind === 'tool').length
  const resultText = readResultText(message.toolResult?.content).trim()

  return (
    <div className={`toolcard tc-subagent${badge.card}`}>
      <button className="tc-head" data-toggle="" onClick={toggleCard}>
        <span className="tc-ic"><Icon id="i-tree" size={16} /></span>
        <span>
          <span className="tc-name">{label}</span>
          {description.length > 0 && <span className="tc-sub" title={description}>{` / ${description}`}</span>}
          {nickname !== undefined && <span className="prov-chip sa-nick">{nickname}</span>}
        </span>
        <span className={`tc-badge${badge.badge}`}>
          <Icon id={badge.icon} className={badge.spin ? 'spin' : undefined} />
          {status === 'completed' ? (toolCount > 0 ? `${toolCount} 次工具` : '完成') : status === 'running' ? '运行中' : status === 'failed' ? '失败' : '已停止'}
        </span>
        <Icon id="i-down" size={18} className="tc-chev" />
      </button>
      <div className="tc-body">
        {model.length > 0 && (
          <div className="sa-meta">
            <span className="prov-chip">{model}</span>
            {status === 'running' && <span className="sa-meta-txt">{`已执行 ${entries.length} 步`}</span>}
          </div>
        )}
        {prompt.length > 0 && (
          <div className="sa-box">
            <div className="sa-box-t">任务</div>
            <div className="sa-prompt">{prompt}</div>
          </div>
        )}
        {entries.length > 0 && (
          <>
            <SubagentTimeline entries={visibleEntries} />
            {(hiddenCount > 0 || untransmittedCount > 0) && (
              <div className="sa-more-row">
                {hiddenCount > 0 && (
                  <button className="btn btn-text sm" type="button" onClick={() => setRenderLimit((previous) => previous + RENDER_LIMIT_STEP)}>
                    {`显示其余 ${hiddenCount} 步`}
                  </button>
                )}
                {untransmittedCount > 0 && hiddenCount === 0 && (
                  <span className="sa-trunc">{`另有 ${untransmittedCount} 条更早步骤未包含`}</span>
                )}
              </div>
            )}
          </>
        )}
        {resultText.length > 0 && (
          <div className="sa-box">
            <div className="sa-box-t">结果</div>
            <Md>{resultText}</Md>
          </div>
        )}
        {status === 'stopped' && resultText.length === 0 && (
          <div className="sa-meta">
            <span className="sa-meta-txt">{`用户中断了该子代理${toolCount > 0 ? `，已完成 ${toolCount} 次工具调用` : ''}。`}</span>
          </div>
        )}
      </div>
    </div>
  )
}
