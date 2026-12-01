// src/m3x/tests/settingsDialog.test.tsx —— 第 7 期任务 2：设置 8 分区（SSOT L1567–1672 的
// #dlgSettingsLayer 展示层）与分区 id ↔ SettingsMainTab 映射常量。逻辑绑旧 hooks（useSettingsController
// 与各 tab hooks 原样），展示层按 SSOT 行词汇转录；固定装置走 demo 数据路径（不发网络请求）。
import assert from 'node:assert/strict'

import { act, cleanup, fireEvent, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, test, vi } from 'vitest'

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
  assert.deepEqual(
    [...SETTINGS_SECTION_IDS],
    ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security', 'about'],
    '分区 id 集 = SSOT set-nav 的八个 data-sec（顺序 = SSOT L1571–1578）',
  )
  assert.deepEqual(
    Object.keys(SECTION_TO_MAIN_TAB).sort(),
    [...SETTINGS_SECTION_IDS].sort(),
    '映射表的键集 = 分区 id 集',
  )
  assert.deepEqual(
    Object.values(SECTION_TO_MAIN_TAB).sort(),
    [...ALL_TABS].sort(),
    '映射表的值集 = SettingsMainTab 的 8 值（types.ts:1301）',
  )
  for (const sec of SETTINGS_SECTION_IDS) {
    assert.equal(MAIN_TAB_TO_SECTION[SECTION_TO_MAIN_TAB[sec]], sec, `${sec} ↔ ${SECTION_TO_MAIN_TAB[sec]} 双射`)
  }
  // 计划点名的三处异名映射
  assert.equal(SECTION_TO_MAIN_TAB.appear, 'appearance')
  assert.equal(SECTION_TO_MAIN_TAB.notif, 'notifications')
  assert.equal(SECTION_TO_MAIN_TAB.remote, 'remoteAccess')
})

// ---------------- 固定装置路径（demo 数据）：DOM 契约对照 SSOT L1567–1672 ----------------

const renderDemo = (section?: 'agents' | 'appear' | 'git' | 'api' | 'notif' | 'remote' | 'security' | 'about', theme?: 'spring' | 'sky' | 'lime' | 'lilac') =>
  render(<SettingsDialog open demo={{ section, theme }} onClose={noop} />)

test('demo 路径 DOM 契约：.dialog-layer.open > .dlg.wide[role=dialog][aria-modal][aria-label=设置]，set-nav 八个 data-sec', () => {
  renderDemo()
  const layer = document.getElementById('dlgSettingsLayer')!
  assert.equal(layer.className, 'dialog-layer open')
  const dlg = layer.querySelector('.dlg')!
  assert.equal(dlg.className, 'dlg wide')
  assert.equal(dlg.getAttribute('role'), 'dialog')
  assert.equal(dlg.getAttribute('aria-modal'), 'true')
  assert.equal(dlg.getAttribute('aria-label'), '设置')

  const nav = document.getElementById('setNav')!
  assert.equal(nav.getAttribute('aria-label'), '设置分区')
  const items = [...nav.querySelectorAll('button.ni')]
  assert.equal(items.length, 8)
  assert.deepEqual(
    items.map((b) => b.getAttribute('data-sec')),
    ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security', 'about'],
  )
  assert.equal(items[0].className, 'ni on', '初始节 = agents（SSOT L1571 静态 .on）')
  for (const b of items.slice(1)) assert.equal(b.className, 'ni')
  assert.deepEqual(
    items.map((b) => b.textContent),
    ['智能体', '外观', 'Git', 'GitHub 令牌', '通知', '远程访问', '安全', '关于'],
    'SEC_T 标题字典（SSOT L2730）逐字',
  )
})

test('set-head：#setTitle 语义的 h2、.saves（无 show）、data-dlg-close 关闭钮', () => {
  const onClose = vi.fn()
  render(<SettingsDialog open demo={{ section: 'agents' }} onClose={onClose} />)
  assert.equal(document.getElementById('setTitle')!.textContent, '智能体')
  const saves = document.getElementById('setSaves')!
  assert.equal(saves.className, 'saves', '初始无 .show（两侧静态一致）')
  assert.equal(saves.textContent, '设置已自动保存')
  const closeBtn = document.querySelector('#dlgSettingsLayer [data-dlg-close].icon-btn')!
  assert.equal(closeBtn.getAttribute('aria-label'), '关闭设置')

  fireEvent.click(closeBtn)
  assert.equal(onClose.mock.calls.length, 1, '关闭钮经 DialogLayer 委托走 onClose（状态关闭）')
})

test('set-body：八个 data-pane 全在 DOM，缺省只显示 agents（其余 display:none，SSOT 静态同构）', () => {
  renderDemo()
  const panes = [...document.querySelectorAll('#setBody [data-pane]')]
  assert.equal(panes.length, 8)
  const displayOf = (id: string) =>
    document.querySelector(`#setBody [data-pane="${id}"]`)!.getAttribute('style') ?? ''
  assert.equal(displayOf('agents'), '', '活动节不带 style（SSOT L1583 同构）')
  for (const id of ['appear', 'git', 'api', 'notif', 'remote', 'security', 'about']) {
    assert.equal(displayOf(id), 'display: none;', `${id} 隐藏（SSOT 静态 style="display:none"）`)
  }
})

test('nav 切换：整块切换（.on 迁移 + pane 显隐 + #setTitle 换 SEC_T 标题）', () => {
  renderDemo()
  const click = (sec: string) =>
    fireEvent.click(document.querySelector(`#setNav .ni[data-sec="${sec}"]`)!)

  click('appear')
  assert.equal(document.getElementById('setTitle')!.textContent, '外观')
  assert.equal(document.querySelector('#setNav .ni[data-sec="appear"]')!.className, 'ni on')
  assert.equal(document.querySelector('#setNav .ni[data-sec="agents"]')!.className, 'ni')
  assert.equal(
    document.querySelector('#setBody [data-pane="appear"]')!.getAttribute('style'),
    'display: block;',
    '经切换激活的 pane 写内联 display:block（SSOT L2734 点按语义，评审 P1-1）',
  )
  assert.equal(document.querySelector('#setBody [data-pane="agents"]')!.getAttribute('style'), 'display: none;')

  click('security')
  assert.equal(document.getElementById('setTitle')!.textContent, '安全')
  click('about')
  assert.equal(document.getElementById('setTitle')!.textContent, '关于')
})

test('pane 内联样式逐字对齐 SSOT L2734 运行时 DOM：静态初始态无 style、点回初始节也重写、fixture 预置节 = 已切换态', () => {
  const displayOf = (id: string) =>
    document.querySelector(`#setBody [data-pane="${id}"]`)!.getAttribute('style') ?? ''

  // 静态初始态（ov.settings.agents 的 designSetup 只 openSettings）：活动节无 style（SSOT L1583 同构）
  const a = renderDemo()
  assert.equal(displayOf('agents'), '')
  a.unmount()

  // 点回初始节：L2734 的点按处理器对全部 pane 无条件重写 style——agents 同样带 display:block
  renderDemo()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="appear"]')!)
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="agents"]')!)
  assert.equal(displayOf('agents'), 'display: block;', '点按处理器无条件重写（SSOT L2734 forEach 全量写）')
  assert.equal(displayOf('appear'), 'display: none;')
  cleanup()

  // 固定装置预置节（demo.section 非 agents）= designSetup 已点过 nav 的已切换态（states.ts Step 5 原文）
  renderDemo('about')
  assert.equal(displayOf('about'), 'display: block;')
  for (const id of ['agents', 'appear', 'git', 'api', 'notif', 'remote', 'security']) {
    assert.equal(displayOf(id), 'display: none;')
  }
})

test('provPills 切换：点按迁移 .on，dot-ok（认证标记）不随选中走（SSOT L2736–2737）', () => {
  renderDemo()
  const pill = (prov: string) => document.querySelector(`#provPills .ppill[data-prov="${prov}"]`)!
  assert.equal(pill('claude').className, 'ppill on', '缺省选中 claude（SSOT L1585 静态 .on）')
  assert.ok(pill('claude').querySelector('.dot-ok'), 'claude 带 dot-ok（已认证）')

  fireEvent.click(pill('zcode'))
  assert.equal(pill('zcode').className, 'ppill on', '.on 迁移到被点的 pill')
  assert.equal(pill('claude').className, 'ppill', '原 pill 失去 .on')
  assert.ok(pill('claude').querySelector('.dot-ok'), 'dot-ok 是认证状态的内在标记，不随选中迁移')
  assert.equal(pill('zcode').querySelector('.dot-ok'), null, '未认证 pill 无 dot-ok（demo 数据 = SSOT 静态）')
})

test('provSub 子页签切换：.on 迁移 + 对应 data-subpane 显隐（SSOT L2740–2742）', () => {
  renderDemo()
  const subBtn = (sub: string) => document.querySelector(`#provSub [data-sub="${sub}"]`)!
  const displayOf = (sub: string) =>
    document.querySelector(`[data-subpane="${sub}"]`)!.getAttribute('style') ?? ''

  assert.equal(subBtn('account').className, 'on', '缺省账户子页签（SSOT L1592 静态 .on）')
  assert.equal(displayOf('account'), '')
  for (const hidden of ['perm', 'mcp', 'skills']) {
    assert.equal(displayOf(hidden), 'display: none;', `${hidden} 子页签缺省隐藏`)
  }

  fireEvent.click(subBtn('mcp'))
  assert.equal(subBtn('mcp').className, 'on', '.on 迁移到 MCP')
  assert.equal(subBtn('account').className, '', '账户子页签按钮失去 .on')
  assert.equal(displayOf('mcp'), '', 'mcp 子页签显示')
  assert.equal(displayOf('account'), 'display: none;', 'account 子页签隐藏')
})

test('demo 主题卡：theme=sky 时 data-theme-pick="sky" 的卡带 .on（对应 m3x setTheme 语义）', () => {
  renderDemo('appear', 'sky')
  assert.equal(document.querySelector('.theme-card[data-theme-pick="sky"]')!.className, 'theme-card on')
  assert.equal(document.querySelector('.theme-card[data-theme-pick="spring"]')!.className, 'theme-card')
})

test('demo 演示数据与 SSOT 字面量同值（PAT 尾号 6f2a 等）', () => {
  renderDemo('api')
  assert.ok(document.querySelector('#setBody [data-pane="api"]')!.textContent!.includes('PAT ·••• 6f2a'))
  assert.ok(document.querySelector('#setBody [data-pane="api"]')!.textContent!.includes('repo · workflow · 2027-01-01 到期'))
})

test('Esc：DialogLayer 的 capture 先拦并走 onClose 恰一次（keyboard 链收不到）', () => {
  const onClose = vi.fn()
  render(<SettingsDialog open demo={{ section: 'agents' }} onClose={onClose} />)
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.dispatchEvent(e)
  assert.equal(e.defaultPrevented, false)
  assert.equal(onClose.mock.calls.length, 1)
})

test('open=false：不渲染（DialogLayer 同款；产品路径挂进 M3xThemeProvider 后同样不渲染）', () => {
  render(
    <M3xThemeProvider>
      <SettingsDialog open={false} onClose={noop} />
    </M3xThemeProvider>,
  )
  assert.equal(document.getElementById('dlgSettingsLayer'), null)
})

test('demo 路径同样尊重 open prop：open=false 不渲染（API 语义与产品路径一致，评审 P3-②）', () => {
  render(<SettingsDialog open={false} demo={{ section: 'agents' }} onClose={noop} />)
  assert.equal(document.getElementById('dlgSettingsLayer'), null)
})

// ---------------- .saves 的 show 映射（flashSave L2745 语义：点亮 → 1600ms 退场） ----------------

test('useSavesFlash：saveStatus 点亮 .show，1600ms 后退场；再次保存（经控制器的 null→值转移）重新点亮', () => {
  vi.useFakeTimers()
  try {
    const { result, rerender } = renderHook((s: 'success' | 'error' | null) => useSavesFlash(s), {
      initialProps: null as 'success' | 'error' | null,
    })
    assert.equal(result.current, false)
    rerender('success')
    assert.equal(result.current, true)
    act(() => {
      vi.advanceTimersByTime(1600)
    })
    assert.equal(result.current, false, '1600ms 退场（flashSave L2745）')
    // 控制器每次保存先 setSaveStatus(null)（saveSettings 首行）再置回 success——
    // 「再次保存重新点亮」走的就是 null→值 这个转移。
    rerender(null)
    rerender('success')
    assert.equal(result.current, true, '再次保存重新点亮（clearTimeout 旧计时）')
    rerender(null)
    assert.equal(result.current, false, 'saveStatus 清空即熄灭')
    rerender('error')
    assert.equal(result.current, false, 'error 不点亮「设置已自动保存」（旧壳 success-only：Settings.tsx:132 同判据，评审 P3-①）')
    rerender(null)
    rerender('success')
    assert.equal(result.current, true, 'error 之后正常保存仍点亮')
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
    assert.equal(document.getElementById('setTitle')!.textContent, 'Git')
  })
  await waitFor(() => {
    const nameInput = document.querySelector('input[name="gitUserName"]') as HTMLInputElement
    assert.ok(nameInput, 'git 分区的 tfield 已渲染')
    assert.equal(nameInput.value, 'DevAnyWhere')
  })
  const emailInput = document.querySelector('input[name="gitUserEmail"]') as HTMLInputElement
  assert.equal(emailInput.value, 'dev@devanywhere.cn')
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
    assert.equal(document.getElementById('setTitle')!.textContent, 'GitHub 令牌')
  })
  await waitFor(() => {
    const row = document.querySelector('#setBody [data-pane="api"] .set-row')
    assert.ok(row, '令牌行已渲染')
    assert.ok(row!.textContent!.includes('PAT'), '行标题 = credential_name（真实数据）')
  })
  fireEvent.click(document.querySelector('#setBody [data-pane="api"] .set-row [aria-label="删除令牌"]')!)
  assert.equal(onRequestDeleteCredential.mock.calls.length, 1, '删除按钮派发回调 prop，不直接删')
  assert.deepEqual(onRequestDeleteCredential.mock.calls[0], ['tok-1'])
  h.unmount()
})

test('产品路径：security 分区绑 SecuritySettingsTab 的同一 api（读 authRequired + updateSecurity 乐观翻转）', async () => {
  const h = renderProduct()
  fireEvent.click(document.querySelector('#setNav .ni[data-sec="security"]')!)
  const authSwitch = await waitFor(() => {
    const el = document.getElementById('authSwitch') as HTMLButtonElement
    assert.ok(el, 'authSwitch 已渲染（SSOT 同 id）')
    return el
  })
  assert.equal(authSwitch.getAttribute('aria-checked'), 'false', '服务端初值 false')
  fireEvent.click(authSwitch)
  await waitFor(() => {
    assert.equal(document.getElementById('authSwitch')!.getAttribute('aria-checked'), 'true', '翻转后 = 服务端回值')
  })
  h.unmount()
})

test('产品路径：重开保持上一分区（openSettings 不动 nav 选中态的 SSOT 语义，任务 1 疑虑② 口径）', async () => {
  const h = renderProduct()
  await waitFor(() => {
    fireEvent.click(document.querySelector('#setNav .ni[data-sec="git"]')!)
    assert.equal(document.getElementById('setTitle')!.textContent, 'Git')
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
    assert.equal(document.getElementById('setTitle')!.textContent, 'Git', '重开仍在 git（initialTab 未变时不重置）')
  })
  h.unmount()
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})
