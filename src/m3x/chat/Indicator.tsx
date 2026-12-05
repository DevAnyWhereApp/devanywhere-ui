// src/m3x/chat/Indicator.tsx —— 思考指示器（任务 5.6）。SSOT design-X1-refine-412.html L1258 的
// #indicator DOM 契约：morph-ind#indLoader（形变 loader）+ shimmer#indText（渐变扫光文本）+
// ind-time#indTime（计时）+ indStop 钮（aria-label「停止（Esc）」逐字）。显隐是 class-即-状态
// （切片 L389–390：.indicator{display:none} / .indicator.show{display:flex}），show 由 React 状态
// （running prop）落——状态持有层，Esc ⑥ 走 keyboard.ts 的 onIndicatorStop 回调（登记的 scoped
// 改动；无回调的壳维持摘类，向后兼容第 3 期）。
// morph 循环 = SSOT L1869–1877 + morphMount L1879–1883 的移植（几何算法已在 src/m3x/motion/morph.ts，
// morph.test.ts 与 SSOT 同引擎逐字节对账）：rAF 驱动、每帧直接写 path 的 d（不经 React 状态——
// 每帧 setState 会被渲染管线吞掉），周期 460ms、ease-in-out quadratic、prog≥0.97 换下一对形状；
// JSX 里静态渲染 morphMount 的首次注入内容（菱形），循环装上后从它起步——SSOT 静态骨架里
// #indLoader 是空的、svg 由 indStart 的 morphMount 注入，对账态 = indStart 之后（svg 必须在）。
// 计时 = indStart L2481–2482 的每秒 +1 与格式（t<60 → Ns，否则 Nm Ns）；受控 seconds（固定装置
// 钉帧）或静息时不开表。reduced-motion 不设组件分支：动画时长由 s18 切片的媒体查询统一接管
// （.01ms!important，SSOT 的 shimmer 同一落法），组件零内联 animation（零样式规则）。
import { useEffect, useRef, useState } from 'react'

import { SHAPE_POINTS, SEQ, morphPath } from '@/m3x/motion/morph'
import { cx } from '@/m3x/ui/cx'
import { Icon } from '@/m3x/ui/Icon'

// SSOT L1880（morphMount 的首次 innerHTML 里的 path）
const MORPH_INITIAL_PATH = 'M12 2.6 21.4 12 12 21.4 2.6 12Z'
// SSOT L1871：var cyc=460
const MORPH_CYCLE = 460
// SSOT L1872：prog<0.5?2*prog*prog:1-Math.pow(-2*prog+2,2)/2
const morphEase = (prog: number) => (prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2)
// SSOT L2482 的格式分支（模块内共享；测试经 DOM 文本断言，无需导出——组件文件只许导出组件）
const formatIndTime = (t: number) => (t < 60 ? `${t}s` : `${Math.floor(t / 60)}m ${t % 60}s`)

type IndicatorProps = {
  /** .show（切片 L389–390 的 class-即-状态）：状态持有层翻转，Esc ⑥ 经 onIndicatorStop 走回调。 */
  running?: boolean
  /** #indText（L2480 的 label||正在思考…）。 */
  label?: string
  /** 受控秒数（显示 formatIndTime(seconds)，固定装置钉帧用）；缺省组件自计（running 时每秒 +1）。 */
  seconds?: number
  /** 形变 rAF 循环（缺省 true）；false = 钉在 morphMount 的静态菱形（固定装置对账态）。 */
  morph?: boolean
  /** #indStop 点击（SSOT L2485 click→indStop 的语义键；snack/演示回合归接线层——组件不发 snack）。 */
  onStop?: () => void
}

export function Indicator({ running = false, label = '正在思考…', seconds, morph = true, onStop }: IndicatorProps) {
  const loaderRef = useRef<HTMLSpanElement>(null)
  const [t, setT] = useState(seconds ?? 0)
  // 计时（indStart L2481–2482）：运行且非受控才开表；indStop 的清表由 effect 清理承担（L2484）
  useEffect(() => {
    if (!running || seconds !== undefined) return
    const id = setInterval(() => setT((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [running, seconds])
  // 形变循环（morphFrame L1870–1877 + morphMount L1879–1883）：rAF 时间戳驱动的 JS 循环
  useEffect(() => {
    if (!running || !morph) return
    const path = loaderRef.current?.querySelector('path')
    if (!path) return
    let raf = 0
    let idx = 0
    const t0 = performance.now()
    const frame = (ts: number) => {
      const prog = ((ts - t0) % MORPH_CYCLE) / MORPH_CYCLE
      const e = morphEase(prog)
      const a = SEQ[idx % SEQ.length]
      const b = SEQ[(idx + 1) % SEQ.length]
      path.setAttribute('d', morphPath(SHAPE_POINTS[a], SHAPE_POINTS[b], e))
      if (prog >= 0.97) idx += 1
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [running, morph])
  return (
    <div className={cx('indicator', running && 'show')} id="indicator">
      <span className="morph-ind" id="indLoader" ref={loaderRef}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d={MORPH_INITIAL_PATH} /></svg>
      </span>
      <span className="shimmer" id="indText">{label}</span>
      <span className="ind-time" id="indTime">{formatIndTime(seconds ?? t)}</span>
      <button className="icon-btn small" id="indStop" aria-label="停止（Esc）" title="停止" onClick={() => onStop?.()}>
        <Icon id="i-stop" size={16} />
      </button>
    </div>
  )
}
