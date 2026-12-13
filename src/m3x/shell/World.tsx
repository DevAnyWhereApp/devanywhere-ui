// src/m3x/shell/World.tsx —— <div id="world"> 与全部星座（SSOT renderWorld L1979-2011 的产出），
// 外加 FAB Menu（补充说明 §1.5 裁定 5：「World 挂 .cv-fab.anchor …」）。FAB 在 SSOT 里是 #l2 的
// 静态 DOM（L1128-1135，#world 的兄弟），所以经 fragment 挂在 #world 之外——l2.world 对账（root
// '#world'）与世界渲染单测的 renderWorld 模板契约都保持原样，产品入口里它的落点与 SSOT 相同
// （#l2 的文档流尾部，absolute 定位）。档位差异（medium 轨道视图隐藏世界、compact 星座图鉴改排）
// 全部由 data-size 上的 CSS 承担，DOM 与档位无关，所以 level 只进类型签名。
import { useMemo, useRef } from 'react'

import { FabMenu, type FabAction } from '@/m3x/shell/FabMenu'
import { EmptyCanvas } from '@/m3x/shell/EmptyStates'
import { Constellation } from '@/m3x/shell/Constellation'
import type { SaveNodePosition } from '@/m3x/shell/nodeDrag'
import { ConstRail } from '@/m3x/shell/ConstRail'
import { OrbitView } from '@/m3x/shell/OrbitView'
import { PreviewRing, type PreviewRingController } from '@/m3x/shell/PreviewRing'
import type { ZoomLevel } from '@/m3x/shell/CanvasRoot'
import type { NodeMenuAction } from '@/m3x/shell/Node'
import type { ConstellationVM, ToolSubTruth } from '@/m3x/viewmodels'

export type WorldProps = {
  constellations: ConstellationVM[]
  level?: ZoomLevel
  /** 装饰随机源；缺省 Math.random（固定装置逐次对齐 SSOT），产品运行时传 seededRandom。 */
  rng?: () => number
  onOpenProject?: (projectId: string, originEl?: Element | null) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  /** 轨道视图的工具节点 click（任务 4.1）；产品入口接 nav.openTool。 */
  onOpenTool?: (toolId: string, projectId: string) => void
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** 拖动落盘（任务 4.3）：透传 Constellation → Node；产品入口包装 canvas.onNodeMoved + layoutVersion bump。 */
  onSaveNodePosition?: SaveNodePosition
  /** FAB Menu 的三动作（session/project/terminal），第 3 期任务 5 起接线（App 传真实动作）。 */
  onFabAction?: (k: FabAction) => void
  /** C24 空态（第 3 期任务 8）：0 项目时画布上的空星座卡。新建项目向导（7.6 openWizard）与
      添加现有工作区（向导第一步预选，C24 预裁）已接真。 */
  onNewProject?: () => void
  onAddWorkspace?: () => void
  /** C18 任务 8a：已星标项目的 id 集合（星座头 const-star 的 aria-pressed / data-starred），
      与项目菜单三动作（App：toggleStarProjectPure / 重命名占位 / api 归档项目）。 */
  starredProjectIds?: ReadonlySet<string>
  onToggleProjectStar?: (projectId: string) => void
  onRenameProject?: (projectId: string) => void
  onArchiveProject?: (projectId: string) => void
  /** R-13① 残留收口（三车道并后小项 2026-12-14）：orb-tool title 的播种真值（按项目 id），
      透传 OrbitView——固定装置 / 单测喂设计稿字面还原数据；缺省 = 产品态每项目自取真值。 */
  toolSubTruthByProject?: Record<string, ToolSubTruth>
}

export function World({ constellations, level, rng, onOpenProject, onOpenNode, onOpenTool, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition, onFabAction, onNewProject, onAddWorkspace, starredProjectIds, onToggleProjectStar, onRenameProject, onArchiveProject, toolSubTruthByProject }: WorldProps) {
  void level
  // 预览环控制器（第 4 期任务 4.2）：World 内部闭环，不出 World——方法经 ref 委托到 PreviewRing
  // 的 imperative handle，对象身份跨渲染稳定（Constellation/Node 的监听器闭包不重挂）。
  const previewHandleRef = useRef<PreviewRingController | null>(null)
  const preview = useMemo<PreviewRingController>(() => ({
    show: (el, nodeId) => previewHandleRef.current?.show(el, nodeId),
    hideSoon: () => previewHandleRef.current?.hideSoon(),
    hide: () => previewHandleRef.current?.hide(),
  }), [])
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
            preview={preview}
            starred={starredProjectIds?.has(vm.id) ?? false}
            onOpenProject={onOpenProject}
            onOpenNode={onOpenNode}
            onRenameRequest={onRenameRequest}
            onNodeMenuAction={onNodeMenuAction}
            onBubbleRequest={onBubbleRequest}
            onSaveNodePosition={onSaveNodePosition}
            onToggleProjectStar={onToggleProjectStar}
            onRenameProject={onRenameProject}
            onArchiveProject={onArchiveProject}
          />
        ))}
        {/* C24 空态（sup-01 L1434-1442）：#world 的末位（设计稿里 sup-empty-canvas 在星座之后）。
            0 项目时才有；显示与否由 #canvas[data-sup="c24-l2"] 的切片规则决定（supState.ts）。 */}
        {constellations.length === 0 && (
          <EmptyCanvas onNewProject={onNewProject} onAddWorkspace={onAddWorkspace} />
        )}
      </div>
      {/* Medium 档轨道视图（SSOT renderOrbit L2103-2132 / orbitDetail L2133-2145 / 轨道拖动
          L2146-2150，第 4 期任务 4.1 的内容化）：#orbit 只在 medium 显示（s03 切片
          `#canvas[data-size="medium"] #orbit{display:flex}`，同时 #world 让位隐藏）。任务 8 立的
          静态骨架随本任务换成 OrbitView——容器 id 与空态文案迁入组件，DOM 契约不变。 */}
      <OrbitView constellations={constellations} onOpenNode={onOpenNode} onOpenTool={onOpenTool} toolSubTruthByProject={toolSubTruthByProject} />
      {/* SSOT L1128-1135：.cv-fab.anchor 是 #world 的兄弟（#l2 尾部）；动作已接线（App 的 onFabAction） */}
      <FabMenu anchor="cv" onAction={onFabAction} />
      {/* SSOT L1138：#previewRing 在 #l2 尾部、.cv-fab.anchor 之后（第 4 期任务 4.2 的内容化）。
          控制器经 ref 组装内部闭环（见上），两钮回调走 World 既有的 onOpenNode/onOpenProject。 */}
      <PreviewRing ref={previewHandleRef} projects={constellations} onOpenNode={onOpenNode} onOpenProject={onOpenProject} />
    </>
  )
}
