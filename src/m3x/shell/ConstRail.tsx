// src/m3x/shell/ConstRail.tsx —— 星座轨道条（吸顶地图）。SSOT 412 专项 IIFE（L2909-2987）的 buildRail：
// nav#constRail 插在 #world 首位（L2941），每个星座一枚 .crail-chip（data-rail 序号 + 色点 + 星座名 + 节点数）。
// 扩展档由 CSS 隐藏（#constRail{display:none}，compact 档吸顶显示）。chip 点击 scrollIntoView 的接线随任务 4/5。
import { useLayoutEffect, useRef } from 'react'

import type { ConstellationVM } from '@/m3x/viewmodels'

export type ConstRailProps = {
  constellations: ConstellationVM[]
}

export function ConstRail({ constellations }: ConstRailProps) {
  const ref = useRef<HTMLElement>(null)
  // 上一次见过（重建过色点）的 constellations 数组：React 侧的「#world 直接子节点变动」信号
  const rebuiltFor = useRef<ConstellationVM[] | null>(null)

  // SSOT 语义（L2963-2964：MutationObserver 只盯 #world 的 childList）：世界直接子节点变动时，
  // buildRail 以「重建那一刻」的计算样式重取全部色点（L2934 的 getComputedStyle --ca，var 展开后的色串）；
  // 主题单独切换不触碰 #world 子节点 → 不重建，色点保持上一次的值。
  // React 侧的对应信号 = constellations 数组变化（身份比较，调用方每次派生新数组）：
  // 数组变了 → 用当下的 getComputedStyle 重算；其余重渲染（含主题切换引起的）一律不动色点。
  useLayoutEffect(() => {
    if (rebuiltFor.current === constellations) return
    const rail = ref.current
    const world = rail?.closest('#world')
    if (!rail || !world) return
    rebuiltFor.current = constellations
    const bands = world.querySelectorAll('.constellation')
    rail.querySelectorAll<HTMLElement>('.crail-chip .cd').forEach((cd, i) => {
      const band = bands[i]
      if (band) cd.style.background = getComputedStyle(band).getPropertyValue('--ca').trim()
    })
  })

  return (
    <nav id="constRail" aria-label="星座快速跳转" ref={ref}>
      {constellations.map((vm, i) => (
        <button key={vm.id} type="button" className="crail-chip" data-rail={String(i)}>
          <span className="cd" />
          {/* SSOT bandName：label 文案去掉「N 会话」即星座名 */}
          <span>{vm.name}</span>
          <span className="cn">{vm.sessions.length}</span>
        </button>
      ))}
    </nav>
  )
}
