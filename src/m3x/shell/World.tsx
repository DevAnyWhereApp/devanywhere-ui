// src/m3x/shell/World.tsx —— <div id="world"> 与全部星座（SSOT renderWorld L1979-2011 的产出），
// 外加 FAB Menu（补充说明 §1.5 裁定 5：「World 挂 .cv-fab.anchor …」）。FAB 在 SSOT 里是 #l2 的
// 静态 DOM（L1128-1135，#world 的兄弟），所以经 fragment 挂在 #world 之外——l2.world 对账（root
// '#world'）与世界渲染单测的 renderWorld 模板契约都保持原样，产品入口里它的落点与 SSOT 相同
// （#l2 的文档流尾部，absolute 定位）。档位差异（medium 轨道视图隐藏世界、compact 星座图鉴改排）
// 全部由 data-size 上的 CSS 承担，DOM 与档位无关，所以 level 只进类型签名。
import { FabMenu, type FabAction } from '@/m3x/shell/FabMenu'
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
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** FAB Menu 的三动作（session/project/terminal），任务 5 接线。 */
  onFabAction?: (k: FabAction) => void
}

export function World({ constellations, level, rng, onOpenProject, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onFabAction }: WorldProps) {
  void level
  return (
    <>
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
            onRenameRequest={onRenameRequest}
            onNodeMenuAction={onNodeMenuAction}
            onBubbleRequest={onBubbleRequest}
          />
        ))}
      </div>
      {/* SSOT L1128-1135：.cv-fab.anchor 是 #world 的兄弟（#l2 尾部）；动作随任务 5 接线 */}
      <FabMenu anchor="cv" onAction={onFabAction} />
    </>
  )
}
