// src/m3x/tests/sessionMgmt.test.tsx —— 任务 8a（C18 会话管理前半）：
// 三个纯函数（archiveSessionPure / restoreSessionPure / toggleStarProjectPure，抽自
// useSidebarController 的 archiveSession :928 / restoreArchivedSession :1044 / toggleStarProject :645）
// 的成功/失败分支（假 api）；节点菜单「归档」派发（sup-01 c18-node-menu：菜单在「拖出为气泡」之后
// 多 data-nact="archive" 项，位于分隔线之上）；L1 的 sess-filters 四胶囊计数与过滤、归档卡
// （.big-node.archived + bn-restore）恢复调用；星座头 const-star / const-more 项目菜单（sup-01
// c18-l1：星座名后面多一颗星与一个 ⋯ 菜单——重命名项目 / 取消星标 / 归档项目）。
// 8b 追加（F 节）：归档项目失败出 snack（archiveProjectPure，批 8a 评审 P3-5）、「0 活动 + N 归档」
// 走常态列表的空态卡口径、404 卡「查看已归档」回调；⌘K 模式切换的组件用例在 palette.test.tsx。
import { act, fireEvent, render } from '@testing-library/react'
import { useEffect } from 'react'
import { expect, test, vi } from 'vitest'
import type { TFunction } from 'i18next'

import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, archiveProjectPure, useCanvasActions, type CanvasActionsDeps } from '@/m3x/shell/useCanvasActions'
import { ProjectLayer, type ArchivedSessionCardVM } from '@/m3x/shell/ProjectLayer'
import { Constellation } from '@/m3x/shell/Constellation'
import { EmptySessionMissing } from '@/m3x/shell/EmptyStates'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import {
  archiveSessionPure,
  deleteSessionPure,
  restoreSessionPure,
  toggleStarProjectPure,
} from '@/modules/sidebar/hooks/useSidebarController'
import { FIXED_TOOLS, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'

// ---------------- 演示 VM（与 SSOT PROJECTS[0] 同值，同 l1.test / nodeMenu.test 的形状） ----------------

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

// sup-01 c18-l1 的演示事实：3 个活动会话（run/idle/attn）+ 2 张归档卡（claude 14 条 --a2、zcode 6 条 --a4）
const DUI: ConstellationVM = {
  id: 'dui',
  name: 'devanywhere-ui',
  accent: 0,
  x: 3, y: 10, w: 52, h: 64,
  sessions: [
    vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', unread: 3, msgs: 42 }),
    vm({ id: 'dui-2', title: '升级 Vite 到 7.0', provider: 'claude', st: 'idle', msgs: 18, accent: 1 }),
    vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2 }),
  ],
}

const ARCHIVED: ReadonlyArray<ArchivedSessionCardVM> = [
  { id: 'arch-1', title: '调研：流式渲染的帧预算', provider: 'claude', icon: 'i-claude', msgs: 14, accent: 1 },
  { id: 'arch-2', title: '整理 CI 的缓存策略', provider: 'zcode', icon: 'i-zcode', msgs: 6, accent: 3 },
]

const noop = () => {}

const t = ((key: string, fallback?: string) => fallback ?? key) as unknown as TFunction

// ---------------- A. 三个纯函数（假 api） ----------------

test('archiveSessionPure 成功：api.deleteSession(id, false)，回调序 onSessionDeleted → onRemoved → reloadArchived', async () => {
  const deleteSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const order: string[] = []
  const result = await archiveSessionPure({ deleteSession }, {
    sessionId: 's1',
    t,
    onSessionDeleted: () => { order.push('deleted') },
    onRemoved: () => { order.push('removed') },
    reloadArchived: async () => { order.push('archived') },
  })
  expect(deleteSession.mock.calls, '归档走同一路由、hardDelete=false').toStrictEqual([['s1', false]])
  expect(order).toStrictEqual(['deleted', 'removed', 'archived'])
  expect(result).toStrictEqual({ kind: 'deleted' })
})

test('archiveSessionPure 失败/抛错两分支：归档专用 alert 文案，onSessionDeleted 不回调', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const onSessionDeleted = vi.fn()

  const failed = await archiveSessionPure(
    { deleteSession: async () => new Response('boom', { status: 500 }) },
    { sessionId: 's1', t, onSessionDeleted, onRemoved: () => {}, reloadArchived: async () => {} },
  )
  expect(alertSpy.mock.calls, '假 t 返回 fallback 文案（deleteSessionPure 的归档文案带 fallback）').toStrictEqual([['Failed to archive session. Please try again.']])
  expect(onSessionDeleted.mock.calls.length).toBe(0)
  expect(failed).toStrictEqual({ kind: 'failed', status: 500 })

  alertSpy.mockClear()
  const errored = await archiveSessionPure(
    { deleteSession: async () => { throw new Error('network') } },
    { sessionId: 's1', t, onSessionDeleted, onRemoved: () => {}, reloadArchived: async () => {} },
  )
  expect(alertSpy.mock.calls, '假 t 返回 fallback 文案').toStrictEqual([['Error archiving session. Please try again.']])
  expect(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Error archiving session'))).toBeTruthy()
  expect(errored).toStrictEqual({ kind: 'error' })
})

test('restoreSessionPure 成功：api.restoreSession(id) → onSuccess（onRefresh 与归档列表的 await 点）', async () => {
  const restoreSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onSuccess = vi.fn()
  const result = await restoreSessionPure({ restoreSession }, { sessionId: 's1', t, onSuccess })
  expect(restoreSession.mock.calls).toStrictEqual([['s1']])
  expect(onSuccess.mock.calls).toStrictEqual([[]])
  expect(result).toStrictEqual({ kind: 'restored' })
})

test('restoreSessionPure 失败/抛错两分支：restoreSessionFailed / restoreSessionError，onSuccess 不回调', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const onSuccess = vi.fn()

  const failed = await restoreSessionPure(
    { restoreSession: async () => new Response('boom', { status: 500 }) },
    { sessionId: 's1', t, onSuccess },
  )
  expect(alertSpy.mock.calls, '假 t 返回 fallback 文案').toStrictEqual([['Failed to restore session. Please try again.']])
  expect(onSuccess.mock.calls.length).toBe(0)
  expect(failed).toStrictEqual({ kind: 'failed', status: 500 })

  alertSpy.mockClear()
  const errored = await restoreSessionPure(
    { restoreSession: async () => { throw new Error('network') } },
    { sessionId: 's1', t, onSuccess },
  )
  expect(alertSpy.mock.calls, '假 t 返回 fallback 文案').toStrictEqual([['Error restoring session. Please try again.']])
  expect(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Error restoring session'))).toBeTruthy()
  expect(errored).toStrictEqual({ kind: 'error' })
})

test('toggleStarProjectPure 成功：先乐观翻转 (!previous)，服务端确认值经 onServerState 回写', async () => {
  const toggleProjectStar = vi.fn(async () => new Response('{"isStarred":true}', { status: 200 }))
  const onOptimisticToggle = vi.fn()
  const onServerState = vi.fn()
  const onRollback = vi.fn()
  const result = await toggleStarProjectPure({ toggleProjectStar }, {
    projectId: 'p1',
    t,
    previousStarState: false,
    isLatestSequence: () => true,
    onOptimisticToggle,
    onServerState,
    onRollback,
  })
  expect(toggleProjectStar.mock.calls).toStrictEqual([['p1']])
  expect(onOptimisticToggle.mock.calls, '乐观翻转 = !previous').toStrictEqual([[true]])
  expect(onServerState.mock.calls, '服务端 isStarred=true 回写').toStrictEqual([[true]])
  expect(onRollback.mock.calls.length).toBe(0)
  expect(result).toStrictEqual({ kind: 'toggled', isStarred: true })
})

test('toggleStarProjectPure 序号过期：不回写不回滚，结果 stale', async () => {
  const toggleProjectStar = vi.fn(async () => new Response('{"isStarred":true}', { status: 200 }))
  const onServerState = vi.fn()
  const onRollback = vi.fn()
  const result = await toggleStarProjectPure({ toggleProjectStar }, {
    projectId: 'p1',
    t,
    previousStarState: false,
    isLatestSequence: () => false,
    onOptimisticToggle: () => {},
    onServerState,
    onRollback,
  })
  expect(onServerState.mock.calls.length).toBe(0)
  expect(onRollback.mock.calls.length).toBe(0)
  expect(result).toStrictEqual({ kind: 'stale' })
})

test('toggleStarProjectPure 失败（!ok error payload 解出 message 后抛回 catch）：回滚到基线 + alert；过期则不回滚', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const onRollback = vi.fn()

  const failed = await toggleStarProjectPure(
    { toggleProjectStar: async () => new Response('{"error":{"message":"db down"}}', { status: 500 }) },
    { projectId: 'p1', t, previousStarState: true, isLatestSequence: () => true, onOptimisticToggle: () => {}, onServerState: () => {}, onRollback },
  )
  expect(onRollback.mock.calls, '回滚 = previousStarState').toStrictEqual([[]])
  expect(alertSpy.mock.calls).toStrictEqual([['messages.updateProjectError']])
  expect(errSpy.mock.calls.some((c) => String(c[0]).includes('[Sidebar] Failed to toggle project star'))).toBeTruthy()
  expect(failed).toStrictEqual({ kind: 'error' })

  onRollback.mockClear()
  alertSpy.mockClear()
  const stale = await toggleStarProjectPure(
    { toggleProjectStar: async () => new Response('{"error":"boom"}', { status: 500 }) },
    { projectId: 'p1', t, previousStarState: true, isLatestSequence: () => false, onOptimisticToggle: () => {}, onServerState: () => {}, onRollback },
  )
  expect(onRollback.mock.calls.length, '序号过期：catch 分支也不回滚').toBe(0)
  expect(alertSpy.mock.calls.length, '序号过期：不 alert').toBe(0)
  expect(stale).toStrictEqual({ kind: 'stale' })
})

// deleteSessionPure 既有行为回归锚（archiveSessionPure 的委托基座）：hardDelete=false 的文案走归档分支。
test('回归锚：deleteSessionPure hardDelete=false 的失败文案是归档专用（archiveSessionPure 同基座）', async () => {
  const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
  const result = await deleteSessionPure(
    { deleteSession: async () => new Response('boom', { status: 500 }) },
    { sessionId: 's1', hardDelete: false, t, onSessionDeleted: () => {}, onRemoved: () => {}, reloadArchived: async () => {} },
  )
  expect(alertSpy.mock.calls).toStrictEqual([['Failed to archive session. Please try again.']])
  expect(result).toStrictEqual({ kind: 'failed', status: 500 })
})

// ---------------- B. 节点菜单「归档」派发（sup-01 c18-node-menu） ----------------

const renderWorld = (vms: ConstellationVM[], callbacks: Record<string, ((...a: never[]) => void) | undefined> = {}) =>
  render(
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <World
          constellations={vms}
          onOpenNode={callbacks.onOpenNode as never}
          onNodeMenuAction={callbacks.onNodeMenuAction as never}
        />
      </div>
    </div>,
  )

const nodeEl = (id: string) => document.querySelector<HTMLElement>(`#world [data-node="${id}"]`)!
const moreBtn = (id: string) => nodeEl(id).querySelector<HTMLElement>('.node-more')!
const menuEl = (id: string) => nodeEl(id).querySelector<HTMLElement>('[data-nodemenu]')!
const actBtn = (id: string, nact: string) => menuEl(id).querySelector<HTMLElement>(`[data-nact="${nact}"]`)!

test('节点菜单五动作：archive 项在「拖出为气泡」之后、分隔线之上（sup-01 逐位）', () => {
  renderWorld([DUI])
  const items = [...menuEl('dui-1').querySelectorAll<HTMLElement>('[data-nact]')]
  expect(items.map((b) => b.getAttribute('data-nact'))).toStrictEqual(['open', 'rename', 'bubble', 'archive', 'delete'])
  const archive = actBtn('dui-1', 'archive')!
  if (!archive) throw new Error('菜单里没有 data-nact="archive" 项')
  expect(archive.querySelector('.mi-t')?.textContent).toBe('归档')
  expect(archive.querySelector('use')?.getAttribute('href')).toBe('#i-archive')
  // 分隔线在 archive 之后、delete 之前（归档非破坏性，不与删除为伍——sup-01 c18-node-menu 说明）
  const children = [...menuEl('dui-1').children]
  expect(children.indexOf(children.find((el) => el.classList.contains('menu-sep'))!)).toBeGreaterThan(children.indexOf(archive))
})

test('点「归档」：派发 onNodeMenuAction("archive", nodeId, projectId)，菜单先关、aria 复位', () => {
  const onNodeMenuAction = vi.fn()
  renderWorld([DUI], { onNodeMenuAction })
  fireEvent.click(moreBtn('dui-1'))
  fireEvent.click(actBtn('dui-1', 'archive'))
  expect(onNodeMenuAction.mock.calls).toStrictEqual([['archive', 'dui-1', 'dui']])
  expect(menuEl('dui-1').classList.contains('open')).toBe(false)
  expect(moreBtn('dui-1').getAttribute('aria-expanded')).toBe('false')
})

// ---------------- C. useCanvasActions：archive 派发 → archiveSessionPure ----------------

type Captured = ReturnType<typeof useCanvasActions>
let captured: Captured | null = null

const Harness = ({ vms, deps }: { vms: ConstellationVM[]; deps: Omit<CanvasActionsDeps, 'constellations'> }) => {
  const actions = useCanvasActions({ ...deps, constellations: vms })
  // oxlint react/globals 不许渲染期改外部变量，放 effect（act 会把它冲刷出来）
  useEffect(() => {
    captured = actions
  })
  return (
    <div id="canvas" data-size="expanded">
      <div id="l2">
        <World constellations={vms} onOpenNode={() => {}} onNodeMenuAction={actions.onNodeMenuAction} />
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

const DUI_PROJECT = { projectId: 'dui', displayName: 'devanywhere-ui', fullPath: '/demo/dui', sessions: [] }

const defaultDeps = (overrides: Partial<CanvasActionsDeps> = {}): Omit<CanvasActionsDeps, 'constellations'> => ({
  route: { name: 'canvas' },
  projects: [DUI_PROJECT],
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

test('useCanvasActions：菜单 archive → archiveSessionPure（api.deleteSession(id,false)）→ onSessionDeleted + reloadArchived', async () => {
  const deleteSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onSessionDeleted = vi.fn()
  const reloadArchived = vi.fn()
  render(<Harness vms={[DUI]} deps={defaultDeps({ api: { deleteSession }, onSessionDeleted, reloadArchived })} />)

  await act(async () => {
    captured!.onNodeMenuAction('archive', 'dui-1', 'dui')
  })
  expect(deleteSession.mock.calls, '归档 = 同一路由 hardDelete=false').toStrictEqual([['dui-1', false]])
  expect(onSessionDeleted.mock.calls, '成功后交数据层摘除（会话出 VM）').toStrictEqual([['dui-1']])
  expect(reloadArchived.mock.calls.length, '归档列表刷新（归档计数进筛选胶囊）').toBe(1)
  // 归档无确认对话框（非破坏性，与 delete 的 #dlgConfirm 链不同路）
  expect(document.getElementById('dlgConfirm')).toBeNull()
})

test('useCanvasActions：delete 仍走确认链（hardDelete=true）；archive 不进确认链', async () => {
  const deleteSession = vi.fn(async () => new Response('{}', { status: 200 }))
  const onSessionDeleted = vi.fn()
  render(<Harness vms={[DUI]} deps={defaultDeps({ api: { deleteSession }, onSessionDeleted })} />)

  await act(async () => {
    captured!.onNodeMenuAction('delete', 'dui-1', 'dui')
  })
  expect(captured!.confirmOpen, 'delete → 确认对话框开').toBe(true)
  await act(async () => {
    await captured!.confirmDelete()
  })
  expect(deleteSession.mock.calls).toStrictEqual([['dui-1', true]])
  expect(onSessionDeleted.mock.calls).toStrictEqual([['dui-1']])

  await act(async () => {
    captured!.onNodeMenuAction('archive', 'dui-2', 'dui')
  })
  expect(deleteSession.mock.calls.at(-1)).toStrictEqual(['dui-2', false])
})

// ---------------- D. L1 筛选胶囊与归档卡（sup-01 c18-l1） ----------------

const renderLayer = (props: Partial<Parameters<typeof ProjectLayer>[0]> = {}) =>
  render(
    <ProjectLayer
      project={DUI}
      tools={FIXED_TOOLS}
      onOpenNode={noop}
      onOpenTool={noop}
      {...props}
    />,
  )

const pills = () => [...document.querySelectorAll<HTMLElement>('.sess-filters .ppill')]
const bigNodes = () => [...document.querySelectorAll<HTMLElement>('[data-l1node]')]
const archivedCards = () => [...document.querySelectorAll<HTMLElement>('.big-node.archived')]

test('无归档会话：不渲染筛选条与归档卡（渲染规则——l1.project 结构不变的护栏）', () => {
  renderLayer()
  expect(document.querySelector('.sess-filters')).toBeNull()
  expect(archivedCards().length).toBe(0)
  expect(bigNodes().length).toBe(3)
})

test('有归档会话：sess-filters 四胶囊（role=tablist）带 .cnt 计数，默认「全部」on', () => {
  renderLayer({ archivedSessions: ARCHIVED })
  const filters = document.querySelector('.sess-filters')!
  if (!filters) throw new Error('sess-filters 未渲染')
  expect(filters.getAttribute('role')).toBe('tablist')
  expect(filters.getAttribute('aria-label')).toBe('会话筛选')
  expect(filters.classList.contains('sup')).toBe(true)
  expect(pills().map((p) => p.getAttribute('aria-selected'))).toStrictEqual(['true', 'false', 'false', 'false'])
  expect(pills().map((p) => p.querySelector('.cnt')?.textContent)).toStrictEqual(['3', '1', '1', '2'])
  expect(pills()[1].querySelector('.dot-ok'), '运行中胶囊带 dot-ok').toBeTruthy()
  expect(pills()[0].classList.contains('on')).toBe(true)
})

test('归档卡：.big-node.archived（无 data-l1node）跟在活动会话之后，bn-restore 带「恢复」', () => {
  renderLayer({ archivedSessions: ARCHIVED })
  expect(bigNodes().length).toBe(3)
  expect(archivedCards().length).toBe(2)
  const first = archivedCards()[0]
  expect(first.getAttribute('title')).toBe('调研：流式渲染的帧预算')
  expect(first.querySelector('.bn-t')?.textContent).toBe('调研：流式渲染的帧预算')
  expect(first.querySelector('.node-msgs')?.textContent).toBe('14 条')
  expect(first.querySelector('.statuschip')?.textContent).toBe('已归档')
  expect(first.querySelector('.bn-restore')?.textContent).toContain('恢复')
  // 归档卡在全部活动卡之后（DOM 顺序）
  const sess = document.getElementById('l1Sess')!
  const kids = [...sess.children]
  expect(kids.indexOf(archivedCards()[0])).toBeGreaterThan(kids.indexOf(bigNodes()[2]))
})

test('筛选胶囊过滤：点「运行中」只剩 run 卡；点「已归档」只剩归档卡；aria-selected / .on 跟随', () => {
  renderLayer({ archivedSessions: ARCHIVED })
  const [all, run, attn, archived] = pills()

  fireEvent.click(run)
  expect(bigNodes().map((b) => b.getAttribute('data-l1node'))).toStrictEqual(['dui-1'])
  expect(archivedCards().length, '运行中视图不显示归档卡').toBe(0)
  expect(run.getAttribute('aria-selected')).toBe('true')
  expect(run.classList.contains('on')).toBe(true)
  expect(all.getAttribute('aria-selected')).toBe('false')

  fireEvent.click(attn)
  expect(bigNodes().map((b) => b.getAttribute('data-l1node'))).toStrictEqual(['dui-3'])

  fireEvent.click(archived)
  expect(bigNodes().length, '已归档视图没有活动卡').toBe(0)
  expect(archivedCards().length).toBe(2)

  fireEvent.click(all)
  expect(bigNodes().length).toBe(3)
  expect(archivedCards().length).toBe(2)
})

test('归档卡「恢复」：bn-restore → onRestoreSession(sessionId)，卡片本体不触发 onOpenNode', () => {
  const onRestoreSession = vi.fn()
  renderLayer({ archivedSessions: ARCHIVED, onRestoreSession })
  const restore = archivedCards()[0].querySelector<HTMLElement>('.bn-restore')!
  if (!restore) throw new Error('归档卡没有 bn-restore')
  fireEvent.click(restore)
  expect(onRestoreSession.mock.calls).toStrictEqual([['arch-1']])
})

// ---------------- E. 星座头 const-star / const-more 项目菜单（sup-01 c18-l1） ----------------

const renderConstellation = (props: Partial<Parameters<typeof Constellation>[0]> = {}) =>
  render(<Constellation vm={DUI} {...props} />)

const constStar = () => document.querySelector<HTMLElement>('.const-head .const-star')!
const constMore = () => document.querySelector<HTMLElement>('.const-head .const-more')!
const constMenu = () => document.querySelector<HTMLElement>('.const-head [data-constmenu]')!

test('星座头两元素：const-star（aria-pressed 按 starred）+ const-menu-anchor（const-more + data-constmenu）', () => {
  renderConstellation({ starred: true })
  expect(constStar()).toBeTruthy()
  expect(constStar().getAttribute('aria-pressed')).toBe('true')
  expect(constStar().getAttribute('data-starred')).toBe('')
  expect(constStar().getAttribute('title')).toBe('星标项目')
  expect(constMore().getAttribute('aria-label')).toBe('项目菜单')
  expect(constMenu().getAttribute('data-constmenu')).toBe('')
  // DOM 位置：const-label → const-star → const-menu-anchor → const-halo
  const kids = [...document.querySelector('.const-head')!.children]
  expect(kids.indexOf(constStar())).toBe(1)
  expect(kids.indexOf(constMore().parentElement!)).toBe(2)
})

test('unstarred：const-star 无 data-starred、aria-pressed=false；菜单星标项文案为「星标项目」', () => {
  renderConstellation({})
  expect(constStar().getAttribute('aria-pressed')).toBe('false')
  expect(constStar().getAttribute('data-starred')).toBeNull()
  const items = [...constMenu().querySelectorAll<HTMLElement>('.mi .mi-t')]
  expect(items.map((s) => s.textContent)).toStrictEqual(['重命名项目', '星标项目', '归档项目'])
})

test('项目菜单三项派发：星标按钮与菜单项 → onToggleProjectStar；重命名 → onRenameProject；归档项目 → onArchiveProject', () => {
  const onToggleProjectStar = vi.fn()
  const onRenameProject = vi.fn()
  const onArchiveProject = vi.fn()
  renderConstellation({ starred: true, onToggleProjectStar, onRenameProject, onArchiveProject })

  fireEvent.click(constStar())
  expect(onToggleProjectStar.mock.calls).toStrictEqual([['dui']])

  fireEvent.click(constMore())
  expect(constMenu().classList.contains('open'), '点 const-more 开菜单').toBe(true)
  expect(constMore().getAttribute('aria-expanded')).toBe('true')

  const items = [...constMenu().querySelectorAll<HTMLElement>('.mi')]
  fireEvent.click(items[0])
  expect(onRenameProject.mock.calls).toStrictEqual([['dui']])
  expect(constMenu().classList.contains('open'), '动作后菜单关闭').toBe(false)

  fireEvent.click(constMore())
  fireEvent.click([...constMenu().querySelectorAll<HTMLElement>('.mi')][1])
  expect(onToggleProjectStar.mock.calls.at(-1)).toStrictEqual(['dui'])

  fireEvent.click(constMore())
  fireEvent.click([...constMenu().querySelectorAll<HTMLElement>('.mi')][2])
  expect(onArchiveProject.mock.calls).toStrictEqual([['dui']])
})

// ---------------- F. 任务 8b：归档项目失败出 snack（批 8a 评审 P3-5）+ 空态卡口径 + 404 卡回调 ----------------

test('archiveProjectPure 成功：api.deleteProject(id,false) → onArchived（数据层摘除），不出 snack', async () => {
  const deleteProject = vi.fn(async () => new Response('{}', { status: 200 }))
  const notify = vi.fn()
  const onArchived = vi.fn()
  const result = await archiveProjectPure({ deleteProject }, { projectId: 'dui', notify, onArchived })
  expect(deleteProject.mock.calls, '软删 = 归档（restoreProject 可逆）').toStrictEqual([['dui', false]])
  expect(onArchived.mock.calls, '成功回调不带参（数据层摘除按闭包里的 projectId）').toStrictEqual([[]])
  expect(notify.mock.calls.length).toBe(0)
  expect(result).toStrictEqual({ kind: 'archived' })
})

test('archiveProjectPure 失败/抛错两分支：notify 文案「归档项目失败，请稍后重试」，onArchived 不回调', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const notify = vi.fn()
  const onArchived = vi.fn()

  const failed = await archiveProjectPure(
    { deleteProject: async () => new Response('boom', { status: 500 }) },
    { projectId: 'dui', notify, onArchived },
  )
  expect(notify.mock.calls, '失败出统一反馈 snack（P3-5）').toStrictEqual([['归档项目失败，请稍后重试']])
  expect(onArchived.mock.calls.length).toBe(0)
  expect(failed).toStrictEqual({ kind: 'failed', status: 500 })

  notify.mockClear()
  const errored = await archiveProjectPure(
    { deleteProject: async () => { throw new Error('network') } },
    { projectId: 'dui', notify, onArchived },
  )
  expect(notify.mock.calls).toStrictEqual([['归档项目失败，请稍后重试']])
  expect(errored).toStrictEqual({ kind: 'error' })
  errSpy.mockRestore()
})

test('任务 8b 预裁口径：0 活动 + N 归档的项目走常态列表——筛选条与归档卡照常、空态卡不渲染', () => {
  render(<ProjectLayer
    project={{ ...DUI, sessions: [] }}
    tools={FIXED_TOOLS}
    onOpenNode={noop}
    onOpenTool={noop}
    archivedSessions={ARCHIVED}
    onRestoreSession={noop}
  />)
  // 常态列表：筛选条在（全部 0 / 运行中 0 / 需注意 0 / 已归档 2）、归档卡两张、无活动卡
  expect(document.querySelector('.sess-filters')).not.toBeNull()
  expect(pills().map((p) => p.querySelector('.cnt')?.textContent)).toStrictEqual(['0', '0', '0', '2'])
  expect(archivedCards().length).toBe(2)
  expect(bigNodes().length).toBe(0)
  // 空态卡只在活动与归档都为 0 时出现（c24-l1 的成立条件带归档计数，见 supStateFor）
  expect(document.querySelector('.sup-empty-sess')).toBeNull()
})

test('0 活动 + 0 归档：空态卡照旧（c24-l1 语义不变）', () => {
  render(<ProjectLayer
    project={{ ...DUI, sessions: [] }}
    tools={FIXED_TOOLS}
    onOpenNode={noop}
    onOpenTool={noop}
  />)
  expect(document.querySelector('.sup-empty-sess')).not.toBeNull()
  expect(document.querySelector('.sess-filters')).toBeNull()
})

test('404 卡「查看已归档」：onViewArchived 派发（→ App 的 ⌘K 已归档模式）', () => {
  const onViewArchived = vi.fn()
  render(<EmptySessionMissing onBackToCanvas={noop} onViewArchived={onViewArchived} />)
  const btn = [...document.querySelectorAll<HTMLElement>('.sup-empty-chat .e-acts .btn')]
    .find((b) => b.textContent?.includes('查看已归档'))
  if (!btn) throw new Error('404 卡没有「查看已归档」按钮')
  fireEvent.click(btn)
  expect(onViewArchived.mock.calls.length).toBe(1)
})
