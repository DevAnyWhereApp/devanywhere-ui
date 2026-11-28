import type { HTMLAttributes } from 'react'

import { cx } from '@/m3x/ui/cx'

type StatusChipProps = HTMLAttributes<HTMLSpanElement> & {
  tone: 'ok' | 'off' | 'warn'
}

// 状态胶囊 .statuschip.ok / .off / .warn（SSOT L685–688）
export const StatusChip = ({ tone, className, ...rest }: StatusChipProps) => (
  <span className={cx('statuschip', tone, className)} {...rest} />
)
