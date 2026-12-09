// src/m3x/chat/costRows.ts —— /cost 对话框五行值的换算（W1-d，议程⑰ 预裁①）。值换算与旧壳
// CommandResultModal 的 CostContent 同语义（formatNumber = toLocaleString；上下文窗口行只在
// total > used 时有效——「used 404,009 / window 160,000」比没有更糟，同款守卫）。m3x 的五行
// DOM 定长（CostDialog rows 契约，SSOT L1719–1723 的五行结构不变只换文本），拿不到的槽位显示
// 「—」（规则五②不显示假数）。缓存命中与费用合计恒「—」：服务端 /cost 不产出这两项
// （议程⑰ ②——扩服务端归第 9 期旧壳窗口；数据补齐后两行自然变真，若最终不产出则长期「—」）。
// 独立于组件文件（组件文件只许导出组件——react(only-export-components)，queue/schedule.ts 先例）。
import type { CostRow } from '@/m3x/chat/CostDialog'
import type { CostCommandData } from '@/shared/types'

const formatCostNumber = (value: number | undefined): string =>
  typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—'

export const costRowsFromData = (data: CostCommandData | null): ReadonlyArray<CostRow> => {
  const used = typeof data?.tokenUsage?.used === 'number' ? data.tokenUsage.used : undefined
  const total = typeof data?.tokenUsage?.total === 'number' ? data.tokenUsage.total : undefined
  return [
    { label: '输入 tokens', value: formatCostNumber(data?.tokenBreakdown?.input) },
    { label: '输出 tokens', value: formatCostNumber(data?.tokenBreakdown?.output) },
    { label: '缓存命中', value: '—' },
    {
      label: '上下文窗口',
      value: used !== undefined && total !== undefined && total > used ? total.toLocaleString() : '—',
    },
    { label: '费用合计', value: '—', highlight: true },
  ]
}
