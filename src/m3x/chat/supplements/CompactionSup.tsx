// src/m3x/chat/supplements/CompactionSup.tsx —— 补稿 C08 压缩上下文行（批 10c：批准草案
// design-X1-412-sup-01-draft-c07-c11.html 的 C08 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 两个 .sup（三态 sup-c08-states / 摘要展开 sup-c08-summary）同挂、零内部开合状态：可见性由
// #canvas[data-sup="c08-compaction(-summary)"] 的切片规则放出（sup-01 同机制）；默认转录由
// 迁入段 #transcriptDefault 隐藏规则整层收起。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/transcript/MessageComponent.tsx:162-191 +
// useChatMessages.ts:84-183 + CompactionInfo —— compact.phase 三相态（done/running/failed），
// content 承载压缩指标（空时回退 misc.compacted =「已压缩」），compactSummary 折叠在原生
// <details> 内（摘要按钮取 misc.compactionSummary =「完整摘要」）；原始 XML 的 summary 行紧随
// 边界行时并入上一行（useChatMessages 的 supersedes 归并）。
// 疑虑落定（批准草案既定取舍）：① 分隔行文案取批准草案样例的中文静态文案（服务端
// message.content 的透传 vs 结构化中文格式化归 C08 产品真实接线批——草案实现即批准形态）；
// ② 版式取「居中分隔行」（左右 1px var(--outline-var) 水平线 + 居中胶囊），锚点左对齐纯文本行不取。
// running 的脉冲点（sdot 动画）与 <details> 开合的对账定格由 harness freeze / 原生属性承载；
// 摘要展开态是草案拆出的独立状态（details[open] 静态呈现，组件以 open prop 声明，无 JS 开合）。
import { Fragment, type CSSProperties } from 'react'

import { Md, type MdParagraphs } from '@/m3x/chat/supplements/SubagentSup'

// 「--na:var(--a1)」（草案逐字）在多个 msg-ai 上重复。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

/** 压缩相态（锚点 compact.phase）。 */
export type CompactionPhase = 'done' | 'running' | 'failed'

/** 胶囊文案的行内片段（mono = 等宽指标段，如「335k → 10k tokens」——草案逐字带 .mono 包裹）。 */
export type CmpTxtRun = { text?: string; mono?: string }

/** 摘要正文 .md 的行内片段（strong = 加粗引导词，code = 行内代码——草案逐字 run 边界）。 */
export type CmpMdRun = { text?: string; code?: string; strong?: string }

/** 摘要正文的块级结构（p 段落或 ul 无序列表——.cmp-summary-body .md 的草案形态）。 */
export type CmpMdBlock = { p: ReadonlyArray<CmpMdRun> } | { ul: ReadonlyArray<ReadonlyArray<CmpMdRun>> }

/** 一条压缩分隔行（锚点 compact.phase + content + compactSummary）。 */
export type CompactionRowData = {
  phase: CompactionPhase
  /** 行语义：done 分隔行 role=separator（aria-label 必带），running/failed role=status。 */
  role: 'separator' | 'status'
  ariaLabel?: string
  /** running 态的 aria-live（草案逐字 polite）。 */
  ariaLive?: 'polite'
  /** 胶囊文案（锚点 message.content 的中文呈现；mono 片段按 .mono 包裹）。 */
  txt: ReadonlyArray<CmpTxtRun>
  /** 完整摘要（锚点 compactSummary；存在才挂 <details>，open = 用户展开形态）。 */
  summary?: { open?: boolean; body: ReadonlyArray<CmpMdBlock> }
}

// 草案静态样例（c08-compaction：done+折叠摘要 / running / failed 三相态）。
const DEMO_STATES_DONE_ROW: CompactionRowData = {
  phase: 'done',
  role: 'separator',
  ariaLabel: '上下文压缩记录',
  txt: [{ text: '已压缩 · 手动 · ' }, { mono: '335k → 10k tokens' }, { text: ' · ' }, { mono: '2m 22s' }],
  summary: {
    body: [{ p: [{ text: '已保留当前分支 ' }, { code: 'feat/m3x-p5-chat' }, { text: ' 的修改上下文与未完成测试项，折叠早先 48 轮原始日志输出。' }] }],
  },
}
const DEMO_STATES_LEAD_MD: MdParagraphs = [[{ text: '上下文已压缩完成，现在继续补齐边界用例。' }]]
const DEMO_RUNNING_ROW: CompactionRowData = {
  phase: 'running',
  role: 'status',
  ariaLive: 'polite',
  txt: [{ text: '正在压缩上下文…' }],
}
const DEMO_FAILED_ROW: CompactionRowData = {
  phase: 'failed',
  role: 'status',
  txt: [{ text: '压缩失败：上下文仍超出模型窗口上限' }],
}

// 草案静态样例（c08-compaction-summary：done + <details open> 展开 Markdown 摘要卡）。
const DEMO_SUMMARY_ROW: CompactionRowData = {
  phase: 'done',
  role: 'separator',
  ariaLabel: '上下文压缩记录与完整摘要',
  txt: [{ text: '已压缩 · 自动 · ' }, { mono: '1.2M → 18k tokens' }, { text: ' · ' }, { mono: '45s' }],
  summary: {
    open: true,
    body: [
      { p: [{ strong: '会话目标' }, { text: '：在 ' }, { code: 'feat/m3x-p5-chat' }, { text: ' 完成流式 Markdown 分段缓存与 diff 行号回归验证。' }] },
      { ul: [
        [{ strong: '已完成' }, { text: '：定位 ' }, { code: 'StreamingMarkdown.tsx' }, { text: ' 末段围栏未闭合导致的重挂载点，补齐 ' }, { code: 'splitStableBlocks' }, { text: ' 单元测试。' }],
        [{ strong: '关键约束' }, { text: '：保持 ' }, { code: 'src/modules/chat/**' }, { text: ' 逻辑锚点只读，仅在 ' }, { code: 'src/m3x/chat/**' }, { text: ' 侧适配渲染层。' }],
        [{ strong: '下一步' }, { text: '：核对空新行 diff 边界并复跑 ' }, { code: 'npm run parity' }, { text: '。' }],
      ] },
    ],
  },
}
const DEMO_SUMMARY_LEAD_MD: MdParagraphs = [[{ text: '已承接上方摘要，接下来直接检查 ' }, { code: 'calculateDiff' }, { text: ' 在空新行处的行号偏移。' }]]

const cmpTxtEl = (r: CmpTxtRun, i: number) =>
  r.mono !== undefined ? <span className="mono" key={i}>{r.mono}</span> : <Fragment key={i}>{r.text}</Fragment>

const cmpMdRunEl = (r: CmpMdRun, j: number) =>
  r.code !== undefined ? <code key={j}>{r.code}</code> : r.strong !== undefined ? <strong key={j}>{r.strong}</strong> : <Fragment key={j}>{r.text}</Fragment>

// 摘要正文（.cmp-summary-body > .md：p 段落与 ul 列表，run 边界 = 草案源码文本节点边界）。
function CmpMd({ blocks }: { blocks: ReadonlyArray<CmpMdBlock> }) {
  return (
    <div className="md">
      {blocks.map((b, i) =>
        'p' in b ? (
          <p key={i}>{b.p.map(cmpMdRunEl)}</p>
        ) : (
          <ul key={i}>
            {b.ul.map((runs, j) => (
              <li key={j}>{runs.map(cmpMdRunEl)}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}

// 单条压缩分隔行（胶囊类与点色经 phase 派生：done 中性 / running 脉冲 / failed 高对比——切片职责）。
function CmpRow({ row }: { row: CompactionRowData }) {
  return (
    <div
      className="cmp-block"
      role={row.role}
      aria-label={row.ariaLabel}
      aria-live={row.ariaLive}
    >
      <div className="cmp-line">
        <span className={`cmp-pill${row.phase !== 'done' ? ` ${row.phase}` : ''}`}>
          <span className="cmp-dot" aria-hidden="true"></span>
          <span className="cmp-txt">{row.txt.map(cmpTxtEl)}</span>
        </span>
      </div>
      {row.summary !== undefined && (
        <details className="cmp-details" open={row.summary.open}>
          <summary className="cmp-summary">
            <svg className="ic"><use href="#i-chev-r" /></svg>
            <span>完整摘要</span>
          </summary>
          <div className="cmp-summary-body">
            <CmpMd blocks={row.summary.body} />
          </div>
        </details>
      )}
    </div>
  )
}

export type CompactionSupProps = {
  /** 三相态列表的会话用户行（msg-user）；缺省草案样例。 */
  statesPrompt?: string
  /** 三相态列表的 done 行（含折叠摘要）；缺省草案样例。 */
  statesDoneRow?: CompactionRowData
  /** done 行与 running 行之间的助手承接消息（msg-ai > .md）；缺省草案样例。 */
  statesLeadMd?: MdParagraphs
  /** 三相态列表的 running / failed 行；缺省草案样例。 */
  statesRunningRow?: CompactionRowData
  statesFailedRow?: CompactionRowData
  /** 摘要展开态的会话用户行（msg-user）；缺省草案样例。 */
  summaryPrompt?: string
  /** 摘要展开态的 done 行（<details open>）；缺省草案样例。 */
  summaryRow?: CompactionRowData
  /** 摘要展开态的助手承接消息（msg-ai > .md）；缺省草案样例。 */
  summaryLeadMd?: MdParagraphs
}

/** 补稿 C08 压缩上下文行：两 .sup 同挂（可见性由 #canvas[data-sup="c08-compaction(-summary)"] 切片放出）。 */
export function CompactionSup({
  statesPrompt = '前面已经定位完三轮日志，先压缩一下上下文再继续改测试',
  statesDoneRow = DEMO_STATES_DONE_ROW,
  statesLeadMd = DEMO_STATES_LEAD_MD,
  statesRunningRow = DEMO_RUNNING_ROW,
  statesFailedRow = DEMO_FAILED_ROW,
  summaryPrompt = '继续处理剩余的 Markdown 分段缓存和 diff 行号回归',
  summaryRow = DEMO_SUMMARY_ROW,
  summaryLeadMd = DEMO_SUMMARY_LEAD_MD,
}: CompactionSupProps) {
  return (
    <>
      {/* ===== C08 状态 1：c08-compaction（压缩分隔行三态：done+折叠摘要 / running / failed） ===== */}
      <div className="sup sup-c08-states">
        <div className="msg-user">{statesPrompt}</div>
        <CmpRow row={statesDoneRow} />
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <Md paragraphs={statesLeadMd} />
          </div>
        </div>
        <CmpRow row={statesRunningRow} />
        <CmpRow row={statesFailedRow} />
      </div>

      {/* ===== C08 状态 2：c08-compaction-summary（压缩分隔行 + 完整摘要展开态） ===== */}
      <div className="sup sup-c08-summary">
        <div className="msg-user">{summaryPrompt}</div>
        <CmpRow row={summaryRow} />
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <Md paragraphs={summaryLeadMd} />
          </div>
        </div>
      </div>
    </>
  )
}
