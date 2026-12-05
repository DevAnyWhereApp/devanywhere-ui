// src/m3x/chat/CostDialog.tsx —— /cost 对话框（任务 5.8，裁定②：chat 自带对话框，落
// src/m3x/chat/，不进 src/m3x/overlays/——该目录归第 2/7 期）。SSOT design-X1-refine-412.html
// L1715–1726 逐字契约：#dlgCost = .dialog-layer > .dlg-scrim(data-dlg-close) + .dlg
// [role=dialog][aria-modal][aria-label=会话用量]，h3「/cost · 本会话用量」，.dlg-body 五行
// set-row（margin-top/display/flex-direction/gap 的内联是静态标记原样 = 契约内联），.dlg-actions
// 一枚 btn-filled sm 的关闭钮（data-dlg-close）。五行值是 SSOT 的演示样例（作为缺省 props），
// 产品接线（tokenChip / 斜杠 /cost → showCostModal 的开关语义）传真实用量。
// open 由 React 状态持有（Esc 链第④条经 onDialogClose 走状态关闭——第 3 期裁定：摘类会失配
// 复活）；焦点陷阱随第 7 期对话框体系统一接管（裁定②，跨期登记）。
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

type CostDialogProps = {
  /** .dialog-layer 的 id（SSOT 契约 = dlgCost）。 */
  id?: string
  /** 开合由 React 状态持有（Esc ④ 走 onDialogClose 的状态回调）。 */
  open?: boolean
  /** 状态关闭回调（scrim 与关闭钮的 data-dlg-close 语义）。 */
  onClose?: () => void
  /** 五行 set-row；缺省 SSOT 演示值。 */
  rows?: ReadonlyArray<CostRow>
}

export function CostDialog({ id = 'dlgCost', open, onClose, rows = DEMO_COST_ROWS }: CostDialogProps) {
  return (
    <div className={`dialog-layer${open ? ' open' : ''}`} id={id}>
      <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
      <div className="dlg" role="dialog" aria-modal="true" aria-label="会话用量">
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
          <Btn variant="filled" size="sm" data-dlg-close="" onClick={onClose}>关闭</Btn>
        </div>
      </div>
    </div>
  )
}
