import { cx } from '@/m3x/ui/cx'

type IconProps = {
  // sprite 里的 symbol id（SSOT L1009–1080，由 scripts/design/extract.mjs 原样导出）
  id: string
  size?: 14 | 16 | 18 | 20
  className?: string
}

// 渲染成 <svg class="ic s18"><use href="#i-search"/></svg>，与 SSOT 里的写法逐属性一致；尺寸类由切片里的 .ic.sNN 提供
export const Icon = ({ id, size, className }: IconProps) => (
  <svg className={cx('ic', size && `s${size}`, className)}><use href={`#${id}`} /></svg>
)
