// src/m3x/tests/previewRing.test.tsx —— 第 4 期任务 2：Expanded 预览环（prShowFor L2065-2083 /
// prLoop L2084-2089 / prMove L2090-2096 / prHideSoon L2097 / prHide L2098 / 绑定 L1966-1967 与
// L2100-2101 的 React 化）。期望模板从 SSOT 逐字符手抄（React 序列化形态：<use> 带闭合标签、
// 无值属性写 =""）；unread-badge 的内联 --na 按「活 DOM 的 CSSOM 序列化形态」抄（React 经
// style.setProperty 写入，冒号后加空格、补尾分号——orbitView.test 的 odDetail 同款注记）。
// 交互走真实 controller 调用与 DOM 事件；spring 位置用假定时器驱动 rAF 帧观察（fake timers）。
import { act, fireEvent, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

import { PreviewRing, type PreviewRingController } from '@/m3x/shell/PreviewRing'
import { World } from '@/m3x/shell/World'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'

// ---------------- 演示 VM（与 SSOT PROJECTS[0] 数据字面量同值，orbitView.test 同款） ----------------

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
// prShowFor（L2065-2083）写入 #previewRing 的 innerHTML（外层容器的 --na 与 .show 在组件上）。

const prTemplate = (n: NodeVM, p: ConstellationVM) =>
  '<div class="pr-head"><span class="pr-ava"><svg class="ic s18"><use href="#' + n.icon + '"></use></svg></span>'
  + '<div class="pr-t" title="' + n.title + '">' + n.title + '</div></div>'
  + '<div class="pr-meta"><span class="prov-chip">' + n.provider + '</span><span class="node-msgs">' + p.name + '</span>'
  + (n.unread ? '<span class="unread-badge" style="--na: var(--a' + (n.accent + 1) + ');">' + n.unread + '</span>' : '')
  + (n.st === 'run' ? '<span class="statuschip ok">运行中</span>' : n.st === 'attn' ? '<span class="statuschip warn">需注意</span>' : '<span class="statuschip off">空闲</span>') + '</div>'
  + '<div class="pr-body">' + (n.summary || '') + '</div>'
  + '<div class="pr-actions"><button class="btn btn-filled sm" data-pr-open="">进入节点</button><button class="btn btn-text sm" data-pr-proj="">聚焦星座</button></div>'

// ---------------- 挂载辅助 ----------------

/** 挂 PreviewRing（返回 controller），包在 #canvas[data-size] > #l2 里（档位守卫与定位基准都读它们）。 */
const mountRing = (size: 'expanded' | 'medium' = 'expanded') => {
  const ref = createRef<PreviewRingController>()
  const view = render(
    <div id="canvas" data-size={size}>
      <div id="l2">
        <PreviewRing ref={ref} projects={[DUI]} />
      </div>
    </div>,
  )
  return { view, controller: ref.current! }
}

const ring = () => document.getElementById('previewRing')!

// show() 里 setState（内容 = 状态驱动模板）：测试里经 act 包住，内容同步落 DOM（RTL fireEvent 同款）
const show = (c: PreviewRingController, id: string) => act(() => { c.show(nodeEl(), id) })

const nodeEl = () => document.querySelector<HTMLElement>('#world .node')!

// 档位守卫/定位基准要读 #canvas 与 #l2；spring 定位用可测矩形（0.62/0.42 → 620/336）
const stubL2Rect = () => {
  const l2 = document.getElementById('l2')!
  l2.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800, toJSON: () => ({}) }) as DOMRect
}

// restoreMocks: true 只恢复 vi.spyOn 的桩；fake timers 必须逐用例自己还原
afterEach(() => {
  vi.useRealTimers()
})

// ---------------- 测试 ----------------

test('show() → .show 类 + 容器 --na + innerHTML 逐字符等于 prShowFor 模板（L2065-2083）', () => {
  const { controller } = mountRing()
  stubL2Rect()

  show(controller, 'dui-1')

  const pr = ring()
  expect(pr.classList.contains('show'), '.show 类').toBeTruthy()
  expect(pr.style.getPropertyValue('--na'), '容器 --na 取节点 accent').toBe('var(--a1)')
  expect(pr.innerHTML).toBe(prTemplate(DUI.sessions[0], DUI))
})

test('pr-meta 是星座名 p.name，不是 msgs 条数（与 od-meta 的评审易混点，L2071）', () => {
  const { controller } = mountRing()
  show(controller, 'dui-1')

  const html = ring().innerHTML
  expect(html.includes('<span class="node-msgs">devanywhere-ui</span>'), 'node-msgs 装星座名').toBeTruthy()
  expect(html.includes('条</span>'), '没有「N 条」拼接（od-meta 才有）').not.toBeTruthy()
})

test('statuschip 三态映射表逐态断言：run→ok 运行中 / attn→warn 需注意 / idle→off 空闲（L2072）', () => {
  const { controller } = mountRing()
  const pr = ring()

  show(controller, 'dui-1')
  expect(pr.innerHTML.includes('<span class="statuschip ok">运行中</span>'), 'run → ok 运行中').toBeTruthy()

  show(controller, 'dui-3')
  expect(pr.innerHTML.includes('<span class="statuschip warn">需注意</span>'), 'attn → warn 需注意').toBeTruthy()

  show(controller, 'dui-2')
  expect(pr.innerHTML.includes('<span class="statuschip off">空闲</span>'), 'idle → off 空闲').toBeTruthy()
})

test('unread-badge 条件渲染 + 内联 --na：非零才渲染（L2071），零时无徽标', () => {
  const { controller } = mountRing()
  const pr = ring()

  show(controller, 'dui-1')
  expect(pr.innerHTML.includes('<span class="unread-badge" style="--na: var(--a1);">3</span>'), 'unread=3 带内联 --na').toBeTruthy()

  show(controller, 'dui-2')
  expect(pr.innerHTML.includes('unread-badge'), 'unread=0 无徽标').not.toBeTruthy()
})

test('size=medium 时 show() no-op（L2066 档位守卫），未知 nodeId 也 no-op（nodeById 守卫）', () => {
  const medium = mountRing('medium')
  show(medium.controller, 'dui-1')
  expect(ring().classList.contains('show'), 'medium 不呈现').not.toBeTruthy()
  expect(ring().innerHTML, '内容不写入').toBe('')
  medium.view.unmount()

  const expanded = mountRing()
  show(expanded.controller, 'nope')
  expect(ring().classList.contains('show'), '未知 nodeId 不呈现').not.toBeTruthy()
  expect(ring().innerHTML, '内容不写入').toBe('')
})

test('data-pr-open click → onOpenNode(sessionId, projectId) 恰一次 + hide（类摘除）；data-pr-proj 同式 → onOpenProject', () => {
  const onOpenNode = vi.fn()
  const onOpenProject = vi.fn()
  const ref = createRef<PreviewRingController>()
  render(
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <PreviewRing ref={ref} projects={[DUI]} onOpenNode={onOpenNode} onOpenProject={onOpenProject} />
      </div>
    </div>,
  )
  show(ref.current!, 'dui-1')

  fireEvent.click(document.querySelector('[data-pr-open]')!)
  expect(onOpenNode.mock.calls, 'onOpenNode 恰一次，参数 = (sessionId, projectId)').toStrictEqual([['dui-1', 'dui']])
  expect(ring().classList.contains('show'), '两钮点击先 hide').not.toBeTruthy()

  show(ref.current!, 'dui-1')
  fireEvent.click(document.querySelector('[data-pr-proj]')!)
  expect(onOpenProject.mock.calls, 'onOpenProject 恰一次').toStrictEqual([['dui']])
  expect(ring().classList.contains('show'), '类摘除').not.toBeTruthy()
})

test('hideSoon 220ms 后 hide（L2097，fake timers）；重排定时器以最后一次为准', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { controller } = mountRing()
  show(controller, 'dui-1')
  expect(ring().classList.contains('show')).toBeTruthy()

  controller.hideSoon()
  act(() => { vi.advanceTimersByTime(219) })
  expect(ring().classList.contains('show'), '219ms 还在').toBeTruthy()

  act(() => { vi.advanceTimersByTime(1) })
  expect(ring().classList.contains('show'), '220ms 摘除').not.toBeTruthy()

  // 重排：第一次计时到 100ms 时再次 hideSoon，旧的被清掉
  show(controller, 'dui-1')
  controller.hideSoon()
  act(() => { vi.advanceTimersByTime(100) })
  controller.hideSoon()
  act(() => { vi.advanceTimersByTime(219) })
  expect(ring().classList.contains('show'), '重排后 219ms 还在').toBeTruthy()
  act(() => { vi.advanceTimersByTime(1) })
  expect(ring().classList.contains('show'), '重排后 220ms 摘除').not.toBeTruthy()
})

test('pr 自身 mouseenter 清 hideSoon 定时器 / mouseleave hideSoon（L2100-2101，fake timers）', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { controller } = mountRing()
  show(controller, 'dui-1')

  controller.hideSoon()
  fireEvent.mouseEnter(ring())
  act(() => { vi.advanceTimersByTime(500) })
  expect(ring().classList.contains('show'), '移入预览环本身：待摘定时器被清').toBeTruthy()

  fireEvent.mouseLeave(ring())
  act(() => { vi.advanceTimersByTime(220) })
  expect(ring().classList.contains('show'), '移出预览环：220ms 后摘除').not.toBeTruthy()
})

test('hide() 立即摘类；hide 后再 show 位置重新初始化（可观察行为：style.left 被重写，L2098/L2078）', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  const { controller } = mountRing()
  stubL2Rect()

  show(controller, 'dui-1')
  act(() => { vi.advanceTimersByTime(16) }) // spring 循环第一帧：写 left=620px / top=336px
  expect(ring().style.left, '首显定位 r0.width*0.62').toBe('620px')
  expect(ring().style.top, '首显定位 r0.height*0.42').toBe('336px')

  controller.hide()
  expect(ring().classList.contains('show'), '立即摘类').not.toBeTruthy()
  ring().style.left = '999px' // 模拟漂移：复位后是否重新初始化，看 left 是否被重写回 620

  show(controller, 'dui-1')
  act(() => { vi.advanceTimersByTime(16) })
  expect(ring().style.left, '重新 show 位置重新初始化（prHide 把 prX/prY 归零语义）').toBe('620px')
})

test('外部摘 .show（nav 引擎 prHide 路径，useM3xNav 只摘类不复位）后再 show → 位置重新初始化（P2① 补偿分支 PreviewRing.tsx:123-126 直接钉住）', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  const { controller } = mountRing()
  stubL2Rect()

  show(controller, 'dui-1')
  act(() => { vi.advanceTimersByTime(16) })
  expect(ring().style.left).toBe('620px')
  ring().style.left = '999px' // 漂移
  // 外部摘 .show（引擎 prHide：只摘类、不复位 spring 位置——与 controller.hide() 的归零路径不同源）
  ring().classList.remove('show')
  expect(ring().classList.contains('show')).not.toBeTruthy()

  show(controller, 'dui-1')
  act(() => { vi.advanceTimersByTime(16) })
  expect(ring().style.left, 'show() 不可见时归零重初始化：left 被重写回 620').toBe('620px')
})

test('World 三级透传（World→Constellation→Node）+ World 内部闭环：真实 mouseenter 呈现预览环（SSOT L1966）', () => {
  render(
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <World constellations={[DUI]} level={2} />
      </div>
    </div>,
  )

  fireEvent.mouseEnter(nodeEl())
  expect(ring().classList.contains('show'), '节点 mouseenter → 预览环 .show').toBeTruthy()
  expect(ring().innerHTML.includes('<div class="pr-t" title="修复 Chat 流式 Markdown 抖动">'), '内容 = 悬停节点').toBeTruthy()

  fireEvent.mouseLeave(nodeEl())
  expect(ring().classList.contains('show'), 'mouseleave 走 hideSoon（220ms 后才摘）').toBeTruthy()
})

test('静态骨架：#previewRing 容器 aria-hidden="true"（SSOT L1138），detail 为空时无内容', () => {
  render(<PreviewRing projects={[DUI]} />)
  const pr = ring()
  expect(pr.getAttribute('aria-hidden')).toBe('true')
  expect(pr.innerHTML).toBe('')
  expect(pr.classList.contains('show')).not.toBeTruthy()
})
