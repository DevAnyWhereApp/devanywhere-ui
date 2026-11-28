// src/m3x/shell/Constellation.tsx —— 星座 = 项目（SSOT renderWorld L1981-1987 的 per-project 段）：
// section.constellation 定位 4 值 + --ca，const-head（const-label 按钮 + const-halo），const-field 里铺节点。
import type { CSSProperties } from 'react'

import { Node, type NodeMenuAction } from '@/m3x/shell/Node'
import { Icon } from '@/m3x/ui/Icon'
import { acc, type ConstellationVM } from '@/m3x/viewmodels'

export type ConstellationProps = {
  vm: ConstellationVM
  rng?: () => number
  onOpenProject?: (projectId: string) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
}

export function Constellation({ vm, rng, onOpenProject, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest }: ConstellationProps) {
  // const-label / 星座双击的打开动作任务 4 接线（openProject + zfocus）
  void onOpenProject
  return (
    <section
      className="constellation"
      data-proj={vm.id}
      style={{ left: `${vm.x}%`, top: `${vm.y}%`, width: `${vm.w}%`, height: `${vm.h}%`, '--ca': acc(vm.accent) } as CSSProperties}
    >
      <header className="const-head">
        <button className="const-label" data-open-proj={vm.id} title={vm.name}>
          <Icon id="i-folder-open" />
          {vm.name}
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
            onOpenNode={onOpenNode}
            onRenameRequest={onRenameRequest}
            onNodeMenuAction={onNodeMenuAction}
            onBubbleRequest={onBubbleRequest}
          />
        ))}
      </div>
    </section>
  )
}
