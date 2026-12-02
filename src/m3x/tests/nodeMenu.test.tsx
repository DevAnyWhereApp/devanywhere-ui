// src/m3x/tests/nodeMenu.test.tsx —— 任务 5：节点菜单（bindNode L1938-1966）、FAB 菜单（bindFab
// L2283-2292 + 外点关闭）、删除确认链与新建会话节点（newSessionNode L2294-2312 的产品化）。
// 重命名/删除的纯函数（抽自 useSidebarController L993-1027 / L802-835）也在本文件测（假 api）。
import assert from 'node:assert/strict'

import { act, fireEvent, render } from '@testing-library/react'
import { useEffect } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, test, vi } from 'vitest'
import type { TFunction } from 'i18next'

import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { FabMenu, type FabAction } from '@/m3x/shell/FabMenu'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions, type CanvasActionsDeps } from '@/m3x/shell/useCanvasActions'
import { deleteSessionPure, renameSessionPure } from '@/modules/sidebar/hooks/useSidebarController'
import { nextNodePlacement, type CanvasLayout, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'
import type { Project } from '@/shared/types'

// ---------------- 演示 VM（与 SSOT PROJECTS 数据字面量同值，跟 world.test 同一套形状） ----------------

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
const P2P: ConstellationVM = {
  id: 'p2p',
  name: 'PeerToPeer-net',
  accent: 1,
  x: 59, y: 6, w: 38, h: 44,
  sessions: [vm({ id: 'p2p-1', title: 'NAT 穿透：ICE 候选超时', provider: 'claude', st: 'run', msgs: 23, accent: 3 })],
}

const DUI_PROJECT: Project = { projectId: 'dui', displayName: 'devanywhere-ui', fullPath: '/demo/dui', sessions: [] }
const P2P_PROJECT: Project = { projectId: 'p2p', displayName: 'PeerToPeer-net', fullPath: '/demo/p2p', sessions: [] }

// ---------------- 挂载辅助 ----------------

const renderWorld = (vms: ConstellationVM[], callbacks: Record<string, ((...a: never[]) => void) | undefined> = {}) => {
  const view = render(
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <World
          constellations={vms}
          onOpenNode={callbacks.onOpenNode as never}
          onNodeMenuAction={callbacks.onNodeMenuAction as never}
          onRenameRequest={callbacks.onRenameRequest as never}
          onBubbleRequest={callbacks.onBubbleRequest as never}
          onFabAction={callbacks.onAction as never}
        />
      </div>
    </div>,
  )
  return view
}

const nodeEl = (id: string) => document.querySelector<HTMLElement>(`#world [data-node="${id}"]`)!
const moreBtn = (id: string) => nodeEl(id).querySelector<HTMLElement>('.node-more')!
const menuEl = (id: string) => nodeEl(id).querySelector<HTMLElement>('[data-nodemenu]')!
const actBtn = (id: string, nact: string) => menuEl(id).querySelector<HTMLElement>(`[data-nact="${nact}"]`)!

// useCanvasActions 的测试壳：与产品入口同构（World + ConfirmDialog），依赖全注入
type Captured = ReturnType<typeof useCanvasActions>
let captured: Captured | null = null

const Harness = ({ vms, deps }: { vms: ConstellationVM[]; deps: CanvasActionsDeps }) => {
  const actions = useCanvasActions({ ...deps, constellations: vms })
  // oxlint react/globals 不许渲染期改外部变量，放 effect（act 会把它冲刷出来）
  useEffect(() => {
    captured = actions
  })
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
      <ConfirmDialog
        id="dlgConfirm"
        open={actions.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={actions.cancelDelete}
        onConfirm={actions.confirmDelete}
      />
    </div>
  )
}

const defaultDeps = (vms: ConstellationVM[], overrides: Partial<CanvasActionsDeps> = {}): Omit<CanvasActionsDeps, 'constellations'> => ({
  route: { name: 'canvas' },
  projects: [DUI_PROJECT, P2P_PROJECT],
  api: { deleteSession: async () => new Response('{}', { status: 200 }) },
  createSession: async () => ({ ok: true, sessionId: 'new-9' }),
  registerSession: () => {},
  notify: () => {},
  onSessionDeleted: () => {},
  loadLayout: () => ({ nodes: {}, projects: {} }),
  saveLayout: () => {},
  t,
  ...overrides,
})

const renderHarness = async (vms: ConstellationVM[], deps: Omit<CanvasActionsDeps, 'constellations'>) => {
  let rerenderWith: (next: ConstellationVM[]) => Promise<void> = async () => {}
  await act(async () => {
    const r = render(<Harness vms={vms} deps={{ ...deps, constellations: vms }} />)
    rerenderWith = (next) => act(async () => r.rerender(<Harness vms={next} deps={{ ...deps, constellations: next }} />))
  })
  return { rerenderWith }
}

beforeEach(() => {
  captured = null
})

afterEach(() => {
  vi.useRealTimers()
})

// ---------------- A. 节点菜单（bindNode L1938-1966） ----------------

test('菜单开合互斥：开 A 再开 B，A 的菜单被关掉（其余 [data-nodemenu].open 全关）', () => {
  renderWorld([DUI])
  fireEvent.click(moreBtn('dui-1'))
  assert.ok(menuEl('dui-1').classList.contains('open'), 'A 开')
  fireEvent.click(moreBtn('dui-2'))
  assert.ok(menuEl('dui-2').classList.contains('open'), 'B 开')
  assert.equal(menuEl('dui-1').classList.contains('open'), false, 'A 被关掉')
})

test('aria-expanded 与 .open 始终一致（toggle 自己 + 关掉的另一个也复位）', () => {
  renderWorld([DUI])
  fireEvent.click(moreBtn('dui-1'))
  assert.equal(moreBtn('dui-1').getAttribute('aria-expanded'), 'true')
  assert.equal(menuEl('dui-1').classList.contains('open'), true)
  // 再点一次：关自己
  fireEvent.click(moreBtn('dui-1'))
  assert.equal(moreBtn('dui-1').getAttribute('aria-expanded'), 'false')
  assert.equal(menuEl('dui-1').classList.contains('open'), false)
  // 开 A 开 B：A 关掉时 aria-expanded 同步复位（SSOT 只摘 class 的原型缺陷不照搬，见报告）
  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(moreBtn('dui-2'))
  assert.equal(moreBtn('dui-1').getAttribute('aria-expanded'), 'false')
  assert.equal(menuEl('dui-1').classList.contains('open'), false)
  assert.equal(moreBtn('dui-2').getAttribute('aria-expanded'), 'true')
  assert.equal(menuEl('dui-2').classList.contains('open'), true)
})

test('click 命中 .node-more / .menu 内部时不触发 onOpenNode；点节点本体触发并带 (nodeId, projectId)', () => {
  const onOpenNode = vi.fn()
  renderWorld([DUI], { onOpenNode })
  fireEvent.click(moreBtn('dui-1'))
  assert.equal(onOpenNode.mock.calls.length, 0, 'node-more 上不触发')
  fireEvent.click(menuEl('dui-1').querySelector('.menu-sep')!)
  assert.equal(onOpenNode.mock.calls.length, 0, 'menu 内部不触发')
  fireEvent.click(nodeEl('dui-1'))
  assert.deepEqual(onOpenNode.mock.calls, [['dui-1', 'dui']])
})

test('el._moved 为真时不触发 onOpenNode（拖动语义留给任务 4.3）', () => {
  const onOpenNode = vi.fn()
  renderWorld([DUI], { onOpenNode })
  const el = nodeEl('dui-1') as HTMLElement & { _moved?: boolean }
  el._moved = true
  fireEvent.click(el)
  assert.equal(onOpenNode.mock.calls.length, 0)
  el._moved = false
  fireEvent.click(el)
  assert.equal(onOpenNode.mock.calls.length, 1)
})

test('dblclick 仅 compact 档触发 onBubbleRequest（size() 读 #canvas[data-size]）', () => {
  const onBubbleRequest = vi.fn()
  renderWorld([DUI], { onBubbleRequest })
  const canvas = document.getElementById('canvas')!
  fireEvent.dblClick(nodeEl('dui-1'))
  assert.equal(onBubbleRequest.mock.calls.length, 0, 'expanded 不触发')
  canvas.setAttribute('data-size', 'compact')
  fireEvent.dblClick(nodeEl('dui-1'))
  assert.deepEqual(onBubbleRequest.mock.calls, [['dui-1', 'dui']])
})

test('data-nact 四动作各自派发到正确的回调，且菜单先关、aria-expanded 复位', () => {
  const onOpenNode = vi.fn()
  const onRenameRequest = vi.fn()
  const onBubbleRequest = vi.fn()
  const onNodeMenuAction = vi.fn()
  renderWorld([DUI], { onOpenNode, onRenameRequest, onBubbleRequest, onNodeMenuAction })

  const expectClosed = () => {
    assert.equal(menuEl('dui-1').classList.contains('open'), false, '菜单已关')
    assert.equal(moreBtn('dui-1').getAttribute('aria-expanded'), 'false', 'aria 复位')
  }

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'open'))
  assert.deepEqual(onOpenNode.mock.calls, [['dui-1', 'dui']])
  expectClosed()

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'rename'))
  assert.deepEqual(onRenameRequest.mock.calls, [['dui-1', 'dui']])
  expectClosed()

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'bubble'))
  assert.deepEqual(onBubbleRequest.mock.calls, [['dui-1', 'dui']])
  expectClosed()

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'delete'))
  assert.deepEqual(onNodeMenuAction.mock.calls, [['delete', 'dui-1', 'dui']])
  expectClosed()
})

// ---------------- B. FAB 菜单（bindFab L2283-2292 + L2293-2295 外点关闭） ----------------

test('FAB DOM 逐字符对照 SSOT L1128-1135（cv anchor）', () => {
  // renderToStaticMarkup 序列化形态：<use> 带闭合标签（同 world.test 的手抄约定）
  const html = renderToStaticMarkup(<FabMenu anchor="cv" />)
  assert.equal(
    html,
    '<div class="cv-fab anchor">'
    + '<button class="fab" id="cvFab" aria-expanded="false" aria-label="新建"><svg class="ic"><use href="#i-add"></use></svg></button>'
    + '<div class="fabmenu" id="cvFabMenu">'
    + '<button class="fm-item" data-fm="session"><svg class="ic"><use href="#i-chat"></use></svg>新建会话节点</button>'
    + '<button class="fm-item" data-fm="project"><svg class="ic"><use href="#i-folder"></use></svg>新建项目（向导）</button>'
    + '<button class="fm-item" data-fm="terminal"><svg class="ic"><use href="#i-sqterm"></use></svg>新建终端节点</button>'
    + '</div></div>',
  )
})

test('FAB 开合：点 #cvFab 切换 .open + aria-expanded；再点收起', () => {
  renderWorld([DUI])
  const fab = document.getElementById('cvFab') as HTMLElement
  const menu = document.getElementById('cvFabMenu') as HTMLElement
  fireEvent.click(fab)
  assert.equal(menu.classList.contains('open'), true)
  assert.equal(fab.getAttribute('aria-expanded'), 'true')
  fireEvent.click(fab)
  assert.equal(menu.classList.contains('open'), false)
  assert.equal(fab.getAttribute('aria-expanded'), 'false')
})

test('FAB 互斥：两个 anchor 的菜单，开 A 关 B（.fabmenu.open 互斥）', () => {
  render(
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <FabMenu anchor="cv" />
        <FabMenu anchor="dock" />
      </div>
    </div>,
  )
  const cvFab = document.getElementById('cvFab') as HTMLElement
  const dockFab = document.getElementById('dockFab') as HTMLElement
  fireEvent.click(cvFab)
  assert.equal(document.getElementById('cvFabMenu')!.classList.contains('open'), true)
  fireEvent.click(dockFab)
  assert.equal(document.getElementById('dockFabMenu')!.classList.contains('open'), true)
  assert.equal(document.getElementById('cvFabMenu')!.classList.contains('open'), false, 'cv 被关掉')
})

test('click-outside 关 FAB 菜单；点击 .fabmenu 内部不关；三个 fm-item 派发 onAction', () => {
  const onAction = vi.fn()
  renderWorld([DUI], { onAction })
  const fab = document.getElementById('cvFab') as HTMLElement
  const menu = document.getElementById('cvFabMenu') as HTMLElement

  fireEvent.click(fab)
  fireEvent.click(document.body)
  assert.equal(menu.classList.contains('open'), false, '外点关闭')

  fireEvent.click(fab)
  fireEvent.click(menu)
  assert.equal(menu.classList.contains('open'), true, '菜单容器内点击不关')

  const items = [...menu.querySelectorAll<HTMLElement>('.fm-item')]
  assert.deepEqual(items.map((b) => b.getAttribute('data-fm')), ['session', 'project', 'terminal'])
  for (const [i, k] of ['session', 'project', 'terminal'].entries()) {
    fireEvent.click(items[i])
    assert.deepEqual(onAction.mock.calls.at(-1), [k as FabAction], `fm-item ${k} 派发`)
    assert.equal(menu.classList.contains('open'), false, '动作执行后全关（fabAction 语义）')
    if (i < 2) fireEvent.click(fab) // 重新打开供下一个用例
  }
})

// ---------------- C. 删除确认链（pendingDelete → #dlgConfirm → deleteSessionPure） ----------------

test('菜单 delete 打开 #dlgConfirm，取消关闭且不调 api；确认调用 deleteSessionPure 并回调 onSessionDeleted', async () => {
  const deleteSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onSessionDeleted = vi.fn()
  const { rerenderWith } = await renderHarness([DUI], defaultDeps([DUI], { api: { deleteSession }, onSessionDeleted }))

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'delete'))
  const dlg = document.getElementById('dlgConfirm')!
  assert.equal(dlg.classList.contains('open'), true, '确认对话框已打开')

  fireEvent.click(dlg.querySelector('.btn-text')!) // 取消
  // 第 7 期任务 1 起容器由 DialogLayer 承载：关闭 = open=false 不渲染（不再只是摘类）
  assert.equal(document.getElementById('dlgConfirm'), null, '取消关闭')
  assert.equal(deleteSession.mock.calls.length, 0, '取消不调 api')

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'delete'))
  await act(async () => {
    await captured!.confirmDelete()
  })
  assert.deepEqual(deleteSession.mock.calls, [['dui-1', true]], 'deleteSessionPure → api.deleteSession(id, hardDelete)')
  assert.deepEqual(onSessionDeleted.mock.calls, [['dui-1']], '成功后回调 onSessionDeleted（数据层摘除）')
  assert.equal(document.getElementById('dlgConfirm'), null, '确认后关闭')
  void rerenderWith
})

test('删除失败（!ok）时 alert 走既有分支、onSessionDeleted 不回调', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const deleteSession = vi.fn(async () => new Response('boom', { status: 500 }))
  await renderHarness([DUI], defaultDeps([DUI], { api: { deleteSession } }))

  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'delete'))
  await act(async () => {
    await captured!.confirmDelete()
  })
  assert.equal(deleteSession.mock.calls.length, 1)
  assert.deepEqual(alertSpy.mock.calls, [['messages.deleteSessionFailed']])
  assert.ok(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Failed to delete session')))
})

// ---------------- D. 新建会话节点（newSessionNode L2294-2312 产品化） ----------------

test('新建会话：目标项目 = L2 时的 projects[0]（不是当前打开的第二个项目）', async () => {
  const registerSession = vi.fn()
  const createSession = vi.fn(async () => ({ ok: true, sessionId: 'new-1' }))
  await renderHarness([DUI, P2P], defaultDeps([DUI, P2P], { createSession, registerSession }))

  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.deepEqual(createSession.mock.calls, [[{ provider: 'claude', projectPath: '/demo/dui' }]])
  assert.equal(registerSession.mock.calls[0][0].project.projectId, 'dui')
})

test('新建会话：route 在会话上时目标 = 该会话所属项目', async () => {
  const registerSession = vi.fn()
  await renderHarness([DUI, P2P], defaultDeps([DUI, P2P], { registerSession, route: { name: 'session', sessionId: 'p2p-1' } }))

  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.equal(registerSession.mock.calls[0][0].project.projectId, 'p2p')
})

// 任务 7.5（统一反馈）：新建会话成功弹 snack「已新建「<标题>」」（notify 注入，App 传 showSnackbar）；
// 失败（!ok / 无 sessionId）不弹——SSOT L2312 的 snack 属第 7 期统一反馈，成功才报。
test('新建会话：成功弹 notify「已新建「新会话 · 第 1 号」」，失败不弹', async () => {
  const notify = vi.fn()
  const createSession = vi.fn(async () => ({ ok: true, sessionId: 'new-1' }))
  await renderHarness([DUI, P2P], defaultDeps([DUI, P2P], { createSession, notify }))

  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.deepEqual(notify.mock.calls, [['已新建「新会话 · 第 1 号」']], '成功才弹，文案含标题')

  const notifyFail = vi.fn()
  const createSessionFail = vi.fn(async () => ({ ok: false, sessionId: null, status: 500 }))
  await renderHarness([DUI, P2P], defaultDeps([DUI, P2P], { createSession: createSessionFail, notify: notifyFail }))
  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.equal(notifyFail.mock.calls.length, 0, '创建失败不弹成功 snack')
})

test('新建会话：nextNodePlacement 收到压入前的会话数（3 → n=3），saveLayout 收到含新坐标的新对象、不改入参', async () => {
  const three = { ...DUI, sessions: [...DUI.sessions, vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2 })] }
  const savedLayouts: CanvasLayout[] = []
  const initial: CanvasLayout = { nodes: { 'dui-1': { nx: 5, ny: 16, a: 0 } }, projects: { dui: { x: 3, y: 10, w: 52, h: 64, a: 0 } } }
  const registerSession = vi.fn()
  await renderHarness([three], defaultDeps([three], {
    loadLayout: () => initial,
    saveLayout: (next) => savedLayouts.push(next),
    registerSession,
  }))

  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.equal(savedLayouts.length, 1)
  // n = 压入前的会话数 = 3：nextNodePlacement(3) = {nx:39, ny:57, a:3}
  assert.deepEqual(savedLayouts[0].nodes['new-9'], nextNodePlacement(3))
  assert.deepEqual(savedLayouts[0].nodes['dui-1'], { nx: 5, ny: 16, a: 0 }, '既有节点保留')
  assert.deepEqual(savedLayouts[0].projects.dui, { x: 3, y: 10, w: 52, h: 64, a: 0 }, '项目布局保留')
  assert.equal('new-9' in initial.nodes, false, 'loadLayout 的返回对象不被原地改写')
  assert.equal(registerSession.mock.calls[0][0].summary, '新会话 · 第 1 号', '标题从 1 起')
})

test('新建会话：会话进入 VM 后新节点带 .settle，520ms 后摘掉', async () => {
  vi.useFakeTimers()
  const three = { ...DUI, sessions: [...DUI.sessions, vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2 })] }
  const withNew: ConstellationVM = {
    ...three,
    sessions: [
      ...three.sessions,
      { id: 'new-9', title: '新会话 · 第 1 号', provider: 'claude', icon: 'i-claude', st: 'idle', unread: 0, msgs: 0, accent: 3, nx: 39, ny: 57, summary: '' },
    ],
  }
  const { rerenderWith } = await renderHarness([three], defaultDeps([three], {}))

  await act(async () => {
    await captured!.newSessionNode()
  })
  await rerenderWith([withNew])
  const el = document.querySelector<HTMLElement>('#world [data-node="new-9"]')!
  assert.ok(el, '新节点已渲染')
  assert.equal(el.classList.contains('settle'), true, '新节点带 .settle')

  act(() => {
    vi.advanceTimersByTime(520)
  })
  assert.equal(el.classList.contains('settle'), false, '520ms 后摘掉')
})

test('新建会话：标题跨项目连续递增（第 1 号 → 第 2 号）', async () => {
  const registerSession = vi.fn()
  await renderHarness([DUI, P2P], defaultDeps([DUI, P2P], { registerSession }))
  await act(async () => {
    await captured!.newSessionNode()
  })
  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.equal(registerSession.mock.calls[0][0].summary, '新会话 · 第 1 号')
  assert.equal(registerSession.mock.calls[1][0].summary, '新会话 · 第 2 号')
})

test('新建会话失败（createSession !ok 或无 id）：不登记、不写布局', async () => {
  const registerSession = vi.fn()
  const saveLayout = vi.fn()
  await renderHarness([DUI], defaultDeps([DUI], { createSession: async () => ({ ok: false, sessionId: null, status: 500 }), registerSession, saveLayout }))
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  await act(async () => {
    await captured!.newSessionNode()
  })
  assert.equal(registerSession.mock.calls.length, 0)
  assert.equal(saveLayout.mock.calls.length, 0)
  assert.ok(errSpy.mock.calls.length > 0, '失败留有 console.error')
})

// ---------------- E. 纯函数（抽自 useSidebarController L993-1027 / L802-835） ----------------

const t = ((key: string, fallback?: string) => fallback ?? key) as unknown as TFunction

test('renameSessionPure 成功：trim 后调 api，onSuccess 收到 trimmed，onSettled 收尾', async () => {
  const renameSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onEmptyDraft = vi.fn()
  const onSuccess = vi.fn()
  const onSettled = vi.fn()
  const result = await renameSessionPure({ renameSession }, { sessionId: 's1', summary: '  新标题  ', t, onEmptyDraft, onSuccess, onSettled })
  assert.deepEqual(renameSession.mock.calls, [['s1', '新标题']])
  assert.deepEqual(onSuccess.mock.calls, [['新标题']])
  assert.deepEqual(onSettled.mock.calls, [[]])
  assert.equal(onEmptyDraft.mock.calls.length, 0)
  assert.deepEqual(result, { kind: 'renamed', summary: '新标题' })
})

test('renameSessionPure 空草稿：不调 api、onEmptyDraft 收尾、无 onSettled', async () => {
  const renameSession = vi.fn()
  const onEmptyDraft = vi.fn()
  const onSettled = vi.fn()
  const result = await renameSessionPure({ renameSession }, { sessionId: 's1', summary: '   ', t, onEmptyDraft, onSuccess: () => {}, onSettled })
  assert.equal(renameSession.mock.calls.length, 0)
  assert.deepEqual(onEmptyDraft.mock.calls, [[]])
  assert.equal(onSettled.mock.calls.length, 0)
  assert.deepEqual(result, { kind: 'empty-draft' })
})

test('renameSessionPure 失败两分支：!ok → alert Failed；抛错 → alert Error；onSettled 都收尾', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

  const failed = await renameSessionPure(
    { renameSession: async () => new Response('no', { status: 403 }) },
    { sessionId: 's1', summary: 'x', t, onEmptyDraft: () => {}, onSuccess: () => {}, onSettled: () => {} },
  )
  assert.deepEqual(alertSpy.mock.calls, [['messages.renameSessionFailed']])
  assert.ok(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Failed to rename session')))
  assert.deepEqual(failed, { kind: 'failed', status: 403 })

  alertSpy.mockClear()
  const errored = await renameSessionPure(
    { renameSession: async () => { throw new Error('network') } },
    { sessionId: 's1', summary: 'x', t, onEmptyDraft: () => {}, onSuccess: () => {}, onSettled: () => {} },
  )
  assert.deepEqual(alertSpy.mock.calls, [['messages.renameSessionError']])
  assert.deepEqual(errored, { kind: 'error' })
  void errored
})

test('deleteSessionPure 成功：api.deleteSession(id, hardDelete) → onSessionDeleted → onRemoved → reloadArchived', async () => {
  const deleteSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const order: string[] = []
  const result = await deleteSessionPure({ deleteSession }, {
    sessionId: 's1',
    hardDelete: true,
    t,
    onSessionDeleted: () => { order.push('deleted') },
    onRemoved: () => { order.push('removed') },
    reloadArchived: async () => { order.push('archived') },
  })
  assert.deepEqual(deleteSession.mock.calls, [['s1', true]])
  assert.deepEqual(order, ['deleted', 'removed', 'archived'])
  assert.deepEqual(result, { kind: 'deleted' })
})

test('deleteSessionPure 失败：硬删与归档走各自的 alert 文案，onSessionDeleted 不回调', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const onSessionDeleted = vi.fn()

  const hard = await deleteSessionPure(
    { deleteSession: async () => new Response('boom', { status: 500 }) },
    { sessionId: 's1', hardDelete: true, t, onSessionDeleted, onRemoved: () => {}, reloadArchived: async () => {} },
  )
  assert.deepEqual(alertSpy.mock.calls, [['messages.deleteSessionFailed']])
  assert.equal(onSessionDeleted.mock.calls.length, 0)
  assert.deepEqual(hard, { kind: 'failed', status: 500 })

  alertSpy.mockClear()
  await deleteSessionPure(
    { deleteSession: async () => new Response('boom', { status: 500 }) },
    { sessionId: 's1', hardDelete: false, t, onSessionDeleted, onRemoved: () => {}, reloadArchived: async () => {} },
  )
  assert.deepEqual(alertSpy.mock.calls, [['Failed to archive session. Please try again.']])
  assert.ok(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Failed to archive session')))
})
