// src/m3x/chat/supplements/InputAssistSup.tsx —— 补稿 C14 文件提及(@)与输入历史（批 10d：批准草案
// design-X1-412-sup-01-draft-c12-c16.html 的 C14 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 四个 .sup 分居 inputcard 内外两处挂载点（可见性由 #canvas[data-sup="c14-*"] 的切片规则放出，
// sup-01 同机制；弹出锚点 = .c14-input-anchor，sup-01 集成措施容器——包裹既有 .inputcard）：
//   MentionMenuSup（.sup menu up open c14-menu sup-c14-mention，挂 anchor 内 inputcard 之前——c14-file-mention）；
//   HistoryMenuSup（.sup menu up open c14-menu sup-c14-history，同位——c14-input-history）；
//   MentionMirrorSup（.sup c14-mirror sup-c14-mirror，挂 inputcard 内 #ta 之后——c14-file-mention 放出、#ta 同规则隐藏）；
//   HistoryBadgeSup（.sup c14-hist-box sup-c14-hist-box，同位——c14-input-history 放出）。
// 组件零内部状态、零样式；完全复用 SSOT .menu.up.open + .mi + .mi.sel（与 #slashMenu 视觉血脉一致）。
// 选中项由 selected prop 声明（锚点 useFileMentions 的 selectedFileIndex / useInputHistory 的
// 回溯位置——静态两形态，组件零状态）；草案页「点击项回填/切换」是评审行为，静态补稿保留 DOM 契约。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/hooks/useFileMentions.tsx（输入 @ 后按名称/路径
// 过滤最多 10 项，无匹配不渲染弹层；Tab/Enter 插入路径，Esc 关闭）+ ChatComposer.tsx:331-360, 417-421
// （renderInputWithMentions 镜面高亮已提及路径）；src/modules/chat/hooks/useInputHistory.ts
// （readInputHistory(scope) + handleHistoryKeyDown——Q22 落定：可视 .menu.up.open 历史弹层 + 「历史 2/4」
// 轻徽标为批准形态，产品接线批按此落地）。

/** 一条文件提及项（锚点 useFileMentions：文件名 + 等宽完整路径）。 */
export type MentionItemData = { name: string; path: string }

/** 一条输入历史项（锚点 useInputHistory：正文 + data-hist-idx 回溯位 + 条目副文本「第 N / M 条 · 时间」）。 */
export type HistoryItemData = { text: string; idx: string; sub: string }

// 草案静态样例（c14-file-mention：5 项命中，第 2 项选中；路径逐字）。
const DEMO_MENTION_ITEMS: ReadonlyArray<MentionItemData> = [
  { name: 'Markdown.tsx', path: 'src/modules/chat/transcript/Markdown.tsx' },
  { name: 'MarkdownImage.tsx', path: 'src/modules/chat/transcript/MarkdownImage.tsx' },
  { name: 'StreamingMarkdown.tsx', path: 'src/modules/chat/transcript/StreamingMarkdown.tsx' },
  { name: 'streamingMarkdown.ts', path: 'src/modules/chat/utils/streamingMarkdown.ts' },
  { name: 'markdownImage.test.tsx', path: 'src/modules/chat/tests/markdownImage.test.tsx' },
]

// 草案静态样例（c14-input-history：最近 4 条，第 2 条为当前回溯位；文案逐字——
// mi-sub 副文本含「第 N / M 条」的空格排版，逐字存样例不拼装）。
const DEMO_HISTORY_ITEMS: ReadonlyArray<HistoryItemData> = [
  { text: '跑一遍 npm run geometry 核查 412px 紧凑档有没有 tinyTargets', idx: '1/4', sub: '第 1 / 4 条 · 1 分钟前' },
  { text: '帮我对比 Transcript.tsx 与 MarkdownImage.tsx 的灯箱关闭焦点逻辑', idx: '2/4', sub: '第 2 / 4 条 · 当前回溯' },
  { text: '整理 C12–C16 四项补稿草案的逻辑锚点差异与待拍板清单', idx: '3/4', sub: '第 3 / 4 条 · 8 分钟前' },
  { text: '把四主题下 lime 的按钮对比度再核一遍，确保全部 ≥ 4.5:1', idx: '4/4', sub: '第 4 / 4 条 · 15 分钟前' },
]

/** 补稿 C14 · @ 文件提及上弹菜单（.sup-c14-mention；.menu.up.open 形态，键盘提示 ↑↓/Enter/Esc）。
 * onPick（W1-e 小批③ 产品接线，追加不重排）：点击项 → 接线层的既有 selectFile 出口（锚点
 * useFileMentions——键盘 Tab/Enter 同一链）。bare（同批，c15 chip 类名归一先例）：true 时根类
 * 摘除 `.sup` token（其余逐字不变）——产品的 assist 窗以「数据在场才挂载」承载可见性，须免受
 * `[data-sup] .sup` 基线隐藏（他态持有 data-sup 的窗口——如转录挂着 c06 推理行——弹层照常可见）；
 * 缺省 false = 固定装置/对账载体形态（DOM 契约零变化）。 */
export function MentionMenuSup({
  items = DEMO_MENTION_ITEMS,
  selected = 1,
  onPick,
  bare = false,
}: {
  items?: ReadonlyArray<MentionItemData>
  selected?: number
  onPick?: (item: MentionItemData) => void
  bare?: boolean
}) {
  return (
    <div className={`${bare ? '' : 'sup '}menu up open c14-menu sup-c14-mention`} id="c14MentionMenu" role="listbox" aria-label="提及工作区文件">
      <div className="c14-mhead">
        <span className="menu-label">{`提及工作区文件 · 匹配 ${items.length} 项`}</span>
        <span className="c14-keys"><span className="kbd">↑↓</span><span className="kbd">Enter</span><span className="kbd">Esc</span></span>
      </div>
      {items.map((item, i) => (
        <button key={item.path} className={`mi${i === selected ? ' sel' : ''}`} type="button" role="option" aria-selected={i === selected} data-mention-path={item.path} onClick={onPick ? () => onPick(item) : undefined}>
          <svg className="ic"><use href="#i-file" /></svg>
          <span className="mi-t">{item.name}<span className="mi-sub mono">{item.path}</span></span>
          <svg className="ic ck"><use href="#i-check" /></svg>
        </button>
      ))}
    </div>
  )
}

/** 补稿 C14 · 本会话输入历史弹层（.sup-c14-history；页脚回溯提示 + data-hist-text 回填语义键）。
 * onPick（W1-e 小批③ 产品接线，追加不重排）：点击项 → 接线层按真实输入管线回填该条（Q22 落定的
 * 「点击切换回填」批准形态；键盘 ↑↓ 链全在逻辑层 useInputHistory，接线层只派显示位）。bare 同
 * MentionMenuSup（c15 类名归一先例——产品实例免 `[data-sup] .sup` 基线隐藏）。缺省 false =
 * 固定装置静态形态（DOM 契约零变化）。 */
export function HistoryMenuSup({
  items = DEMO_HISTORY_ITEMS,
  selected = 1,
  onPick,
  bare = false,
}: {
  items?: ReadonlyArray<HistoryItemData>
  selected?: number
  onPick?: (item: HistoryItemData) => void
  bare?: boolean
}) {
  return (
    <div className={`${bare ? '' : 'sup '}menu up open c14-menu sup-c14-history`} id="c14HistoryMenu" role="listbox" aria-label="输入历史">
      <div className="c14-mhead">
        <span className="menu-label">{`本会话输入历史 · 最近 ${items.length} 条`}</span>
        <span className="c14-keys"><span className="kbd">↑</span><span className="kbd">↓</span></span>
      </div>
      {items.map((item, i) => (
        <button key={item.idx} className={`mi${i === selected ? ' sel' : ''}`} type="button" role="option" aria-selected={i === selected} data-hist-idx={item.idx} data-hist-text={item.text} onClick={onPick ? () => onPick(item) : undefined}>
          <svg className="ic"><use href="#i-history" /></svg>
          <span className="mi-t">{item.text}<span className="mi-sub">{item.sub}</span></span>
          <svg className="ic ck"><use href="#i-check" /></svg>
        </button>
      ))}
      <div className="c14-mfoot">
        <span>空输入框按 ↑ 回溯上一条，按 ↓ 前进并恢复草稿</span>
      </div>
    </div>
  )
}

/** 补稿 C14 · 输入镜面（.sup-c14-mirror；c14-file-mention 下替代 #ta 呈现——路径高亮 + @ 查询词）。 */
export function MentionMirrorSup({
  highlight = 'src/m3x/chat/Transcript.tsx',
  query = '@mark',
}: {
  highlight?: string
  query?: string
}) {
  return (
    <div className="sup c14-mirror sup-c14-mirror" id="c14Mirror">{'请对比 '}<span className="c14-hl">{highlight}</span>{' 与 '}<span className="c14-at" id="c14MirrorQuery">{query}</span></div>
  )
}

/** 补稿 C14 · 输入历史回溯徽标（.sup-c14-hist-box；c14-input-history 下替代 #ta 呈现——回显文本 + 徽标）。
 * bare 同 MentionMenuSup（W1-e 小批③ 产品实例免 `[data-sup] .sup` 基线隐藏——c15 类名归一先例）。
 * 缺省 false = 固定装置静态形态（DOM 契约零变化）。 */
export function HistoryBadgeSup({
  text = DEMO_HISTORY_ITEMS[1]!.text,
  badge = '历史 2/4',
  bare = false,
}: {
  text?: string
  badge?: string
  bare?: boolean
}) {
  return (
    <div className={`${bare ? '' : 'sup '}c14-hist-box sup-c14-hist-box`} id="c14HistBox">
      <span className="c14-hist-val" id="c14HistVal">{text}</span>
      <span className="c14-hist-badge" id="c14HistBadge">{badge}</span>
    </div>
  )
}
