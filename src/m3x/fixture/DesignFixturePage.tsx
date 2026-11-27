import { useEffect } from 'react'

import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'
import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']
// 任务 2.3 起改为从 src/m3x/theme.ts 引入
const THEMES = ['spring', 'sky', 'lime', 'lilac'] as const

const oneOf = <T extends string>(v: string | null, all: ReadonlyArray<T>, fallback: T): T =>
  all.includes(v as T) ? (v as T) : fallback

// 固定装置页：把纯展示组件配上生成的演示数据渲染出来，不发任何网络请求（计划 §3.3）。
// URL 上 state / size / theme 之外的参数原样传给组件当 props。
export default function DesignFixturePage() {
  const q = new URLSearchParams(location.search)
  const size = oneOf(q.get('size'), SIZES, 'expanded')
  const theme = oneOf(q.get('theme'), THEMES, 'spring')
  const state = q.get('state') ?? ''
  const level: ZoomLevel = state.startsWith('l1.') ? 1 : state.startsWith('l0.') ? 0 : 2

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    // 给测试用的标记，放在 <html> 上：对账只比 #canvas 子树，不碰 DOM 契约
    document.documentElement.setAttribute('data-design-fixture', '1')
  }, [theme])

  return (
    <CanvasRoot size={size} level={level}>
      <div id="l2">{state === 'l2.topbar' && <CanvasTopBar />}</div>
    </CanvasRoot>
  )
}
