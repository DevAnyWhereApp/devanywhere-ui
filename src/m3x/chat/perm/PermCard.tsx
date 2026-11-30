// src/m3x/chat/perm/PermCard.tsx —— 权限横幅（任务 5.4）。SSOT design-X1-refine-412.html
// L1263–1273 的 #permPending DOM 契约：.permcard（perm-head：perm-ic + 包裹 span（perm-t/perm-d
// + rulechip）+ perm-x[data-perm-toggle][aria-expanded]）+ .perm-input#permInput（工具输入 JSON）
// + .perm-actions（data-perm 三钮：deny/once/remember）。展开是 SSOT L2524–2527 的 class-即-状态
// （permcard.open 翻 perm-input 显隐与 perm-x 图标，Esc 纪律：classList 即状态的层维持 DOM 检测，
// ToolCard/MsgAi 同款）；pop 是 showPerm（L2505）进场的 popin 动画 class，由 props 声明。
// 文案逐字取自 SSOT（按钮 Deny / Allow once / Allow & remember）；决策语义对齐
// PermissionRequestsBanner 的三动作（deny=拒绝、once=允许一次、remember=允许并记住），
// 通过 onDecide 回调交接线层（任务 9）——组件不发 snack（snackbar 一律 console.info + 回调 prop）。
import type { ReactNode } from 'react'

import { Icon } from '@/m3x/ui/Icon'

export type PermDecision = 'deny' | 'once' | 'remember'

type PermCardProps = {
  /** .perm-t 标题（SSOT 演示：Bash 命令请求权限）。 */
  title: string
  /** .perm-d 的正文（rulechip 之前）；缺省不渲染正文文本节点。 */
  description?: string
  /** .rulechip 的完整文案（含「规则：」前缀）；缺省不渲染规则 chip。 */
  rule?: string
  /** .perm-input#permInput 的工具输入文本（JSON 逐字；展开后可见）。 */
  input?: string
  /** 卡是否呈现（SSOT 静息 display:none → showPerm 后 display:block，内联样式进 W1 骨架）。 */
  visible?: boolean
  /** showPerm（SSOT L2505）的进场动画 class（.permcard.pop）。 */
  pop?: boolean
  /** 三动作回调（data-perm 的 k；接线层决定后续：关卡 / snack / 演示回合）。 */
  onDecide?: (decision: PermDecision) => void
}

// SSOT L2524–2527 同款：data-perm-toggle 点按开合 .open 并同步 aria-expanded。
const toggleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
  const card = event.currentTarget.closest('.permcard')
  if (!card) return
  const open = card.classList.toggle('open')
  event.currentTarget.setAttribute('aria-expanded', String(open))
}

const ACTIONS: ReadonlyArray<{ kind: PermDecision; label: ReactNode; className: string }> = [
  { kind: 'deny', label: 'Deny', className: 'btn btn-text' },
  { kind: 'once', label: 'Allow once', className: 'btn btn-outlined sm' },
  { kind: 'remember', label: 'Allow & remember', className: 'btn btn-filled sm' },
]

export function PermCard({ title, description, rule, input, visible = false, pop = false, onDecide }: PermCardProps) {
  const cardClass = pop ? 'permcard pop' : 'permcard'
  return (
    <div className={cardClass} id="permPending" style={{ display: visible ? 'block' : 'none' }}>
      <div className="perm-head">
        <span className="perm-ic"><Icon id="i-shield-alert" /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="perm-t">{title}</span>
          <span className="perm-d">
            {/* SSOT L1266 的文本节点带尾随空格（「npm run bench -- --save 」+ rulechip），
                单一模板串保住单一 text node（逐字 + 序列化两口径都要） */}
            {rule !== undefined ? `${description ?? ''} ` : (description ?? '')}
            {rule !== undefined && <span className="rulechip">{rule}</span>}
          </span>
        </span>
        <button className="perm-x" data-perm-toggle="" aria-expanded="false" onClick={toggleOpen}>
          查看工具输入<Icon id="i-down" size={16} />
        </button>
      </div>
      <div className="perm-input" id="permInput">{input}</div>
      <div className="perm-actions">
        {ACTIONS.map(({ kind, label, className }) => (
          <button key={kind} className={className} data-perm={kind} onClick={() => onDecide?.(kind)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
