// src/m3x/tests/settingsDialog.test.tsx —— 第 7 期任务 2：设置 8 分区（SSOT L1567–1672 的
// #dlgSettingsLayer 展示层）与分区 id ↔ SettingsMainTab 映射常量。逻辑绑旧 hooks（useSettingsController
// 与各 tab hooks 原样），展示层按 SSOT 行词汇转录；固定装置走 demo 数据路径（不发网络请求）。
import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import '@/modules/i18n'

import { M3xThemeProvider } from '@/m3x/context/M3xThemeProvider'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
import { MAIN_TAB_TO_SECTION, SECTION_TO_MAIN_TAB, SETTINGS_SECTION_IDS } from '@/m3x/settings/sections'
import { useSavesFlash } from '@/m3x/settings/savesFlash'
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
        createCredential: () => Promise.resolve(okJson({ success: true })),
        deleteCredential: () => Promise.resolve(okJson({ success: true })),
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
    },
  }
})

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
