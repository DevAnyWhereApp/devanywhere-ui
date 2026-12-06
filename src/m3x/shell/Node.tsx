// src/m3x/shell/Node.tsx —— 会话节点 = SSOT nodeHTML（L1922-1937）套在外层 article（L1988）里，
// 加微漂动画的内联 duration/delay（L1992-1994，RM 时不写）。
// 事件层是 bindNode（L1938-1966）的逐字移植（任务 5）：click/dblclick/.node-more 开合/data-nact 分发；
// pointerdown 拖动与长按是任务 4.3 的移植（onNodeDown L2015-2043 / armLongPress L2045-2061）；
// mouseenter/leave 预览环（任务 4.2）。
// .open / aria-expanded 与导航引擎的 .show 一样走 classList/setAttribute（SSOT 同款，不进 React 状态）。
// 与 SSOT 的不同：关掉其它打开着的节点菜单时，把它们 .node-more 的 aria-expanded 一并复位
// （SSOT 只摘 class，留下 aria 与实际开合不一致的原型缺陷；补充说明裁定 3 的「始终一致」测试要求）。
// 拖动落盘（SSOT 无对应函数，上位计划 4.3 锁定范围）：up 且 moved 时把终点 px 经 dragPxToLayoutPos
// 换算成 %，经 onSaveNodePosition 一次写入（Review Focus 3：writeUserPreference 是服务端同步请求，
// 不在 pointermove 高频写）。armLongPress 在 SSOT 是无调用的死代码，按其函数语义接到节点
// pointerdown（PROP-008，CP4 裁定②a 已批准：compact、450ms、移动 >8px 或抬起取消 → onBubbleRequest）。
import { Fragment, useEffect, useRef, type CSSProperties } from 'react'

import { prefersReducedMotion } from '@/m3x/motion/reducedMotion'
import { clampDragPos, DRAG_THRESHOLD_PX, dragPxToLayoutPos, LONG_PRESS_CANCEL_PX, LONG_PRESS_MS, type SaveNodePosition } from '@/m3x/shell/nodeDrag'
import type { PreviewRingController } from '@/m3x/shell/PreviewRing'
import { Icon } from '@/m3x/ui/Icon'
import { acc, type NodeVM } from '@/m3x/viewmodels'

/** 节点菜单的五动作（SSOT data-nact 四动作 + C18 补稿的 archive）。delete 走 onNodeMenuAction
 * （壳层开 #dlgConfirm），archive 同走 onNodeMenuAction（壳层派发 archiveSessionPure，无确认）。 */
export type NodeMenuAction = 'open' | 'rename' | 'bubble' | 'archive' | 'delete'

export type NodeProps = {
  node: NodeVM
  projectId: string
  /** 星座名，进节点 title（SSOT：n.t+'（'+p.name+'）'）。 */
  projectName: string
  /** 装饰随机源（微漂 [duration, delay] 各一次）；缺省 Math.random（固定装置逐次对齐 SSOT）。 */
  rng?: () => number
  onOpenNode?: (nodeId: string, projectId: string) => void
  /** rename 动作的落点（重命名界面已随 C30 补稿接入：#dlgRename 由 App 挂载；本任务只接线）。 */
  onRenameRequest?: (nodeId: string, projectId: string) => void
  /** delete → 壳层开 #dlgConfirm（SSOT：pendingDelete=hit;openDlg('#dlgConfirm')）。 */
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  /** bubble 动作与 compact 双击（Bubbles 第 8 期，回调占位）。 */
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** 拖动落盘（任务 4.3）：pointerup 且 moved 时以 % 被调恰一次（App 包装 canvas.onNodeMoved）。 */
  onSaveNodePosition?: SaveNodePosition
  /** Expanded 预览环控制器（第 4 期任务 4.2；World 内部闭环，不出 World）：hover 层消费。 */
  preview?: PreviewRingController
}

// L1928：title 运行中 / 需注意 / 空闲
const ST_TITLE: Record<NodeVM['st'], string> = { run: '运行中', attn: '需注意', idle: '空闲' }

const MENU_ITEMS: ReadonlyArray<{ nact: NodeMenuAction; icon: string; label: string; danger?: boolean }> = [
  { nact: 'open', icon: 'i-maximize', label: '打开节点' },
  { nact: 'rename', icon: 'i-edit', label: '重命名' },
  { nact: 'bubble', icon: 'i-bubble', label: '拖出为气泡' },
  // C18（sup-01 c18-node-menu）：归档在「拖出为气泡」之后、分隔线之上（非破坏性，不与删除为伍）。
  { nact: 'archive', icon: 'i-archive', label: '归档' },
  { nact: 'delete', icon: 'i-delete', label: '删除…', danger: true },
]

// SSOT 的 el._moved（拖动，L2026/L2038）与 el._lpBound（长按一次性绑定守卫，L2046）由 pointer 层写。
type MovableArticle = HTMLElement & { _moved?: boolean; _lpBound?: boolean }

// SSOT L2037/L2038 的两段定时器（摘 .settle / 清 _moved）
const SETTLE_MS = 520
const MOVED_CLEAR_MS = 60

// SSOT L1946/L2153 的 size()：读 #canvas[data-size]
const isCompact = (): boolean => document.getElementById('canvas')?.getAttribute('data-size') === 'compact'
const isExpanded = (): boolean => document.getElementById('canvas')?.getAttribute('data-size') === 'expanded'

export function Node({ node: n, projectId, projectName, rng = Math.random, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition, preview }: NodeProps) {
  const rootRef = useRef<HTMLElement | null>(null)
  // 回调 ref（oxlint react/refs 禁渲染期写 ref）：监听器闭包只读最新值，不随重渲染重挂
  const cbRef = useRef({ onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition, preview })
  useEffect(() => {
    cbRef.current = { onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition, preview }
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
      else if (act === 'archive') cbRef.current.onNodeMenuAction?.('archive', id, projectId)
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

  // 拖动层 = onNodeDown（L2015-2043）逐字移植：button≠0 忽略；.node-more/.menu 目标忽略；
  // 仅 expanded；fr/nr 取 rect 记 ox/oy；mm 过阈值（L2025）后置 _moved、加 .dragging、
  // transition='none'、clamp（L2027-2028）后写 px left/top、preview?.hide()；up 摘 .dragging、
  // 恢复 transition、加 .settle、520ms 摘（RM 同处理）、60ms 清 _moved。document 级监听
  // pointerdown 时挂、up 时摘（SSOT 同款）；卸载时若拖动进行中一并摘（React 化补充）。
  // 持久化（SSOT 无对应函数，上位计划 4.3 锁定范围）：up 且 moved 时 dragPxToLayoutPos 换算
  // 终点 px → 经 onSaveNodePosition 一次写入（Review Focus 3）。
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const id = n.id
    let detachDocument: (() => void) | null = null
    const onNodeDown = (e: PointerEvent) => {
      if (e.button !== undefined && e.button !== 0) return
      const t = e.target as Element | null
      if (t?.closest('.node-more') || t?.closest('.menu')) return
      if (!isExpanded()) return
      const field = el.parentElement
      if (!field) return
      const startX = e.clientX
      const startY = e.clientY
      let moved = false
      const fr = field.getBoundingClientRect()
      const nr = el.getBoundingClientRect()
      const ox = nr.left - fr.left
      const oy = nr.top - fr.top
      let nx = ox
      let ny = oy
      const mm = (ev: PointerEvent) => {
        const dx = ev.clientX - startX
        const dy = ev.clientY - startY
        if (!moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD_PX) return
        if (!moved) {
          moved = true
          ;(el as MovableArticle)._moved = true
          el.classList.add('dragging')
          el.style.transition = 'none'
        }
        const clamped = clampDragPos(ox, oy, dx, dy, fr.width, fr.height, nr.width, nr.height)
        nx = clamped.nx
        ny = clamped.ny
        el.style.left = nx + 'px'
        el.style.top = ny + 'px'
        cbRef.current.preview?.hide()
      }
      const up = () => {
        detachDocument = null
        document.removeEventListener('pointermove', mm)
        document.removeEventListener('pointerup', up)
        if (moved) {
          el.classList.remove('dragging')
          el.style.transition = ''
          el.classList.add('settle')
          window.setTimeout(() => el.classList.remove('settle'), SETTLE_MS)
          window.setTimeout(() => { (el as MovableArticle)._moved = false }, MOVED_CLEAR_MS)
          const pos = dragPxToLayoutPos(nx, ny, fr.width, fr.height)
          if (pos) cbRef.current.onSaveNodePosition?.(id, projectId, pos.nx, pos.ny)
        }
      }
      detachDocument = () => {
        document.removeEventListener('pointermove', mm)
        document.removeEventListener('pointerup', up)
      }
      document.addEventListener('pointermove', mm)
      document.addEventListener('pointerup', up)
    }
    el.addEventListener('pointerdown', onNodeDown)
    return () => {
      el.removeEventListener('pointerdown', onNodeDown)
      detachDocument?.()
    }
  }, [n.id, projectId])

  // 长按层 = armLongPress（L2045-2061）按函数语义接线（SSOT 死代码 → PROP-008，CP4 裁定②a）：
  // 监听只绑一次（_lpBound 守卫照搬，绑定随元素存亡、卸载不摘——SSOT 原样）；仅 compact；
  // .node-more/.menu 目标忽略；450ms → onBubbleRequest（气泡本体第 8 期，回调占位，与 compact
  // dblclick 汇同一回调）；移动 >8px（严格大于）或抬起取消。发射时读 data-node/data-proj
  // （SSOT nodeById(el.getAttribute('data-node')) 同款取法，不闭包捕获 props）。
  useEffect(() => {
    const el = rootRef.current as (HTMLElement & { _lpBound?: boolean }) | null
    if (!el || el._lpBound) return
    el._lpBound = true
    let clearActive: (() => void) | null = null
    const onDown = (e: PointerEvent) => {
      if (!isCompact()) return
      const t = e.target as Element | null
      if (t?.closest('.node-more') || t?.closest('.menu')) return
      const sx = e.clientX
      const sy = e.clientY
      let timerId: number | null = null
      const clear = () => {
        if (timerId !== null) clearTimeout(timerId)
        document.removeEventListener('pointermove', cancel)
        document.removeEventListener('pointerup', up)
        clearActive = null
      }
      const cancel = (ev: PointerEvent) => {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > LONG_PRESS_CANCEL_PX) clear()
      }
      const up = () => clear()
      timerId = window.setTimeout(() => {
        timerId = null
        const nodeId = el.getAttribute('data-node')
        const projId = el.getAttribute('data-proj')
        if (nodeId && projId) cbRef.current.onBubbleRequest?.(nodeId, projId)
      }, LONG_PRESS_MS)
      clearActive = () => {
        if (timerId !== null) clearTimeout(timerId)
        document.removeEventListener('pointermove', cancel)
        document.removeEventListener('pointerup', up)
      }
      document.addEventListener('pointermove', cancel)
      document.addEventListener('pointerup', up)
    }
    el.addEventListener('pointerdown', onDown)
    return () => {
      clearActive?.() // 挂起的按压随卸载取消；pointerdown 监听不摘（SSOT 只绑一次、随元素存亡）
    }
  }, [])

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
