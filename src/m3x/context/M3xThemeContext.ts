import { createContext, useContext } from 'react'

import type { M3xTheme } from '@/m3x/theme'

export type M3xThemeContextValue = {
  theme: M3xTheme
  setTheme: (theme: M3xTheme) => void
}

export const M3xThemeContext = createContext<M3xThemeContextValue | null>(null)

export const useM3xTheme = () => {
  const context = useContext(M3xThemeContext)
  if (!context) {
    throw new Error('useM3xTheme must be used within an M3xThemeProvider')
  }
  return context
}
