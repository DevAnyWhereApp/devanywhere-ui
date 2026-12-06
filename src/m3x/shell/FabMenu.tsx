// src/m3x/shell/FabMenu.tsx —— FAB + FAB Menu（SSOT L1128-1135 cv anchor / L1544-1551 dock anchor）。
// 开合与互斥是 bindFab（L2283-2289）的逐字移植 + document 上的外点全关（L2293-2295）：
// .open / aria-expanded 与导航引擎的 .show 一样走 classList/setAttribute（动画与开合时序不进 React 状态），
// React 只保证属性初值与静态 DOM 逐字符一致；重渲染不改这些属性（prev vdom 相同即不写 DOM）。
// 与 SSOT 的不同：互斥/外点关闭时把其它 FAB 的 aria-expanded 一并复位（SSOT 只摘 class，
// 留下 aria 与实际开合不一致的原型缺陷；对账不比 aria，见任务 5 报告）。
// dock anchor 的 wrapper 只是 .anchor（SSOT L1544，#dock 之内），文案是 dock 版；#dock 已进产品
// （第 3 期任务 7 的 L0 壳 + 第 6 期任务 1 的 dock 高亮）。
import { useEffect, useRef } from 'react'

import { Icon } from '@/m3x/ui/Icon'

/** fm-item 的三个动作（SSOT data-fm；session → 新建会话，project → 向导 C28，terminal → 任务 6）。 */
export type FabAction = 'session' | 'project' | 'terminal'

type FabMenuProps = {
  anchor: 'cv' | 'dock'
  onAction?: (k: FabAction) => void
}

// L1128-1135（cv）与 L1544-1551（dock）的静态 DOM 差异：wrapper 类、按钮类/id/aria-label 与菜单 id/文案
const FAB_COPY: Record<'cv' | 'dock', {
  wrapperClass: string
  btnClass: string
  btnId: string
  btnLabel: string
  menuId: string
  items: ReadonlyArray<{ fm: FabAction; icon: string; label: string }>
}> = {
  cv: {
    wrapperClass: 'cv-fab anchor', btnClass: 'fab', btnId: 'cvFab', btnLabel: '新建', menuId: 'cvFabMenu',
    items: [
      { fm: 'session', icon: 'i-chat', label: '新建会话节点' },
      { fm: 'project', icon: 'i-folder', label: '新建项目（向导）' },
      { fm: 'terminal', icon: 'i-sqterm', label: '新建终端节点' },
    ],
  },
  dock: {
    wrapperClass: 'anchor', btnClass: 'dock-fab', btnId: 'dockFab', btnLabel: '新建菜单', menuId: 'dockFabMenu',
    items: [
      { fm: 'session', icon: 'i-chat', label: '新建会话' },
      { fm: 'project', icon: 'i-folder', label: '新建项目' },
      { fm: 'terminal', icon: 'i-sqterm', label: '新建终端' },
    ],
  },
}

// 某个 .fabmenu 所属的 FAB 按钮（互斥/外点关闭时同步它的 aria-expanded）
const fabBtnOf = (menu: Element): HTMLButtonElement | null =>
  menu.parentElement?.querySelector<HTMLButtonElement>('.fab, .dock-fab') ?? null

export function FabMenu({ anchor, onAction }: FabMenuProps) {
  const copy = FAB_COPY[anchor]
  const rootRef = useRef<HTMLDivElement | null>(null)
  // 回调 ref（oxlint react/refs 禁渲染期写 ref）：事件里只读
  const onActionRef = useRef(onAction)
  useEffect(() => {
    onActionRef.current = onAction
  })

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const btn = root.querySelector<HTMLButtonElement>('.fab, .dock-fab')
    const menu = root.querySelector<HTMLElement>('.fabmenu')
    if (!btn || !menu) return

    // bindFab（L2283-2289）：stopPropagation → 关其它 .fabmenu.open → toggle 自己 → aria = String(!open)
    const onFabClick = (e: MouseEvent) => {
      e.stopPropagation()
      const open = menu.classList.contains('open')
      document.querySelectorAll('.fabmenu.open').forEach((m) => {
        if (m !== menu) {
          m.classList.remove('open')
          fabBtnOf(m)?.setAttribute('aria-expanded', 'false')
        }
      })
      menu.classList.toggle('open')
      btn.setAttribute('aria-expanded', String(!open))
    }
    // fm-item 点击（L2324 → fabAction L2314-2316）：先全关（含 aria）再派发动作
    const onItemClick = (e: MouseEvent) => {
      const item = (e.target as Element | null)?.closest?.('[data-fm]')
      if (!item) return
      document.querySelectorAll('.fabmenu.open').forEach((m) => {
        m.classList.remove('open')
        fabBtnOf(m)?.setAttribute('aria-expanded', 'false')
      })
      btn.setAttribute('aria-expanded', 'false')
      onActionRef.current?.(item.getAttribute('data-fm') as FabAction)
    }
    // 外点全关（L2293-2295）：目标不在任何 .fabmenu / #cvFab / #dockFab 之内时，关掉全部 .fabmenu.open
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as Element | null
      if (!t?.closest) return
      if (t.closest('.fabmenu') || t.closest('#cvFab') || t.closest('#dockFab')) return
      document.querySelectorAll('.fabmenu.open').forEach((m) => {
        m.classList.remove('open')
        fabBtnOf(m)?.setAttribute('aria-expanded', 'false')
      })
    }

    btn.addEventListener('click', onFabClick)
    menu.addEventListener('click', onItemClick)
    document.addEventListener('click', onDocClick)
    return () => {
      btn.removeEventListener('click', onFabClick)
      menu.removeEventListener('click', onItemClick)
      document.removeEventListener('click', onDocClick)
    }
  }, [])

  return (
    <div className={copy.wrapperClass} ref={rootRef}>
      <button className={copy.btnClass} id={copy.btnId} aria-expanded={false} aria-label={copy.btnLabel}>
        <Icon id="i-add" />
      </button>
      <div className="fabmenu" id={copy.menuId}>
        {copy.items.map((it) => (
          <button key={it.fm} className="fm-item" data-fm={it.fm}>
            <Icon id={it.icon} />
            {it.label}
          </button>
        ))}
      </div>
    </div>
  )
}
