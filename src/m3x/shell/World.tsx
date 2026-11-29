// src/m3x/shell/World.tsx —— <div id="world"> 与全部星座（SSOT renderWorld L1979-2011 的产出），
// 外加 FAB Menu（补充说明 §1.5 裁定 5：「World 挂 .cv-fab.anchor …」）。FAB 在 SSOT 里是 #l2 的
// 静态 DOM（L1128-1135，#world 的兄弟），所以经 fragment 挂在 #world 之外——l2.world 对账（root
// '#world'）与世界渲染单测的 renderWorld 模板契约都保持原样，产品入口里它的落点与 SSOT 相同
// （#l2 的文档流尾部，absolute 定位）。档位差异（medium 轨道视图隐藏世界、compact 星座图鉴改排）
// 全部由 data-size 上的 CSS 承担，DOM 与档位无关，所以 level 只进类型签名。
import { FabMenu, type FabAction } from '@/m3x/shell/FabMenu'
import { EmptyCanvas } from '@/m3x/shell/EmptyStates'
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
  onOpenProject?: (projectId: string, originEl?: Element | null) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** FAB Menu 的三动作（session/project/terminal），任务 5 接线。 */
  onFabAction?: (k: FabAction) => void
  /** C24 空态（任务 8）：0 项目时画布上的空星座卡。新建项目向导与添加现有工作区随第 7 期，先到回调。 */
  onNewProject?: () => void
  onAddWorkspace?: () => void
}

export function World({ constellations, level, rng, onOpenProject, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onFabAction, onNewProject, onAddWorkspace }: WorldProps) {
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
        {/* C24 空态（sup-01 L1434-1442）：#world 的末位（设计稿里 sup-empty-canvas 在星座之后）。
            0 项目时才有；显示与否由 #canvas[data-sup="c24-l2"] 的切片规则决定（supState.ts）。 */}
        {constellations.length === 0 && (
          <EmptyCanvas onNewProject={onNewProject} onAddWorkspace={onAddWorkspace} />
        )}
      </div>
      {/* Medium 档轨道视图的静态容器（SSOT L1121-1127）：#orbit 只在 medium 显示（s03 切片
          `#canvas[data-size="medium"] #orbit{display:flex}`，同时 #world 让位隐藏）。c24-l2@medium
          的整画布对账暴露了这个缺口：此前产品在 medium 档什么都没有。任务 8 只立骨架——
          .orbit-proj 行（各项目的一维投影）与 orbit-detail 的预览内容都还没移植（0 项目时本来就
          空）；设计侧的演示行由 states.ts 的 interact 归一（与轨道条 chip 同款处理）。 */}
      <div id="orbit">
        <div className="orbit-track" id="orbitTrack">
          <div className="orbit-line" />
          <div className="orbit-row" id="orbitRow" />
        </div>
        <div className="orbit-detail empty" id="orbitDetail">轨道视图 = 空间画布的一维投影 · 点上方节点在此展开预览</div>
      </div>
      {/* SSOT L1128-1135：.cv-fab.anchor 是 #world 的兄弟（#l2 尾部）；动作随任务 5 接线 */}
      <FabMenu anchor="cv" onAction={onFabAction} />
    </>
  )
}
