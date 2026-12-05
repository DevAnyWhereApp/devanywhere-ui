// src/m3x/chat/CostDialog.tsx —— /cost 对话框（任务 5.8，裁定②：chat 自带对话框，落
// src/m3x/chat/，不进 src/m3x/overlays/——该目录归第 2/7 期）。SSOT design-X1-refine-412.html
// L1715–1726 逐字契约：#dlgCost = .dialog-layer > .dlg-scrim(data-dlg-close) + .dlg
// [role=dialog][aria-modal][aria-label=会话用量]，h3「/cost · 本会话用量」，.dlg-body 五行
// set-row（margin-top/display/flex-direction/gap 的内联是静态标记原样 = 契约内联），.dlg-actions
// 一枚 btn-filled sm 的关闭钮（data-dlg-close）。五行值是 SSOT 的演示样例（作为缺省 props），
// 产品接线（tokenChip / 斜杠 /cost → showCostModal 的开关语义）传真实用量。
// 集成收口批（CP5 议程⑨）：外壳从裸 .dialog-layer div 迁 DialogLayer（第 7 期任务 1 的通用容器）
// ——焦点陷阱 / Esc（document capture 先拦并 stopPropagation，键盘链④收不到）/ 滚动锁 / 关闭
// 还焦由 DialogLayer 承担（第 5 期计划 L400 裁定②的跨期登记在此兑现）；关闭通道统一走容器
// onClose（scrim 与 [data-dlg-close] 经容器 onClick 按 closest 命中，scrim/关闭钮不再自带
// onClick——一次点击只关一次）；open=false 不渲染 DOM（React 状态持有的层，摘类会失配复活）。
// props API 不变（id? / open? / onClose? / rows?），.dlg 子树（h3、.dlg-body 契约内联、五行
// set-row、关闭钮）一字不改——ov.cost 的 DOM 逐字符不变（DOM 不变证据见收口批报告）。
import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { Btn } from '@/m3x/ui/Btn'

export type CostRow = {
  /** set-row 左列的 .rn 标签。 */
  label: string
  /** set-row 右列的 .mono 值。 */
  value: string
  /** 费用行的强调形态（SSOT 末行 b.mono 的内联 color:var(--primary)）。 */
  highlight?: boolean
}

// SSOT L1719–1723 的五行演示值逐字；产品接线传真实值（键位同形）。
const DEMO_COST_ROWS: ReadonlyArray<CostRow> = [
  { label: '输入 tokens', value: '8,214' },
  { label: '输出 tokens', value: '4,187' },
  { label: '缓存命中', value: '61%' },
  { label: '上下文窗口', value: '160k（VITE_CONTEXT_WINDOW 默认）' },
  { label: '费用合计', value: '$0.08', highlight: true },
]

const noop = (): void => {}

type CostDialogProps = {
  /** .dialog-layer 的 id（SSOT 契约 = dlgCost）。 */
  id?: string
  /** 开合由 React 状态持有（App = useDialogs 的 'cost' 类；DialogLayer open=false 不渲染 DOM）。 */
  open?: boolean
  /** 状态关闭回调（scrim / 关闭钮 / Esc 三通道统一走它；缺省 noop——固定装置 CostState 直出开态）。 */
  onClose?: () => void
  /** 五行 set-row；缺省 SSOT 演示值。 */
  rows?: ReadonlyArray<CostRow>
}

export function CostDialog({ id = 'dlgCost', open, onClose, rows = DEMO_COST_ROWS }: CostDialogProps) {
  return (
    <DialogLayer id={id} open={!!open} ariaLabel="会话用量" onClose={onClose ?? noop}>
      <h3>/cost · 本会话用量</h3>
      <div className="dlg-body" style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {rows.map(({ label, value, highlight }) => (
          <div className="set-row" key={label}>
            <span className="rt"><span className="rn">{label}</span></span>
            <b className="mono" style={highlight ? { color: 'var(--primary)' } : undefined}>{value}</b>
          </div>
        ))}
      </div>
      <div className="dlg-actions">
        <Btn variant="filled" size="sm" data-dlg-close="">关闭</Btn>
      </div>
    </DialogLayer>
  )
}
