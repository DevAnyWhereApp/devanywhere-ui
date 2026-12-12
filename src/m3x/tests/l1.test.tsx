// src/m3x/tests/l1.test.tsx —— 任务 6：L1 项目星座（renderL1 L2178-2208 + 静态骨架 L1151-1157）。
// 期望 HTML 串是从 SSOT renderL1 模板逐字符手抄的（React 序列化形态：<use> 带闭合标签）；
// renderL1 没有随机值（补充说明 §2），不需要剥离。archived 变体本期不做（补充说明裁定 4：
// 视图模型没有「已归档」字段，随第 7 期任务 7.8 一起加字段与样式）。
import { fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'

import demo from '@/m3x/generated/demo-data.json'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { FIXED_TOOLS, type ConstellationVM, type NodeVM, type ToolSubTruth, type ToolVM } from '@/m3x/viewmodels'

// R-13①（2026-12-12）：副标题真值播种 = sup-01 设计稿字面还原的数据（与固定装置
// DesignFixturePage 的 FIXTURE_TOOL_TRUTH 同值）——ProjectLayer 对这份播种渲染出与 SSOT 模板
// 逐字节相同的副标题。产品模式不播种：走 useToolSubTruth 真实出口，拿不到「—」（jsdom 无后端，
// 不播种的渲染一律「—」，所以本文件的 DOM 逐字符对账全部显式播种）。
const SEED: ToolSubTruth = {
  filesChanged: 6,
  gitBranch: 'feat/terminal-v2',
  gitAheadBehind: '↑2↓1',
  boardOpen: 5,
  boardClosed: 3,
}

// ---------------- 演示 VM（与 SSOT PROJECTS[0] 数据字面量同值，见 demo-data.json） ----------------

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
    vm({ id: 'dui-2', title: '升级 Vite 到 7.0', provider: 'claude', st: 'idle', msgs: 18, accent: 1, nx: 52, ny: 4, summary: '依赖升级 · 待回归验证' }),
    vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2, nx: 46, ny: 60, summary: '把手拖拽回归 · 需注意' }),
  ],
}

// ---------------- SSOT 模板手抄区（design-proposals/m3x/design-X1-refine-412.html） ----------------
// renderL1 的 big-node（L2183-2191）与 tool-node（L2200-2202），外层 #l1Body / #l1Sess / #l1Tools
// 取静态骨架 L1151-1157；标题行取 L2181（会话节点 · N）与 L1154（工具节点 · 本项目）。

const STATUSCHIP: Record<NodeVM['st'], string> = {
  run: '<span class="statuschip ok">运行中</span>',
  attn: '<span class="statuschip warn">需注意</span>',
  idle: '<span class="statuschip off">空闲</span>',
}

const bigNode = (n: NodeVM) =>
  '<button class="big-node ' + n.st + '" data-l1node="' + n.id + '" style="--na:var(--a' + (n.accent + 1) + ')" title="' + n.title + '">'
  + '<span class="ring"></span>'
  + '<span class="bn-head"><span class="bn-ava"><svg class="ic s20"><use href="#' + n.icon + '"></use></svg></span>'
  + '<span style="flex:1;min-width:0"><span class="bn-t" title="' + n.title + '">' + n.title + '</span>'
  + '<span class="bn-sub" style="margin-top:4px"><span class="prov-chip">' + n.provider + '</span><span class="node-msgs">' + n.msgs + ' 条</span>'
  + (n.unread ? '<span class="unread-badge">' + n.unread + '</span>' : '')
  + STATUSCHIP[n.st] + '</span></span>'
  + '<span class="bn-open"><svg class="ic s14"><use href="#i-maximize"></use></svg>zoom 进入</span></span>'
  + '<span class="od-body">' + (n.summary || '') + '</span></button>'

const toolNode = (t: ToolVM) =>
  '<button class="tool-node' + (t.dashed ? ' dashed' : '') + '" data-tool="' + t.id + '" style="--na:var(--a' + (t.accent + 1) + ')" title="' + t.name + '">'
  + '<span class="ring"></span><span class="tn-ic"><svg class="ic"><use href="#' + t.icon + '"></use></svg></span>'
  + '<span class="tn-t">' + t.name + '</span><span class="tn-s">' + t.sub + '</span></button>'

const l1Body = (p: ConstellationVM, tools: ReadonlyArray<ToolVM>) =>
  '<div id="l1Body"><div class="sess-col" id="l1Sess">'
  + '<div class="l1-col-t">会话节点 · ' + p.sessions.length + '</div>'
  + p.sessions.map(bigNode).join('')
  + '</div><div><div class="l1-col-t">工具节点 · 本项目</div><div class="tool-grid" id="l1Tools">'
  + tools.map(toolNode).join('')
  + '</div></div></div>'

const noop = () => {}
const renderLayer = (p: ConstellationVM, tools: ReadonlyArray<ToolVM> = FIXED_TOOLS) =>
  renderToStaticMarkup(<ProjectLayer project={p} tools={tools} onOpenNode={noop} onOpenTool={noop} toolSubTruth={SEED} />)

// ---------------- 测试 ----------------

test('ProjectLayer：#l1Body 骨架逐字符等于 SSOT renderL1（L2178-2208）+ 静态骨架（L1151-1157）', () => {
  expect(renderLayer(DUI)).toBe(l1Body(DUI, FIXED_TOOLS))
})

test('statuschip 三态：run→ok 运行中、attn→warn 需注意、idle→off 空闲（L2189）', () => {
  const html = renderLayer(DUI)
  expect(html.includes('<span class="statuschip ok">运行中</span>'), 'run → ok 运行中').toBeTruthy()
  expect(html.includes('<span class="statuschip warn">需注意</span>'), 'attn → warn 需注意').toBeTruthy()
  expect(html.includes('<span class="statuschip off">空闲</span>'), 'idle → off 空闲').toBeTruthy()
})

test('.dashed 仅 stats（L2200 的 tool.dashed 分支）', () => {
  const html = renderLayer(DUI)
  const dashed = html.match(/<button class="tool-node[^"]*"/g) ?? []
  expect(dashed, '五个工具里只有 stats 带 dashed').toStrictEqual([
    '<button class="tool-node"',
    '<button class="tool-node"',
    '<button class="tool-node"',
    '<button class="tool-node"',
    '<button class="tool-node dashed"',
  ])
})

test('0 会话：#l1Sess 只有标题行「会话节点 · 0」+ C24 空态卡片（DOM 常在，显示由 data-sup 放出），无 big-node', () => {
  const empty: ConstellationVM = { ...DUI, sessions: [] }
  expect(
    renderLayer(empty),
  ).toBe(
    '<div id="l1Body"><div class="sess-col" id="l1Sess"><div class="l1-col-t">会话节点 · 0</div>'
    // 空态卡片（任务 8，sup-01 L1488-1496）：DOM 逐元素等于补稿件标记；可见性归 s22-sup.css 的
    // #canvas[data-sup="c24-l1"] 规则（supState.ts），组件与样式分离。
    + '<div class="sup empty sup-empty-sess" role="status">'
    + '<div class="e-ic"><svg class="ic"><use href="#i-chat"></use></svg></div>'
    + '<div class="e-t">这个项目还没有会话</div>'
    + '<div class="e-d">新建一个会话节点，它会在星座里安家；需要常驻的命令行就加 CLI 工具节点。</div>'
    + '<div class="e-acts"><button class="btn btn-filled"><svg class="ic"><use href="#i-add"></use></svg>新建会话</button></div>'
    + '<span class="e-k"><span class="kbd">⌘K</span> 随时搜索与跳转</span></div>'
    + '</div><div><div class="l1-col-t">工具节点 · 本项目</div><div class="tool-grid" id="l1Tools">'
    + FIXED_TOOLS.map(toolNode).join('')
    + '</div></div></div>',
  )
})

test('big-node click → onOpenNode(sessionId)；tool-node click → onOpenTool(id)（L2194-2196 / L2205-2207）', () => {
  const onOpenNode = vi.fn()
  const onOpenTool = vi.fn()
  render(<ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={onOpenNode} onOpenTool={onOpenTool} toolSubTruth={SEED} />)

  fireEvent.click(document.querySelector('[data-l1node="dui-3"]')!)
  fireEvent.click(document.querySelector('[data-l1node="dui-1"]')!)
  fireEvent.click(document.querySelector('[data-tool="git"]')!)
  fireEvent.click(document.querySelector('[data-tool="term"]')!)

  expect(onOpenNode.mock.calls).toStrictEqual([['dui-3'], ['dui-1']])
  expect(onOpenTool.mock.calls).toStrictEqual([['git'], ['term']])
})

test('FIXED_TOOLS 与 demo-data.json 的 TOOLS 字面量逐字段相等（SSOT L1910-1916 的固定副标题，真实分支/改动数随后续期接入）', () => {
  const tools = demo.TOOLS as ReadonlyArray<{ id: string; name: string; icon: string; a: number; s: string; dashed?: boolean }>
  expect(FIXED_TOOLS.length).toBe(tools.length)
  tools.forEach((t, i) => {
    expect(
      FIXED_TOOLS[i],
      `TOOLS[${i}]（${t.id}）`,
    ).toStrictEqual(
      { id: t.id, name: t.name, icon: t.icon, accent: t.a, sub: t.s, dashed: t.dashed ?? false },
    )
  })
})
