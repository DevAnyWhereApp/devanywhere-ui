import type { ReactNode } from 'react'

import { Sprite } from '@/m3x/ui/Sprite'

export type Size = 'compact' | 'medium' | 'expanded'
export type ZoomLevel = 0 | 1 | 2

// 产品根。data-size / data-level 是 SSOT 全部档位与层级选择器的挂钩，不可改名。
export function CanvasRoot({ size, level, children }: { size: Size; level: ZoomLevel; children?: ReactNode }) {
  return (
    <>
      <Sprite />
      <div id="canvas" data-size={size} data-level={level}>{children}</div>
    </>
  )
}
