import { useEffect } from 'react'

import { THEMES } from '@/m3x/theme'
import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'
import { ConfirmState, ModelMenuState, WorldState } from '@/m3x/fixture/states'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']

const oneOf = <T extends string>(v: string | null, all: ReadonlyArray<T>, fallback: T): T =>
  all.includes(v as T) ? (v as T) : fallback

// 固定装置页：把纯展示组件配上生成的演示数据渲染出来，不发任何网络请求（计划 §3.3）。
// 每个状态对应 tests/design-parity/states.ts 里的一个 ParityState；这里只管"画什么"，开合等瞬态由两侧同一段 interact 驱动。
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
      {/* l2.topbar 与 l2.world 用同一个 WorldState：顶栏背后是已移植的世界（星尘 + 星座 + 轨道条），
          compact 档顶栏背后透出的星座图鉴 / 轨道条因此两侧一致（states.ts l2.topbar 的 W3 已不再挂起）。 */}
      <div id="l2">{state === 'l2.topbar' || state === 'l2.world' ? <WorldState /> : null}</div>
      {state === 'l0.chat.menu-model' && <ModelMenuState />}
      {state === 'ov.confirm' && <ConfirmState />}
    </CanvasRoot>
  )
}
