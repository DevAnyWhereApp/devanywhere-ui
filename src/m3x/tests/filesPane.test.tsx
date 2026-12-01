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
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, fireEvent, render } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, test, vi } from 'vitest'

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
  assert.equal(
    html,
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
  assert.equal(groupOf('chat').classList.contains('open'), true)
  assert.equal(groupOf('composer').classList.contains('open'), false)
  // 点 chat 的 kg → chat 收起（composer 不受牵连）
  fireEvent.click(kgButton('chat'))
  assert.equal(groupOf('chat').classList.contains('open'), false)
  assert.equal(groupOf('composer').classList.contains('open'), false, '相邻组不受牵连')
  // 再点 → 展开
  fireEvent.click(kgButton('chat'))
  assert.equal(groupOf('chat').classList.contains('open'), true)
  // 点 composer 的 kg → 关闭组展开
  fireEvent.click(kgButton('composer'))
  assert.equal(groupOf('composer').classList.contains('open'), true)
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
  assert.equal(document.getElementById('canvas')!.getAttribute('data-files'), 'editor', 'L2726：compact 打开文件设 data-files')
  assert.equal(fileRow('src/modules/chat/StreamingMarkdown.tsx').classList.contains('sel'), false, '.sel 从初始行摘除')
  assert.equal(fileRow('src/modules/chat/MessageList.tsx').classList.contains('sel'), true, '.sel 落到点击行')
  const edFile = document.getElementById('edFile')!
  assert.equal(edFile.textContent, 'src/modules/chat/MessageList.tsx')
  assert.equal(edFile.getAttribute('title'), 'src/modules/chat/MessageList.tsx')
  assert.ok(
    infoSpy.mock.calls.some((call) => String(call[0]).includes('打开 src/modules/chat/MessageList.tsx（演示样例内容）')),
    'SSOT L2727 的 snack 文案走 console.info（snackbar 本体随第 7 期 7.5 并轨）',
  )
  // .editor 与 #edBack 在 DOM（切片规则放出，见下一条切片断言）
  assert.ok(document.querySelector('.editor'))
  assert.ok(document.getElementById('edBack'))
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
  assert.equal(document.getElementById('canvas')!.getAttribute('data-files'), 'editor')
  fireEvent.click(document.getElementById('edBack')!)
  assert.equal(document.getElementById('canvas')!.hasAttribute('data-files'), false, 'L2283：返回即摘属性')
  assert.equal(fileRow('src/modules/chat/MessageList.tsx').classList.contains('sel'), true, '选中行保留')
  assert.equal(document.getElementById('edFile')!.textContent, 'src/modules/chat/MessageList.tsx', '#edFile 保留')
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
  assert.equal(fileRow('src/shared/types.ts').classList.contains('sel'), true)
  assert.equal(
    document.getElementById('canvas')!.hasAttribute('data-files'),
    false,
    'expanded 打开文件不替换树（SSOT 字面行为）',
  )
  // 属性一旦在场（无论哪一档），s08 切片规则两档同效——规则本身不带 data-size 作用域（L516-517）
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s08-files.css'), 'utf8')
  assert.ok(css.includes('#canvas[data-files="editor"] .ftree{display:none}'), '树隐藏规则在场（两档同效）')
  assert.ok(css.includes('#canvas[data-files="editor"] .editor{display:flex}'), '编辑器放出规则在场（两档同效）')
  assert.ok(!css.includes('[data-files="editor"][data-size'), '规则未被 compact 作用域收窄')
})

test('s08-files.css：.ed-back 仅 compact 档放出（L527-528），.ed-code 容器令牌与派生表对账锚点一致（L521）', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s08-files.css'), 'utf8')
  assert.ok(css.includes('.ed-back{display:none}'))
  assert.ok(css.includes('#canvas[data-size="compact"] .ed-back{display:grid}'), '返回钮仅 compact 可见')
  // 对账锚点逐值（L521）：容器 mono 12px/1.75 + 前景 on-surface——与 editorTheme 的映射表注释同源
  assert.ok(css.includes('.ed-code{flex:1;overflow:auto;padding:12px 14px 24px;font-family:var(--font-mono);font-size:12px;line-height:1.75;white-space:pre;color:var(--on-surface)}'))
})

// ---------------- deriveCodeMirrorTheme：手写映射表逐项断言（Review Focus 1） ----------------

test('deriveCodeMirrorTheme 逐项断言：keyword→--secondary 粗体、string→--tertiary、comment/行号→--on-surface-var、正文 on-surface mono 12px/1.75', () => {
  const spec = codeMirrorThemeSpec(CSS_CODE_TOKENS)
  // L521 容器令牌（对账锚点）：.ed-code 的 mono 12px/1.75 + 前景
  assert.deepEqual(spec['&'], {
    color: 'var(--on-surface)',
    fontFamily: 'var(--font-mono)',
    fontSize: '12px',
    lineHeight: '1.75',
  })
  // L523 .k：keyword → --secondary 粗体
  assert.deepEqual(spec['.cm-keyword'], { color: 'var(--secondary)', fontWeight: '700' })
  // L524 .s：string → --tertiary
  assert.deepEqual(spec['.cm-string'], { color: 'var(--tertiary)' })
  // L525 .c：comment → --on-surface-var 斜体
  assert.deepEqual(spec['.cm-comment'], { color: 'var(--on-surface-var)', fontStyle: 'italic' })
  // L522 .ln：行号 → --on-surface-var
  assert.deepEqual(spec['.cm-lineNumbers .cm-gutterElement'], { color: 'var(--on-surface-var)' })

  // 映射表包成 CodeMirror Extension（EditorView.theme + classHighlighter 高亮接管）
  const theme = deriveCodeMirrorTheme(CSS_CODE_TOKENS)
  assert.ok(theme, 'deriveCodeMirrorTheme 返回非空 Extension')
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
  assert.ok(document.querySelector('#pane-files .fileswrap'), 'FilesSurface 经 PanePortal 挂进 #pane-files')
  assert.ok(document.querySelector('#pane-files .ftree-list'), '树在 pane 里')
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})
