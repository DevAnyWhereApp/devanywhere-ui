// src/m3x/shell/World.tsx —— <div id="world"> 与全部星座（SSOT renderWorld L1979-2011 的产出）。
// 档位差异（medium 轨道视图隐藏世界、compact 星座图鉴改排）全部由 data-size 上的 CSS 承担，
// DOM 与档位无关，所以 level 只进类型签名（任务 4/5 的层级交互才用到它）。
import { Constellation } from '@/m3x/shell/Constellation'
import { ConstRail } from '@/m3x/shell/ConstRail'
import type { ZoomLevel } from '@/m3x/shell/CanvasRoot'
import type { NodeMenuAction } from '@/m3x/shell/Node'
import type { ConstellationVM } from '@/m3x/viewmodels'

export type WorldProps = {
  constellations: ConstellationVM[]
  level?: ZoomLevel
  /** 装饰随机源；缺省 Math.random（固定装置逐次对齐 SSOT），产品运行时传 seededRandom。 */
  rng?: () => number
  onOpenProject?: (projectId: string) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
}

export function World({ constellations, level, rng, onOpenProject, onOpenNode, onNodeMenuAction, onBubbleRequest }: WorldProps) {
  void level
  return (
    <div id="world">
      {/* 星座轨道条（412 专项 IIFE 的 buildRail）是 #world 的首位子元素（SSOT L2941） */}
      <ConstRail constellations={constellations} />
      {constellations.map((vm) => (
        <Constellation
          key={vm.id}
          vm={vm}
          rng={rng}
          onOpenProject={onOpenProject}
          onOpenNode={onOpenNode}
          onNodeMenuAction={onNodeMenuAction}
          onBubbleRequest={onBubbleRequest}
        />
      ))}
    </div>
  )
}
