// src/m3x/tests/dialogLayer.test.tsx —— 第 7 期任务 1：对话框容器（DialogLayer，SSOT L658-665 的
// .dialog-layer/.dlg-scrim/.dlg DOM）与顶层对话框状态机（useDialogs，Esc 链④的 closeTopmost）。
// 三件套自 src/shared/ui/Dialog.tsx:101,122-174 原样移植，单测逐条钉住：
// Tab 首尾循环（含单可聚焦退化）、Esc 恰一次且 stopPropagation（keyboard 链的 bubble 兜底不再收到）、
// body.style.overflow 上锁/还原、关闭还焦、[data-dlg-close] 与 scrim 关闭、open=false 不渲染。
import assert from 'node:assert/strict'

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, test, vi } from 'vitest'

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
  assert.equal(document.getElementById('dlgX'), null, 'open=false 不渲染')

  rerender(
    <DialogLayer id="dlgX" open ariaLabel="测试对话框" onClose={noop}>
      <button>只有它</button>
    </DialogLayer>,
  )
  const layer = document.getElementById('dlgX')!
  assert.equal(layer.className, 'dialog-layer open')
  assert.equal(layer.querySelector('.dlg-scrim')!.getAttribute('data-dlg-close'), '')
  const dlg = layer.querySelector('.dlg')!
  assert.equal(dlg.getAttribute('role'), 'dialog')
  assert.equal(dlg.getAttribute('aria-modal'), 'true')
  assert.equal(dlg.getAttribute('aria-label'), '测试对话框')
})

test('variant=wide → .dlg.wide；role=alertdialog 透传（删除确认的用法）', () => {
  render(
    <DialogLayer id="dlgW" open variant="wide" role="alertdialog" ariaLabel="删除确认" onClose={noop}>
      <button>确定</button>
    </DialogLayer>,
  )
  const dlg = document.querySelector('#dlgW .dlg')!
  assert.equal(dlg.className, 'dlg wide')
  assert.equal(dlg.getAttribute('role'), 'alertdialog')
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
  assert.equal(e.defaultPrevented, true, '首部 Shift+Tab 被拦下')
  assert.equal(document.activeElement, last, '循环回尾')

  // 尾部 Tab → 回到首部
  e = pressKey(last, { key: 'Tab' })
  assert.equal(e.defaultPrevented, true, '尾部 Tab 被拦下')
  assert.equal(document.activeElement, first, '循环回首')

  // 中间：两个方向都不拦（默认跳转行为留给浏览器）
  mid.focus()
  e = pressKey(mid, { key: 'Tab' })
  assert.equal(e.defaultPrevented, false, '中间 Tab 不拦')
  e = pressKey(mid, { key: 'Tab', shiftKey: true })
  assert.equal(e.defaultPrevented, false, '中间 Shift+Tab 不拦')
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
  assert.equal(e.defaultPrevented, true)
  assert.equal(document.activeElement, only, 'Tab 循环回自己')
  e = pressKey(only, { key: 'Tab', shiftKey: true })
  assert.equal(e.defaultPrevented, true)
  assert.equal(document.activeElement, only, 'Shift+Tab 循环回自己')
})

// ---------------- Esc：恰一次 + stopPropagation（capture 先行，keyboard 链不再收到） ----------------

const noopKb = { onPalette: noop, onTermNew: noop, onTermSearch: noop, toCanvas: noop, backToL1: noop, onScrLoginEsc: noop } as const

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
  assert.equal(onClose.mock.calls.length, 1, 'Esc → onClose 恰一次')
  assert.equal(onDialogClose.mock.calls.length, 0, 'keyboard 链不再收到（第④条不落）')
  assert.equal(bubbleSeen, 0, 'document bubble 监听不再收到（stopPropagation 生效）')

  // 状态关闭：容器随 open=false 卸载，再按 Esc 落到链上（此时无 .dialog-layer.open，链不动回调）
  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  assert.equal(document.getElementById('dlgHost'), null, 'onClose 后容器卸载')
  pressKey(document.body, { key: 'Escape' })
  assert.equal(onClose.mock.calls.length, 1, '已关的容器不再收 Esc')
  assert.equal(onDialogClose.mock.calls.length, 0)

  document.removeEventListener('keydown', bubbleSpy)
  uninstall()
})

// ---------------- 滚动锁（Dialog.tsx:155-162 原样：存原值、开锁、清理还原） ----------------

test('开时 body.style.overflow=hidden，关时还原打开前的原值', async () => {
  document.body.style.overflow = 'scroll' // 打开前的「原值」
  const onClose = vi.fn()
  const h = render(<Host open onClose={onClose} />)
  assert.equal(document.body.style.overflow, 'hidden', '开时上锁')

  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  assert.equal(document.body.style.overflow, 'scroll', '关时还原原值')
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
  assert.equal(document.activeElement, h.getByTestId('mid'), '前置：焦点已进容器')

  await act(async () => { h.rerender(<Host open={false} onClose={onClose} />) })
  assert.equal(document.activeElement, outside, '关闭后还焦到打开前的元素')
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
  assert.equal(onClose.mock.calls.length, 2, 'scrim 与 data-dlg-close 各一次，普通点击不关')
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
  assert.equal(is('settings'), '0', '初始全关')

  fireEvent.click(h.getByTestId('open-settings-git'))
  assert.equal(is('settings'), '1')
  assert.equal(h.getByTestId('settings-tab').textContent, 'git', '{settingsTab} 初值落进 settingsTab')
  assert.equal(is('worktree'), '0', '其余类不受波及')
  assert.equal(is('cost'), '0')

  // 缺省 = agents（SSOT L1580 初始态）；重开不带参数保持上一分区（SSOT 静态 DOM 的 openSettings 语义）
  fireEvent.click(h.getByTestId('close-settings'))
  fireEvent.click(h.getByTestId('open-settings'))
  assert.equal(h.getByTestId('settings-tab').textContent, 'git', '重开不带参数保持上一值')
})

test('closeDialog 只关自己这一类，其余保持', () => {
  const { h, is } = machine()
  fireEvent.click(h.getByTestId('open-settings'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('close-settings'))
  assert.equal(is('settings'), '0')
  assert.equal(is('cost'), '1', '别的类不受波及')
})

test('closeTopmost 按 SSOT DOM 顺序（settings→wizard→worktree→issue→cost）关第一个开着的；全关返回 false → cancelDelete 兜底', () => {
  const onCancelDelete = vi.fn()
  const h = render(<MachineHost onCancelDelete={onCancelDelete} />)
  const is = (k: string) => h.getByTestId(`is-${k}`).textContent

  // 同时开着 settings、worktree、cost（wizard/issue 关）：按 DOM 顺序最上的是 settings
  fireEvent.click(h.getByTestId('open-settings'))
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-cost'))
  assert.equal(is('settings'), '1')

  fireEvent.click(h.getByTestId('esc4'))
  assert.equal(is('settings'), '0', '第一下关 settings（DOM 顺序最前）')
  assert.equal(is('worktree'), '1')

  fireEvent.click(h.getByTestId('esc4'))
  assert.equal(is('worktree'), '0', '第二下关 worktree')
  assert.equal(is('cost'), '1')

  fireEvent.click(h.getByTestId('esc4'))
  assert.equal(is('cost'), '0', '第三下关 cost')

  // 全关后 Esc ④：closeTopmost=false → 落到 cancelDelete 兜底（App 的组合语义）
  assert.equal(onCancelDelete.mock.calls.length, 0, '开着的层没关完前不落兜底')
  fireEvent.click(h.getByTestId('esc4'))
  assert.equal(onCancelDelete.mock.calls.length, 1, '全关时回退到画布删除确认链的取消')
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})
