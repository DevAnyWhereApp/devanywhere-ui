// src/m3x/shell/Stars.tsx —— 星尘（SSOT L2885-2894 的 initStars IIFE）：34 颗 span.star，
// 容器 div[aria-hidden]，position:absolute;inset:0;pointer-events:none，插在 #world 之前。
// 每颗星按 [left, top, delay, duration] 各取一次随机（SSOT L2889 的一行四取，顺序不可换）：
// 固定装置用缺省的 Math.random（harness 给两侧同一 SEED，序列一致则值一致）；
// 产品运行时传 seededRandom 派生的序列，重渲染不跳变（DEV-009）。
import { prefersReducedMotion } from '@/m3x/motion/reducedMotion'

export const STAR_COUNT = 34

type StarsProps = {
  count?: number
  rng?: () => number
}

export function Stars({ count = STAR_COUNT, rng = Math.random }: StarsProps) {
  if (prefersReducedMotion()) return null
  const stars = Array.from({ length: count }, (_, i) => {
    const left = (rng() * 100).toFixed(1)
    const top = (rng() * 100).toFixed(1)
    const delay = (rng() * 5).toFixed(1)
    const duration = (4 + rng() * 4).toFixed(1)
    return (
      <span
        key={i}
        className="star"
        style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s` }}
      />
    )
  })
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: '0', pointerEvents: 'none' }}>
      {stars}
    </div>
  )
}
