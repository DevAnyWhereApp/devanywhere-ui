// src/m3x/chat/queue/schedule.ts —— 定时发送的四档数据语义（任务 5.5）。SSOT L1288–1291 逐字：
// sched = mi 的 data-sched 值（L2554 的排程语义键），label = mi-t 文本，icon = sprite symbol。
// 定时菜单本体（#sbArrow + #schedMenu 的 splitbtn）随任务 5.7 的 composer；本模块只供菜单项数据，
// 独立于组件文件（组件文件只许导出组件——react(only-export-components)，lint 基线不增长）。
export type ScheduleChoice = { sched: string; label: string; icon: string }

export const SCHEDULE_CHOICES: ReadonlyArray<ScheduleChoice> = [
  { sched: '10 秒后发送', label: '10 秒后', icon: 'i-clock' },
  { sched: '30 秒后发送', label: '30 秒后', icon: 'i-clock' },
  { sched: '1 分钟后发送', label: '1 分钟后', icon: 'i-clock' },
  { sched: '自定义时间', label: '自定义时间…', icon: 'i-edit' },
]
