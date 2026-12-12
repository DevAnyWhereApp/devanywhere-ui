// src/m3x/tests/dialogs.test.tsx —— 第 7 期任务 3：确认 / worktree / Issue / cost 对话框
// （§7.5 任务 7.3 的 Step 1 清单原文）：worktree 预览逐字符等于 sanitizeBranchForFolder 结果
// （含 feat/expressive-ui → feat-expressive-ui）；三个对话框 Esc / scrim / data-dlg-close → onClose；
// Issue 外链参数正确（与旧 GithubIssueDetailModal 一致：同 URL、新标签、不带 referrer）；
// cost 关闭即 closeDialog('cost')。另含 Esc ④ closeTopmost 的三真对话框组合复审
// （App 的 onDialogClose 组合语义：closeTopmost 落空 → cancelDelete 兜底）。
// DOM 断言对照 SSOT L1685–1698（#dlgWorktree）/ L1702–1711（#dlgIssue）/ L1715–1726（#dlgCost）。
// 集成收口批（CP5 议程⑨）：cost 用例改接 p5 的 chat/CostDialog（容器已迁 DialogLayer，
// rows 缺省 = SSOT 五行演示值）；overlays/CostDialog 随并轨退役。
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { sanitizeBranchForFolder } from '@/modules/git-panel/modals/NewWorktreeModal'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { IssueDialog, type IssueDialogIssue } from '@/m3x/overlays/IssueDialog'
import { WorktreeDialog, type WorktreeDialogProps } from '@/m3x/overlays/WorktreeDialog'
import { useDialogs } from '@/m3x/overlays/useDialogs'

const noop = () => {}

// 原生 keydown（不走 React 合成）：DialogLayer 的 Esc 在 document capture 阶段接（同 dialogLayer.test）。
const pressKey = (target: Element, init: KeyboardEventInit) => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(e)
  return e
}

// SSOT L1702–1711 的同值演示数据（#214 / Open / refactor / 两评论；body 的换行 = 设计稿 <br> 的换行）。
// numText = #dlgIssueNum 的展示串（静态默认态 '#214'；看板卡点击传裸数字串——SSOT L2704 字面）。
const ISSUE: IssueDialogIssue = {
  number: 214,
  numText: '#214',
  title: '会话列表虚拟化',
  state: 'Open',
  label: 'refactor',
  body: '长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。\n验收：长会话滚动稳定 60fps。',
  url: 'https://github.com/devanywhere/devanywhere/issues/214',
  comments: [
    { user: 'bai', body: '先用 IntersectionObserver 兜底，再看虚拟化收益。' },
    { user: 'lin', body: '回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。' },
  ],
}

const renderWorktree = (onCreate?: WorktreeDialogProps['onCreate'], onClose = noop) =>
  render(
    <WorktreeDialog
      open
      branch="feat/expressive-ui"
      base="main"
      branches={['main', 'feat/terminal-v2']}
      repositoryRoot="/repos/devanywhere"
      onClose={onClose}
      onCreate={onCreate ?? (async () => false)}
    />,
  )

// ---------------- WorktreeDialog：DOM 契约与预览（SSOT L1685–1698） ----------------

test('WorktreeDialog：#dlgWorktree DOM 契约逐字（h3/tfield/m3-select/rulechip/switch/动作条），目标文件夹预览逐字符等于 sanitizeBranchForFolder 结果（含 feat/expressive-ui → feat-expressive-ui）', () => {
  const { container } = renderWorktree()
  const layer = document.getElementById('dlgWorktree')!
  expect(layer.className).toBe('dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.getAttribute('role')).toBe('dialog')
  expect(dlg.getAttribute('aria-modal')).toBe('true')
  expect(dlg.getAttribute('aria-label')).toBe('新建 worktree')
  expect(dlg.querySelector('h3')!.textContent).toBe('新建 worktree')

  // 分支名 tfield / 基于 m3-select（SSOT 的 name 与 aria-label 原样）
  const input = dlg.querySelector<HTMLInputElement>('input.tfield[name="wtBranch"]')!
  expect(input.getAttribute('aria-label')).toBe('分支名')
  expect(input.value).toBe('feat/expressive-ui')
  const select = dlg.querySelector<HTMLSelectElement>('select.m3-select[name="wtBase"]')!
  expect(select.getAttribute('aria-label')).toBe('基于分支')
  expect([...select.options].map((o) => o.textContent)).toStrictEqual(['main', 'feat/terminal-v2'])

  // 目标文件夹 rulechip：逐字符等于真 sanitize 结果（导入自 NewWorktreeModal 的同一函数）
  const chip = dlg.querySelector('.rulechip')!
  expect(chip.textContent).toBe(`…/worktrees/${sanitizeBranchForFolder('feat/expressive-ui')}`)
  expect(chip.textContent, 'SSOT 字面量同值').toBe('…/worktrees/feat-expressive-ui')

  // 输入联动：预览始终逐字符等于 sanitize 结果（oracle 断言，不抄实现）
  fireEvent.change(input, { target: { value: 'release/1.0.' } })
  expect(chip.textContent).toBe(`…/worktrees/${sanitizeBranchForFolder('release/1.0.')}`)
  expect(chip.textContent).toBe('…/worktrees/release-1.0')
  fireEvent.change(input, { target: { value: 'feat/a b\\c:d' } })
  expect(chip.textContent).toBe(`…/worktrees/${sanitizeBranchForFolder('feat/a b\\c:d')}`)

  // 动作条：取消（data-dlg-close）+ 创建（data-demo）
  const actions = dlg.querySelector('.dlg-actions')!
  expect(actions.querySelector('[data-dlg-close]')!.textContent).toBe('取消')
  expect(actions.querySelector('[data-demo]')!.textContent).toBe('创建')
  expect(container.querySelector('#dlgWorktree .rulechip'), 'sanity').toBeTruthy()
})

test('WorktreeDialog：「创建后打开」switch 可开关（role=switch / aria-checked / .on 随状态）', () => {
  renderWorktree()
  const sw = document.querySelector<HTMLButtonElement>('#dlgWorktree [role="switch"]')!
  expect(sw.getAttribute('aria-label')).toBe('创建后打开')
  expect(sw.className).toBe('switch on')
  expect(sw.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(sw)
  expect(sw.className).toBe('switch')
  expect(sw.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(sw)
  expect(sw.className).toBe('switch on')
})

test('WorktreeDialog：创建 → onCreate(去空白分支, 新分支带 base / 既有分支 null, openAfter)，成功即 onClose；空分支不派发', async () => {
  const onCreate = vi.fn(async () => true)
  const onClose = vi.fn()
  renderWorktree(onCreate, onClose)
  const input = document.querySelector<HTMLInputElement>('#dlgWorktree input.tfield')!
  const createBtn = document.querySelector<HTMLButtonElement>('#dlgWorktree .dlg-actions [data-demo]')!

  // 新分支（不在 branches 里）：base = 选中的基于分支；openAfter 缺省 true
  fireEvent.click(createBtn)
  expect(onCreate.mock.calls[0]).toStrictEqual(['feat/expressive-ui', 'main', true])
  await act(async () => {})
  expect(onClose.mock.calls.length, 'onCreate 成功 → 关闭（旧 NewWorktreeModal 同语义）').toBe(1)

  // 既有分支（worktree 挂已有分支）：base 传 null（旧模态 branchExists ? null : base 同款）
  onCreate.mockClear()
  onClose.mockClear()
  fireEvent.change(input, { target: { value: 'main' } })
  fireEvent.click(document.querySelector<HTMLButtonElement>('#dlgWorktree [role="switch"]')!) // 关掉「创建后打开」
  fireEvent.click(createBtn)
  expect(onCreate.mock.calls[0]).toStrictEqual(['main', null, false])

  // 空分支：不派发（旧模态 disabled 的同义守卫）
  onCreate.mockClear()
  fireEvent.change(input, { target: { value: '   ' } })
  fireEvent.click(createBtn)
  expect(onCreate.mock.calls.length).toBe(0)
})

test('WorktreeDialog：open 期间父级重渲染（含 branches 新数组引用）不清空 branchName 与 openAfter；关闭再重开才重置', () => {
  const h = render(
    <WorktreeDialog
      open
      branch="feat/expressive-ui"
      base="main"
      branches={['main', 'feat/terminal-v2']}
      repositoryRoot="/repos/devanywhere"
      onClose={noop}
      onCreate={async () => false}
    />,
  )
  const input = document.querySelector<HTMLInputElement>('#dlgWorktree input.tfield')!
  const sw = document.querySelector<HTMLButtonElement>('#dlgWorktree [role="switch"]')!

  // 打开态下用户输入分支名并切换「创建后打开」开关
  fireEvent.change(input, { target: { value: 'feat/my-wip-branch' } })
  fireEvent.click(sw)
  expect(input.value).toBe('feat/my-wip-branch')
  expect(sw.getAttribute('aria-checked')).toBe('false')

  // 父级重渲染传入新引用 branches 数组（App 挂载内联数组或后台刷新同形）
  h.rerender(
    <WorktreeDialog
      open
      branch="feat/expressive-ui"
      base="main"
      branches={['main', 'feat/terminal-v2']}
      repositoryRoot="/repos/devanywhere"
      onClose={noop}
      onCreate={async () => false}
    />,
  )
  expect(input.value, '父级重渲染不清空已输入的 branchName').toBe('feat/my-wip-branch')
  expect(sw.getAttribute('aria-checked'), '父级重渲染不重置 openAfter 开关').toBe('false')

  // 关闭再重开（open: true → false → true）：此时按 props 重置
  h.rerender(
    <WorktreeDialog
      open={false}
      branch="feat/expressive-ui"
      base="main"
      branches={['main', 'feat/terminal-v2']}
      repositoryRoot="/repos/devanywhere"
      onClose={noop}
      onCreate={async () => false}
    />,
  )
  h.rerender(
    <WorktreeDialog
      open
      branch="feat/next-task"
      base="main"
      branches={['main', 'feat/terminal-v2']}
      repositoryRoot="/repos/devanywhere"
      onClose={noop}
      onCreate={async () => false}
    />,
  )
  const reopenedInput = document.querySelector<HTMLInputElement>('#dlgWorktree input.tfield')!
  const reopenedSw = document.querySelector<HTMLButtonElement>('#dlgWorktree [role="switch"]')!
  expect(reopenedInput.value, '关闭再重开按 props 重置 branchName').toBe('feat/next-task')
  expect(reopenedSw.getAttribute('aria-checked'), '关闭再重开重置 openAfter 为 true').toBe('true')
})

test('WorktreeDialog：Enter 创建（旧 NewWorktreeModal 同行为，C20 评审 P2 跟进恢复）——派发参数与点击创建一致', async () => {
  const onCreate = vi.fn(async () => true)
  renderWorktree(onCreate)
  const input = document.querySelector<HTMLInputElement>('#dlgWorktree input.tfield')!
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onCreate.mock.calls[0]).toStrictEqual(['feat/expressive-ui', 'main', true])
  await act(async () => {})
})

test('WorktreeDialog：创建中 busy 守卫——请求在飞时点击/Enter 重复提交不派发（DOM 中性：不挂 disabled 属性）；落定后守卫释放', async () => {
  let release!: (ok: boolean) => void
  const onCreate = vi.fn(
    () => new Promise<boolean>((res) => { release = res }),
  )
  const onClose = vi.fn()
  renderWorktree(onCreate, onClose)
  const createBtn = document.querySelector<HTMLButtonElement>('#dlgWorktree .dlg-actions [data-demo]')!
  const input = document.querySelector<HTMLInputElement>('#dlgWorktree input.tfield')!
  fireEvent.click(createBtn)
  fireEvent.click(createBtn)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onCreate.mock.calls.length, '在飞期只派发一次').toBe(1)
  // DOM 中性抽查：在飞期间创建钮不带 disabled 属性（ov.worktree DOM 契约不受 busy 态影响）
  expect(createBtn.hasAttribute('disabled'), 'busy 守卫不改 DOM 契约').toBe(false)
  release(true)
  await act(async () => {})
  expect(onClose.mock.calls.length, '成功 → 关闭').toBe(1)
  // 落定后守卫释放：再次点击可重新派发（失败路径关闭权在父级，重开沿在 open 边沿复位）
  fireEvent.click(createBtn)
  expect(onCreate.mock.calls.length).toBe(2)
})

// ---------------- IssueDialog：DOM 契约与外链（SSOT L1702–1711） ----------------

test('IssueDialog：#dlgIssue DOM 契约逐字（内联宽 min(600px,100%) + dlgIssueNum/State/Label/Title + 评论·2 两 set-row + 动作条）', () => {
  render(
    <IssueDialog open issue={ISSUE} onClose={noop} />,
  )
  const layer = document.getElementById('dlgIssue')!
  const dlg = layer.querySelector<HTMLElement>('.dlg')!
  expect(dlg.getAttribute('aria-label')).toBe('Issue 详情')
  // SSOT 的内联 style 原样转录（W1 比 CSSOM 序列化；CSSOM 保留书写原样，无空格）
  expect(dlg.style.width).toBe('min(600px,100%)')
  expect(dlg.style.maxHeight).toBe('min(640px,90%)')
  expect(dlg.style.overflow).toBe('auto')

  expect(document.getElementById('dlgIssueNum')!.textContent).toBe('#214')
  expect(document.getElementById('dlgIssueNum')!.className).toBe('gh-num')
  expect(document.getElementById('dlgIssueState')!.textContent).toBe('Open')
  expect(document.getElementById('dlgIssueState')!.className).toBe('statuschip ok')
  expect(document.getElementById('dlgIssueLabel')!.textContent).toBe('refactor')
  expect(document.getElementById('dlgIssueLabel')!.className).toBe('lpill')
  expect(document.getElementById('dlgIssueTitle')!.textContent).toBe('会话列表虚拟化')

  // 正文与评论（设计稿的 <br> = body 里的换行；W1 的 own-text 拼接两侧一致）
  const body = dlg.querySelector('.dlg-body')!
  expect(body.textContent).toBe(ISSUE.body!.replace('\n', ''))
  expect(dlg.querySelector('.set-sec')!.textContent).toBe('评论 · 2')
  const rows = [...dlg.querySelectorAll('.set-row')]
  expect(rows.map((r) => r.querySelector('.rn')!.textContent)).toStrictEqual(['bai', 'lin'])
  expect(rows.map((r) => r.querySelector('.rs')!.textContent)).toStrictEqual([
    '先用 IntersectionObserver 兜底，再看虚拟化收益。',
    '回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。',
  ])

  const actions = dlg.querySelector('.dlg-actions')!
  expect(actions.querySelector('[data-dlg-close]')!.textContent).toBe('关闭')
  expect(actions.querySelector('[data-demo]')!.textContent).toBe('在 GitHub 查看')
})

test('IssueDialog：在 GitHub 查看 → window.open(url, _blank, noreferrer/noopener)（与旧 GithubIssueDetailModal 的 target=_blank rel=noreferrer 参数一致）；无 url 不派发', () => {
  const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
  const h = render(<IssueDialog open issue={ISSUE} onClose={noop} />)
  fireEvent.click(h.getByText('在 GitHub 查看'))
  expect(openSpy.mock.calls[0]).toStrictEqual([ISSUE.url, '_blank', 'noopener,noreferrer'])
  openSpy.mockClear()

  h.rerender(<IssueDialog open issue={{ ...ISSUE, url: null }} onClose={noop} />)
  fireEvent.click(h.getByText('在 GitHub 查看'))
  expect(openSpy.mock.calls.length, '无 url：按钮在（SSOT DOM 常在）但不外链').toBe(0)
  openSpy.mockRestore()
})

test('IssueDialog：8b-4b②「拿不到显示—」语义——body 空 → 正文「—」；comments null（详情不可得）→「评论 · —」不显示假计数；comments []（拉到了确实 0 条）→「评论 · 0」', () => {
  const h = render(
    <IssueDialog open issue={{ ...ISSUE, body: null, comments: null }} onClose={noop} />,
  )
  expect(h.container.querySelector('.dlg-body')!.textContent, '正文不可得 =「—」单文本节点（规则五②）').toBe('—')
  expect(h.container.querySelector('.set-sec')!.textContent, '评论不可得不显示假计数').toBe('评论 · —')
  expect(h.container.querySelectorAll('.set-row').length, '不可得时不渲染评论行').toBe(0)

  h.rerender(<IssueDialog open issue={{ ...ISSUE, body: '', comments: [] }} onClose={noop} />)
  expect(h.container.querySelector('.dlg-body')!.textContent, '空正文同为「—」').toBe('—')
  expect(h.container.querySelector('.set-sec')!.textContent, '拉到了、确实 0 条照常计数').toBe('评论 · 0')
  expect(h.container.querySelectorAll('.set-row').length).toBe(0)
})

test('IssueDialog：关闭后焦点还原到打开前的元素（DialogLayer 恒挂载还焦契约，对照 dialogLayer.test）', async () => {
  document.body.innerHTML = '<button id="outside">外部按钮</button>'
  const outside = document.getElementById('outside') as HTMLElement
  outside.focus()
  const h = render(<IssueDialog open issue={ISSUE} onClose={noop} />)

  // 焦点移入对话框内按钮后关闭：还原目标仍是打开前记下的元素
  const closeBtn = document.querySelector<HTMLButtonElement>('#dlgIssue button[data-dlg-close]')!
  closeBtn.focus()
  expect(document.activeElement === closeBtn, '前置：焦点已进 IssueDialog').toBeTruthy()

  await act(async () => { h.rerender(<IssueDialog open={false} issue={ISSUE} onClose={noop} />) })
  expect(document.getElementById('dlgIssue'), 'open=false 不渲染 DOM').toBeNull()
  expect((document.activeElement as HTMLElement | null)?.id, '关闭后还焦到打开前的元素（id）').toBe('outside')
  expect(document.activeElement === outside, '关闭后还焦到打开前的同一元素').toBeTruthy()

  // 同时覆盖 open=false 且 issue 置 null 的关闭路径
  await act(async () => { h.rerender(<IssueDialog open issue={ISSUE} onClose={noop} />) })
  document.querySelector<HTMLButtonElement>('#dlgIssue button[data-dlg-close]')!.focus()
  await act(async () => { h.rerender(<IssueDialog open={false} issue={null} onClose={noop} />) })
  expect((document.activeElement as HTMLElement | null)?.id, 'open=false + issue=null 同样还焦（id）').toBe('outside')
  expect(document.activeElement === outside, 'open=false + issue=null 同样还焦到先前元素').toBeTruthy()
})

// ---------------- CostDialog：DOM 契约（SSOT L1715–1726 五行 set-row 逐字） ----------------
// p5 的 chat/CostDialog（容器已迁 DialogLayer）：rows 缺省 = DEMO_COST_ROWS（SSOT 五行演示值，
// 与原 USAGE 逐值相同，已核对——USAGE 常量随并轨去掉，缺省即同值）。

test('CostDialog：#dlgCost DOM 契约逐字（/cost · 本会话用量 + 五行 set-row + 关闭动作条），费用合计值带 var(--primary) 内联色', () => {
  render(<CostDialog open onClose={noop} />)
  const dlg = document.querySelector<HTMLElement>('#dlgCost .dlg')!
  expect(dlg.getAttribute('aria-label')).toBe('会话用量')
  expect(dlg.querySelector('h3')!.textContent).toBe('/cost · 本会话用量')

  const rows = [...dlg.querySelectorAll('.set-row')]
  expect(rows.length).toBe(5)
  const labels = rows.map((r) => r.querySelector('.rn')!.textContent)
  const values = rows.map((r) => r.querySelector('b.mono')!.textContent)
  expect(labels).toStrictEqual(['输入 tokens', '输出 tokens', '缓存命中', '上下文窗口', '费用合计'])
  expect(values).toStrictEqual(['8,214', '4,187', '61%', '160k（VITE_CONTEXT_WINDOW 默认）', '$0.08'])
  expect(rows[4].querySelector<HTMLElement>('b.mono')!.style.color).toBe('var(--primary)')

  const actions = dlg.querySelector('.dlg-actions')!
  expect(actions.querySelector('[data-dlg-close]')!.textContent).toBe('关闭')
})

// ---------------- 三对话框共通：Esc / scrim / data-dlg-close → onClose；open=false 不渲染 ----------------

const CLOSE_CASES: Array<{
  name: string
  layerId: string
  ui: (onClose: () => void, open: boolean) => React.ReactElement
}> = [
  { name: 'WorktreeDialog', layerId: 'dlgWorktree', ui: (onClose, open) => <WorktreeDialog open={open} branch="feat/x" base={null} branches={[]} repositoryRoot="" onClose={onClose} onCreate={async () => false} /> },
  { name: 'IssueDialog', layerId: 'dlgIssue', ui: (onClose, open) => <IssueDialog open={open} issue={ISSUE} onClose={onClose} /> },
  { name: 'CostDialog', layerId: 'dlgCost', ui: (onClose, open) => <CostDialog open={open} onClose={onClose} /> },
]

for (const { name, layerId, ui } of CLOSE_CASES) {
  test(`${name}：open=false 不渲染；Esc / scrim 点击 / data-dlg-close 点击都触发 onClose`, () => {
    const onClose = vi.fn()
    const h = render(ui(onClose, true))

    // Esc（DialogLayer 的 capture 通道）
    pressKey(document.body, { key: 'Escape' })
    expect(onClose.mock.calls.length, 'Esc → onClose').toBe(1)

    // scrim 点击
    fireEvent.click(document.querySelector(`#${layerId} .dlg-scrim`)!)
    expect(onClose.mock.calls.length, 'scrim → onClose').toBe(2)

    // data-dlg-close 子元素点击
    fireEvent.click(document.querySelector(`#${layerId} [data-dlg-close]`)!)
    expect(onClose.mock.calls.length, 'data-dlg-close → onClose').toBe(3)

    // open=false 不渲染
    h.rerender(ui(onClose, false))
    expect(document.getElementById(layerId)).toBeNull()
  })
}

// ---------------- useDialogs 接线（App 挂载的同构）+ Esc ④ closeTopmost 三真对话框复审 ----------------

// App 挂载的同构：三个对话框各绑 dialogs.isOpen/closeDialog；esc4 = keyboard 链④的组合语义
//（App.tsx onDialogClose：closeTopmost 落空 → canvas.cancelDelete）。
const Host3 = ({ onCancelDelete }: { onCancelDelete: () => void }) => {
  const dialogs = useDialogs()
  return (
    <>
      <button data-testid="open-worktree" onClick={() => dialogs.openDialog('worktree')} />
      <button data-testid="open-issue" onClick={() => dialogs.openDialog('issue')} />
      <button data-testid="open-cost" onClick={() => dialogs.openDialog('cost')} />
      <button data-testid="esc4" onClick={() => { if (!dialogs.closeTopmost()) onCancelDelete() }} />
      <WorktreeDialog
        open={dialogs.isOpen('worktree')}
        branch="feat/expressive-ui"
        base="main"
        branches={['main']}
        repositoryRoot="/r"
        onClose={() => dialogs.closeDialog('worktree')}
        onCreate={async () => false}
      />
      <IssueDialog open={dialogs.isOpen('issue')} issue={ISSUE} onClose={() => dialogs.closeDialog('issue')} />
      <CostDialog open={dialogs.isOpen('cost')} onClose={() => dialogs.closeDialog('cost')} />
    </>
  )
}

test('cost 关闭即 closeDialog(\'cost\')：data-dlg-close 点击后 isOpen(\'cost\') 落假、对话框卸载', () => {
  const onCancelDelete = vi.fn()
  const h = render(<Host3 onCancelDelete={onCancelDelete} />)
  fireEvent.click(h.getByTestId('open-cost'))
  expect(document.getElementById('dlgCost'), '前置：cost 开着').toBeTruthy()
  fireEvent.click(document.querySelector('#dlgCost [data-dlg-close]')!)
  expect(document.getElementById('dlgCost'), '关闭通道走 onClose = closeDialog(cost)').toBeNull()
  expect(onCancelDelete.mock.calls.length, 'cost 自己关，不落到 Esc ④ 的 cancelDelete 兜底').toBe(0)
})

// Esc ④ 复审拆成五个短用例（同一 render 序列的五个断言段）。原单用例版本在本仓库的 vitest/jsdom
// 组合（v3.2.7 / jsdom 26.1.0 / node 22）下会让测试 worker 陷入微任务-样本循环（栈顶
// TypedArray 构造 + 全堆 GC 风暴，v8 堆至 4.3GB 仍不落第一个断言），前任代理会话就是死在这里；
// 断言语义逐段原样保留，只是切短——对账内容零变化。
test('Esc ④ 复审 a：三真对话框同开，第一下 closeTopmost 关 worktree（SSOT DOM 顺序最前），issue/cost 保持', () => {
  const h = render(<Host3 onCancelDelete={vi.fn()} />)
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-issue'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('esc4'))
  expect(document.getElementById('dlgWorktree'), '第一下关 worktree（DOM 顺序最前）').toBeNull()
  expect(document.getElementById('dlgIssue') && document.getElementById('dlgCost')).toBeTruthy()
})

test('Esc ④ 复审 b：第二下关 issue', () => {
  const h = render(<Host3 onCancelDelete={vi.fn()} />)
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-issue'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  expect(document.getElementById('dlgIssue'), '第二下关 issue').toBeNull()
})

test('Esc ④ 复审 c：第三下关 cost，开着的层没关完前不落 cancelDelete 兜底', () => {
  const onCancelDelete = vi.fn()
  const h = render(<Host3 onCancelDelete={onCancelDelete} />)
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-issue'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  expect(document.getElementById('dlgCost'), '第三下关 cost').toBeNull()
  expect(onCancelDelete.mock.calls.length, '开着的层没关完前不落兜底').toBe(0)
})

test('Esc ④ 复审 d：全关后再按落空 → cancelDelete 兜底（App 组合语义）', () => {
  const onCancelDelete = vi.fn()
  const h = render(<Host3 onCancelDelete={onCancelDelete} />)
  fireEvent.click(h.getByTestId('open-worktree'))
  fireEvent.click(h.getByTestId('open-issue'))
  fireEvent.click(h.getByTestId('open-cost'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  fireEvent.click(h.getByTestId('esc4'))
  expect(onCancelDelete.mock.calls.length, '全关落空 → 画布删除确认链的取消（App 组合语义）').toBe(1)
})

test('Esc ④ 复审 e：单开一个时 Esc 走该对话框 DialogLayer capture（stopPropagation）→ closeDialog 关自己', async () => {
  const h = render(<Host3 onCancelDelete={vi.fn()} />)
  fireEvent.click(h.getByTestId('open-issue'))
  pressKey(document.body, { key: 'Escape' })
  // React 状态更新经微任务落 DOM——先让一个宏任务过去再断言（jsdom+vitest 3.2.7 下同步读 DOM
  // 还是旧树；上面 d/e 各分段的 render→click 序列已由 RTL 的 act 包裹自动冲刷，这里 Native
  // dispatchEvent 不经 act，手动冲刷一次）。
  await new Promise((r) => setTimeout(r, 0))
  expect(document.getElementById('dlgIssue'), 'Esc → closeDialog(issue)').toBeNull()
})

// ---------------- 清理（泄漏纪律） ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  vi.restoreAllMocks()
})
