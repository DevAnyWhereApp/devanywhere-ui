// src/m3x/tools/board/IssueDialog.tsx —— #dlgIssue 最小对话框（X1-412 第 6 期任务 5）。
// markup = SSOT design-X1-refine-412.html L1702-1712 逐字（.dialog-layer#dlgIssue > .dlg-scrim +
// .dlg[role=dialog]：gh-num/statuschip/lpill 字段行（#dlgIssueNum/#dlgIssueState/#dlgIssueLabel）+
// #dlgIssueTitle + .dlg-body + 「评论 · 2」两条 .set-row + .dlg-actions 关闭钮）。三字段回填
// （L2704-2706）由 BoardSurface 经 props 传入完成；开/关 = open prop（.dialog-layer.open 切换，
// CSS 在 s15 切片）+ Esc / 遮罩 / 关闭钮三通道——React 状态持有的层，Esc 必须经状态关闭
// （第 3 期任务 7 I1 裁定同款）。焦点陷阱与滚动锁不在本期范围（第 7 期 7.1 判据）。
//
// 落位裁定（batch5 简报，控制者）：跨车道撞车消解——p7 任务 3 同样建 IssueDialog 并登记 ov.issue；
// 本批把最小自洽实现落在车道内 src/m3x/tools/board/（**不进 src/m3x/overlays/**，该目录归 p7），
// ov.issue 由本批在 states.ts 单注册（无双登记）。p7 的 7.1/7.3 通用对话框体系进来后并轨：
// 届时由集成者迁 overlays/ 接 useDialogs，本文件废弃（见报告与台账注记）。
import { useEffect } from 'react'

export type IssueDialogProps = {
  /** #dlgIssueNum 文本（SSOT 行为 = data-num 原值，不带 #）。 */
  num: string
  /** #dlgIssueState 的 statuschip 文本。 */
  state: string
  /** #dlgIssueLabel 的 lpill 文本。 */
  label: string
  /** #dlgIssueTitle 文本。 */
  title: string
  /** .dialog-layer.open 开关（缺省收起）。 */
  open?: boolean
  onClose: () => void
}

export function IssueDialog({ num, state, label, title, open, onClose }: IssueDialogProps): JSX.Element {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <div className={open ? 'dialog-layer open' : 'dialog-layer'} id="dlgIssue">
      <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
      <div className="dlg" role="dialog" aria-modal="true" aria-label="Issue 详情" style={{ width: 'min(600px,100%)', maxHeight: 'min(640px,90%)', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span className="gh-num" style={{ fontSize: '13px' }} id="dlgIssueNum">{num}</span>
          <span className="statuschip ok" id="dlgIssueState">{state}</span>
          <span className="lpill" id="dlgIssueLabel">{label}</span>
        </div>
        <h3 style={{ marginTop: '8px' }} id="dlgIssueTitle">{title}</h3>
        <div className="dlg-body" style={{ marginTop: '6px' }}>
          长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。
          <br />
          验收：长会话滚动稳定 60fps。
        </div>
        <div className="set-sec">评论 · 2</div>
        <div className="set-row">
          <span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span>
          <span className="rt"><span className="rn">bai</span><span className="rs">先用 IntersectionObserver 兜底，再看虚拟化收益。</span></span>
        </div>
        <div className="set-row">
          <span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span>
          <span className="rt"><span className="rn">lin</span><span className="rs">回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。</span></span>
        </div>
        <div className="dlg-actions">
          <button className="btn btn-text" data-dlg-close="" onClick={onClose}>关闭</button>
          {/* data-demo = SSOT 演示桩（DEV-007）：真实「在 GitHub 查看」随 7.1 对话框体系并轨接。 */}
          <button className="btn btn-outlined sm" data-demo="">在 GitHub 查看</button>
        </div>
      </div>
    </div>
  )
}
