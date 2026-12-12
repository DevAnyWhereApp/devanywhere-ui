// src/m3x/tests/cliPane.test.tsx —— 第 6 期任务 2：CLI 会话面（C01 补稿状态 c01-cli）；8b-4b 产品接线。
// 事实源 = design-X1-412-sup-01.html + C01 挂载方案 B 的裁定 2 原文（12-10 拍板第 2 条）：
// - 演示模式 renderToStaticMarkup 与手抄 sup-01 L1773-1781 期望串逐字符相等（动画全在 CSS）；
// - 产品模式（8b-4b 裁定①）：面开先列项目真实会话、不自动选会话（选中前 runtime 不挂、零连接）、
//   没有会话出空态；选中后进会话态——绕过权限段仅 provider === 'claude' 渲染（ShellHeader
//   showBypassToggle 同款判定）、断开 / 重启回调可达（断开 = disconnectFromShell({suppressAutoConnect:true})；
//   重启 = Shell.tsx:40 的两段式——isRestarting 摘链后由效果补 connectToShell({forceRestart:true})，
//   直连调用会被 useShellConnection 的「已连接即 return」守卫吞掉）；
// - snackbar CLI 面（8b-4b）：isClaudeThemeOutdated → showSnackbar（统一反馈唯一入口）+ console.info 兜底；
// - sup CLI 工具节点 / trailNodeCli / #pane-cli 三处追加的位置与门控语义；
// - openTool('cli')（8b-4b 裁定 2）：TOOL_PANE 有 cli，路由 /project/dui/cli、pane 落 cli；
//   setPane('cli')：#pane-cli.on 写出、dock 高亮不受影响（dock 无 cli 钮，updateDock 无匹配）；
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

// showSnackbar 桩（snackbar CLI 面：8b-4b 把主题过期提示接统一反馈；console.info 兜底保留）。
const { showSnackbarMock } = vi.hoisted(() => ({ showSnackbarMock: vi.fn() }))
vi.mock('@/m3x/overlays/feedback', () => ({ showSnackbar: showSnackbarMock }))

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

// 产品面的会话列表（8b-4b 裁定①：project.sessions 是面的数据源——旧数据层 Project 同形）。
const session = (provider?: string, id = 's1', title = '修复 Chat 流式 Markdown 抖动') =>
  ({ id, title, __provider: provider }) as ProjectSession
const PROJECT_WITH_SESSIONS = {
  ...FAKE_PROJECT,
  sessions: [session('claude'), session('zcode', 's2', 'zcode 会话')],
} as Project
const EMPTY_PROJECT = { ...FAKE_PROJECT, sessions: [] } as Project

/** 产品面进会话态的统一动作：在列表里点选第一个会话（裁定①「不替用户自动选会话」——面内点选）。 */
const pickFirstSession = () => fireEvent.click(document.querySelector('[data-clisess="s1"]')!)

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

// ---------------- 产品模式：会话列表态（裁定①）→ 会话态（断开 / 重启 / 绕过 / statuschip） ----------------

test('列表态：面开先列项目真实会话，不自动选会话（runtime 不挂、零连接），选中后才挂会话态', () => {
  render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
  // 列表态 DOM：无 cli-bar（会话态才画状态条）、两行会话（真实数据）+ 计数头
  expect(document.querySelector('.cli-bar'), '选中前不出会话态状态条').toBeNull()
  expect(document.querySelector('[aria-label="CLI 会话列表"]')).toBeTruthy()
  expect(document.querySelectorAll('[data-clisess]')).toHaveLength(2)
  expect(document.querySelector('[data-clisess="s1"]')?.textContent).toContain('修复 Chat 流式 Markdown 抖动')
  expect(document.querySelector('[data-clisess="s1"]')?.textContent).toContain('claude')
  expect(document.querySelector('[data-clisess="s2"]')?.textContent).toContain('zcode 会话')
  expect(runtimeMock.connectCalls, '选中前零连接（不替用户自动选会话）').toStrictEqual([])
  // 点选第一行 → 会话态：cli-bar 出现、真实会话名。autoConnect 的接线在真实 useShellRuntime
  // （jsdom 桩不承担——terminalPane.test 同款口径），选中即续上由 U03 reachability 钉在真链路上验证。
  pickFirstSession()
  expect(document.querySelector('.cli-bar')).toBeTruthy()
  expect(document.querySelector('.cli-name')?.textContent).toBe('claude · 修复 Chat 流式 Markdown 抖动')
})

test('空态：项目没有会话时显示空态卡（裁定①），不出列表也不出会话态', () => {
  render(<CliSurface project={EMPTY_PROJECT} />)
  expect(document.querySelector('.cli-bar')).toBeNull()
  expect(document.querySelectorAll('[data-clisess]')).toHaveLength(0)
  const empty = document.querySelector('.empty')
  expect(empty, '没有会话显示空态').toBeTruthy()
  expect(empty?.textContent).toContain('这个项目还没有会话')
  expect(runtimeMock.connectCalls).toStrictEqual([])
})

test('列表行缺数据如实显示「—」（裁定②：不显示假数据），zcode 会话行不走 i-claude 图标', () => {
  const sparse = { ...FAKE_PROJECT, sessions: [{ id: 's9' } as ProjectSession] } as Project
  render(<CliSurface project={sparse} />)
  const row = document.querySelector('[data-clisess="s9"]')!
  expect(row.textContent).toContain('—')
  expect(row.querySelector('use')?.getAttribute('href')).toBe('#i-chat')
})

test('绕过权限段仅 provider === "claude" 渲染（session.__provider 优先，回退全局选择）', () => {
  providerMock.provider = 'claude'
  render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
  pickFirstSession()
  expect(document.querySelector('.cli-bypass'), 'claude → 渲染整段 .cli-bypass').toBeTruthy()
  expect(
    document.querySelector('[role="switch"]')?.getAttribute('aria-checked'),
    '开关初值 = 偏好种子（getClaudeSettings().skipPermissions）',
  ).toBe(
    String(settingsMock.skipPermissions),
  )
  cleanup()

  render(<CliSurface project={{ ...FAKE_PROJECT, sessions: [session('zcode')] }} />)
  pickFirstSession()
  expect(document.querySelector('.cli-bypass'), 'zcode → 不渲染').toBeNull()
  cleanup()

  // session 未带 __provider 时回退 readSelectedProvider（Shell.tsx:214 同款）
  render(<CliSurface project={{ ...FAKE_PROJECT, sessions: [session(undefined)] }} />)
  pickFirstSession()
  expect(document.querySelector('.cli-bypass'), '全局选择 = claude → 渲染').toBeTruthy()
})

test('断开钮 → disconnectFromShell({ suppressAutoConnect: true })（Shell.tsx handleDisconnectShell 锚点）', () => {
  runtimeMock.isConnected = true
  runtimeMock.disconnectCalls = []
  render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
  pickFirstSession()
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
    render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
    pickFirstSession()
    runtimeMock.connectCalls = []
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
    render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
    pickFirstSession()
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
  const { container } = render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
  pickFirstSession()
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
  render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
  pickFirstSession()
  runtimeMock.isConnected = false
  expect(document.querySelector('.cli-bar .statuschip')!.className).toBe('statuschip off')
  expect(document.querySelector('.cli-bar .statuschip')!.textContent).toBe('已断开')
})

test('snackbar CLI 面：isClaudeThemeOutdated → showSnackbar（统一反馈唯一入口）+ console.info 兜底保留', () => {
  const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})
  try {
    runtimeMock.isClaudeThemeOutdated = true
    render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
    pickFirstSession()
    // isClaudeThemeOutdated 的 effect 以真值挂载即触发（state 初值在）——两个去向都要在
    expect(showSnackbarMock).toHaveBeenCalledWith('重启以将新主题应用到 Claude Code')
    expect(infoSpy).toHaveBeenCalledWith('重启以将新主题应用到 Claude Code')
    // 条件不成立不报（真实状态才显示——裁定②同向）
    showSnackbarMock.mockClear()
    infoSpy.mockClear()
    runtimeMock.isClaudeThemeOutdated = false
    render(<CliSurface project={PROJECT_WITH_SESSIONS} />)
    pickFirstSession()
    expect(showSnackbarMock).not.toHaveBeenCalled()
    expect(infoSpy).not.toHaveBeenCalled()
  } finally {
    infoSpy.mockRestore()
  }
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

// ---------------- openTool('cli') / setPane('cli')：#pane-cli.on；dock 高亮不受影响 ----------------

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
      <button id="openCliToolBtn" onClick={() => nav.openTool('cli', 'dui')}>open cli</button>
    </div>
  )
}

test('setPane("cli")：#pane-cli.on 写出；dock 五钮全灭（dock 无 cli 钮，updateDock 对 cli 无匹配）', async () => {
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

test('openTool("cli")：TOOL_PANE 有 cli（8b-4b 裁定 2）——路由 /project/dui/cli、pane 落 cli、dock 五钮全灭', async () => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <PaneHarness projects={VMS} />
      </MemoryRouter>,
    )
  })
  await act(async () => {
    fireEvent.click(document.getElementById('openCliToolBtn')!)
  })
  expect(document.getElementById('pane-cli')!.classList.contains('on'), '#pane-cli.on（openTool → TOOL_PANE.cli）').toBe(true)
  expect(document.querySelectorAll('#dock .dock-btn.on').length, 'dock 五钮不变（无 cli 钮）').toBe(0)
})

test('trailOf：tool/cli 路由的 trail 末段 = CLI（设计侧 #trailNodeCli 同标签；五工具仍走 toolDisplayName）', () => {
  expect(trailOf(VMS, { name: 'tool', projectId: 'dui', tool: 'cli' }))
    .toStrictEqual({ l1Name: 'devanywhere-ui', trailProj: 'devanywhere-ui', trailNode: 'CLI' })
  expect(trailOf(VMS, { name: 'tool', projectId: 'dui', tool: 'terminal' }).trailNode).toBe('Terminal')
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
  runtimeMock.isClaudeThemeOutdated = false
  runtimeMock.connectCalls = []
  runtimeMock.disconnectCalls = []
  providerMock.provider = 'claude'
  settingsMock.skipPermissions = false
  showSnackbarMock.mockClear()
  vi.restoreAllMocks()
})
