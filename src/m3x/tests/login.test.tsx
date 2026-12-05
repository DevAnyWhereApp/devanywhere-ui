// src/m3x/tests/login.test.tsx —— 第 7 期任务 5（= §7.5 任务 7.4）：登录屏与首账户初始化（C21）。
// 覆盖清单（子计划任务 5 Step 1 原文）：
// 1. AuthGate 门序三态矩阵（同 ProtectedRoute.tsx:14-31：isLoading → AuthLoadingScreen；
//    needsSetup → #scrLogin.open + C21 初始化卡 + #canvas[data-sup="c21-setup"]；
//    !user → #scrLogin.open + 登录卡；user 就绪 → children）；
// 2. 登录卡 DOM 逐元素对照 SSOT L1731–1741（brand / t-headline / 两浮动标签 .field /
//    眼睛切换 / 登录钮 / .login-foot 版本号）；
// 3. 初始化卡 DOM 逐元素对照 sup-01 L2210–2220（.login-card.sup / .login-steps / 三字段 / 创建并进入）；
// 4. 提交链：登录空拦截 / auth.login 调用 / 失败 → showSnackbar（#snackbar.show）/ 成功 → children；
//    初始化校验（空/用户名<3/密码<6/不一致）→ showSnackbar / auth.register 调用 / 失败 → showSnackbar / 成功 → children + data-sup 清理；
// 5. Esc ⑧：在登录屏时按 Esc 只命中 onScrLoginEsc 回调，不摘 .open、不解除鉴权门、不落层级分支（裁定④）。
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

type AuthActionResult = { success: true } | { success: false; error: string }
type MockAuthState = {
  user: { id?: number | string; username: string } | null
  token: string | null
  isLoading: boolean
  needsSetup: boolean
  error: string | null
  login: ReturnType<typeof vi.fn<(username: string, password: string) => Promise<AuthActionResult>>>
  register: ReturnType<typeof vi.fn<(username: string, password: string) => Promise<AuthActionResult>>>
  logout: ReturnType<typeof vi.fn<() => void>>
}

const mockAuth = vi.hoisted<MockAuthState>(() => ({
  user: null,
  token: null,
  isLoading: false,
  needsSetup: false,
  error: null,
  login: vi.fn(async () => ({ success: true as const })),
  register: vi.fn(async () => ({ success: true as const })),
  logout: vi.fn(),
}))

vi.mock('@/modules/auth/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

vi.mock('@/modules/auth/AuthLoadingScreen', () => ({
  default: () => <div data-testid="auth-loading-screen">AuthLoadingScreen</div>,
}))

import { AuthGate } from '@/m3x/overlays/AuthGate'
import { LoginScreen } from '@/m3x/overlays/LoginScreen'
import { installKeyboard } from '@/m3x/shell/keyboard'

const resetAuth = (overrides: Partial<MockAuthState> = {}) => {
  mockAuth.user = null
  mockAuth.token = null
  mockAuth.isLoading = false
  mockAuth.needsSetup = false
  mockAuth.error = null
  mockAuth.login = vi.fn(async () => ({ success: true as const }))
  mockAuth.register = vi.fn(async () => ({ success: true as const }))
  mockAuth.logout = vi.fn()
  Object.assign(mockAuth, overrides)
}

let uninstallKeyboard: (() => void) | null = null

beforeEach(() => {
  resetAuth()
})

afterEach(() => {
  uninstallKeyboard?.()
  uninstallKeyboard = null
  // 关掉可能残留的 snackbar，避免污染下一条用例
  const snackClose = document.getElementById('snackClose')
  if (snackClose && document.getElementById('snackbar')?.classList.contains('show')) {
    fireEvent.click(snackClose)
  }
  cleanup()
  document.body.innerHTML = ''
})

// ---------------- 1. DOM 逐元素对照 SSOT L1731–1741 与 sup-01 L2210–2220 ----------------

test('登录卡 DOM 逐元素对照 SSOT L1731–1741（去动态值，静态中文逐字）', () => {
  const html = renderToStaticMarkup(<LoginScreen open mode="login" version="3.49.0" />)
  expect(
    html,
  ).toBe(
    '<section id="scrLogin" class="open">'
    + '<div class="login-card">'
    + '<div class="login-brand"><div class="cv-logo"><svg class="ic"><use href="#i-logo"></use></svg></div><div class="bn">DevAnyWhere</div></div>'
    + '<div class="t-headline">欢迎回来</div>'
    + '<div class="login-sub">登录您的 DevAnyWhere 账户</div>'
    + '<div class="field"><input type="text" id="loginUser" name="username" placeholder=" " autoComplete="username" aria-label="用户名" value=""/><label for="loginUser">用户名</label></div>'
    + '<div class="field"><input type="password" id="loginPass" name="password" placeholder=" " autoComplete="current-password" aria-label="密码" value=""/><label for="loginPass">密码</label><button type="button" class="icon-btn trail" aria-label="显示密码" title="显示密码"><svg class="ic s20"><use href="#i-eye"></use></svg></button></div>'
    + '<button type="button" class="btn btn-filled" style="width:100%" id="loginGo"><svg class="ic"><use href="#i-lock"></use></svg>登录</button>'
    + '<div class="login-foot"><span class="login-note">登录仅在「设置 → 安全 → 需要登录」开启后出现；首次使用先进入单用户初始化（创建账户）。</span><span class="t-body-s mono" style="color:var(--on-surface-var)">v3.49.0</span></div>'
    + '</div>'
    + '</section>',
  )
})

test('C21 初始化卡 DOM 逐元素对照 sup-01 L2210–2220（.login-card.sup / .login-steps / 三字段 / 创建并进入）', () => {
  const html = renderToStaticMarkup(<LoginScreen open mode="setup" version="3.49.0" />)
  expect(
    html,
  ).toBe(
    '<section id="scrLogin" class="open">'
    + '<div class="login-card sup" role="main">'
    + '<div class="login-brand"><div class="cv-logo"><svg class="ic"><use href="#i-logo"></use></svg></div><div class="bn">DevAnyWhere</div></div>'
    + '<div class="t-headline">创建你的账户</div>'
    + '<div class="login-sub">第一次使用，先建一个账户。这一步只做一次。</div>'
    + '<div class="login-steps" aria-label="进度"><span class="ls on">创建账户</span><span class="ls-sep"></span><span class="ls">进入画布</span></div>'
    + '<div class="field"><input type="text" id="setupUser" name="username" placeholder=" " autoComplete="username" aria-label="用户名" value=""/><label for="setupUser">用户名</label></div>'
    + '<div class="field"><input type="password" id="setupPass" name="password" placeholder=" " autoComplete="new-password" aria-label="密码" value=""/><label for="setupPass">密码</label><button type="button" class="icon-btn trail" aria-label="显示密码" title="显示密码"><svg class="ic s20"><use href="#i-eye"></use></svg></button></div>'
    + '<div class="field"><input type="password" id="setupPass2" name="confirmPassword" placeholder=" " autoComplete="new-password" aria-label="确认密码" value=""/><label for="setupPass2">确认密码</label></div>'
    + '<button type="button" class="btn btn-filled" style="width:100%" id="setupGo"><svg class="ic"><use href="#i-check"></use></svg>创建并进入</button>'
    + '<div class="login-foot"><span class="login-note">之后可以在「设置 → 安全 → 需要登录」里开启登录保护。</span><span class="t-body-s mono" style="color:var(--on-surface-var)">v3.49.0</span></div>'
    + '</div>'
    + '</section>',
  )
})

test('眼睛切换：点击 .icon-btn.trail 切换密码显隐（登录卡与初始化卡）', () => {
  const { rerender } = render(<LoginScreen open mode="login" version="3.49.0" />)
  const passInput = document.getElementById('loginPass') as HTMLInputElement
  const eyeBtn = document.querySelector<HTMLButtonElement>('#scrLogin .field .icon-btn.trail')!
  expect(passInput.type).toBe('password')
  expect(eyeBtn.getAttribute('aria-label')).toBe('显示密码')

  fireEvent.click(eyeBtn)
  expect(passInput.type).toBe('text')
  expect(eyeBtn.getAttribute('aria-label')).toBe('隐藏密码')

  fireEvent.click(eyeBtn)
  expect(passInput.type).toBe('password')

  rerender(<LoginScreen open mode="setup" version="3.49.0" />)
  const setupPass = document.getElementById('setupPass') as HTMLInputElement
  const setupEye = document.querySelector<HTMLButtonElement>('#scrLogin .field .icon-btn.trail')!
  expect(setupPass.type).toBe('password')
  fireEvent.click(setupEye)
  expect(setupPass.type).toBe('text')
})

// ---------------- 2. AuthGate 门序三态矩阵（同 ProtectedRoute.tsx:14-31） ----------------

test('门序矩阵 ①：isLoading=true → 渲染 AuthLoadingScreen（优先级高于 needsSetup 与 !user）', () => {
  resetAuth({ isLoading: true, needsSetup: true, user: null })
  const { queryByTestId } = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  expect(queryByTestId('auth-loading-screen'), '加载态呈现 AuthLoadingScreen').not.toBeNull()
  expect(document.getElementById('scrLogin'), '加载态不渲染登录屏').toBeNull()
  expect(queryByTestId('workspace'), '加载态不穿透 children').toBeNull()
})

test('门序矩阵 ②：isLoading=false, needsSetup=true → #scrLogin.open + C21 初始化卡 + #canvas[data-sup="c21-setup"]', () => {
  resetAuth({ isLoading: false, needsSetup: true, user: null })
  const { queryByTestId } = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  expect(queryByTestId('auth-loading-screen')).toBeNull()
  expect(queryByTestId('workspace')).toBeNull()
  const scrLogin = document.getElementById('scrLogin')
  expect(scrLogin).not.toBeNull()
  expect(scrLogin!.classList.contains('open')).toBe(true)
  expect(document.querySelector('#scrLogin .login-card.sup'), '呈现 C21 初始化卡').not.toBeNull()
  expect(document.getElementById('setupGo')).not.toBeNull()
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), 'PROP-007：#canvas 设 data-sup="c21-setup"').toBe('c21-setup')
})

test('门序矩阵 ②b：needsSetup 优先于 user（同 ProtectedRoute.tsx:25-31 门序）', () => {
  resetAuth({ isLoading: false, needsSetup: true, user: { username: 'alice' } })
  const { queryByTestId } = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  expect(queryByTestId('workspace')).toBeNull()
  expect(document.querySelector('#scrLogin .login-card.sup')).not.toBeNull()
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c21-setup')
})

test('门序矩阵 ③：isLoading=false, needsSetup=false, !user → #scrLogin.open + 登录卡（不设 data-sup）', () => {
  resetAuth({ isLoading: false, needsSetup: false, user: null })
  const { queryByTestId } = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  expect(queryByTestId('auth-loading-screen')).toBeNull()
  expect(queryByTestId('workspace')).toBeNull()
  const scrLogin = document.getElementById('scrLogin')
  expect(scrLogin).not.toBeNull()
  expect(scrLogin!.classList.contains('open')).toBe(true)
  expect(document.querySelector('#scrLogin .login-card:not(.sup)'), '呈现登录卡').not.toBeNull()
  expect(document.getElementById('loginGo')).not.toBeNull()
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '登录态不设 data-sup').toBeNull()
})

test('门序矩阵 ④：isLoading=false, needsSetup=false, user 就绪 → 渲染 children，无登录屏', () => {
  resetAuth({ isLoading: false, needsSetup: false, user: { id: 1, username: 'alice' } })
  const { queryByTestId } = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  expect(queryByTestId('workspace'), '已登录放行 children').not.toBeNull()
  expect(document.getElementById('scrLogin')).toBeNull()
  expect(queryByTestId('auth-loading-screen')).toBeNull()
})

// ---------------- 3. 登录提交链：空拦截 / auth.login / 失败 → showSnackbar / 成功 → children ----------------

test('登录提交链：空输入拦截走 showSnackbar；有效输入调 auth.login；失败弹 snackbar；成功切 children', async () => {
  resetAuth({
    login: vi.fn(async (_u: string, p: string) =>
      p === 'secret123'
        ? { success: true as const }
        : { success: false as const, error: '用户名或密码无效' },
    ),
  })
  const view = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )

  // 1) 空提交 → 校验失败走 snackbar，不发 login
  fireEvent.click(document.getElementById('loginGo')!)
  expect(mockAuth.login.mock.calls.length).toBe(0)
  expect(document.getElementById('snackbar')!.classList.contains('show')).toBe(true)
  expect((document.getElementById('snackText')!.textContent ?? '').length > 0).toBeTruthy()

  // 2) 错密码 → 调 auth.login，返回失败走 showSnackbar，门保持关闭
  fireEvent.change(document.getElementById('loginUser')!, { target: { value: '  alice  ' } })
  fireEvent.change(document.getElementById('loginPass')!, { target: { value: 'wrong' } })
  await act(async () => {
    fireEvent.click(document.getElementById('loginGo')!)
  })
  expect(mockAuth.login.mock.calls).toStrictEqual([['alice', 'wrong']])
  expect(document.getElementById('snackbar')!.classList.contains('show')).toBe(true)
  expect(document.getElementById('snackText')!.textContent).toBe('用户名或密码无效')
  expect(view.queryByTestId('workspace'), '失败时门不解除').toBeNull()

  // 3) 正确密码回车提交 → 调 auth.login 成功，AuthContext 发布 user 后放行 children
  fireEvent.change(document.getElementById('loginPass')!, { target: { value: 'secret123' } })
  await act(async () => {
    fireEvent.keyDown(document.getElementById('loginPass')!, { key: 'Enter' })
  })
  expect(mockAuth.login.mock.calls[1]).toStrictEqual(['alice', 'secret123'])

  mockAuth.user = { id: 1, username: 'alice' }
  view.rerender(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  await waitFor(() => {
    expect(view.queryByTestId('workspace'), '登录成功后 children 呈现').not.toBeNull()
  })
  expect(document.getElementById('scrLogin')).toBeNull()
})

test('登录失败错误归一：后端 { code, message } 对象经 AuthContext 透传时不崩溃、在 snackbar 呈现 message', async () => {
  resetAuth({
    login: vi.fn(async () => ({
      success: false as const,
      // 模拟真实后端 AppError 信封经 AuthContext.resolveApiErrorMessage 透传出的运行时对象
      error: { code: 'AUTH_INVALID_CREDENTIALS', message: 'Invalid username or password' } as unknown as string,
    })),
  })
  render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  fireEvent.change(document.getElementById('loginUser')!, { target: { value: 'alice' } })
  fireEvent.change(document.getElementById('loginPass')!, { target: { value: 'wrong' } })
  await act(async () => {
    fireEvent.click(document.getElementById('loginGo')!)
  })
  expect(document.getElementById('snackbar')!.classList.contains('show')).toBe(true)
  expect(document.getElementById('snackText')!.textContent).toBe('Invalid username or password')
})

// ---------------- 4. C21 初始化提交链：客户端校验 / auth.register / 失败 snackbar / 成功进画布 ----------------

test('初始化提交链：校验规则同 SetupForm（空/用户名<3/密码<6/不一致）→ snackbar；有效提交调 auth.register', async () => {
  resetAuth({
    needsSetup: true,
    register: vi.fn(async (u: string) =>
      u === 'taken'
        ? { success: false as const, error: '用户名已被占用' }
        : { success: true as const },
    ),
  })
  const view = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )

  const userEl = () => document.getElementById('setupUser')!
  const passEl = () => document.getElementById('setupPass')!
  const pass2El = () => document.getElementById('setupPass2')!
  const goBtn = () => document.getElementById('setupGo')!

  // 空字段
  fireEvent.click(goBtn())
  expect(mockAuth.register.mock.calls.length).toBe(0)
  expect(document.getElementById('snackbar')!.classList.contains('show')).toBe(true)

  // 用户名 < 3
  fireEvent.change(userEl(), { target: { value: 'ab' } })
  fireEvent.change(passEl(), { target: { value: '123456' } })
  fireEvent.change(pass2El(), { target: { value: '123456' } })
  fireEvent.click(goBtn())
  expect(mockAuth.register.mock.calls.length).toBe(0)
  expect(document.getElementById('snackText')!.textContent ?? '').toMatch(/3/)

  // 密码 < 6
  fireEvent.change(userEl(), { target: { value: 'alice' } })
  fireEvent.change(passEl(), { target: { value: '12345' } })
  fireEvent.change(pass2El(), { target: { value: '12345' } })
  fireEvent.click(goBtn())
  expect(mockAuth.register.mock.calls.length).toBe(0)
  expect(document.getElementById('snackText')!.textContent ?? '').toMatch(/6/)

  // 两次密码不一致
  fireEvent.change(passEl(), { target: { value: '123456' } })
  fireEvent.change(pass2El(), { target: { value: '654321' } })
  fireEvent.click(goBtn())
  expect(mockAuth.register.mock.calls.length).toBe(0)
  expect(document.getElementById('snackbar')!.classList.contains('show')).toBe(true)

  // 服务端拒绝 → snackbar 显示返回错误
  fireEvent.change(userEl(), { target: { value: 'taken' } })
  fireEvent.change(pass2El(), { target: { value: '123456' } })
  await act(async () => {
    fireEvent.click(goBtn())
  })
  expect(mockAuth.register.mock.calls).toStrictEqual([['taken', '123456']])
  expect(document.getElementById('snackText')!.textContent).toBe('用户名已被占用')
  expect(view.queryByTestId('workspace')).toBeNull()

  // 注册成功 → needsSetup=false + user 发布 → children 呈现
  fireEvent.change(userEl(), { target: { value: 'alice' } })
  await act(async () => {
    fireEvent.click(goBtn())
  })
  expect(mockAuth.register.mock.calls[1]).toStrictEqual(['alice', '123456'])

  mockAuth.needsSetup = false
  mockAuth.user = { id: 1, username: 'alice' }
  view.rerender(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  await waitFor(() => {
    expect(view.queryByTestId('workspace')).not.toBeNull()
  })
  expect(document.getElementById('scrLogin')).toBeNull()
})

// ---------------- 5. Esc ⑧：命中回调且不解除鉴权门（裁定④） ----------------

test('Esc ⑧：登录屏打开时按 Esc 只命中 onScrLoginEsc 回调、不摘 .open、不解除门、不落层级分支', () => {
  resetAuth({ isLoading: false, needsSetup: false, user: null })
  const onScrLoginEsc = vi.fn()
  const toCanvas = vi.fn()
  const backToL1 = vi.fn()
  const onDialogClose = vi.fn()

  const view = render(
    <AuthGate>
      <div data-testid="workspace">Workspace</div>
    </AuthGate>,
  )
  // 模拟层级 0 属性存在：验证命中 ⑧ 后立即 return，不会落到 ⑨/⑩
  document.getElementById('canvas')!.setAttribute('data-level', '0')

  uninstallKeyboard = installKeyboard({
    onPalette: vi.fn(),
    onTermNew: vi.fn(),
    onTermSearch: vi.fn(),
    onTermSearchClose: vi.fn(),
    toCanvas,
    backToL1,
    onPaletteClose: vi.fn(),
    onDialogClose,
    onScrLoginEsc,
  })

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))

  expect(onScrLoginEsc.mock.calls.length, 'Esc 只命中 ⑧ 回调恰一次').toBe(1)
  expect(document.getElementById('scrLogin')!.classList.contains('open'), '产品不可 Esc 退出登录门（裁定④）').toBe(true)
  expect(view.queryByTestId('workspace'), '鉴权门未解除').toBeNull()
  expect(toCanvas.mock.calls.length, '不落到层级分支').toBe(0)
  expect(backToL1.mock.calls.length, '不落到层级分支').toBe(0)
  expect(onDialogClose.mock.calls.length).toBe(0)
})
