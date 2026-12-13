// src/m3x/tests/settingsAgentsRows.test.tsx —— R-13②（2026-12-12）：AgentsPane 行渲染与
// 真值状态章的单元契约。AgentsPane 是纯展示组件（一切可变文本/取值都是 props）——对账路径
// 喂设计稿字面（SettingsDialogDemo 播种，fixture parity 是硬判据），产品路径喂
// useMcpServers / useProviderSkills / providerAuthStatus 的映射（SettingsDialog 的
// AgentsPaneLive 桥，集成面在 settingsDialog.test.tsx）。本文件钉：
//   1) 行渲染的 DOM 词汇（switch 形状 / 图标位 / 改删 affordance / 空态「—」/ pending 不落「—」）；
//   2) 两枚真值状态章的条件渲染（sourceInjected / subscriptionOverrideVariable，缺席 = 行不渲染）；
//   3) 账户行标题 prop（原写死「Claude」的 K3 附带项）。
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

import { AgentsPane } from '@/m3x/settings/panes'
import type { SettingsMcpRow, SettingsSkillRow } from '@/m3x/settings/panes'

const baseProps = {
  pills: [{ prov: 'claude', label: 'Claude', icon: 'i-claude', authed: true }],
  activeProv: 'claude',
  onProvChange: () => {},
  sub: 'mcp' as const,
  onSubChange: () => {},
  accountTitle: 'Claude',
  accountLine: '登录为 user@example.dev · 订阅 Pro',
  accountAuthed: true,
}

const DEMO_MCP_ROWS: SettingsMcpRow[] = [
  { key: 'd1', icon: 'i-github', name: 'github-mcp', sub: '已连接 · 12 个工具 · scope: user', switchOn: true, switchLabel: '启用 github-mcp' },
  { key: 'd2', icon: 'i-folder', name: 'filesystem-mcp', sub: '未启用 · scope: project', switchOn: false, switchLabel: '启用 filesystem-mcp' },
]

afterEach(() => {
  cleanup()
})

test('对账形状的行：图标位 + 副文案 + 启用开关（aria-checked true/false 逐字）', () => {
  render(<AgentsPane {...baseProps} mcpRows={DEMO_MCP_ROWS} skillRows={[]} />)
  const rows = document.querySelectorAll('[data-subpane="mcp"] .set-row')
  expect(rows.length).toBe(2)
  expect(rows[0]!.querySelector('.ic-l use')!.getAttribute('href')).toBe('#i-github')
  expect(rows[0]!.querySelector('.rn')!.textContent).toBe('github-mcp')
  expect(rows[0]!.querySelector('.rs')!.textContent).toBe('已连接 · 12 个工具 · scope: user')
  const on = rows[0]!.querySelector('button.switch')!
  expect(on.className).toBe('switch on')
  expect(on.getAttribute('aria-checked')).toBe('true')
  expect(on.getAttribute('aria-label')).toBe('启用 github-mcp')
  const off = rows[1]!.querySelector('button.switch')!
  expect(off.className).toBe('switch')
  expect(off.getAttribute('aria-checked')).toBe('false')
})

test('产品形状的行：无图标位无开关，editable/deletable 行带改删 affordance 且回调带行 key', () => {
  const onEdit = vi.fn()
  const onDelete = vi.fn()
  const realRows: SettingsMcpRow[] = [
    { key: 'user:global:context7', name: 'context7', sub: 'stdio · scope: user', editable: true, deletable: true },
    { key: 'project:/w:devanywhere-browser', name: 'devanywhere-browser', sub: 'http · scope: project', editable: false, deletable: false },
  ]
  render(<AgentsPane {...baseProps} mcpRows={realRows} skillRows={[]} onEditMcp={onEdit} onDeleteMcp={onDelete} />)
  const rows = document.querySelectorAll('[data-subpane="mcp"] .set-row')
  expect(rows.length).toBe(2)
  expect(rows[0]!.querySelector('.ic-l'), '真实数据无图标位 → 不渲染图标').toBeNull()
  expect(rows[0]!.querySelector('button.switch'), '无启用出口 → 行不带假开关').toBeNull()
  const edit = rows[0]!.querySelector('button[aria-label="编辑 context7"]')!
  const del = rows[0]!.querySelector('button[aria-label="删除 context7"]')!
  fireEvent.click(edit)
  fireEvent.click(del)
  expect(onEdit.mock.calls).toStrictEqual([['user:global:context7']])
  expect(onDelete.mock.calls).toStrictEqual([['user:global:context7']])
  // devanywhere-* 托管行（旧壳 isManagedServer 同谓词）：只读，无改删钮
  expect(rows[1]!.querySelector('button[aria-label^="编辑"]')).toBeNull()
  expect(rows[1]!.querySelector('button[aria-label^="删除"]')).toBeNull()
})

test('Skills 行：无改删出口（BLOCKED）→ 产品行零 affordance；空 + 非 pending = 「—」空态，pending 不落', () => {
  const rows: SettingsSkillRow[] = [{ key: 'k1', name: 'commit-helper', sub: '生成提交说明 · scope: user' }]
  const { rerender } = render(<AgentsPane {...baseProps} sub="skills" mcpRows={[]} skillRows={rows} />)
  const pane = () => document.querySelector('[data-subpane="skills"]')!
  expect(pane().querySelectorAll('.set-row').length, '拖入行 + 1 真实行').toBe(2)
  expect(pane().querySelector('.icon-btn'), '技能行无删除出口，不渲染假 affordance').toBeNull()
  expect(pane().textContent).toContain('commit-helper')

  rerender(<AgentsPane {...baseProps} sub="skills" mcpRows={[]} skillRows={[]} skillsPending />)
  expect(pane().textContent, '加载中不落「—」（不提前声称空）').not.toContain('—')
  rerender(<AgentsPane {...baseProps} sub="skills" mcpRows={[]} skillRows={[]} />)
  expect(pane().textContent, '加载完真空 = 「—」空态').toContain('—')
})

test('MCP 空态同款：空 + 非 pending = 「—」，pending 不落', () => {
  const { rerender } = render(<AgentsPane {...baseProps} mcpRows={[]} skillRows={[]} mcpPending />)
  const pane = () => document.querySelector('[data-subpane="mcp"]')!
  expect(pane().textContent).not.toContain('—')
  rerender(<AgentsPane {...baseProps} mcpRows={[]} skillRows={[]} />)
  expect(pane().textContent).toContain('—')
})

test('两枚真值状态章：真值在场才渲染，缺席 = 行不渲染（不显示假状态）', () => {
  const { rerender } = render(
    <AgentsPane {...baseProps} sub="account" mcpRows={[]} skillRows={[]} sourceInjected subscriptionOverrideVariable="ANTHROPIC_AUTH_TOKEN" />,
  )
  const pane = () => document.querySelector('[data-subpane="account"]')!
  const injected = [...pane().querySelectorAll('.set-row')].find((row) => row.textContent!.includes('来源注入可用'))!
  expect(injected.querySelector('.statuschip.ok')!.textContent).toBe('可用')
  const override = [...pane().querySelectorAll('.set-row')].find((row) => row.textContent!.includes('订阅被 API key 覆盖'))!
  expect(override.querySelector('.rs')!.textContent, '变量位用真值').toBe('检测到 ANTHROPIC_AUTH_TOKEN，订阅额度将被绕过')
  expect(override.querySelector('.statuschip.warn')!.textContent).toBe('注意')

  rerender(<AgentsPane {...baseProps} sub="account" mcpRows={[]} skillRows={[]} />)
  expect(pane().textContent, '两行缺席时不渲染（产品不显示假状态）').not.toContain('来源注入可用')
  expect(pane().textContent).not.toContain('订阅被 API key 覆盖')
})

test('账户行标题来自 prop（对账 = 设计稿字面「Claude」；产品 = 随胶囊的 provider label）', () => {
  const { rerender } = render(<AgentsPane {...baseProps} sub="account" mcpRows={[]} skillRows={[]} />)
  expect(document.querySelector('[data-subpane="account"] .rn')!.textContent).toBe('Claude')
  rerender(<AgentsPane {...baseProps} sub="account" accountTitle="Kimi" mcpRows={[]} skillRows={[]} />)
  expect(document.querySelector('[data-subpane="account"] .rn')!.textContent).toBe('Kimi')
})
