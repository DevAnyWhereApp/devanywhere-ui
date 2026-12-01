// SSOT L1840–1847 的 springLinear，逐字符移植。W4 要求同输入同输出：golden 值在测试里现场取自设计稿页面。
export function springLinear(k: number, zeta: number, dur: number): string {
  const w0 = Math.sqrt(k)
  const wd = w0 * Math.sqrt(1 - zeta * zeta)
  const T = dur / 1000
  const N = 56
  const steps: string[] = []
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * T
    let x: number
    if (zeta < 1) {
      x = 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
    } else {
      x = 1 - Math.exp(-w0 * t) * (1 + w0 * t)
    }
    x = Math.max(0, Math.min(1.001, x))
    steps.push(x.toFixed(4))
  }
  return 'linear(' + steps.join(',') + ')'
}

// SSOT L1848–1856 的 applySprings：把预计算的曲线与 effects 时长写到 :root 的内联样式上，覆盖 CSS 里的 fallback。
// 必须在首帧渲染之前调用（设计稿是在脚本加载时以 IIFE 执行的）。
export function installSpringTokens(root: CSSStyleDeclaration): void {
  root.setProperty('--sp-fast', springLinear(1600, 0.8, 240)); root.setProperty('--sp-fast-d', '240ms')
  root.setProperty('--sp-def', springLinear(650, 0.82, 520)); root.setProperty('--sp-def-d', '520ms')
  root.setProperty('--sp-slow', springLinear(320, 0.88, 700)); root.setProperty('--sp-slow-d', '700ms')
  root.setProperty('--ef-fast', 'cubic-bezier(0,0,0,1)'); root.setProperty('--ef-fast-d', '110ms')
  root.setProperty('--ef-def', 'cubic-bezier(0,0,0,1)'); root.setProperty('--ef-def-d', '180ms')
  root.setProperty('--ef-slow', 'cubic-bezier(0,0,0,1)'); root.setProperty('--ef-slow-d', '300ms')
}
