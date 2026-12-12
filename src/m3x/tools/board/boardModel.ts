// src/m3x/tools/board/boardModel.ts —— GitHub 看板的演示常量与纯过滤管线（X1-412 第 6 期任务 5）。
// DEMO_BOARD = SSOT design-X1-refine-412.html L2690-2691 的 GH_O/GH_C 字面量（DEV-008：演示数据
// 只进固定装置/演示面，不进产品数据层）；pickBoardIssues = L2693-2698 的 pick() 管线逐字移植
// （搜索/label/排序/方向）——演示与产品两模式走同一条过滤与渲染路径。
// 独立模块的原因：fast-refresh 的 only-export-components 规则让组件文件不能导对象常量
// （fixture/demoGit.ts 同款拆分先例）；boardPane.test 从这里取常量做逐字段比对。
export type BoardIssue = {
  /** issue 编号（ghCard 的 data-num 与 gh-num 的 #n）。 */
  n: number
  /** 标题（gh-title / data-title）。 */
  t: string
  /** label 列表（lpill 家族；data-label = 首个）。 */
  l: readonly string[]
  /** 作者（gh-as 的 @a）。 */
  a: string
  /** 评论数（gh-cmts）。 */
  c: number
}

// SSOT L2690-2691 字面量（GH_O / GH_C；#169 在两列各出现一次，是 SSOT 原样的演示快照）。
export const DEMO_BOARD: { open: readonly BoardIssue[]; closed: readonly BoardIssue[] } = {
  open: [
    { n: 214, t: '会话列表虚拟化', l: ['refactor'], a: 'bai', c: 8 },
    { n: 207, t: 'fix: run stop 后附件未回填输入框', l: ['bug'], a: 'bai', c: 3 },
    { n: 192, t: 'feat: i18n 第二语言 en', l: ['feature'], a: 'lin', c: 12 },
    { n: 188, t: 'chore: Tasks 内嵌 Shell 方案退役', l: ['chore'], a: 'bai', c: 1 },
    { n: 169, t: 'feat: 快速设置抽屉拖拽把手回归', l: ['feature'], a: 'lin', c: 5 },
  ],
  closed: [
    { n: 169, t: 'feat: 快速设置抽屉拖拽把手回归', l: ['feature'], a: 'lin', c: 5 },
    { n: 136, t: 'fix: 流式 Markdown 抖动', l: ['bug'], a: 'bai', c: 2 },
    { n: 121, t: 'chore: Vite 7 升级', l: ['chore'], a: 'bai', c: 0 },
  ],
}

// #dlgIssue 的静态样例（SSOT L1704-1710 原文）：字段行（#214 / Open / refactor）、正文与 bai/lin
// 两条评论的字面。ov.issue 的 IssueState 装置（fixture/states.tsx）与本表同源——演示模式点卡
// 挂在真实载荷上的正文/评论也是这份（SSOT 字面：原型点击后正文与评论不变）；产品模式不消费
// body/comments（收口批裁定：真实 issue 不挂 SSOT 样例正文/评论）。numText = #dlgIssueNum 的
// 展示串（静态稿 '#214'；看板卡点击传裸数字串——SSOT L2704 字面，number 保留给外链与 key）。
export const DEMO_ISSUE = {
  numText: '#214',
  state: 'Open',
  label: 'refactor',
  title: '会话列表虚拟化',
  body: '长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。\n验收：长会话滚动稳定 60fps。',
  comments: [
    { user: 'bai', body: '先用 IntersectionObserver 兜底，再看虚拟化收益。' },
    { user: 'lin', body: '回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。' },
  ],
} as const

/** 排序键（#ghSort 的三个 option 原文）。 */
export type BoardSort = '更新时间' | '编号' | '评论'

/**
 * SSOT L2695-2698 的 pick() 移植（8b-4b② 搜索口径更正一处，登记车道报告）：
 * - q（调用方先 trim）：标题子串或 `('#'+x.n).indexOf(q)===0` 的 #num 前缀（裸数字不命中——
 *   '#207'.indexOf('207')===1）。标题子串原为 SSOT 原样的 `x.t.indexOf(q)`（大小写敏感），与
 *   旧壳 GithubBoardPanel 的搜索口径（search.trim().toLowerCase() 两侧 lower）不一致——批 1 评审
 *   P3-5 裁定按 GithubBoardPanel 口径修正：两侧 toLowerCase 后子串匹配（大小写不敏感）；#num
 *   前缀数字不受大小写影响，照原样；
 * - label：以「全部」开头时豁免，否则 `x.l.indexOf(label)>=0`；
 * - 三键：更新时间 = 编号降序（d=b.n-a.n）、编号 = 升序（a.n-b.n）、评论 = 升序（a.c-b.c）；
 *   asc 逐键取反（`return asc?-d:d`）。
 */
export function pickBoardIssues(
  issues: readonly BoardIssue[],
  q: string,
  label: string,
  sort: string,
  asc: boolean,
): BoardIssue[] {
  const out = issues.slice()
  if (q) {
    const needle = q.toLowerCase()
    const kept = out.filter((x) => x.t.toLowerCase().indexOf(needle) >= 0 || (`#${x.n}`).indexOf(q) === 0)
    out.length = 0
    out.push(...kept)
  }
  if (label.indexOf('全部') !== 0) {
    const kept = out.filter((x) => x.l.indexOf(label) >= 0)
    out.length = 0
    out.push(...kept)
  }
  out.sort((a, b) => {
    let d: number
    if (sort === '编号') d = a.n - b.n
    else if (sort === '评论') d = a.c - b.c
    else d = b.n - a.n
    return asc ? -d : d
  })
  return out
}
