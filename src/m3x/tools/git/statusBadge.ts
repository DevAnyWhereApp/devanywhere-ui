// src/m3x/tools/git/statusBadge.ts —— .chg .st 四态徽章映射表（X1-412 第 6 期任务 4）。
// SSOT design-X1-refine-412.html L547-551：M/A/D/U → m/a/d/u class（切片规则在 s09-git.css）。
// 独立模块的原因：fast-refresh 的 only-export-components 规则不允许组件文件带值导出
// （fixture/stress.ts 先例同款拆分）；映射表由 gitPane.test 直接 deepEqual 钉住。
import type { FileStatusCode } from '@/shared/types'

export const STATUS_BADGE_CLASS: Record<FileStatusCode, 'm' | 'a' | 'd' | 'u'> = {
  M: 'm',
  A: 'a',
  D: 'd',
  U: 'u',
}
