// src/m3x/tools/PanePortal.tsx —— 表面 → .l0pane 容器的门户（X1-412 第 6 期任务 1）。
// 容器由第 3 期 ImmersiveLayer 常驻渲染（#pane-term 等），portal 不改它的骨架（子计划 Architecture）。
// 时序：ToolPanes 与 ImmersiveLayer 可能在同一次 commit 里首挂（固定装置），render 期
// getElementById 还查不到同批提交的容器——useSyncExternalStore 的快照在每次提交后复查
// （订阅为空：宿主出现不需要事件源），快照从 null 变成元素即提交前重挂，无闪烁、无 setState
// 进 effect（lint 基线不增长）、渲染保持纯。
import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

// 宿主出现/消失不来自可订阅的事件流：uSES 在每次提交后复查 getSnapshot，从 null → 元素
// 触发一次重渲染。getElementById 对同一元素返回稳定引用，快照等值时不循环。
const subscribeHost = (): (() => void) => () => {}

export function PanePortal({ paneId, children }: { paneId: string; children: ReactNode }): JSX.Element | null {
  const host = useSyncExternalStore(
    subscribeHost,
    () => document.getElementById(paneId),
    () => null,
  )
  if (!host) return null
  return createPortal(children, host)
}
