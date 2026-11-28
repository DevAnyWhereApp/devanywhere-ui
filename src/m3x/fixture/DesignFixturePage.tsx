import { useEffect } from 'react'

import { THEMES } from '@/m3x/theme'
import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'
import { STRESS_KINDS, type StressKind } from '@/m3x/fixture/stress'
import { ConfirmState, ModelMenuState, StressState, WorldState } from '@/m3x/fixture/states'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']

// 压力装置态首帧测量的起点（l2.stress 专用）：固定装置页是懒加载的独立 chunk，本模块开始求值
// 就是固定装置挂载流程的起点——从这里到 StressState 的 useLayoutEffect 强制布局完成，
// 量到的是「渲染 + 样式 + 布局」，不含页面加载（补充说明 §3）。取在模块作用域、不经渲染期，
// 避开 react/purity 的渲染期不纯函数禁令。
const T0 = performance.now()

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
  // 压力装置态的数据档（l2.stress 专用）：白名单校验，非法值回落 sessions50
  const kind = oneOf<StressKind>(q.get('kind'), STRESS_KINDS, 'sessions50')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    // 给测试用的标记，放在 <html> 上：对账只比 #canvas 子树，不碰 DOM 契约
    document.documentElement.setAttribute('data-design-fixture', '1')
  }, [theme])

  return (
    <CanvasRoot size={size} level={level}>
      {/* l2.topbar 与 l2.world 用同一个 WorldState：顶栏背后是已移植的世界（星尘 + 星座 + 轨道条），
          compact 档顶栏背后透出的星座图鉴 / 轨道条因此两侧一致（states.ts l2.topbar 的 W3 已不再挂起）。 */}
      <div id="l2">
        {state === 'l2.topbar' || state === 'l2.world' ? <WorldState /> : null}
        {/* 压力装置态：同一个世界组合，星座来自压力数据工厂（§7.5 任务 3.8）；t0 供首帧测量 */}
        {state === 'l2.stress' ? <StressState kind={kind} t0={T0} /> : null}
      </div>
      {state === 'l0.chat.menu-model' && <ModelMenuState />}
      {state === 'ov.confirm' && <ConfirmState />}
    </CanvasRoot>
  )
}
