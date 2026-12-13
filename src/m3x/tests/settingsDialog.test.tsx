// src/m3x/tests/settingsDialog.test.tsx —— 第 7 期任务 2：设置 8 分区（SSOT L1567–1672 的
// #dlgSettingsLayer 展示层）与分区 id ↔ SettingsMainTab 映射常量。逻辑绑旧 hooks（useSettingsController
// 与各 tab hooks 原样），展示层按 SSOT 行词汇转录；固定装置走 demo 数据路径（不发网络请求）。
import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import '@/modules/i18n'

import { M3xThemeProvider } from '@/m3x/context/M3xThemeProvider'
import { FeedbackHost } from '@/m3x/overlays/feedback'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
import { MAIN_TAB_TO_SECTION, SECTION_TO_MAIN_TAB, SETTINGS_SECTION_IDS } from '@/m3x/settings/sections'
import { useSavesFlash } from '@/m3x/settings/savesFlash'
import { writeUserPreference } from '@/shared/userSettings'
import type { SettingsMainTab } from '@/shared/types'

const noop = () => {}

// ---------------- 分区 id ↔ SettingsMainTab 映射常量（计划 Produces 第 2 条） ----------------

const ALL_TABS: SettingsMainTab[] = [
  'agents', 'appearance', 'git', 'api', 'notifications', 'security', 'remoteAccess', 'about',
]

test('映射表两侧集合相等：8 个分区 id ↔ SettingsMainTab 的 8 值（不重不漏 + 双射）', () => {
  expect(
    [...SETTINGS_SECTION_IDS],
    '分区 id 集 = SSOT set-nav 的八个 data-sec（顺序 = SSOT L1571–1578）',
  ).toStrictEqual(
    ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security', 'about'],
  )
  expect(Object.keys(SECTION_TO_MAIN_TAB).sort(), '映射表的键集 = 分区 id 集').toStrictEqual(
    [...SETTINGS_SECTION_IDS].sort(),
  )
  expect(
    Object.values(SECTION_TO_MAIN_TAB).sort(),
    '映射表的值集 = SettingsMainTab 的 8 值（types.ts:1301）',
  ).toStrictEqual(
    [...ALL_TABS].sort(),
  )
  for (const sec of SETTINGS_SECTION_IDS) {
    expect(MAIN_TAB_TO_SECTION[SECTION_TO_MAIN_TAB[sec]], `${sec} ↔ ${SECTION_TO_MAIN_TAB[sec]} 双射`).toBe(sec)
  }
  // 计划点名的三处异名映射
  expect(SECTION_TO_MAIN_TAB.appear).toBe('appearance')
  expect(SECTION_TO_MAIN_TAB.notif).toBe('notifications')
  expect(SECTION_TO_MAIN_TAB.remote).toBe('remoteAccess')
})

// ---------------- 固定装置路径（demo 数据）：DOM 契约对照 SSOT L1567–1672 ----------------

const renderDemo = (section?: 'agents' | 'appear' | 'git' | 'api' | 'notif' | 'remote' | 'security' | 'about', theme?: 'spring' | 'sky' | 'lime' | 'lilac') =>
  render(<SettingsDialog open demo={{ section, theme }} onClose={noop} />)

test('demo 路径 DOM 契约：.dialog-layer.open > .dlg.wide[role=dialog][aria-modal][aria-label=设置]，set-nav 八个 data-sec', () => {
  renderDemo()
  const layer = document.getElementById('dlgSettingsLayer')!
  expect(layer.className).toBe('dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  expect(dlg.className).toBe('dlg wide')
  expect(dlg.getAttribute('role')).toBe('dialog')
  expect(dlg.getAttribute('aria-modal')).toBe('true')
  expect(dlg.getAttribute('aria-label')).toBe('设置')

  const nav = document.getElementById('setNav')!
  expect(nav.getAttribute('aria-label')).toBe('设置分区')
  const items = [...nav.querySelectorAll('button.ni')]
  expect(items.length).toBe(8)
  expect(items.map((b) => b.getAttribute('data-sec'))).toStrictEqual(
    ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security', 'about'],
  )
  expect(items[0].className, '初始节 = agents（SSOT L1571 静态 .on）').toBe('ni on')
  for (const b of items.slice(1)) expect(b.className).toBe('ni')
  expect(items.map((b) => b.textContent), 'SEC_T 标题字典（SSOT L2730）逐字').toStrictEqual(
    ['智能体', '外观', 'Git', 'GitHub 令牌', '通知', '远程访问', '安全', '关于'],
  )
})

test('set-head：#setTitle 语义的 h2、.saves（无 show）、data-dlg-close 关闭钮', () => {
  const onClose = vi.fn()
  render(<SettingsDialog open demo={{ section: 'agents' }} onClose={onClose} />)
  expect(document.getElementById('setTitle')!.textContent).toBe('智能体')
  const saves = document.getElementById('setSaves')!
  expect(saves.className, '初始无 .show（两侧静态一致）').toBe('saves')
  expect(saves.textContent).toBe('设置已自动保存')
  const closeBtn = document.querySelector('#dlgSettingsLayer [data-dlg-close].icon-btn')!
  expect(closeBtn.getAttribute('aria-label')).toBe('关闭设置')

  fireEvent.click(closeBtn)
  expect(onClose.mock.calls.length, '关闭钮经 DialogLayer 委托走 onClose（状态关闭）').toBe(1)
})

test('set-body：八个 data-pane 全在 DOM，缺省只显示 agents（其余 display:none，SSOT 静态同构）', () => {
  renderDemo()
  const panes = [...document.querySelectorAll('#setBody [data-pane]')]
  expect(panes.length).toBe(8)
  const displayOf = (id: string) =>
    document.querySelector(`#setBody [data-pane="${id}"]`)!.getAttribute('style') ?? ''
  expect(displayOf('agents'), '活动节不带 style（SSOT L1583 同构）').toBe('')
  for (const id of ['appear', 'git', 'api', 'notif', 'remote', 'security', 'about']) {
    expect(displayOf(id), `${id} 隐藏（SSOT 静态 style="display:none"）`).toBe('display: none;')
  }
})

test('nav 切换：整块切换（.on 迁移 + pane 显隐 + #setTitle 换 SEC_T 标题）', () => {
  renderDemo()
  const click = (sec: string) =>
    fireEvent.click(document.querySelector(`#setNav .ni[data-sec="${sec}"]`)!)

  click('appear')
  expect(document.getElementById('setTitle')!.textContent).toBe('外观')
  expect(document.querySelector('#setNav .ni[data-sec="appear"]')!.className).toBe('ni on')
  expect(document.querySelector('#setNav .ni[data-sec="agents"]')!.className).toBe('ni')
  expect(
    document.querySelector('#setBody [data-pane="appear"]')!.getAttribute('style'),
    '经切换激活的 pane 写内联 display:block（SSOT L2734 点按语义，评审 P1-1）',
  ).toBe(
    'display: block;',
  )
  expect(document.querySelector('#setBody [data-pane="agents"]')!.getAttribute('style')).toBe('display: none;')

  click('security')
  expect(document.getElementById('setTitle')!.textContent).toBe('安全')
  click('about')
  expect(document.getElementById('setTitle')!.textContent).toBe('关于')
})

test('pane 内联样式逐字对齐 SSOT L2734 运行时 DOM：静态初始态无 style、点回初始节也重写、fixture 预置节 = 已切换态', () => {
  const displayOf = (id: string) =>
    document.querySelector(`#setBody [data-pane="${id}"]`)!.getAttribute('style') ?? ''

  // 静态初始态（ov.settings.agents 的 designSetup 只 openSettings）：活动节无 style（SSOT L1583 同构）
  const a = renderDemo()
  expect(displayOf('agents')).toBe('')
  a.unmount()

  // 点回初始节：L2734 的点按处理器对全部 pane 无条件重写 style——agents 同样带 display:block
  renderDemo()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="appear"]')!)
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  expect(displayOf('agents'), '点按处理器无条件重写（SSOT L2734 forEach 全量写）').toBe('display: block;')
  expect(displayOf('appear')).toBe('display: none;')
  cleanup()

  // 固定装置预置节（demo.section 非 agents）= designSetup 已点过 nav 的已切换态（states.ts Step 5 原文）
  renderDemo('about')
  expect(displayOf('about')).toBe('display: block;')
  for (const id of ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security']) {
    expect(displayOf(id)).toBe('display: none;')
  }
})

test('provPills 切换：点按迁移 .on，dot-ok（认证标记）不随选中走（SSOT L2736–2737）', () => {
  renderDemo()
  const pill = (prov: string) => document.querySelector(`#provPills .ppill[data-prov="${prov}"]`)!
  expect(pill('claude').className, '缺省选中 claude（SSOT L1585 静态 .on）').toBe('ppill on')
  expect(pill('claude').querySelector('.dot-ok'), 'claude 带 dot-ok（已认证）').toBeTruthy()

  fireEvent.click(pill('zcode'))
  expect(pill('zcode').className, '.on 迁移到被点的 pill').toBe('ppill on')
  expect(pill('claude').className, '原 pill 失去 .on').toBe('ppill')
  expect(pill('claude').querySelector('.dot-ok'), 'dot-ok 是认证状态的内在标记，不随选中迁移').toBeTruthy()
  expect(pill('zcode').querySelector('.dot-ok'), '未认证 pill 无 dot-ok（demo 数据 = SSOT 静态）').toBeNull()
})

test('provSub 子页签切换：.on 迁移 + 对应 data-subpane 显隐（SSOT L2740–2742）', () => {
  renderDemo()
  const subBtn = (sub: string) => document.querySelector(`#provSub [data-sub="${sub}"]`)!
  const displayOf = (sub: string) =>
    document.querySelector(`[data-subpane="${sub}"]`)!.getAttribute('style') ?? ''

  expect(subBtn('account').className, '缺省账户子页签（SSOT L1592 静态 .on）').toBe('on')
  expect(displayOf('account')).toBe('')
  for (const hidden of ['perm', 'mcp', 'skills']) {
    expect(displayOf(hidden), `${hidden} 子页签缺省隐藏`).toBe('display: none;')
  }

  fireEvent.click(subBtn('mcp'))
  expect(subBtn('mcp').className, '.on 迁移到 MCP').toBe('on')
  expect(subBtn('account').className, '账户子页签按钮失去 .on').toBe('')
  expect(displayOf('mcp'), 'mcp 子页签显示').toBe('')
  expect(displayOf('account'), 'account 子页签隐藏').toBe('display: none;')
})

test('demo 主题卡：theme=sky 时 data-theme-pick="sky" 的卡带 .on（对应 m3x setTheme 语义）', () => {
  renderDemo('appear', 'sky')
  expect(document.querySelector('.theme-card[data-theme-pick="sky"]')!.className).toBe('theme-card on')
  expect(document.querySelector('.theme-card[data-theme-pick="spring"]')!.className).toBe('theme-card')
})

test('demo 演示数据与 SSOT 字面量同值（PAT 尾号 6f2a 等）', () => {
  renderDemo('api')
  expect(document.querySelector('#setBody [data-pane="api"]')!.textContent!.includes('PAT ·••• 6f2a')).toBeTruthy()
  expect(document.querySelector('#setBody [data-pane="api"]')!.textContent!.includes('repo · workflow · 2027-01-01 到期')).toBeTruthy()
})

test('Esc：DialogLayer 的 capture 先拦并走 onClose 恰一次（keyboard 链收不到）', () => {
  const onClose = vi.fn()
  render(<SettingsDialog open demo={{ section: 'agents' }} onClose={onClose} />)
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.dispatchEvent(e)
  expect(e.defaultPrevented).toBe(false)
  expect(onClose.mock.calls.length).toBe(1)
})

test('open=false：不渲染（DialogLayer 同款；产品路径挂进 M3xThemeProvider 后同样不渲染）', () => {
  render(
    <M3xThemeProvider>
      <SettingsDialog open={false} onClose={noop} />
    </M3xThemeProvider>,
  )
  expect(document.getElementById('dlgSettingsLayer')).toBeNull()
})

test('demo 路径同样尊重 open prop：open=false 不渲染（API 语义与产品路径一致，评审 P3-②）', () => {
  render(<SettingsDialog open={false} demo={{ section: 'agents' }} onClose={noop} />)
  expect(document.getElementById('dlgSettingsLayer')).toBeNull()
})

// ---------------- .saves 的 show 映射（flashSave L2745 语义：点亮 → 1600ms 退场） ----------------

test('useSavesFlash：saveStatus 点亮 .show，1600ms 后退场；再次保存（经控制器的 null→值转移）重新点亮', () => {
  vi.useFakeTimers()
  try {
    const { result, rerender } = renderHook((s: 'success' | 'error' | null) => useSavesFlash(s), {
      initialProps: null as 'success' | 'error' | null,
    })
    expect(result.current).toBe(false)
    rerender('success')
    expect(result.current).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1600)
    })
    expect(result.current, '1600ms 退场（flashSave L2745）').toBe(false)
    // 控制器每次保存先 setSaveStatus(null)（saveSettings 首行）再置回 success——
    // 「再次保存重新点亮」走的就是 null→值 这个转移。
    rerender(null)
    rerender('success')
    expect(result.current, '再次保存重新点亮（clearTimeout 旧计时）').toBe(true)
    rerender(null)
    expect(result.current, 'saveStatus 清空即熄灭').toBe(false)
    rerender('error')
    expect(result.current, 'error 不点亮「设置已自动保存」（旧壳 success-only：Settings.tsx:132 同判据，评审 P3-①）').toBe(false)
    rerender(null)
    rerender('success')
    expect(result.current, 'error 之后正常保存仍点亮').toBe(true)
  } finally {
    vi.useRealTimers()
  }
})

// ---------------- 产品路径（逻辑绑旧 hooks）：模块 mock + 绑定冒烟 ----------------

const okJson = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

const defaultsNotificationPreferences = {
  channels: { inApp: true, webPush: false, desktop: false, sound: true },
  events: { actionRequired: true, stop: true, error: true },
}

vi.mock('@/shared/api', () => {
  const updateSecurity = vi.fn((next: boolean) => Promise.resolve(okJson({ success: true, authRequired: next })))
  const createCredential = vi.fn(() => Promise.resolve(okJson({ success: true })))
  const deleteCredential = vi.fn(() => Promise.resolve(okJson({ success: true })))
  const saveMcpServer = vi.fn(() => Promise.resolve(okJson({ success: true, data: { server: {} } })))
  const modelSourcesList = vi.fn(() =>
    Promise.resolve(okJson({ data: { sources: [{ id: 1, label: 'relay-a', anthropicBaseUrl: 'https://relay.example/v1', openaiBaseUrl: null }] } })))
  const unbindDevice = vi.fn(() => Promise.resolve(okJson({ ok: true })))
  return {
    readApiJson: async (response: Response) => {
      const body = await response.json()
      return body as unknown
    },
    api: {
      settings: {
        notificationPreferences: () => Promise.resolve(okJson({ success: true, preferences: defaultsNotificationPreferences })),
        saveNotificationPreferences: () => Promise.resolve({ ok: true }),
        credentials: () =>
          Promise.resolve(okJson({
            success: true,
            credentials: [
              { id: 'tok-1', credential_name: 'PAT', description: 'repo · workflow', created_at: '2026-01-01T00:00:00Z', is_active: true },
            ],
          })),
        createCredential,
        deleteCredential,
        toggleCredential: () => Promise.resolve(okJson({ success: true })),
        security: () => Promise.resolve(okJson({ success: true, authRequired: false })),
        updateSecurity,
        push: {
          vapidPublicKey: () => Promise.resolve(okJson({ publicKey: 'k' })),
          subscribe: () => Promise.resolve(okJson({ success: true })),
          unsubscribe: () => Promise.resolve(okJson({ success: true })),
        },
      },
      user: {
        gitConfig: () => Promise.resolve(okJson({ gitName: 'DevAnyWhere', gitEmail: 'dev@devanywhere.cn' })),
        updateGitConfig: () => Promise.resolve(okJson({ success: true })),
        preferences: () => Promise.resolve(okJson({ preferences: {} })),
        savePreferences: () => Promise.resolve(okJson({})),
        drafts: () => Promise.resolve(okJson([])),
        saveDraft: () => Promise.resolve(okJson({})),
        deleteDraft: () => Promise.resolve(okJson({})),
      },
      // —— 9b-乙（2026-12-11）：模型来源只读出口 / p2pNet（C23 设备段）/ providers（MCP 表单与 Skills） ——
      modelSources: { list: modelSourcesList },
      p2pNet: {
        health: () => Promise.resolve(okJson({ ok: true })),
        status: () => Promise.resolve(okJson({ version: '2.4.1', pid: 1 })),
        services: () => Promise.resolve(okJson({ services: [] })),
        account: () => Promise.resolve(okJson({ email: 'op@example.dev', plan: 'pro', isOwner: false })),
        devices: () =>
          Promise.resolve(okJson({
            devices: [
              { deviceId: 'self-1', hostname: 'sevb-dev-macbook', role: 'desktop', online: true, lastSeenAt: '2026-12-11T00:00:00Z' },
              { deviceId: 'phone-9', hostname: 'iPhone 15 Pro', role: 'phone', online: true, lastSeenAt: '2026-12-11T00:00:00Z' },
            ],
            selfDeviceId: 'self-1',
          })),
        unbindDevice,
        restartService: () => Promise.resolve(okJson({ ok: true })),
        login: () => Promise.resolve(okJson({ ok: true })),
        logout: () => Promise.resolve(okJson({ ok: true })),
        issuePairTicket: () => Promise.resolve(okJson({ url: 'https://x', expiresAt: '2026-12-12T00:00:00Z' })),
      },
      providers: {
        mcpServers: () => Promise.resolve(okJson({ success: true, data: { servers: [] } })),
        saveMcpServer,
        skills: () => Promise.resolve(okJson({ success: true, data: { skills: [] } })),
        saveSkills: () => Promise.resolve(okJson({ success: true })),
      },
    },
  }
})

// 9b-乙：登录内层对话框测试替身——真实 StandaloneShell 拖 xterm/socket 全家（组件测试不需要）；
// 被测的接线（开/关/Esc 层序）在 DialogLayer + ProviderLoginModal 本体，终端宿主以桩替代。
// vi.mock 工厂被提升到 import 之前，不能引用文件内绑定/JSX——经 createElement 显式建元素。
vi.mock('@/modules/standalone-shell', async () => {
  const { createElement } = await import('react')
  const stub = (props: Record<string, unknown>) =>
    createElement('div', { 'data-testid': 'login-shell', 'data-command': String(props.command ?? '') })
  return { default: stub, StandaloneShell: stub }
})

// 9b-乙：Q9 徽标的数据源替身——jsdom 无桌面通知 socket，真实 hook 的 connected 恒假；
// 徽标断言只需要真实接线（badge 随 connected 在场），通道态由替身给出。
vi.mock('@/modules/settings/hooks/useDesktopNotifications', () => ({
  useDesktopNotifications: () => ({ isDesktop: true, supported: true, connected: true }),
}))

vi.mock('@/shared/context/ThemeContext', () => {
  const theme = { isDarkMode: false, toggleDarkMode: () => undefined }
  return {
    useTheme: () => theme,
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  }
})

vi.mock('@/modules/provider-auth', () => {
  const authStatus = {
    providerAuthStatus: {},
    checkProviderAuthStatus: () => Promise.resolve({ authenticated: false }),
    refreshProviderAuthStatuses: () => Promise.resolve(),
  }
  return { useProviderAuthStatus: () => authStatus }
})

vi.mock('@/modules/auth', () => ({
  useAuth: () => ({ token: null }),
}))

const renderProduct = (open = true, initialTab: SettingsMainTab = 'agents') =>
  render(
    <M3xThemeProvider>
      <SettingsDialog open={open} initialTab={initialTab} onClose={noop} />
    </M3xThemeProvider>,
  )

test('产品路径：git 分区绑 useGitSettings（user.name/user.email 来自 api.user.gitConfig）', async () => {
  const h = renderProduct()
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="git"]')!)
    expect(document.getElementById('setTitle')!.textContent).toBe('Git')
  })
  await waitFor(() => {
    const nameInput = document.querySelector('input[name="gitUserName"]') as HTMLInputElement
    expect(nameInput, 'git 分区的 tfield 已渲染').toBeTruthy()
    expect(nameInput.value).toBe('DevAnyWhere')
  })
  const emailInput = document.querySelector('input[name="gitUserEmail"]') as HTMLInputElement
  expect(emailInput.value).toBe('dev@devanywhere.cn')
  h.unmount()
})

test('产品路径：api 分区绑 useCredentialsSettings（令牌列表来自 api.settings.credentials），删除走回调 prop（任务 5 的 requestConfirm 先留位）', async () => {
  const onRequestDeleteCredential = vi.fn()
  const h = render(
    <M3xThemeProvider>
      <SettingsDialog open onRequestDeleteCredential={onRequestDeleteCredential} onClose={noop} />
    </M3xThemeProvider>,
  )
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="api"]')!)
    expect(document.getElementById('setTitle')!.textContent).toBe('GitHub 令牌')
  })
  await waitFor(() => {
    const row = document.querySelector('#setBody [data-pane="api"] .set-row')
    expect(row, '令牌行已渲染').toBeTruthy()
    expect(row!.textContent!.includes('PAT'), '行标题 = credential_name（真实数据）').toBeTruthy()
  })
  fireEvent.click(document.querySelector('#setBody [data-pane="api"] .set-row [aria-label="删除令牌"]')!)
  expect(onRequestDeleteCredential.mock.calls.length, '删除按钮派发回调 prop，不直接删').toBe(1)
  expect(onRequestDeleteCredential.mock.calls[0]).toStrictEqual(['tok-1'])
  h.unmount()
})

test('产品路径：security 分区绑 SecuritySettingsTab 的同一 api（读 authRequired + updateSecurity 乐观翻转）', async () => {
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="security"]')!)
  const authSwitch = await waitFor(() => {
    const el = document.getElementById('authSwitch') as HTMLButtonElement
    expect(el, 'authSwitch 已渲染（SSOT 同 id）').toBeTruthy()
    return el
  })
  expect(authSwitch.getAttribute('aria-checked'), '服务端初值 false').toBe('false')
  fireEvent.click(authSwitch)
  await waitFor(() => {
    expect(document.getElementById('authSwitch')!.getAttribute('aria-checked'), '翻转后 = 服务端回值').toBe('true')
  })
  h.unmount()
})

test('产品路径：重开保持上一分区（openSettings 不动 nav 选中态的 SSOT 语义，任务 1 疑虑② 口径）', async () => {
  const h = renderProduct()
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="git"]')!)
    expect(document.getElementById('setTitle')!.textContent).toBe('Git')
  })
  h.rerender(
    <M3xThemeProvider>
      <SettingsDialog open={false} initialTab="agents" onClose={noop} />
    </M3xThemeProvider>,
  )
  h.rerender(
    <M3xThemeProvider>
      <SettingsDialog open initialTab="agents" onClose={noop} />
    </M3xThemeProvider>,
  )
  await waitFor(() => {
    expect(document.getElementById('setTitle')!.textContent, '重开仍在 git（initialTab 未变时不重置）').toBe('Git')
  })
  h.unmount()
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

// ---------------- 9b-乙（2026-12-11）：设置面五状态产品接线 + 四个设置缺口 + P2-2 ----------------
// 批准出处：GATE-RECORD p7 任务 9a 行【12-06 预裁】Q1–Q12 逐项 = 草案画法（Q5 产品接真交互终端 /
// Q7 取 A / Q8 取 a / Q9 徽标附本状态 / Q10 既有确认原语）；裁定 6 = 内层对话框经 DialogLayer 进
// #canvas。产品路径的可见性不依赖 data-sup（c15 裁决 / W1-e 行族先例），对账载体仍在固定装置。


// 对账路径回归哨兵（fixture 对账零变化的硬判据）：demo 路径不传任何 9b-乙新 prop，
// 三个补稿增量段（C17 快速设置 / C23 设备段 / Q9 徽标）与 api 添加表单都不得出现。
test('9b 对账哨兵：demo 路径不渲染补稿增量段（快速设置 / 设备段 / Q9 徽标 / api 添加表单）', () => {
  renderDemo('appear')
  expect(document.getElementById('setBody')!.textContent!.includes('快速设置'), 'C17 段只进产品').toBe(false)
  cleanup()
  renderDemo('remote')
  expect(document.querySelector('#setBody [data-dev]'), 'C23 设备段只进产品').toBeNull()
  cleanup()
  renderDemo('notif')
  // 徽标以 title 属性锚定（agents 演示段的「已连接 · 12 个工具」同文不参与断言）
  expect(document.querySelector('#setBody [data-pane="notif"] [title="useDesktopNotifications connected"]'), 'Q9 徽标只进产品').toBeNull()
  cleanup()
  renderDemo('api')
  expect(document.querySelector('[data-testid="api-add-form"]'), 'api 添加表单只进产品').toBeNull()
})

test('9b c17-appearance：产品外观分区渲染 QuickSettings 三键真值（旧键读写，切换落镜像持久化）', async () => {
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="appear"]')!)
  await waitFor(() => {
    const switches = document.querySelectorAll('#setBody [data-pane="appear"] .switch[data-pref]')
    expect(switches.length, 'C17 三键（sup-01 c17 段同位）').toBe(3)
    expect([...switches].map((s) => s.getAttribute('data-pref'))).toStrictEqual(['showRawParameters', 'showThinking', 'sendByCtrlEnter'])
  })
  // 真值：初始 = UiPreferences 既有链的存储值（jsdom 空存储 → 默认 showRawParameters=false）
  const rawSwitch = document.querySelector('#setBody .switch[data-pref="showRawParameters"]') as HTMLButtonElement
  fireEvent.click(rawSwitch)
  await waitFor(() => {
    expect(rawSwitch.getAttribute('aria-checked'), '切换后 aria-checked 翻转').toBe('true')
    const mirror = JSON.parse(localStorage.getItem('user-preferences') ?? '{}') as { uiPreferences?: { showRawParameters?: boolean } }
    expect(mirror.uiPreferences?.showRawParameters, '写穿 writeUserPreference 同键（user-preferences 镜像）').toBe(true)
  })
  h.unmount()
})

test('9b c22-provider-login：登录钮 → #dlgProviderLogin（DialogLayer 承载进 #canvas，Q5 接真终端）；Esc 先关内层（Q8 取 a）', () => {
  const h = renderProduct()
  // agents/account 是缺省落点（deep link 初始节）；登录钮 = 账户子页签的 btn-tonal
  fireEvent.click(document.querySelector('#setBody [data-subpane="account"] button.btn-tonal')!)
  const layer = document.getElementById('dlgProviderLogin')
  expect(layer, '内层对话框层在 DOM（#canvas 之内的 SettingsDialog 挂载点）').toBeTruthy()
  expect(layer!.className.includes('dialog-layer'), 'DialogLayer 容器（裁定 6）').toBe(true)
  expect(document.querySelector('#dlgProviderLogin .dlg [data-testid="login-shell"]'), 'StandaloneShell 宿主在场（Q5 交互终端）').toBeTruthy()
  // Q8（批准原文取 a）：Esc 先关内层，设置层保持
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(document.getElementById('dlgProviderLogin'), 'Esc 关内层').toBeNull()
  expect(document.getElementById('dlgSettingsLayer'), '设置层不随内层关闭').toBeTruthy()
  h.unmount()
})

test('9b c22-mcp-form：添加 MCP 钮 → #dlgMcpForm（container prop 承载）；表单提交走 useMcpServers 既有增改出口', async () => {
  const { api } = await import('@/shared/api') as unknown as { api: { providers: { saveMcpServer: ReturnType<typeof vi.fn> } } }
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  fireEvent.click(document.querySelector('#provSub [data-sub="mcp"]')!)
  fireEvent.click(document.querySelector('#setBody [data-subpane="mcp"] button.btn-tonal')!)
  await waitFor(() => {
    expect(document.getElementById('dlgMcpForm'), '内层对话框层在 DOM').toBeTruthy()
    expect(document.querySelector('#dlgMcpForm form'), 'McpServerFormModal 表单经 container 挂进 .dlg').toBeTruthy()
  })
  const inputs = document.querySelectorAll<HTMLInputElement>('#dlgMcpForm form input')
  fireEvent.change(inputs[0], { target: { value: 'context7' } })
  fireEvent.change(inputs[1], { target: { value: 'npx -y @upstash/context7-mcp' } })
  fireEvent.submit(document.querySelector('#dlgMcpForm form')!)
  await waitFor(() => {
    expect(api.providers.saveMcpServer.mock.calls.length, '既有 saveProviderServer 出口被调（真实增改链）').toBe(1)
    expect(document.getElementById('dlgMcpForm'), '提交成功关闭内层（submitForm → closeForm 同语义）').toBeNull()
  })
  h.unmount()
})

test('9b c22-skills：拖入行点击 → #dlgSkills 承载 ProviderSkills（Q7 取 A：底层段维持、内层承载）；Esc 先关内层', async () => {
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  fireEvent.click(document.querySelector('#provSub [data-sub="skills"]')!)
  fireEvent.click(document.querySelector('#setBody [data-subpane="skills"] .set-row')!)
  await waitFor(() => {
    expect(document.getElementById('dlgSkills'), '内层对话框层在 DOM').toBeTruthy()
    expect(document.querySelector('#dlgSkills h2')!.textContent, '草案标题逐字（Q4 同族中文标题）').toBe('添加 Claude 技能')
    expect(document.querySelector('#dlgSkills .set-head button[data-dlg-close]'), '草案同款关闭钮').toBeTruthy()
  })
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(document.getElementById('dlgSkills'), 'Esc 关内层（Q8 取 a）').toBeNull()
  expect(document.getElementById('dlgSettingsLayer')).toBeTruthy()
  h.unmount()
})

test('9b c23-remote-confirm：远程分区设备段真值（DevicesCard 同语义行内两步确认；本机禁用）+ Q9 徽标随真实通道态', async () => {
  const { api } = await import('@/shared/api') as unknown as { api: { p2pNet: { unbindDevice: ReturnType<typeof vi.fn> } } }
  const h = renderProduct()
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="remote"]')!)
    expect(document.querySelector('#setBody [data-dev="phone-9"]'), '设备行 = useRemoteAccess 真实列表').toBeTruthy()
  })
  const selfBtn = document.querySelector('#setBody [data-dev="self-1"] button[aria-label^="解绑"]') as HTMLButtonElement
  expect(selfBtn.disabled, '本机垃圾桶禁用（isSelf + selfHint）').toBe(true)
  // 两步确认：垃圾桶 → 确认解绑/取消 → 取消回退（RemoteAccessTab DevicesCard 语义）
  fireEvent.click(document.querySelector('#setBody [data-dev="phone-9"] button[aria-label^="解绑"]')!)
  await waitFor(() => {
    expect(document.querySelector('#setBody [data-dev="phone-9"] .btn-err')!.textContent, '确认解绑钮在场').toBe('确认解绑')
  })
  fireEvent.click(document.querySelector('#setBody [data-dev="phone-9"] .btn-err')!)
  await waitFor(() => {
    expect(api.p2pNet.unbindDevice.mock.calls.length, '确认后走既有 unbindDevice 出口').toBe(1)
    expect(api.p2pNet.unbindDevice.mock.calls[0][0]).toBe('phone-9')
  })
  // Q9 徽标（批准原文：附在 c23 状态；产品随桌面通知通道真实 connected 在场，不带 .sup 类）
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="notif"]')!)
  await waitFor(() => {
    const chip = document.querySelector('#setBody [data-pane="notif"] .statuschip.ok')
    expect(chip?.textContent, 'Q9 徽标 = 真实通道连接态').toBe('已连接')
    expect(chip!.className.includes('sup'), '产品侧不带 .sup 系列（c15 ③ 类名归一）').toBe(false)
  })
  h.unmount()
})

test('9b 缺口②：默认权限模式 select 读写 permissionMode-last-<provider> 既有键（新建会话缺省模式的真实链）', async () => {
  localStorage.setItem('permissionMode-last-claude', 'plan')
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  fireEvent.click(document.querySelector('#provSub [data-sub="perm"]')!)
  await waitFor(() => {
    const select = document.querySelector('#setBody [data-subpane="perm"] select[name="defPermMode"]') as HTMLSelectElement
    expect(select.value, '初值 = 既有键存储值').toBe('plan')
  })
  fireEvent.change(document.querySelector('#setBody [data-subpane="perm"] select[name="defPermMode"]')!, { target: { value: 'acceptEdits' } })
  expect(localStorage.getItem('permissionMode-last-claude'), '写回同键（useChatProviderState 回读的缺省模式）').toBe('acceptEdits')
  h.unmount()
})

test('9b 缺口①（部分）：允许规则「查看」揭示 claudePermissions 真实存储规则；模型来源「管理」揭示注册表只读列表', async () => {
  writeUserPreference('claudePermissions', { allowedTools: ['Bash(npm run *)'], disallowedTools: ['WebFetch'] })
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  fireEvent.click(document.querySelector('#provSub [data-sub="perm"]')!)
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('#setBody [data-subpane="perm"] button')]
  fireEvent.click(buttons.find((b) => b.textContent === '查看')!)
  await waitFor(() => {
    const list = document.querySelector('[data-testid="perm-rules-list"]')
    expect(list?.textContent, '揭示的是真实存储规则').toContain('Bash(npm run *)')
    expect(list?.textContent).toContain('WebFetch')
  })
  fireEvent.click(document.querySelector('#provSub [data-sub="account"]')!)
  const manageButtons = [...document.querySelectorAll<HTMLButtonElement>('#setBody [data-subpane="account"] button')].filter((b) => b.textContent === '管理')
  expect(manageButtons.length, '账户行「管理」与模型来源「管理」两钮（前者无出口保持 data-demo）').toBe(2)
  expect(manageButtons[0].getAttribute('data-demo'), '账户「管理」无逻辑层出口，保持占位（BLOCKED 申报）').not.toBeNull()
  fireEvent.click(manageButtons[1]!)
  await waitFor(() => {
    const list = document.querySelector('[data-testid="model-sources-list"]')
    expect(list?.textContent, 'api.modelSources.list 既有只读出口的真实数据').toContain('relay-a')
    expect(list?.textContent).toContain('anthropic')
  })
  h.unmount()
})

test('9b 缺口③（添加）：api 令牌添加表单走 useCredentialsSettings 既有 createCredential 链', async () => {
  const { api } = await import('@/shared/api') as unknown as { api: { settings: { createCredential: ReturnType<typeof vi.fn> } } }
  const h = renderProduct()
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="api"]')!)
    expect(document.querySelector('#setBody [data-pane="api"] .set-row'), '令牌列表已载入').toBeTruthy()
  })
  fireEvent.click([...document.querySelectorAll('#setBody [data-pane="api"] button')].find((b) => b.textContent!.includes('添加 GitHub 令牌'))!)
  await waitFor(() => {
    expect(document.querySelector('[data-testid="api-add-form"]'), '添加表单在场（showNewGithubForm 既有链）').toBeTruthy()
  })
  fireEvent.change(document.querySelector('[data-testid="api-add-form"] input[name="newTokenName"]')!, { target: { value: 'PAT2' } })
  fireEvent.change(document.querySelector('[data-testid="api-add-form"] input[name="newTokenValue"]')!, { target: { value: 'ghp_secret' } })
  fireEvent.click(document.querySelector('[data-testid="api-add-form"] button.btn-filled')!)
  await waitFor(() => {
    expect(api.settings.createCredential.mock.calls.length).toBe(1)
    expect(api.settings.createCredential.mock.calls[0][0]).toMatchObject({ credentialName: 'PAT2', credentialType: 'github_token', credentialValue: 'ghp_secret' })
  })
  h.unmount()
})

test('9b 缺口③（删除）：api 令牌删除走既有 requestConfirm 原语（useCredentialsSettings 内置链）→ deleteCredential', async () => {
  const { api } = await import('@/shared/api') as unknown as { api: { settings: { deleteCredential: ReturnType<typeof vi.fn> } } }
  const h = render(
    <M3xThemeProvider>
      <SettingsDialog open onClose={noop} />
      <FeedbackHost />
    </M3xThemeProvider>,
  )
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="api"]')!)
    expect(document.querySelector('#setBody [data-pane="api"] .set-row'), '令牌列表已载入').toBeTruthy()
  })
  fireEvent.click(document.querySelector('#setBody [data-pane="api"] [aria-label="删除令牌"]')!)
  await waitFor(() => {
    expect(document.getElementById('dlgConfirm'), '确认对话框 = 既有统一反馈原语（不画新 UI）').toBeTruthy()
    expect(document.getElementById('dlgConfirm')!.textContent).toContain('确定删除该 GitHub 令牌？')
  })
  fireEvent.click(document.querySelector('#dlgConfirm .dlg-actions .btn-err')!)
  await waitFor(() => {
    expect(api.settings.deleteCredential.mock.calls.length, '确认后调既有删除出口').toBe(1)
    expect(api.settings.deleteCredential.mock.calls[0][0]).toBe('tok-1')
  })
  h.unmount()
})

test('9b P2-2（CP5 议程⑪ 备案验证）：开「需要登录」成功后整页重探测（reload）——401 死路缺口钉死；关闭方向不 reload', async () => {
  const reload = vi.fn()
  const locationDesc = Object.getOwnPropertyDescriptor(window, 'location')
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } })
  try {
    const h = renderProduct()
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="security"]')!)
    const authSwitch = await waitFor(() => {
      const el = document.getElementById('authSwitch') as HTMLButtonElement
      expect(el.getAttribute('aria-checked'), '服务端初值 false').toBe('false')
      return el
    })
    // 开启方向：updateSecurity 回值 true → 与旧壳 SecuritySettingsTab.handleToggle 同款整页重探测
    // （旧壳注释原文：「让 needsSetup 把『仅有系统用户』算对（落 SetupForm 建号而非 LoginForm 死路）」
    // ——不重探测则本壳 AuthGate 持旧 user、后续 API 全线 401 = 死路）。
    fireEvent.click(authSwitch)
    await waitFor(() => {
      expect(document.getElementById('authSwitch')!.getAttribute('aria-checked')).toBe('true')
      expect(reload.mock.calls.length, '开启成功 → reload（P2-2 缺口修复）').toBe(1)
    })
    // 关闭方向：门槛翻转只在开启方向，关闭不 reload（旧壳同款）
    fireEvent.click(document.getElementById('authSwitch')!)
    await waitFor(() => {
      expect(document.getElementById('authSwitch')!.getAttribute('aria-checked')).toBe('false')
      expect(reload.mock.calls.length, '关闭方向不 reload').toBe(1)
    })
    h.unmount()
  } finally {
    if (locationDesc) Object.defineProperty(window, 'location', locationDesc)
  }
})

// ---------------- R-13②（2026-12-12）：设置面演示字面全清（两行假 MCP / 两行假技能 /
// 两枚假状态章 / data-demo 六钮 / 账户行「Claude」标题）。设计稿逐字画了的演示行由
// SettingsDialogDemo 播种复现（fixture 数据面）；产品路径接 useMcpServers / useProviderSkills /
// providerAuthStatus 真值，不留假数据假行为。 ----------------

// 对账哨兵（fixture 对账零变化的硬判据）：demo 路径仍渲染设计稿字面的演示行与占位标记。
test('R13② 对账哨兵：demo 路径播种设计稿字面（假 MCP/技能行、两枚状态章、六钮 data-demo）', () => {
  renderDemo('agents')
  // 子页签先点开 mcp / skills（隐藏子树的文本照样在 DOM，直接断言全文）
  const agentsText = document.querySelector('#setBody [data-pane="agents"]')!.textContent!
  expect(agentsText).toContain('github-mcp')
  expect(agentsText).toContain('已连接 · 12 个工具 · scope: user')
  expect(agentsText).toContain('filesystem-mcp')
  expect(agentsText).toContain('未启用 · scope: project')
  expect(agentsText).toContain('commit-message-generator')
  expect(agentsText).toContain('按 diff 生成 Conventional Commits')
  expect(agentsText).toContain('pr-reviewer')
  expect(agentsText).toContain('PR 评审清单')
  expect(agentsText).toContain('来源注入可用')
  expect(agentsText).toContain('订阅被 API key 覆盖')
  expect(agentsText).toContain('检测到 ANTHROPIC_API_KEY，订阅额度将被绕过')
  // 演示行的启用开关形状（设计稿逐字：aria-label + aria-checked）
  expect(document.querySelector('[aria-label="启用 github-mcp"]')!.getAttribute('aria-checked')).toBe('true')
  expect(document.querySelector('[aria-label="启用 filesystem-mcp"]')!.getAttribute('aria-checked')).toBe('false')
  expect(document.querySelector('[aria-label="启用 commit-message-generator"]')).toBeTruthy()
  expect(document.querySelector('[aria-label="启用 pr-reviewer"]')!.getAttribute('aria-checked')).toBe('false')
  // 六钮（api 删除令牌 / Web Push / 提示音测试 / remote 三钮）对账侧保留 data-demo（设计稿字面）
  cleanup()
  renderDemo('notif')
  expect(document.querySelector('#setBody [data-pane="notif"] button[data-demo]')!.textContent).toBe('退订')
  expect(document.querySelectorAll('#setBody [data-pane="notif"] button[data-demo]').length).toBe(2)
  cleanup()
  renderDemo('remote')
  expect(document.querySelectorAll('#setBody [data-pane="remote"] button[data-demo]').length, 'remote 三钮 data-demo').toBe(3)
  cleanup()
  renderDemo('api')
  expect(document.querySelector('#setBody [data-pane="api"] button[data-demo][aria-label="删除令牌"]'), '删除令牌钮 data-demo').toBeTruthy()
})

// 产品哨兵：agents 面零演示字面——假 MCP/技能行、假状态章不出现；真列表空态 = 「—」。
test('R13② 产品哨兵：agents 面零演示字面，MCP/Skills 真列表（mock 空数据）落「—」空态且无假开关', async () => {
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  fireEvent.click(document.querySelector('#provSub [data-sub="mcp"]')!)
  await waitFor(() => {
    const mcpPane = document.querySelector('#setBody [data-subpane="mcp"]')!
    expect(mcpPane.textContent, '演示行不进产品').not.toContain('github-mcp')
    expect(mcpPane.textContent, '空列表 = 「—」空态（useMcpServers 真空数据到达后）').toContain('—')
    expect(mcpPane.querySelector('.switch'), '无启用出口 = 行不带假开关').toBeNull()
  })
  fireEvent.click(document.querySelector('#provSub [data-sub="skills"]')!)
  await waitFor(() => {
    const skillsPane = document.querySelector('#setBody [data-subpane="skills"]')!
    expect(skillsPane.textContent, '演示技能行不进产品').not.toContain('commit-message-generator')
    expect(skillsPane.textContent, 'Skills 空态「—」（拖入行仍在）').toContain('—')
    expect(skillsPane.querySelector('.switch')).toBeNull()
  })
  // 账户面：两枚假状态章不出现（mock 注册表 anthropic 族可用 + 未认证 → 来源注入行可出现，
  // 这是真值语义——断言的对象是「订阅覆盖」章只在真 override 在场才渲染）
  fireEvent.click(document.querySelector('#provSub [data-sub="account"]')!)
  const accountText = document.querySelector('#setBody [data-subpane="account"]')!.textContent!
  expect(accountText, '假「注意」章不进产品（providerAuthStatus 无 override）').not.toContain('订阅被 API key 覆盖')
  expect(accountText, '账户行标题随 provider 胶囊（缺省 claude = Claude）').toContain('Claude')
  h.unmount()
})

// 账户行标题随 provider 胶囊切换（审计 K3 附带项接真：原写死「Claude」、固定取 claude 状态）。
test('R13② 账户行标题与登录态随 provider 胶囊切换（providerAuthStatus[activeProv] 真值）', async () => {
  const h = renderProduct()
  const accountTextOf = () => document.querySelector('#setBody [data-subpane="account"]')!.textContent!
  expect(accountTextOf(), '缺省胶囊 = Claude').toContain('Claude')
  fireEvent.click(document.querySelector('#provPills .ppill[data-prov="zcode"]')!)
  expect(accountTextOf(), '点 zcode 胶囊 → 标题跟随（cursor/zcode 无来源族 → 注入行不出）').toContain('ZCode')
  fireEvent.click(document.querySelector('#provPills .ppill[data-prov="kimi"]')!)
  expect(accountTextOf(), '点 kimi 胶囊 → 标题跟随').toContain('Kimi')
  h.unmount()
})
