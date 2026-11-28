// src/m3x/motion/reducedMotion.ts —— SSOT L1886：RM = matchMedia('(prefers-reduced-motion: reduce)').matches。
// SSOT 在脚本加载时查一次；这里在渲染时现查（同一页面里答案不变，只是时机随渲染走）。
// RM 时：星尘整体不渲染（SSOT initStars L2886 首行 return），节点不写微漂内联样式（renderWorld L1991 的 if (!RM)）。
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}
