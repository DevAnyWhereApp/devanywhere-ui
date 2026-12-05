// src/m3x/overlays/LoginScreen.tsx —— 第 7 期任务 5（= §7.5 任务 7.4）：登录屏与 C21 首账户初始化卡。
//
// DOM 契约（组件零样式；全部视觉样式来自切片 s16-login.css 与 s22-sup.css）：
// - mode="login"：逐元素转录 SSOT L1731–1741（#scrLogin > .login-card：.login-brand / .t-headline /
//   .login-sub / 两浮动标签 .field（#loginUser、#loginPass + .icon-btn.trail 眼睛切换）/ #loginGo /
//   .login-foot 版本号）。静态中文逐字取自 SSOT（第 3 期裁定①）。
// - mode="setup"：逐元素转录 sup-01 L2210–2220（#scrLogin > .login-card.sup[role="main"]：多 .login-steps
//   「创建账户 → 进入画布」与第三字段 #setupPass2 确认密码，提交钮 #setupGo「创建并进入」）。
//
// 行为对齐旧壳 LoginForm / SetupForm：
// - 不包额外 <form>（否则破坏 W1 逐元素结构），回车与点击提交钮走同一 handleSubmit；
// - 登录空字段与初始化四条校验（空 / 用户名 <3 / 密码 <6 / 两次密码不一致，与 SetupForm.tsx:28-46 同构）
//   与服务端失败统一经 onError（AuthGate 传入 showSnackbar）反馈——SSOT 登录卡无独立错误槽位。
import { useState, type KeyboardEvent, type ReactNode } from 'react'

import { APP_VERSION } from '@/shared/constants'
import { cx } from '@/m3x/ui/cx'

export type LoginScreenMode = 'login' | 'setup'

export type AuthSubmitResult = { success: true } | { success: false; error: string }

export type LoginScreenProps = {
  open: boolean
  mode: LoginScreenMode
  /** 版本号（不含前导 v）；缺省取构建期 APP_VERSION，非构建环境兜底 '3.49.0'（SSOT 字面量）。 */
  version?: string
  onLogin?: (username: string, password: string) => Promise<AuthSubmitResult>
  onRegister?: (username: string, password: string) => Promise<AuthSubmitResult>
  /** 校验失败或提交失败回调（产品由 AuthGate 传入 showSnackbar）。 */
  onError?: (message: string) => void
  /** 可选插槽：AuthGate 将 FeedbackHost 置于 #scrLogin 叠层上下文内，避免 #scrLogin(z:210)
   *  遮盖 .snackbar(z:200)；对账固定装置不传，DOM 与 SSOT / sup-01 逐元素一致。 */
  children?: ReactNode
}

function validateSetupFields(username: string, password: string, confirmPassword: string): string | null {
  if (!username.trim() || !password || !confirmPassword) {
    return '请填写所有字段。'
  }
  if (username.trim().length < 3) {
    return '用户名至少需要 3 个字符。'
  }
  if (password.length < 6) {
    return '密码至少需要 6 个字符。'
  }
  if (password !== confirmPassword) {
    return '密码不匹配'
  }
  return null
}

function LoginCard({
  version,
  onLogin,
  onError,
}: {
  version: string
  onLogin?: (username: string, password: string) => Promise<AuthSubmitResult>
  onError?: (message: string) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (submitting) return
    const trimmed = username.trim()
    if (!trimmed || !password) {
      onError?.('请填写所有字段')
      return
    }
    if (!onLogin) return
    setSubmitting(true)
    try {
      const result = await onLogin(trimmed, password)
      if (!result.success) {
        onError?.(result.error)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const eyeLabel = showPassword ? '隐藏密码' : '显示密码'

  return (
    <div className="login-card">
      <div className="login-brand">
        <div className="cv-logo"><svg className="ic"><use href="#i-logo" /></svg></div>
        <div className="bn">DevAnyWhere</div>
      </div>
      <div className="t-headline">欢迎回来</div>
      <div className="login-sub">登录您的 DevAnyWhere 账户</div>
      <div className="field">
        <input
          type="text"
          id="loginUser"
          name="username"
          placeholder=" "
          autoComplete="username"
          aria-label="用户名"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          onKeyDown={onInputKeyDown}
          disabled={submitting}
        />
        <label htmlFor="loginUser">用户名</label>
      </div>
      <div className="field">
        <input
          type={showPassword ? 'text' : 'password'}
          id="loginPass"
          name="password"
          placeholder=" "
          autoComplete="current-password"
          aria-label="密码"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={onInputKeyDown}
          disabled={submitting}
        />
        <label htmlFor="loginPass">密码</label>
        <button
          type="button"
          className="icon-btn trail"
          aria-label={eyeLabel}
          title={eyeLabel}
          onClick={() => setShowPassword((prev) => !prev)}
        >
          <svg className="ic s20"><use href="#i-eye" /></svg>
        </button>
      </div>
      <button
        type="button"
        className="btn btn-filled"
        style={{ width: '100%' }}
        id="loginGo"
        disabled={submitting}
        onClick={() => void handleSubmit()}
      >
        <svg className="ic"><use href="#i-lock" /></svg>登录
      </button>
      <div className="login-foot">
        <span className="login-note">登录仅在「设置 → 安全 → 需要登录」开启后出现；首次使用先进入单用户初始化（创建账户）。</span>
        <span className="t-body-s mono" style={{ color: 'var(--on-surface-var)' }}>v{version}</span>
      </div>
    </div>
  )
}

function SetupCard({
  version,
  onRegister,
  onError,
}: {
  version: string
  onRegister?: (username: string, password: string) => Promise<AuthSubmitResult>
  onError?: (message: string) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (submitting) return
    const validationError = validateSetupFields(username, password, confirmPassword)
    if (validationError) {
      onError?.(validationError)
      return
    }
    if (!onRegister) return
    setSubmitting(true)
    try {
      const result = await onRegister(username.trim(), password)
      if (!result.success) {
        onError?.(result.error)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const eyeLabel = showPassword ? '隐藏密码' : '显示密码'

  return (
    <div className="login-card sup" role="main">
      <div className="login-brand">
        <div className="cv-logo"><svg className="ic"><use href="#i-logo" /></svg></div>
        <div className="bn">DevAnyWhere</div>
      </div>
      <div className="t-headline">创建你的账户</div>
      <div className="login-sub">第一次使用，先建一个账户。这一步只做一次。</div>
      <div className="login-steps" aria-label="进度">
        <span className="ls on">创建账户</span>
        <span className="ls-sep" />
        <span className="ls">进入画布</span>
      </div>
      <div className="field">
        <input
          type="text"
          id="setupUser"
          name="username"
          placeholder=" "
          autoComplete="username"
          aria-label="用户名"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          onKeyDown={onInputKeyDown}
          disabled={submitting}
        />
        <label htmlFor="setupUser">用户名</label>
      </div>
      <div className="field">
        <input
          type={showPassword ? 'text' : 'password'}
          id="setupPass"
          name="password"
          placeholder=" "
          autoComplete="new-password"
          aria-label="密码"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={onInputKeyDown}
          disabled={submitting}
        />
        <label htmlFor="setupPass">密码</label>
        <button
          type="button"
          className="icon-btn trail"
          aria-label={eyeLabel}
          title={eyeLabel}
          onClick={() => setShowPassword((prev) => !prev)}
        >
          <svg className="ic s20"><use href="#i-eye" /></svg>
        </button>
      </div>
      <div className="field">
        <input
          type="password"
          id="setupPass2"
          name="confirmPassword"
          placeholder=" "
          autoComplete="new-password"
          aria-label="确认密码"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onKeyDown={onInputKeyDown}
          disabled={submitting}
        />
        <label htmlFor="setupPass2">确认密码</label>
      </div>
      <button
        type="button"
        className="btn btn-filled"
        style={{ width: '100%' }}
        id="setupGo"
        disabled={submitting}
        onClick={() => void handleSubmit()}
      >
        <svg className="ic"><use href="#i-check" /></svg>创建并进入
      </button>
      <div className="login-foot">
        <span className="login-note">之后可以在「设置 → 安全 → 需要登录」里开启登录保护。</span>
        <span className="t-body-s mono" style={{ color: 'var(--on-surface-var)' }}>v{version}</span>
      </div>
    </div>
  )
}

export function LoginScreen({
  open,
  mode,
  version,
  onLogin,
  onRegister,
  onError,
  children,
}: LoginScreenProps) {
  const resolvedVersion = version ?? (APP_VERSION || '3.49.0')

  return (
    <section id="scrLogin" className={cx(open && 'open')}>
      {mode === 'setup' ? (
        <SetupCard key="setup" version={resolvedVersion} onRegister={onRegister} onError={onError} />
      ) : (
        <LoginCard key="login" version={resolvedVersion} onLogin={onLogin} onError={onError} />
      )}
      {children}
    </section>
  )
}
