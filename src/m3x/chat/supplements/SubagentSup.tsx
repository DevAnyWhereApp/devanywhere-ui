// src/m3x/chat/supplements/SubagentSup.tsx —— 补稿 C05 子代理面板（批 10b：批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 C05 段，2026-12-04 用户整体批准，已迁入
// sup-01——DOM 契约与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 两个 .sup（折叠四态 sup-c05-collapsed / 展开时间线 sup-c05-open）同挂、零内部开合状态：
// 可见性由 #canvas[data-sup="c05-subagent(-open)"] 的切片规则放出（sup-01 同机制，c10 面板同款）。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/tools/SubagentPanel.tsx ——
// subagent?: SubagentInfo（status 四态 → tc-subagent 左缘色与徽标；type 缺省回退 'Agent'；
// name !== type → .prov-chip.sa-nick 昵称胶囊，覆盖 Codex spawn_agent）、toolInput → 任务
// prompt（sa-prompt 的 6 行截断是 CSS 职责）、toolResult → 结果 .md、activity?:
// SubagentActivity[]（kind thinking/text → .sa-note 变体）；INITIALLY_RENDERED_ACTIVITIES = 25
// 分页（「显示其余 N 步」）与 untransmittedCount 截断提示（「另有 N 条更早步骤未包含」）。
// 组件零样式（样式全在 s22-sup 切片）；演示值 = 草案静态样例作缺省 props，产品接线传真实数据。
import { Fragment, type CSSProperties } from 'react'

/** .md 段落的行内片段（纯文本 / 行内 code——锚点 MarkdownContent 产物的静态形态；run 边界与草案源码一致，两侧文本节点切分相同）。 */
export type MdRun = { text?: string; code?: string }
/** 一段（<p>）。 */
export type MdParagraph = ReadonlyArray<MdRun>
export type MdParagraphs = ReadonlyArray<MdParagraph>

export type SubagentStatus = 'running' | 'completed' | 'failed' | 'stopped'

/** 徽标三态（锚点 .tc-badge ok/run/bad；stopped 徽标无 kind 类——草案逐字）。 */
export type SubagentBadgeKind = 'ok' | 'run' | 'bad'

/** 时间线旁白行（锚点 activity 的 thinking/text 两种 kind）。 */
export type SubagentTimelineNote = { kind: 'thinking' | 'text'; icon: string; text: string }

/** 时间线工具卡（递归复用主线程 .toolcard；run 态挂 tc-run + spin loader，ok 态挂 check）。 */
export type SubagentTimelineTool = {
  kind: 'tool'
  ic: string
  name: string
  /** tc-sub 文本（逐字，含草案的前导空格——Transcript DemoToolCard 同款约定）。 */
  sub?: string
  badge: { kind: SubagentBadgeKind; label: string }
  /** tc-out 行（可多行）。 */
  out: ReadonlyArray<string>
}

export type SubagentTimelineEntry = SubagentTimelineNote | SubagentTimelineTool

/** 折叠卡片（锚点 subagent + activity 摘要；四态 = 草案状态 1 的四张卡）。 */
export type SubagentCardData = {
  status: SubagentStatus
  /** 锚点 subagent.type；缺省回退 'Agent'（data-note「type 缺省回退 Agent」，草案状态 2 即回退形）。 */
  type?: string
  /** 锚点 subagent.name；name !== type 时展示 .prov-chip.sa-nick 昵称胶囊（codex-worker）。 */
  name?: string
  /** tc-sub 说明文案（同时进 title 属性——草案逐字双写）。 */
  title?: string
  /** 模型胶囊（锚点 subagent.model → .prov-chip，running 态 sa-meta）。 */
  model?: string
  /** running 态「已执行 N 步」。 */
  steps?: number
  /** completed 态徽标「N 次工具」（缺省回退「完成」——data-note「显示工具次数或完成」）。 */
  toolsCount?: number
  /** completed / failed 的结果块正文（sa-box > .md）。 */
  resultMd?: MdParagraphs
  /** stopped 的说明行（sa-meta-txt）。 */
  stopNote?: string
  /** 折叠态时间线（草案状态 1 的 running 卡：thinking 旁白 + 运行中 Grep 卡）。 */
  timeline?: ReadonlyArray<SubagentTimelineEntry>
}

/** 展开卡片（锚点 open 后按需挂载的时间线；草案状态 2）。 */
export type SubagentOpenCardData = {
  type?: string
  title?: string
  /** 徽标「N 次工具」。 */
  toolsCount?: number
  /** sa-meta 的模型胶囊（锚点 subagent.model）。 */
  model?: string
  /** sa-meta 说明行。 */
  metaText?: string
  /** 任务 prompt（sa-prompt；6 行截断是 CSS -webkit-line-clamp 职责）。 */
  prompt?: string
  timeline?: ReadonlyArray<SubagentTimelineEntry>
  /** 分页隐藏段（#saMoreSteps；锚点 INITIALLY_RENDERED_ACTIVITIES 之外的步骤）。 */
  hiddenSteps?: ReadonlyArray<SubagentTimelineTool>
  /** 「显示其余 N 步」的 N。 */
  moreCount?: number
  /** 「另有 N 条更早步骤未包含」的 N（锚点 untransmittedCount > 0 才有此行）。 */
  untransmittedCount?: number
  /** 结果块正文（sa-box > .md）。 */
  resultMd?: MdParagraphs
}

// 草案静态样例（折叠四态：running / completed+nickname / failed / stopped）。
const DEMO_CARDS: ReadonlyArray<SubagentCardData> = [
  {
    status: 'running',
    type: 'Explore',
    title: '扫描 Markdown 分块缓存调用链',
    model: 'claude-sonnet-4-5',
    steps: 2,
    timeline: [
      { kind: 'thinking', icon: 'i-sparkles', text: '先定位 StreamingMarkdown 在 MessageComponent 中的全部引用点。' },
      { kind: 'tool', ic: 'i-search', name: 'Grep', sub: ' StreamingMarkdown', badge: { kind: 'run', label: '运行中' }, out: ['搜索进行中…'] },
    ],
  },
  {
    status: 'completed',
    // type 缺省 → 回退 'Agent'；name !== type → 昵称胶囊（Codex spawn_agent 形状）。
    name: 'codex-worker',
    title: '检查 diff 计算与行号映射',
    toolsCount: 4,
    resultMd: [[{ text: '已完成 4 次工具调用，确认 ' }, { code: 'calculateDiff' }, { text: ' 在空新行边界上与行号一致。' }]],
  },
  {
    status: 'failed',
    type: 'Plan',
    title: '验证虚拟滚动边界条件',
    resultMd: [[{ text: '基准脚本在隔离端口 ' }, { code: '5174' }, { text: ' 连接超时，请先确认 dev 服务已启动。' }]],
  },
  {
    status: 'stopped',
    type: 'Explore',
    title: '排查历史分支兼容代码',
    stopNote: '用户中断了该子代理，已完成 1 次工具调用。',
  },
]

// 草案静态样例（展开完整时间线：model + 任务 + 旁白 + 工具卡 + 分页 + 截断提示 + 结果）。
const DEMO_OPEN_CARD: SubagentOpenCardData = {
  type: 'Explore',
  title: '扫描 Markdown 分块缓存调用链',
  toolsCount: 5,
  model: 'claude-sonnet-4-5',
  metaText: '子代理时间线 · 复用主线程工具卡',
  prompt: '定位 src/modules/chat/transcript 下所有消费 StreamingMarkdown 的路径，确认 settled 块缓存失效触发点与重渲染边界，并汇总行号。',
  timeline: [
    { kind: 'thinking', icon: 'i-sparkles', text: '先检索 StreamingMarkdown 的导出符号，再读 MessageComponent 的调用方式与 memo 比较函数。' },
    { kind: 'tool', ic: 'i-search', name: 'Grep', sub: ' StreamingMarkdown', badge: { kind: 'ok', label: '6 处' }, out: ['src/modules/chat/transcript/StreamingMarkdown.tsx:42', 'src/modules/chat/transcript/MessageComponent.tsx:252', 'src/m3x/chat/Md.tsx:18'] },
    { kind: 'tool', ic: 'i-file', name: 'Read', sub: ' src/modules/chat/transcript/StreamingMarkdown.tsx', badge: { kind: 'ok', label: '142 行' }, out: ['已读取 L1–142 · settled/pending 分段在 splitStableBlocks 完成'] },
    { kind: 'text', icon: 'i-chat', text: '已确认代码块未闭合时整体落入 pending 段，闭合后迁入 settled 缓存，不会触发已提交块重挂载。' },
  ],
  hiddenSteps: [
    { kind: 'tool', ic: 'i-file', name: 'Read', sub: ' src/modules/chat/tests/streamingMarkdown.test.ts', badge: { kind: 'ok', label: '96 行' }, out: ['12 条等价性断言全部覆盖闭合/未闭合围栏边界'] },
  ],
  moreCount: 3,
  untransmittedCount: 12,
  resultMd: [[{ text: '梳理完成：' }, { code: 'StreamingMarkdown' }, { text: ' 共 3 处生产引用，settled 段经 ' }, { code: 'memo' }, { text: ' 锁定，仅当 ' }, { code: 'isStreaming' }, { text: ' 为真且末段变更时更新 pending 容器。' }]],
}

// .md 渲染（run 边界 = 草案源码的文本节点边界，两侧 DOM 同构——批 10a 的「文本节点切分」教训
// 只针对单侧多切分；此处两侧同切分，W2 无差）。
export function Md({ paragraphs }: { paragraphs: MdParagraphs }) {
  return (
    <div className="md">
      {paragraphs.map((runs, i) => (
        <p key={i}>
          {runs.map((r, j) =>
            r.code !== undefined ? <code key={j}>{r.code}</code> : <Fragment key={j}>{r.text}</Fragment>,
          )}
        </p>
      ))}
    </div>
  )
}

const SUBAGENT_STATUS_BADGE: Record<SubagentStatus, { class: string; icon: string; spin?: boolean }> = {
  running: { class: ' run', icon: 'i-loader', spin: true },
  completed: { class: ' ok', icon: 'i-check' },
  failed: { class: ' bad', icon: 'i-shield-alert' },
  stopped: { class: '', icon: 'i-stop' },
}

// 折叠卡本体（tc-head 的展开语义与主线程工具卡同款：data-toggle + aria-expanded；
// 静息态常闭，时间线由切片规则在 sup-c05-open 里经 .sa-timeline .toolcard:not(.open) 折叠——
// 组件不持有开合状态）。
function SubagentCollapsedCard({ card }: { card: SubagentCardData }) {
  const resolvedType = card.type ?? 'Agent'
  const showNick = card.name !== undefined && card.name !== resolvedType
  const badge = SUBAGENT_STATUS_BADGE[card.status]
  return (
    <div className={`toolcard tc-subagent${card.status === 'running' ? ' tc-run' : card.status === 'failed' ? ' tc-bad' : card.status === 'stopped' ? ' tc-stopped' : ''}`}>
      <button className="tc-head" data-toggle="" aria-expanded="false">
        <span className="tc-ic"><svg className="ic s16"><use href="#i-tree" /></svg></span>
        <span><span className="tc-name">{resolvedType}</span>{card.title !== undefined && <span className="tc-sub" title={card.title}>{` / ${card.title}`}</span>}{showNick && <span className="prov-chip sa-nick">{card.name}</span>}</span>
        <span className={`tc-badge${badge.class}`}>{badge.spin ? <svg className="ic spin"><use href={`#${badge.icon}`} /></svg> : <svg className="ic"><use href={`#${badge.icon}`} /></svg>}{card.status === 'completed' ? (card.toolsCount !== undefined ? `${card.toolsCount} 次工具` : '完成') : card.status === 'running' ? '运行中' : card.status === 'failed' ? '失败' : '已停止'}</span>
        <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
      </button>
      <div className="tc-body">
        {card.status === 'running' && (
          <>
            <div className="sa-meta"><span className="prov-chip">{card.model}</span><span className="sa-meta-txt">{`已执行 ${card.steps} 步`}</span></div>
            {card.timeline !== undefined && <SubagentTimeline entries={card.timeline} />}
          </>
        )}
        {(card.status === 'completed' || card.status === 'failed') && card.resultMd !== undefined && (
          <div className="sa-box"><div className="sa-box-t">结果</div><Md paragraphs={card.resultMd} /></div>
        )}
        {card.status === 'stopped' && (
          <div className="sa-meta"><span className="sa-meta-txt">{card.stopNote}</span></div>
        )}
      </div>
    </div>
  )
}

// 时间线条目（旁白行 / 工具卡；工具卡的 run 态挂 tc-run——直属子代选择器防止穿透嵌套卡）。
// hiddenSteps / moreCount / untransmittedCount 只在展开卡传入：草案里 .sa-hidden-steps 与
// .sa-more-row 是 .sa-timeline 的直接子级（在时间线容器内收尾），不是它的兄弟。
const isTimelineNote = (e: SubagentTimelineEntry): e is SubagentTimelineNote => e.kind !== 'tool'

function SubagentTimeline({ entries, hiddenSteps, moreCount, untransmittedCount }: {
  entries: ReadonlyArray<SubagentTimelineEntry>
  hiddenSteps?: ReadonlyArray<SubagentTimelineTool>
  moreCount?: number
  untransmittedCount?: number
}) {
  return (
    <div className="sa-timeline">
      {entries.map((e, i) =>
        isTimelineNote(e) ? (
          <div className={`sa-note${e.kind === 'thinking' ? ' thinking' : ''}`} key={i}>
            <svg className="ic"><use href={`#${e.icon}`} /></svg>
            <span>{e.text}</span>
          </div>
        ) : (
          <div className={`toolcard${e.badge.kind !== 'ok' ? ` tc-${e.badge.kind}` : ''}`} key={i}>
            <button className="tc-head" data-toggle="" aria-expanded="false">
              <span className="tc-ic"><svg className="ic s16"><use href={`#${e.ic}`} /></svg></span>
              <span><span className="tc-name">{e.name}</span>{e.sub !== undefined && <span className="tc-sub">{e.sub}</span>}</span>
              <span className={`tc-badge ${e.badge.kind}`}>{e.badge.kind === 'run' ? <svg className="ic spin"><use href="#i-loader" /></svg> : <svg className="ic"><use href="#i-check" /></svg>}{e.badge.label}</span>
              <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
            </button>
            <div className="tc-body">
              {e.out.map((line, j) => (
                <div className="tc-out" key={j}>{line}</div>
              ))}
            </div>
          </div>
        ),
      )}
      {hiddenSteps !== undefined && (
        <div className="sa-hidden-steps" id="saMoreSteps">
          {hiddenSteps.map((e, i) => (
            <div className="toolcard" key={i}>
              <button className="tc-head" data-toggle="" aria-expanded="false">
                <span className="tc-ic"><svg className="ic s16"><use href={`#${e.ic}`} /></svg></span>
                <span><span className="tc-name">{e.name}</span>{e.sub !== undefined && <span className="tc-sub">{e.sub}</span>}</span>
                <span className={`tc-badge ${e.badge.kind}`}><svg className="ic"><use href="#i-check" /></svg>{e.badge.label}</span>
                <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
              </button>
              <div className="tc-body">
                {e.out.map((line, j) => (
                  <div className="tc-out" key={j}>{line}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {(moreCount !== undefined || untransmittedCount !== undefined) && (
        <div className="sa-more-row">
          {moreCount !== undefined && (
            <button className="btn btn-text sm" type="button" id="saShowMoreBtn">{`显示其余 ${moreCount} 步`}</button>
          )}
          {untransmittedCount !== undefined && (
            <span className="sa-trunc">{`另有 ${untransmittedCount} 条更早步骤未包含`}</span>
          )}
        </div>
      )}
    </div>
  )
}

// 展开卡本体（草案状态 2：.toolcard.tc-subagent.open，sa-meta / 任务 / 时间线 / 分页 / 结果）。
function SubagentOpenCard({ card }: { card: SubagentOpenCardData }) {
  const resolvedType = card.type ?? 'Agent'
  return (
    <div className="toolcard tc-subagent open">
      <button className="tc-head" data-toggle="" aria-expanded="true">
        <span className="tc-ic"><svg className="ic s16"><use href="#i-tree" /></svg></span>
        <span><span className="tc-name">{resolvedType}</span>{card.title !== undefined && <span className="tc-sub" title={card.title}>{` / ${card.title}`}</span>}</span>
        <span className="tc-badge ok"><svg className="ic"><use href="#i-check" /></svg>{card.toolsCount !== undefined ? `${card.toolsCount} 次工具` : '完成'}</span>
        <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
      </button>
      <div className="tc-body">
        <div className="sa-meta">
          <span className="prov-chip">{card.model}</span>
          <span className="sa-meta-txt">{card.metaText}</span>
        </div>

        {card.prompt !== undefined && (
          <div className="sa-box">
            <div className="sa-box-t">任务</div>
            <div className="sa-prompt">{card.prompt}</div>
          </div>
        )}

        {card.timeline !== undefined && (
          <SubagentTimeline
            entries={card.timeline}
            hiddenSteps={card.hiddenSteps}
            moreCount={card.moreCount}
            untransmittedCount={card.untransmittedCount}
          />
        )}

        {card.resultMd !== undefined && (
          <div className="sa-box">
            <div className="sa-box-t">结果</div>
            <Md paragraphs={card.resultMd} />
          </div>
        )}
      </div>
    </div>
  )
}

export type SubagentSupProps = {
  /** 折叠态的子代理卡组（锚点 subagent + activity 摘要）；缺省草案四态样例。 */
  cards?: ReadonlyArray<SubagentCardData>
  /** 折叠态的会话上下文（msg-user / .md 引导句）；缺省草案样例。 */
  collapsedPrompt?: string
  collapsedLeadMd?: MdParagraphs
  /** 展开态的卡片（锚点 open 后按需挂载的时间线）；缺省草案样例。 */
  openCard?: SubagentOpenCardData
  /** 展开态的会话上下文（msg-user）；缺省草案样例。 */
  openPrompt?: string
}

/** 补稿 C05 子代理面板：折叠四态 + 展开时间线两 .sup 同挂（可见性由 #canvas[data-sup] 切片放出）。 */
export function SubagentSup({
  cards = DEMO_CARDS,
  collapsedPrompt = '并行派几个子代理排查 Markdown 分块缓存、diff 行号映射和虚拟滚动边界',
  collapsedLeadMd = [[{ text: '已按模块拆分子代理并行检查，下面汇总各子代理的当前进度（默认折叠，点击任意卡片展开时间线与结果）：' }]],
  openCard = DEMO_OPEN_CARD,
  openPrompt = '派一个 Explore 子代理把 Markdown 分块缓存和流式重渲染的调用链完整梳理出来',
}: SubagentSupProps) {
  return (
    <>
      {/* ===== C05 状态 1：c05-subagent（折叠四态） ===== */}
      <div className="sup sup-c05-collapsed">
        <div className="msg-user">{collapsedPrompt}</div>
        <div className="msg-ai" style={{ '--na': 'var(--a1)' } as CSSProperties}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <Md paragraphs={collapsedLeadMd} />
            {cards.map((card, i) => (
              <SubagentCollapsedCard card={card} key={i} />
            ))}
          </div>
        </div>
      </div>

      {/* ===== C05 状态 2：c05-subagent-open（展开完整时间线） ===== */}
      <div className="sup sup-c05-open">
        <div className="msg-user">{openPrompt}</div>
        <div className="msg-ai" style={{ '--na': 'var(--a1)' } as CSSProperties}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <SubagentOpenCard card={openCard} />
          </div>
        </div>
      </div>
    </>
  )
}
