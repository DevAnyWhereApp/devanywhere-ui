// src/m3x/tests/keyboard.test.tsx —— 任务 7：键盘与 Esc 链（installKeyboard，SSOT L2857-2881 逐条）、
// L0 的壳容器（ImmersiveLayer，SSOT L1159-1174）与 compact 浮动工具 dock（Dock，SSOT L1538-1552 +
// L2273-2279 点击 + L2266-2272 updateDock 高亮）。
// Esc 链十条顺序不可换：每条一个用例，前置态把十条的层都摆成「可命中」，断言只有目标层响应。
// dock 高亮按「层级 × pane」全组合（2 × 6）钉住；档位 × 层级矩阵钉住「切换档位不改层级与 pane」。
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'

import { Composer } from '@/m3x/chat/composer/Composer'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { Dock } from '@/m3x/shell/Dock'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { L0TrailTop } from '@/m3x/shell/ZoomTrail'
import { installKeyboard, type KeyboardHandlers } from '@/m3x/shell/keyboard'
import { useM3xNav, trailOf } from '@/m3x/shell/useM3xNav'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'

// ---------------- Esc 链：纯 DOM + installKeyboard（SSOT 的判定全是 DOM 查询，不依赖 React） ----------------

type EscSpies = KeyboardHandlers & {
  onPalette: ReturnType<typeof vi.fn>
  onTermNew: ReturnType<typeof vi.fn>
  onTermSearch: ReturnType<typeof vi.fn>
  onTermSearchClose: ReturnType<typeof vi.fn>
  toCanvas: ReturnType<typeof vi.fn>
  backToL1: ReturnType<typeof vi.fn>
  onDialogClose: ReturnType<typeof vi.fn>
  onPaletteClose: ReturnType<typeof vi.fn>
  onScrLoginEsc: ReturnType<typeof vi.fn>
}

const makeSpies = (): EscSpies => ({
  onPalette: vi.fn(),
  onTermNew: vi.fn(),
  onTermSearch: vi.fn(),
  onTermSearchClose: vi.fn(),
  toCanvas: vi.fn(),
  backToL1: vi.fn(),
  onDialogClose: vi.fn(),
  onPaletteClose: vi.fn(),
  onScrLoginEsc: vi.fn(),
})

let uninstall: (() => void) | null = null
const installWith = (spies: EscSpies) => {
  uninstall?.()
  uninstall = installKeyboard(spies)
}

// 十条链的前置态：所有层同时摆成「可命中」。每条用例断言目标层之外全部保持原状。
// [选择器, 身份类（.menu / .fabmenu / .dialog-layer，链的判定选择器要用）, 开合类]
const LAYERS: ReadonlyArray<readonly [sel: string, base: string, cls: 'open' | 'show']> = [
  ['#menuA', 'menu', 'open'], ['#menuB', 'menu', 'open'],
  ['#fabA', 'fabmenu', 'open'], ['#fabB', 'fabmenu', 'open'],
  ['#searchview', '', 'open'], ['#dlgA', 'dialog-layer', 'open'],
  ['#tmSearch', '', 'show'], ['#indicator', '', 'show'],
  ['#scrLogin', '', 'open'], ['#l1', '', 'show'],
]
const CHAIN_LAYERS = LAYERS.map(([sel, base, cls]) => `<div id="${sel.slice(1)}" class="${[base, cls].filter(Boolean).join(' ')}"></div>`).join('\n')
const mountChain = (level: '0' | '1' | '2', bubble = false) => {
  document.body.innerHTML = `<div id="canvas" data-level="${level}"${bubble ? ' data-bubble="1"' : ''}>${CHAIN_LAYERS}</div>`
}

const press = (init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  document.dispatchEvent(e)
  return e
}
const pressEsc = () => press({ key: 'Escape' })

// 让链走到第 N 条：把给到的层预先关掉（它们在第 N 条之前），其余层保持可命中
const closeOnly = (sels: ReadonlyArray<string>) => {
  for (const [sel, , cls] of LAYERS) {
    if (sels.includes(sel)) document.querySelector(sel)!.classList.remove(cls)
  }
}
// 目标层与预先关掉的层之外，全部保持原状（「只有该层响应」）
const expectUntouched = (except: ReadonlyArray<string>) => {
  for (const [sel, , cls] of LAYERS) {
    if (except.includes(sel)) continue
    expect(document.querySelector(sel)!.classList.contains(cls), `${sel} 不应被波及`).toBe(true)
  }
}

// ---------------- 快捷键 ----------------

test('⌘K：preventDefault + onPalette（第 7 期起接 App 的 togglePalette：open 状态开面板）', () => {
  const spies = makeSpies()
  installWith(spies)
  const e = press({ key: 'k', metaKey: true })
  expect(e.defaultPrevented).toBe(true)
  expect(spies.onPalette.mock.calls.length).toStrictEqual(1)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Ctrl+K：preventDefault + onPalette', () => {
  const spies = makeSpies()
  installWith(spies)
  const e = press({ key: 'k', ctrlKey: true })
  expect(e.defaultPrevented).toBe(true)
  expect(spies.onPalette.mock.calls.length).toStrictEqual(1)
})

test('Ctrl+Shift+Backquote（e.code）：preventDefault + onTermNew', () => {
  const spies = makeSpies()
  installWith(spies)
  const e = press({ key: '~', code: 'Backquote', ctrlKey: true, shiftKey: true })
  expect(e.defaultPrevented).toBe(true)
  expect(spies.onTermNew.mock.calls.length).toStrictEqual(1)
  expect(spies.onPalette.mock.calls.length).toBe(0)
})

test('Ctrl+Shift+F：#pane-term.on 时 preventDefault + onTermSearch', () => {
  const spies = makeSpies()
  installWith(spies)
  document.body.innerHTML = '<div id="canvas"><section class="l0pane on" id="pane-term"></section></div>'
  const e = press({ key: 'F', ctrlKey: true, shiftKey: true })
  expect(e.defaultPrevented).toBe(true)
  expect(spies.onTermSearch.mock.calls.length).toStrictEqual(1)
})

test('Ctrl+Shift+F：#pane-term 不带 .on 时不拦截（终端内搜索第 6 期）', () => {
  const spies = makeSpies()
  installWith(spies)
  document.body.innerHTML = '<div id="canvas"><section class="l0pane" id="pane-term"></section></div>'
  const e = press({ key: 'f', ctrlKey: true, shiftKey: true })
  expect(e.defaultPrevented, '未命中不拦截').toBe(false)
  expect(spies.onTermSearch.mock.calls.length).toBe(0)
})

test('Esc 本身不 preventDefault（SSOT 原样）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('2')
  // 层级 2 且无任何层打开：链走完什么都不做
  closeOnly(LAYERS.map(([sel]) => sel))
  const e = pressEsc()
  expect(e.defaultPrevented).toBe(false)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
  expect(spies.backToL1.mock.calls.length).toBe(0)
})

// ---------------- Esc 链十条，逐条命中（顺序不可换） ----------------

test('Esc 链 ①：.menu.open → 只关最后一个，其余层与回调不动', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  pressEsc()
  expect(document.querySelector('#menuB')!.classList.contains('open'), '最后一个菜单被关').toBe(false)
  expectUntouched(['#menuB'])
  expect(spies.backToL1.mock.calls.length).toBe(0)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

const CHAIN_BEFORE: Record<string, ReadonlyArray<string>> = {
  '②': ['#menuA', '#menuB'],
  '③': ['#menuA', '#menuB', '#fabA', '#fabB'],
  '④': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview'],
  '⑤': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA'],
  '⑥': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch'],
  '⑦': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch', '#indicator'],
  '⑧': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch', '#indicator'],
  '⑨': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch', '#indicator', '#scrLogin'],
  '⑨b': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch', '#indicator', '#scrLogin'],
  '⑩': ['#menuA', '#menuB', '#fabA', '#fabB', '#searchview', '#dlgA', '#tmSearch', '#indicator', '#scrLogin'],
}

test('Esc 链 ②：.fabmenu.open → 全关，.menu 已空才轮到它', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['②'])
  pressEsc()
  expect(document.querySelector('#fabA')!.classList.contains('open'), 'fabmenu 全关').toBe(false)
  expect(document.querySelector('#fabB')!.classList.contains('open')).toBe(false)
  expectUntouched(['#menuA', '#menuB', '#fabA', '#fabB'])
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Esc 链 ③：#searchview.open → 交给 onPaletteClose（⌘K 面板 open 状态在 React，键盘链不再摘类、不再下探）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['③'])
  pressEsc()
  expect(spies.onPaletteClose.mock.calls.length, '第③条派发给状态关闭回调，恰一次').toBe(1)
  // 类不由键盘摘：持有它的 React 状态在重渲染时落到 DOM（App 里 = togglePalette(false) → open=false；
  // 同 Esc ④ 的教训——摘类会让 DOM 与状态失配，重挂载即复活）
  expect(document.querySelector('#searchview')!.classList.contains('open'), '键盘链不摘类').toBe(true)
  expectUntouched([...CHAIN_BEFORE['③'], '#searchview'])
  expect(spies.onDialogClose.mock.calls.length, '③ 命中即返回，④ 及之后不轮到').toBe(0)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
  expect(spies.backToL1.mock.calls.length).toBe(0)
})

test('Esc 链 ④：.dialog-layer.open → 交给 onDialogClose（状态持有的对话框经状态关闭，键盘不再摘类）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['④'])
  pressEsc()
  expect(spies.onDialogClose.mock.calls.length, '第④条派发给状态关闭回调').toBe(1)
  // 类不由键盘摘：持有它的 React 状态在重渲染时落到 DOM（App 里 = cancelDelete → open=false）
  expect(document.querySelector('#dlgA')!.classList.contains('open')).toBe(true)
  expectUntouched([...CHAIN_BEFORE['④']])
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Esc 链 ④：.dialog-layer.sup（补稿弹窗壳，W1-e 小批②跟进批）同样交给 onDialogClose——壳常挂无 .open，检测按「壳在场」；关闭动作仍归状态机、键盘不摘类', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  // 关掉 ①–④ 的既有层（含 #dlgA），只留一枚补稿壳在场——真实产品形态：四类补稿壳只在开态挂载，
  // 壳在场 ⇔ useDialogs 四类之一开着（单写者），closeTopmost 必认领。
  closeOnly(CHAIN_BEFORE['⑤'])
  document.getElementById('canvas')!.insertAdjacentHTML(
    'beforeend',
    '<div id="dlgCmdHelp" class="dialog-layer sup"></div>',
  )
  pressEsc()
  expect(spies.onDialogClose.mock.calls.length, '补稿壳在场即命中第④条（不落 toCanvas 踢回画布）').toBe(1)
  expect(document.querySelector('#dlgCmdHelp')!.className, '键盘不摘类——关闭由 closeTopmost 状态机完成').toBe('dialog-layer sup')
  expect(spies.toCanvas.mock.calls.length).toBe(0)
  expect(spies.backToL1.mock.calls.length).toBe(0)
})

// 与真实壳同形的对话框持有者：状态在持有者组件里（App 里是 useCanvasActions 的 pendingDelete →
// confirmOpen，位于 M3xWorkspace——对话框的祖先，不随对话框重挂载），ConfirmDialog 只是叶子；
// dialogKey 变化可以单独重挂载对话框子树。第 7 期任务 1 起对话框由 DialogLayer 承载：Esc 有两条
// 通道——DialogLayer 的 document capture 先行（stopPropagation）并经 onCancel 状态关闭；keyboard
// 链④的 onDialogClose（App 里 = closeTopmost 落空 → canvas.cancelDelete）只在容器没接住时兜底。
const StateHeldConfirm = ({ onCancel, dialogKey }: { onCancel: () => void; dialogKey: string }) => {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    uninstall?.()
    uninstall = installKeyboard({
      onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop,
      onDialogClose: noop, onPaletteClose: noop, onScrLoginEsc: noop,
    })
    return () => { uninstall?.(); uninstall = null }
  }, [])
  return (
    <ConfirmDialog
      key={dialogKey}
      id="dlgConfirm"
      open={open}
      ariaLabel="删除确认"
      titleId="confirmTitle"
      title="永久删除此会话节点？"
      body="会话及其历史将从画布移除，此操作不可撤销。"
      cancelLabel="取消"
      confirmLabel="永久删除"
      onCancel={() => { onCancel(); setOpen(false) }}
      onConfirm={() => {}}
    />
  )
}

test('Esc 链 ④（React 持有的 #dlgConfirm，DialogLayer 承载）：capture 通道经状态关闭恰一次——键盘链收不到，重渲染/重挂载都不复活', async () => {
  const onCancel = vi.fn()
  const h = render(<StateHeldConfirm onCancel={onCancel} dialogKey="a" />)
  expect(document.querySelector('#dlgConfirm')!.classList.contains('open'), '前置：对话框开着').toBe(true)

  // keydown 是原生监听（不走 React 合成事件），setOpen 的提交用 act 冲刷
  await act(async () => { pressEsc() })
  // 修复轮 1 I1 的纪律保持：关闭必须经状态（onCancel → setOpen），不许摘类；
  // 第 7 期起走 DialogLayer 的 capture 通道（stopPropagation），键盘链④收不到（同一 Esc 只关一次）
  expect(onCancel.mock.calls.length, 'Esc 经容器 onClose → onCancel 状态关闭，恰一次').toBe(1)
  expect(document.querySelector('#dlgConfirm'), '对话框关闭（open=false 不渲染）').toBeNull()

  // 强制重渲染（真实壳里 WS 每 5s 的运行会话对账、任何导航/改档都会触发）：状态已关，不复活
  await act(async () => { h.rerender(<StateHeldConfirm onCancel={onCancel} dialogKey="a" />) })
  expect(document.querySelector('#dlgConfirm'), '重渲染后不复活').toBeNull()

  // 重挂载对话框子树（key 变化 = React 按自己的状态重建 DOM 的极端情形）：持有它的状态已关，不复活
  await act(async () => { h.rerender(<StateHeldConfirm onCancel={onCancel} dialogKey="b" />) })
  expect(document.querySelector('#dlgConfirm'), '重挂载后不复活').toBeNull()

  // 已关之后 Esc 落空：链上没有可关的层，两条通道都不再派发
  await act(async () => { pressEsc() })
  expect(onCancel.mock.calls.length).toBe(1)
})

// 第 6 期任务 1（任务 7 I1 先例的⑤）：终端搜索条是 React 状态（TerminalSurface 的搜索开合），
// 键盘不再摘类——检测仍用 DOM 查询（SSOT 的做法），动作派发给 onTermSearchClose（App 接终端命令总线）。
test('Esc 链 ⑤：#tmSearch.show → 交给 onTermSearchClose（React 持有的搜索条经状态关闭，键盘不摘类）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑤'])
  pressEsc()
  expect(spies.onTermSearchClose.mock.calls.length, '第⑤条派发给状态关闭回调').toBe(1)
  // 类不由键盘摘：持有它的 React 状态在重渲染时落到 DOM（重挂载/重渲染都不复活——terminalPane.test 复现）
  expect(document.querySelector('#tmSearch')!.classList.contains('show')).toBe(true)
  expectUntouched([...CHAIN_BEFORE['⑤']])
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Esc 链 ⑥：#indicator.show → 无 onIndicatorStop 的壳维持第 3 期的摘类行为（snack 反馈随第 7 期）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑥'])
  pressEsc()
  expect(document.querySelector('#indicator')!.classList.contains('show')).toBe(false)
  expectUntouched([...CHAIN_BEFORE['⑥'], '#indicator'])
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Esc 链 ⑦：气泡模式（data-bubble="1"）→ toCanvas({instant:true})；exitBubbles 随任务 8', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0', true)
  closeOnly(CHAIN_BEFORE['⑦'])
  pressEsc()
  expect(spies.toCanvas.mock.calls).toStrictEqual([[{ instant: true }]])
  expect(spies.backToL1.mock.calls.length).toBe(0)
  expectUntouched([...CHAIN_BEFORE['⑦'], '#scrLogin', '#l1'])
})

test('Esc 链 ⑧：#scrLogin.open → 交给 onScrLoginEsc（不摘类，裁定④）；层级 0 + #l1.show 在后也不轮到（顺序证明）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑧'])
  pressEsc()
  expect(spies.onScrLoginEsc.mock.calls.length, '第⑧条派发给 onScrLoginEsc 回调').toBe(1)
  expect(document.querySelector('#scrLogin')!.classList.contains('open'), '键盘链不摘类，真实鉴权门不可 Esc 退出').toBe(true)
  expectUntouched([...CHAIN_BEFORE['⑧']])
  expect(spies.backToL1.mock.calls.length, 'scrLogin 命中即返回，不落到层级分支').toBe(0)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

test('Esc 链 ⑨：层级 0 且 #l1.show → backToL1（等同点 [data-trail="1"]：退场动画回 L1）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑨'])
  pressEsc()
  expect(spies.backToL1.mock.calls.length).toStrictEqual(1)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
  expectUntouched([...CHAIN_BEFORE['⑨'], '#l1'])
})

test('Esc 链 ⑨b：层级 0 但 #l1 不带 show（深链直落）→ toCanvas({instant:false})', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑨b'])
  document.querySelector('#l1')!.classList.remove('show')
  pressEsc()
  expect(spies.toCanvas.mock.calls).toStrictEqual([[{ instant: false }]])
  expect(spies.backToL1.mock.calls.length).toBe(0)
})

test('Esc 链 ⑩：层级 1 → toCanvas({instant:false})', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('1')
  closeOnly(CHAIN_BEFORE['⑩'])
  document.querySelector('#l1')!.classList.remove('show')
  pressEsc()
  expect(spies.toCanvas.mock.calls).toStrictEqual([[{ instant: false }]])
})

// ---------------- Esc 链复审（任务 9 Step 6）：①④⑥⑨ 的真实组件形态补例 ----------------
// 十条的顺序判定是纯 DOM 查询（不依赖 React），既有用例用手摆的链层钉顺序；这里把第 5 期接进
// 真实壳的四条用真实组件再钉一遍（composer 菜单 / #dlgCost / indicator 回调 / composer 焦点）。

/** 把真实组件渲染进带 data-level 的画布壳里（键盘链的 DOM 判定要读 #canvas）。 */
const mountIntoCanvas = (level: '0' | '2', ui: React.ReactNode) => {
  const host = document.createElement('div')
  document.body.innerHTML = `<div id="canvas" data-level="${level}"></div>`
  document.querySelector('#canvas')!.appendChild(host)
  return render(ui, { container: host })
}

test('Esc ①（composer 菜单）：真实 Composer 的斜杠菜单 .open 被关，层级回调不动（不加层退）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountIntoCanvas('0', <Composer />)
  fireEvent.click(document.querySelector('#btnSlash')!)
  expect(document.querySelector('#slashMenu')!.classList.contains('open'), '前置：菜单开着').toBe(true)
  pressEsc()
  expect(document.querySelector('#slashMenu')!.classList.contains('open'), '① 命中：菜单被关').toBe(false)
  expect(document.querySelector('#btnSlash')!.getAttribute('aria-expanded'), '① 只摘菜单类：aria 归状态持有层/再点时归位').toBe('true')
  expect(spies.backToL1.mock.calls.length, '不加层退').toBe(0)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

// 与真实壳同形的 #dlgCost 持有者：开态在持有者组件里（App 里是 useDialogs 的 'cost' 类，
// 对话框祖先、不随对话框重挂载）。p5 容器已迁 DialogLayer（集成收口批 CP5 议程⑨）：Esc 有两条
// 通道——DialogLayer 的 document capture 先行（stopPropagation）并经 onClose 状态关闭；键盘链④的
// onDialogClose 只在容器没接住时兜底（与 StateHeldConfirm 同款）。
const StateHeldCost = ({ onDialogClose }: { onDialogClose: () => void }) => {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    uninstall?.()
    uninstall = installKeyboard({
      onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop,
      onDialogClose: () => { onDialogClose() }, onPaletteClose: noop, onScrLoginEsc: noop,
    })
    return () => { uninstall?.(); uninstall = null }
  }, [onDialogClose])
  return <CostDialog open={open} onClose={() => setOpen(false)} />
}

test('Esc ④（#dlgCost，DialogLayer 承载）：capture 通道经状态关闭恰一次——键盘链④收不到，重渲染/重挂载都不复活', async () => {
  const onDialogClose = vi.fn()
  const h = render(<StateHeldCost onDialogClose={onDialogClose} />)
  expect(document.querySelector('#dlgCost')!.classList.contains('open'), '前置：对话框开着').toBe(true)

  await act(async () => { pressEsc() })
  expect(onDialogClose.mock.calls.length, 'DialogLayer capture 先拦（stopPropagation）——键盘链④收不到').toBe(0)
  expect(document.querySelector('#dlgCost'), '对话框关闭（open=false 不渲染）').toBeNull()

  // 强制重渲染（真实壳里 WS 每 5s 的运行会话对账、任何导航/改档都会触发）：状态已关，不复活
  await act(async () => { h.rerender(<StateHeldCost onDialogClose={onDialogClose} />) })
  expect(document.querySelector('#dlgCost'), '重渲染后不复活').toBeNull()

  // 已关之后 Esc 落空：链上没有可关的层（DialogLayer 的 capture 也已随 open=false 摘除），不派发
  await act(async () => { pressEsc() })
  expect(onDialogClose.mock.calls.length, '关后再 Esc：键盘链不重复派发').toBe(0)
})

test('Esc ⑥（有 onIndicatorStop）：走状态回调、键盘不摘类（chatIndicator 两路径的链级同款）', () => {
  const onIndicatorStop = vi.fn()
  const spies = { ...makeSpies(), onIndicatorStop }
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑥'])
  pressEsc()
  expect(onIndicatorStop.mock.calls.length, '⑥ 派发给状态回调').toBe(1)
  expect(document.querySelector('#indicator')!.classList.contains('show'), '类留给状态持有层（摘类会失配复活）').toBe(true)
})

test('Esc ⑨：焦点在 composer 的 #ta 里也照常退层（composer 键盘四条不吞 Esc）', () => {
  const spies = makeSpies()
  installWith(spies)
  mountChain('0')
  closeOnly(CHAIN_BEFORE['⑨'])
  const host = document.createElement('div')
  document.querySelector('#canvas')!.appendChild(host)
  render(<Composer />, { container: host })
  const ta = document.querySelector('#ta') as HTMLTextAreaElement
  ta.focus()
  expect(document.activeElement, '前置：焦点在 composer 输入框').toBe(ta)
  pressEsc()
  expect(spies.backToL1.mock.calls.length, '⑨ 命中：L0 退层不受 composer 焦点影响').toBe(1)
  expect(spies.toCanvas.mock.calls.length).toBe(0)
})

// ---------------- ImmersiveLayer：#l0 的壳容器（SSOT L1159-1174） ----------------

test('ImmersiveLayer DOM：#l0 = 顶栏（L0TrailTop）+ .l0-panes 六容器 + C01 的 pane-cli，chat 初始 on（SSOT L1159-1174 / sup-01 L1765）', () => {
  const props = { projName: 'devanywhere-ui', nodeName: '修复 Chat 流式 Markdown 抖动' }
  const html = renderToStaticMarkup(<ImmersiveLayer pane="chat" {...props} />)
  // 顶栏复用任务 4 已逐元素对过 SSOT L1161-1173 的 L0TrailTop
  expect(html.startsWith(`<div id="l0">${renderToStaticMarkup(<L0TrailTop {...props} />)}`)).toBeTruthy()
  // 六个面板容器的顺序与 id 逐字符对照 SSOT L1177/1344/1347/1396/1470/1500；chat 带 on（SSOT L1177）。
  // 第 6 期任务 2（C01 补稿）：#pane-cli 在 #pane-term 之后追加（sup-01 L1765 同序，缺省无 on）。
  expect(html.slice(html.indexOf('<div class="l0-panes">'))).toBe('<div class="l0-panes">'
    + '<section class="l0pane on" id="pane-chat"></section>'
    + '<section class="l0pane" id="pane-term"></section>'
    + '<section class="l0pane" id="pane-cli"></section>'
    + '<section class="l0pane" id="pane-files"></section>'
    + '<section class="l0pane" id="pane-git"></section>'
    + '<section class="l0pane" id="pane-board"></section>'
    + '<section class="l0pane" id="pane-stats"></section>'
    + '</div></div>')
})

test('pane prop 驱动 .on（React 侧），children 只进 #pane-chat', () => {
  const { container } = render(
    <ImmersiveLayer pane="term" projName="p" nodeName="n"><div id="composer" /></ImmersiveLayer>,
  )
  expect(container.querySelector('#pane-chat')!.classList.contains('on')).toBe(false)
  expect(container.querySelector('#pane-term')!.classList.contains('on')).toBe(true)
  expect(container.querySelector('#pane-chat #composer'), 'children 落在 chat 面板里').not.toBeNull()
  expect(container.querySelector('#pane-term')!.childElementCount, '其余容器仍是空容器').toBe(0)
})

// ---------------- Dock：DOM（L1538-1552）+ 点击派发（L2273-2279） ----------------

const noop = () => {}

test('Dock DOM 逐字符对照 SSOT L1538-1552（.on 由 updateDock 驱动，静态骨架不带）', () => {
  const html = renderToStaticMarkup(<Dock onDock={noop} onFabAction={noop} />)
  expect(
    html,
  ).toBe(
    '<nav id="dock" data-full-bleed="" aria-label="工具 dock">'
    + '<button class="dock-btn" data-dock="canvas" title="画布（L2）"><svg class="ic"><use href="#i-layers"></use></svg>画布</button>'
    + '<button class="dock-btn" data-dock="term" title="终端"><svg class="ic"><use href="#i-sqterm"></use></svg>终端</button>'
    + '<button class="dock-btn" data-dock="files" title="文件"><svg class="ic"><use href="#i-file"></use></svg>文件</button>'
    + '<button class="dock-btn" data-dock="git" title="Git"><svg class="ic"><use href="#i-branch"></use></svg>Git</button>'
    + '<button class="dock-btn" data-dock="board" title="看板"><svg class="ic"><use href="#i-board"></use></svg>看板</button>'
    + '<div class="anchor">'
    + '<button class="dock-fab" id="dockFab" aria-expanded="false" aria-label="新建菜单"><svg class="ic"><use href="#i-add"></use></svg></button>'
    + '<div class="fabmenu" id="dockFabMenu">'
    + '<button class="fm-item" data-fm="session"><svg class="ic"><use href="#i-chat"></use></svg>新建会话</button>'
    + '<button class="fm-item" data-fm="project"><svg class="ic"><use href="#i-folder"></use></svg>新建项目</button>'
    + '<button class="fm-item" data-fm="terminal"><svg class="ic"><use href="#i-sqterm"></use></svg>新建终端</button>'
    + '</div></div></nav>',
  )
})

test('Dock 五钮点击依次派发 onDock；fab 菜单项派发 onFabAction', () => {
  const onDock = vi.fn()
  const onFabAction = vi.fn()
  render(<Dock onDock={onDock} onFabAction={onFabAction} />)
  for (const k of ['canvas', 'term', 'files', 'git', 'board']) {
    fireEvent.click(document.querySelector(`[data-dock="${k}"]`)!)
  }
  expect(onDock.mock.calls.map((c) => c[0])).toStrictEqual(['canvas', 'term', 'files', 'git', 'board'])
  fireEvent.click(document.getElementById('dockFab')!)
  fireEvent.click(document.querySelector('#dockFabMenu [data-fm="project"]')!)
  expect(onFabAction.mock.calls).toStrictEqual([['project']])
})

// ---------------- 引擎接线：dock 高亮矩阵 / 档位 × 层级 / dock 点击驱动导航 ----------------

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
  sessions: [vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', unread: 3, msgs: 42 })],
}
const VMS = [DUI]

type Nav = ReturnType<typeof useM3xNav>
let captured: { nav: Nav } | null = null
let rerenderWith: ((size: 'compact' | 'expanded') => Promise<void>) | null = null

// 与产品入口同构的壳：#l2>#world（引擎的 dom() 需要 #world 存在）+ #l1 + ImmersiveLayer + Dock。
// data-size 经 prop 重渲染翻转（模拟 useWindowSize 的档位切换）；data-level 归引擎写（补充说明 §1.9）。
const Harness = ({ projects, size }: { projects: ConstellationVM[]; size: 'compact' | 'expanded' }) => {
  const nav = useM3xNav(projects)
  useEffect(() => {
    captured = { nav }
  })
  const sel = trailOf(projects, nav.route)
  return (
    <div id="canvas" data-size={size}>
      <div id="l2"><div id="world" /></div>
      <div id="l1" />
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} />
      <Dock
        onDock={(k) => {
          if (k === 'canvas') { nav.toCanvas({ instant: false }); return }
          nav.openTool(k)
          nav.setPane(k)
        }}
        onFabAction={noop}
      />
    </div>
  )
}

const mount = async () => {
  let rr: ((size: 'compact' | 'expanded') => Promise<void>) | null = null
  await act(async () => {
    const r = render(<MemoryRouter initialEntries={['/']}><Harness projects={VMS} size="compact" /></MemoryRouter>)
    rr = (size) => act(async () =>
      r.rerender(<MemoryRouter initialEntries={['/']}><Harness projects={VMS} size={size} /></MemoryRouter>),
    )
  })
  rerenderWith = rr
  return captured!
}

const nav = () => captured!.nav
const canvasEl = () => document.getElementById('canvas')!
const dockOn = (): string[] =>
  [...document.querySelectorAll('#dock .dock-btn.on')].map((b) => b.getAttribute('data-dock') ?? '')
const paneOn = (): string[] =>
  [...document.querySelectorAll('.l0pane.on')].map((p) => p.id)

const PANES = ['chat', 'term', 'files', 'git', 'board', 'stats'] as const

test('dock 高亮矩阵：层级 2 × pane 六种 —— canvas 钮恒亮，其余不亮（updateDock L2266-2272）', async () => {
  await mount()
  expect(canvasEl().getAttribute('data-level')).toBe('2')
  for (const pane of PANES) {
    await act(async () => nav().setPane(pane))
    expect(dockOn(), `pane=${pane} @ lv2`).toStrictEqual(['canvas'])
  }
})

test('dock 高亮矩阵：层级 0 × pane 六种 —— pane 匹配的钮亮，canvas 灭；chat/stats 无匹配全灭', async () => {
  await mount()
  await act(async () => nav().openNode('dui-1', { instant: true }))
  expect(canvasEl().getAttribute('data-level')).toBe('0')
  expect(dockOn(), 'openNode 落 chat：无匹配钮').toStrictEqual([])
  for (const pane of PANES) {
    await act(async () => nav().setPane(pane))
    expect(dockOn(), `pane=${pane} @ lv0`).toStrictEqual(
      pane === 'term' || pane === 'files' || pane === 'git' || pane === 'board' ? [pane] : [],
    )
  }
})

test('dock 点击（L2273-2279）：canvas → toCanvas；term → openTool + setPane（层级与 trail 随引擎）', async () => {
  await mount()
  fireEvent.click(document.querySelector('[data-dock="term"]')!)
  expect(nav().route).toStrictEqual({ name: 'tool', projectId: 'dui', tool: 'terminal' })
  expect(canvasEl().getAttribute('data-level')).toBe('0')
  expect(dockOn()).toStrictEqual(['term'])
  expect(document.getElementById('trailNode')!.textContent).toBe('Terminal')
  fireEvent.click(document.querySelector('[data-dock="canvas"]')!)
  expect(nav().route).toStrictEqual({ name: 'canvas' })
  expect(canvasEl().getAttribute('data-level')).toBe('2')
  expect(dockOn()).toStrictEqual(['canvas'])
})

test('档位 × 层级矩阵：compact ↔ expanded 的重渲染不改 data-level、pane 与 dock 高亮（Review Focus 5）', async () => {
  await mount()
  // L2 → 切 expanded
  await rerenderWith!('expanded')
  expect(canvasEl().getAttribute('data-level')).toBe('2')
  expect(paneOn()).toStrictEqual(['pane-chat'])
  expect(dockOn()).toStrictEqual(['canvas'])
  // L0 → compact 再放宽到 expanded（dock 的 display 交给切片 s12/s21，jsdom 不比）
  await rerenderWith!('compact')
  await act(async () => nav().openNode('dui-1', { instant: true }))
  expect(canvasEl().getAttribute('data-level')).toBe('0')
  await rerenderWith!('expanded')
  expect(canvasEl().getAttribute('data-level'), '切档不改变层级（上位计划 §4.3）').toBe('0')
  expect(paneOn(), '.l0pane.on 保持不变').toStrictEqual(['pane-chat'])
  expect(dockOn(), 'dock 高亮类不被档位重渲染重写').toStrictEqual([])
  // L1 → 同样稳定
  await rerenderWith!('compact')
  await act(async () => nav().openProject('dui'))
  await rerenderWith!('expanded')
  expect(canvasEl().getAttribute('data-level')).toBe('1')
  expect(paneOn()).toStrictEqual(['pane-chat'])
})

// ---------------- 清理 ----------------

afterEach(() => {
  uninstall?.()
  uninstall = null
  captured = null
  rerenderWith = null
  cleanup()
  document.body.innerHTML = ''
})
