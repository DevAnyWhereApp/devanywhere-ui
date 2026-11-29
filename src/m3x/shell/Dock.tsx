// src/m3x/shell/Dock.tsx —— Compact 浮动工具 dock（SSOT L1538-1552 静态骨架 + L2273-2279 点击派发）。
// #dock 默认 display:none，只在 compact 显示、样式全部来自生成的切片（s12-compact-dock / s21-x1r412），
// 这里不写任何样式。#dock 是 #canvas 的直接子元素（SSOT 里在 #bubbleLayer 之后、#searchview 之前）。
//
// .on 高亮不由 React 管理：updateDock（L2266-2272）在 useM3xNav 里逐字移植，随每次导航动作
// （applyCanvas / applyOpenNode / applyOpenTool / setPane）用 classList 直接写——与 .show 同一哲学，
// 动画与高亮时序不进渲染。若由 React 按 level×pane 写类，在「引擎已写 data-level、路由状态尚未
// 提交」的窗口里会用过期层级盖掉引擎刚写好的高亮（L2 点 dock-term 的那一帧）。SSOT 静态骨架里
// term 钮带 .on 是作者摆的快照，JS 一跑就被 updateDock 覆盖，这里不带。
// FAB 用任务 5 的 FabMenu（anchor="dock"：.anchor > #dockFab + #dockFabMenu，文案是 dock 版），
// 三个动作的接线（fabAction L2314-2324）由调用方给。
import { useEffect } from 'react'

import { FabMenu, type FabAction } from '@/m3x/shell/FabMenu'
import { Icon } from '@/m3x/ui/Icon'

export type DockKey = 'canvas' | 'term' | 'files' | 'git' | 'board'

// 五钮的图标 / 文字 / title 逐字符对照 SSOT L1539-1543
const DOCK_BUTTONS: ReadonlyArray<{ k: DockKey; icon: string; title: string; label: string }> = [
  { k: 'canvas', icon: 'i-layers', title: '画布（L2）', label: '画布' },
  { k: 'term', icon: 'i-sqterm', title: '终端', label: '终端' },
  { k: 'files', icon: 'i-file', title: '文件', label: '文件' },
  { k: 'git', icon: 'i-branch', title: 'Git', label: 'Git' },
  { k: 'board', icon: 'i-board', title: '看板', label: '看板' },
]

export function Dock({ onDock, onFabAction }: {
  /** SSOT L2273-2279：canvas → toCanvas(false)；其余 → openTool(k) + setPane(k)（调用方接线）。 */
  onDock: (k: DockKey) => void
  /** SSOT L2314-2324：session → 新建会话；project → 向导（第 7 期）；terminal → 新建终端标签（第 6 期）。 */
  onFabAction: (k: FabAction) => void
}) {
  // SSOT L2976-2986 的「触控/无障碍补丁」逐行移植（412 专项的运行时行为）：compact 档把 dock-btn 的
  // 最小触控高度写进内联样式（48px 过 44 的达标线），data-size 变化时重跑。与 SSOT 一致：离开 compact
  // 不摘除（补丁只写不清）；对账 W1 比的是内联样式，没有它 l0.dock 在 compact 档对不上。
  useEffect(() => {
    const markTargets = () => {
      if (document.getElementById('canvas')?.getAttribute('data-size') !== 'compact') return
      document.querySelectorAll<HTMLElement>('#dock .dock-btn').forEach((b) => { b.style.minHeight = '48px' })
    }
    markTargets()
    const canvas = document.getElementById('canvas')
    if (!canvas || typeof MutationObserver !== 'function') return
    const mo = new MutationObserver(markTargets)
    mo.observe(canvas, { attributes: true, attributeFilter: ['data-size'] })
    return () => mo.disconnect()
  }, [])

  return (
    <nav id="dock" data-full-bleed="" aria-label="工具 dock">
      {DOCK_BUTTONS.map((b) => (
        <button key={b.k} className="dock-btn" data-dock={b.k} title={b.title} onClick={() => onDock(b.k)}>
          <Icon id={b.icon} />
          {b.label}
        </button>
      ))}
      <FabMenu anchor="dock" onAction={onFabAction} />
    </nav>
  )
}
