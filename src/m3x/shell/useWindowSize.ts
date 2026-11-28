import { useSyncExternalStore } from 'react'

import type { Size } from '@/m3x/shell/CanvasRoot'

// SSOT L2785 的三档断点，逐条照搬（先命中者胜）：
//   (max-width:600px) → compact   (max-width:1023px) → medium   (min-width:1024px) → expanded
// 注意 600 整属于 compact：M3 的文字口径是 Compact < 600，相差这 1 像素，以设计稿的可执行代码为准（计划 DEC-07）。
// SSOT 里的 userPicked（手动切档）是稿架行为，不移植：真实窗口宽度是唯一依据。
const BREAKPOINTS: ReadonlyArray<{ size: Size; query: string }> = [
  { size: 'compact', query: '(max-width: 600px)' },
  { size: 'medium', query: '(max-width: 1023px)' },
  { size: 'expanded', query: '(min-width: 1024px)' },
]

const mediaLists = BREAKPOINTS.map(({ size, query }) => ({ size, media: window.matchMedia(query) }))

// 任一断点的命中状态变化，都意味着档位可能变了，所以每个订阅者监听全部三条查询
const subscribe = (listener: () => void) => {
  for (const { media } of mediaLists) media.addEventListener('change', listener)
  return () => {
    for (const { media } of mediaLists) media.removeEventListener('change', listener)
  }
}

// 三条查询覆盖了所有整数宽度；1023 与 1024 之间的小数宽度三条都不命中，落到中间档
const getSize = (): Size => (mediaLists.find(({ media }) => media.matches)?.size ?? 'medium')

// 当前窗口所属的档位；窗口跨过断点时自动触发重渲染
export const useWindowSize = (): Size => useSyncExternalStore(subscribe, getSize)
