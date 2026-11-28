import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'

import { cx } from '@/m3x/ui/cx'
import { Icon } from '@/m3x/ui/Icon'

// 锚点：position:relative 的容器，菜单相对它定位（SSOT L463）
export const Anchor = ({ className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cx('anchor', className)} {...rest} />
)

type MenuProps = HTMLAttributes<HTMLDivElement> & {
  open?: boolean
  up?: boolean     // 往上展开
  right?: boolean  // 右对齐
}

// 菜单本体。关闭时 display:none，展开时 .open 播 menuin 进场（SSOT L446–451）；无障碍属性由使用方按场景加
export const Menu = ({ open, up, right, className, ...rest }: MenuProps) => (
  <div className={cx('menu', up && 'up', right && 'right', open && 'open', className)} {...rest} />
)

type MenuItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: string
  selected?: boolean
  danger?: boolean
  // 可勾选的菜单（模型、推理力度、权限模式）才渲染勾选图标；动作菜单（打开节点、重命名…）没有它
  checkable?: boolean
  // 右侧的次级说明（SSOT .mi-sub）
  sub?: ReactNode
}

// 菜单项。可勾选的菜单里，勾选图标一直渲染、靠 visibility 显隐（SSOT L457–459），所以未选中项的 DOM 里也有那个 svg
export const MenuItem = ({ icon, selected, danger, checkable, sub, className, children, ...rest }: MenuItemProps) => (
  <button type="button" className={cx('mi', selected && 'sel', danger && 'danger', className)} {...rest}>
    {icon && <Icon id={icon} />}
    <span className="mi-t">
      {children}
      {checkable && <Icon id="i-check" className="ck" />}
      {sub && <span className="mi-sub">{sub}</span>}
    </span>
  </button>
)

export const MenuLabel = ({ children }: { children: ReactNode }) => <div className="menu-label">{children}</div>

export const MenuSeparator = () => <div className="menu-sep" />
