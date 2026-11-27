// SSOT L1004–1075 的 <symbol> 集合，由 scripts/design/extract.mjs 原样导出
import sprite from '@/m3x/generated/sprite.inner.html?raw'

// 按原样字符串挂载（零转换，计划 §4.2）
export function Sprite() {
  return (
    <svg style={{ display: 'none' }} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: '<defs>' + sprite + '</defs>' }} />
  )
}
