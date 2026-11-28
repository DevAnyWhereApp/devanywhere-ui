// src/m3x/shell/Node.tsx —— 会话节点 = SSOT nodeHTML（L1922-1937）套在外层 article（L1988）里，
// 加微漂动画的内联 duration/delay（L1992-1994，RM 时不写）。
// 本任务是纯展示：事件语义（bindNode L1938-1966：click/dblclick/.node-more 开合/data-nact 分发）
// 任务 5 接线，回调 prop 先占位；DOM 契约逐字符照抄 SSOT。
import { Fragment, type CSSProperties } from 'react'

import { prefersReducedMotion } from '@/m3x/motion/reducedMotion'
import { Icon } from '@/m3x/ui/Icon'
import { acc, type NodeVM } from '@/m3x/viewmodels'

/** 节点菜单的四动作（SSOT data-nact，任务 5 分发）。 */
export type NodeMenuAction = 'open' | 'rename' | 'bubble' | 'delete'

export type NodeProps = {
  node: NodeVM
  projectId: string
  /** 星座名，进节点 title（SSOT：n.t+'（'+p.name+'）'）。 */
  projectName: string
  /** 装饰随机源（微漂 [duration, delay] 各一次）；缺省 Math.random（固定装置逐次对齐 SSOT）。 */
  rng?: () => number
  onOpenNode?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
}

// L1928：title 运行中 / 需注意 / 空闲
const ST_TITLE: Record<NodeVM['st'], string> = { run: '运行中', attn: '需注意', idle: '空闲' }

const MENU_ITEMS: ReadonlyArray<{ nact: NodeMenuAction; icon: string; label: string; danger?: boolean }> = [
  { nact: 'open', icon: 'i-maximize', label: '打开节点' },
  { nact: 'rename', icon: 'i-edit', label: '重命名' },
  { nact: 'bubble', icon: 'i-bubble', label: '拖出为气泡' },
  { nact: 'delete', icon: 'i-delete', label: '删除…', danger: true },
]

export function Node({ node: n, projectId, projectName, rng = Math.random, onOpenNode, onNodeMenuAction, onBubbleRequest }: NodeProps) {
  // 任务 5 接线的事件层；本期先让 prop 存在（不接线 = 零行为，DOM 与 SSOT 的静态态一致）
  void onOpenNode
  void onNodeMenuAction
  void onBubbleRequest

  const drift: CSSProperties = prefersReducedMotion()
    ? {}
    : {
        // SSOT L1992-1994：先 duration 后 delay，各取一次随机
        animationDuration: `${(7.5 + rng() * 5).toFixed(1)}s`,
        animationDelay: `${(-rng() * 8).toFixed(1)}s`,
      }

  return (
    <article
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
      <button className="node-more" aria-label="节点菜单" aria-expanded="false">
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
