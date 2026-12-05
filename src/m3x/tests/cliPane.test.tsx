// src/m3x/tests/cliPane.test.tsx —— 第 6 期任务 2：CLI 会话面（C01 补稿状态 c01-cli）。
// 事实源 = design-X1-412-sup-01.html：
// - 演示模式 renderToStaticMarkup 与手抄 sup-01 L1773-1781 期望串逐字符相等（动画全在 CSS）；
// - 绕过权限段仅 provider === 'claude' 渲染（ShellHeader showBypassToggle 同款判定）；
// - 断开 / 重启回调可达（断开 = disconnectFromShell({suppressAutoConnect:true})；重启 = Shell.tsx:40
//   的两段式——isRestarting 摘链后由效果补 connectToShell({forceRestart:true})，直连调用会被
//   useShellConnection 的「已连接即 return」守卫吞掉）；
// - sup CLI 工具节点 / trailNodeCli / #pane-cli 三处追加的位置与门控语义；
// - setPane('cli')：#pane-cli.on 写出、dock 高亮不受影响（TOOL_PANE 无 cli，updateDock 无匹配）；
// - supState override='c01-cli' 如实设 data-sup；s22-sup.css 的 C01 放出规则在切片（display 语义）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'

import { Dock } from '@/m3x/shell/Dock'
import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import { ProjectLayer } from '@/m3x/shell/ProjectLayer'
import { useM3xNav, trailOf, type M3xRoute } from '@/m3x/shell/useM3xNav'
import { useSupState, type SupStateId } from '@/m3x/shell/supState'
import { CliSurface } from '@/m3x/tools/cli/CliSurface'
import { FIXED_TOOLS, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'
import type { Project, ProjectSession } from '@/shared/types'

// ---------------- 产品模式的注入桩（terminalPane.test 同款口径） ----------------

// getClaudeSettings（bypassPermissions 偏好种子，Shell.tsx:54 同款读法；叶子模块，见 CliSurface 引注）。
const { settingsMock } = vi.hoisted(() => ({ settingsMock: { skipPermissions: false } }))
vi.mock('@/modules/chat/utils/chatStorage', () => ({ getClaudeSettings: () => settingsMock }))

// readSelectedProvider（Shell.tsx:214 同款兜底：session.__provider 优先，回退全局选择）。
const { providerMock } = vi.hoisted(() => ({ providerMock: { provider: 'claude' as string } }))
vi.mock('@/shared/selectedProvider', () => ({ readSelectedProvider: () => providerMock.provider }))

// useShellRuntime：可配置状态的假实例，动作记进数组（断言调用与参数）。
const { runtimeMock, useShellRuntimeMock } = vi.hoisted(() => {
  const runtimeMock = {
    isConnected: false,
    isInitialized: true,
    isConnecting: false,
    isClaudeThemeOutdated: false,
    connectCalls: [] as Array<{ forceRestart?: boolean } | undefined>,
    disconnectCalls: [] as Array<{ suppressAutoConnect?: boolean } | undefined>,
  }
  const useShellRuntimeMock = vi.fn(() => ({
    terminalContainerRef: { current: null },
    terminalRef: { current: null },
    wsRef: { current: null },
    isConnected: runtimeMock.isConnected,
    isInitialized: runtimeMock.isInitialized,
    isConnecting: runtimeMock.isConnecting,
    isClaudeThemeOutdated: runtimeMock.isClaudeThemeOutdated,
    connectToShell: (options?: { forceRestart?: boolean }) => {
      runtimeMock.connectCalls.push(options)
    },
    disconnectFromShell: (options?: { suppressAutoConnect?: boolean }) => {
      runtimeMock.disconnectCalls.push(options)
    },
  }))
  return { runtimeMock, useShellRuntimeMock }
})
vi.mock('@/modules/shell/hooks/useShellRuntime', () => ({ useShellRuntime: useShellRuntimeMock }))

// ---------------- 演示 VM（与 sup-01 的 trail 名字同源：devanywhere-ui / 修复 Chat 流式 Markdown 抖动） ----------------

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
  x: 3,
  y: 10,
  w: 52,
  h: 64,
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

const session = (provider?: string) =>
  ({ id: 's1', title: '修复 Chat 流式 Markdown 抖动', __provider: provider }) as ProjectSession

const noop = () => {}

// ---------------- 演示模式：DOM 与 sup-01 期望串逐字符相等 ----------------

test('演示模式 DOM 与 sup-01 L1773-1781（.cliwrap 手抄）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(CliSurface, { demo: {} }))
  expect(
    html,
  ).toBe(
    '<div class="cliwrap">'
    + '<div class="cli-bar">'
    + '<span class="statuschip ok">已连接</span>'
    + '<span class="cli-name mono">claude · 修复 Chat 流式 Markdown 抖动</span>'
    + '<span class="cv-spacer"></span>'
    + '<button class="btn btn-outlined sm"><svg class="ic s16"><use href="#i-close"></use></svg>断开</button>'
    + '<button class="btn btn-outlined sm"><svg class="ic s16"><use href="#i-refresh"></use></svg>重启</button>'
    + '<span class="cli-bypass"><span class="cli-bl">绕过权限</span><button class="switch warn on" role="switch" aria-checked="true" aria-label="绕过权限"><span class="thumb"></span></button></span>'
    + '</div>'
    + '<div class="tmbody cli-body" aria-label="命令行输出">'
    + '<div class="tl"><span class="prompt">╭─</span> Claude Code <span class="dim">· devanywhere-ui</span> <span class="box">bypass permissions</span></div>'
    + '<div class="tl"> </div>'
    + '<div class="tl"><span class="k">›</span> 把 settled / pending 分段缓存做掉，先看 ChatMessagesPane</div>'
    + '<div class="tl">  <span class="m">●</span> Read\u00A0\u00A0<span class="dim">src/modules/chat/transcript/StreamingMarkdown.tsx</span></div>'
    + '<div class="tl">  <span class="m">●</span> Grep\u00A0\u00A0<span class="dim">splitStreamingMarkdown（12 个文件）</span></div>'
    + '<div class="tl">  <span class="b">Edit</span> <span class="dim">streamingMarkdown.ts</span> <span class="m">+34 −8</span></div>'
    + '<div class="tl"> </div>'
    + '<div class="tl"><span class="k">›</span> <span class="tcursor"></span></div>'
    + '</div>'
    + '</div>',
  )
})

// ---------------- 产品模式：绕过开关门控 / 断开 / 重启 / 偏好翻转 ----------------

test('绕过权限段仅 provider === "claude" 渲染（session.__provider 优先，回退全局选择）', () => {
  providerMock.provider = 'claude'
  render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
  expect(document.querySelector('.cli-bypass'), 'claude → 渲染整段 .cli-bypass').toBeTruthy()
  expect(
    document.querySelector('[role="switch"]')?.getAttribute('aria-checked'),
    '开关初值 = 偏好种子（getClaudeSettings().skipPermissions）',
  ).toBe(
    String(settingsMock.skipPermissions),
  )
  cleanup()

  render(<CliSurface session={session('zcode')} project={FAKE_PROJECT} />)
  expect(document.querySelector('.cli-bypass'), 'zcode → 不渲染').toBeNull()
  cleanup()

  // session 未带 __provider 时回退 readSelectedProvider（Shell.tsx:214 同款）
  render(<CliSurface session={session(undefined)} project={FAKE_PROJECT} />)
  expect(document.querySelector('.cli-bypass'), '全局选择 = claude → 渲染').toBeTruthy()
})

test('断开钮 → disconnectFromShell({ suppressAutoConnect: true })（Shell.tsx handleDisconnectShell 锚点）', () => {
  runtimeMock.isConnected = true
  runtimeMock.disconnectCalls = []
  render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
  const btn = [...document.querySelectorAll('.cli-bar button')].find((b) => b.textContent === '断开')!
  fireEvent.click(btn)
  expect(runtimeMock.disconnectCalls).toStrictEqual([{ suppressAutoConnect: true }])
})

test('重启钮 → 摘链后 connectToShell({ forceRestart: true })（Shell.tsx:40 两段式锚点）', async () => {
  vi.useFakeTimers()
  try {
    runtimeMock.isConnected = false
    runtimeMock.isInitialized = true
    runtimeMock.isConnecting = false
    runtimeMock.connectCalls = []
    render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
    const btn = [...document.querySelectorAll('.cli-bar button')].find((b) => b.textContent === '重启')!
    fireEvent.click(btn)
    // 200ms 重启档（Shell.tsx:17 SHELL_RESTART_DELAY_MS）走完、isRestarting 落下 → 效果补连
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    expect(runtimeMock.connectCalls).toStrictEqual([{ forceRestart: true }])
  } finally {
    vi.useRealTimers()
  }
})

test('绕过开关：偏好翻转（aria-checked）+ 连接中翻转触发重启（launch 期旗标语义）', async () => {
  vi.useFakeTimers()
  try {
    settingsMock.skipPermissions = true
    runtimeMock.isConnected = true
    runtimeMock.connectCalls = []
    render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
    const sw = document.querySelector('[role="switch"]') as HTMLElement
    expect(sw.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(sw)
    expect(sw.getAttribute('aria-checked'), '偏好翻转').toBe('false')
    // 真壳里 useShellRuntime 的 isRestarting 效果此刻已断链：模拟 isConnected 落假后补连
    runtimeMock.isConnected = false
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    expect(runtimeMock.connectCalls).toStrictEqual([{ forceRestart: true }])
  } finally {
    vi.useRealTimers()
    settingsMock.skipPermissions = false
  }
})

test('statuschip：已连接 = ok；重启中 = warn；断开 = off（SSOT 只画已连接，其余沿用 Shell 的 zh 文案）', () => {
  runtimeMock.isConnected = true
  const { container } = render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
  const chip = () => container.querySelector('.cli-bar .statuschip')!
  expect(chip().className).toBe('statuschip ok')
  expect(chip().textContent).toBe('已连接')

  runtimeMock.isConnected = false
  // 重启中：点重启即 isRestarting（内部状态）
  const btn = [...document.querySelectorAll('.cli-bar button')].find((b) => b.textContent === '重启')!
  fireEvent.click(btn)
  expect(chip().className).toBe('statuschip warn')
  expect(chip().textContent).toBe('重启中...')

  cleanup()
  runtimeMock.isConnected = false
  render(<CliSurface session={session('claude')} project={FAKE_PROJECT} />)
  expect(document.querySelector('.cli-bar .statuschip')!.className).toBe('statuschip off')
  expect(document.querySelector('.cli-bar .statuschip')!.textContent).toBe('已断开')
})

// ---------------- 三处追加：pane-cli / trailNodeCli / sup CLI 工具节点 ----------------

test('ImmersiveLayer：#pane-cli 紧跟 #pane-term（sup-01 L1764→1765 同序）；pane="cli" 时 .on', () => {
  render(<ImmersiveLayer pane="cli" projName="devanywhere-ui" nodeName="修复 Chat 流式 Markdown 抖动" supCli />)
  const term = document.getElementById('pane-term')!
  const cli = document.getElementById('pane-cli')!
  expect(term.nextElementSibling, '#pane-cli 位置 = #pane-term 之后、#pane-files 之前').toBe(cli)
  expect(cli.className).toBe('l0pane on')
  expect(document.getElementById('pane-files')!.previousElementSibling).toBe(cli)
  expect(document.getElementById('trailNodeCli')?.textContent, 'supCli → trailNodeCli 渲染').toBe('CLI')
  expect(document.getElementById('trailNodeCli')?.className).toBe('sup trail-cur')
  cleanup()

  render(<ImmersiveLayer pane="chat" projName="devanywhere-ui" nodeName="x" />)
  expect(document.getElementById('pane-cli')!.className, 'pane 非 cli → 无 .on').toBe('l0pane')
  expect(document.getElementById('trailNodeCli'), 'supCli 缺省 → trailNodeCli 不渲染（data-sup 缺席时 [data-sup] .sup 不生效，React 侧一并门控）').toBeNull()
})

test('sup CLI 工具节点：supCli 时渲染在 #l1Tools 末位（sup-01 L1501 原文）；缺省不渲染；click → onOpenTool("cli")', () => {
  const html = renderToStaticMarkup(
    <ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={noop} onOpenTool={noop} supCli />,
  )
  expect(html.includes(
      '<button class="tool-node sup" data-tool="cli" style="--na:var(--a3)" title="CLI">'
      + '<span class="ring"></span>'
      + '<span class="tn-ic"><svg class="ic"><use href="#i-terminal"></use></svg></span>'
      + '<span class="tn-t">CLI</span>'
      + '<span class="tn-s">agent 命令行 · 会话名 · 绕过开关</span></button>',
    ), '节点标记与 sup-01 L1501 原文一致（.sup 门控类 + --na:var(--a3) + 逐字文案）').toBeTruthy()
  expect(
    html.lastIndexOf('data-tool="cli"') > html.lastIndexOf('data-tool="stats"'),
    '#l1Tools 末位追加',
  ).toBeTruthy()
  const bare = renderToStaticMarkup(
    <ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={noop} onOpenTool={noop} />,
  )
  expect(bare.includes('data-tool="cli"'), '缺省不渲染（l1 既有对账不受影响）').toBe(false)

  const onOpenTool = vi.fn()
  render(<ProjectLayer project={DUI} tools={FIXED_TOOLS} onOpenNode={noop} onOpenTool={onOpenTool} supCli />)
  fireEvent.click(document.querySelector('[data-tool="cli"]')!)
  expect(onOpenTool.mock.calls).toStrictEqual([['cli']])
})

// ---------------- setPane('cli')：#pane-cli.on 写出；dock 高亮不受影响 ----------------

const PaneHarness = ({ projects }: { projects: ConstellationVM[] }) => {
  const nav = useM3xNav(projects)
  const sel = trailOf(projects, nav.route)
  return (
    <div id="canvas" data-level="0">
      <div id="l2"><div id="world" /></div>
      <div id="l1" />
      <ImmersiveLayer pane={nav.pane} projName={sel.trailProj} nodeName={sel.trailNode} supCli />
      <Dock onDock={() => {}} onFabAction={() => {}} />
      <button id="paneCliBtn" onClick={() => nav.setPane('cli')}>cli</button>
    </div>
  )
}

test('setPane("cli")：#pane-cli.on 写出；dock 五钮全灭（TOOL_PANE 无 cli，updateDock 无匹配）', async () => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <PaneHarness projects={VMS} />
      </MemoryRouter>,
    )
  })
  await act(async () => {
    fireEvent.click(document.getElementById('paneCliBtn')!)
  })
  expect(document.getElementById('pane-cli')!.classList.contains('on'), '#pane-cli.on（setPane 直写 + React 状态同值）').toBe(true)
  expect(document.querySelectorAll('#dock .dock-btn.on').length, 'dock 高亮不受影响').toBe(0)
})

// ---------------- supState：override='c01-cli' 如实设 data-sup ----------------

test('supState override：c01-cli 设 data-sup，缺省（条件不成立）摘除', () => {
  const route: M3xRoute = { name: 'canvas' }
  const Probe = ({ override }: { override?: SupStateId }) => {
    useSupState({ projects: VMS, route, pane: 'chat', override })
    return null
  }
  render(<><div id="canvas" /><Probe override="c01-cli" /></>)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c01-cli')
  cleanup()
  document.body.innerHTML = ''
  render(<><div id="canvas" /><Probe /></>)
  expect(
    document.getElementById('canvas')!.hasAttribute('data-sup'),
    'canvas 路由 + 项目非空 → 无补稿状态成立，属性摘除',
  ).toBe(
    false,
  )
})

// ---------------- s22-sup.css 的 C01 放出规则在切片（display 语义） ----------------

test('s22-sup.css：C01 的基线隐藏 + 四条放出规则在切片，类名与标记对得上', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s22-sup.css'), 'utf8')
  expect(css.includes('[data-sup] .sup{display:none}'), '补稿元素基线隐藏').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c01-cli"] #l1Tools .tool-node.sup{display:flex}'), 'L1 CLI 工具节点放出').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c01-cli"] #pane-cli.on{display:flex;animation:panein var(--sp-def-d) var(--sp-def) both}'), 'pane-cli 放出（panein）').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c01-cli"] #trailNode{display:none}'), 'trail 末段切换：原节点隐藏').toBeTruthy()
  expect(css.includes('#canvas[data-sup="c01-cli"] #trailNodeCli{display:inline-flex}'), 'trail 末段切换：CLI 显示').toBeTruthy()
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  runtimeMock.isConnected = false
  runtimeMock.isInitialized = true
  runtimeMock.isConnecting = false
  runtimeMock.connectCalls = []
  runtimeMock.disconnectCalls = []
  providerMock.provider = 'claude'
  settingsMock.skipPermissions = false
  vi.restoreAllMocks()
})
