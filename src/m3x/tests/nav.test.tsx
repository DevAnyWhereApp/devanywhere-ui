// src/m3x/tests/nav.test.tsx —— 缩放层级状态机 + trail + URL 路由（useM3xNav，任务 4）。
// SSOT 出处：缩放状态机 L2150–2272（zoomShow/zoomHide/openProject/openNode/openTool/toCanvas/trail 绑定/setPane）、
// URL 表（REFACTOR-PLAN §4.3）。过渡时序用假定时器钉住；层级唯一真值是 #canvas 的 data-level（补充说明 §1.5）。
import { act, render } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { L0TrailTop, L1TrailTop } from '@/m3x/shell/ZoomTrail'
import { useM3xNav, trailOf } from '@/m3x/shell/useM3xNav'
import { composeConstellations } from '@/m3x/shell/composeConstellations'
import { World } from '@/m3x/shell/World'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'
import type { Project, ProjectSession } from '@/shared/types'

// ---------------- 演示星座（与 demo-data.json 同值，跟 world.test 同一套形状） ----------------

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
  x: 3, y: 10, w: 52, h: 64,
  sessions: [
    vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', unread: 3, msgs: 42 }),
    vm({ id: 'dui-2', title: '升级 Vite 到 7.0', provider: 'claude', st: 'idle', msgs: 18, accent: 1 }),
    vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2 }),
  ],
}
const P2P: ConstellationVM = {
  id: 'p2p',
  name: 'PeerToPeer-net',
  accent: 1,
  x: 59, y: 6, w: 38, h: 44,
  sessions: [vm({ id: 'p2p-1', title: 'NAT 穿透：ICE 候选超时', provider: 'claude', st: 'run', msgs: 23, accent: 3 })],
}
const VMS = [DUI, P2P]

// ---------------- 测试壳：与产品入口同构的三层骨架（引擎按 id 找 DOM） ----------------

type Nav = ReturnType<typeof useM3xNav>
type Captured = { nav: Nav; go: (delta: number) => void; search: string }

let captured: Captured | null = null

const Harness = ({ projects }: { projects: ConstellationVM[] }) => {
  const nav = useM3xNav(projects)
  const go = useNavigate()
  const { search } = useLocation()
  // 把引擎句柄递给测试（oxlint react/globals 不许渲染期改外部变量，放 effect；act 会把它冲刷出来）
  useEffect(() => {
    captured = { nav, go, search }
  })
  const sel = trailOf(projects, nav.route)
  return (
    <div id="canvas" data-size="expanded">
      {/* 产品里 data-level 由引擎写（CanvasRoot 受控写法），测试壳同样不预置该属性 */}
      <div id="l2">
        <World constellations={projects} />
      </div>
      <div id="l1">
        <L1TrailTop name={sel.l1Name} />
      </div>
      <div id="l0">
        <L0TrailTop projName={sel.trailProj} nodeName={sel.trailNode} />
      </div>
    </div>
  )
}

type Entry = string | { pathname: string; state?: { idx: number } }

const mount = async (entries: Entry[], index?: number, projects: ConstellationVM[] = VMS) => {
  let rerenderWith: (vms: ConstellationVM[]) => Promise<void> = async () => {}
  await act(async () => {
    const r = render(
      <MemoryRouter initialEntries={entries as never} initialIndex={index}>
        <Harness projects={projects} />
      </MemoryRouter>,
    )
    rerenderWith = (vms) => act(async () =>
      r.rerender(
        <MemoryRouter initialEntries={entries as never} initialIndex={index}>
          <Harness projects={vms} />
        </MemoryRouter>,
      ),
    )
  })
  return { ...captured!, rerenderWith }
}

const nav = () => captured!.nav
const canvas = () => document.getElementById('canvas')!
const l1 = () => document.getElementById('l1')!
const l0 = () => document.getElementById('l0')!
const level = () => canvas().getAttribute('data-level')
const trail1Btn = () => document.querySelector('#l0 [data-trail="1"]') as HTMLButtonElement
const trail2Btn = () => document.querySelector('#l1 [data-trail="2"]') as HTMLButtonElement

/** 三层的 show/zpre 与 data-level 一致（补充说明 §1.5 的不变量）。 */
const assertConsistent = (lv: '0' | '1' | '2') => {
  expect(level()).toBe(lv)
  expect(l0().classList.contains('show'), `l0.show @ lv${lv}`).toBe(lv === '0')
  expect(l0().classList.contains('zpre'), `l0 无残留 zpre @ lv${lv}`).toBe(false)
  expect(l1().classList.contains('show'), `l1.show @ lv${lv}`).toBe(lv === '1')
  expect(l1().classList.contains('zpre'), `l1 无残留 zpre @ lv${lv}`).toBe(false)
}

beforeEach(() => {
  captured = null
})

// getBoundingClientRect 在 jsdom 里全 0；origin 用例各自把相关元素摆到给定矩形
const mockRect = (el: Element, r: { left: number; top: number; width: number; height: number }) =>
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON: () => '' } as DOMRect)

// ---------------- §4.3 五种 URL 各一条 ----------------

test('URL / → lv2：data-level=2，l0/l1 都不显示', async () => {
  const { nav } = await mount(['/'])
  expect(nav.route).toStrictEqual({ name: 'canvas' })
  expect(nav.level).toBe(2)
  assertConsistent('2')
})

test('URL /project/dui → lv1 且选中 dui：l1.show，#l1ProjName 文本与 title 都是项目名', async () => {
  const { nav } = await mount(['/project/dui'])
  expect(nav.route).toStrictEqual({ name: 'project', projectId: 'dui' })
  expect(nav.level).toBe(1)
  assertConsistent('1')
  const name = document.getElementById('l1ProjName')!
  expect(name.textContent).toBe('devanywhere-ui')
  expect(name.getAttribute('title')).toBe('devanywhere-ui')
})

test('URL /session/dui-1 → lv0 instant：l0 直落显示（无入场预备态），l1 的隐形 flythrough 由 720ms 定时器收尾', async () => {
  vi.useFakeTimers()
  try {
    await mount([{ pathname: '/session/dui-1', state: { idx: 0 } }])
    expect(level()).toBe('0')
    expect(l0().classList.contains('show') && !l0().classList.contains('zpre'), 'l0 showInstant：立即显示且无 zpre').toBeTruthy()
    expect(document.getElementById('trailNode')!.textContent).toBe('修复 Chat 流式 Markdown 抖动')
    expect(document.getElementById('trailProj')!.textContent).toBe('devanywhere-ui')
    // SSOT L2221-2222 原样：instant 也会让 l1 走一遍「先进后出」（被不透明的 l0 盖住，只剩收尾定时器）
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

test('URL /project/dui/terminal → lv0 pane=term，trailNode 是工具名', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/project/dui/terminal'])
    expect(nav().route).toStrictEqual({ name: 'tool', projectId: 'dui', tool: 'terminal' })
    expect(level()).toBe('0')
    expect(l0().classList.contains('show') && !l0().classList.contains('zpre'), '工具直落 l0 showInstant').toBeTruthy()
    expect(nav().pane).toBe('term')
    expect(document.getElementById('trailNode')!.textContent).toBe('Terminal')
    expect(document.getElementById('trailProj')!.textContent).toBe('devanywhere-ui')
    // l1 的隐形 flythrough 收尾（同 /session 直落，SSOT L2221-2222 / L2238-2239 原样）
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

test('URL /?settings=appearance：路由落到 canvas，query 不被路由吃掉', async () => {
  const { nav, search } = await mount(['/?settings=appearance'])
  expect(nav.route).toStrictEqual({ name: 'canvas' })
  expect(search).toBe('?settings=appearance')
  assertConsistent('2')
})

// ---------------- 浏览器前进 / 后退（每条历史记录自带单调 idx，补充说明 §1.6） ----------------

const HISTORY: Entry[] = [
  '/',
  { pathname: '/project/dui', state: { idx: 1 } },
  { pathname: '/session/dui-1', state: { idx: 2 } },
]

test('后退逐层退出：lv0 →back→ lv1（trail 语义 50%/45%）→back→ lv2，全程播退场动画', async () => {
  vi.useFakeTimers()
  try {
    const h = await mount(HISTORY, 2)
    await act(async () => vi.advanceTimersByTime(720)) // 直落的 l1 flythrough 收尾
    assertConsistent('0')
    await act(async () => h.go(-1))
    expect(level(), '后退立即置 data-level（不等动画）').toBe('1')
    expect(l1().style.transformOrigin, '后退到 L1 等同点 trail=1（zoomShow 50/45）').toBe('50% 45%')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('1')
    expect(document.getElementById('l1ProjName')!.textContent).toBe('devanywhere-ui')

    await act(async () => h.go(-1))
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('2')
  } finally {
    vi.useRealTimers()
  }
})

test('history 空时后退不动作：第一条记录上 go(-1) 层级不变', async () => {
  vi.useFakeTimers()
  try {
    const h = await mount(['/'])
    assertConsistent('2')
    await act(async () => h.go(-1))
    assertConsistent('2')
    expect(vi.getTimerCount(), '没有动画被排出来').toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('前进 instant：后退到 lv1 再 go(1)，l0 无入场预备态地直落', async () => {
  vi.useFakeTimers()
  try {
    const h = await mount(HISTORY, 2)
    await act(async () => h.go(-1))
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('1')
    await act(async () => h.go(1))
    // instant 的判定特征：l0 立即有 .show 且没有 .zpre（此刻若是动画入场，必然挂着 zpre）
    expect(l0().classList.contains('show') && !l0().classList.contains('zpre'), '前进按 instant 处理').toBeTruthy()
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- 应用内导航（一律 push）与 trail 点击 ----------------

test('openProject：push /project/dui，动画入场，缺省 origin 50%/40%', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openProject('dui'))
    expect(nav().route).toStrictEqual({ name: 'project', projectId: 'dui' })
    expect(level()).toBe('1')
    expect(l1().style.transformOrigin).toBe('50% 40%')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('1')
  } finally {
    vi.useRealTimers()
  }
})

test('openNode：push /session/dui-1，2→0 时 l1 先进后出（flythrough），pane 回 chat', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openNode('dui-1'))
    expect(nav().route).toStrictEqual({ name: 'session', sessionId: 'dui-1' })
    expect(level()).toBe('0')
    expect(nav().pane).toBe('chat')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
    expect(document.getElementById('trailNode')!.textContent).toBe('修复 Chat 流式 Markdown 抖动')
  } finally {
    vi.useRealTimers()
  }
})

test('openTool：接受 SSOT tid（term）与 URL 名（terminal）两种拼法，push /project/dui/terminal', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openTool('term', 'dui'))
    expect(nav().route).toStrictEqual({ name: 'tool', projectId: 'dui', tool: 'terminal' })
    expect(nav().pane).toBe('term')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
    expect(document.getElementById('trailNode')!.textContent).toBe('Terminal')
  } finally {
    vi.useRealTimers()
  }
})

test('openTool：项目列表未到时挂起，列表到达后重放一次（议程⑯：启动窗口点 FAB 不再静默无反应）', async () => {
  vi.useFakeTimers()
  try {
    const { rerenderWith } = await mount(['/'], undefined, [])
    // 列表未到：不带显式 projectId 的调用挂起——路由不变、层级不变（修复前是静默 return）
    await act(async () => nav().openTool('term'))
    expect(nav().route).toStrictEqual({ name: 'canvas' })
    expect(nav().level).toBe(2)
    assertConsistent('2')
    // 列表到达：重放一次，落到首个项目的终端面
    await rerenderWith(VMS)
    expect(nav().route).toStrictEqual({ name: 'tool', projectId: 'dui', tool: 'terminal' })
    expect(nav().pane).toBe('term')
    expect(nav().level).toBe(0)
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
    // 带显式 projectId 的调用不挂起：解析不了仍旧静默（调用方的 bug 不该被重放掩盖）
    await act(async () => nav().openTool('term', 'nope'))
    expect(nav().route).toStrictEqual({ name: 'tool', projectId: 'dui', tool: 'terminal' })
  } finally {
    vi.useRealTimers()
  }
})

test('trail=2 点击：从 lv1 push / 并播退场动画；trail=1 点击：从 lv0 push /project/dui', async () => {
  vi.useFakeTimers()
  try {
    await mount(HISTORY, 2)
    // lv0 → trail=1 → lv1
    await act(async () => trail1Btn().click())
    expect(nav().route).toStrictEqual({ name: 'project', projectId: 'dui' })
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('1')
    // lv1 → trail=2 → lv2
    await act(async () => trail2Btn().click())
    expect(nav().route).toStrictEqual({ name: 'canvas' })
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('2')
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- 过渡进行中再来一次导航（补充说明 §1.5，假定时器钉死） ----------------

test('过渡中再导航 ①：L2→L1 后 100ms 内 →L2，定时器走完三层与 data-level 一致', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openProject('dui'))
    await act(async () => vi.advanceTimersByTime(100))
    await act(async () => nav().toCanvas())
    await act(async () => vi.advanceTimersByTime(1000))
    assertConsistent('2')
  } finally {
    vi.useRealTimers()
  }
})

test('过渡中再导航 ②：L1→L0 后 100ms 内 →L1（trail=1），l1 的退场预备态被恢复成显示', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openProject('dui'))
    await act(async () => nav().openNode('dui-1'))
    // 此刻 l1 处于「已 show + zpre、待 720ms 摘除」的退场预备态
    expect(l1().classList.contains('show') && l1().classList.contains('zpre')).toBeTruthy()
    await act(async () => vi.advanceTimersByTime(100))
    await act(async () => trail1Btn().click())
    await act(async () => vi.advanceTimersByTime(1000))
    assertConsistent('1')
    expect(l0().style.transformOrigin, 'l0 退场按 SSOT 缺省 origin').toBe('50% 50%')
  } finally {
    vi.useRealTimers()
  }
})

test('过渡中再导航 ③：L2→L1→L0 各间隔 100ms，终态 lv0、l1 无残留 show', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    await act(async () => nav().openProject('dui'))
    await act(async () => vi.advanceTimersByTime(100))
    await act(async () => nav().openNode('dui-1'))
    await act(async () => vi.advanceTimersByTime(1000))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

test('过渡中再导航 ④：L0→L1→L2 各间隔 100ms，终态 lv2、两层无残留 show/zpre', async () => {
  vi.useFakeTimers()
  try {
    await mount(HISTORY, 2)
    await act(async () => vi.advanceTimersByTime(100))
    await act(async () => trail1Btn().click())
    await act(async () => vi.advanceTimersByTime(100))
    // 中间态只钉 data-level 与 l1 的稳定显示（l0 的退场定时器还没走完，show 还挂着——终态才要求一致；
    // l1 的「退场预备态恢复」在 ② 里钉）
    expect(level()).toBe('1')
    expect(l1().classList.contains('show') && !l1().classList.contains('zpre'), 'l1 从退场预备态恢复为稳定显示').toBeTruthy()
    await act(async () => nav().toCanvas())
    await act(async () => vi.advanceTimersByTime(1000))
    assertConsistent('2')
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- origin 的计算与钳制（8–92） ----------------

test('origin：openProject 无 originEl 缺省 50%/40%；有 originEl 按其中心相对 world 计算并钳到 8–92', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    const world = document.getElementById('world')!
    mockRect(world, { left: 0, top: 0, width: 1000, height: 500 })
    const originEl = document.querySelector('[data-proj="p2p"]')!

    // 中心 (900, 450)：ox=90、oy=90，无需钳制（每次先 instant 回 L2，让 l1 重新入场）
    mockRect(originEl, { left: 860, top: 430, width: 80, height: 40 })
    await act(async () => nav().openProject('dui', originEl))
    expect(l1().style.transformOrigin).toBe('90% 90%')

    // 中心 (1500, 1000)：ox=150、oy=200 → 钳到 92/92
    await act(async () => nav().toCanvas({ instant: true }))
    mockRect(originEl, { left: 1460, top: 980, width: 80, height: 40 })
    await act(async () => nav().openProject('dui', originEl))
    expect(l1().style.transformOrigin).toBe('92% 92%')

    // 中心 (-200, -100)：都钳到下限 8
    await act(async () => nav().toCanvas({ instant: true }))
    mockRect(originEl, { left: -240, top: -120, width: 80, height: 40 })
    await act(async () => nav().openProject('dui', originEl))
    expect(l1().style.transformOrigin).toBe('8% 8%')
  } finally {
    vi.useRealTimers()
  }
})

test('origin：openNode 相对 canvas（不是 world）计算节点中心并钳制', async () => {
  vi.useFakeTimers()
  try {
    await mount(['/'])
    const canvasEl = document.getElementById('canvas')!
    mockRect(canvasEl, { left: 0, top: 0, width: 1280, height: 800 })
    const node = document.querySelector('[data-node="dui-1"]')!
    // 中心 (640, 100)：ox=50、oy=12.5
    mockRect(node, { left: 560, top: 80, width: 160, height: 40 })
    await act(async () => nav().openNode('dui-1'))
    expect(l0().style.transformOrigin).toBe('50% 12.5%')
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- RM 分支（30ms） ----------------

test('RM：zoomHide 的摘除定时器在 30ms 触发；非 RM 在 720ms', async () => {
  const original = window.matchMedia
  try {
    vi.useFakeTimers()
    await mount(['/'])

    // RM = reduce
    window.matchMedia = ((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia
    await act(async () => nav().openProject('dui'))
    await act(async () => nav().toCanvas())
    await act(async () => vi.advanceTimersByTime(29))
    expect(l1().classList.contains('show'), '29ms 时还在退场预备态').toBeTruthy()
    await act(async () => vi.advanceTimersByTime(1))
    assertConsistent('2')

    // 非 RM：30ms 不摘，720ms 摘
    window.matchMedia = original
    await act(async () => nav().openProject('dui'))
    await act(async () => nav().toCanvas())
    await act(async () => vi.advanceTimersByTime(30))
    expect(l1().classList.contains('show'), '非 RM 30ms 不摘除').toBeTruthy()
    await act(async () => vi.advanceTimersByTime(690))
    assertConsistent('2')
  } finally {
    window.matchMedia = original
    vi.useRealTimers()
  }
})

// ---------------- setPane ----------------

test('setPane：返回的 pane 状态被驱动（.l0pane 容器随任务 7 移植，这里不依赖它）', async () => {
  await mount(['/project/dui/terminal'])
  expect(nav().pane).toBe('term')
  await act(async () => nav().setPane('files'))
  expect(nav().pane).toBe('files')
  await act(async () => nav().setPane('chat'))
  expect(nav().pane).toBe('chat')
})

// ---------------- 修复轮 1（评审 I1 / I2） ----------------

test('修复轮 1 I1：POP 回到首条（无 idx）历史记录按后退处理——l1 进退场预备态而不是被 instant 摘掉；idxRef 归位后前进仍 instant', async () => {
  vi.useFakeTimers()
  try {
    const h = await mount(HISTORY, 2)
    await act(async () => vi.advanceTimersByTime(720)) // 直落 flythrough 收尾
    assertConsistent('0')
    await act(async () => h.go(-1))
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('1')
    // 首条记录没有 idx：只可能是后退（它在栈底）→ 必须播退场动画（§4.3）
    await act(async () => h.go(-1))
    expect(level(), '后退立即置 data-level').toBe('2')
    expect(
      l1().classList.contains('show') && l1().classList.contains('zpre'),
      'l1 应处于退场预备态（播退场动画）；按 instant 处理会直接摘成无 show/zpre',
    ).toBeTruthy()
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('2')
    // 无 idx 记录的 idxRef 已归位到 0：此后前进到 idx1 仍按 instant 直落
    await act(async () => h.go(1))
    expect(level()).toBe('1')
    expect(l1().classList.contains('show') && !l1().classList.contains('zpre'), '前进到项目按 instant 直落').toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

test('修复轮 1 I2：会话不在已加载列表里（列表非空）→ 解析把会话补进 VM 列表后按 instant 重放进入会话', async () => {
  vi.useFakeTimers()
  try {
    // 已加载分页只有 p2p（dui 不在），深链指向 dui-1：查找完成前先按未知落 L2
    const { rerenderWith } = await mount(['/session/dui-1'], undefined, [P2P])
    await act(async () => vi.advanceTimersByTime(720)) // flythrough 收尾
    assertConsistent('2')
    // 旧数据层的深链查找完成（App 的 composeConstellations 把合成条目 + 会话拼进 VM 列表）：
    // 引擎的重放必须还挂着，且按 instant 进会话
    await rerenderWith(VMS)
    expect(level(), '解析结果到达后重放进入会话').toBe('0')
    expect(l0().classList.contains('show') && !l0().classList.contains('zpre'), '重放按 instant（无入场预备态）').toBeTruthy()
    expect(document.getElementById('trailNode')!.textContent).toBe('修复 Chat 流式 Markdown 抖动')
    expect(document.getElementById('trailProj')!.textContent).toBe('devanywhere-ui')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

test('修复轮 1 I2：composeConstellations——深链解析的合成项目不在分页里时注入单会话星座；已在分页里 / 无解析结果时不注入', () => {
  // 与 useProjectsState L1026-1034 的合成条目同构：sessions 为空
  const synth: Project = {
    projectId: 'dui', path: '/', fullPath: '/', displayName: 'devanywhere-ui', isStarred: false,
    sessions: [], sessionMeta: { hasMore: false, total: 0 },
  }
  // 与 L1038-1048 的解析结果同构：标题走 summary 回退
  // 解析成功字面量同构（恒带 createdAt/lastActivity 键，见 duiOldSession 的注释）
  const session: ProjectSession = { id: 'dui-1', summary: 'settled/pending 双段缓存', __provider: 'claude', __projectId: 'dui', createdAt: undefined, lastActivity: undefined }
  const p2pProject: Project = { projectId: 'p2p', path: '/p2p', fullPath: '/p2p', displayName: 'PeerToPeer-net', isStarred: false, sessions: [] }
  const duiProject: Project = { ...synth, sessions: [] }
  const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }

  const composed = composeConstellations([p2pProject], synth, session, opts)
  expect(composed.map((c) => c.id)).toStrictEqual(['p2p', 'dui'])
  expect(composed[1].sessions.length).toBe(1)
  expect(composed[1].sessions[0].id).toBe('dui-1')
  expect(composed[1].sessions[0].title).toBe('settled/pending 双段缓存')

  // 会话的所属项目已在分页里：不注入第二条
  const inList = composeConstellations([duiProject, p2pProject], synth, session, opts)
  expect(inList.map((c) => c.id)).toStrictEqual(['dui', 'p2p'])

  // 无解析结果（selectedProject/selectedSession 缺省）：原样返回
  expect(composeConstellations([p2pProject], null, null, opts).map((c) => c.id)).toStrictEqual(['p2p'])
})

// ---------------- 修复轮 2（复审 I2 主场景 + Minor 注释重复） ----------------

// hook L1017–1022 的主场景形态：selectedProject 就是已加载列表里的那个项目本体，
// 只有首屏会话（服务端每项目默认 20 条）；深链指向首屏之外的旧会话
const duiRaw: Project = {
  projectId: 'dui', path: '/', fullPath: '/', displayName: 'devanywhere-ui', isStarred: false,
  sessions: [{ id: 'dui-1', title: '首屏第一条', summary: '', provider: 'claude', messageCount: 1, unread: 0 }],
  sessionMeta: { hasMore: true, total: 20 },
}
const p2pRaw: Project = { projectId: 'p2p', path: '/p2p', fullPath: '/p2p', displayName: 'PeerToPeer-net', isStarred: false, sessions: [] }
const duiOldSession: ProjectSession = {
  id: 'dui-old', summary: '分页外的旧会话', __provider: 'claude', __projectId: 'dui',
  // 与 hook 解析成功的字面量（useProjectsState L1038–1048）同构：恒带这两个键（值可为 undefined）；
  // 查找失败的占位（L994–999）没有它们——修复轮 3 的注入判别依据
  createdAt: undefined, lastActivity: undefined,
}

test('修复轮 2 I2：composeConstellations 主场景——项目已加载、会话超出首屏分页：把会话补进该项目的 sessions（不造重复星座）；会话已在首屏时不重复注入', () => {
  const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }
  const composed = composeConstellations([duiRaw, p2pRaw], duiRaw, duiOldSession, opts)
  expect(composed.map((c) => c.id), '不造重复星座').toStrictEqual(['dui', 'p2p'])
  expect(composed[0].sessions.map((s) => s.id)).toStrictEqual(['dui-1', 'dui-old'])
  expect(composed[0].sessions[1].title).toBe('分页外的旧会话')
  expect(composed[0].sessions[0].title).toBe('首屏第一条')

  // 会话已在首屏（普通深链命中 / ws 已补）：不重复注入
  const dup = composeConstellations([duiRaw, p2pRaw], duiRaw, { ...duiOldSession, id: 'dui-1' }, opts)
  expect(dup[0].sessions.map((s) => s.id)).toStrictEqual(['dui-1'])
})

test('修复轮 2 I2：主场景端到端——解析结果（selectedProject=已加载项目 + selectedSession）到达后立刻 instant 落 L0，不等下一轮数据刷新', async () => {
  vi.useFakeTimers()
  try {
    const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }
    const pre = composeConstellations([duiRaw, p2pRaw], null, null, opts)
    const post = composeConstellations([duiRaw, p2pRaw], duiRaw, duiOldSession, opts)
    const { rerenderWith } = await mount(['/session/dui-old'], undefined, pre)
    await act(async () => vi.advanceTimersByTime(720)) // 解析前会话不可见：先按未知落 L2（fallback 挂起）
    assertConsistent('2')
    await rerenderWith(post)
    expect(level(), '解析完成立刻 instant 落 L0').toBe('0')
    expect(l0().classList.contains('show') && !l0().classList.contains('zpre'), '重放按 instant（无入场预备态）').toBeTruthy()
    expect(document.getElementById('trailNode')!.textContent).toBe('分页外的旧会话')
    expect(document.getElementById('trailProj')!.textContent).toBe('devanywhere-ui')
    await act(async () => vi.advanceTimersByTime(720))
    assertConsistent('0')
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- 修复轮 3（复审 2 新增 N1 / N2） ----------------

test('修复轮 3 N1：并入基底以 projects 里对应的项目为源——selectedProject 是合成/快照条目（sessions 不全）时，星座保留原有会话 + 深链会话', () => {
  const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }
  // 冷深链竞态：查找先于项目列表返回 → selectedProject = 合成条目（sessions: []，hook L1026–1034）；
  // 项目列表随后到达（projects 里有首屏 dui-1）。并入路径必须以 projects[idx] 为映射源，
  // 否则星座塌缩成只剩深链节点，且此后 ws 增量永远不显示。
  const synth: Project = {
    projectId: 'dui', path: '/', fullPath: '/', displayName: 'devanywhere-ui', isStarred: false,
    sessions: [], sessionMeta: { hasMore: false, total: 0 },
  }
  const composed = composeConstellations([duiRaw, p2pRaw], synth, duiOldSession, opts)
  expect(composed.map((c) => c.id)).toStrictEqual(['dui', 'p2p'])
  expect(composed[0].sessions.map((s) => s.id), '原有首屏会话不被快照条目挤掉').toStrictEqual(['dui-1', 'dui-old'])
  expect(composed[0].sessions[1].title).toBe('分页外的旧会话')
})

test('修复轮 3 N2：查找失败的占位条目（hook L994–999，无 createdAt/lastActivity 键）不是会话证据——不注入，引擎维持 L2', () => {
  const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }
  // 与 hook L994–999 同构：只有四个键，没有 createdAt / lastActivity
  const placeholder: ProjectSession = { id: 'dui-ghost', __provider: 'claude', __projectId: 'dui', summary: '' }
  const composed = composeConstellations([duiRaw, p2pRaw], duiRaw, placeholder, opts)
  expect(composed.map((c) => c.id)).toStrictEqual(['dui', 'p2p'])
  expect(composed[0].sessions.map((s) => s.id), '占位不得成为幽灵会话').toStrictEqual(['dui-1'])
  expect(composed.some((c) => c.sessions.some((s) => s.id === 'dui-ghost'))).not.toBeTruthy()
})

test('修复轮 3 N2：端到端——未知会话 id 的占位到达后层级保持 L2（不落 L0 幽灵会话）', async () => {
  vi.useFakeTimers()
  try {
    const opts = { isRunning: () => false, attention: new Set<string>(), layout: { nodes: {}, projects: {} } }
    const pre = composeConstellations([duiRaw, p2pRaw], null, null, opts)
    // 先深链有效会话（selectedProject 就位）→ 再导航到不存在的 /session/:id → 查找 404 → 占位
    const post = composeConstellations([duiRaw, p2pRaw], duiRaw, { id: 'dui-ghost', __provider: 'claude', __projectId: 'dui', summary: '' }, opts)
    const { rerenderWith } = await mount(['/session/dui-ghost'], undefined, pre)
    await act(async () => vi.advanceTimersByTime(720)) // 解析前按未知落 L2（fallback 挂起）
    assertConsistent('2')
    await rerenderWith(post)
    expect(level(), '占位不是会话：维持 L2（引擎未知 id 口径）').toBe('2')
    assertConsistent('2')
    expect(post.some((c) => c.sessions.some((s) => s.id === 'dui-ghost')), 'VM 列表里没有多出来的占位会话').not.toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

afterEach(() => {
  captured = null
})
