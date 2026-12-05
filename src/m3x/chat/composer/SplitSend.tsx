// src/m3x/chat/composer/SplitSend.tsx —— 发送 + 定时的 splitbtn（任务 5.7）。SSOT L1283–1293 的
// DOM 契约：sb-main#sendBtn（aria「发送（空输入触发演示回合）」逐字）+ anchor（内联 display:flex，
// SSOT 静态标记逐字）里 sb-arrow#sbArrow + menu up right#schedMenu（内联 min-width:190px）。
// 菜单项由批 4 的 SCHEDULE_CHOICES 渲染（SSOT L1288–1291 四档数据语义，QueueDemoComposer 同源，
// 不让四档文案漂移）；mi 走 ui/Menu 的 .menu.open 约定——开合是 class-即-状态（anchorToggle），
// 选择回调带 data-sched 语义键（L2554 的排程 payload 由接线层消费），snack 归接线层（PermCard 纪律）。
import { closeAnchorMenu, toggleAnchorMenu } from '@/m3x/chat/composer/anchorToggle'
import { Menu, MenuLabel } from '@/m3x/ui/Menu'
import { Icon } from '@/m3x/ui/Icon'
import { SCHEDULE_CHOICES, type ScheduleChoice } from '@/m3x/chat/queue/schedule'

type SplitSendProps = {
  /** aria-label 逐字（SSOT L1284）；缺省 = 演示文案。 */
  sendLabel?: string
  /** sbArrow 的 aria-label（SSOT L1286 逐字）。 */
  scheduleLabel?: string
  /** schedMenu 的 menu-label（SSOT L1289 前一行「定时发送」）。 */
  menuLabel?: string
  /** 菜单四档（缺省 SCHEDULE_CHOICES；接线层可换词表但 data-sched 语义键不变）。 */
  choices?: ReadonlyArray<ScheduleChoice>
  /** sb-main 点击（SSOT L2526–2537 的排队/演示回合两分支归接线层）。 */
  onSend?: () => void
  /** mi 点击，带 data-sched（SSOT L2554 的语义键；关菜单是组件内的 class-即-状态收尾）。 */
  onPickSchedule?: (sched: string) => void
}

export const SplitSend = ({
  sendLabel = '发送（空输入触发演示回合）',
  scheduleLabel = '定时发送',
  menuLabel = '定时发送',
  choices = SCHEDULE_CHOICES,
  onSend,
  onPickSchedule,
}: SplitSendProps) => (
  <div className="splitbtn">
    {/* SSOT 的 button 无 type 属性——DOM 逐字优先，不加 type="button"（QueueCard 先例） */}
    <button className="sb-main" id="sendBtn" aria-label={sendLabel} onClick={() => onSend?.()}>
      <Icon id="i-send" />
    </button>
    <div className="anchor" style={{ display: 'flex' }}>
      <button className="sb-arrow" id="sbArrow" aria-expanded={false} aria-label={scheduleLabel} onClick={toggleAnchorMenu}>
        <Icon id="i-down" />
      </button>
      <Menu id="schedMenu" up right style={{ minWidth: '190px' }}>
        <MenuLabel>{menuLabel}</MenuLabel>
        {choices.map(({ sched, label, icon }) => (
          <button
            key={sched}
            className="mi"
            data-sched={sched}
            onClick={(event) => {
              closeAnchorMenu(event.currentTarget.closest('.menu'))
              onPickSchedule?.(sched)
            }}
          >
            <Icon id={icon} />
            <span className="mi-t">{label}</span>
          </button>
        ))}
      </Menu>
    </div>
  </div>
)
