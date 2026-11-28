// src/m3x/shell/ConstRail.tsx —— 星座轨道条（吸顶地图）。SSOT 412 专项 IIFE（L2905-2974）的 buildRail：
// nav#constRail 插在 #world 首位，每个星座一枚 .crail-chip（data-rail 序号 + 色点 + 星座名 + 节点数）。
// 扩展档由 CSS 隐藏（#constRail{display:none}，compact 档吸顶显示）。chip 点击 scrollIntoView 的接线随任务 4/5。
import { useLayoutEffect, useRef } from 'react'

import type { ConstellationVM } from '@/m3x/viewmodels'

export type ConstRailProps = {
  constellations: ConstellationVM[]
}

export function ConstRail({ constellations }: ConstRailProps) {
  const ref = useRef<HTMLElement>(null)
  // 挂载首跑时解析并缓存（SSOT 语义：色点取「轨道条构建时」的主题色——SSOT 只在 buildRail 读一次，
  // 之后的 setTheme 不重建轨道条，色点保持构建时的值）。挂在首帧后发生的主题切换（固定装置的
  // useEffect、产品的 setTheme 重渲染）只复用缓存，不再重读。
  const colorsRef = useRef<Array<string>>([])

  // SSOT buildRail 的色点：background 取星座 --ca 的「已解析」值——getComputedStyle 读出来的是
  // var() 展开后的色串（如 '#5b8a3c'），内联样式必须逐字符等于它，不能用 var(--aN) 原串。
  // DOM 写与 SSOT 同款（直接写 style）。
  useLayoutEffect(() => {
    const rail = ref.current
    const world = rail?.closest('#world')
    if (!rail || !world) return
    const bands = world.querySelectorAll('.constellation')
    rail.querySelectorAll<HTMLElement>('.crail-chip .cd').forEach((cd, i) => {
      const band = bands[i]
      if (!band) return
      colorsRef.current[i] ??= getComputedStyle(band).getPropertyValue('--ca').trim()
      cd.style.background = colorsRef.current[i]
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
