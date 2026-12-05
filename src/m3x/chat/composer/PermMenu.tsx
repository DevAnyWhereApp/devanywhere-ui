// src/m3x/chat/composer/PermMenu.tsx —— 权限模式 chip + 菜单（任务 5.7）。SSOT L1329–1336 的
// DOM 契约：tchip#permChip（i-shield s16 + permChipTxt + i-down s14，title 逐字）+ menu up right
// #permMenu（menu-label「权限模式 · Claude 5 项」逐字 + data-mode 四项 mi sel / i-check ck）。
// mi 点击 = SSOT L2570–2575 的三件事：sel 排它换位、permChipTxt 换值、关菜单（class-即-状态，
// .sel 与 aria 都不进 React 状态）+ onSelectMode 回调（Tab 循环同一语义键——handleKeyDown 的
// cyclePermissionMode 由逻辑层持有，接线层两路对齐）。初始 sel 由 mode prop 落（接线层真实状态）。
import { closeAnchorMenu, toggleAnchorMenu } from '@/m3x/chat/composer/anchorToggle'
import { cx } from '@/m3x/ui/cx'
import { Menu, MenuLabel } from '@/m3x/ui/Menu'
import { Icon } from '@/m3x/ui/Icon'

// SSOT L1331–1334 逐字（label 写「5 项」而静态列表 4 项——逐字保真，不"修"设计稿）。
const PERM_MODES: ReadonlyArray<string> = ['default', 'acceptEdits', 'plan', 'bypassPermissions']

type PermMenuProps = {
  /** permChipTxt 的当前模式 + permMenu 的初始 sel（缺省 SSOT 演示 default）。 */
  mode?: string
  /** data-mode 词表（缺省 SSOT 四项；接线层传 availablePermissionModes）。 */
  modes?: ReadonlyArray<string>
  /** permMenu 的 menu-label（SSOT L1330 逐字）。 */
  menuLabel?: string
  /** permChip 的 title（SSOT L1329 逐字）。 */
  chipTitle?: string
  /** mi 点击，带 data-mode（接线层 selectPermissionMode / Tab 循环同一语义键）。 */
  onSelectMode?: (mode: string) => void
}

export const PermMenu = ({
  mode = 'default',
  modes = PERM_MODES,
  menuLabel = '权限模式 · Claude 5 项',
  chipTitle = '权限模式（按 Provider 下发）',
  onSelectMode,
}: PermMenuProps) => (
  <div className="anchor">
    <button className="tchip" id="permChip" aria-expanded={false} title={chipTitle} onClick={toggleAnchorMenu}>
      <Icon id="i-shield" size={16} />
      <span id="permChipTxt">{mode}</span>
      <Icon id="i-down" size={14} />
    </button>
    <Menu id="permMenu" up right>
      <MenuLabel>{menuLabel}</MenuLabel>
      {modes.map((candidate) => (
        <button
          key={candidate}
          className={cx('mi', candidate === mode && 'sel')}
          data-mode={candidate}
          onClick={(event) => {
            const mi = event.currentTarget
            const menu = mi.closest('.menu')
            // SSOT L2571–2572：本菜单内 [data-mode] 排它 .sel
            menu?.querySelectorAll('[data-mode]').forEach((other) => other.classList.remove('sel'))
            mi.classList.add('sel')
            const txt = mi.closest('.anchor')?.querySelector('#permChipTxt')
            if (txt) txt.textContent = mi.getAttribute('data-mode')
            closeAnchorMenu(menu)
            onSelectMode?.(mi.getAttribute('data-mode') ?? '')
          }}
        >
          <span className="mi-t">{candidate}<Icon id="i-check" className="ck" /></span>
        </button>
      ))}
    </Menu>
  </div>
)
