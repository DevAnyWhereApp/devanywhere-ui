// L2 画布顶栏（SSOT D02）。DOM 逐元素复刻 SSOT L1107–1116；样式全部来自切片，这里不写任何样式。
export function CanvasTopBar() {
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
      <span className="hint-chip" title="拖动节点重排 · 点击节点进入 · 双击星座聚焦">拖动节点重排 · 点击节点进入 · 双击星座聚焦</span>
      <button className="searchpill" id="btnSearch" title="⌘K 空间搜索">
        <svg className="ic s18"><use href="#i-search" /></svg><span>空间搜索</span><span className="kbd">⌘K</span>
      </button>
      <button className="icon-btn gearBtn" title="设置" aria-label="设置"><svg className="ic s20"><use href="#i-gear" /></svg></button>
    </div>
  )
}
