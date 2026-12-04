// src/m3x/tests/feedback.test.tsx —— 第 7 期任务 4：统一反馈服务（feedback.tsx 的模块级 store）。
// 钉住的契约（子计划任务 4 原文）：
// - snackbar DOM 逐字符等于 SSOT L1743（#snackbar / #snackText / #snackClose「知道了」）；
// - showSnackbar：.show 呈现、2600ms 自动退场（假计时器）、「知道了」立即关、连击重置计时；
//   退场后 #snackText 保留最后一条文案（SSOT snack() 只摘类不清文本）。
// - requestConfirm：确认 / 取消 / Esc 三个 resolve 分支 + 排队串行（一次只开一个）；
//   确认对话框 DOM 复用 ConfirmDialog（#dlgConfirm，ov.confirm 对账通过的那套结构）。
// - FileTree 的复制反馈走统一 store：useFileTreeOperations 的 showToast（组件 API 不变的内部改线）
//   + 挂载的 FeedbackHost 呈现 .snackbar.show（store 端到端）。
import fs from 'node:fs'
import path from 'node:path'

import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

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
  expect(idle.className, '缺省无 .show（display:none 由切片管）').toBe('snackbar')

  act(() => { fb.showSnackbar('已新建「新会话 · 第 1 号」') })

  const sb = document.getElementById('snackbar')!
  expect(sb.className, 'show 后加 .show（SSOT snack() L1889 同款）').toBe('snackbar show')
  // DOM 契约逐字符：div.snackbar#snackbar > span#snackText + button#snackClose「知道了」
  expect(container.querySelector('#snackbar')!.innerHTML).toBe(
    '<span id="snackText">已新建「新会话 · 第 1 号」</span><button id="snackClose">知道了</button>',
  )
})

test('2600ms 假计时器自动退场：摘 .show、#snackText 保留最后文案（SSOT 只摘类不清文本）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('已删除节点「a.txt」') })
  expect(document.getElementById('snackbar')!.className).toBe('snackbar show')

  act(() => { vi.advanceTimersByTime(2599) })
  expect(document.getElementById('snackbar')!.className, '2600ms 前不退场').toBe('snackbar show')

  act(() => { vi.advanceTimersByTime(1) })
  expect(document.getElementById('snackbar')!.className, '2600ms 摘 .show').toBe('snackbar')
  expect(document.getElementById('snackText')!.textContent, '文本保留').toBe('已删除节点「a.txt」')
})

test('连击重置计时：第一条剩 600ms 时再 show，从第二次起重新数 2600ms（SSOT clearTimeout 同款）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('第一条') })
  act(() => { vi.advanceTimersByTime(2000) })
  act(() => { fb.showSnackbar('第二条') })
  act(() => { vi.advanceTimersByTime(600) })
  expect(document.getElementById('snackbar')!.className, '旧计时已作废（2000+600 < 重置后的 2600）').toBe('snackbar show')
  expect(document.getElementById('snackText')!.textContent, '文案已换新').toBe('第二条')

  act(() => { vi.advanceTimersByTime(2000) })
  expect(document.getElementById('snackbar')!.className, '重置后的 2600ms 到点才退场').toBe('snackbar')
})

test('「知道了」立即关：摘 .show 且 2600ms 计时器一并清掉（再推进也不改状态）', async () => {
  vi.useFakeTimers()
  const fb = await loadFeedback()
  render(<fb.FeedbackHost />)

  act(() => { fb.showSnackbar('已复制路径') })
  act(() => { vi.advanceTimersByTime(1000) })

  fireEvent.click(document.getElementById('snackClose')!)
  expect(document.getElementById('snackbar')!.className, '点击立即退场').toBe('snackbar')

  act(() => { vi.advanceTimersByTime(5000) })
  expect(document.getElementById('snackbar')!.className, '残留计时器不清文案重来（已清）').toBe('snackbar')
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
  expect(layer.className).toBe('dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.getAttribute('role')).toBe('alertdialog')
  expect(dlg.getAttribute('aria-label')).toBe('删除确认')
  expect(layer.querySelector('h3')!.textContent).toBe('永久删除此会话节点？')
  expect(layer.querySelector('.dlg-body')!.textContent).toBe('会话及其历史将从画布移除，此操作不可撤销。')
  const buttons = [...layer.querySelectorAll('.dlg-actions button')]
  expect(buttons.map((b) => b.textContent), '取消在前 + 缺省「取消」（接口原文），确认钮在后').toStrictEqual(['取消', '永久删除'])
  expect(buttons[0].getAttribute('data-dlg-close'), '取消钮走 [data-dlg-close] 关闭通道').toBe('')

  fireEvent.click(buttons[1]!)
  await waitFor(() => expect(outcome).toBe(true))
  expect(document.getElementById('dlgConfirm'), 'resolve 后对话框关闭').toBeNull()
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
  await waitFor(() => expect(outcomeA).toBe(false))

  let outcomeB: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '删服务器', title: '确定要删除此 MCP 服务器吗？', body: '确定要删除此 MCP 服务器吗？', confirmLabel: '删除' })
      .then((ok) => { outcomeB = ok })
  })
  fireEvent.click(document.querySelector('#dlgConfirm .dlg-scrim')!)
  await waitFor(() => expect(outcomeB).toBe(false))
  expect(document.getElementById('dlgConfirm')).toBeNull()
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

  await waitFor(() => expect(outcome).toBe(false))
  expect(e.defaultPrevented, 'Esc 不 preventDefault（DialogLayer 原样移植的口径）').toBe(false)
  expect(bubbleSeen, 'capture stopPropagation：keyboard 链 bubble 兜底不再收到').toBe(0)
  expect(document.getElementById('dlgConfirm'), 'Esc 后对话框关闭').toBeNull()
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

  expect(document.querySelector('#dlgConfirm h3')!.textContent, '第二个不顶掉第一个').toBe('A 标题')
  fireEvent.click([...document.querySelectorAll('#dlgConfirm .dlg-actions button')][1]!)
  await waitFor(() => expect(firstOutcome).toBe(true))

  await waitFor(() => expect(document.querySelector('#dlgConfirm h3')!.textContent, '第一个答完第二个呈现').toBe('B 标题'))
  expect(secondOutcome, '第二个尚未被回答').toBeNull()
  fireEvent.click(document.querySelector('#dlgConfirm .dlg-scrim')!)
  await waitFor(() => expect(secondOutcome).toBe(false))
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

  expect(document.getElementById('snackbar')!.className, '反馈条呈现').toBe('snackbar show')
  expect(document.getElementById('snackText')!.textContent ?? '').toMatch(/Path copied to clipboard/)
})

// ---------------- 批 4 评审跟进：P2-1 恒挂载还焦契约 + P1-1 旧壳遮挡防线 ----------------

test('requestConfirm：关闭后焦点还原到打开前的元素（DialogLayer 恒挂载还焦契约：取消 / 确认 / Esc / 串行队列）', async () => {
  const fb = await loadFeedback()
  document.body.innerHTML = '<button id="outside">触发钮</button>'
  const outside = document.getElementById('outside') as HTMLButtonElement
  outside.focus()
  expect(document.activeElement === outside, '前置：打开前焦点在触发钮').toBeTruthy()

  render(<fb.FeedbackHost />)

  // 1) 取消钮关闭还焦（对照 dialogLayer.test.tsx:161-174）
  let cancelOutcome: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '未保存更改', title: '未保存更改', body: '放弃未保存更改？', confirmLabel: '放弃并关闭' })
      .then((ok) => { cancelOutcome = ok })
  })
  const cancelBtn = document.querySelector<HTMLButtonElement>('#dlgConfirm .dlg-actions button[data-dlg-close]')!
  cancelBtn.focus()
  expect(document.activeElement === cancelBtn, '前置：焦点已进确认框取消钮').toBeTruthy()

  fireEvent.click(cancelBtn)
  await waitFor(() => expect(cancelOutcome).toBe(false))
  expect(document.getElementById('dlgConfirm'), '关闭后空闲 DOM 仍为零').toBeNull()
  expect((document.activeElement as HTMLElement | null)?.id, '取消关闭后还焦到打开前元素（id）').toBe('outside')
  expect(document.activeElement === outside, '取消关闭后还焦到打开前同一元素').toBeTruthy()

  // 2) 确认钮关闭还焦
  let confirmOutcome: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '删令牌', title: '确定删除令牌？', body: '删除后不可恢复', confirmLabel: '删除' })
      .then((ok) => { confirmOutcome = ok })
  })
  const confirmBtn = [...document.querySelectorAll<HTMLButtonElement>('#dlgConfirm .dlg-actions button')][1]!
  confirmBtn.focus()
  expect(document.activeElement === confirmBtn, '前置：焦点已进确认钮').toBeTruthy()

  fireEvent.click(confirmBtn)
  await waitFor(() => expect(confirmOutcome).toBe(true))
  expect(document.activeElement === outside, '确认关闭后还焦到打开前元素').toBeTruthy()

  // 3) Esc 关闭还焦
  let escOutcome: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: '删服务器', title: '确定删除服务器？', body: '删除后不可恢复', confirmLabel: '删除' })
      .then((ok) => { escOutcome = ok })
  })
  document.querySelector<HTMLButtonElement>('#dlgConfirm .dlg-actions button[data-dlg-close]')!.focus()
  pressEscape()
  await waitFor(() => expect(escOutcome).toBe(false))
  expect(document.activeElement === outside, 'Esc 关闭后还焦到打开前元素').toBeTruthy()

  // 4) 串行队列 A → B：队空后还焦到 A 触发前的原始焦点元素
  let outcomeA: boolean | null = null
  let outcomeB: boolean | null = null
  act(() => {
    fb.requestConfirm({ ariaLabel: 'A', title: 'A', body: 'A', confirmLabel: '确认' }).then((ok) => { outcomeA = ok })
  })
  act(() => {
    fb.requestConfirm({ ariaLabel: 'B', title: 'B', body: 'B', confirmLabel: '确认' }).then((ok) => { outcomeB = ok })
  })
  const confirmA = [...document.querySelectorAll<HTMLButtonElement>('#dlgConfirm .dlg-actions button')][1]!
  confirmA.focus()
  fireEvent.click(confirmA)
  await waitFor(() => expect(outcomeA).toBe(true))
  await waitFor(() => expect(document.querySelector('#dlgConfirm h3')?.textContent).toBe('B'))

  const cancelB = document.querySelector<HTMLButtonElement>('#dlgConfirm .dlg-actions button[data-dlg-close]')!
  cancelB.focus()
  fireEvent.click(cancelB)
  await waitFor(() => expect(outcomeB).toBe(false))
  expect(document.getElementById('dlgConfirm')).toBeNull()
  expect(document.activeElement === outside, '串行队列清空后还焦到首次打开前元素').toBeTruthy()
})

test('旧壳遮挡防线：App.tsx 包裹 .legacy-feedback-host 且旧壳作用域样式令 snackbar / dialog-layer 为 fixed 高层叠、空闲 snackbar 隐藏', async () => {
  const fb = await loadFeedback()
  const repoRoot = process.cwd()
  const cssPath = path.join(repoRoot, 'src/legacy-feedback.css')
  const cssText = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : ''

  const styleEl = document.createElement('style')
  styleEl.textContent = cssText
  document.head.appendChild(styleEl)

  try {
    render(
      <div className="legacy-feedback-host">
        <fb.FeedbackHost />
      </div>,
    )

    // 1) 空闲态 #snackbar：fixed 定位且 display:none（非 fixed 页面不泄露裸「知道了」按钮）
    const idleSnack = document.getElementById('snackbar')!
    const idleSnackStyle = window.getComputedStyle(idleSnack)
    expect(idleSnackStyle.position, '.legacy-feedback-host .snackbar 必须是 fixed 定位').toBe('fixed')
    expect(idleSnackStyle.display, '空闲态 snackbar 必须 display:none').toBe('none')

    // 2) 展示态 #snackbar.show：display:flex + fixed + z-index 高于旧壳工作区与既有弹窗（z-[9999]/z-[10000]）
    act(() => { fb.showSnackbar('已复制路径') })
    const shownSnackStyle = window.getComputedStyle(idleSnack)
    expect(shownSnackStyle.position).toBe('fixed')
    expect(shownSnackStyle.display, '.snackbar.show 必须以 flex 呈现').toBe('flex')
    expect(Number(shownSnackStyle.zIndex) > 10000, `snackbar z-index (${shownSnackStyle.zIndex}) 须高于旧壳弹窗（10000）`).toBeTruthy()

    // 3) 确认弹窗 #dlgConfirm.dialog-layer.open：fixed + flex + 高 z-index，遮罩 absolute，卡片 relative
    let outcome: boolean | null = null
    act(() => {
      fb.requestConfirm({ ariaLabel: '删除确认', title: '删除确认', body: '确定删除？', confirmLabel: '删除' })
        .then((ok) => { outcome = ok })
    })
    const layer = document.getElementById('dlgConfirm')!
    const layerStyle = window.getComputedStyle(layer)
    expect(layerStyle.position, '.legacy-feedback-host .dialog-layer 必须是 fixed 定位').toBe('fixed')
    expect(layerStyle.display, '.dialog-layer.open 必须以 flex 居中呈现').toBe('flex')
    expect(Number(layerStyle.zIndex) > 10000, `dialog-layer z-index (${layerStyle.zIndex}) 须高于旧壳弹窗（10000）`).toBeTruthy()
    expect(window.getComputedStyle(layer.querySelector('.dlg-scrim')!).position).toBe('absolute')
    expect(window.getComputedStyle(layer.querySelector('.dlg')!).position).toBe('relative')

    // 收尾关闭 confirm
    fireEvent.click(layer.querySelector('.dlg-scrim')!)
    await waitFor(() => expect(outcome).toBe(false))

    // 4) 核验旧壳入口 src/App.tsx 实际挂载 .legacy-feedback-host 并导入旧壳专用 CSS（禁引 m3x 切片）
    const appSrc = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8')
    expect(appSrc, 'src/App.tsx 须导入旧壳专用 legacy-feedback.css').toMatch(/import\s+['"]@\/legacy-feedback\.css['"]/)
    expect(appSrc, '旧壳禁止直接导入 m3x 切片 CSS').not.toMatch(/m3x\/generated/)
    expect(appSrc, 'src/App.tsx 须以 .legacy-feedback-host 包裹 <FeedbackHost />').toMatch(/className="legacy-feedback-host"[\s\S]*?<FeedbackHost\s*\/>/)
    expect(
      appSrc.indexOf('</ProtectedRoute>') < appSrc.indexOf('legacy-feedback-host'),
      '.legacy-feedback-host 须挂在 ProtectedRoute 之后以保证尾序绘制',
    ).toBeTruthy()
    expect(cssText, 'legacy-feedback.css 禁止引用 m3x 切片').not.toMatch(/m3x\/generated/)
  } finally {
    styleEl.remove()
  }
})
