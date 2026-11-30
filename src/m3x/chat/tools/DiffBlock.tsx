// src/m3x/chat/tools/DiffBlock.tsx —— diff 变体的体与头徽标（任务 5.3）。SSOT
// design-X1-refine-412.html L326–337 的 DOM 契约：.diff > .dl.add/.del/.ctx/.hunk
// （加/删行带 .g 沟槽符号 + / −，U+2212）与头部 .diff-badges > .db.add/.db.del。
// 行数据由逻辑层的 diff 计算（messageTransforms.calculateDiff，ToolDiffViewer 同源）
// 经 variants.ts 的 rowsFromDiffLines 映到 SSOT 行词表；徽标计数用 summarizeDiff
// （DiffStatsBadge 的算法：某侧为 0 时省略——新文件读 +N、纯删除读 −N）。
import type { DiffStats } from '@/shared/types'

/** SSOT diff 行词表（demo 另有 hunk/ctx 两态，calculateDiff 只产 add/del）。 */
export type DiffRow = { kind: 'add' | 'del' | 'ctx' | 'hunk'; text: string }

const GUTTER = { add: '+', del: '−' } as const

/** .diff 体：逐行 .dl，加/删行带 .g 沟槽符号。 */
export function DiffBlock({ rows }: { rows: ReadonlyArray<DiffRow> }) {
  return (
    <div className="diff">
      {rows.map((row, index) => (
        <div className={`dl ${row.kind}`} key={index}>
          {(row.kind === 'add' || row.kind === 'del') && <span className="g">{GUTTER[row.kind]}</span>}
          {row.text}
        </div>
      ))}
    </div>
  )
}

/** 头部 diff-badges：`+N / −M`，某侧为 0 时省略（DiffStatsBadge 同语义）。 */
export function DiffBadges({ stats }: { stats: DiffStats }) {
  if (stats.added === 0 && stats.removed === 0) return null
  return (
    <span className="diff-badges">
      {stats.added > 0 && <span className="db add">+{stats.added}</span>}
      {stats.removed > 0 && <span className="db del">−{stats.removed}</span>}
    </span>
  )
}
