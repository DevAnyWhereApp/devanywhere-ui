// src/m3x/chat/supplements/ScheduledListSup.tsx —— 补稿 C11 定时发送列表（批 10c：批准草案
// design-X1-412-sup-01-draft-c07-c11.html 的 C11 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 两个 .sup（sup-c11-only / sup-c11-with-q）+ SSOT .qcard 的 sup 化元素同挂、零内部状态：
// 可见性由 #canvas[data-sup="c11-scheduled(-with-qcard)"] 的切片规则放出（sup-01 同机制）。
// qcard 是批 10c 集成措施——SSOT 既有 #qcard 加 .sup .sup-c11-qcard 两类（sup-01 迁入段同文），
// 仅在 c11-scheduled-with-qcard 放开对照「composer 上方，qcard 旁」的共存层次；sup-01 全部
// 既有状态里它本就 display:none（基础 .qcard 规则、无 .show），改类对既有对账零影响。
// C11 不隐藏默认转录（保留真实对话语境——批准草案注释），与 C07/C08/C09 的替换式不同。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/composer/ScheduledMessageList.tsx +
// ChatComposer.tsx:289-292 + ScheduledMessage —— 仅渲染 status pending/failed；meta 文案取
// zh-CN/chat.json（schedule.pending「将于 {{when}} 发送」/ schedule.failed「未发送 — {{reason}}」）；
// 关闭钮 title/aria：pending → schedule.cancel「取消定时消息」、failed → schedule.dismiss
// 「关闭失败提示」，点击 onCancel(id)（组件只报 onDismiss——QueueCard/PermCard 同款纪律，
// 处置在接线层）；正文单行省略（切片 .sched-msg 职责）。
// 草案页的「点击关闭 + 一键恢复」演示（data-sched-dismiss 加 .dismissed / data-sched-reset
// 加 .show）是评审行为，静态补稿保留其 DOM 契约（.sched-card.dismissed / .sched-reset.show
// 两态由切片规则承载，组件零状态）。
// 2026-12-10 控制者裁决（W1-c2 评审 P2-a，评审确认且判优于备选）：withQCard 正向 opt-out——
// 产品侧恒传 false（c11-withq 成立时真实 QueueCard 必在场——composer 真值定义，产品里那张
// 真实卡就是设计稿的 #qcard，不重复渲染 sup 骨架）；缺省 true，固定装置 states.tsx 与既有
// 手抄常量测试走缺省，c11-withq×12 对账与 DOM 契约零变化。

/** 一张定时卡（锚点 ScheduledMessage 的 pending/failed 呈现形态）。 */
export type ScheduledCardData = {
  status: 'pending' | 'failed'
  /** pending：发送时间（schedule.pending 的 {{when}}，锚点 scheduledFor 的本地串）。 */
  when?: string
  /** failed：失败原因（schedule.failed 的 {{reason}}，锚点 failureReason）。 */
  reason?: string
  /** 消息正文（单行省略是切片职责）。 */
  message: string
  /** 关闭钮（锚点 onCancel(id) 的语义键：pending 取消 / failed 关闭提示）。 */
  onDismiss?: () => void
}

// 草案静态样例（c11-scheduled：pending×2 含长文案省略 + failed×1）。
const DEMO_ONLY_CARDS: ReadonlyArray<ScheduledCardData> = [
  { status: 'pending', when: '2026/12/02 22:30', message: '跑完夜间构建后检查一次 npm run parity 汇总并输出失败列表' },
  { status: 'pending', when: '2026/12/03 09:00', message: '汇总 feat/m3x-p5-chat 分支本周已合入 commit 与第二批补稿评审遗留项，准备晨会同步给前端与设计同学' },
  { status: 'failed', reason: '提供者会话连接已超时', message: '检查 staging 环境健康探针并拉取最近 50 行错误日志' },
]

// 草案静态样例（c11-scheduled-with-qcard：pending×1 + failed×1，与 qcard 共存堆叠）。
const DEMO_WITHQ_CARDS: ReadonlyArray<ScheduledCardData> = [
  DEMO_ONLY_CARDS[0]!,
  DEMO_ONLY_CARDS[2]!,
]

// 草案 qcard 样例（SSOT .qcard 的 sup 化元素，排队文案随批准草案更新）。
const DEMO_QUEUE_MESSAGE = '排队中 · 顺便补一条 compact 档 412px 下的堆叠截图'

// 单张定时卡（实线边框 + 图标块，与虚线框排队的 .qcard 区分；failed 走 --err-cont 高对比——切片职责）。
function ScheduledCard({ card }: { card: ScheduledCardData }) {
  const failed = card.status === 'failed'
  const meta = failed ? `未发送 — ${card.reason ?? ''}` : `将于 ${card.when ?? ''} 发送`
  const dismissLabel = failed ? '关闭失败提示' : '取消定时消息'
  return (
    <div className={`sched-card${failed ? ' failed' : ''}`} data-sched-item="">
      <span className="sched-ic" aria-hidden="true"><svg className="ic"><use href={failed ? '#i-shield-alert' : '#i-clock'} /></svg></span>
      <div className="sched-body">
        <span className="sched-meta">{meta}</span>
        <span className="sched-msg">{card.message}</span>
      </div>
      <button className="icon-btn small sched-x" type="button" data-sched-dismiss="" title={dismissLabel} aria-label={dismissLabel} onClick={card.onDismiss}><svg className="ic s16"><use href="#i-close" /></svg></button>
    </div>
  )
}

export type ScheduledListSupProps = {
  /** c11-scheduled 的列表（pending×2 + failed×1）；缺省草案样例。 */
  onlyCards?: ReadonlyArray<ScheduledCardData>
  /** c11-scheduled-with-qcard 的列表（pending×1 + failed×1）；缺省草案样例。 */
  withQCards?: ReadonlyArray<ScheduledCardData>
  /** 排队卡文案（SSOT .qcard 的 sup 化元素；缺省草案样例）。 */
  queueMessage?: string
  /** sup 化 #qcard 的正向 opt-out（2026-12-10 控制者裁决 P2-a，评审确认）：缺省 true = 固定装置
      与既有对账逐字不变；产品恒传 false——c11-withq 成立时真实 QueueCard 必在场（composer 真值
      定义），那张真实卡就是设计稿的 #qcard，产品里不再重复渲染 sup 骨架。 */
  withQCard?: boolean
}

/** 补稿 C11 定时发送列表：两 .sched-list 与 sup 化 #qcard 同挂（可见性由 #canvas[data-sup] 切片放出；
    withQCard=false 摘除 sup 化 #qcard——产品侧的 #qcard 由真实 QueueCard 承担，见头注裁决段）。 */
export function ScheduledListSup({
  onlyCards = DEMO_ONLY_CARDS,
  withQCards = DEMO_WITHQ_CARDS,
  queueMessage = DEMO_QUEUE_MESSAGE,
  withQCard = true,
}: ScheduledListSupProps) {
  return (
    <>
      {/* ===== C11 状态 1：c11-scheduled（pending×2 + failed×1） ===== */}
      <div className="sup sched-list sup-c11-only" data-sched-group="only" aria-label="定时发送列表">
        {onlyCards.map((card, i) => (
          <ScheduledCard card={card} key={i} />
        ))}
        <button className="btn btn-outlined sm sched-reset" type="button" data-sched-reset="">恢复演示定时消息</button>
      </div>

      {/* ===== C11 状态 2：c11-scheduled-with-qcard（定时列表 + SSOT .qcard 共存堆叠） ===== */}
      <div className="sup sched-list sup-c11-with-q" data-sched-group="withq" aria-label="定时发送列表">
        {withQCards.map((card, i) => (
          <ScheduledCard card={card} key={i} />
        ))}
        <button className="btn btn-outlined sm sched-reset" type="button" data-sched-reset="">恢复演示定时消息</button>
      </div>

      {/* SSOT 既有 .qcard（批 10c 集成措施：加 .sup .sup-c11-qcard，仅在 c11-scheduled-with-qcard 放开）。
          DOM 与 QueueCard 同构（i-clock + qc-t>qc-msg#qMsg + qSteer），仅类与文案随批准草案。
          withQCard=false 不渲染（产品侧裁决——真实 QueueCard 即设计稿的 #qcard，头注裁决段）。 */}
      {withQCard && (
        <div className="qcard sup sup-c11-qcard" id="qcard">
          <svg className="ic s18" style={{ color: 'var(--on-surface-var)' }}><use href="#i-clock" /></svg>
          <span className="qc-t"><span className="qc-msg" id="qMsg">{queueMessage}</span></span>
          {/* SSOT 的 button 无 type 属性——DOM 逐字优先，不加 type="button"（QueueCard 同款注释） */}
          <button className="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg className="ic s16"><use href="#i-bolt" /></svg></button>
        </div>
      )}
    </>
  )
}
