// src/m3x/chat/tools/Wavy.tsx —— wavy 进度件（任务 5.3）。SSOT design-X1-refine-412.html
// L344–351 的 DOM 逐字契约：.wavy[role=progressbar]（aria-valuenow/min/max + aria-label）
// 内按序 .wave-svg（波形 path，dasharray 动画走切片的 waveline keyframes）+ .wavy-track
// > .wavy-fill（宽度 = 进度%）+ .wavy-label。样式全来自切片，组件零样式规则。
export function Wavy({ value, label, ariaLabel }: { value: number; label: string; ariaLabel: string }) {
  return (
    <div className="wavy" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={ariaLabel}>
      <svg className="wave-svg" width="56" height="16" viewBox="0 0 56 16" aria-hidden="true">
        <path className="wave-path" d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0" />
      </svg>
      <div className="wavy-track">
        <div className="wavy-fill" style={{ width: `${value}%` }} />
      </div>
      <span className="wavy-label">{label}</span>
    </div>
  )
}
