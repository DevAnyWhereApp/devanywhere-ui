// src/m3x/shell/Constellation.tsx —— 星座 = 项目（SSOT renderWorld L1981-1987 的 per-project 段）：
// section.constellation 定位 4 值 + --ca，const-head（const-label 按钮 + const-halo），const-field 里铺节点。
import type { CSSProperties } from 'react'

import { Node, type NodeMenuAction } from '@/m3x/shell/Node'
import type { SaveNodePosition } from '@/m3x/shell/nodeDrag'
import type { PreviewRingController } from '@/m3x/shell/PreviewRing'
import { Icon } from '@/m3x/ui/Icon'
import { acc, type ConstellationVM } from '@/m3x/viewmodels'

export type ConstellationProps = {
  vm: ConstellationVM
  rng?: () => number
  /** Expanded 预览环控制器（第 4 期任务 4.2；World 内部闭环，不出 World），透传给 Node 的 hover 层。 */
  preview?: PreviewRingController
  onOpenProject?: (projectId: string, originEl?: Element | null) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** 拖动落盘（任务 4.3）：透传给 Node 的 pointer 层（App 包装 canvas.onNodeMoved + layoutVersion）。 */
  onSaveNodePosition?: SaveNodePosition
}

export function Constellation({ vm, rng, preview, onOpenProject, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition }: ConstellationProps) {
  return (
    <section
      className="constellation"
      data-proj={vm.id}
      style={{ left: `${vm.x}%`, top: `${vm.y}%`, width: `${vm.w}%`, height: `${vm.h}%`, '--ca': acc(vm.accent) } as CSSProperties}
      // SSOT L2004-2010：星座空白处双击 → openProject(p)（无 originEl，走 50/40 缺省）；
      // 点在节点上不触发（节点的单击已被 openNode 用）。
      onDoubleClick={(e) => {
        if ((e.target as Element).closest('.node')) return
        onOpenProject?.(vm.id)
      }}
    >
      <header className="const-head">
        {/* SSOT L1997-2003：const-label 单击 → openProject(p, b.closest('.constellation'))，
            originEl 取星座本体 → zoomShow 从星座位置起手。任务 8 接线（此前 onOpenProject 空转，
            产品壳里 L1 鼠标不可达——审计发现）。 */}
        <button
          className="const-label"
          data-open-proj={vm.id}
          title={vm.name}
          onClick={(e) => onOpenProject?.(vm.id, e.currentTarget.closest('.constellation'))}
        >
          <Icon id="i-folder-open" />
          {/* SSOT L1985（PROP-004 修订后）：项目名包进 .const-name，长名单行省略（truncate 由切片 CSS 承担） */}
          <span className="const-name">{vm.name}</span>
          <span className="const-n">{vm.sessions.length} 会话</span>
        </button>
        <span className="const-halo">星座</span>
      </header>
      <div className="const-field">
        {vm.sessions.map((n) => (
          <Node
            key={n.id}
            node={n}
            projectId={vm.id}
            projectName={vm.name}
            rng={rng}
            preview={preview}
            onOpenNode={onOpenNode}
            onRenameRequest={onRenameRequest}
            onNodeMenuAction={onNodeMenuAction}
            onBubbleRequest={onBubbleRequest}
            onSaveNodePosition={onSaveNodePosition}
          />
        ))}
      </div>
    </section>
  )
}
