// src/m3x/shell/nodeDrag.ts —— 节点拖动重排的纯函数层（第 4 期任务 3；子计划 Interfaces 块的落地）。
// 阈值与 clamp 原式逐字出自 SSOT onNodeDown（L2025 / L2027-2028）；长按两值出自 armLongPress
// （L2055-2056）。px→% 的换算口径与 viewmodels 的 placeProject 相同（round2 两位，CP4 裁定②b）。
// DOM 副作用（.dragging/.settle 类、px left/top 写入、document 监听）在 Node.tsx 的 pointer 层，
// 本文件只放可单测的数值逻辑。

/** 拖动阈值（SSOT L2025：|dx|+|dy| < 6 不算拖）。 */
export const DRAG_THRESHOLD_PX = 6

/** 长按触发时长（SSOT L2055）。 */
export const LONG_PRESS_MS = 450

/** 长按取消位移（SSOT L2056：|dx|+|dy| > 8 取消，恰 8 不取消）。 */
export const LONG_PRESS_CANCEL_PX = 8

/**
 * 拖动落点 clamp（SSOT L2027-2028 原式）：nx∈[-40, fieldW-nodeW+40]，ny∈[-24, fieldH-nodeH+24]
 * ——允许节点拖出字段边缘 40/24px。ox/oy = pointerdown 时节点相对字段的偏移，dx/dy = 指针位移。
 */
export function clampDragPos(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  fieldW: number,
  fieldH: number,
  nodeW: number,
  nodeH: number,
): { nx: number; ny: number } {
  return {
    nx: Math.max(-40, Math.min(fieldW - nodeW + 40, ox + dx)),
    ny: Math.max(-24, Math.min(fieldH - nodeH + 24, oy + dy)),
  }
}

// round2 两位（viewmodels 的 placeProject 同式同口径；那边不导出，这里按同式自带，CP4 裁定②b）
const round2 = (v: number): number => Math.round(v * 100) / 100

/**
 * 拖动终点的 px → 布局 % 换算（落盘用）：nx/fieldW*100，round2 保留两位（与 placeProject 同口径）。
 * 字段宽/高为 0（字段未布局/不可测）→ null，调用方跳过落盘。
 */
export function dragPxToLayoutPos(
  nxPx: number,
  nyPx: number,
  fieldW: number,
  fieldH: number,
): { nx: number; ny: number } | null {
  if (fieldW === 0 || fieldH === 0) return null
  return { nx: round2((nxPx / fieldW) * 100), ny: round2((nyPx / fieldH) * 100) }
}

/** 拖动落盘回调（World prop `onSaveNodePosition` 的形状；产品入口包装 canvas.onNodeMoved + layoutVersion）。 */
export type SaveNodePosition = (nodeId: string, projectId: string, nx: number, ny: number) => void
