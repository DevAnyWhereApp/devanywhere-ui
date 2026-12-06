// src/m3x/tests/supState.test.tsx —— 任务 8：补稿件状态属性 data-sup（补充说明 §1.1 裁定 1）。
// supStateFor 是纯函数：路由 + 星座列表 + pane → 当前成立的补稿件状态 id（或 null）。成立条件
// （补充说明 §1.1）：c24-l2 ⟺ 0 项目且画布层；c24-l1 ⟺ 当前项目会话数为 0；c24-chat ⟺
// /session/:id 指向的会话不存在或已归档；c24-transcript ⟺ 会话存在且 0 条消息且 pane 为 chat。
// useSupState 把它如实写到 #canvas[data-sup]：成立设属性、不成立摘掉（s22-sup.css 的全部状态规则
// 以这个属性为作用域；CSS 一字不改，对账两侧用同一机制）。override 仅固定装置用（c24-chat 的
// 演示会话存在，状态按 URL 声明强制——报告「裁定」一节）。
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'

import { supStateFor, useSupState, type SupStateId } from '@/m3x/shell/supState'
import type { ConstellationVM, NodeVM } from '@/m3x/viewmodels'

afterEach(cleanup)

const vm = (n: Partial<NodeVM> & Pick<NodeVM, 'id' | 'title' | 'provider' | 'st'>): NodeVM => ({
  icon: n.provider === 'claude' ? 'i-claude' : 'i-zcode',
  unread: 0,
  msgs: 0,
  accent: 0,
  nx: 12,
  ny: 18,
  summary: '',
  ...n,
})

const DUI: ConstellationVM = {
  id: 'dui',
  name: 'devanywhere-ui',
  accent: 0,
  x: 3,
  y: 10,
  w: 52,
  h: 64,
  sessions: [vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', msgs: 42 })],
}

const routeOf = (r: { name: string; projectId?: string; sessionId?: string }) => r as never

test('c24-l2：画布层且 0 个项目', () => {
  expect(supStateFor([], routeOf({ name: 'canvas' }), 'chat')).toBe('c24-l2')
})

test('c24-l2 不成立：画布层但有项目', () => {
  expect(supStateFor([DUI], routeOf({ name: 'canvas' }), 'chat')).toBeNull()
})

test('c24-l1：项目层且当前项目 0 个会话', () => {
  const empty = { ...DUI, sessions: [] }
  expect(supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat')).toBe('c24-l1')
})

test('c24-l1 不成立：项目层但有会话', () => {
  expect(supStateFor([DUI], routeOf({ name: 'project', projectId: 'dui' }), 'chat')).toBeNull()
})

test('c24-l1 不成立（任务 8b 预裁口径）：0 活动会话但有归档——空态卡只在活动与归档都为 0 时出现', () => {
  const empty = { ...DUI, sessions: [] }
  const archivedCount = (projectId: string) => (projectId === 'dui' ? 2 : 0)
  expect(supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat', archivedCount)).toBeNull()
  // 归档计数按项目取：别的项目不受影响（0 活动且 0 归档 → c24-l1 照常成立）
  expect(supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat')).toBe('c24-l1')
})

test('c18-search-*（任务 8b）：产品成立条件 = ⌘K 面板开且处于对应模式，经 useSupState 的 override 通道（c28 族先例）', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ override }: { override?: SupStateId }) => {
    useSupState({ projects: [DUI], route: routeOf({ name: 'canvas' }), pane: 'chat', override })
    return null
  }
  // 面板开且处于模式：override 如实写（App 把 paletteOpen+mode 折成 override 传入）
  render(<Probe override="c18-search-archived" />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c18-search-archived')
  // 关闭 / 画布节点模式：override 缺省 → 如实回计算态（画布层有项目 → 摘掉）
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c18-search-archived"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '模式不成立时如实回计算态').toBeNull()
})

test('c24-chat：会话路由指向不存在的会话', () => {
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'nope' }), 'chat')).toBe('c24-chat')
})

test('c24-chat：0 个项目时的会话深链同样不存在', () => {
  expect(supStateFor([], routeOf({ name: 'session', sessionId: 'nope' }), 'chat')).toBe('c24-chat')
})

test('c24-transcript：会话存在、0 条消息、pane 为 chat', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat')).toBe('c24-transcript')
})

test('c24-transcript 不成立：pane 不是 chat', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'term')).toBeNull()
})

test('两个都成立时不存在：条件按路由互斥（c24-l2 只看 canvas，c24-l1 只看 project）', () => {
  // 0 项目 + 会话深链：c24-chat 成立（会话不存在），c24-l2 不成立（路由不是画布）——单值返回
  const got = supStateFor([], routeOf({ name: 'session', sessionId: 'nope' }), 'chat')
  expect(got).toBe('c24-chat')
})

test('useSupState：成立时在 #canvas 上设 data-sup，不成立时摘掉', () => {
  document.body.innerHTML = '<div id="canvas" data-size="expanded"></div>'
  const Probe = ({ args, override }: { args: Parameters<typeof supStateFor>; override?: SupStateId }) => {
    useSupState({ projects: args[0], route: args[1], pane: args[2], override })
    return null
  }
  const empty: [never, never, never] = [[], routeOf({ name: 'canvas' }), 'chat'] as never
  render(<Probe args={empty} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c24-l2')

  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c24-l2"></div>'
  const withProj: [never, never, never] = [[DUI], routeOf({ name: 'canvas' }), 'chat'] as never
  render(<Probe args={withProj} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '状态不成立时摘掉').toBeNull()

  cleanup()
  document.body.innerHTML = '<div id="canvas"></div>'
  const missing: [never, never, never] = [[DUI], routeOf({ name: 'session', sessionId: 'nope' }), 'chat'] as never
  render(<Probe args={missing} override="c24-chat" />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), 'override 优先（固定装置的 URL 声明状态）').toBe('c24-chat')
})
