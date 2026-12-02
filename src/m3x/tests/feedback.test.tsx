// src/m3x/tests/feedback.test.tsx —— 第 7 期任务 4：统一反馈服务（feedback.tsx 的模块级 store）。
// 钉住的契约（子计划任务 4 原文）：
// - snackbar DOM 逐字符等于 SSOT L1743（#snackbar / #snackText / #snackClose「知道了」）；
// - showSnackbar：.show 呈现、2600ms 自动退场（假计时器）、「知道了」立即关、连击重置计时；
//   退场后 #snackText 保留最后一条文案（SSOT snack() 只摘类不清文本）。
// - requestConfirm：确认 / 取消 / Esc 三个 resolve 分支 + 排队串行（一次只开一个）；
//   确认对话框 DOM 复用 ConfirmDialog（#dlgConfirm，ov.confirm 对账通过的那套结构）。
// - FileTree 的复制反馈走统一 store：useFileTreeOperations 的 showToast（组件 API 不变的内部改线）
//   + 挂载的 FeedbackHost 呈现 .snackbar.show（store 端到端）。
import assert from 'node:assert/strict'

import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, test, vi } from 'vitest'

import { useFileTreeOperations } from '@/modules/file-tree/hooks/useFileTreeOperations'
import type { FileTreeNode } from '@/shared/types'

// store 是模块级单例：每个用例重置模块注册表拿一份全新 store（不往生产面加 test-only reset）。
type FeedbackModule = typeof import('@/m3x/overlays/feedback')
const loadFeedback = async (): Promise<FeedbackModule> => {
  vi.resetModules()
  return await import('@/m3x/overlays/feedback')
}

const pressEscape = () => {
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.dispatchEvent(e)
  return e
}

beforeEach(() => {
  vi.useRealTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

// ---------------- snackbar：DOM 契约 + show / 2600ms / 知道了 / 连击重置 ----------------

test('初始 host 呈现 SSOT L1743 的静态骨架（无 .show）；show 后逐字符等于设计稿的 DOM', async () => {
  const fb = await loadFeedback()
  const { container } = render(<fb.FeedbackHost />)

  const idle = document.getElementById('snackbar')!
  assert.equal(idle.className, 'snackbar', '缺省无 .show（display:none 由切片管）')

  act(() => { fb.showSnackbar('已新建「新会话 · 第 1 号」') })

  const sb = document.getElementById('snackbar')!
  assert.equal(sb.className, 'snackbar show', 'show 后加 .show（SSOT snack() L1889 同款）')
  // DOM 契约逐字符：div.snackbar#snackbar > span#snackText + button#snackClose「知道了」
  assert.equal(
    container.querySelector('#snackbar')!.innerHTML,
    '<span id="snackText">已新建「新会话 · 第 1 号」</span><button id="snackClose">知道了</button>',
  )
})

test('2600ms 假计时器自动退场：摘 .show、#snackText 保留最后文案（SSOT 只摘类不清文本）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('已删除节点「a.txt」') })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar show')

  act(() => { vi.advanceTimersByTime(2599) })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar show', '2600ms 前不退场')

  act(() => { vi.advanceTimersByTime(1) })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar', '2600ms 摘 .show')
  assert.equal(document.getElementById('snackText')!.textContent, '已删除节点「a.txt」', '文本保留')
})

test('连击重置计时：第一条剩 600ms 时再 show，从第二次起重新数 2600ms（SSOT clearTimeout 同款）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('第一条') })
  act(() => { vi.advanceTimersByTime(2000) })
  act(() => { fb.showSnackbar('第二条') })
  act(() => { vi.advanceTimersByTime(600) })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar show', '旧计时已作废（2000+600 < 重置后的 2600）')
  assert.equal(document.getElementById('snackText')!.textContent, '第二条', '文案已换新')

  act(() => { vi.advanceTimersByTime(2000) })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar', '重置后的 2600ms 到点才退场')
})

test('「知道了」立即关：摘 .show 且 2600ms 计时器一并清掉（再推进也不改状态）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('已复制路径') })
  act(() => { vi.advanceTimersByTime(1000) })

  fireEvent.click(document.getElementById('snackClose')!)
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar', '点击立即退场')

  act(() => { vi.advanceTimersByTime(5000) })
  assert.equal(document.getElementById('snackbar')!.className, 'snackbar', '残留计时器不清文案重来（已清）')
})

// ---------------- requestConfirm：确认 / 取消 / Esc 三分支 + 排队 ----------------

test('requestConfirm：确认钮 resolve(true)，对话框关闭（#dlgConfirm 随 pending 清空卸载）', async () => {
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  let outcome: boolean | null = null
  act(() => {
    fb.requestConfirm({
      ariaLabel: '删除确认',
      title: '永久删除此会话节点？',
      body: '会话及其历史将从画布移除，此操作不可撤销。',
      confirmLabel: '永久删除',
    }).then((ok) => { outcome = ok })
  })

  // DOM 复用 ConfirmDialog（SSOT #dlgConfirm 结构，ov.confirm 对账通过的那套）
  const layer = document.getElementById('dlgConfirm')!
  assert.equal(layer.className, 'dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  assert.equal(dlg.getAttribute('role'), 'alertdialog')
  assert.equal(dlg.getAttribute('aria-label'), '删除确认')
  assert.equal(layer.querySelector('h3')!.textContent, '永久删除此会话节点？')
  assert.equal(layer.querySelector('.dlg-body')!.textContent, '会话及其历史将从画布移除，此操作不可撤销。')
  const buttons = [...layer.querySelectorAll('.dlg-actions button')]
  assert.deepEqual(buttons.map((b) => b.textContent), ['取消', '永久删除'], '取消在前 + 缺省「取消」（接口原文），确认钮在后')
  assert.equal(buttons[0].getAttribute('data-dlg-close'), '', '取消钮走 [data-dlg-close] 关闭通道')

  fireEvent.click(buttons[1]!)
  await waitFor(() => assert.equal(outcome, true))
  assert.equal(document.getElementById('dlgConfirm'), null, 'resolve 后对话框关闭')
})

test('requestConfirm：取消钮与 scrim 点击都 resolve(false)', async () => {
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  let outcomeA: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '删令牌', title: '确定要删除此 GitHub 令牌吗？', body: '确定要删除此 GitHub 令牌吗？', confirmLabel: '删除' })
      .then((ok) => { outcomeA = ok })
  })
  fireEvent.click([...document.querySelectorAll('#dlgConfirm .dlg-actions button')][0]!)
  await waitFor(() => assert.equal(outcomeA, false))

  let outcomeB: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '删服务器', title: '确定要删除此 MCP 服务器吗？', body: '确定要删除此 MCP 服务器吗？', confirmLabel: '删除' })
      .then((ok) => { outcomeB = ok })
  })
  fireEvent.click(document.querySelector('#dlgConfirm .dlg-scrim')!)
  await waitFor(() => assert.equal(outcomeB, false))
  assert.equal(document.getElementById('dlgConfirm'), null)
})

test('requestConfirm：Esc = 取消（DialogLayer capture 的状态关闭），且事件被拦在 capture（bubble 不再收到）', async () => {
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  let outcome: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '未保存的更改', title: '未保存的更改', body: '您有未保存的更改。关闭此文件并放弃这些更改？', confirmLabel: '放弃并关闭' })
      .then((ok) => { outcome = ok })
  })

  let bubbleSeen = 0
  const bubbleSpy = () => { bubbleSeen += 1 }
  document.addEventListener('keydown', bubbleSpy)
  const e = pressEscape()
  document.removeEventListener('keydown', bubbleSpy)

  await waitFor(() => assert.equal(outcome, false))
  assert.equal(e.defaultPrevented, false, 'Esc 不 preventDefault（DialogLayer 原样移植的口径）')
  assert.equal(bubbleSeen, 0, 'capture stopPropagation：keyboard 链 bubble 兜底不再收到')
  assert.equal(document.getElementById('dlgConfirm'), null, 'Esc 后对话框关闭')
})

test('连发串行：一次只开一个（先到先答），第一个 settle 后第二个才呈现', async () => {
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  let firstOutcome: boolean | null = null
  let secondOutcome: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: 'A', title: 'A 标题', body: 'A 正文', confirmLabel: '删除' })
      .then((ok) => { firstOutcome = ok })
  })
  act(() => {
    fb.requestConfirm({ ariaLabel: 'B', title: 'B 标题', body: 'B 正文', confirmLabel: '删除' })
      .then((ok) => { secondOutcome = ok })
  })

  assert.equal(document.querySelector('#dlgConfirm h3')!.textContent, 'A 标题', '第二个不顶掉第一个')
  fireEvent.click([...document.querySelectorAll('#dlgConfirm .dlg-actions button')][1]!)
  await waitFor(() => assert.equal(firstOutcome, true))

  await waitFor(() => assert.equal(document.querySelector('#dlgConfirm h3')!.textContent, 'B 标题', '第一个答完第二个呈现'))
  assert.equal(secondOutcome, null, '第二个尚未被回答')
  fireEvent.click(document.querySelector('#dlgConfirm .dlg-scrim')!)
  await waitFor(() => assert.equal(secondOutcome, false))
})

// ---------------- FileTree 的复制反馈走统一 store（组件 API 不变的内部改线） ----------------

test('FileTree 的 showToast 改线：useFileTreeOperations 的复制成功反馈呈现在挂载的 FeedbackHost（.snackbar.show）', async () => {
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const node: FileTreeNode = { name: 'a.txt', type: 'file', path: '/repo/src/a.txt' }

  const { result } = renderHook(() => useFileTreeOperations({
    selectedProject: null,
    onRefresh: () => {},
    showToast: (message: string) => fb.showSnackbar(message),
  }))

  await act(async () => {
    result.current.handleCopyPath(node)
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  assert.equal(document.getElementById('snackbar')!.className, 'snackbar show', '反馈条呈现')
  assert.match(document.getElementById('snackText')!.textContent ?? '', /Path copied to clipboard/)
})
