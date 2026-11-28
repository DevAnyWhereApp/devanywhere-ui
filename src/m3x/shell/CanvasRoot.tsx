import type { ReactNode } from 'react'

import { Sprite } from '@/m3x/ui/Sprite'

export type Size = 'compact' | 'medium' | 'expanded'
export type ZoomLevel = 0 | 1 | 2

/**
 * 产品根。data-size / data-level 是 SSOT 全部档位与层级选择器的挂钩，不可改名。
 * level 受控写法（补充说明 §1.9）：不传 level 时 #canvas 不带 data-level 属性，层级交给
 * 导航引擎（useM3xNav）以 classList/setAttribute 直接维护——动画时序不能走重渲染。
 * 固定装置维持现状：按 URL 的 state 前缀传 level，由 React 写属性。
 */
export function CanvasRoot({ size, level, children }: { size: Size; level?: ZoomLevel; children?: ReactNode }) {
  return (
    <>
      <Sprite />
      <div id="canvas" data-size={size} data-level={level}>{children}</div>
    </>
  )
}
