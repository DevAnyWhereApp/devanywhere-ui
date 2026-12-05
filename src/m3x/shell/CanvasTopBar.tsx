// L2 画布顶栏（SSOT D02）。DOM 逐元素复刻 SSOT L1107–1116；样式全部来自切片，这里不写任何样式。
export function CanvasTopBar({ onGearClick, onSearchClick }: { onGearClick?: () => void; onSearchClick?: () => void }) {
  return (
    <div className="cv-top" data-full-bleed="">
      <div className="cv-brand">
        <div className="cv-logo"><svg className="ic"><use href="#i-logo" /></svg></div>
        <div style={{ minWidth: 0 }}>
          <div className="cv-name">空间画布</div>
          <div className="cv-sub">会话与工具都是画布上的节点</div>
        </div>
      </div>
      <span className="cv-spacer" />
      {/* SSOT L1116：hint-chip 的 title 是完整长句（「缩放进入」「项目星座」），可见文本才是短句——
          第 1 期照计划模板抄成了短句（审计 P2-1 指正），现按 G-SSOT 对齐设计稿。 */}
      <span className="hint-chip" title="拖动节点重排 · 点击节点缩放进入 · 双击项目星座聚焦">拖动节点重排 · 点击节点进入 · 双击星座聚焦</span>
      {/* SSOT L2851：btnSearch → togglePalette(true)（第 7 期任务 7 接线：open 状态由 App 持有）。 */}
      <button className="searchpill" id="btnSearch" title="⌘K 空间搜索" onClick={onSearchClick}>
        <svg className="ic s18"><use href="#i-search" /></svg><span>空间搜索</span><span className="kbd">⌘K</span>
      </button>
      {/* SSOT L2761：gearBtn → openSettings（第 7 期任务 2 接线：对话框开合由 App 的 useDialogs 持有）。 */}
      <button className="icon-btn gearBtn" title="设置" aria-label="设置" onClick={onGearClick}><svg className="ic s20"><use href="#i-gear" /></svg></button>
    </div>
  )
}
