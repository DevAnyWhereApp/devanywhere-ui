import { cx } from '@/m3x/ui/cx'

import { SETTINGS_SECTION_IDS, SECTION_ICONS, SECTION_TITLES, type SettingsSectionId } from './sections'

// 第 7 期任务 2：设置 8 分区的导航（SSOT L1570–1579 的 .set-nav#setNav）。
// DOM 逐元素对照 SSOT：八个 <button class="ni[ on]" data-sec="…"><svg class="ic"><use href="#i-…"/>
// </svg>标题</button>；id/class/文案/图标全部来自 ./sections（映射常量与集合相等单测在那里）。
export function SettingsNav({ activeSec, onChange }: {
  activeSec: SettingsSectionId
  onChange: (sec: SettingsSectionId) => void
}) {
  return (
    <nav className="set-nav" id="setNav" aria-label="设置分区">
      {SETTINGS_SECTION_IDS.map((sec) => (
        <button key={sec} className={cx('ni', sec === activeSec && 'on')} data-sec={sec} onClick={() => onChange(sec)}>
          <svg className="ic"><use href={`#${SECTION_ICONS[sec]}`} /></svg>{SECTION_TITLES[sec]}
        </button>
      ))}
    </nav>
  )
}
