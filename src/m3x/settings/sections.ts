import type { SettingsMainTab } from '@/shared/types'

// 第 7 期任务 2：设置 8 分区的 id 词汇（SSOT L1570–1579 的 .set-nav）与 SettingsMainTab 的互转。
// 独立成模块（组件文件只留组件——fast-refresh 纪律）：计划 Produces 的「分区 id ↔ SettingsMainTab
// 映射表导出常量 + 双侧集合相等单测」在此落地；DOM 契约（§4.2）：分区 id（data-sec）用 SSOT 的
// 稿面值（appear/notif/remote），控制器层用 SettingsMainTab 的类型值（appearance/notifications/
// remoteAccess）。

/** SSOT set-nav 的八个 data-sec id，顺序 = SSOT L1571–1578（W1 逐字对照的口径）。 */
export const SETTINGS_SECTION_IDS = ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security', 'about'] as const

export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number]

/** 分区 id → SettingsMainTab（appear↔appearance、notif↔notifications、remote↔remoteAccess，其余同名）。 */
export const SECTION_TO_MAIN_TAB: Record<SettingsSectionId, SettingsMainTab> = {
  agents: 'agents',
  appear: 'appearance',
  git: 'git',
  api: 'api',
  notif: 'notifications',
  remote: 'remoteAccess',
  security: 'security',
  about: 'about',
}

/** SettingsMainTab → 分区 id（SECTION_TO_MAIN_TAB 的逆映射；双射，集合相等有单测）。 */
export const MAIN_TAB_TO_SECTION: Record<SettingsMainTab, SettingsSectionId> = {
  agents: 'agents',
  appearance: 'appear',
  git: 'git',
  api: 'api',
  notifications: 'notif',
  remoteAccess: 'remote',
  security: 'security',
  about: 'about',
}

/** SEC_T 标题字典（SSOT L2730 逐字）：nav 按钮文本与 .set-head 的 h2#setTitle 共用。 */
export const SECTION_TITLES: Record<SettingsSectionId, string> = {
  agents: '智能体',
  appear: '外观',
  git: 'Git',
  api: 'GitHub 令牌',
  notif: '通知',
  remote: '远程访问',
  security: '安全',
  about: '关于',
}

/** nav 图标（SSOT L1571–1578 的 <use href> 值；sprite 由 CanvasRoot 挂载）。 */
export const SECTION_ICONS: Record<SettingsSectionId, string> = {
  agents: 'i-person',
  appear: 'i-palette',
  git: 'i-branch',
  api: 'i-key',
  notif: 'i-bell',
  remote: 'i-network',
  security: 'i-shield',
  about: 'i-info',
}
