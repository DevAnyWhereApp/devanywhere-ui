// src/m3x/tests/supState.test.tsx —— 任务 8：补稿件状态属性 data-sup（补充说明 §1.1 裁定 1）。
// supStateFor 是纯函数：路由 + 星座列表 + pane → 当前成立的补稿件状态 id（或 null）。成立条件
// （补充说明 §1.1）：c24-l2 ⟺ 0 项目且画布层；c24-l1 ⟺ 当前项目会话数为 0；c24-chat ⟺
// /session/:id 指向的会话不存在或已归档；c24-transcript ⟺ 会话存在且 0 条消息且 pane 为 chat。
// useSupState 把它如实写到 #canvas[data-sup]：成立设属性、不成立摘掉（s22-sup.css 的全部状态规则
// 以这个属性为作用域；CSS 一字不改，对账两侧用同一机制）。override 仅固定装置用（c24-chat 的
// 演示会话存在，状态按 URL 声明强制——报告「裁定」一节）。
import assert from 'node:assert/strict'

import { cleanup, render } from '@testing-library/react'
import { afterEach, test } from 'vitest'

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
  assert.equal(supStateFor([], routeOf({ name: 'canvas' }), 'chat'), 'c24-l2')
})

test('c24-l2 不成立：画布层但有项目', () => {
  assert.equal(supStateFor([DUI], routeOf({ name: 'canvas' }), 'chat'), null)
})

test('c24-l1：项目层且当前项目 0 个会话', () => {
  const empty = { ...DUI, sessions: [] }
  assert.equal(supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat'), 'c24-l1')
})

test('c24-l1 不成立：项目层但有会话', () => {
  assert.equal(supStateFor([DUI], routeOf({ name: 'project', projectId: 'dui' }), 'chat'), null)
})

test('c24-chat：会话路由指向不存在的会话', () => {
  assert.equal(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'nope' }), 'chat'), 'c24-chat')
})

test('c24-chat：0 个项目时的会话深链同样不存在', () => {
  assert.equal(supStateFor([], routeOf({ name: 'session', sessionId: 'nope' }), 'chat'), 'c24-chat')
})

test('c24-transcript：会话存在、0 条消息、pane 为 chat', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  assert.equal(supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat'), 'c24-transcript')
})

test('c24-transcript 不成立：pane 不是 chat', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  assert.equal(supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'term'), null)
})

test('两个都成立时不存在：条件按路由互斥（c24-l2 只看 canvas，c24-l1 只看 project）', () => {
  // 0 项目 + 会话深链：c24-chat 成立（会话不存在），c24-l2 不成立（路由不是画布）——单值返回
  const got = supStateFor([], routeOf({ name: 'session', sessionId: 'nope' }), 'chat')
  assert.equal(got, 'c24-chat')
})

test('useSupState：成立时在 #canvas 上设 data-sup，不成立时摘掉', () => {
  document.body.innerHTML = '<div id="canvas" data-size="expanded"></div>'
  const Probe = ({ args, override }: { args: Parameters<typeof supStateFor>; override?: SupStateId }) => {
    useSupState({ projects: args[0], route: args[1], pane: args[2], override })
    return null
  }
  const empty: [never, never, never] = [[], routeOf({ name: 'canvas' }), 'chat'] as never
  render(<Probe args={empty} />)
  assert.equal(document.getElementById('canvas')!.getAttribute('data-sup'), 'c24-l2')

  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c24-l2"></div>'
  const withProj: [never, never, never] = [[DUI], routeOf({ name: 'canvas' }), 'chat'] as never
  render(<Probe args={withProj} />)
  assert.equal(document.getElementById('canvas')!.getAttribute('data-sup'), null, '状态不成立时摘掉')

  cleanup()
  document.body.innerHTML = '<div id="canvas"></div>'
  const missing: [never, never, never] = [[DUI], routeOf({ name: 'session', sessionId: 'nope' }), 'chat'] as never
  render(<Probe args={missing} override="c24-chat" />)
  assert.equal(document.getElementById('canvas')!.getAttribute('data-sup'), 'c24-chat', 'override 优先（固定装置的 URL 声明状态）')
})
