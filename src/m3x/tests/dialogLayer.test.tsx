// src/m3x/tests/dialogLayer.test.tsx —— 第 7 期任务 1：对话框容器（DialogLayer，SSOT L658-665 的
// .dialog-layer/.dlg-scrim/.dlg DOM）与顶层对话框状态机（useDialogs，Esc 链④的 closeTopmost）。
// 三件套自 src/shared/ui/Dialog.tsx:101,122-174 原样移植，单测逐条钉住：
// Tab 首尾循环（含单可聚焦退化）、Esc 恰一次且 stopPropagation（keyboard 链的 bubble 兜底不再收到）、
// body.style.overflow 上锁/还原、关闭还焦、[data-dlg-close] 与 scrim 关闭、open=false 不渲染。
import { useState } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { useDialogs } from '@/m3x/overlays/useDialogs'
import { installKeyboard } from '@/m3x/shell/keyboard'

const noop = () => {}

// 原生 keydown（不走 React 合成）：返回事件本身，可断言 defaultPrevented / 传播被拦。
const pressKey = (target: Element, init: KeyboardEventInit) => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(e)
  return e
}

// 受控开合的 Host（产品入口的同构写法：状态在持有者，容器是叶子；onClose = 记录 + 状态关闭）。
const Host = ({ open, onClose, id = 'dlgHost' }: { open: boolean; onClose: () => void; id?: string }) => (
  <DialogLayer
    id={id}
    open={open}
    ariaLabel="测试对话框"
    onClose={() => { onClose(); }}
  >
    <h3>标题</h3>
    <button data-testid="first">首</button>
    <button data-testid="mid">中</button>
    <button data-testid="last" data-dlg-close="">尾</button>
  </DialogLayer>
)

// ---------------- open=false 不渲染 + DOM 契约（SSOT L1676-1681 同构） ----------------

test('open=false 不渲染任何 DOM；open=true 的 DOM = .dialog-layer.open > .dlg-scrim[data-dlg-close] + .dlg[role=dialog][aria-modal][aria-label]', () => {
  const { rerender } = render(
    <DialogLayer id="dlgX" open={false} ariaLabel="测试对话框" onClose={noop}>
      <button>只有它</button>
    </DialogLayer>,
  )
  expect(document.getElementById('dlgX'), 'open=false 不渲染').toBeNull()

  rerender(
    <DialogLayer id="dlgX" open ariaLabel="测试对话框" onClose={noop}>
      <button>只有它</button>
    </DialogLayer>,
  )
  const layer = document.getElementById('dlgX')!
  expect(layer.className).toBe('dialog-layer open')
  expect(layer.querySelector('.dlg-scrim')!.getAttribute('data-dlg-close')).toBe('')
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.getAttribute('role')).toBe('dialog')
  expect(dlg.getAttribute('aria-modal')).toBe('true')
  expect(dlg.getAttribute('aria-label')).toBe('测试对话框')
})

test('variant=wide → .dlg.wide；role=alertdialog 透传（删除确认的用法）', () => {
  render(
    <DialogLayer id="dlgW" open variant="wide" role="alertdialog" ariaLabel="删除确认" onClose={noop}>
      <button>确定</button>
    </DialogLayer>,
  )
  const dlg = document.querySelector('#dlgW .dlg')!
  expect(dlg.className).toBe('dlg wide')
  expect(dlg.getAttribute('role')).toBe('alertdialog')
})

// ---------------- 焦点陷阱：Tab 首尾循环（Dialog.tsx:133-150 原样） ----------------

test('Tab：尾部 Shift+Tab 回首、首部 Tab 回尾（循环不出容器）；中间不拦（defaultPrevented=false）', () => {
  const h = render(<Host open onClose={noop} />)
  const first = h.getByTestId('first')
  const mid = h.getByTestId('mid')
  const last = h.getByTestId('last')

  // 首部 Shift+Tab → 回到尾部
  first.focus()
  let e = pressKey(first, { key: 'Tab', shiftKey: true })
  expect(e.defaultPrevented, '首部 Shift+Tab 被拦下').toBe(true)
  expect(document.activeElement, '循环回尾').toBe(last)

  // 尾部 Tab → 回到首部
  e = pressKey(last, { key: 'Tab' })
  expect(e.defaultPrevented, '尾部 Tab 被拦下').toBe(true)
  expect(document.activeElement, '循环回首').toBe(first)

  // 中间：两个方向都不拦（默认跳转行为留给浏览器）
  mid.focus()
  e = pressKey(mid, { key: 'Tab' })
  expect(e.defaultPrevented, '中间 Tab 不拦').toBe(false)
  e = pressKey(mid, { key: 'Tab', shiftKey: true })
  expect(e.defaultPrevented, '中间 Shift+Tab 不拦').toBe(false)
})

test('单可聚焦元素退化：Tab 与 Shift+Tab 都停在原地（循环自己）', () => {
  render(
    <DialogLayer id="dlgSolo" open ariaLabel="单焦点" onClose={noop}>
      <button data-testid="only">唯一</button>
    </DialogLayer>,
  )
  const only = document.querySelector<HTMLElement>('#dlgSolo button')!
  only.focus()
  let e = pressKey(only, { key: 'Tab' })
  expect(e.defaultPrevented).toBe(true)
  expect(document.activeElement, 'Tab 循环回自己').toBe(only)
  e = pressKey(only, { key: 'Tab', shiftKey: true })
  expect(e.defaultPrevented).toBe(true)
  expect(document.activeElement, 'Shift+Tab 循环回自己').toBe(only)
})

// ---------------- Esc：恰一次 + stopPropagation（capture 先行，keyboard 链不再收到） ----------------

const noopKb = { onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop, onPaletteClose: noop, onScrLoginEsc: noop } as const

test('Esc：onClose 恰一次，stopPropagation 把事件拦在 capture——keyboard 链（bubble）与自装 bubble 监听都不再收到', async () => {
  const onClose = vi.fn()
  const h = render(<Host open onClose={onClose} />)
  // keyboard 链同时在场：capture 拦截后它不能收复（同一 Esc 只能关一次——两条通道只走一条）
  const onDialogClose = vi.fn()
  const uninstall = installKeyboard({ ...noopKb, onDialogClose })
  let bubbleSeen = 0
  const bubbleSpy = () => { bubbleSeen += 1 }
  document.addEventListener('keydown', bubbleSpy)

  pressKey(h.getByTestId('first'), { key: 'Escape' })
  expect(onClose.mock.calls.length, 'Esc → onClose 恰一次').toBe(1)
  expect(onDialogClose.mock.calls.length, 'keyboard 链不再收到（第④条不落）').toBe(0)
  expect(bubbleSeen, 'document bubble 监听不再收到（stopPropagation 生效）').toBe(0)

  // 状态关闭：容器随 open=false 卸载，再按 Esc 落到链上（此时无 .dialog-layer.open，链不动回调）
  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  expect(document.getElementById('dlgHost'), 'onClose 后容器卸载').toBeNull()
  pressKey(document.body, { key: 'Escape' })
  expect(onClose.mock.calls.length, '已关的容器不再收 Esc').toBe(1)
  expect(onDialogClose.mock.calls.length).toBe(0)

  document.removeEventListener('keydown', bubbleSpy)
  uninstall()
})

// ---------------- 滚动锁（Dialog.tsx:155-162 原样：存原值、开锁、清理还原） ----------------

test('开时 body.style.overflow=hidden，关时还原打开前的原值', async () => {
  document.body.style.overflow = 'scroll' // 打开前的「原值」
  const onClose = vi.fn()
  const h = render(<Host open onClose={onClose} />)
  expect(document.body.style.overflow, '开时上锁').toBe('hidden')

  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  expect(document.body.style.overflow, '关时还原原值').toBe('scroll')
})

// ---------------- 关闭还焦（Dialog.tsx:110-120 原样：存打开前的 activeElement，关时还焦） ----------------

test('关闭后焦点还原到打开前的元素（打开时记 activeElement，容器内焦点变化不影响还原目标）', async () => {
  document.body.innerHTML = '<button id="outside">外部按钮</button>'
  const outside = document.getElementById('outside') as HTMLElement
  outside.focus()
  const onClose = vi.fn()
  const h = render(<Host open onClose={onClose} />)

  // 焦点在容器内移动（用户 Tab 进来）：还原目标仍是打开前记下的元素
  h.getByTestId('mid').focus()
  expect(document.activeElement, '前置：焦点已进容器').toBe(h.getByTestId('mid'))

  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  expect(document.activeElement, '关闭后还焦到打开前的元素').toBe(outside)
})

// ---------------- 关闭通道：[data-dlg-close] 子元素与 scrim 点击都触发 onClose ----------------

test('scrim 点击与 [data-dlg-close] 子元素点击都触发 onClose；容器内其余点击不关', () => {
  const onClose = vi.fn()
  const { container } = render(
    <DialogLayer id="dlgClose" open ariaLabel="关闭通道" onClose={onClose}>
      <h3>标题</h3>
      <div className="dlg-body"><button data-testid="plain">普通按钮</button></div>
      <div className="dlg-actions">
        <button data-dlg-close="">取消</button>
        <button>确定</button>
      </div>
    </DialogLayer>,
  )
  fireEvent.click(container.querySelector('.dlg-scrim')!)
  fireEvent.click(document.querySelector('#dlgClose [data-dlg-close]')!)
  fireEvent.click(document.querySelector('#dlgClose .dlg-body button')!) // 无 data-dlg-close：不关
  expect(onClose.mock.calls.length, 'scrim 与 data-dlg-close 各一次，普通点击不关').toBe(2)
})

// ---------------- useDialogs：顶层对话框状态机（closeTopmost 按 SSOT DOM 顺序） ----------------

const KINDS = ['settings', 'wizard', 'worktree', 'issue', 'cost'] as const

// Esc 链④的 App 组合语义（App.tsx onDialogClose 的同构：closeTopmost 落空 → cancelDelete 兜底）
const MachineHost = ({ onCancelDelete }: { onCancelDelete: () => void }) => {
  const dialogs = useDialogs()
  return (
    <>
      <button data-testid="open-settings" onClick={() => dialogs.openDialog('settings')} />
      <button data-testid="open-settings-git" onClick={() => dialogs.openDialog('settings', { settingsTab: 'git' })} />
      <button data-testid="open-worktree" onClick={() => dialogs.openDialog('worktree')} />
      <button data-testid="open-issue" onClick={() => dialogs.openDialog('issue')} />
      <button data-testid="open-cost" onClick={() => dialogs.openDialog('cost')} />
      {KINDS.map((k) => (
        <button key={k} data-testid={`close-${k}`} onClick={() => dialogs.closeDialog(k)} />
      ))}
      <button data-testid="esc4" onClick={() => { if (!dialogs.closeTopmost()) onCancelDelete() }} />
      <span data-testid="settings-tab">{dialogs.settingsTab}</span>
      {KINDS.map((k) => (
        <span key={k} data-testid={`is-${k}`}>{dialogs.isOpen(k) ? '1' : '0'}</span>
      ))}
    </>
  )
}

const machine = () => {
  const h = render(<MachineHost onCancelDelete={noop} />)
  const is = (k: string) => h.getByTestId(`is-${k}`).textContent
  return { h, is }
}

test('useDialogs：isOpen/openDialog/closeDialog 逐类独立；settingsTab 带初值、缺省 agents、重开保持', () => {
  const { h, is } = machine()
  expect(is('settings'), '初始全关').toBe('0')

  fireEvent.click(h.getByTestId('open-settings-git'))
  expect(is('settings')).toBe('1')
  expect(h.getByTestId('settings-tab').textContent, '{settingsTab} 初值落进 settingsTab').toBe('git')
  expect(is('worktree'), '其余类不受波及').toBe('0')
  expect(is('cost')).toBe('0')

  // 缺省 = agents（SSOT L1580 初始态）；重开不带参数保持上一分区（SSOT 静态 DOM 的 openSettings 语义）
  fireEvent.click(h.getByTestId('close-settings'))
  fireEvent.click(h.getByTestId('open-settings'))
  expect(h.getByTestId('settings-tab').textContent, '重开不带参数保持上一值').toBe('git')
})

test('closeDialog 只关自己这一类，其余保持', () => {
  const { h, is } = machine()
  fireEvent.click(h.getByTestId('open-settings'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('close-settings'))
  expect(is('settings')).toBe('0')
  expect(is('cost'), '别的类不受波及').toBe('1')
})

test('closeTopmost 按 SSOT DOM 顺序（settings→wizard→worktree→issue→cost）关第一个开着的；全关返回 false → cancelDelete 兜底', () => {
  const onCancelDelete = vi.fn()
  const h = render(<MachineHost onCancelDelete={onCancelDelete} />)
  const is = (k: string) => h.getByTestId(`is-${k}`).textContent

  // 同时开着 settings、worktree、cost（wizard/issue 关）：按 DOM 顺序最上的是 settings
  fireEvent.click(h.getByTestId('open-settings'))
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-cost'))
  expect(is('settings')).toBe('1')

  fireEvent.click(h.getByTestId('esc4'))
  expect(is('settings'), '第一下关 settings（DOM 顺序最前）').toBe('0')
  expect(is('worktree')).toBe('1')

  fireEvent.click(h.getByTestId('esc4'))
  expect(is('worktree'), '第二下关 worktree').toBe('0')
  expect(is('cost')).toBe('1')

  fireEvent.click(h.getByTestId('esc4'))
  expect(is('cost'), '第三下关 cost').toBe('0')

  // 全关后 Esc ④：closeTopmost=false → 落到 cancelDelete 兜底（App 的组合语义）
  expect(onCancelDelete.mock.calls.length, '开着的层没关完前不落兜底').toBe(0)
  fireEvent.click(h.getByTestId('esc4'))
  expect(onCancelDelete.mock.calls.length, '全关时回退到画布删除确认链的取消').toBe(1)
})

// ---------------- 叠层栈（CP5 议程⑩）：Esc 只由栈顶处理 + 引用计数滚动锁 ----------------

// 缺陷证据（p7 车道批 4 独立评审 P2-2）：多层 DialogLayer 叠开（设置层之上弹 requestConfirm 的
// #dlgConfirm）时 (1) 每个实例都在 document capture 注册 keydown 并 stopPropagation——
// stopPropagation 不阻断同一 EventTarget 同阶段的后续监听，两层 handler 同一次事件双双执行
// （一次 Esc 同关两层）；(2) 滚动锁按实例存 prev/还原 prev，双层同批卸载最后还原的是顶层的
// prev='hidden'，整页滚动永久卡死。五个栈场景逐条钉住（简报 task9pre 修法要求 4）。

// 受控双层 Host：一层=先挂载的底层，二层=后挂载的顶层（后挂载者在栈顶）；onClose = 记录/状态关闭。
const StackHost = ({
  open1,
  open2,
  onClose1,
  onClose2,
}: {
  open1: boolean
  open2: boolean
  onClose1: () => void
  onClose2: () => void
}) => (
  <>
    <DialogLayer id="dlgStack1" open={open1} ariaLabel="一层" onClose={() => { onClose1(); }}>
      <button data-testid="s1-first">一</button>
    </DialogLayer>
    <DialogLayer id="dlgStack2" open={open2} ariaLabel="二层" onClose={() => { onClose2(); }}>
      <button data-testid="s2-first">二</button>
    </DialogLayer>
  </>
)

// 自持状态的双层 Host（产品入口的同构写法：onClose 翻自己的 open；也是 onClose 引用随渲染变化的形态）。
const SelfStackHost = () => {
  const [open1, setOpen1] = useState(true)
  const [open2, setOpen2] = useState(true)
  return <StackHost open1={open1} open2={open2} onClose1={() => setOpen1(false)} onClose2={() => setOpen2(false)} />
}

test('叠层栈 (a)：两层叠开，一次 Esc 只关顶层（后挂载者）；再按一次才关底层', async () => {
  render(<SelfStackHost />)
  expect(document.getElementById('dlgStack1'), '前置：底层在 DOM').not.toBeNull()
  expect(document.getElementById('dlgStack2'), '前置：顶层在 DOM').not.toBeNull()

  await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }) })
  expect(document.getElementById('dlgStack2'), '第一下 Esc 关顶层').toBeNull()
  expect(document.getElementById('dlgStack1'), '底层不得被连带关闭').not.toBeNull()
  expect(document.body.style.overflow, '还剩一层：滚动锁保持上锁').toBe('hidden')

  await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }) })
  expect(document.getElementById('dlgStack1'), '第二下 Esc 关底层').toBeNull()
})

test('叠层栈 (b)：两层叠开后同批卸载（一次 setState 收两层），body.style.overflow 还原到打开前的值', async () => {
  document.body.style.overflow = 'scroll' // 打开前的「原值」
  const h = render(<StackHost open1 open2 onClose1={noop} onClose2={noop} />)
  expect(document.body.style.overflow, '前置：两层都开时上锁').toBe('hidden')

  await act(async () => { h.rerender(<StackHost open1={false} open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.getElementById('dlgStack1')).toBeNull()
  expect(document.getElementById('dlgStack2')).toBeNull()
  expect(document.body.style.overflow, '同批卸载后还原原值（不得永久卡在 hidden）').toBe('scroll')
})

test('叠层栈 (c)：先关顶层再关底层（错峰），滚动锁中间保持、两层全关才还原', async () => {
  document.body.style.overflow = 'scroll'
  const h = render(<StackHost open1 open2 onClose1={noop} onClose2={noop} />)
  expect(document.body.style.overflow, '前置：两层都开时上锁').toBe('hidden')

  await act(async () => { h.rerender(<StackHost open1 open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.getElementById('dlgStack2'), '顶层已关').toBeNull()
  expect(document.body.style.overflow, '底层还开着：保持上锁').toBe('hidden')

  await act(async () => { h.rerender(<StackHost open1={false} open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.body.style.overflow, '两层全关后还原原值').toBe('scroll')
})

test('叠层栈 (d)：栈空后重新开一层，滚动锁按「当时的现值」重新保存/还原', async () => {
  document.body.style.overflow = 'scroll'
  const h = render(<StackHost open1={false} open2={false} onClose1={noop} onClose2={noop} />)

  await act(async () => { h.rerender(<StackHost open1 open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.body.style.overflow, '第一轮开：上锁').toBe('hidden')
  await act(async () => { h.rerender(<StackHost open1={false} open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.body.style.overflow, '第一轮关：还原').toBe('scroll')

  document.body.style.overflow = 'auto' // 栈空期间宿主自身的滚动状态变了
  await act(async () => { h.rerender(<StackHost open1 open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.body.style.overflow, '栈空后重开：再上锁').toBe('hidden')
  await act(async () => { h.rerender(<StackHost open1={false} open2={false} onClose1={noop} onClose2={noop} />) })
  expect(document.body.style.overflow, '重开关后按新现值还原（不得还原成第一轮的 scroll）').toBe('auto')
})

test('叠层栈 (e)：同一次 Esc 事件里只有顶层 onClose 被调、底层不连带；stopPropagation 维持 keyboard 链收不到的通道约定', async () => {
  const onClose1 = vi.fn()
  const onClose2 = vi.fn()
  const h = render(<StackHost open1 open2 onClose1={onClose1} onClose2={onClose2} />)
  // keyboard 链同时在场：栈顶 capture 拦截后它不能收复（叠层下通道约定不变）
  const onDialogClose = vi.fn()
  const uninstall = installKeyboard({ ...noopKb, onDialogClose })
  let bubbleSeen = 0
  const bubbleSpy = () => { bubbleSeen += 1 }
  document.addEventListener('keydown', bubbleSpy)

  // 真实路径：事件从顶层对话框内部元素冒泡上来（在 document capture 被栈顶拦下）
  await act(async () => { fireEvent.keyDown(h.getByTestId('s2-first'), { key: 'Escape' }) })
  expect(onClose2.mock.calls.length, '顶层 onClose 恰一次').toBe(1)
  expect(onClose1.mock.calls.length, '底层不得被连带（同一次事件只走栈顶）').toBe(0)
  expect(onDialogClose.mock.calls.length, 'keyboard 链④收不到（通道约定维持）').toBe(0)
  expect(bubbleSeen, 'document bubble 监听收不到').toBe(0)
  expect(document.getElementById('dlgStack1'), '底层仍在 DOM').not.toBeNull()
  expect(document.getElementById('dlgStack2'), '受控 spy 不翻状态：两层都还在').not.toBeNull()

  document.removeEventListener('keydown', bubbleSpy)
  uninstall()
  h.unmount()
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})
