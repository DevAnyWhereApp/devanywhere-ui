// src/m3x/overlays/AuthGate.tsx —— 第 7 期任务 5（= §7.5 任务 7.4）：m3x 鉴权门。
// 门序严格同构 ProtectedRoute.tsx:14-34（只读消费 AuthContext / AuthLoadingScreen / IS_PLATFORM，
// 不改动逻辑层）：
//   1. isLoading → 现成 AuthLoadingScreen（过渡件，无对账状态）；
//   2. IS_PLATFORM → 直放 children；
//   3. needsSetup → #scrLogin.open + C21 初始化卡（.login-card.sup），并在 #canvas 上设
//      data-sup="c21-setup"（PROP-007 裁定沿用，离开时清理）；
//   4. !user → #scrLogin.open + 登录卡（.login-card）；
//   5. 其余（user 就绪）→ children。
// 登录/初始化校验与服务端错误走批 4 统一反馈 showSnackbar；FeedbackHost 置于 LoginScreen 插槽内
// （在 #scrLogin z-index:210 叠层上下文内，使 .snackbar z-index:200 位于登录背景与卡片之上、不被遮盖）。
import { useCallback, useEffect, useRef, type ReactNode } from 'react'

import AuthLoadingScreen from '@/modules/auth/AuthLoadingScreen'
import { useAuth } from '@/modules/auth/context/AuthContext'
import { IS_PLATFORM } from '@/shared/utils'
import { FeedbackHost, showSnackbar } from '@/m3x/overlays/feedback'
import { LoginScreen } from '@/m3x/overlays/LoginScreen'
import { CanvasRoot, type Size } from '@/m3x/shell/CanvasRoot'
import { useWindowSize } from '@/m3x/shell/useWindowSize'

export type AuthGateProps = {
  size?: Size
  children: ReactNode
}

// 后端 AppError 响应体为 { success: false, error: { code, message } }，只读消费的 AuthContext
// resolveApiErrorMessage 直接返回 payload.error（运行时可能是 { code, message } 对象而非 string）。
// 不改逻辑层（AuthContext 只读），在消费边界把错误归一成可渲染字符串，避免 React 渲染对象崩溃。
function normalizeAuthError(err: unknown, fallback = '操作失败，请重试'): string {
  if (typeof err === 'string') return err
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg.length > 0) return msg
  }
  return fallback
}

export function AuthGate({ size, children }: AuthGateProps) {
  const { user, isLoading, needsSetup, error, login, register } = useAuth()
  const windowSize = useWindowSize()
  const effectiveSize = size ?? windowSize

  // PROP-007：C21 首账户初始化态成立时在 #canvas 上如实设 data-sup="c21-setup"，不成立时清理。
  const showSetup = !isLoading && !IS_PLATFORM && needsSetup
  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!canvas) return
    if (showSetup) {
      canvas.setAttribute('data-sup', 'c21-setup')
      return () => {
        if (canvas.getAttribute('data-sup') === 'c21-setup') {
          canvas.removeAttribute('data-sup')
        }
      }
    }
    if (canvas.getAttribute('data-sup') === 'c21-setup') {
      canvas.removeAttribute('data-sup')
    }
    return undefined
  }, [showSetup])

  // 登录/注册提交失败由 notifyError 立即弹 snackbar；401 会话过期等由 AuthContext 写入的
  // error 在门关闭态经 effect 补弹一次，以 lastNotifiedErrorRef 去重避免同一次提交重复触发。
  const lastNotifiedErrorRef = useRef<string | null>(null)
  const notifyError = useCallback((message: unknown) => {
    const text = normalizeAuthError(message)
    lastNotifiedErrorRef.current = text
    showSnackbar(text)
  }, [])

  useEffect(() => {
    if (isLoading || IS_PLATFORM || (!needsSetup && user)) {
      lastNotifiedErrorRef.current = null
      return
    }
    if (error) {
      const text = normalizeAuthError(error)
      if (text !== lastNotifiedErrorRef.current) {
        lastNotifiedErrorRef.current = text
        showSnackbar(text)
      }
    }
  }, [error, isLoading, needsSetup, user])

  if (isLoading) {
    return <AuthLoadingScreen />
  }

  if (IS_PLATFORM) {
    return <>{children}</>
  }

  if (needsSetup) {
    return (
      <CanvasRoot size={effectiveSize}>
        <LoginScreen open mode="setup" onRegister={register} onError={notifyError}>
          <FeedbackHost />
        </LoginScreen>
      </CanvasRoot>
    )
  }

  if (!user) {
    return (
      <CanvasRoot size={effectiveSize}>
        <LoginScreen open mode="login" onLogin={login} onError={notifyError}>
          <FeedbackHost />
        </LoginScreen>
      </CanvasRoot>
    )
  }

  return <>{children}</>
}
