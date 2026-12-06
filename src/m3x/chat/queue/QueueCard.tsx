// src/m3x/chat/queue/QueueCard.tsx —— 排队卡（任务 5.5）。SSOT design-X1-refine-412.html L1262 的
// #qcard DOM 契约：i-clock svg（内联 accent 色）+ qc-t>qc-msg#qMsg（单行省略，切片 L436）+
// qSteer 钮（title/aria 逐字）。.show 是 class-即-状态（L433–434 切片：静息 display:none、
// .show display:flex；L2494/L2533 的 add/remove）——由 props 声明、接线层翻转，组件零内部状态；
// 转向（L2540–2545：摘 show + 往 #steerArea 注入 .steer-card）的呈现语义经 onSteer 回调交接线层
// （组件只报「转向被点了」，不发 snack——PermCard 同款纪律）。
// 定时四档的数据语义在 ./schedule（SSOT L1288–1291 逐字）：定时菜单本体已随任务 5.7 的 splitbtn
// 落树（#sbArrow + #schedMenu；产品模式的菜单点击接线随 Chat 产品接线批 W1-c），
// 本组件供菜单项数据（data-sched 值 / mi-t / 图标）。
import { cx } from '@/m3x/ui/cx'
import { Icon } from '@/m3x/ui/Icon'

type QueueCardProps = {
  /** .show（切片 L433–434 的 class-即-状态：排队中呈现、取消摘类——状态持有层翻 prop）。 */
  visible?: boolean
  /** #qMsg 的排队文案（L2532 的「排队中 · +草稿」由接线层拼好传入）。 */
  message: string
  /** #qSteer 点击（L2540 handler 的语义键：接线层摘 show / 渲染 SteerCard / 派发转向）。 */
  onSteer?: () => void
}

export function QueueCard({ visible = false, message, onSteer }: QueueCardProps) {
  return (
    <div className={cx('qcard', visible && 'show')} id="qcard">
      <svg className="ic s18" style={{ color: 'var(--on-surface-var)' }}><use href="#i-clock" /></svg>
      <span className="qc-t"><span className="qc-msg" id="qMsg">{message}</span></span>
      {/* SSOT 的 button 无 type 属性——DOM 逐字优先，不加 type="button" */}
      <button className="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向" onClick={onSteer}>
        <Icon id="i-bolt" size={16} />
      </button>
    </div>
  )
}
