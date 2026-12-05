// src/m3x/tests/nodeDrag.test.ts —— 第 4 期任务 3：节点拖动重排与长按（SSOT onNodeDown L2015-2043 /
// armLongPress L2045-2061；阈值 L2025、clamp L2027-2028、长按 L2055-2056）。
// 纯函数逐值表格 + Node pointer 层交互（jsdom 没有 PointerEvent 构造器：裸 MouseEvent 派发同类型名
// ——两侧处理器都只读 clientX/button/target，SSOT 同款不判构造器；drag-frames 的浏览器侧用真
// PointerEvent）+ useCanvasActions.onNodeMoved 合并落盘（accent 取当前 VM 值、一次写入）。
import { act, render } from '@testing-library/react'
import { createElement, useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { Node, type NodeProps } from '@/m3x/shell/Node'
import { World } from '@/m3x/shell/World'
import {
  clampDragPos,
  DRAG_THRESHOLD_PX,
  dragPxToLayoutPos,
  LONG_PRESS_CANCEL_PX,
  LONG_PRESS_MS,
} from '@/m3x/shell/nodeDrag'
import { useCanvasActions, type CanvasActionsDeps } from '@/m3x/shell/useCanvasActions'
import type { CanvasLayout, ConstellationVM, NodeVM } from '@/m3x/viewmodels'

// ---------------- 演示 VM（与 nodeMenu.test 同一套形状） ----------------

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
  ],
}

// ---------------- 派发与矩形辅助 ----------------

type RectInit = { left: number; top: number; width: number; height: number }
const rect = ({ left, top, width, height }: RectInit): DOMRect =>
  ({ left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) }) as DOMRect

// jsdom 没有 PointerEvent 构造器（fireEvent.pointer* 会退化成无坐标的 Event）：裸 MouseEvent 派发
// 同类型名。down 派发到元素（bubbles 上浮无妨，监听器就在元素上）；move/up 派发到 document
// （SSOT/App 的拖动监听都挂 document，L2041-2042 / Node pointer 层同款）。
const pointerDown = (el: Element, x: number, y: number, button = 0) =>
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button, clientX: x, clientY: y }))
const pointerMove = (x: number, y: number) =>
  document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, cancelable: true, clientX: x, clientY: y }))
const pointerUp = (x: number, y: number) =>
  document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: x, clientY: y }))

type MovableArticle = HTMLElement & { _moved?: boolean; _lpBound?: boolean }

const nodeEl = () => document.querySelector<HTMLElement>('#canvas .node')!

/**
 * 矩形桩：field = 节点的 parentElement（.const-field），node 自身矩形 (48,128) 145×92。
 * 返回 ox/oy（节点相对字段）与字段尺寸，供断言里手工换算落盘 % 用。
 */
const stubRects = (el: HTMLElement, fieldW = 400, fieldH = 800) => {
  el.parentElement!.getBoundingClientRect = () => rect({ left: 0, top: 0, width: fieldW, height: fieldH })
  el.getBoundingClientRect = () => rect({ left: 48, top: 128, width: 145, height: 92 })
  return { ox: 48, oy: 128, fieldW, fieldH }
}

// Node 单体挂载（pointer 层与 hover 层都不依赖 Constellation 上下文；#canvas[data-size] 供档位守卫）
const mountNode = (size: 'expanded' | 'medium' | 'compact', props: Partial<NodeProps> = {}) =>
  render(
    createElement('div', { id: 'canvas', 'data-size': size },
      createElement('div', { className: 'const-field' },
        createElement(Node, { node: DUI.sessions[0], projectId: 'dui', projectName: 'devanywhere-ui', ...props }),
      ),
    ),
  )

afterEach(() => {
  vi.useRealTimers()
})

// ---------------- A. 纯函数（阈值常量 / clamp / px↔%） ----------------

test('阈值常量 = SSOT 原值：DRAG_THRESHOLD_PX 6（L2025）、LONG_PRESS_MS 450（L2055）、LONG_PRESS_CANCEL_PX 8（L2056）', () => {
  expect(DRAG_THRESHOLD_PX).toBe(6)
  expect(LONG_PRESS_MS).toBe(450)
  expect(LONG_PRESS_CANCEL_PX).toBe(8)
})

test('clampDragPos 逐值表格（L2027-2028 原式：nx∈[-40, fieldW-nodeW+40]，ny∈[-24, fieldH-nodeH+24]）', () => {
  // [ox, oy, dx, dy, fieldW, fieldH, nodeW, nodeH, expected]
  const rows: Array<[number, number, number, number, number, number, number, number, { nx: number; ny: number }]> = [
    [-50, 100, -10, 0, 400, 800, 145, 92, { nx: -40, ny: 100 }], // 左界 -40（ox+dx=-60 被钳）
    [380, 100, 100, 0, 400, 800, 145, 92, { nx: 295, ny: 100 }], // 右界 fieldW-nodeW+40 = 295
    [100, -30, 0, -10, 400, 800, 145, 92, { nx: 100, ny: -24 }], // 上界 -24
    [100, 720, 0, 30, 400, 800, 145, 92, { nx: 100, ny: 732 }],  // 下界 fieldH-nodeH+24 = 732
    [100, 200, 40, 24, 400, 800, 145, 92, { nx: 140, ny: 224 }], // 中间值不钳
    [-40, -24, 0, 0, 400, 800, 145, 92, { nx: -40, ny: -24 }],   // 恰在下左界
    [295, 732, 0, 0, 400, 800, 145, 92, { nx: 295, ny: 732 }],   // 恰在上右界
  ]
  for (const [ox, oy, dx, dy, fieldW, fieldH, nodeW, nodeH, expected] of rows) {
    expect(
      clampDragPos(ox, oy, dx, dy, fieldW, fieldH, nodeW, nodeH),
      `ox=${ox} oy=${oy} dx=${dx} dy=${dy}`,
    ).toStrictEqual(
      expected,
    )
  }
})

test('dragPxToLayoutPos：0→0、100/400→25、33.333…→round2 两位（与 placeProject 同口径）、字段 0→null', () => {
  expect(dragPxToLayoutPos(0, 0, 400, 800)).toStrictEqual({ nx: 0, ny: 0 })
  expect(dragPxToLayoutPos(100, 400, 400, 800)).toStrictEqual({ nx: 25, ny: 50 })
  expect(dragPxToLayoutPos(100, 58, 300, 800), '100/300*100=33.333… → 33.33').toStrictEqual({ nx: 33.33, ny: 7.25 })
  expect(dragPxToLayoutPos(133.3333333, 400, 400, 800)).toStrictEqual({ nx: 33.33, ny: 50 })
  expect(dragPxToLayoutPos(10, 10, 0, 800), '字段宽 0 → null').toBeNull()
  expect(dragPxToLayoutPos(10, 10, 400, 0), '字段高 0 → null').toBeNull()
})

// ---------------- B. 档位矩阵（仅 expanded 可拖；目标/button 守卫） ----------------

test('档位矩阵：medium / compact 下 pointerdown+move(≥6px) 不进入拖动态、不写 px、up 不落盘（仅 expanded 可拖）', () => {
  for (const size of ['medium', 'compact'] as const) {
    const onSaveNodePosition = vi.fn()
    const view = mountNode(size, { onSaveNodePosition })
    const el = nodeEl()
    stubRects(el)
    pointerDown(el, 148, 174) // 节点中心
    pointerMove(188, 198)     // +40/+24
    expect(el.classList.contains('dragging'), `${size} 无 .dragging`).toBe(false)
    expect(el.style.left, `${size} 保留 % 初值（不写 px）`).toBe('12%')
    expect(el.style.transition, `${size} 不动 transition`).toBe('')
    pointerUp(188, 198)
    expect(onSaveNodePosition.mock.calls.length, `${size} 不落盘`).toBe(0)
    view.unmount()
  }
})

test('目标守卫（L2017）：pointerdown 命中 .node-more / .menu 内部不进入拖动态；button≠0 忽略（L2016）', () => {
  const onSaveNodePosition = vi.fn()
  const view = mountNode('expanded', { onSaveNodePosition })
  const el = nodeEl()
  stubRects(el)

  pointerDown(el.querySelector('.node-more')!, 148, 174)
  pointerMove(188, 198)
  expect(el.classList.contains('dragging'), '.node-more 上不拖').toBe(false)
  pointerUp(188, 198)

  pointerDown(el.querySelector('[data-nact="open"]')!, 148, 174)
  pointerMove(188, 198)
  expect(el.classList.contains('dragging'), '.menu 内部不拖').toBe(false)
  pointerUp(188, 198)

  pointerDown(el, 148, 174, 2) // 右键
  pointerMove(188, 198)
  expect(el.classList.contains('dragging'), 'button≠0 忽略').toBe(false)
  pointerUp(188, 198)

  expect(onSaveNodePosition.mock.calls.length).toBe(0)
  view.unmount()
})

// ---------------- C. 拖动交互（expanded） ----------------

test('拖动交互：down+move(+40,+24) → .dragging + transition none + px 位置 + preview.hide()；up → 摘类/恢复/settle + 520ms 摘 + 落盘 % 恰一次 + 60ms 清 _moved', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const onSaveNodePosition = vi.fn()
  const preview = { show: vi.fn(), hideSoon: vi.fn(), hide: vi.fn() }
  mountNode('expanded', { onSaveNodePosition, preview })
  const el = nodeEl()
  stubRects(el) // ox=48 oy=128，field 400×800

  pointerDown(el, 148, 174)
  pointerMove(188, 198) // +40/+24
  expect(el.classList.contains('dragging'), '.dragging（L2026）').toBe(true)
  expect(el.style.transition, '拖动中 transition none（L2026）').toBe('none')
  expect(el.style.left, 'px 位置 = ox+40（覆盖 % 初值）').toBe('88px')
  expect(el.style.top, 'px 位置 = oy+24').toBe('152px')
  expect((el as MovableArticle)._moved, 'el._moved = true（click 抑制，L2026）').toBe(true)
  expect(preview.hide.mock.calls.length, 'mm 里 preview?.hide() 恰一次（SSOT prHide）').toBe(1)

  pointerUp(188, 198)
  expect(el.classList.contains('dragging'), 'up 摘 .dragging（L2035）').toBe(false)
  expect(el.style.transition, '恢复 transition（L2035）').toBe('')
  expect(el.classList.contains('settle'), '加 .settle（L2036）').toBe(true)
  expect(
    onSaveNodePosition.mock.calls,
    'up 且 moved 落盘恰一次：88/400*100=22、152/800*100=19',
  ).toStrictEqual(
    [['dui-1', 'dui', 22, 19]],
  )

  act(() => { vi.advanceTimersByTime(60) })
  expect((el as MovableArticle)._moved, '60ms 后清 _moved（L2038）').toBe(false)
  expect(el.classList.contains('settle'), '520ms 未到 settle 还在').toBe(true)

  act(() => { vi.advanceTimersByTime(460) })
  expect(el.classList.contains('settle'), '520ms 摘 .settle（L2037，RM 同处理）').toBe(false)
})

test('阈值边界（L2025 |dx|+|dy|<6 不算拖）：累计 5px 不拖不落盘；恰 6px 算拖', () => {
  const onSave1 = vi.fn()
  const view1 = mountNode('expanded', { onSaveNodePosition: onSave1 })
  const el1 = nodeEl()
  stubRects(el1)
  pointerDown(el1, 148, 174)
  pointerMove(151, 174) // dx=3
  pointerMove(153, 174) // dx=5（自 startX 起算）
  expect(el1.classList.contains('dragging'), '<6px 不进入拖动态').toBe(false)
  pointerUp(153, 174)
  expect(onSave1.mock.calls.length, '<6px 不落盘').toBe(0)
  expect((el1 as MovableArticle)._moved, '<6px 不置 _moved').toBe(undefined)
  view1.unmount()

  const onSave2 = vi.fn()
  const view2 = mountNode('expanded', { onSaveNodePosition: onSave2 })
  const el2 = nodeEl()
  stubRects(el2)
  pointerDown(el2, 148, 174)
  pointerMove(154, 174) // dx=6（条件是 <6 才忽略）
  expect(el2.classList.contains('dragging'), '恰 6px 算拖').toBe(true)
  pointerUp(154, 174)
  expect(onSave2.mock.calls.length, '拖了就落盘').toBe(1)
  view2.unmount()
})

test('拖动 clamp 进交互：move 超出字段右界 → px 钉在 fieldW-nodeW+40=295，落盘 73.75%', () => {
  const onSaveNodePosition = vi.fn()
  mountNode('expanded', { onSaveNodePosition })
  const el = nodeEl()
  stubRects(el)
  pointerDown(el, 148, 174)
  pointerMove(148 + 1000, 174 + 40) // 远超右界
  expect(el.style.left, 'clamp 到右界').toBe('295px')
  pointerUp(1148, 214)
  expect(onSaveNodePosition.mock.calls, '295/400*100=73.75、168/800*100=21').toStrictEqual([['dui-1', 'dui', 73.75, 21]])
})

// ---------------- D. 长按（仅 compact；armLongPress L2045-2061） ----------------

test('长按：compact + pointerdown + 450ms → onBubbleRequest 恰一次（SSOT 死代码按函数语义接线，CP4 裁定②a）', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const onBubbleRequest = vi.fn()
  mountNode('compact', { onBubbleRequest })
  pointerDown(nodeEl(), 100, 100)
  act(() => { vi.advanceTimersByTime(449) })
  expect(onBubbleRequest.mock.calls.length, '449ms 未发').toBe(0)
  act(() => { vi.advanceTimersByTime(1) })
  expect(onBubbleRequest.mock.calls, '450ms 发射（L2055）').toStrictEqual([['dui-1', 'dui']])
})

test('长按取消：提前抬起不触发；移动 >8px 取消；恰 8px 不取消（L2056 严格大于）', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

  const onBubble1 = vi.fn()
  const view1 = mountNode('compact', { onBubbleRequest: onBubble1 })
  pointerDown(nodeEl(), 100, 100)
  pointerUp(100, 100) // 抬起 → clear
  act(() => { vi.advanceTimersByTime(1000) })
  expect(onBubble1.mock.calls.length, '抬起取消').toBe(0)
  view1.unmount()

  const onBubble2 = vi.fn()
  const view2 = mountNode('compact', { onBubbleRequest: onBubble2 })
  pointerDown(nodeEl(), 100, 100)
  pointerMove(106, 103) // |dx|+|dy| = 9 > 8 → cancel
  act(() => { vi.advanceTimersByTime(1000) })
  expect(onBubble2.mock.calls.length, '移动 >8px 取消').toBe(0)
  view2.unmount()

  const onBubble3 = vi.fn()
  const view3 = mountNode('compact', { onBubbleRequest: onBubble3 })
  pointerDown(nodeEl(), 100, 100)
  pointerMove(105, 103) // 8 → 不取消
  act(() => { vi.advanceTimersByTime(450) })
  expect(onBubble3.mock.calls.length, '恰 8px 不取消').toBe(1)
  view3.unmount()
})

test('长按档位矩阵：expanded / medium 不触发（仅 compact，L2048）；.node-more/.menu 目标不触发（L2049）', () => {
  for (const size of ['expanded', 'medium'] as const) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const onBubbleRequest = vi.fn()
    const view = mountNode(size, { onBubbleRequest })
    pointerDown(nodeEl(), 100, 100)
    act(() => { vi.advanceTimersByTime(450) })
    expect(onBubbleRequest.mock.calls.length, `${size} 长按不触发`).toBe(0)
    view.unmount()
    vi.useRealTimers()
  }

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const onBubbleRequest = vi.fn()
  mountNode('compact', { onBubbleRequest })
  pointerDown(nodeEl().querySelector('.node-more')!, 100, 100)
  act(() => { vi.advanceTimersByTime(450) })
  expect(onBubbleRequest.mock.calls.length, '.node-more 目标不触发').toBe(0)
})

test('_lpBound 一次性绑定守卫（L2046 照搬）：重复按压仍各一发，不重复绑定', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const onBubbleRequest = vi.fn()
  mountNode('compact', { onBubbleRequest })
  const el = nodeEl() as MovableArticle
  pointerDown(el, 100, 100)
  pointerUp(100, 100)
  pointerDown(el, 100, 100) // 第二次按压
  act(() => { vi.advanceTimersByTime(450) })
  expect(onBubbleRequest.mock.calls.length, '每次按压至多一发（无重复绑定）').toBe(1)
  expect(el._lpBound, '_lpBound 守卫置位').toBe(true)
})

// ---------------- E. World 三级透传（接线登记表：onSaveNodePosition 有真实消费者） ----------------

test('World → Constellation → Node 透传 onSaveNodePosition：真实拖动 up 以 % 落盘（接线登记表核对）', () => {
  const onSaveNodePosition = vi.fn()
  render(
    createElement('div', { id: 'canvas', 'data-size': 'expanded' },
      createElement('div', { id: 'l2' },
        createElement(World, { constellations: [DUI], onSaveNodePosition }),
      ),
    ),
  )
  const el = document.querySelector<HTMLElement>('#world .node')!
  stubRects(el)
  pointerDown(el, 148, 174)
  pointerMove(188, 198)
  pointerUp(188, 198)
  expect(onSaveNodePosition.mock.calls, '透传到位，落盘 = px→%').toStrictEqual([['dui-1', 'dui', 22, 19]])
})

// ---------------- F. useCanvasActions.onNodeMoved（合并写入 / accent 保留 / 浅克隆纪律） ----------------

type Captured = ReturnType<typeof useCanvasActions>
let captured: Captured | null = null

const Harness = (props: { vms: ConstellationVM[]; deps: Omit<CanvasActionsDeps, 'constellations'> }) => {
  const actions = useCanvasActions({ ...props.deps, constellations: props.vms })
  // oxlint react/globals 不许渲染期改外部变量，放 effect（act 会把它冲刷出来；nodeMenu.test 同款）
  useEffect(() => {
    captured = actions
  })
  return null
}

const baseDeps = (overrides: Partial<CanvasActionsDeps> = {}): Omit<CanvasActionsDeps, 'constellations'> => ({
  route: { name: 'canvas' },
  projects: [],
  api: { deleteSession: async () => new Response('{}', { status: 200 }) },
  createSession: async () => ({ ok: true, sessionId: 'new-9' }),
  registerSession: () => {},
  notify: () => {},
  onSessionDeleted: () => {},
  loadLayout: () => ({ nodes: {}, projects: {} }),
  saveLayout: () => {},
  ...overrides,
})

beforeEach(() => {
  captured = null
})

test('onNodeMoved 合并写入：accent 取当前 VM 值保留、既有 nodes/projects 原样、saveLayout 恰一次、loadLayout() 返回值不被改', async () => {
  const initial: CanvasLayout = {
    nodes: { 'dui-1': { nx: 5, ny: 16, a: 0 }, 'dui-2': { nx: 52, ny: 4, a: 1 } },
    projects: { dui: { x: 3, y: 10, w: 52, h: 64, a: 0 } },
  }
  const saved: CanvasLayout[] = []
  const vms: ConstellationVM[] = [{ ...DUI, sessions: [{ ...DUI.sessions[0], accent: 3 }, DUI.sessions[1]] }]
  await act(async () => {
    render(createElement(Harness, { vms, deps: baseDeps({ loadLayout: () => initial, saveLayout: (n) => saved.push(n) }) }))
  })

  captured!.onNodeMoved('dui-1', 'dui', 22, 19)

  expect(saved.length, 'saveLayout 一次写入（writeUserPreference 是服务端同步请求）').toBe(1)
  expect(saved[0].nodes['dui-1'], 'accent 取当前 VM 值（3），位置 = 落盘 %').toStrictEqual({ nx: 22, ny: 19, a: 3 })
  expect(saved[0].nodes['dui-2'], '既有节点浅合并保留').toStrictEqual({ nx: 52, ny: 4, a: 1 })
  expect(saved[0].projects, 'projects 不动').toStrictEqual({ dui: { x: 3, y: 10, w: 52, h: 64, a: 0 } })
  expect(initial.nodes['dui-1'], 'loadLayout() 返回值未被原地改写（裁定 6）').toStrictEqual({ nx: 5, ny: 16, a: 0 })
  expect(initial.nodes['dui-2']).toStrictEqual({ nx: 52, ny: 4, a: 1 })
  expect(initial.projects).toStrictEqual({ dui: { x: 3, y: 10, w: 52, h: 64, a: 0 } })
})

test('onNodeMoved accent 兜底链：无布局条目时取 VM accent（i%6 路径）；VM 与布局都没有时落 0', async () => {
  const saved: CanvasLayout[] = []
  // loadLayout 走累积存储（readLayout 的生产语义：返回已存布局），跨调用合并由此真实成立
  let store: CanvasLayout = { nodes: {}, projects: {} }
  const vms: ConstellationVM[] = [{ ...DUI, sessions: [{ ...DUI.sessions[0], accent: 4, id: 'fresh-1' }] }]
  await act(async () => {
    render(createElement(Harness, {
      vms,
      deps: baseDeps({
        loadLayout: () => JSON.parse(JSON.stringify(store)),
        saveLayout: (n) => { store = n; saved.push(n) },
      }),
    }))
  })

  captured!.onNodeMoved('fresh-1', 'dui', 30, 40)
  expect(saved[0].nodes['fresh-1'], '无布局条目 → accent 取 VM 值').toStrictEqual({ nx: 30, ny: 40, a: 4 })

  captured!.onNodeMoved('ghost', 'dui', 1, 2)
  expect(saved.length).toBe(2)
  expect(saved[1].nodes['ghost'], 'VM 与布局都无 → 落 0').toStrictEqual({ nx: 1, ny: 2, a: 0 })
  expect(saved[1].nodes['fresh-1'], '跨调用浅合并保留').toStrictEqual({ nx: 30, ny: 40, a: 4 })
})
