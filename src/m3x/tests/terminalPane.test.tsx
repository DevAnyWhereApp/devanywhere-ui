// src/m3x/tests/terminalPane.test.tsx —— 第 6 期任务 1：Terminal v2 表面（TerminalSurface）与终端接线。
// DOM = SSOT design-X1-refine-412.html tmRender（L2592-2653）的 React 化：
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L2598-2609 期望串逐字符相等（动画全在 CSS，DOM 串无需去动画）；
// - 标签三态 / .tx stopPropagation / picker 只影响新标签 / 空态 / 重开环定格在演示态上断言；
// - 产品模式（重开环 rAF 公式、到期清理 recentlyClosed）经注入的假 runtime 驱动（terminalPanel.test 同款口径）；
// - 接线（Ctrl+Shift+` / Ctrl+Shift+F / Esc ⑤ 经状态关闭 / canvas FAB terminal）用与 App.tsx 同构的
//   harness（keyboard.test 的 Harness 先例）走真实导航引擎与 installKeyboard。
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import React, { useEffect, useRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { Dock } from '@/m3x/shell/Dock'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { installKeyboard, type KeyboardHandlers } from '@/m3x/shell/keyboard'
import { useM3xNav, trailOf } from '@/m3x/shell/useM3xNav'
import { useCanvasActions } from '@/m3x/shell/useCanvasActions'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import { terminalCommands } from '@/m3x/tools/terminal/terminalCommands'
import { TerminalSurface, type DemoTab } from '@/m3x/tools/terminal/TerminalSurface'
import type { Project } from '@/shared/types'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'

// ---------------- 产品模式的注入桩（terminalPanel.test 同款口径） ----------------

// @xterm/addon-search：假 addon 记录实例，搜索条行为不依赖真 xterm。
const { FakeSearchAddon } = vi.hoisted(() => {
  class FakeSearchAddon {
    findNext = vi.fn()
    findPrevious = vi.fn()
    clearDecorations = vi.fn()
    dispose = vi.fn()
    onDidChangeResults() {
      return { dispose: () => {} }
    }
  }
  return { FakeSearchAddon }
})
vi.mock('@xterm/addon-search', () => ({ SearchAddon: FakeSearchAddon }))

// @/modules/shell/hooks/useShellRuntime：每个 interactiveTag 一份假实例（引用跨渲染稳定）。
const { runtimeByTag, useShellRuntimeMock } = vi.hoisted(() => {
  const runtimeByTag = new Map<string, {
    wsRef: { current: { readyState: number; send: ReturnType<typeof vi.fn> } }
  }>()
  const useShellRuntimeMock = vi.fn((options: Record<string, unknown>) => {
    const tag = String(options.interactiveTag)
    let instance = runtimeByTag.get(tag)
    if (!instance) {
      instance = {
        wsRef: { current: { readyState: 1, send: vi.fn() } },
      }
      runtimeByTag.set(tag, instance)
    }
    return {
      terminalContainerRef: { current: null },
      terminalRef: { current: { loadAddon: vi.fn(), focus: vi.fn() } },
      wsRef: instance.wsRef,
      isConnected: true,
      isInitialized: true,
      isConnecting: false,
      isClaudeThemeOutdated: false,
      connectToShell: vi.fn(),
      disconnectFromShell: vi.fn(),
    }
  })
  return { runtimeByTag, useShellRuntimeMock }
})
vi.mock('@/modules/shell/hooks/useShellRuntime', () => ({ useShellRuntime: useShellRuntimeMock }))

// @/shared/api：shells 探测是产品模式唯一的取数（演示模式不发请求，见对应用例）。
vi.mock('@/shared/api', () => ({
  api: {
    shells: {
      list: async () =>
        new Response(JSON.stringify({ shells: [{ path: '/bin/zsh', name: 'zsh' }] }), { status: 200 }),
    },
  },
  readApiJson: async (response: Response) => await response.json(),
}))

const flushDiscovery = async () => {
  await act(async () => {})
  await act(async () => {})
}

// ---------------- 演示模式：DOM 与 SSOT 期望串逐字符相等 ----------------

test('演示模式 DOM 与 tmRender（SSOT L2598-2609 手抄）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(TerminalSurface, { demo: {} }))
  expect(
    html,
  ).toBe(
    '<div class="termwrap" id="tmRoot">'
    + '<div class="tmtabs" role="tablist" aria-label="终端子标签">'
    + '<button class="tmtab connected on" role="tab" aria-selected="true" data-tid="1">'
    + '<span class="tdot"></span><span>zsh</span>'
    + '<span class="tx" data-close="1" role="button" aria-label="关闭标签"><svg class="ic s14"><use href="#i-close"></use></svg></span></button>'
    + '<button class="tmtab connecting" role="tab" aria-selected="false" data-tid="2">'
    + '<span class="tdot"></span><span>bash</span>'
    + '<span class="tx" data-close="2" role="button" aria-label="关闭标签"><svg class="ic s14"><use href="#i-close"></use></svg></span></button>'
    + '<button class="tmadd" id="tmAdd" title="新建终端标签（Ctrl+Shift+`）" aria-label="新建终端标签"><svg class="ic s18"><use href="#i-add"></use></svg></button>'
    + '<span class="tmpicker">新标签 Shell <select class="m3-select" id="tmPicker" aria-label="新标签 Shell"><option>zsh</option><option>bash</option><option>fish</option></select></span>'
    + '</div>'
    + '<div class="tmbody" id="tmBody">'
    + '<div class="tl"><span class="prompt">❯</span> echo zsh</div>'
    + '<div class="tl dim">zsh · PTY 已连接 · xterm WebGL 渲染</div>'
    + '<div class="tl"> </div>'
    + '<div class="tl"><span class="prompt">❯</span> <span class="tcursor"></span></div>'
    + '<div class="reopen-bar" id="reopenBar"><svg class="reopen-ring" viewBox="0 0 26 26"><circle class="rg-bg" cx="13" cy="13" r="11"></circle><circle class="rg-fg" id="rgFg" cx="13" cy="13" r="11"></circle></svg><span id="reopenTxt">重新打开</span></div>'
    + '<div class="tm-search" id="tmSearch"><svg class="ic s16" style="color:var(--on-surface-var)"><use href="#i-search"></use></svg><input id="tmSearchInput" placeholder="在终端中查找…" aria-label="查找"/><span class="tm-count" id="tmCount">0/0</span><button class="icon-btn small" id="tmPrev" aria-label="上一个"><svg class="ic s16"><use href="#i-up"></use></svg></button><button class="icon-btn small" id="tmNext" aria-label="下一个"><svg class="ic s16"><use href="#i-down"></use></svg></button><button class="icon-btn small" id="tmSearchClose" aria-label="关闭查找"><svg class="ic s16"><use href="#i-close"></use></svg></button></div>'
    + '</div>'
    + '</div>',
  )
})

// ---------------- 演示模式：标签三态 / 关闭 / picker / 空态 / 重开环定格 ----------------

const DEMO_TABS: DemoTab[] = [
  { id: 1, name: 'zsh', st: 'connected' },
  { id: 2, name: 'bash', st: 'connecting' },
  { id: 3, name: 'fish', st: 'disconnected' },
]

test('标签三态 class 与 aria-selected（connected/connecting/disconnected × on）', () => {
  render(<TerminalSurface demo={{ tabs: DEMO_TABS }} />)
  const tab = (tid: string) => document.querySelector(`[data-tid="${tid}"]`)!
  expect(tab('1').classList.contains('connected')).toBe(true)
  expect(tab('1').classList.contains('on'), '活动标签带 .on').toBe(true)
  expect(tab('1').getAttribute('aria-selected')).toBe('true')
  expect(tab('2').classList.contains('connecting')).toBe(true)
  expect(tab('2').getAttribute('aria-selected')).toBe('false')
  expect(tab('3').classList.contains('disconnected')).toBe(true)
  expect(tab('3').getAttribute('aria-selected')).toBe('false')
})

test('.tx 关闭：stopPropagation——标签被关且不触发点击激活', () => {
  render(<TerminalSurface demo={{ tabs: DEMO_TABS }} />)
  fireEvent.click(document.querySelector('[data-close="2"]')!)
  expect(document.querySelector('[data-tid="2"]'), 'bash 标签被关').toBeNull()
  expect(document.querySelector('[data-tid="1"]')!.classList.contains('on'), '激活不变（未落到标签 click）').toBe(true)
})

test('标签点击切换活动（role=tab 的 aria-selected 跟随）', () => {
  render(<TerminalSurface demo={{ tabs: DEMO_TABS }} />)
  fireEvent.click(document.querySelector('[data-tid="3"]')!)
  expect(document.querySelector('[data-tid="3"]')!.classList.contains('on')).toBe(true)
  expect(document.querySelector('[data-tid="1"]')!.getAttribute('aria-selected')).toBe('false')
})

test('tmadd 新建：新标签用 picker 当前值命名并激活（SSOT newTmTab）', () => {
  render(<TerminalSurface demo={{ tabs: DEMO_TABS }} />)
  fireEvent.click(document.getElementById('tmAdd')!)
  const added = document.querySelector('[data-tid="4"]')!
  expect(added.classList.contains('on')).toBe(true)
  expect(added.textContent!).toMatch(/zsh/)
})

test('picker 变更只改「新标签 Shell」语义——运行中的标签不动，下一个新标签用它（SSOT L2617）', () => {
  const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
  render(<TerminalSurface demo={{ tabs: DEMO_TABS }} />)
  fireEvent.change(document.getElementById('tmPicker')!, { target: { value: 'fish' } })
  expect(document.querySelector('[data-tid="1"]')!.textContent!, '运行中的标签不动').toBe('zsh')
  fireEvent.click(document.getElementById('tmAdd')!)
  expect(document.querySelector('[data-tid="4"]')!.textContent!, '新标签用 picker 值').toMatch(/fish/)
  expect(infoSpy.mock.calls.some((call) => String(call[0]).includes('仅影响以后新建的 tab')), 'SSOT snack 文案走 console.info').toBeTruthy()
  infoSpy.mockRestore()
})

test('空态渲染 #tmEmptyNew，点击新建标签回到标签态（SSOT L2598）', () => {
  render(<TerminalSurface demo={{ empty: true }} />)
  const emptyNew = document.getElementById('tmEmptyNew')
  expect(emptyNew, '空态带新建标签按钮').toBeTruthy()
  expect(document.querySelector('.tm-empty'), '空态容器 .tm-empty').toBeTruthy()
  fireEvent.click(emptyNew!)
  expect(document.getElementById('tmAdd'), '新建后回到标签态（tmadd 出现）').toBeTruthy()
})

test('演示重开环：默认标签摘除、文案/offset 定格、不启动 rAF（App 侧同值为 interact no-op）', () => {
  const rafSpy = vi.fn()
  const origRaf = window.requestAnimationFrame
  window.requestAnimationFrame = rafSpy as unknown as typeof window.requestAnimationFrame
  try {
    render(<TerminalSurface demo={{ reopen: { name: 'zsh', offset: 0, secs: 8 } }} />)
    expect(document.getElementById('reopenBar')!.classList.contains('show'), 'reopen-bar.show').toBeTruthy()
    expect(document.getElementById('rgFg')!.style.strokeDashoffset, 'offset=0（C*(1-left), left=1）').toBe('0')
    expect(document.getElementById('reopenTxt')!.textContent).toBe('重新打开 zsh（8s）')
    expect(document.querySelector('[data-tid="1"]'), '被关的 zsh 从标签条摘除').toBeNull()
    expect(document.querySelector('[data-tid="2"]')!.classList.contains('on'), '活动落到 bash').toBe(true)
    expect(rafSpy.mock.calls.length, '演示模式不启动 rAF（Review Focus 2）').toBe(0)
    expect(document.querySelector('.tm-search') && !document.getElementById('tmSearch')!.classList.contains('show'), '搜索条在 DOM 但不 show').toBeTruthy()
  } finally {
    window.requestAnimationFrame = origRaf
  }
})

test('演示搜索条：searchOpen → .tm-search.show（其余态不 show）', () => {
  render(<TerminalSurface demo={{ searchOpen: true }} />)
  expect(document.getElementById('tmSearch')!.classList.contains('show')).toBe(true)
  cleanup()
  render(<TerminalSurface demo={{}} />)
  expect(document.getElementById('tmSearch')!.classList.contains('show')).toBe(false)
})

// ---------------- 产品模式：重开环 rAF 公式与到期清理 ----------------

// 手动 rAF：requestAnimationFrame 只登记，测试里按时间戳逐帧冲洗（子计划「fake rAF」口径）。
let rafQueue: Map<number, (ts: number) => void>
let rafSeq: number
const flushFrame = (ts: number) => {
  for (const [id, cb] of [...rafQueue]) {
    rafQueue.delete(id)
    cb(ts)
  }
}

beforeEach(() => {
  rafQueue = new Map()
  rafSeq = 0
  vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
    rafSeq += 1
    rafQueue.set(rafSeq, cb)
    return rafSeq
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    rafQueue.delete(id)
  })
  runtimeByTag.clear()
})

const mountProduct = async () => {
  const view = render(<TerminalSurface />)
  await flushDiscovery()
  return view
}

test('产品模式空起步 → #tmEmptyNew；重开环 rAF 文案/offset 公式（SSOT startRing）', async () => {
  await mountProduct()
  expect(document.getElementById('tmEmptyNew'), '无标签时空态（SSOT 空态为规范零标签渲染）').toBeTruthy()
  fireEvent.click(document.getElementById('tmEmptyNew')!)
  expect(document.querySelectorAll('.tmtab').length).toBe(1)
  fireEvent.click(document.querySelector('[data-close]')!)
  expect(document.getElementById('reopenBar')!.classList.contains('show'), '关闭后重开条 show').toBeTruthy()
  const t0 = performance.now()
  // 1s 处：left=0.875 → offset=69.1*(1-0.875)=8.6375；文案 ceil(0.875*8)=7s。
  // effect 的 t0 取在关闭提交时刻，与这里的基准差微秒级——公式用容差断言。容差 1px（CP5 议程④
  // 【12-06 预裁】：环周长约 69px / 8s，1px ≈ 116ms 的调度余量；0.01px 把「effect 的 t0 与断言
  // 基准只差微秒级」这个环境假设写进了测试，负载窗口一翻滚就红。单跑 18/18 说明公式没问题）。
  flushFrame(t0 + 1000)
  const offset = parseFloat(document.getElementById('rgFg')!.style.strokeDashoffset)
  expect(Math.abs(offset - 69.1 * (1 - 0.875)) < 1, `offset=${offset} 应≈8.6375（C*(1-left)，±1px）`).toBeTruthy()
  expect(document.getElementById('reopenTxt')!.textContent).toBe('重新打开 zsh（7s）')
})

test('重开环到期：清 recentlyClosed（重开条消失 + PTY close 帧发出；零标签回到空态）', async () => {
  vi.useFakeTimers()
  try {
    await mountProduct()
    fireEvent.click(document.getElementById('tmEmptyNew')!)
    fireEvent.click(document.querySelector('[data-close]')!)
    const ws = [...runtimeByTag.values()][0]!.wsRef.current
    expect(document.querySelectorAll('.tmtab').length, '标签条里已摘除').toBe(0)
    expect(document.getElementById('reopenBar'), '重开窗口内重开条在').toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    // 零标签 + 无 recentlyClosed → SSOT 的 tm-empty 分支（原型缺口：tm-empty 分支没有画重开条，
    // 产品在关闭最后一个标签后保留重开条，到期随 recentlyClosed 清理一起收口）。
    expect(document.getElementById('reopenBar'), '到期重开条收口').toBeNull()
    expect(document.querySelector('.tm-empty'), '回到空态').toBeTruthy()
    const closeFrames = ws.send.mock.calls.map((call) => String(call[0])).filter((s) => s.includes('"type":"close"'))
    expect(closeFrames.length, 'PTY 终止帧照 TerminalPanel 既有语义发出').toBe(1)
  } finally {
    vi.useRealTimers()
  }
})

test('重开条点击在窗口期内复活标签（recentlyClosed/reopenTab 语义）', async () => {
  await mountProduct()
  fireEvent.click(document.getElementById('tmEmptyNew')!)
  fireEvent.click(document.querySelector('[data-close]')!)
  fireEvent.click(document.getElementById('reopenBar')!)
  expect(document.querySelectorAll('.tmtab').length, '标签回到标签条').toBe(1)
  expect(document.getElementById('reopenBar')!.classList.contains('show'), '重开条收起').toBe(false)
})

// ---------------- 接线 harness：与 App.tsx 同构的最小壳（keyboard.test 的 Harness 先例） ----------------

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
  sessions: [vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run' })],
}
const VMS = [DUI]
const FAKE_PROJECT = {
  projectId: 'dui',
  name: 'devanywhere-ui',
  displayName: 'devanywhere-ui',
  path: '/tmp/dui',
  fullPath: '/tmp/dui',
} as Project

let kbUninstall: (() => void) | null = null

// App.tsx 的三连（SSOT L2862：openTool('term');setPane('term');newTmTab()）——kbRef 与 FAB 分支共用。
const WiringHarness = ({ projects }: { projects: ConstellationVM[] }) => {
  const nav = useM3xNav(projects)
  const sel = trailOf(projects, nav.route)
  const openTerminal = () => {
    nav.openTool('term')
    nav.setPane('term')
    terminalCommands.newTab()
  }
  const canvas = useCanvasActions({
    constellations: projects,
    route: nav.route,
    projects: [FAKE_PROJECT],
    api: { deleteSession: async () => new Response('{}', { status: 200 }) },
    createSession: async () => ({ ok: true, sessionId: 'demo-x' }),
    registerSession: () => {},
    onSessionDeleted: () => {},
    loadLayout: () => ({ nodes: {}, projects: {} }),
    saveLayout: () => {},
    notify: () => {},
    openTerminal,
  })
  const kbRef = useRef<KeyboardHandlers>({
    onPalette: () => {},
    onTermNew: () => {},
    onTermSearch: () => {},
    onTermSearchClose: () => {},
    toCanvas: () => {},
    backToL1: () => {},
    onDialogClose: () => {},
    onPaletteClose: () => {},
    onScrLoginEsc: () => {},
  })
  useEffect(() => {
    kbRef.current = {
      onPalette: () => {},
      onTermNew: openTerminal,
      onTermSearch: () => terminalCommands.openSearch(),
      onTermSearchClose: () => terminalCommands.closeSearch(),
      toCanvas: nav.toCanvas,
      backToL1: nav.trailTo1,
      onDialogClose: () => canvas.cancelDelete(),
      onPaletteClose: () => {},
      onScrLoginEsc: () => {},
    }
  })
  useEffect(() => {
    const uninstall = installKeyboard({
      onPalette: () => kbRef.current.onPalette(),
      onTermNew: () => kbRef.current.onTermNew(),
      onTermSearch: () => kbRef.current.onTermSearch(),
      onTermSearchClose: () => kbRef.current.onTermSearchClose(),
      toCanvas: (opts) => kbRef.current.toCanvas(opts),
      backToL1: () => kbRef.current.backToL1(),
      onDialogClose: () => kbRef.current.onDialogClose(),
      onPaletteClose: () => kbRef.current.onPaletteClose(),
      onScrLoginEsc: () => kbRef.current.onScrLoginEsc(),
    })
    kbUninstall = uninstall
    return () => {
      uninstall()
      kbUninstall = null
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div id="canvas" data-level="2">
      <div id="l2"><div id="world" /></div>
      <div id="l1" />
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} />
      <ToolPanes route={nav.route} pane={nav.pane} projects={projects} legacyProjects={[FAKE_PROJECT]} />
      {/* Compact 浮动 dock：接线与产品入口同款（App.tsx onDock），dock 冒烟断言用 */}
      <Dock
        onDock={(k) => {
          if (k === 'canvas') {
            nav.toCanvas({ instant: false })
            return
          }
          nav.openTool(k)
          nav.setPane(k)
        }}
        onFabAction={() => {}}
      />
      {/* canvas FAB 的测试入口：真实走 useCanvasActions.onFabAction('terminal') 的分支 */}
      <button id="cvFabTest" onClick={() => canvas.onFabAction('terminal')}>fab</button>
    </div>
  )
}

const pressKey = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })

const mountWiring = async () => {
  await act(async () => {
    render(<MemoryRouter initialEntries={['/']}><WiringHarness projects={VMS} /></MemoryRouter>)
  })
  await flushDiscovery()
}

const press = async (init: KeyboardEventInit) => {
  await act(async () => {
    document.dispatchEvent(pressKey(init))
  })
}

test('接线：Ctrl+Shift+` → pane-term.on + 新标签出现（SSOT L2862 三连）', async () => {
  await mountWiring()
  expect(document.getElementById('pane-term')!.classList.contains('on'), '前置：终端 pane 未开').toBe(false)
  await press({ key: '`', code: 'Backquote', ctrlKey: true, shiftKey: true })
  expect(document.getElementById('pane-term')!.classList.contains('on'), 'pane-term.on').toBe(true)
  expect(document.querySelectorAll('#pane-term .tmtab').length, '新标签出现').toBe(1)
})

test('接线：Ctrl+Shift+F（pane-term.on）→ 搜索条出现', async () => {
  await mountWiring()
  await press({ key: '`', code: 'Backquote', ctrlKey: true, shiftKey: true })
  await press({ key: 'F', ctrlKey: true, shiftKey: true })
  expect(document.getElementById('tmSearch')!.classList.contains('show'), '搜索条 .show').toBe(true)
})

test('接线：Esc → 搜索条经状态关闭；重渲染不复活（be3c7d3 场景）', async () => {
  await mountWiring()
  await press({ key: '`', code: 'Backquote', ctrlKey: true, shiftKey: true })
  await press({ key: 'F', ctrlKey: true, shiftKey: true })
  expect(document.getElementById('tmSearch')!.classList.contains('show')).toBe(true)
  await press({ key: 'Escape' })
  expect(document.getElementById('tmSearch')!.classList.contains('show'), 'Esc 关闭').toBe(false)
  // 触发重渲染（真实壳里 WS 对账/导航都会重渲染）：状态已关，不复活
  await act(async () => {
    render(<MemoryRouter initialEntries={['/']}><WiringHarness projects={VMS} /></MemoryRouter>)
  })
  expect(document.getElementById('tmSearch')!.classList.contains('show'), '重渲染后不复活').toBe(false)
})

test('接线：canvas FAB terminal 与 Ctrl+Shift+` 同款（useCanvasActions 分支 → 三连）', async () => {
  await mountWiring()
  await act(async () => {
    fireEvent.click(document.getElementById('cvFabTest')!)
  })
  expect(document.getElementById('pane-term')!.classList.contains('on')).toBe(true)
  expect(document.querySelectorAll('#pane-term .tmtab').length).toBe(1)
})

test('接线：dock 五钮 term 点击 → pane-term.on 且 pane 有内容（任务 1 冒烟断言，接线不改）', async () => {
  await mountWiring()
  expect(document.getElementById('tmRoot'), '前置：终端 pane 空容器').toBeNull()
  await act(async () => {
    fireEvent.click(document.querySelector('[data-dock="term"]')!)
  })
  expect(document.getElementById('pane-term')!.classList.contains('on')).toBe(true)
  expect(document.getElementById('tmRoot'), 'pane 有了内容（#tmRoot 挂出）').toBeTruthy()
})

test('命令总线：表面未挂载时 newTab 排队，挂载后消费（canvas 上按快捷键的时序）', async () => {
  // 表面不在 DOM：newTab 进队列
  terminalCommands.newTab()
  await mountProduct()
  expect(document.querySelectorAll('.tmtab').length, '挂载即消费排队的 newTab').toBe(1)
})

// ---------------- 清理 ----------------

afterEach(() => {
  kbUninstall?.()
  kbUninstall = null
  cleanup()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
