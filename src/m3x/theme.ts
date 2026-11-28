// 四套浅色主题（SSOT L18–68）。没有暗色，也不跟随系统：旧壳的 light / dark / system 一律迁到 spring（计划 DEC-03）。
export type M3xTheme = 'spring' | 'sky' | 'lime' | 'lilac'

export const THEMES = ['spring', 'sky', 'lime', 'lilac'] as const

export const DEFAULT_THEME: M3xTheme = 'spring'

// 任何存储值归一成四套主题之一；不认识的（含旧壳留下的值）回退到默认主题
export function normalizeTheme(value: unknown): M3xTheme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value) ? (value as M3xTheme) : DEFAULT_THEME
}

// SSOT L2759–2766 的 setTheme：写 <html data-theme>；换主题时给 body 加 .theming 让全页过渡，420ms 后摘掉。
// animate=false 用于首帧：页面刚出现时不该有一次过渡。
export function applyThemeToDocument(theme: M3xTheme, options: { animate: boolean }): void {
  document.documentElement.setAttribute('data-theme', theme)
  if (!options.animate) return
  document.body.classList.add('theming')
  window.setTimeout(() => document.body.classList.remove('theming'), 420)
}
