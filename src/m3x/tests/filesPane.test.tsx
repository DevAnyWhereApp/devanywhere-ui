// src/m3x/tests/filesPane.test.tsx —— 第 6 期任务 3：Files 与编辑器表面（FilesSurface）。
// 事实源 = SSOT design-X1-refine-412.html：
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L1350-1393（.fileswrap 整段）逐字符相等
//   （SSOT 初始态：树可见、StreamingMarkdown.tsx 行 .sel、.editor 在 DOM 但无 data-files 属性 → 隐藏）；
// - data-kg 折叠/展开（L2721 parentElement.classList.toggle('open')）；
// - compact 下点文件 → data-files="editor" + .editor/.ed-back 放出（L2726，jsdom 直设 data-size）；
// - 点 #edBack → 属性移除回树（L2283）；
// - expanded 下点文件不设属性（SSOT 字面：仅 compact 设）；属性在场时 s08 切片规则两档同效（L516 无 data-size 作用域）；
// - deriveCodeMirrorTheme 逐项断言（对账锚点 = .ed-code 四令牌 L522-525 + L521 容器令牌）；
// - ToolPanes 挂载冒烟（files 路由 + demoFiles → #pane-files 有内容）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, fireEvent, render } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import { makeStressFiles } from '@/m3x/fixture/stress'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { FilesSurface } from '@/m3x/tools/files/FilesSurface'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import { deriveCodeMirrorTheme, codeMirrorThemeSpec, CSS_CODE_TOKENS } from '@/modules/code-editor/utils/editorTheme'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'

// ToolPanes 静态引入 TerminalSurface → useShellRuntime → useShellTerminal → @xterm 全链；本文件
// 不渲染终端表面（smoke 走 files 路由），惰性桩把 @xterm 的 jsdom canvas 探针 stderr 挡掉
// （terminalPane/cliPane mock runtime 同款测试隔离口径；桩体不会被调用，仅断开模块图）。
vi.mock('@/modules/shell/hooks/useShellTerminal', () => ({
  useShellTerminal: () => ({ isInitialized: false, clearTerminalScreen() {}, disposeTerminal() {} }),
}))

// ---------------- 演示模式：DOM 与 SSOT L1350-1393（.fileswrap 手抄）逐字符相等 ----------------

test('演示模式 DOM 与 SSOT L1350-1393（.fileswrap 手抄）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(FilesSurface, { demo: {} }))
  expect(
    html,
  ).toBe(
    '<div class="fileswrap">'
    + '<div class="ftree">'
    + '<div class="fbar"><svg class="ic s16" style="color:var(--on-surface-var)"><use href="#i-folder-open"></use></svg><span class="htitle">devanywhere-ui</span></div>'
    + '<div class="ftree-list">'
    + '<div class="kgroup open">'
    + '<button class="trow" data-kg=""><svg class="ic chev"><use href="#i-chev-r"></use></svg><svg class="ic"><use href="#i-folder"></use></svg>src</button>'
    + '<div class="kids">'
    + '<div class="kgroup open">'
    + '<button class="trow" data-kg=""><svg class="ic chev"><use href="#i-chev-r"></use></svg><svg class="ic"><use href="#i-folder"></use></svg>modules</button>'
    + '<div class="kids">'
    + '<div class="kgroup open">'
    + '<button class="trow" data-kg=""><svg class="ic chev"><use href="#i-chev-r"></use></svg><svg class="ic"><use href="#i-folder"></use></svg>chat</button>'
    + '<div class="kids">'
    + '<button class="trow sel" data-file="src/modules/chat/StreamingMarkdown.tsx" title="src/modules/chat/StreamingMarkdown.tsx"><svg class="ic"><use href="#i-file"></use></svg>StreamingMarkdown.tsx</button>'
    + '<button class="trow" data-file="src/modules/chat/MessageList.tsx" title="src/modules/chat/MessageList.tsx"><svg class="ic"><use href="#i-file"></use></svg>MessageList.tsx</button>'
    + '<div class="kgroup">'
    + '<button class="trow" data-kg=""><svg class="ic chev"><use href="#i-chev-r"></use></svg><svg class="ic"><use href="#i-folder"></use></svg>composer</button>'
    + '<div class="kids"><button class="trow" data-file="src/modules/chat/composer/SteeredMessageCard.tsx" title="src/modules/chat/composer/SteeredMessageCard.tsx"><svg class="ic"><use href="#i-file"></use></svg>SteeredMessageCard.tsx</button></div>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '<button class="trow" data-file="src/modules/terminal/TerminalPanel.tsx" title="src/modules/terminal/TerminalPanel.tsx"><svg class="ic"><use href="#i-file"></use></svg>TerminalPanel.tsx</button>'
    + '<button class="trow" data-file="src/modules/github-board/GithubBoardPanel.tsx" title="src/modules/github-board/GithubBoardPanel.tsx"><svg class="ic"><use href="#i-file"></use></svg>GithubBoardPanel.tsx</button>'
    + '</div>'
    + '</div>'
    + '<button class="trow" data-file="src/shared/types.ts" title="src/shared/types.ts"><svg class="ic"><use href="#i-file"></use></svg>types.ts</button>'
    + '</div>'
    + '</div>'
    + '<button class="trow" data-file="server/index.ts" title="server/index.ts"><svg class="ic"><use href="#i-file"></use></svg>server/index.ts</button>'
    + '<button class="trow" data-file="package.json" title="package.json"><svg class="ic"><use href="#i-file"></use></svg>package.json</button>'
    + '</div>'
    + '</div>'
    + '<div class="editor">'
    + '<div class="ed-head"><button class="icon-btn small ed-back" id="edBack" aria-label="返回文件树"><svg class="ic s16"><use href="#i-back"></use></svg></button><svg class="ic s16" style="color:var(--on-surface-var)"><use href="#i-file"></use></svg><span class="ed-file" id="edFile" title="src/modules/chat/StreamingMarkdown.tsx">src/modules/chat/StreamingMarkdown.tsx</span><span class="dirty" title="有未保存改动"></span></div>'
    + '<div class="ed-code" id="edCode"><span class="ln">38</span><span class="k">export function</span> renderStream(container, message) {'
    + '\n<span class="ln">39</span>  <span class="k">const</span> blocks = splitBlocks(message.fullText);'
    + '\n<span class="ln">40</span>  <span class="k">const</span> closed = blocks.slice(0, -1);'
    + '\n<span class="ln">41</span>  <span class="k">const</span> open = blocks.at(-1);'
    + '\n<span class="ln">42</span>  <span class="c">// 已关闭块走 memo 缓存，仅重解析最后开放块</span>'
    + '\n<span class="ln">43</span>  closed.forEach(commitBlock);'
    + '\n<span class="ln">44</span>  <span class="k">if</span> (open) renderBlock(container, open);'
    + '\n<span class="ln">45</span>}</div>'
    + '<div class="ed-foot"><span>TypeScript</span><span>UTF-8</span><span>Ln 38，Col 21</span><span style="margin-left:auto">空输入 = 演示样例文件</span></div>'
    + '</div>'
    + '</div>',
  )
})

// ---------------- 交互：data-kg 折叠/展开（SSOT L2721） ----------------

const kgButton = (label: string) =>
  [...document.querySelectorAll('#paneFilesHost [data-kg]')].find((b) => b.textContent === label)! as HTMLElement
const groupOf = (label: string) => kgButton(label).closest('.kgroup') as HTMLElement

test('data-kg 折叠/展开：点击切换所在 .kgroup 的 .open（SSOT L2721 parentElement 语义）', () => {
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{}} />
    </div>,
  )
  // SSOT 初始：src/modules/chat open；composer 关
  expect(groupOf('chat').classList.contains('open')).toBe(true)
  expect(groupOf('composer').classList.contains('open')).toBe(false)
  // 点 chat 的 kg → chat 收起（composer 不受牵连）
  fireEvent.click(kgButton('chat'))
  expect(groupOf('chat').classList.contains('open')).toBe(false)
  expect(groupOf('composer').classList.contains('open'), '相邻组不受牵连').toBe(false)
  // 再点 → 展开
  fireEvent.click(kgButton('chat'))
  expect(groupOf('chat').classList.contains('open')).toBe(true)
  // 点 composer 的 kg → 关闭组展开
  fireEvent.click(kgButton('composer'))
  expect(groupOf('composer').classList.contains('open')).toBe(true)
})

// ---------------- 交互：compact 打开文件 → data-files="editor"；#edBack 返回（L2726 + L2283） ----------------

const fileRow = (path: string) => document.querySelector(`[data-file="${path}"]`)! as HTMLElement

test('compact 下点文件：data-files="editor" 写上 #canvas + .sel 迁移 + #edFile 更新 + SSOT snack 文案走 console.info', () => {
  document.body.innerHTML = '<div id="canvas" data-size="compact"></div>'
  const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{}} />
    </div>,
  )
  fireEvent.click(fileRow('src/modules/chat/MessageList.tsx'))
  expect(document.getElementById('canvas')!.getAttribute('data-files'), 'L2726：compact 打开文件设 data-files').toBe('editor')
  expect(fileRow('src/modules/chat/StreamingMarkdown.tsx').classList.contains('sel'), '.sel 从初始行摘除').toBe(false)
  expect(fileRow('src/modules/chat/MessageList.tsx').classList.contains('sel'), '.sel 落到点击行').toBe(true)
  const edFile = document.getElementById('edFile')!
  expect(edFile.textContent).toBe('src/modules/chat/MessageList.tsx')
  expect(edFile.getAttribute('title')).toBe('src/modules/chat/MessageList.tsx')
  expect(
    infoSpy.mock.calls.some((call) => String(call[0]).includes('打开 src/modules/chat/MessageList.tsx（演示样例内容）')),
    'SSOT L2727 的 snack 文案走 console.info（snackbar 本体随第 7 期 7.5 并轨）',
  ).toBeTruthy()
  // .editor 与 #edBack 在 DOM（切片规则放出，见下一条切片断言）
  expect(document.querySelector('.editor')).toBeTruthy()
  expect(document.getElementById('edBack')).toBeTruthy()
})

test('点 #edBack：data-files 属性移除回树（SSOT L2283；#edFile/.sel 不清——SSOT 返回语义）', () => {
  document.body.innerHTML = '<div id="canvas" data-size="compact"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{}} />
    </div>,
  )
  fireEvent.click(fileRow('src/modules/chat/MessageList.tsx'))
  expect(document.getElementById('canvas')!.getAttribute('data-files')).toBe('editor')
  fireEvent.click(document.getElementById('edBack')!)
  expect(document.getElementById('canvas')!.hasAttribute('data-files'), 'L2283：返回即摘属性').toBe(false)
  expect(fileRow('src/modules/chat/MessageList.tsx').classList.contains('sel'), '选中行保留').toBe(true)
  expect(document.getElementById('edFile')!.textContent, '#edFile 保留').toBe('src/modules/chat/MessageList.tsx')
})

test('expanded 下点文件：选中与 #edFile 更新照常，但不设 data-files（SSOT L2726 字面：仅 compact 设）', () => {
  document.body.innerHTML = '<div id="canvas" data-size="expanded"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{}} />
    </div>,
  )
  fireEvent.click(fileRow('src/shared/types.ts'))
  expect(fileRow('src/shared/types.ts').classList.contains('sel')).toBe(true)
  expect(
    document.getElementById('canvas')!.hasAttribute('data-files'),
    'expanded 打开文件不替换树（SSOT 字面行为）',
  ).toBe(
    false,
  )
  // 属性一旦在场（无论哪一档），s08 切片规则两档同效——规则本身不带 data-size 作用域（L516-517）
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s08-files.css'), 'utf8')
  expect(css.includes('#canvas[data-files="editor"] .ftree{display:none}'), '树隐藏规则在场（两档同效）').toBeTruthy()
  expect(css.includes('#canvas[data-files="editor"] .editor{display:flex}'), '编辑器放出规则在场（两档同效）').toBeTruthy()
  expect(css.includes('[data-files="editor"][data-size'), '规则未被 compact 作用域收窄').not.toBeTruthy()
})

test('s08-files.css：.ed-back 仅 compact 档放出（L527-528），.ed-code 容器令牌与派生表对账锚点一致（L521）', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s08-files.css'), 'utf8')
  expect(css.includes('.ed-back{display:none}')).toBeTruthy()
  expect(css.includes('#canvas[data-size="compact"] .ed-back{display:grid}'), '返回钮仅 compact 可见').toBeTruthy()
  // 对账锚点逐值（L521）：容器 mono 12px/1.75 + 前景 on-surface——与 editorTheme 的映射表注释同源
  expect(css.includes('.ed-code{flex:1;overflow:auto;padding:12px 14px 24px;font-family:var(--font-mono);font-size:12px;line-height:1.75;white-space:pre;color:var(--on-surface)}')).toBeTruthy()
})

// ---------------- deriveCodeMirrorTheme：手写映射表逐项断言（Review Focus 1） ----------------

test('deriveCodeMirrorTheme 逐项断言：keyword→--secondary 粗体、string→--tertiary、comment/行号→--on-surface-var、正文 on-surface mono 12px/1.75', () => {
  const spec = codeMirrorThemeSpec(CSS_CODE_TOKENS)
  // L521 容器令牌（对账锚点）：.ed-code 的 mono 12px/1.75 + 前景
  expect(spec['&']).toStrictEqual({
    color: 'var(--on-surface)',
    fontFamily: 'var(--font-mono)',
    fontSize: '12px',
    lineHeight: '1.75',
  })
  // L523 .k：keyword → --secondary 粗体
  expect(spec['.cm-keyword']).toStrictEqual({ color: 'var(--secondary)', fontWeight: '700' })
  // L524 .s：string → --tertiary
  expect(spec['.cm-string']).toStrictEqual({ color: 'var(--tertiary)' })
  // L525 .c：comment → --on-surface-var 斜体
  expect(spec['.cm-comment']).toStrictEqual({ color: 'var(--on-surface-var)', fontStyle: 'italic' })
  // L522 .ln：行号 → --on-surface-var
  expect(spec['.cm-lineNumbers .cm-gutterElement']).toStrictEqual({ color: 'var(--on-surface-var)' })

  // 映射表包成 CodeMirror Extension（EditorView.theme + classHighlighter 高亮接管）
  const theme = deriveCodeMirrorTheme(CSS_CODE_TOKENS)
  expect(theme, 'deriveCodeMirrorTheme 返回非空 Extension').toBeTruthy()
})

// ---------------- ToolPanes 挂载冒烟（files 路由 + demoFiles → #pane-files 有内容） ----------------

const vm = (n: Partial<NodeVM> & Pick<NodeVM, 'id' | 'title' | 'provider' | 'st'>): NodeVM => ({
  icon: n.provider === 'claude' ? 'i-claude' : 'i-chat',
  unread: 0,
  msgs: 0,
  accent: 0,
  nx: 12,
  ny: 18,
  summary: '',
  ...n,
})
const DUI: ConstellationVM = {
  id: 'dui',
  name: 'devanywhere-ui',
  accent: 0,
  x: 3, y: 10, w: 52, h: 64,
  sessions: [vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run' })],
}
const VMS = [DUI]

test('ToolPanes：files 路由 + demoFiles → .fileswrap 挂进 #pane-files（PanePortal，不改六 pane 骨架）', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"></div>'
  render(
    <>
      <ImmersiveLayer pane="files" projName="devanywhere-ui" nodeName="修复 Chat 流式 Markdown 抖动" />
      <ToolPanes
        route={{ name: 'tool', projectId: 'dui', tool: 'files' }}
        pane="files"
        projects={VMS}
        demoFiles={{}}
      />
    </>,
  )
  expect(document.querySelector('#pane-files .fileswrap'), 'FilesSurface 经 PanePortal 挂进 #pane-files').toBeTruthy()
  expect(document.querySelector('#pane-files .ftree-list'), '树在 pane 里').toBeTruthy()
})

// ---------------- 任务 7 压力档：DemoFiles.tree 演示树入口（fixture/stress.ts makeStressFiles 喂入） ----------------

// demo={} 的缺省字面量行为已由上面的逐字符测试钉住；这里钉压力档新增的可选字段：自定义树 +
// openGroups + selectedPath=null 经同一条 TreeRows 渲染路径真实落到 DOM（2000 行全量渲染、
// 无虚拟化——geometry 的 l0.stress-files 用例量的是同一棵树在真实浏览器里的 W5 几何）。
test('DemoFiles.tree：nodes2000 压力树经演示入口全量渲染（2000 行；深链展开、收起区/空目录不展开）', () => {
  const stress = makeStressFiles('nodes2000')
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={stress} />
    </div>,
  )
  // 全量渲染：树的全部条目（组头 + 文件行）各渲染一个 .trow，共 2000（含收起区 display:none 的行）
  expect(document.querySelectorAll('#paneFilesHost .trow').length).toBe(2000)
  // 4 条深链的末端文件行（唯一以 x.ts 结尾的路径）都在 DOM 里
  expect(document.querySelectorAll('#paneFilesHost [data-file$="x.ts"]').length).toBe(4)
  // 深链组按 openGroups 展开（第 10 层 'ten-seg'），其子层 'penult' 也开；深空目录 'tip' 未列入
  // openGroups → 头行在、kids 不展开；收起区组头在、不展开
  expect(groupOf('ten-seg').classList.contains('open'), '深链第 10 层展开').toBe(true)
  expect(groupOf('penult').classList.contains('open'), '深链第 11 层展开').toBe(true)
  expect(groupOf('tip'), '深空目录头行在 DOM').toBeTruthy()
  expect(groupOf('tip').classList.contains('open'), '深空目录不在 openGroups → 不展开').toBe(false)
  expect(groupOf('collapsed-area-01'), '收起区组头在 DOM').toBeTruthy()
  expect(groupOf('collapsed-area-01').classList.contains('open'), '收起区不展开').toBe(false)
  expect(document.querySelectorAll('#paneFilesHost .trow.sel').length, 'selectedPath=null → 无选中行').toBe(0)
})

// ---------------- C19 编辑器能力（8b-1）：三状态演示面 + canvas 属性通道 ----------------

// sup-01 C19 整合段的产品通道块（事实源 = s22-sup.css）：data-sup 门是对账通道，产品通道按
// 「#canvas 无 data-sup 且有 data-files-view」放出——钉住规则在场，防整合段被误删/误改。
test('s22-sup.css：C19 段与产品通道块在场（工具行/搜索行/列头/expanded 停靠/右键菜单/过滤）', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s22-sup.css'), 'utf8')
  // 对账门（草案原文）
  expect(css.includes('#canvas[data-sup="c19-editor-views"] .sup-fbar-tools'), 'views 态的工具行放出').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c19-editor-search"] .sup-fbar-search{display:flex}'), 'search 态的搜索行放出').toBeTruthy()
  expect(css.includes('#canvas[data-size="expanded"][data-sup="c19-editor-menu"] .editor{display:flex}'), 'expanded 档编辑器停靠（Q1）').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c19-editor-menu"] #ftMenu:not([data-closed]){display:block}'), '菜单态的放出').toBeTruthy()
  expect(css.includes('#canvas[data-size="compact"][data-files-view="detailed"] .ft-time{display:none}'), 'compact 下 detailed 收「修改时间」列（Q4）').toBeTruthy()
  // 产品通道（整合增量）：条件 = 无 data-sup 且有 data-files-view；产品常写后者（data-files 同款手法）
  expect(css.includes('#canvas:not([data-sup])[data-files-view] .sup-fbar-tools{display:inline-flex}'), '产品通道：工具行').toBeTruthy()
  expect(css.includes('#canvas:not([data-sup])[data-size="expanded"][data-files-view] .editor{display:flex}'), '产品通道：expanded 停靠').toBeTruthy()
  expect(css.includes('#canvas:not([data-sup])[data-files-view] .fileswrap{position:relative}'), '产品通道：菜单位置容器').toBeTruthy()
  expect(css.includes('#canvas:not([data-sup])[data-ft-filtered="1"] .sup-ft-head{display:none}'), '产品通道：过滤态列头隐藏').toBeTruthy()
})

// C19 演示面三态的初始 DOM：工具行 + 搜索行预填「message」预滤 + 列头 + .ft-name/.ft-meta 包裹
// 行（sup-01 C19 标记字面）；视图初始形态 = 草案标记原样（canvas detailed、simple 键 .on）。
test('C19 演示（views 态）：工具行/搜索行/列头在场，行包裹 .ft-name/.ft-meta，「message」预滤成 .ft-hide，canvas 属性两枚', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{ sup: 'c19-editor-views' }} />
    </div>,
  )
  const canvas = document.getElementById('canvas')!
  expect(canvas.getAttribute('data-files-view'), '草案初始 detailed').toBe('detailed')
  expect(canvas.getAttribute('data-ft-filtered'), '预填「message」→ 过滤态').toBe('1')
  // 工具行：5 动作钮 + sep + 3 视图键，.on 在 simple（草案标记原样）
  const tools = document.querySelector('#paneFilesHost .sup-fbar-tools')!
  expect(tools.querySelectorAll('.icon-btn.small').length).toBe(8)
  expect(tools.querySelectorAll('.vm-btn').length).toBe(3)
  expect(document.querySelector('#paneFilesHost .vm-btn.on')!.getAttribute('data-vm')).toBe('simple')
  // 搜索行：预填 message、清除钮隐藏（!q 为 false → hidden 摘除）
  const search = document.getElementById('ftSearch') as HTMLInputElement
  expect(search.value).toBe('message')
  expect(document.getElementById('ftSearchClear')!.hasAttribute('hidden')).toBe(false)
  // 列头四列（sup-ft-head，detailed 由切片放出——jsdom 无级联，这里只钉标记）
  expect(document.querySelector('#paneFilesHost .sup-ft-head')).toBeTruthy()
  // 行包裹：.ft-name + .ft-meta（文件三段 / 目录只有时间）
  const sel = fileRow('src/modules/chat/StreamingMarkdown.tsx')
  expect(sel.querySelector('.ft-name')!.textContent).toBe('StreamingMarkdown.tsx')
  expect(sel.querySelector('.ft-size')!.textContent).toBe('12.4 KB')
  expect(sel.querySelector('.ft-time')!.textContent).toBe('2 小时前')
  expect(sel.querySelector('.ft-perm')!.textContent).toBe('rw-r--r--')
  // 目录行：.ft-meta 只补时间（首个 .kgroup = src；groupOf 按 textContent 找不到——C19 行的
  // textContent 是「名称 + 时间段」拼接，这正是包裹语义的一部分）
  const srcGroup = document.querySelector('#paneFilesHost .kgroup')!
  expect(srcGroup.querySelector('.trow[data-kg] .ft-name')!.textContent).toBe('src')
  expect(srcGroup.querySelector('.ft-meta .ft-time')!.textContent).toBe('2 小时前')
  // 预滤：命中 MessageList / SteeredMessageCard 两行，其余文件行 .ft-hide（隐藏子树，对账跳过）
  expect(fileRow('src/modules/chat/MessageList.tsx').classList.contains('ft-hide')).toBe(false)
  expect(fileRow('src/modules/chat/composer/SteeredMessageCard.tsx').classList.contains('ft-hide')).toBe(false)
  expect(fileRow('src/shared/types.ts').classList.contains('ft-hide')).toBe(true)
  expect(fileRow('package.json').classList.contains('ft-hide')).toBe(true)
  // 空态在 DOM 且隐藏（有命中 → display:none）
  const none = document.querySelector('#paneFilesHost .sup-ft-none')! as HTMLElement
  expect(none.style.display).toBe('none')
})

test('C19 演示（views 态）：视图三键切换 canvas data-files-view + .on 迁移；清除搜索恢复全树', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{ sup: 'c19-editor-views' }} />
    </div>,
  )
  // 三键实时切换（草案 vm 点击字面：attr 随键、.on 随键）
  const vmButton = (vm: string) => document.querySelector(`#paneFilesHost .vm-btn[data-vm="${vm}"]`)! as HTMLElement
  fireEvent.click(vmButton('compact'))
  expect(document.getElementById('canvas')!.getAttribute('data-files-view')).toBe('compact')
  expect(vmButton('compact').classList.contains('on')).toBe(true)
  expect(vmButton('simple').classList.contains('on')).toBe(false)
  fireEvent.click(vmButton('simple'))
  expect(document.getElementById('canvas')!.getAttribute('data-files-view')).toBe('simple')
  // 清除搜索：query 归空 → .ft-hide 摘除全树 + data-ft-filtered="0" + 清除钮隐藏
  fireEvent.change(document.getElementById('ftSearch')!, { target: { value: '' } })
  expect(fileRow('package.json').classList.contains('ft-hide')).toBe(false)
  expect(document.getElementById('canvas')!.getAttribute('data-ft-filtered')).toBe('0')
  expect(document.getElementById('ftSearchClear')!.hasAttribute('hidden')).toBe(true)
})

test('C19 演示（search 态）：输「zzz」出无匹配空态（display:flex）且全行收起，清空恢复', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{ sup: 'c19-editor-search' }} />
    </div>,
  )
  const none = document.querySelector('#paneFilesHost .sup-ft-none')! as HTMLElement
  expect(none.style.display, '有命中时空态隐藏').toBe('none')
  fireEvent.change(document.getElementById('ftSearch')!, { target: { value: 'zzz' } })
  expect(none.style.display, 'applyFtFilter 字面：q 非空且 hits=0 → flex').toBe('flex')
  expect(document.getElementById('canvas')!.getAttribute('data-ft-filtered')).toBe('1')
  expect([...document.querySelectorAll('#paneFilesHost .trow[data-file]')].every((r) => r.classList.contains('ft-hide')),
    '零命中：全部文件行 .ft-hide').toBe(true)
  fireEvent.change(document.getElementById('ftSearch')!, { target: { value: '' } })
  expect(none.style.display, '清空恢复').toBe('none')
})

test('C19 演示（menu 态）：#ftMenu 静态展开文件变体（4 项 + danger + 分隔线 + data-ftact），位置为标记静态值', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  render(
    <div id="paneFilesHost">
      <FilesSurface demo={{ sup: 'c19-editor-menu' }} />
    </div>,
  )
  const menu = document.getElementById('ftMenu')!
  expect(menu.hasAttribute('data-closed'), 'openSup 字面：菜单态摘掉 data-closed').toBe(false)
  expect(menu.getAttribute('aria-label')).toBe('文件上下文菜单 · src/modules/chat/StreamingMarkdown.tsx')
  expect(menu.style.left).toBe('150px')
  expect(menu.style.top).toBe('120px')
  const items = [...menu.querySelectorAll('[data-ftact]')]
  expect(items.map((b) => b.getAttribute('data-ftact'))).toStrictEqual(['rename', 'del', 'copy', 'download'])
  expect(items[1].classList.contains('danger'), '删除项 .mi.danger').toBe(true)
  expect(menu.querySelectorAll('.menu-sep').length, '分隔线一条（Q5 文件变体）').toBe(1)
  // 非菜单态不渲染菜单元素（views/search 的设计侧 #ftMenu 带 data-closed 隐藏，两侧都被 visibleOnly 跳过）
  cleanup()
  document.body.innerHTML = '<div id="canvas"></div>'
  render(<FilesSurface demo={{ sup: 'c19-editor-views' }} />)
  expect(document.getElementById('ftMenu')).toBeNull()
})

test('C19 canvas 属性通道：卸载摘除自己写的 data-files-view / data-ft-filtered（不碰他人写手）', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  vi.spyOn(console, 'info').mockImplementation(() => {})
  const view = render(
    <div id="paneFilesHost">
      <FilesSurface demo={{ sup: 'c19-editor-search' }} />
    </div>,
  )
  const canvas = document.getElementById('canvas')!
  expect(canvas.getAttribute('data-files-view')).toBe('detailed')
  expect(canvas.getAttribute('data-ft-filtered')).toBe('1')
  view.unmount()
  expect(canvas.hasAttribute('data-files-view'), '卸载摘除（useCanvasAttribute 清理）').toBe(false)
  expect(canvas.hasAttribute('data-ft-filtered')).toBe(false)
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})
