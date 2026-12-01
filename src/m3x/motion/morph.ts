// SSOT L1858–1869 的形变 loading indicator 几何，逐字符移植。
// 纯函数部分在这里；morphFrame / morphMount 是 rAF 循环，属于组件（任务 5.6）。

// SSOT L1858
export function shapePts(fn: (a: number) => number, n: number): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const r = fn(a)
    pts.push([12 + Math.cos(a) * r, 12 + Math.sin(a) * r])
  }
  return pts
}

// SSOT L1859–1865
export const SH = {
  circle: () => 9.4,
  squircle: (a: number) => 9.4 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 4) + Math.pow(Math.abs(Math.sin(a)), 4), 0.25),
  softburst: (a: number) => 8.2 + 1.9 * Math.cos(4 * a),
  cookie9: (a: number) => 8.9 + 1.05 * Math.cos(9 * a),
  flower6: (a: number) => 7.9 + 1.7 * Math.cos(6 * a),
} as const

// SSOT L1866
export const SEQ = ['squircle', 'softburst', 'cookie9', 'circle', 'flower6'] as const
export type ShapeName = (typeof SEQ)[number]

// SSOT L1868：每种形状预先采样 36 点
export const SHAPE_POINTS: Record<ShapeName, [number, number][]> = Object.fromEntries(
  SEQ.map((name) => [name, shapePts(SH[name], 36)]),
) as Record<ShapeName, [number, number][]>

// SSOT L1869：A、B 两组点按 t 线性插值，拼成 SVG path
export function morphPath(A: [number, number][], B: [number, number][], t: number): string {
  let d = 'M'
  for (let i = 0; i < A.length; i++) {
    const x = A[i][0] + (B[i][0] - A[i][0]) * t
    const y = A[i][1] + (B[i][1] - A[i][1]) * t
    d += (i ? 'L' : '') + x.toFixed(2) + ' ' + y.toFixed(2)
  }
  return d + 'Z'
}
