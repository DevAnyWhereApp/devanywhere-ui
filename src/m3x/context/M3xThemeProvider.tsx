import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { M3xThemeContext } from '@/m3x/context/M3xThemeContext'
import { applyThemeToDocument, normalizeTheme, type M3xTheme } from '@/m3x/theme'
import { readUserPreference, subscribeToUserPreferences, writeUserPreference } from '@/shared/userSettings'

// 偏好存储是真相源；旧壳留下的值归一成默认主题
const readStoredTheme = (): M3xTheme => normalizeTheme(readUserPreference<unknown>('theme', null))

// 新壳的主题引擎：四套浅色主题，<html data-theme> 是切片里全部主题选择器的挂钩。
export const M3xThemeProvider = ({ children }: { children: ReactNode }) => {
  // 同步读偏好镜像，首次渲染就是正确的主题（m3x.html 的首帧脚本已经先写好了 data-theme）
  const [theme, setThemeState] = useState<M3xTheme>(readStoredTheme)
  const [initialTheme] = useState(theme)
  // 只在 effect 里读写，不在渲染期间读 ref：标记首次渲染那一次 effect 不播过渡
  const skipTransitionOnce = useRef(true)

  useEffect(() => {
    applyThemeToDocument(initialTheme, { animate: false })
    // 只有旧值被迁移才回写：不是用户在本设备上做的选择，不该覆盖别的设备上的真实选择
    const stored = readUserPreference<unknown>('theme', null)
    if (stored != null && stored !== initialTheme) {
      writeUserPreference('theme', initialTheme)
    }
  }, [initialTheme])

  // 之后的主题变化（本标签页切换，或从别处同步过来）带上全页过渡；首次渲染不走这里
  useEffect(() => {
    if (skipTransitionOnce.current) {
      skipTransitionOnce.current = false
      return
    }
    applyThemeToDocument(theme, { animate: true })
  }, [theme])

  // 别处写入了偏好（其它标签页、其它设备同步）：跟上
  useEffect(() => subscribeToUserPreferences(() => setThemeState(readStoredTheme())), [])

  const setTheme = useCallback((next: M3xTheme) => {
    writeUserPreference('theme', next)
    setThemeState(next)
  }, [])

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme])

  return <M3xThemeContext.Provider value={value}>{children}</M3xThemeContext.Provider>
}
