// src/m3x/chat/supplements/MemoryCitationsSup.tsx —— 补稿 C07 记忆引用（批 10c：批准草案
// design-X1-412-sup-01-draft-c07-c11.html 的 C07 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 一个 .sup（sup-c07）常挂、零内部开合状态：可见性由 #canvas[data-sup="c07-memory-citations"]
// 的切片规则放出（sup-01 同机制）；默认转录由迁入段 #transcriptDefault 隐藏规则整层收起。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/transcript/MemoryCitations.tsx +
// MessageComponent.tsx:381-385 —— MemoryCitation[] = { source; note? } 非空时挂载，位置在
// .ai-body 内正文 .md 或 .plan-card 之后、.msg-actions 之前（普通回复与计划卡双挂载）；
// 默认折叠为单行胶囊按钮（aria-expanded），点击展开竖线缩进清单（等宽 source + 可选 note）。
// 疑虑落定（批准草案既定取舍）：锚点硬编码英文 Used N memory/memories（11px）→ 中文化为
// 「引用了 N 条记忆」+ 12px（升档在切片规则 .mc-trigger，组件零样式）；图标复用既有
// i-archive + i-chev-r，不新画 i-bookmark（零新增 symbol）。
// 单条胶囊的开合是锚点的组件内状态（useState isOpen）；静态补稿不持状态——展开/折叠两形态
// 由 open prop 声明（草案样例：回复 1 open + aria-expanded=true、回复 2 折叠），产品接线传真实数据。
import { Fragment, type CSSProperties } from 'react'

import { Md, type MdParagraphs, type MdRun } from '@/m3x/chat/supplements/SubagentSup'

// 「--na:var(--a1)」（草案逐字）在多个 msg-ai 上重复。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

/** 一条记忆引用（锚点 MemoryCitation：source 必带、note 可选）。 */
export type MemoryCitationData = { source: string; note?: string }

/** 计划卡条目（草案 plan-card 的 ol>li；行内片段同 .md 的 run 约定）。 */
export type PlanItem = ReadonlyArray<MdRun>

/** 一条助手回复的引用挂载形态（锚点：普通回复 .md 与计划卡 .plan-card 双挂载、.msg-actions 之前）。 */
export type MemoryReplyData = {
  /** 正文形态：普通 Markdown（md，.md > p）。 */
  md?: MdParagraphs
  /** 正文形态：计划卡（plan-card > pc-t + ol > li）。 */
  plan?: { title: string; items: ReadonlyArray<PlanItem> }
  /** 记忆引用清单（锚点 MemoryCitation[]；空数组不挂 mc-wrap——锚点 citations.length === 0 返回 null）。 */
  citations: ReadonlyArray<MemoryCitationData>
  /** 清单是否呈展开形态（草案回复 1 为展开样例；胶囊开合的产品状态在锚点组件内）。 */
  open?: boolean
  /** 是否带 .msg-actions 操作钮（草案回复 1 带 opacity:1 定格样例）。 */
  actions?: boolean
}

// 草案静态样例（展开态 3 条：有 note / 无 note / 长路径折行；计划卡下折叠态 1 条）。
const DEMO_REPLIES: ReadonlyArray<MemoryReplyData> = [
  {
    md: [[{ text: '上次排障时已经确认基础层依赖没有变化，直接复用已签名缓存能把构建耗时从 6 分钟压到 40 秒以内，同时避开内网镜像源的偶发限流。' }]],
    citations: [
      { source: 'MEMORY.md:137-142', note: '复用已验证的容器预置参数与缓存层策略' },
      { source: 'notes/deploy.md:4-9' },
      { source: '.codex/memories/workspace/registry-rate-limit-mitigation.md:18-31', note: '内网镜像源限流阈值与回退镜像配置记录' },
    ],
    open: true,
    actions: true,
  },
  {
    plan: {
      title: '容器预置执行计划',
      items: [
        [{ text: '复用已验证的基础镜像缓存层，跳过 ' }, { code: 'apt-get' }, { text: ' 全量重建' }],
        [{ text: '挂载只读凭据卷并校验 ' }, { code: 'HEALTHCHECK' }, { text: ' 探针端口' }],
        [{ text: '执行增量迁移后切换流量并保留上一版本快照' }],
      ],
    },
    citations: [{ source: 'MEMORY.md:1-2', note: '沿用先前验证过的发布前检查步骤' }],
  },
]

const runEl = (r: MdRun, j: number) =>
  r.code !== undefined ? <code key={j}>{r.code}</code> : <Fragment key={j}>{r.text}</Fragment>

// 单条助手回复（ava + ai-body > 正文 + mc-wrap + 可选 msg-actions）。
function MemoryReply({ reply }: { reply: MemoryReplyData }) {
  const count = reply.citations.length
  return (
    <div className="msg-ai" style={NA_A1}>
      <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
      <div className="ai-body">
        {reply.md !== undefined && <Md paragraphs={reply.md} />}
        {reply.plan !== undefined && (
          <div className="plan-card">
            <div className="pc-t"><svg className="ic s18"><use href="#i-checklist" /></svg>{reply.plan.title}</div>
            <ol>
              {reply.plan.items.map((runs, i) => (
                <li key={i}>{runs.map(runEl)}</li>
              ))}
            </ol>
          </div>
        )}
        {count > 0 && (
          <div className={`mc-wrap${reply.open === true ? ' open' : ''}`} data-mc="">
            <button className="mc-trigger" type="button" aria-expanded={reply.open === true ? 'true' : 'false'}>
              <svg className="ic"><use href="#i-archive" /></svg>
              {/* 触发器文案经条数派生（批准草案中文化形态；单串模板字面量——批 10a 文本节点教训） */}
              <span>{`引用了 ${count} 条记忆`}</span>
              <svg className="ic mc-chev"><use href="#i-chev-r" /></svg>
            </button>
            <ul className="mc-list">
              {reply.citations.map((c, i) => (
                <li className="mc-item" key={i}>
                  <span className="mc-src">{c.source}</span>
                  {c.note !== undefined && <span className="mc-note">{c.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {reply.actions === true && (
          <div className="msg-actions" style={{ opacity: 1 }}>
            <button className="icon-btn small" title="复制 Markdown" aria-label="复制 Markdown"><svg className="ic s16"><use href="#i-copy" /></svg></button>
            <button className="icon-btn small" title="复制纯文本" aria-label="复制纯文本"><svg className="ic s16"><use href="#i-check" /></svg></button>
          </div>
        )}
      </div>
    </div>
  )
}

export type MemoryCitationsSupProps = {
  /** 会话用户行（msg-user）；缺省草案样例。 */
  prompt?: string
  /** 引用态的助手回复序列（msg-user 之后）；缺省草案两条样例（展开 + 计划卡折叠）。 */
  replies?: ReadonlyArray<MemoryReplyData>
}

/** 补稿 C07 记忆引用：单 .sup 常挂（可见性由 #canvas[data-sup="c07-memory-citations"] 切片放出）。 */
export function MemoryCitationsSup({
  prompt = '结合之前记过的部署约束，先说明这次为什么跳过旧镜像重建，再给我列一个容器预置计划',
  replies = DEMO_REPLIES,
}: MemoryCitationsSupProps) {
  return (
    <div className="sup sup-c07">
      <div className="msg-user">{prompt}</div>
      {replies.map((reply, i) => (
        <MemoryReply reply={reply} key={i} />
      ))}
    </div>
  )
}
