// src/m3x/tests/orbitView.test.tsx —— 第 4 期任务 1：Medium 轨道视图（renderOrbit L2103-2132 /
// orbitDetail L2133-2145 的 React 化，套进静态骨架 L1123-1129）。期望 HTML 串是从 SSOT 模板
// 逐字符手抄的（React 序列化形态：<use> 带闭合标签、无值属性写 =""）；详情态由真实 click 驱动
// 组件内部 state（l1.project「走引擎」同一纪律，不手写 class 冒充）；panein 重启只写 style，
// 不进比对（对账里由 harness 的 freeze() 经 getAnimations().finish() 推到终态）。
import { fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'

import { OrbitView } from '@/m3x/shell/OrbitView'
import { FIXED_TOOLS, type ConstellationVM, type NodeVM, type ToolSubTruth, type ToolVM } from '@/m3x/viewmodels'

// 播种真值（= FIXTURE_TOOL_TRUTH / l1.test SEED 同值，等值由 viewmodels 测试钉死）：orb-tool 的
// title 含 t.sub 字面（SSOT renderOrbit L2118 的 `t.name · t.s` 逐字节）——字节级对账的渲染全部
// 显式播种（title 不进 parity 骨架签名，播种只服务本文件的模板契约）；产品态不播种走
// useToolSubTruth（见「产品形状」测试，jsdom 无后端 = 后缀「—」）。
const ORBIT_SEED: Record<string, ToolSubTruth> = {
  dui: { filesChanged: 6, gitBranch: 'feat/terminal-v2', gitAheadBehind: '↑2↓1', boardOpen: 5, boardClosed: 3 },
}

// ---------------- 演示 VM（与 SSOT PROJECTS[0] 数据字面量同值，l1.test / world.test 同款） ----------------

const vm = (n: Partial<NodeVM> & Pick<NodeVM, 'id' | 'title' | 'provider' | 'st'>): NodeVM => ({
  icon: n.provider === 'claude' ? 'i-claude' : n.provider === 'zcode' ? 'i-zcode' : 'i-chat',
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
  x: 3,
  y: 10,
  w: 52,
  h: 64,
  sessions: [
    vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', unread: 3, msgs: 42, accent: 0, nx: 5, ny: 16, summary: 'settled/pending 双段缓存 · Bash 基准待批' }),
    vm({ id: 'dui-2', title: '升级 Vite 到 7.0', provider: 'claude', st: 'idle', msgs: 18, accent: 1, nx: 52, ny: 4 }),
    vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2, nx: 46, ny: 60, summary: '把手拖拽回归 · 需注意' }),
  ],
}

// ---------------- SSOT 模板手抄区（design-proposals/m3x/design-X1-refine-412.html） ----------------
// renderOrbit（L2103-2132）的 orbit-proj / orb-node / orb-tool，外层 #orbit 静态骨架（L1123-1129）。

const orbNode = (n: NodeVM) =>
  '<button class="orb-node ' + n.st + (n.st === 'run' ? ' lg' : '') + '" data-orb="' + n.id + '" style="--na:var(--a' + (n.accent + 1) + ')" title="' + n.title + '">'
  + '<span class="ring"></span>'
  + '<span class="node-ava"><svg class="ic s16"><use href="#' + n.icon + '"></use></svg></span>'
  + '<span class="node-t" title="' + n.title + '">' + n.title + '</span>'
  + '<span class="node-meta"><span class="prov-chip">' + n.provider + '</span>' + (n.unread ? '<span class="unread-badge">' + n.unread + '</span>' : '') + '</span>'
  + '</button>'

const orbTool = (t: ToolVM) =>
  '<button class="orb-tool" data-orbtool="' + t.id + '" style="--na:var(--a' + (t.accent + 1) + ')" title="' + t.name + ' · ' + t.sub + '"><svg class="ic s20"><use href="#' + t.icon + '"></use></svg></button>'

const orbitProj = (p: ConstellationVM) =>
  '<div class="orbit-proj"><span class="orbit-proj-label" title="' + p.name + '">' + p.name + '</span>'
  + p.sessions.map(orbNode).join('')
  + '<div class="orb-tools">' + FIXED_TOOLS.map(orbTool).join('') + '</div></div>'

const EMPTY_DETAIL = '<div class="orbit-detail empty" id="orbitDetail">轨道视图 = 空间画布的一维投影 · 点上方节点在此展开预览</div>'

const orbitHtml = (projects: ReadonlyArray<ConstellationVM>) =>
  '<div id="orbit">'
  + '<div class="orbit-track" id="orbitTrack"><div class="orbit-line"></div><div class="orbit-row" id="orbitRow">'
  + projects.map(orbitProj).join('')
  + '</div></div>'
  + EMPTY_DETAIL
  + '</div>'

// orbitDetail（L2133-2145）的详情模板（#orbitDetail 的 innerHTML；容器 --na 与 panein 重启在外层）。
// 两处 style 按「活 DOM 的 CSSOM 序列化形态」抄：React 经 style.setProperty 写入，属性值由
// CSSOM 再序列化（flex:1 → "flex: 1 1 0%"、冒号后加空格、补尾分号）——浏览器与 jsdom 同一规格，
// 设计侧 innerHTML 解析与 App 侧写入落到同一形态（对账 W1/W2 都读 el.style，两侧天然一致）；
// SSR 字面量（flex:1;min-width:0 原样）已由上面整骨架比对（renderToStaticMarkup 输出）钉住。
const odDetail = (n: NodeVM, p: ConstellationVM) =>
  '<div class="od-head"><span class="od-ava"><svg class="ic s18"><use href="#' + n.icon + '"></use></svg></span>'
  + '<span style="flex: 1 1 0%; min-width: 0;"><span class="od-t" title="' + n.title + '">' + n.title + '</span>'
  + '<span class="od-meta" style="display: flex; margin-top: 2px;"><span class="prov-chip">' + n.provider + '</span><span class="node-msgs">' + p.name + ' · ' + n.msgs + ' 条</span>'
  + (n.st === 'run' ? '<span class="statuschip ok">运行中</span>' : n.st === 'attn' ? '<span class="statuschip warn">需注意</span>' : '<span class="statuschip off">空闲</span>') + '</span></span>'
  + '<button class="btn btn-filled sm" data-od-open=""><svg class="ic s16"><use href="#i-maximize"></use></svg>zoom 进入</button></div>'
  + '<div class="od-body">' + (n.summary || '') + '</div>'

beforeEach(() => {
  // OrbitView 的 panein 重启走 useLayoutEffect，renderToStaticMarkup（SSR 形态渲染器）下必然
  // 告警；本应用无 SSR，静音这一条，其余 console.error 照常透传（world.test 同款）。
  const origError = console.error.bind(console)
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('useLayoutEffect does nothing on the server')) return
    origError(...args)
  })
})

// ---------------- 测试 ----------------

test('OrbitView：#orbit 骨架逐字符等于 SSOT renderOrbit（L2103-2132）+ 静态骨架（L1123-1129）', () => {
  expect(renderToStaticMarkup(<OrbitView constellations={[DUI]} toolSubTruthByProject={ORBIT_SEED} />)).toBe(orbitHtml([DUI]))
})

test('orb-node 逐元素：st class、run 加 lg、--na、title、unread-badge 非零才渲染（L2109-2114）', () => {
  const html = renderToStaticMarkup(<OrbitView constellations={[DUI]} />)
  expect(html.includes('<button class="orb-node run lg" data-orb="dui-1" style="--na:var(--a1)" title="修复 Chat 流式 Markdown 抖动">'), 'run → lg 追加').toBeTruthy()
  expect(html.includes('<button class="orb-node idle" data-orb="dui-2" style="--na:var(--a2)" title="升级 Vite 到 7.0">'), 'idle 无 lg').toBeTruthy()
  expect(html.includes('<button class="orb-node attn" data-orb="dui-3" style="--na:var(--a3)" title="重构 Quick Settings 抽屉">'), 'attn 无 lg').toBeTruthy()
  expect((html.match(/unread-badge/g) ?? []).length, 'dui-1（3）与 dui-3（2）有徽标，dui-2（0）没有').toBe(2)
})

test('orb-tools 五件：icon / accent / title=`名 · sub` 逐字符等于 SSOT TOOLS 字面量（L2117-2119，播种真值）', () => {
  const html = renderToStaticMarkup(<OrbitView constellations={[DUI]} toolSubTruthByProject={ORBIT_SEED} />)
  expect(html.includes('<div class="orb-tools">')).toBeTruthy()
  for (const t of FIXED_TOOLS) expect(html.includes(orbTool(t)), `工具 ${t.id}`).toBeTruthy()
  expect((html.match(/class="orb-tool"/g) ?? []).length, '每项目五枚工具').toBe(5)
})

test('orb-tools title 产品形状（不播种）：真值缺位三段后缀「—」、term 中性段原样（R-13① 残留收口）', () => {
  const html = renderToStaticMarkup(<OrbitView constellations={[DUI]} />)
  expect(html.includes('title="Files · 树 + 编辑器 · —"'), 'files 后缀「—」').toBeTruthy()
  expect(html.includes('title="Git · 四视图 · —"'), 'git 后缀「—」').toBeTruthy()
  expect(html.includes('title="看板 · GitHub Issues · —"'), 'board 后缀「—」').toBeTruthy()
  expect(html.includes(`title="Terminal · ${FIXED_TOOLS.find((t) => t.id === 'term')!.sub}"`), 'term 中性段不在接真机制内').toBeTruthy()
})

test('orb-node click → 详情面板：.empty 移除、容器 --na、innerHTML 逐字符等于 orbitDetail（L2133-2145）、空态文案消失', () => {
  render(<OrbitView constellations={[DUI]} />)
  const d = document.getElementById('orbitDetail')!
  expect(d.classList.contains('empty'), '初始空态').toBeTruthy()

  fireEvent.click(document.querySelector('[data-orb="dui-1"]')!)

  expect(d.classList.contains('empty'), '.empty 移除').not.toBeTruthy()
  expect(d.style.getPropertyValue('--na'), '容器 --na 取节点 accent').toBe('var(--a1)')
  expect(d.innerHTML).toBe(odDetail(DUI.sessions[0], DUI))
  expect(d.textContent!.includes('轨道视图 = 空间画布的一维投影'), '空态文案消失').not.toBeTruthy()
  expect(d.querySelector('[data-od-open]')!.textContent!.includes('zoom 进入'), 'od-open 按钮与文案').toBeTruthy()
})

test('statuschip 三态映射表逐态断言：run→ok 运行中 / attn→warn 需注意 / idle→off 空闲（L2140）', () => {
  render(<OrbitView constellations={[DUI]} />)
  const d = document.getElementById('orbitDetail')!

  fireEvent.click(document.querySelector('[data-orb="dui-1"]')!)
  expect(d.innerHTML.includes('<span class="statuschip ok">运行中</span>'), 'run → ok 运行中').toBeTruthy()

  fireEvent.click(document.querySelector('[data-orb="dui-3"]')!)
  expect(d.innerHTML.includes('<span class="statuschip warn">需注意</span>'), 'attn → warn 需注意').toBeTruthy()

  fireEvent.click(document.querySelector('[data-orb="dui-2"]')!)
  expect(d.innerHTML.includes('<span class="statuschip off">空闲</span>'), 'idle → off 空闲').toBeTruthy()
})

test('od-open click → onOpenNode(sessionId, projectId) 恰一次（L2143 的 openNode(n,p)）', () => {
  const onOpenNode = vi.fn()
  render(<OrbitView constellations={[DUI]} onOpenNode={onOpenNode} />)

  fireEvent.click(document.querySelector('[data-orb="dui-1"]')!)
  fireEvent.click(document.querySelector('[data-od-open]')!)

  expect(onOpenNode.mock.calls).toStrictEqual([['dui-1', 'dui']])
})

test('orb-tool click → onOpenTool(toolId, 第一个星座 id)（L2130 的 openTool(id, PROJECTS[0])）', () => {
  const onOpenTool = vi.fn()
  render(<OrbitView constellations={[DUI]} onOpenTool={onOpenTool} />)

  fireEvent.click(document.querySelector('[data-orbtool="git"]')!)
  fireEvent.click(document.querySelector('[data-orbtool="term"]')!)

  expect(onOpenTool.mock.calls).toStrictEqual([['git', 'dui'], ['term', 'dui']])
})

test('0 项目：#orbitRow 无行（轨道壳与空态详情照留，L2104 的 row 原样）', () => {
  expect(renderToStaticMarkup(<OrbitView constellations={[]} />)).toBe(orbitHtml([]))
})
