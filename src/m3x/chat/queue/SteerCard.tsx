// src/m3x/chat/queue/SteerCard.tsx —— 转向卡（任务 5.5）。SSOT L2543–2544：qSteer handler 往
// #steerArea 注入 .steer-card（sdot 呼吸点 + STEERING · 转向中 标签 + qc-msg 文本），1.5s 后把
// qc-msg 改成读达文案、3.4s 后淡出移除——计时器的编排归接线层（组件收 text prop，静态即状态；
// 对账定格的 '发送中…' 稳定态 = 注入后、读达改写前）。sdot 的呼吸动画是切片 L439 的无限 CSS
// 动画（@keyframes sdot），对账由 harness freeze 定格在 0 相位，组件不加内联样式（零样式规则）。
type SteerCardProps = {
  /** .qc-msg 的文本（注入时 '发送中…'；读达后 '· 将在下一个工具调用边界读取'——L2546/L2549）。 */
  text?: string
}

export function SteerCard({ text = '发送中…' }: SteerCardProps) {
  return (
    <div className="steer-card">
      <span className="sdot" />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="steered-label">STEERING · 转向中</span>
        <span className="qc-msg" style={{ display: 'block' }}>{text}</span>
      </span>
    </div>
  )
}
