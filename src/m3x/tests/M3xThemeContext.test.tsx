import assert from 'node:assert/strict'

import { act, renderHook } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, test, vi } from 'vitest'

import { useM3xTheme } from '@/m3x/context/M3xThemeContext'
import { M3xThemeProvider } from '@/m3x/context/M3xThemeProvider'
import { THEMES, normalizeTheme } from '@/m3x/theme'
import { readUserPreference, resetUserPreferences, writeUserPreference } from '@/shared/userSettings'

const wrapper = ({ children }: { children?: React.ReactNode }) =>
  React.createElement(M3xThemeProvider, null, children)

const renderTheme = () => renderHook(() => useM3xTheme(), { wrapper })

const storedTheme = () => readUserPreference<unknown>('theme', null)
const seedStoredTheme = (value: unknown) => writeUserPreference('theme', value)

beforeEach(() => {
  vi.useFakeTimers()
  // 推进定时器会触发偏好存储向服务端的防抖同步；jsdom 里没有可用的 URL，让它安静地挂着
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  localStorage.clear()
  // 偏好存储是模块级单例：不重置的话，上一个用例的写入会漏进下一个
  resetUserPreferences()
  document.documentElement.setAttribute('data-theme', 'spring')
  document.body.classList.remove('theming')
})

afterEach(() => {
  document.body.classList.remove('theming')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('normalizeTheme：四套主题原样返回，其它一切都回退到 spring（旧壳的 light / dark / system 也在内）', () => {
  for (const theme of THEMES) assert.equal(normalizeTheme(theme), theme)
  for (const legacy of ['light', 'dark', 'system', 'neon', '', null, undefined, 0, {}]) {
    assert.equal(normalizeTheme(legacy), 'spring', `should migrate ${JSON.stringify(legacy)}`)
  }
})

test('已保存的是新主题：直接采用，并且不回写（不是用户在本设备上做的选择就不该覆盖别的设备）', () => {
  seedStoredTheme('sky')
  const { result } = renderTheme()
  assert.equal(result.current.theme, 'sky')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'sky')
  assert.equal(storedTheme(), 'sky')
  assert.ok(!document.body.classList.contains('theming'), '首帧不播过渡：页面刚出现时不该有全页过渡')
})

test('已保存的是旧壳的 dark：迁移为 spring，并把迁移结果写回偏好存储', () => {
  seedStoredTheme('dark')
  const { result } = renderTheme()
  assert.equal(result.current.theme, 'spring')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'spring')
  assert.equal(storedTheme(), 'spring')
})

test('从未设置过主题：采用 spring，但不往存储里写', () => {
  const { result } = renderTheme()
  assert.equal(result.current.theme, 'spring')
  assert.equal(storedTheme(), null)
})

test('setTheme：换主题时写入存储，body 加 .theming，420ms 后移除（SSOT L2759–2766）', () => {
  const { result } = renderTheme()
  act(() => result.current.setTheme('lime'))
  assert.equal(result.current.theme, 'lime')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'lime')
  assert.equal(storedTheme(), 'lime')
  assert.ok(document.body.classList.contains('theming'), 'the theme transition class is on during the switch')

  act(() => vi.advanceTimersByTime(419))
  assert.ok(document.body.classList.contains('theming'), 'still on just before the 420ms mark')
  act(() => vi.advanceTimersByTime(1))
  assert.ok(!document.body.classList.contains('theming'), 'removed at 420ms')
})

test('别处写入的偏好（其它标签页或设备同步过来的）会被跟上', () => {
  seedStoredTheme('sky')
  const { result } = renderTheme()
  act(() => writeUserPreference('theme', 'lilac'))
  assert.equal(result.current.theme, 'lilac')
  assert.equal(document.documentElement.getAttribute('data-theme'), 'lilac')
})
