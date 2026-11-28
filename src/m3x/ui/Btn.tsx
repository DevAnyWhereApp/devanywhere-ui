import type { ButtonHTMLAttributes } from 'react'

import { cx } from '@/m3x/ui/cx'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  // 变体对应切片里的 .btn-filled / .btn-tonal / .btn-outlined / .btn-text / .btn-err（SSOT L379–383）
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'err'
  size?: 'sm'
}

// 按压时的 shape morph（圆角 full → medium、scale .94）全在切片的 .btn:active 里，组件不加任何逻辑
export const Btn = ({ variant, size, className, type = 'button', ...rest }: BtnProps) => (
  <button type={type} className={cx('btn', variant && `btn-${variant}`, size, className)} {...rest} />
)
