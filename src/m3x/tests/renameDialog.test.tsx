// src/m3x/tests/renameDialog.test.tsx —— C30 会话重命名界面（补稿件 sup-02，CP4 裁定③后半句）：
// #dlgRename DOM 与 sup-02 L544-555 逐属性对齐（renderToStaticMarkup = 手抄期望串）；预填当前标题
// 且全选（autofocus+select，sup-02 openSup 同款）；保存（Enter / #renameSave）走既有 renameSessionPure
// 消费链恰一次；空草稿 / 失败分支对齐纯函数既有语义（失败保留对话框）；取消 / scrim / Esc 关闭不保存；
// 接线：Node 菜单 rename → 对话框开且预填该节点标题（Node.tsx article title 同口径：title（项目名））。
import { act, fireEvent, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import type { TFunction } from 'i18next'

import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { RenameDialog } from '@/m3x/overlays/RenameDialog'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions, type CanvasActionsDeps } from '@/m3x/shell/useCanvasActions'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'
import type { Project } from '@/shared/types'

// ---------------- 演示 VM（与 nodeMenu.test 同一套形状与字面量） ----------------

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

const DUI_PROJECT: Project = { projectId: 'dui', displayName: 'devanywhere-ui', fullPath: '/demo/dui', sessions: [] }

// sup-02 L550 CP4 确认的预填值（= Node article title 口径：title（项目名））
const PREFILL = '修复 Chat 流式 Markdown 抖动（devanywhere-ui）'

const t = ((key: string, fallback?: string) => fallback ?? key) as unknown as TFunction

// ---------------- A. DOM 对齐（sup-02 L544-555 逐属性手抄） ----------------

test('#dlgRename DOM 与 sup-02 L544-555 逐属性对齐（renderToStaticMarkup = 手抄期望串）', () => {
  const html = renderToStaticMarkup(<RenameDialog open title={PREFILL} />)
  expect(
    html,
  ).toBe(
    // 手抄自 sup-02 L544-555，序列化形态按 renderToStaticMarkup 约定（同 nodeMenu.test 的手抄约定）：
    // data-dlg-close 裸属性 → data-dlg-close=""；void 元素 <input> 带自闭合；input 的 value 被
    // 序列化器挪到末尾（属性集与 sup-02 逐个一致，HTML 属性顺序无语义）。
    // 有意差异两处：① 外层不带设计稿冗余的 style="display:flex"（.dialog-layer.open{display:flex}
    // 已在切片 CSS 里，与 ConfirmDialog/ov.confirm 同构，零新增 CSS）；② input 多 autofocus=""
    // （sup-02 的 focus+select 在 openSup JS 里，组件以 autofocus 属性 + open 翻转 effect 等价承担，
    // 对账四类判据从不比较该属性）。
    '<div class="dialog-layer open" id="dlgRename">'
    + '<div class="dlg-scrim" data-dlg-close="" id="renameScrim"></div>'
    + '<div class="dlg" role="dialog" aria-modal="true" aria-label="重命名会话">'
    + '<h3 id="renameTitle">重命名会话</h3>'
    + '<div class="dlg-body" style="display:flex;flex-direction:column;gap:10px;margin-top:8px">'
    + '<label class="t-label-s" style="color:var(--on-surface-var)" for="renameField">会话标题</label>'
    + '<input class="tfield" id="renameField" aria-label="会话标题" autofocus="" value="修复 Chat 流式 Markdown 抖动（devanywhere-ui）"/>'
    + '<div style="font-size:12px;color:var(--on-surface-var)">Enter 保存 · Esc 取消</div>'
    + '</div>'
    + '<div class="dlg-actions"><button class="btn btn-text" data-dlg-close="">取消</button><button class="btn btn-filled" id="renameSave">保存</button></div>'
    + '</div>'
    + '</div>')
  
})

test('关态：.dialog-layer 不带 open（display:none 由切片 CSS 承担，DOM 其余部分不变）', () => {
  const html = renderToStaticMarkup(<RenameDialog title={PREFILL} />)
  expect(html.startsWith('<div class="dialog-layer" id="dlgRename">'), html).toBeTruthy()
  expect(html.includes('dialog-layer open')).not.toBeTruthy()
})

test('打开即预填当前标题并全选（autofocus + select，sup-02 openSup 的 focus+select 同款）', () => {
  render(<RenameDialog open title={PREFILL} />)
  const field = document.getElementById('renameField') as HTMLInputElement
  expect(field.value, '预填当前标题').toBe(PREFILL)
  expect(document.activeElement, '焦点在输入框').toBe(field)
  expect(field.selectionStart, '全选起点').toBe(0)
  expect(field.selectionEnd, '全选终点').toBe(field.value.length)
})

test('组件级动作：Enter 与 #renameSave 各派发一次 onSave（带编辑后的草稿）；Esc 只派发 onCancel', () => {
  const onSave = vi.fn()
  const onCancel = vi.fn()
  const view = render(<RenameDialog open title="旧标题" onSave={onSave} onCancel={onCancel} />)
  const field = document.getElementById('renameField') as HTMLInputElement

  fireEvent.change(field, { target: { value: '新草稿' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  expect(onSave.mock.calls, 'Enter → onSave(草稿) 恰一次').toStrictEqual([['新草稿']])
  expect(onCancel.mock.calls.length).toBe(0)

  fireEvent.click(document.getElementById('renameSave')!)
  expect(onSave.mock.calls, '#renameSave → onSave 恰一次').toStrictEqual([['新草稿'], ['新草稿']])

  fireEvent.keyDown(field, { key: 'Escape' })
  expect(onCancel.mock.calls, 'Esc → onCancel（不保存）').toStrictEqual([[]])
  expect(onSave.mock.calls.length).toBe(2)

  fireEvent.click(document.querySelector('#dlgRename .dlg-scrim')!)
  fireEvent.click(view.container.querySelector('.dlg-actions .btn-text')!)
  expect(onCancel.mock.calls.length, 'scrim 与取消钮各一次 onCancel').toBe(3)
})

// ---------------- B. 接线（Node 菜单 rename → useCanvasActions → renameSessionPure 既有链） ----------------

// useCanvasActions 的测试壳：与产品入口同构（World + RenameDialog + ConfirmDialog），依赖全注入。
// 动作全部经 DOM 事件驱动（与真实交互同路径），不经 hook 返回值直调。
const RenameHarness = ({ vms, deps }: { vms: ConstellationVM[]; deps: CanvasActionsDeps }) => {
  const actions = useCanvasActions({ ...deps, constellations: vms })
  return (
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <World
          constellations={vms}
          onOpenNode={() => {}}  // 产品入口接 nav.openNode；本壳不测导航
          onNodeMenuAction={actions.onNodeMenuAction}
          onRenameRequest={actions.onRenameRequest}
          onBubbleRequest={actions.onBubbleRequest}
          onFabAction={actions.onFabAction}
        />
      </div>
      <RenameDialog
        open={actions.renameOpen}
        title={actions.renameTitle}
        onCancel={actions.cancelRename}
        onSave={(summary) => void actions.confirmRename(summary)}
      />
      <ConfirmDialog
        id="dlgConfirm"
        open={actions.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={actions.cancelDelete}
        onConfirm={() => void actions.confirmDelete()}
      />
    </div>
  )
}

const defaultDeps = (overrides: Partial<CanvasActionsDeps> = {}): Omit<CanvasActionsDeps, 'constellations'> => ({
  route: { name: 'canvas' },
  projects: [DUI_PROJECT],
  api: { deleteSession: async () => new Response('{}', { status: 200 }) },
  createSession: async () => ({ ok: true, sessionId: 'new-9' }),
  registerSession: () => {},
  onSessionDeleted: () => {},
  loadLayout: () => ({ nodes: {}, projects: {} }),
  saveLayout: () => {},
  notify: () => {},
  t,
  ...overrides,
})

const renderHarness = async (deps: Omit<CanvasActionsDeps, 'constellations'>) => {
  await act(async () => {
    render(<RenameHarness vms={[DUI]} deps={{ ...deps, constellations: [DUI] }} />)
  })
}

const nodeEl = (id: string) => document.querySelector<HTMLElement>(`#world [data-node="${id}"]`)!
const moreBtn = (id: string) => nodeEl(id).querySelector<HTMLElement>('.node-more')!
const actBtn = (id: string, nact: string) => nodeEl(id).querySelector<HTMLElement>(`[data-nact="${nact}"]`)!
const renameDlg = () => document.getElementById('dlgRename')!
const renameField = () => document.getElementById('renameField') as HTMLInputElement

const openRenameViaMenu = async () => {
  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'rename'))
}

test('接线：Node 菜单 rename → 对话框开且预填该节点标题（title（项目名），Node article title 同口径）', async () => {
  await renderHarness(defaultDeps())
  await openRenameViaMenu()
  expect(renameDlg().classList.contains('open'), '对话框已开').toBe(true)
  expect(renameField().value, '预填该节点标题').toBe(PREFILL)
  expect(document.activeElement, '焦点在输入框').toBe(renameField())
})

test('保存（#renameSave）走 renameSessionPure 恰一次：trim 后调 api，onRenamed 收到 trimmed，成功后关', async () => {
  const renameSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onRenamed = vi.fn()
  await renderHarness(defaultDeps({ api: { deleteSession: async () => new Response('{}', { status: 200 }), renameSession }, onRenamed }))
  await openRenameViaMenu()

  fireEvent.change(renameField(), { target: { value: `  ${PREFILL}  ` } })
  await act(async () => {
    fireEvent.click(document.getElementById('renameSave')!)
  })
  expect(renameSession.mock.calls, 'renameSessionPure → api.renameSession 恰一次（trim 后）').toStrictEqual([['dui-1', PREFILL]])
  expect(onRenamed.mock.calls, '成功后回调 onRenamed（数据层刷新注入）').toStrictEqual([['dui-1', PREFILL]])
  expect(renameDlg().classList.contains('open'), '成功后关闭').toBe(false)
})

test('Enter 保存与保存钮同一条链：恰一次调用、成功后关', async () => {
  const renameSession = vi.fn(async () => new Response('{}', { status: 200 }))
  await renderHarness(defaultDeps({ api: { deleteSession: async () => new Response('{}', { status: 200 }), renameSession } }))
  await openRenameViaMenu()

  await act(async () => {
    fireEvent.keyDown(renameField(), { key: 'Enter' })
  })
  expect(renameSession.mock.calls, 'Enter → 同一条 renameSessionPure 链').toStrictEqual([['dui-1', PREFILL]])
  expect(renameDlg().classList.contains('open'), '成功后关闭').toBe(false)
})

test('空草稿：不调 api、对话框收尾关闭（纯函数 onEmptyDraft 语义），onRenamed 不回调', async () => {
  const renameSession = vi.fn()
  const onRenamed = vi.fn()
  await renderHarness(defaultDeps({ api: { deleteSession: async () => new Response('{}', { status: 200 }), renameSession }, onRenamed }))
  await openRenameViaMenu()

  fireEvent.change(renameField(), { target: { value: '   ' } })
  await act(async () => {
    fireEvent.click(document.getElementById('renameSave')!)
  })
  expect(renameSession.mock.calls.length, '空草稿不调 api').toBe(0)
  expect(onRenamed.mock.calls.length).toBe(0)
  expect(renameDlg().classList.contains('open'), '收尾关闭（onEmptyDraft = 侧栏 setActiveRename(null) 同款）').toBe(false)
})

test('失败（!ok）：alert 走既有分支、对话框保留（可改后重试），api 恰一次', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const renameSession = vi.fn(async () => new Response('no', { status: 403 }))
  const onRenamed = vi.fn()
  await renderHarness(defaultDeps({ api: { deleteSession: async () => new Response('{}', { status: 200 }), renameSession }, onRenamed }))
  await openRenameViaMenu()

  await act(async () => {
    fireEvent.click(document.getElementById('renameSave')!)
  })
  expect(renameSession.mock.calls, 'api 恰一次').toStrictEqual([['dui-1', PREFILL]])
  expect(alertSpy.mock.calls, '失败 alert 走纯函数既有文案').toStrictEqual([['messages.renameSessionFailed']])
  expect(onRenamed.mock.calls.length, '失败不回调数据层刷新').toBe(0)
  expect(renameDlg().classList.contains('open'), '失败保留对话框').toBe(true)
})

test('取消 / scrim / Esc 关闭不保存；换目标重开时草稿重置为新目标标题', async () => {
  const renameSession = vi.fn()
  await renderHarness(defaultDeps({ api: { deleteSession: async () => new Response('{}', { status: 200 }), renameSession } }))

  // 取消钮
  await openRenameViaMenu()
  fireEvent.click(renameDlg().querySelector('.dlg-actions .btn-text')!)
  expect(renameDlg().classList.contains('open'), '取消关闭').toBe(false)
  // scrim
  await openRenameViaMenu()
  fireEvent.click(document.getElementById('renameScrim')!)
  expect(renameDlg().classList.contains('open'), 'scrim 关闭').toBe(false)
  // Esc（输入框上，sup-02 field keydown 同款）
  await openRenameViaMenu()
  fireEvent.keyDown(renameField(), { key: 'Escape' })
  expect(renameDlg().classList.contains('open'), 'Esc 关闭').toBe(false)
  expect(renameSession.mock.calls.length, '三种关闭都不保存').toBe(0)

  // 重开（同目标）：草稿重置为预填值，不带上次编辑残留
  fireEvent.change(renameField(), { target: { value: '残留草稿' } })
  await openRenameViaMenu()
  expect(renameField().value, '重开重置草稿').toBe(PREFILL)
})
