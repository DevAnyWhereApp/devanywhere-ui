// src/m3x/tests/palette.test.tsx —— 第 7 期任务 7：⌘K 空间搜索（Palette，SSOT L1557-1564 DOM +
// L2796-2849 脚本逐函数移植）。计划 Step 1 清单：buildPaletteItems 分区顺序与 SSOT L2796-2818 逐区
// 一致、过滤子串命中与清空、Enter 直达第一个可见、open 时 #svInput 聚焦、每个 go 派发正确回调
// （Bubble 演示无会话时 snack 文案照 SSOT L2803）。Esc ③ 的回调化在 keyboard.test.tsx。
import { cleanup, fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import demo from '@/m3x/generated/demo-data.json'
import { PaletteSearchState } from '@/m3x/fixture/states'
import { Palette, buildPaletteItems, makePaletteProviders, type PaletteFilesData, type PaletteGitSnapshot, type PaletteItem, type PaletteProviders, type PaletteSources } from '@/m3x/overlays/Palette'
import { toConstellationVM, FIXED_TOOLS, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'
import type { LLMProvider } from '@/shared/types'

// ---------------- 演示 VM（generated/demo-data.json = SSOT PROJECTS/TOOLS 字面量同值，见 viewmodels.test） ----------------

type DemoSession = { id: string; t: string; prov: string; st: 'run' | 'idle' | 'attn'; unread: number; msgs: number; a: number; nx: number; ny: number; sub: string }
type DemoProject = { id: string; name: string; a: number; x: number; y: number; w: number; h: number; sessions: DemoSession[] }

const PROJECTS = demo.PROJECTS as DemoProject[]

const VMS: ReadonlyArray<ConstellationVM> = PROJECTS.map((p, i) =>
  toConstellationVM(
    {
      projectId: p.id,
      displayName: p.name,
      fullPath: `/demo/${p.id}`,
      sessions: p.sessions.map((s) => ({
        id: s.id,
        title: s.t,
        summary: s.sub,
        provider: s.prov as LLMProvider,
        messageCount: s.msgs,
        unread: s.unread, // N12：客户端派生计数
      })),
    },
    i,
    { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} }, total: PROJECTS.length },
  ),
)

const SOURCES: PaletteSources = { projects: VMS, tools: FIXED_TOOLS }

// makePaletteProviders 的 spy 依赖（每个用例自建，逐项断言派发；files/gitSnapshot = 8b-4b③ 的
// 两分区数据源成员，缺省 null = 分区空。返回类型走推断——vi.fn 的 mock 类型保真，赋给
// PaletteProductDeps 形参靠结构相容）。
const makeDeps = (currentSession: () => { node: NodeVM; proj: ConstellationVM } | null = () => null) => ({
  constellations: VMS,
  tools: FIXED_TOOLS,
  currentSession,
  newSessionNode: vi.fn(),
  fabTerminal: vi.fn(),
  openSettings: vi.fn(),
  cycleTheme: vi.fn(),
  onBubble: vi.fn(),
  notify: vi.fn(),
  openProject: vi.fn(),
  openNode: vi.fn(),
  openTool: vi.fn(),
  files: null as PaletteFilesData | null,
  gitSnapshot: null as PaletteGitSnapshot | null,
})
type Deps = ReturnType<typeof makeDeps>

const providersOf = (deps: Deps): PaletteProviders => makePaletteProviders(deps)

// 固定装置口径的全分区 providers（Git = SSOT L2810-2813 / 文件 / 提交 = SSOT L2814-2820 字面量，
// go 一律 no-op——固定装置静态对账不点击）。产品侧 8b-4b②/③ 起三分区均已注册（Git 三条同值；
// 文件 / 提交·分支持真实数据行），固定装置用同名键覆盖维持 SSOM 字面值与 no-op go——ov.palette
// 对账 DOM 不变（fixture/states.tsx PaletteState 同款覆盖）。
const withDemoGitFilesCommits = (base: PaletteProviders): PaletteProviders => ({
  ...base,
  git: () => [
    { icon: 'i-fetch', label: '从远程获取', sub: 'fetch', go: () => {} },
    { icon: 'i-pull', label: '拉取', sub: 'pull', go: () => {} },
    { icon: 'i-push', label: '推送', sub: 'push', go: () => {} },
  ],
  files: () => [
    { icon: 'i-file', label: 'src/modules/terminal/TerminalPanel.tsx', sub: '打开', go: () => {} },
    { icon: 'i-file', label: 'src/modules/github-board/GithubBoardPanel.tsx', sub: '打开', go: () => {} },
  ],
  commits: () => [
    { icon: 'i-commit', label: 'a3f21c7 fix: 流式渲染抖动', sub: 'commit', go: () => {} },
    { icon: 'i-branch', label: 'main', sub: '当前', go: () => {} },
    { icon: 'i-branch', label: 'feat/terminal-v2', sub: '↑2↓1', go: () => {} },
  ],
})

// ---------------- buildPaletteItems：分区顺序与 SSOT L2796-2818 逐区一致 ----------------

const sectionsOf = (entries: ReadonlyArray<PaletteItem | { sec: string }>): string[] =>
  entries.flatMap((en) => ('sec' in en && !('label' in en) ? [en.sec] : []))

test('buildPaletteItems：分区顺序与 SSOT L2796-2818 逐区一致（操作/星座 · 项目/会话节点/工具节点/Git/文件/提交 · 分支）', () => {
  const entries = buildPaletteItems(withDemoGitFilesCommits(providersOf(makeDeps())), SOURCES)
  expect(sectionsOf(entries)).toStrictEqual([
    '操作',
    '星座 · 项目',
    '会话节点',
    '工具节点 · devanywhere-ui',
    'Git',
    '文件',
    '提交 · 分支',
  ])
})

test('buildPaletteItems：操作区 5 项，icon/label/sub 与 SSOT L2799-2803 逐字一致', () => {
  const entries = buildPaletteItems(providersOf(makeDeps()), SOURCES)
  const start = entries.findIndex((en) => 'label' in en) // 第一个条目紧跟「操作」分区（index 1）
  const ops = entries.slice(start, start + 5) as PaletteItem[]
  expect(ops.map((it) => [it.icon, it.label, it.sub])).toStrictEqual([
    ['i-add', '新建会话节点', '画布'],
    ['i-sqterm', '新建终端', 'Terminal v2'],
    ['i-gear', '打开设置', '8 节'],
    ['i-palette', '切换主题', 'spring/sky/lime/lilac'],
    ['i-bubble', 'Bubble 演示', 'Bubbles 多任务'],
  ])
})

test('buildPaletteItems：星座 · 项目（sub = <N> 会话）、会话节点（sub = 所属项目名）、工具节点（FIXED_TOOLS 的 icon/name/sub）', () => {
  const entries = buildPaletteItems(providersOf(makeDeps()), SOURCES)
  const texts = entries.filter((en): en is PaletteItem => 'label' in en)
  const projStart = texts.findIndex((it) => it.icon === 'i-folder-open')
  expect(texts.slice(projStart, projStart + 3).map((it) => [it.icon, it.label, it.sub])).toStrictEqual([
    ['i-folder-open', 'devanywhere-ui', '3 会话'],
    ['i-folder-open', 'PeerToPeer-net', '4 会话'],
    ['i-folder-open', 'DemoDocs 文档', '2 会话'],
  ])
  const sessStart = projStart + 3
  expect(texts.slice(sessStart, sessStart + 9).map((it) => [it.icon, it.label, it.sub])).toStrictEqual([
    ['i-claude', '修复 Chat 流式 Markdown 抖动', 'devanywhere-ui'],
    ['i-claude', '升级 Vite 到 7.0', 'devanywhere-ui'],
    ['i-zcode', '重构 Quick Settings 抽屉', 'devanywhere-ui'],
    ['i-claude', 'NAT 穿透：ICE 候选超时', 'PeerToPeer-net'],
    ['i-zcode', '信令 relay 重连风暴排查', 'PeerToPeer-net'],
    ['i-claude', 'WebRTC 数据通道分片传输', 'PeerToPeer-net'],
    ['i-chat', 'P2P 引擎 v2.4 灰度放量', 'PeerToPeer-net'],
    ['i-zcode', '关卡循环设计文档重写', 'DemoDocs 文档'],
    ['i-claude', '物理参数平衡表整理', 'DemoDocs 文档'],
  ])
  const toolStart = sessStart + 9
  expect(texts.slice(toolStart, toolStart + 5).map((it) => [it.icon, it.label, it.sub])).toStrictEqual(
    FIXED_TOOLS.map((t) => [t.icon, t.name, t.sub]),
  )
})

test('产品 providers 注册三分区（8b-4b② Git + 8b-4b③ 文件/提交·分支——分区标题无条件穿插；无数据 = 分区空，不显示假数据）', () => {
  const deps = makeDeps()
  const providers = providersOf(deps)
  // Git 分区三条：icon/label/sub 与 SSOT L2810-2813 逐字一致，go 派发 openTool('git')（不带项目，
  // nav 缺省——SSOT 同参；原型的「演示」snack 文案不进产品）。
  expect(providers.git).toBeDefined()
  // 文件 / 提交 · 分支两分区（8b-4b③）恒注册：deps 无数据 → 空数组（buildPaletteItems 只出分区
  // 标题——「拿不到 = 分区空（只有标题）」，规则五②）。
  expect(providers.files).toBeDefined()
  expect(providers.commits).toBeDefined()
  const entries = buildPaletteItems(providers, SOURCES)
  expect(sectionsOf(entries)).toStrictEqual(['操作', '星座 · 项目', '会话节点', '工具节点 · devanywhere-ui', 'Git', '文件', '提交 · 分支'])
  expect((providers.files as () => PaletteItem[])()).toStrictEqual([])
  expect((providers.commits as () => PaletteItem[])()).toStrictEqual([])
  const gitItems = (providers.git as () => PaletteItem[])()
  expect(gitItems.map((it) => [it.icon, it.label, it.sub])).toStrictEqual([
    ['i-fetch', '从远程获取', 'fetch'],
    ['i-pull', '拉取', 'pull'],
    ['i-push', '推送', 'push'],
  ])
  gitItems.forEach((it) => it.go())
  expect(deps.openTool.mock.calls).toStrictEqual([['git'], ['git'], ['git']])
})

test('文件分区（8b-4b③）：行形状 i-file/路径/打开（SSOT L2814-2815 逐字），go 派发 openTool("files", 上下文项目)；条目上限 50', () => {
  const deps = makeDeps()
  deps.files = { projectId: 'dui', paths: Array.from({ length: 52 }, (_, i) => `src/mod/file-${i}.ts`) }
  const items = (providersOf(deps).files as () => PaletteItem[])()
  expect(items).toHaveLength(50) // 上限口径：文件 50（PALETTE_FILES_CAP）
  expect(items[0]).toMatchObject({ icon: 'i-file', label: 'src/mod/file-0.ts', sub: '打开' })
  items.forEach((it) => it.go())
  expect(deps.openTool.mock.calls, '每行 go 派发 openTool("files", 上下文项目)').toStrictEqual(
    Array.from({ length: 50 }, () => ['files', 'dui']),
  )
})

test('提交 · 分支分区（8b-4b③）：提交行 = i-commit/短hash+首行/commit（go 带 history hint）+ 分支行 = i-branch/名/当前（仅当前分支）；提交上限 10', () => {
  const deps = makeDeps()
  deps.gitSnapshot = {
    projectId: 'dui',
    currentBranch: 'main',
    localBranches: ['main', 'feat/a', 'feat/b'],
    commits: Array.from({ length: 12 }, (_, i) => ({ hash: `abc123${i}def456`, message: `feat: 提交 ${i}\n\n正文段` })),
  }
  const items = (providersOf(deps).commits as () => PaletteItem[])()
  // 提交行 10（上限口径：提交 10）+ 当前分支行 1 = 11；非当前分支不出行（〔仅当前分支〕——
  // 非当前分支没有真实 ahead/behind，不造假 sub）。
  expect(items).toHaveLength(11)
  expect(items[0]).toMatchObject({ icon: 'i-commit', label: 'abc1230 feat: 提交 0', sub: 'commit' })
  expect(items[10]).toMatchObject({ icon: 'i-branch', label: 'main', sub: '当前' })
  items.slice(0, 10).forEach((it) => it.go())
  expect(deps.openTool.mock.calls, '提交行 go = openTool("git", 项目, { gitView: "history" })（SSOT L2818 的 switchGitView 语义）').toStrictEqual(
    Array.from({ length: 10 }, () => ['git', 'dui', { gitView: 'history' }]),
  )
  items[10]!.go()
  expect(deps.openTool.mock.calls[10], '分支行 go = openTool("git", 项目)（不带 hint）').toStrictEqual(['git', 'dui'])
})

test('buildPaletteItems：Git / 文件 / 提交 · 分支（fixture 演示口径）的条目与 SSOT L2810-2820 逐字一致', () => {
  const entries = buildPaletteItems(withDemoGitFilesCommits(providersOf(makeDeps())), SOURCES)
  const texts = entries.filter((en): en is PaletteItem => 'label' in en)
  const gitStart = texts.findIndex((it) => it.icon === 'i-fetch')
  expect(texts.slice(gitStart).map((it) => [it.icon, it.label, it.sub])).toStrictEqual([
    ['i-fetch', '从远程获取', 'fetch'],
    ['i-pull', '拉取', 'pull'],
    ['i-push', '推送', 'push'],
    ['i-file', 'src/modules/terminal/TerminalPanel.tsx', '打开'],
    ['i-file', 'src/modules/github-board/GithubBoardPanel.tsx', '打开'],
    ['i-commit', 'a3f21c7 fix: 流式渲染抖动', 'commit'],
    ['i-branch', 'main', '当前'],
    ['i-branch', 'feat/terminal-v2', '↑2↓1'],
  ])
})

// ---------------- DOM（SSOT L1557-1564 + L2821-2826 渲染段） ----------------

// SSOT L2823-2824 模板手抄（React 序列化形态：<use> 带闭合标签、style 对象序列化为 display:flex）。
// open 后 togglePalette(true) 跑过一次空过滤（SSOT L2843-2845），每个条目都带 style="display:flex"。
const svSec = (t: string) => `<div class="sv-sec">${t}</div>`
const svItem = (pi: number, icon: string, label: string, sub: string) =>
  `<button class="sv-item" data-pi="${pi}" style="display:flex"><svg class="ic"><use href="#${icon}"></use></svg>${label}<span class="sub">${sub}</span></button>`

const OPS_ITEMS = [
  svItem(1, 'i-add', '新建会话节点', '画布'),
  svItem(2, 'i-sqterm', '新建终端', 'Terminal v2'),
  svItem(3, 'i-gear', '打开设置', '8 节'),
  svItem(4, 'i-palette', '切换主题', 'spring/sky/lime/lilac'),
  svItem(5, 'i-bubble', 'Bubble 演示', 'Bubbles 多任务'),
].join('')

// C18 任务 8b（sup-01 L3546-3550 逐字）：.sv-modes 四胶囊。aria-selected 随受控 mode（缺省
// nodes → 首枚 true）；胶囊不带 on 类——点亮样式来自 #canvas[data-sup] 的切片规则。
const SV_MODES =
  '<div class="sv-modes" role="tablist" aria-label="搜索范围">'
  + '<button class="ppill" role="tab" data-svmode="nodes" aria-selected="true">画布节点</button>'
  + '<button class="ppill" role="tab" data-svmode="recent" aria-selected="false">最近对话</button>'
  + '<button class="ppill" role="tab" data-svmode="content" aria-selected="false">对话内容</button>'
  + '<button class="ppill" role="tab" data-svmode="archived" aria-selected="false">已归档</button>'
  + '</div>'

test('Palette DOM 逐字符对照 SSOT：#searchview.open、.sv-bar（搜索图标 + #svInput + .kbd Esc）、.sv-modes 四胶囊（sup-01 L3546-3550）、#svBody 分区与条目、data-pi 为含分区标题的扁平下标', () => {
  const html = renderToStaticMarkup(
    <Palette open providers={withDemoGitFilesCommits(providersOf(makeDeps()))} sources={SOURCES} onToggle={() => {}} />,
  )
  const body = [
    svSec('操作'), OPS_ITEMS,
    svSec('星座 · 项目'), svItem(7, 'i-folder-open', 'devanywhere-ui', '3 会话'), svItem(8, 'i-folder-open', 'PeerToPeer-net', '4 会话'), svItem(9, 'i-folder-open', 'DemoDocs 文档', '2 会话'),
    svSec('会话节点'), svItem(11, 'i-claude', '修复 Chat 流式 Markdown 抖动', 'devanywhere-ui'), svItem(12, 'i-claude', '升级 Vite 到 7.0', 'devanywhere-ui'), svItem(13, 'i-zcode', '重构 Quick Settings 抽屉', 'devanywhere-ui'), svItem(14, 'i-claude', 'NAT 穿透：ICE 候选超时', 'PeerToPeer-net'), svItem(15, 'i-zcode', '信令 relay 重连风暴排查', 'PeerToPeer-net'), svItem(16, 'i-claude', 'WebRTC 数据通道分片传输', 'PeerToPeer-net'), svItem(17, 'i-chat', 'P2P 引擎 v2.4 灰度放量', 'PeerToPeer-net'), svItem(18, 'i-zcode', '关卡循环设计文档重写', 'DemoDocs 文档'), svItem(19, 'i-claude', '物理参数平衡表整理', 'DemoDocs 文档'),
    svSec('工具节点 · devanywhere-ui'), svItem(21, 'i-sqterm', 'Terminal', 'v2 · 2 个标签 · zsh/bash'), svItem(22, 'i-folder', 'Files', '树 + 编辑器 · 6 个改动文件'), svItem(23, 'i-branch', 'Git', '四视图 · feat/terminal-v2 ↑2↓1'), svItem(24, 'i-board', '看板', 'GitHub Issues · Open 5 · Closed 3'), svItem(25, 'i-stats', 'Stats', 'bundled 插件节点'),
    svSec('Git'), svItem(27, 'i-fetch', '从远程获取', 'fetch'), svItem(28, 'i-pull', '拉取', 'pull'), svItem(29, 'i-push', '推送', 'push'),
    svSec('文件'), svItem(31, 'i-file', 'src/modules/terminal/TerminalPanel.tsx', '打开'), svItem(32, 'i-file', 'src/modules/github-board/GithubBoardPanel.tsx', '打开'),
    svSec('提交 · 分支'), svItem(34, 'i-commit', 'a3f21c7 fix: 流式渲染抖动', 'commit'), svItem(35, 'i-branch', 'main', '当前'), svItem(36, 'i-branch', 'feat/terminal-v2', '↑2↓1'),
  ].join('')
  expect(html).toBe(
    '<div id="searchview" class="open">'
    + '<div class="sv-bar"><svg class="ic s20" style="color:var(--on-surface-var)"><use href="#i-search"></use></svg>'
    + '<input id="svInput" placeholder="空间搜索：输入过滤节点名，回车 zoom 直达…" aria-label="空间搜索" value=""/>'
    + '<span class="kbd">Esc</span></div>'
    + SV_MODES
    + '<div class="sv-body" id="svBody">' + body + '</div></div>',
  )
})

test('关闭态：#searchview 不带 .open（CSS 整层隐藏），Esc ③ 的 DOM 检测依据保持', () => {
  const html = renderToStaticMarkup(
    <Palette open={false} providers={providersOf(makeDeps())} sources={SOURCES} onToggle={() => {}} />,
  )
  expect(html.startsWith('<div id="searchview">')).toBe(true)
  expect(html).not.toContain('class="open')
})

// ---------------- 过滤（paletteFilter L2834-2839）与 Enter（L2847-2849） ----------------

const renderOpen = (deps: Deps = makeDeps()) => {
  const onToggle = vi.fn()
  const h = render(<Palette open providers={providersOf(deps)} sources={SOURCES} onToggle={onToggle} />)
  const input = document.getElementById('svInput')
  if (!input) throw new Error('#svInput 未渲染')
  return { h, onToggle, deps, input: input as HTMLInputElement }
}

test('过滤：子串命中（q.trim().toLowerCase() 对条目 textContent 的子串匹配）与清空（命中 flex / 不命中 none）', () => {
  const { input } = renderOpen()
  const items = () => [...document.querySelectorAll('#svBody .sv-item')] as HTMLButtonElement[]
  expect(items().every((el) => el.style.display === 'flex'), '空查询全显示（开时重跑的空过滤）').toBe(true)
  fireEvent.change(input, { target: { value: ' Vite ' } })
  const hits = items().filter((el) => el.style.display !== 'none')
  expect(hits.map((el) => el.getAttribute('data-pi'))).toStrictEqual(['12']) // 升级 Vite 到 7.0
  expect(items().filter((el) => el.style.display === 'none').length).toBe(24) // 产品 providers 共 25 条目（Git 3 条在场；files/commits 无数据 = 分区空不加条目）
  fireEvent.change(input, { target: { value: '' } })
  expect(items().every((el) => el.style.display === 'flex'), '清空后全显示').toBe(true)
})

test('Enter：触发第一个未隐藏条目（先 onToggle(false) 再 go，SSOT paletteGo L2829-2833）；无命中时不动作', () => {
  const deps = makeDeps()
  const { onToggle, input } = renderOpen(deps)
  fireEvent.change(input, { target: { value: '信令' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onToggle.mock.calls, '先关面板（状态关闭）').toStrictEqual([[false]])
  expect(deps.openNode.mock.calls).toStrictEqual([['p2p-2']])
  expect(onToggle.mock.invocationCallOrder[0]).toBeLessThan(deps.openNode.mock.invocationCallOrder[0])
  expect(deps.openProject.mock.calls.length).toBe(0)
  expect(deps.openTool.mock.calls.length).toBe(0)

  fireEvent.change(input, { target: { value: 'zzz 不存在' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onToggle.mock.calls.length, '无命中：连 toggle 都不调（SSOT 的 if(first)）').toBe(1)
  expect(deps.openNode.mock.calls.length).toBe(1)
})

test('点击条目：data-pi 命中各自的 go（项目 openProject / 工具 openTool 第二参 = 第一个项目）', () => {
  const deps = makeDeps()
  const { onToggle } = renderOpen(deps)
  fireEvent.click(document.querySelector('[data-pi="8"]')!) // 星座 · 项目第 2 项
  expect(deps.openProject.mock.calls).toStrictEqual([['p2p']])
  expect(onToggle.mock.calls).toStrictEqual([[false]])
  fireEvent.click(document.querySelector('[data-pi="23"]')!) // 工具节点第 3 项（git）
  expect(deps.openTool.mock.calls).toStrictEqual([['git', 'dui']])
  expect(deps.openProject.mock.calls.length).toBe(1)
})

test('操作区 go 逐项派发（新建会话/新建终端/打开设置/切换主题）', () => {
  const deps = makeDeps()
  renderOpen(deps)
  for (const [pi, spy] of [
    [1, deps.newSessionNode],
    [2, deps.fabTerminal],
    [3, deps.openSettings],
    [4, deps.cycleTheme],
  ] as const) {
    fireEvent.click(document.querySelector(`[data-pi="${pi}"]`)!)
    expect(spy.mock.calls.length, `data-pi=${pi} 派发一次`).toBe(1)
  }
})

test('Bubble 演示：当前无会话节点时 notify 文案照 SSOT L2803（先进入一个会话节点）；有节点时派发 onBubble', () => {
  const empty = makeDeps(() => null)
  const first = renderOpen(empty)
  fireEvent.click(document.querySelector('[data-pi="5"]')!)
  expect(empty.notify.mock.calls).toStrictEqual([['先进入一个会话节点']])
  expect(empty.onBubble.mock.calls.length).toBe(0)
  first.h.unmount() // 两份 #searchview 不能同时在 DOM（重复 id，点击会落在第一份上）

  const node = VMS[0].sessions[0]
  const withSession = makeDeps(() => ({ node, proj: VMS[0] }))
  renderOpen(withSession)
  fireEvent.click(document.querySelector('[data-pi="5"]')!)
  expect(withSession.onBubble.mock.calls).toStrictEqual([[node, VMS[0]]])
  expect(withSession.notify.mock.calls.length).toBe(0)
})

// ---------------- open 时清空输入 + 聚焦 #svInput（togglePalette L2841-2846 的 React 化） ----------------

test('open 翻转：开时清空输入（过滤随之复位）并聚焦 #svInput；关闭态不抢焦点', () => {
  const deps = makeDeps()
  const onToggle = vi.fn()
  const h = render(<Palette open={false} providers={providersOf(deps)} sources={SOURCES} onToggle={onToggle} />)
  expect(document.activeElement, '关闭态不抢焦点').not.toBe(document.getElementById('svInput'))

  const inputEl = () => {
    const el = document.getElementById('svInput')
    if (!el) throw new Error('#svInput 未渲染')
    return el as HTMLInputElement
  }
  // 开 → 聚焦 + 空过滤
  h.rerender(<Palette open providers={providersOf(deps)} sources={SOURCES} onToggle={onToggle} />)
  expect(document.activeElement).toBe(inputEl())
  // 输入留下过滤态
  fireEvent.change(inputEl(), { target: { value: 'vite' } })
  expect(([...document.querySelectorAll('#svBody .sv-item')].filter((el) => (el as HTMLElement).style.display === 'none')).length).toBeGreaterThan(0)
  // 关 → 开：输入清空、过滤复位（SSOT L2845：value='' + paletteFilter('')）
  h.rerender(<Palette open={false} providers={providersOf(deps)} sources={SOURCES} onToggle={onToggle} />)
  h.rerender(<Palette open providers={providersOf(deps)} sources={SOURCES} onToggle={onToggle} />)
  expect(inputEl().value).toBe('')
  expect([...document.querySelectorAll('#svBody .sv-item')].every((el) => (el as HTMLElement).style.display === 'flex'), '重开跑空过滤').toBe(true)
})

// ---------------- C18 任务 8b：.sv-modes 四模式（sup-01 L3546-3574） ----------------

// sup-01 同值演示数据（fixture/states.tsx 的 SV_MODE_DEMO 同源；测试本地最小副本）。
const MODE_DEMO = {
  recent: {
    items: [
      { sessionId: 'r1', icon: 'i-claude', label: '修复 Chat 流式 Markdown 抖动', sub: 'devanywhere-ui · 2 分钟前', go: () => {} },
      { sessionId: 'r2', icon: 'i-zcode', label: '重构 Quick Settings 抽屉', sub: 'devanywhere-ui · 1 小时前', go: () => {} },
    ],
    hasMore: true,
  },
  archived: {
    sessions: [
      { id: 'a1', icon: 'i-claude', label: '调研：流式渲染的帧预算', sub: 'devanywhere-ui', onRestore: () => {} },
    ],
    projects: [
      { id: 'p1', icon: 'i-folder', label: 'DemoDocs 文档', sub: '2 个会话', onRestore: () => {} },
    ],
  },
}

test('模式胶囊：四枚 data-svmode（sup-01 逐字）、aria-selected 随受控 mode、点击回抛 onModeChange', () => {
  const onModeChange = vi.fn()
  render(<Palette open mode="recent" onModeChange={onModeChange} providers={providersOf(makeDeps())} sources={SOURCES} onToggle={() => {}} />)
  const pills = [...document.querySelectorAll<HTMLElement>('.sv-modes [data-svmode]')]
  expect(pills.map((p) => p.getAttribute('data-svmode'))).toStrictEqual(['nodes', 'recent', 'content', 'archived'])
  expect(pills.map((p) => p.getAttribute('aria-selected'))).toStrictEqual(['false', 'true', 'false', 'false'])
  expect(pills.map((p) => p.textContent)).toStrictEqual(['画布节点', '最近对话', '对话内容', '已归档'])
  fireEvent.click(pills[2])
  expect(onModeChange.mock.calls).toStrictEqual([['content']])
})

test('已归档模式：.sup-sv-archived 两组（已归档的会话 / 已归档的项目）+ 行内「恢复」派发（面板不关）；画布节点条目不带内联 display（切片规则隐藏，两侧同机制）', () => {
  const onToggle = vi.fn()
  const restoreS = vi.fn()
  const restoreP = vi.fn()
  render(
    <Palette
      open mode="archived" onModeChange={() => {}}
      modeData={{ archived: { sessions: [{ ...MODE_DEMO.archived.sessions[0], onRestore: restoreS }], projects: [{ ...MODE_DEMO.archived.projects[0], onRestore: restoreP }] } }}
      providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle}
    />,
  )
  const block = document.querySelector('.sup-sv-archived')
  if (!block) throw new Error('.sup-sv-archived 未渲染')
  const secs = [...block.querySelectorAll('.sv-sec')].map((s) => s.textContent)
  expect(secs).toStrictEqual(['已归档的会话', '已归档的项目'])
  const items = [...block.querySelectorAll('.sv-item')]
  expect(items.map((i) => i.querySelector('use')?.getAttribute('href'))).toStrictEqual(['#i-claude', '#i-folder'])
  expect(items.map((i) => i.textContent)).toStrictEqual(['调研：流式渲染的帧预算恢复devanywhere-ui', 'DemoDocs 文档恢复2 个会话'])
  fireEvent.click(items[0].querySelector('.sv-act .btn')!)
  expect(restoreS.mock.calls.length, '会话行的「恢复」派发 onRestore（id 由闭包携带，回调不接事件参）').toBe(1)
  fireEvent.click(items[1].querySelector('.sv-act .btn')!)
  expect(restoreP.mock.calls.length, '项目行的「恢复」派发 onRestore').toBe(1)
  expect(onToggle.mock.calls.length, '恢复不关面板（行消失即反馈）').toBe(0)
  // 画布节点条目仍在 DOM（对账同构），但无内联 display——隐藏交给 data-sup 的切片规则
  const nodeItem = document.querySelector('#svBody > .sv-item') as HTMLElement | null
  expect(nodeItem).not.toBeNull()
  expect(nodeItem!.getAttribute('style')).toBeNull()
})

test('最近对话模式：.sup-sv-recent 行（icon/label/sub）+ 「加载更早的对话」随 hasMore、点击派发 onLoadEarlier；行点击先关面板再 go', () => {
  const onToggle = vi.fn()
  const go = vi.fn()
  const loadEarlier = vi.fn()
  const h = render(
    <Palette
      open mode="recent" onModeChange={() => {}}
      modeData={{ recent: { items: [{ ...MODE_DEMO.recent.items[0], go }], hasMore: true, onLoadEarlier: loadEarlier } }}
      providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle}
    />,
  )
  const block = document.querySelector('.sup-sv-recent')
  if (!block) throw new Error('.sup-sv-recent 未渲染')
  expect(block.querySelector('.sv-sec')?.textContent).toBe('最近对话 · 跨项目')
  const rows = [...block.querySelectorAll(':scope > .sv-item')]
  expect(rows).toHaveLength(2)
  expect(rows[0].querySelector('.sub')?.textContent).toBe('devanywhere-ui · 2 分钟前')
  expect(rows[1].textContent).toBe('加载更早的对话')
  fireEvent.click(rows[1])
  expect(loadEarlier.mock.calls.length).toBe(1)
  fireEvent.click(rows[0])
  expect(onToggle.mock.calls, '行点击先关面板（paletteGo 同款纪律）').toStrictEqual([[false]])
  expect(go.mock.calls.length).toBe(1)
  // hasMore=false：分页行不渲染
  h.rerender(
    <Palette
      open mode="recent" onModeChange={() => {}}
      modeData={{ recent: { items: MODE_DEMO.recent.items, hasMore: false } }}
      providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle}
    />,
  )
  expect([...document.querySelectorAll('.sup-sv-recent > .sv-item')]).toHaveLength(2)
})

test('对话内容模式：.sv-sum 汇总（找到 N 条匹配 · 扫描了 M 个项目 + 耗时 chip）+ 会话分组 .sv-hit（.sv-hl 高亮段 + sub）；点击先关面板再 go；无数据不渲染（BLOCKED 期不显示假数据）', () => {
  const onToggle = vi.fn()
  const go = vi.fn()
  const h = render(
    <Palette
      open mode="content" onModeChange={() => {}}
      modeData={{
        content: {
          matched: 7, scanned: 3, elapsed: '0.4 秒',
          groups: [{
            sec: '修复 Chat 流式 Markdown 抖动 · devanywhere-ui',
            hits: [{
              parts: [{ text: '…composer 里' }, { text: '流式渲染', hl: true }, { text: ' Markdown 时整块高度抖动…' }],
              sub: '第 1 条 · 你', go,
            }],
          }],
        },
      }}
      providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle}
    />,
  )
  const block = document.querySelector('.sup-sv-content')
  if (!block) throw new Error('.sup-sv-content 未渲染')
  expect(block.querySelector('.sv-sum span')?.textContent).toBe('找到 7 条匹配 · 扫描了 3 个项目')
  // 汇总行必须是单文本节点（模板字面量）：JSX 插值会把数字拆成多个 text node，Blink 按 run
  // 排版、在 run 边界取整，宽度与设计侧（单文本节点）差 1/64px——parity W2 的 width 会翻
  // （批 8b 门禁实测：170.171875 vs 170.1875，两侧 canvas measureText 同值 170.16796875）。
  const sumSpan = block.querySelector('.sv-sum > span')!
  expect(sumSpan.childNodes.length, '汇总行拆成多个 text node → 排版分 run 取整，宽度与设计侧分叉').toBe(1)
  expect(sumSpan.childNodes[0].nodeType).toBe(3)
  expect(block.querySelector('.sv-sum .statuschip')?.textContent).toBe('0.4 秒')
  const hit = block.querySelector('.sv-hit')!
  expect(hit.querySelector('.sh-t .sv-hl')?.textContent).toBe('流式渲染')
  expect(hit.querySelector('.sub')?.textContent).toBe('第 1 条 · 你')
  fireEvent.click(hit)
  expect(onToggle.mock.calls).toStrictEqual([[false]])
  expect(go.mock.calls.length).toBe(1)
  // 无 content 数据（产品 BLOCKED 期）：整块不渲染——模式胶囊仍可切（回抛回调）
  h.rerender(
    <Palette open mode="content" onModeChange={() => {}} providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle} />,
  )
  expect(document.querySelector('.sup-sv-content')).toBeNull()
})

test('非画布节点模式：Enter 不派发条目（SSOT 的 Enter 直达语义定义在 PAL 条目上）；切回 nodes 恢复内联 display 过滤', () => {
  const onToggle = vi.fn()
  const h = render(
    <Palette open mode="recent" onModeChange={() => {}} modeData={{ recent: { items: [], hasMore: false } }}
      providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle} />,
  )
  const input = document.getElementById('svInput') as HTMLInputElement
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onToggle.mock.calls.length, '模式态 Enter 不动作').toBe(0)

  h.rerender(
    <Palette open mode="nodes" onModeChange={() => {}} providers={providersOf(makeDeps())} sources={SOURCES} onToggle={onToggle} />,
  )
  const items = () => [...document.querySelectorAll('#svBody > .sv-item')] as HTMLButtonElement[]
  expect(items().every((el) => el.style.display === 'flex'), '画布节点模式恢复空过滤的内联样式').toBe(true)
})

// 门禁回归锚（批 8b parity 36 例 W2 失败的根因修复）：c18-search-* 固定装置挂载后输入框不带焦点。
// Palette 的「open 翻转聚焦」是 SSOT L2845 togglePalette 的语义（ov.palette 两侧都聚焦，必须保留）；
// c18-search-* 的设计侧 openSup 不聚焦——sup-01 L74 的全局 :focus-visible 规则（outline +
// outline-offset + border-radius:6px）只会在带焦点的输入框上生效，固定装置必须如实呈现
// 「胶囊点击后」的无焦点状态，两侧才同构。
test('PaletteSearchState：挂载后 #svInput 无焦点（openSup 不聚焦的设计侧同构）', () => {
  render(<PaletteSearchState variant="archived" />)
  const input = document.getElementById('svInput') as HTMLInputElement
  expect(
    document.activeElement === input,
    '输入框带焦点 → :focus-visible 的 border-radius/outline-offset 增益，openSup 的设计侧没有',
  ).toBe(false)
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})
