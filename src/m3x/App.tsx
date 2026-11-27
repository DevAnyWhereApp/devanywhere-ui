import { CanvasRoot } from '@/m3x/shell/CanvasRoot'

// 本期只渲染产品根；三层画布从第 3 期起挂进来
export function M3xApp() {
  return <CanvasRoot size="expanded" level={2} />
}
