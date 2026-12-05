// src/m3x/tests/fixtureGate.test.tsx —— 固定装置的 DEV 门（DesignFixtureRoute，任务 7 附带项）。
// 任务 6 评审留下的 Minor：门在渲染期重读 location.search——导航引擎的动作会 push 新路径
// （/project/:id 等，query 不随 push 保留，见 useM3xNav 的 routeToUrl），之后任何重渲染
// （如窗口尺寸变化触发 M3xApp 重渲染）都会把固定装置换成真实外壳。
// 修复口径：与任务 6 对 DesignFixturePage 的 URL 参数处理一致——「是不是固定装置」在模块求值时
// 定格一次。本文件用 resetModules + 动态 import 让模块级判定随每个用例重新求值。
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

const REAL_SHELL = <div data-testid="real-shell">真实外壳</div>

const view = (children: ReactNode) => (
  <MemoryRouter initialEntries={['/project/dui']}>
    <DesignFixtureGate>{children}</DesignFixtureGate>
  </MemoryRouter>
)

// 每个用例先写好 URL 再动态 import：模块求值时读到的就是该用例的 location.search
// （resetModules 让模块级判定随每个用例重新求值；afterEach 再把 URL 复位）。
async function importGate() {
  vi.resetModules()
  const mod = await import('@/m3x/fixture/DesignFixtureRoute')
  return mod.DesignFixture
}

let DesignFixtureGate: (props: { children: ReactNode }) => ReactNode

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  document.documentElement.removeAttribute('data-design-fixture')
  document.documentElement.removeAttribute('data-theme')
})

test('?__design=1：门在模块求值时定格——导航 push 掉 query 后的重渲染不把固定装置换成真实外壳', async () => {
  history.replaceState(null, '', '/m3x.html?__design=1')
  DesignFixtureGate = await importGate()
  const { rerender } = render(view(REAL_SHELL))

  // 固定装置页懒加载完成：出现产品根 #canvas（真实外壳分支只有 real-shell，没有 #canvas）。
  // resetModules 之后固定装置页的整张模块图要重新求值，首次挂载会超过 waitFor 的默认 1s；
  // 各期不断往固定装置里加组件（第 7 期任务 2 起还有设置对话框的旧 hooks 链：states.tsx →
  // SettingsDialog → useSettingsController/api/auth），重求值越来越慢——单文件冷跑首挂实测
  // 8.6s（2026-12-05，p5 树），多代理并发时段整机负载高时更久。等待预算 4000 → 15000，vitest 的
  // 用例级超时（缺省 5000）放宽到 20000：只放宽墙钟，不放宽断言。
  await waitFor(() => expect(document.querySelector('#canvas')).not.toBeNull(), { timeout: 15000 })
  expect(screen.queryByTestId('real-shell')).toBeNull()

  // 导航引擎 push 新路径（/project/dui）——query 不随 push 保留；此后窗口尺寸变化触发重渲染
  history.replaceState(null, '', '/m3x.html/project/dui')
  rerender(view(REAL_SHELL))

  // 修复前：门在渲染期重读 location.search 得到 null → 固定装置被换成真实外壳（本断言失败）
  expect(screen.queryByTestId('real-shell'), 'push 掉 query 后重渲染仍必须是固定装置页').toBeNull()
  expect(document.querySelector('#canvas')).not.toBeNull()
  expect(document.documentElement.getAttribute('data-design-fixture')).toBe('1')
}, 20000)

test('模块求值时没有 __design=1：同样定格——之后补上 query 也不会变成固定装置', async () => {
  history.replaceState(null, '', '/m3x.html')
  DesignFixtureGate = await importGate()
  const { rerender } = render(view(REAL_SHELL))
  expect(screen.getByTestId('real-shell')).not.toBeNull()

  history.replaceState(null, '', '/m3x.html?__design=1')
  rerender(view(REAL_SHELL))

  expect(screen.getByTestId('real-shell'), '定格为真实外壳后，query 后补不翻转').not.toBeNull()
  expect(document.querySelector('#canvas')).toBeNull()
})
