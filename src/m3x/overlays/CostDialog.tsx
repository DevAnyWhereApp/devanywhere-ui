import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { Btn } from '@/m3x/ui/Btn'

/** /cost · 本会话用量的五行展示值（SSOT L1720–1724 逐行的显示串；格式化随数据源在第 5 期并轨时定）。 */
export type SessionUsage = {
  inputTokens: string
  outputTokens: string
  cacheHit: string
  contextWindow: string
  totalCost: string
}

type CostDialogProps = {
  open: boolean
  usage: SessionUsage
  onClose: () => void
}

// 第 7 期任务 3：/cost 会话用量对话框（SSOT L1715–1726 的 #dlgCost 逐元素转录，五行 set-row 逐字）。
// 触发源（composer 的 #tokenChip 与 data-cost 菜单项，SSOT L2553/L2557）接线归第 5 期 5.8
// （跨任务接线登记表行）——接线落地前产品入口无触发（固定装置可开）。
export function CostDialog({ open, usage, onClose }: CostDialogProps) {
  return (
    <DialogLayer id="dlgCost" open={open} ariaLabel="会话用量" onClose={onClose}>
      <h3>/cost · 本会话用量</h3>
      <div className="dlg-body" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="set-row"><span className="rt"><span className="rn">输入 tokens</span></span><b className="mono">{usage.inputTokens}</b></div>
        <div className="set-row"><span className="rt"><span className="rn">输出 tokens</span></span><b className="mono">{usage.outputTokens}</b></div>
        <div className="set-row"><span className="rt"><span className="rn">缓存命中</span></span><b className="mono">{usage.cacheHit}</b></div>
        <div className="set-row"><span className="rt"><span className="rn">上下文窗口</span></span><b className="mono">{usage.contextWindow}</b></div>
        <div className="set-row"><span className="rt"><span className="rn">费用合计</span></span><b className="mono" style={{ color: 'var(--primary)' }}>{usage.totalCost}</b></div>
      </div>
      <div className="dlg-actions">
        <Btn variant="filled" size="sm" data-dlg-close="">关闭</Btn>
      </div>
    </DialogLayer>
  )
}
