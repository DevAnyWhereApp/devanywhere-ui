// src/m3x/shell/Node.tsx —— 会话节点 = SSOT nodeHTML（L1922-1937）套在外层 article（L1988）里，
// 加微漂动画的内联 duration/delay（L1992-1994，RM 时不写）。
// 事件层是 bindNode（L1938-1966）的逐字移植（任务 5）：click/dblclick/.node-more 开合/data-nact 分发；
// pointerdown 拖动（任务 4.3）与 mouseenter/leave 预览环（任务 4.2）留待对应任务。
// .open / aria-expanded 与导航引擎的 .show 一样走 classList/setAttribute（SSOT 同款，不进 React 状态）。
// 与 SSOT 的不同：关掉其它打开着的节点菜单时，把它们 .node-more 的 aria-expanded 一并复位
// （SSOT 只摘 class，留下 aria 与实际开合不一致的原型缺陷；补充说明裁定 3 的「始终一致」测试要求）。
import { Fragment, useEffect, useRef, type CSSProperties } from 'react'

import { prefersReducedMotion } from '@/m3x/motion/reducedMotion'
import type { PreviewRingController } from '@/m3x/shell/PreviewRing'
import { Icon } from '@/m3x/ui/Icon'
import { acc, type NodeVM } from '@/m3x/viewmodels'

/** 节点菜单的四动作（SSOT data-nact）。delete 走 onNodeMenuAction（壳层开 #dlgConfirm）。 */
export type NodeMenuAction = 'open' | 'rename' | 'bubble' | 'delete'

export type NodeProps = {
  node: NodeVM
  projectId: string
  /** 星座名，进节点 title（SSOT：n.t+'（'+p.name+'）'）。 */
  projectName: string
  /** 装饰随机源（微漂 [duration, delay] 各一次）；缺省 Math.random（固定装置逐次对齐 SSOT）。 */
  rng?: () => number
  onOpenNode?: (nodeId: string, projectId: string) => void
  /** rename 动作的落点（界面随第 7 期/C28 的待定清单裁定，本任务只接线）。 */
  onRenameRequest?: (nodeId: string, projectId: string) => void
  /** delete → 壳层开 #dlgConfirm（SSOT：pendingDelete=hit;openDlg('#dlgConfirm')）。 */
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  /** bubble 动作与 compact 双击（Bubbles 第 8 期，回调占位）。 */
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** Expanded 预览环控制器（第 4 期任务 4.2；World 内部闭环，不出 World）：hover 层消费。 */
  preview?: PreviewRingController
}

// L1928：title 运行中 / 需注意 / 空闲
const ST_TITLE: Record<NodeVM['st'], string> = { run: '运行中', attn: '需注意', idle: '空闲' }

const MENU_ITEMS: ReadonlyArray<{ nact: NodeMenuAction; icon: string; label: string; danger?: boolean }> = [
  { nact: 'open', icon: 'i-maximize', label: '打开节点' },
  { nact: 'rename', icon: 'i-edit', label: '重命名' },
  { nact: 'bubble', icon: 'i-bubble', label: '拖出为气泡' },
  { nact: 'delete', icon: 'i-delete', label: '删除…', danger: true },
]

// SSOT 的 el._moved 由 onNodeDown（拖动，任务 4.3）写；本任务只保留判定。
type MovableArticle = HTMLElement & { _moved?: boolean }

// SSOT L1946 的 size()：读 #canvas[data-size]
const isCompact = (): boolean => document.getElementById('canvas')?.getAttribute('data-size') === 'compact'

export function Node({ node: n, projectId, projectName, rng = Math.random, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, preview }: NodeProps) {
  const rootRef = useRef<HTMLElement | null>(null)
  // 回调 ref（oxlint react/refs 禁渲染期写 ref）：监听器闭包只读最新值，不随重渲染重挂
  const cbRef = useRef({ onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, preview })
  useEffect(() => {
    cbRef.current = { onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, preview }
  })

  // bindNode（L1938-1966）
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const id = n.id
    const more = el.querySelector<HTMLElement>('.node-more')
    const menu = el.querySelector<HTMLElement>('[data-nodemenu]')
    if (!more || !menu) return

    // click：_moved 或目标在 .node-more/.menu 之内 → 忽略；否则 openNode
    const onClick = (e: MouseEvent) => {
      if ((el as MovableArticle)._moved) return
      const t = e.target as Element | null
      if (t?.closest('.node-more') || t?.closest('.menu')) return
      cbRef.current.onOpenNode?.(id, projectId)
    }
    // dblclick：仅 compact → makeBubble（第 8 期，回调占位）
    const onDblClick = () => {
      if (isCompact()) cbRef.current.onBubbleRequest?.(id, projectId)
    }
    // .node-more：stopPropagation → 关其它 [data-nodemenu].open（aria 同步复位）→ toggle 自己
    const onMoreClick = (e: MouseEvent) => {
      e.stopPropagation()
      const open = menu.classList.contains('open')
      document.querySelectorAll('[data-nodemenu].open').forEach((m) => {
        if (m !== menu) {
          m.classList.remove('open')
          m.parentElement?.querySelector<HTMLElement>('.node-more')?.setAttribute('aria-expanded', 'false')
        }
      })
      menu.classList.toggle('open')
      more.setAttribute('aria-expanded', String(!open))
    }
    // 菜单项：最近 [data-nact] → 关菜单 + aria=false → 四动作分发
    const onMenuClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.('[data-nact]')
      if (!b) return
      menu.classList.remove('open')
      more.setAttribute('aria-expanded', 'false')
      const act = b.getAttribute('data-nact') as NodeMenuAction
      if (act === 'open') cbRef.current.onOpenNode?.(id, projectId)
      else if (act === 'rename') cbRef.current.onRenameRequest?.(id, projectId)
      else if (act === 'bubble') cbRef.current.onBubbleRequest?.(id, projectId)
      else if (act === 'delete') cbRef.current.onNodeMenuAction?.('delete', id, projectId)
    }

    el.addEventListener('click', onClick)
    el.addEventListener('dblclick', onDblClick)
    more.addEventListener('click', onMoreClick)
    menu.addEventListener('click', onMenuClick)
    return () => {
      el.removeEventListener('click', onClick)
      el.removeEventListener('dblclick', onDblClick)
      more.removeEventListener('click', onMoreClick)
      menu.removeEventListener('click', onMenuClick)
    }
  }, [n.id, projectId])

  // 预览环 hover 层（SSOT L1966-1967，第 4 期任务 4.2）：mouseenter → prShowFor、
  // mouseleave → prHideSoon。与 bindNode 分开绑（菜单元素缺失不影响 hover 层）；监听器
  // 经 cbRef 闭包读最新 preview（不随重渲染重挂）。
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const id = n.id
    const onMouseEnter = () => cbRef.current.preview?.show(el, id)
    const onMouseLeave = () => cbRef.current.preview?.hideSoon()
    el.addEventListener('mouseenter', onMouseEnter)
    el.addEventListener('mouseleave', onMouseLeave)
    return () => {
      el.removeEventListener('mouseenter', onMouseEnter)
      el.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [n.id])

  const drift: CSSProperties = prefersReducedMotion()
    ? {}
    : {
        // SSOT L1992-1994：先 duration 后 delay，各取一次随机
        animationDuration: `${(7.5 + rng() * 5).toFixed(1)}s`,
        animationDelay: `${(-rng() * 8).toFixed(1)}s`,
      }

  return (
    <article
      ref={rootRef}
      className={`node ${n.st}`}
      tabIndex={0}
      data-node={n.id}
      data-proj={projectId}
      style={{ left: `${n.nx}%`, top: `${n.ny}%`, '--na': acc(n.accent), ...drift } as CSSProperties}
      title={`${n.title}（${projectName}）`}
    >
      <span className="ring" />
      <div className="node-head">
        <span className="node-ava">
          <Icon id={n.icon} size={18} />
        </span>
        <div className="node-t" title={n.title}>
          {n.title}
        </div>
      </div>
      <div className="node-meta">
        <span className="prov-chip">{n.provider}</span>
        <span className="node-msgs">{n.msgs} 条</span>
        {n.unread > 0 && <span className="unread-badge">{n.unread}</span>}
        <span className="st-dot" title={ST_TITLE[n.st]} />
      </div>
      <button className="node-more" aria-label="节点菜单" aria-expanded={false}>
        <Icon id="i-vdots" />
      </button>
      <div className="menu right" data-nodemenu="" style={{ top: '30px', minWidth: '180px' }}>
        {MENU_ITEMS.map((mi) => (
          <Fragment key={mi.nact}>
            {mi.danger && <div className="menu-sep" />}
            <button className={mi.danger ? 'mi danger' : 'mi'} data-nact={mi.nact}>
              <Icon id={mi.icon} />
              <span className="mi-t">{mi.label}</span>
            </button>
          </Fragment>
        ))}
      </div>
    </article>
  )
}
