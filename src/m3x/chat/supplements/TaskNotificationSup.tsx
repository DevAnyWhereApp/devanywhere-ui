// src/m3x/chat/supplements/TaskNotificationSup.tsx —— 补稿 C09 任务通知行（批 10c：批准草案
// design-X1-412-sup-01-draft-c07-c11.html 的 C09 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 一个 .sup（sup-c09）常挂、零内部状态：可见性由 #canvas[data-sup="c09-task-notification"]
// 的切片规则放出（sup-01 同机制）；默认转录由迁入段 #transcriptDefault 隐藏规则整层收起。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/transcript/MessageComponent.tsx:192-199 +
// useChatMessages.ts:47-71, 329-350, 441-449 —— message.isTaskNotification === true；
// taskStatus === 'completed' 走绿态（--tertiary / --tert-cont），其余走琥珀态（--warn /
// --warn-cont）；若原始 XML 含 <result>，useChatMessages 会在通知行紧下方追加一条普通助手
// Markdown 消息（本态完整演示该上下文）。
// 疑虑落定（批准草案既定取舍）：① 8px 色点旁的轻量状态文字徽标保留（「已完成」/「已中止」
// ——色弱可读性的批准形态）；② taskStatus === 'failed' 沿用锚点归入琥珀态，不单独分流
// --error 红态（批准草案即此形态）。
import type { CSSProperties } from 'react'

import { Md, type MdParagraphs } from '@/m3x/chat/supplements/SubagentSup'

// 「--na:var(--a1)」（草案逐字）在 msg-ai 上重复。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

/** 一条任务通知行（锚点 taskStatus；completed → 绿态 .ok，其余琥珀态 .warn）。 */
export type TaskNotificationRowData = {
  completed: boolean
  /** 状态徽标文案（缺省按 completed 派生：已完成 / 已中止——批准草案的色弱可读形态）。 */
  tag?: string
  /** 通知正文（锚点 message.content）。 */
  text: string
}

/** 通知态的交织序列条目：通知行或紧随其后的普通助手结果消息（锚点 useChatMessages 的 <result> 追加）。 */
export type TaskNotificationEntry = { row: TaskNotificationRowData } | { lead: MdParagraphs }

// 草案静态样例（completed 绿态 → 伴随助手结果消息 → 非 completed 琥珀态）。
const DEMO_ENTRIES: ReadonlyArray<TaskNotificationEntry> = [
  { row: { completed: true, text: '后台任务已完成：扫描 src/modules/chat 全部 24 个测试文件与设计切片引用' } },
  { lead: [[{ text: '后台扫描已完成：24 个测试文件中 23 项直接通过，仅 ' }, { code: 'compactionRows.test.ts' }, { text: ' 的旧夹具需要核对空摘要回退文案，未发现跨模块非法导入。' }]] },
  { row: { completed: false, text: '后台任务未正常完成：隔离端口 5174 在 60 秒内未就绪，已自动终止基准采集进程' } },
]

// 单条通知行（左对齐轻量化事件条：色点 + 状态徽标 + 正文；不带头像——与 C08 分隔带、
// .toolcard 与普通回复气泡区分）。
function TnRow({ row }: { row: TaskNotificationRowData }) {
  return (
    <div className={`tn-row ${row.completed ? 'ok' : 'warn'}`} role="status">
      <span className="tn-dot" aria-hidden="true"></span>
      <span className="tn-tag">{row.tag ?? (row.completed ? '已完成' : '已中止')}</span>
      <span className="tn-text">{row.text}</span>
    </div>
  )
}

export type TaskNotificationSupProps = {
  /** 会话用户行（msg-user）；缺省草案样例。 */
  prompt?: string
  /** 通知行与伴随助手消息的交织序列；缺省草案样例。 */
  entries?: ReadonlyArray<TaskNotificationEntry>
}

/** 补稿 C09 任务通知行：单 .sup 常挂（可见性由 #canvas[data-sup="c09-task-notification"] 切片放出）。 */
export function TaskNotificationSup({
  prompt = '把全量 parity 校验和长日志扫描丢到后台任务跑，跑完直接给我结论',
  entries = DEMO_ENTRIES,
}: TaskNotificationSupProps) {
  return (
    <div className="sup sup-c09">
      <div className="msg-user">{prompt}</div>
      {entries.map((e, i) =>
        'row' in e ? (
          <TnRow row={e.row} key={i} />
        ) : (
          <div className="msg-ai" style={NA_A1} key={i}>
            <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
            <div className="ai-body">
              <Md paragraphs={e.lead} />
            </div>
          </div>
        ),
      )}
    </div>
  )
}
