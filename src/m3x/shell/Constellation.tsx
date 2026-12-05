// src/m3x/shell/Constellation.tsx —— 星座 = 项目（SSOT renderWorld L1981-1987 的 per-project 段）：
// section.constellation 定位 4 值 + --ca，const-head（const-label 按钮 + const-halo），const-field 里铺节点。
// C18 任务 8a（sup-01 c18-l1，CP2 批准的补稿）：星座头在 const-label 与 const-halo 之间多
// const-star（星标项目，hover 显隐样式来自补稿切片 s22-sup.css 的既有规则）与 const-menu-anchor
// （const-more + data-constmenu 项目菜单：重命名项目 / 取消星标|星标项目 / 归档项目）两元素——
// DOM 与静态中文逐字取 sup-01 的星座头标记；星标态由 starred prop 驱动（aria-pressed / data-starred）。
// 菜单开合走 React 状态（.menu.open + aria-expanded 同步，Node 菜单「始终一致」的同款纪律），
// 菜单项用 JSX onClick 派发（不带 data 属性——sup-01 的项目菜单项本身没有 data-* 标记）。
import { useEffect, useRef, useState, type CSSProperties } from 'react'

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
  /** C18 任务 8a：项目是否已星标（产品入口由 App 从数据层 Project.isStarred 派生；缺省未星标）。 */
  starred?: boolean
  onOpenProject?: (projectId: string, originEl?: Element | null) => void
  onOpenNode?: (nodeId: string, projectId: string) => void
  onRenameRequest?: (nodeId: string, projectId: string) => void
  onNodeMenuAction?: (action: NodeMenuAction, nodeId: string, projectId: string) => void
  onBubbleRequest?: (nodeId: string, projectId: string) => void
  /** 拖动落盘（任务 4.3）：透传给 Node 的 pointer 层（App 包装 canvas.onNodeMoved + layoutVersion）。 */
  onSaveNodePosition?: SaveNodePosition
  /** C18 任务 8a 项目菜单三动作（sup-01 c18-l1：重命名项目 / 取消星标 / 归档项目）。 */
  onToggleProjectStar?: (projectId: string) => void
  onRenameProject?: (projectId: string) => void
  onArchiveProject?: (projectId: string) => void
}

export function Constellation({ vm, rng, preview, starred, onOpenProject, onOpenNode, onRenameRequest, onNodeMenuAction, onBubbleRequest, onSaveNodePosition, onToggleProjectStar, onRenameProject, onArchiveProject }: ConstellationProps) {
  // 项目菜单开合（React 状态）：点 const-more 切换；点菜单项动作后关闭；点锚外关闭（document 级
  // pointerdown 监听只在开着的窗口挂，与 FAB 的外点全关同口径）。
  const [menuOpen, setMenuOpen] = useState(false)
  const anchorRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!menuOpen) return
    const onDocPointerDown = (e: PointerEvent) => {
      if (anchorRef.current?.contains(e.target as Node)) return
      setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDocPointerDown)
    return () => document.removeEventListener('pointerdown', onDocPointerDown)
  }, [menuOpen])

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
        {/* C18 星标（sup-01 L1407/L1416/L1425：starred 带 data-starred + aria-pressed="true"）。
            点击切换星标；hover 显隐与 warn 态样式来自 s22-sup.css 的既有规则（组件零样式）。 */}
        <button
          className={starred ? 'const-star on' : 'const-star'}
          data-starred={starred ? '' : undefined}
          aria-pressed={Boolean(starred)}
          aria-label="星标项目"
          title="星标项目"
          onClick={(e) => {
            e.stopPropagation()
            onToggleProjectStar?.(vm.id)
          }}
        >
          <Icon id="i-star" size={16} />
        </button>
        {/* C18 项目菜单（sup-01 L1408-1414：.const-menu-anchor > .const-more + [data-constmenu] 菜单，
            style="top:36px;min-width:190px" 逐字；菜单项不带 data-*，与补稿一致）。 */}
        <div className="const-menu-anchor" ref={anchorRef}>
          <button
            className="const-more"
            aria-label="项目菜单"
            aria-expanded={menuOpen}
            title="项目菜单"
            onClick={(e) => {
              e.stopPropagation()
              setMenuOpen((prev) => !prev)
            }}
          >
            <Icon id="i-vdots" size={16} />
          </button>
          <div className={menuOpen ? 'menu right open' : 'menu right'} data-constmenu="" style={{ top: '36px', minWidth: '190px' }}>
            <button className="mi" onClick={() => { setMenuOpen(false); onRenameProject?.(vm.id) }}>
              <Icon id="i-edit" />
              <span className="mi-t">重命名项目</span>
            </button>
            <button className="mi" onClick={() => { setMenuOpen(false); onToggleProjectStar?.(vm.id) }}>
              <Icon id="i-star" />
              <span className="mi-t">{starred ? '取消星标' : '星标项目'}</span>
            </button>
            <div className="menu-sep" />
            <button className="mi" onClick={() => { setMenuOpen(false); onArchiveProject?.(vm.id) }}>
              <Icon id="i-archive" />
              <span className="mi-t">归档项目</span>
            </button>
          </div>
        </div>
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
