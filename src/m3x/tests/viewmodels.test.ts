// @vitest-environment node
// src/m3x/tests/viewmodels.test.ts —— §4.4 每条映射规则一测；演示数据经映射后与 SSOT 数据字面量
// 逐字段相等（这条测试把「渲染层只吃 VM」与「SSOT 数据即 VM 形状」焊死）。
import assert from 'node:assert/strict'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  acc,
  LAYOUT_KEY,
  nextNodePlacement,
  placeProject,
  readLayout,
  saveLayout,
  toConstellationVM,
  toNodeVM,
  toToolVM,
  TOOL_META,
  type AccentIndex,
  type CanvasLayout,
  type ConstellationVM,
  type NodeVM,
} from '@/m3x/viewmodels'
import demo from '@/m3x/generated/demo-data.json'
import type { LLMProvider, Project, ProjectSession } from '@/shared/types'
import { readUserPreference, resetUserPreferences, subscribeToUserPreferences } from '@/shared/userSettings'

// 偏好存储的防抖写会打到服务端；node 环境里没有可用的后端，mock 掉让布局测试自洽
vi.mock('@/shared/api', () => ({
  api: {
    user: {
      preferences: async () => new Response('{}', { status: 200 }),
      savePreferences: async () => new Response('{}', { status: 200 }),
    },
  },
}))

// ---------------- 演示数据（= SSOT 数据字面量，禁止手改） ----------------

type DemoSession = {
  id: string
  t: string
  prov: string
  st: 'run' | 'idle' | 'attn'
  unread: number
  msgs: number
  a: number
  nx: number
  ny: number
  sub: string
}
type DemoProject = {
  id: string
  name: string
  a: number
  x: number
  y: number
  w: number
  h: number
  sessions: DemoSession[]
}

const PROJECTS = demo.PROJECTS as DemoProject[]
const TOOLS = demo.TOOLS as Array<{ id: string; name: string; icon: string; a: number; s: string; dashed?: boolean }>

const asAccent = (n: number): AccentIndex => (n % 6) as AccentIndex

// SSOT provIcon 的期望侧镜像：PROV_IC[p] || 'i-chat'
const DEMO_PROV_IC: Record<string, string> = { claude: 'i-claude', zcode: 'i-zcode' }

const expectedNode = (s: DemoSession): NodeVM => ({
  id: s.id,
  title: s.t,
  provider: s.prov,
  icon: DEMO_PROV_IC[s.prov] ?? 'i-chat',
  st: s.st,
  unread: s.unread,
  msgs: s.msgs,
  accent: asAccent(s.a),
  nx: s.nx,
  ny: s.ny,
  summary: s.sub,
})

// demo 的 nx/ny/a/x/y/w/h 是手摆的持久化布局数据（全局连续序号对 6 取余，任何公式都推不出来），
// 所以演示等价走「已有项目取持久化」这条路径。
const demoLayout: CanvasLayout = { nodes: {}, projects: {} }
for (const p of PROJECTS) {
  demoLayout.projects[p.id] = { x: p.x, y: p.y, w: p.w, h: p.h, a: asAccent(p.a) }
  for (const s of p.sessions) demoLayout.nodes[s.id] = { nx: s.nx, ny: s.ny, a: asAccent(s.a) }
}

// demo JSON 是 SSOT 字面量形状；真实输入是 Project/ProjectSession，这里做同构翻译
const demoProject = (p: DemoProject): Project => ({
  projectId: p.id,
  displayName: p.name,
  fullPath: `/demo/${p.id}`,
  sessions: p.sessions.map((s): ProjectSession => ({
    id: s.id,
    title: s.t,
    summary: s.sub,
    provider: s.prov as LLMProvider,
    messageCount: s.msgs,
    unread: s.unread, // N12：客户端派生计数，挂在 ProjectSession 的 index signature 上
  })),
})

describe('§4.4 节点映射（toNodeVM）', () => {
  const base = { isRunning: false, needsAttention: false, accent: 0 as AccentIndex }

  it('title 取 title ?? name ?? summary，全空则空串', () => {
    assert.equal(toNodeVM({ id: 's', title: '标题' }, base).title, '标题')
    assert.equal(toNodeVM({ id: 's', name: '名字' }, base).title, '名字')
    assert.equal(toNodeVM({ id: 's', summary: '摘要' }, base).title, '摘要')
    assert.equal(toNodeVM({ id: 's' }, base).title, '')
  })

  it('provider 取 provider ?? __provider，两者皆缺为空串', () => {
    assert.equal(toNodeVM({ id: 's', provider: 'claude' }, base).provider, 'claude')
    assert.equal(toNodeVM({ id: 's', __provider: 'kimi' }, base).provider, 'kimi')
    assert.equal(toNodeVM({ id: 's', provider: 'claude', __provider: 'zcode' }, base).provider, 'claude')
    assert.equal(toNodeVM({ id: 's' }, base).provider, '')
  })

  it('icon 按 PROV_IC[p] || "i-chat"：claude/zcode 有专名，kimi 等回退 i-chat', () => {
    assert.equal(toNodeVM({ id: 's', provider: 'claude' }, base).icon, 'i-claude')
    assert.equal(toNodeVM({ id: 's', provider: 'zcode' }, base).icon, 'i-zcode')
    assert.equal(toNodeVM({ id: 's', provider: 'kimi' }, base).icon, 'i-chat')
    assert.equal(toNodeVM({ id: 's' }, base).icon, 'i-chat')
  })

  it('st 三态真值表：isRunning 优先，其次 attention，否则 idle', () => {
    assert.equal(toNodeVM({ id: 's' }, { ...base, isRunning: true, needsAttention: true }).st, 'run')
    assert.equal(toNodeVM({ id: 's' }, { ...base, isRunning: true, needsAttention: false }).st, 'run')
    assert.equal(toNodeVM({ id: 's' }, { ...base, isRunning: false, needsAttention: true }).st, 'attn')
    assert.equal(toNodeVM({ id: 's' }, { ...base, isRunning: false, needsAttention: false }).st, 'idle')
  })

  it('msgs = messageCount，缺省 0；unread 来自会话上的派生计数，缺省 0', () => {
    assert.equal(toNodeVM({ id: 's', messageCount: 42, unread: 3 }, base).msgs, 42)
    assert.equal(toNodeVM({ id: 's', messageCount: 42, unread: 3 }, base).unread, 3)
    assert.equal(toNodeVM({ id: 's' }, base).msgs, 0)
    assert.equal(toNodeVM({ id: 's' }, base).unread, 0)
  })

  it('summary 空串兜底；accent 与 pos 由 ctx 传入，pos 缺省为 SSOT 首个落位 (12,18)', () => {
    assert.equal(toNodeVM({ id: 's', summary: '第三章草稿' }, base).summary, '第三章草稿')
    assert.equal(toNodeVM({ id: 's' }, base).summary, '')
    const vm = toNodeVM({ id: 's' }, { ...base, accent: 4, pos: { nx: 46, ny: 60 } })
    assert.equal(vm.accent, 4)
    assert.equal(vm.nx, 46)
    assert.equal(vm.ny, 60)
    assert.equal(toNodeVM({ id: 's' }, base).nx, 12)
    assert.equal(toNodeVM({ id: 's' }, base).ny, 18)
  })
})

describe('nextNodePlacement（SSOT L2299 公式，n = push 后的会话数）', () => {
  it('n=0..7 与公式逐值相等', () => {
    const table: Array<[number, number, number, AccentIndex]> = [
      // [n, nx = 12+(n*9)%60, ny = 18+(n*13)%58, a = n%6]
      [0, 12, 18, 0],
      [1, 21, 31, 1],
      [2, 30, 44, 2],
      [3, 39, 57, 3],
      [4, 48, 70, 4],
      [5, 57, 25, 5], // 65 % 58 = 7
      [6, 66, 38, 0], // 78 % 58 = 20
      [7, 15, 51, 1], // 63 % 60 = 3；91 % 58 = 33
    ]
    for (const [n, nx, ny, a] of table) {
      assert.deepEqual(nextNodePlacement(n), { nx, ny, a }, `n=${n}`)
    }
  })
})

describe('placeProject（DEC-05 三槽位 + C29 等分网格）', () => {
  it('index 0-2 逐字段等于 SSOT 写死的三个槽位（含 a:0/a:1/a:3）', () => {
    assert.deepEqual(placeProject(0, 3), { x: 3, y: 10, w: 52, h: 64, a: 0 })
    assert.deepEqual(placeProject(1, 3), { x: 59, y: 6, w: 38, h: 44, a: 1 })
    assert.deepEqual(placeProject(2, 3), { x: 58, y: 58, w: 39, h: 34, a: 3 })
    // 槽位与 total 无关：total=5 时前三个仍是原值
    assert.deepEqual(placeProject(0, 5), { x: 3, y: 10, w: 52, h: 64, a: 0 })
    assert.deepEqual(placeProject(1, 5), { x: 59, y: 6, w: 38, h: 44, a: 1 })
    assert.deepEqual(placeProject(2, 5), { x: 58, y: 58, w: 39, h: 34, a: 3 })
  })

  it('total=5：cols=3，网格值与 C29 插画逐值相等（w=29.33、x 间距 32.33、y=51.5）', () => {
    // C29 插画 sup3：left:3%; top:51.5%; width:29.33%; height:42.5%; --ca:var(--a4)
    assert.deepEqual(placeProject(3, 5), { x: 3, y: 51.5, w: 29.33, h: 42.5, a: 3 })
    // C29 插画 sup4：left:35.33%; top:51.5%; width:29.33%; height:42.5%; --ca:var(--a5)
    assert.deepEqual(placeProject(4, 5), { x: 35.33, y: 51.5, w: 29.33, h: 42.5, a: 4 })
    assert.equal(placeProject(4, 5).x - placeProject(3, 5).x, 32.33)
    // 第三列的 x 也与 C29 插画等宽网格一致（67.67，见 total=6 的中排）
    assert.equal(placeProject(5, 6).x, 67.67)
    assert.equal(placeProject(5, 6).w, 29.33)
  })

  it('total=4：cols=2，w=(94-1×3)/2=45.5', () => {
    const slot = placeProject(3, 4)
    assert.equal(slot.w, 45.5)
    assert.equal(slot.h, 42.5)
    assert.equal(slot.x, 51.5) // 3 + 1×(45.5+3)
    assert.equal(slot.y, 51.5) // 6 + 1×45.5
    assert.equal(slot.a, 3)
  })

  it('网格 a = index % 6 循环 0-5（demo 全局连续序号取余的延续）', () => {
    const expected = [3, 4, 5, 0, 1, 2]
    expected.forEach((a, i) => {
      assert.equal(placeProject(i + 3, 9).a, a, `index=${i + 3}`)
    })
  })

  it('所有位置都在 0-100 内；同组（固定槽位 / 网格）互不重叠', () => {
    const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

    for (const total of [4, 5, 6]) {
      const slots = Array.from({ length: total }, (_, i) => placeProject(i, total))
      for (const s of slots) {
        assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= 100 && s.y + s.h <= 100, `total=${total} 越界: ${JSON.stringify(s)}`)
      }
      const fixed = slots.slice(0, 3)
      for (let i = 0; i < fixed.length; i++) {
        for (let j = i + 1; j < fixed.length; j++) {
          assert.ok(!overlaps(fixed[i], fixed[j]), `固定槽位 ${i}/${j} 重叠`)
        }
      }
      const grid = slots.slice(3)
      for (let i = 0; i < grid.length; i++) {
        for (let j = i + 1; j < grid.length; j++) {
          assert.ok(!overlaps(grid[i], grid[j]), `total=${total} 网格项 ${i}/${j} 重叠`)
        }
      }
    }
  })
})

describe('acc 与 TOOL_META / toToolVM（SSOT L1910-1921）', () => {
  it("acc(k) = 'var(--aN)'，N = k%6 循环", () => {
    assert.equal(acc(0), 'var(--a1)')
    assert.equal(acc(2), 'var(--a3)')
    assert.equal(acc(3), 'var(--a4)')
    assert.equal(acc(5), 'var(--a6)')
    assert.equal(acc(6), 'var(--a1)')
  })

  it('TOOL_META 是 SSOT 静态三件的原值表', () => {
    assert.deepEqual(TOOL_META, {
      term: { icon: 'i-sqterm', accent: 1 },
      files: { icon: 'i-folder', accent: 4 },
      git: { icon: 'i-branch', accent: 5 },
      board: { icon: 'i-board', accent: 2 },
      stats: { icon: 'i-stats', accent: 3, dashed: true },
    })
  })

  it('toToolVM：名字/图标/accent/dashed 来自 SSOT 字面量，sub 由调用方传入', () => {
    assert.deepEqual(toToolVM('term', 'v2 · 2 个标签 · zsh/bash'), {
      id: 'term', name: 'Terminal', icon: 'i-sqterm', accent: 1, sub: 'v2 · 2 个标签 · zsh/bash', dashed: false,
    })
    assert.deepEqual(toToolVM('stats', 'bundled 插件节点'), {
      id: 'stats', name: 'Stats', icon: 'i-stats', accent: 3, sub: 'bundled 插件节点', dashed: true,
    })
    assert.deepEqual(toToolVM('board', 'GitHub Issues · Open 5 · Closed 3').name, '看板')
  })
})

describe('toConstellationVM（星座 = 项目）', () => {
  it('无布局时：index 0-2 取 SSOT 固定槽位；会话 accent 按项目内创建顺序 i%6，pos 按 nextNodePlacement(i+1)', () => {
    const p: Project = {
      projectId: 'dui',
      displayName: 'devanywhere-ui',
      fullPath: '/demo/dui',
      sessions: [
        { id: 'a1', title: 'A', messageCount: 1 },
        { id: 'a2', title: 'B', messageCount: 2 },
      ],
    }
    const vm = toConstellationVM(p, 0, { isRunning: () => false, attention: new Set() })
    assert.deepEqual(
      { x: vm.x, y: vm.y, w: vm.w, h: vm.h, accent: vm.accent },
      { x: 3, y: 10, w: 52, h: 64, accent: 0 },
    )
    assert.equal(vm.id, 'dui')
    assert.equal(vm.name, 'devanywhere-ui')
    assert.deepEqual(
      vm.sessions.map((s) => [s.id, s.accent, s.nx, s.ny]),
      [
        ['a1', 0, 21, 31], // n=1（push 后）
        ['a2', 1, 30, 44], // n=2
      ],
    )
  })

  it('已有项目取持久化：layout.projects / layout.nodes 覆盖缺省值', () => {
    const p: Project = {
      projectId: 'p2p',
      displayName: 'PeerToPeer-net',
      fullPath: '/demo/p2p',
      sessions: [{ id: 'p2p-9', title: 'C', messageCount: 0 }],
    }
    const layout: CanvasLayout = {
      nodes: { 'p2p-9': { nx: 54, ny: 60, a: 0 } },
      projects: { p2p: { x: 12, y: 20, w: 30, h: 40, a: 2 } },
    }
    const vm = toConstellationVM(p, 1, { isRunning: () => false, attention: new Set(), layout })
    assert.deepEqual({ x: vm.x, y: vm.y, w: vm.w, h: vm.h, accent: vm.accent }, { x: 12, y: 20, w: 30, h: 40, accent: 2 })
    assert.deepEqual({ nx: vm.sessions[0].nx, ny: vm.sessions[0].ny, accent: vm.sessions[0].accent }, { nx: 54, ny: 60, accent: 0 })
  })

  it('st 语义经 isRunning / attention 回调进入节点（run > attn > idle）', () => {
    const p: Project = {
      projectId: 'x',
      displayName: 'X',
      fullPath: '/demo/x',
      sessions: [
        { id: 's-run', title: 'r' },
        { id: 's-attn', title: 'a' },
        { id: 's-both', title: 'b' },
        { id: 's-idle', title: 'i' },
      ],
    }
    const vm = toConstellationVM(p, 0, {
      isRunning: (id) => id === 's-run' || id === 's-both',
      attention: new Set(['s-attn', 's-both']),
    })
    assert.deepEqual(vm.sessions.map((s) => s.st), ['run', 'attn', 'run', 'idle'])
  })
})

describe('演示数据等价：SSOT 数据字面量即 VM 形状', () => {
  it('PROJECTS 经 toConstellationVM 映射后与 demo 字面量逐字段相等', () => {
    const running = new Set(
      PROJECTS.flatMap((p) => p.sessions.filter((s) => s.st === 'run').map((s) => s.id)),
    )
    const attention = new Set(
      PROJECTS.flatMap((p) => p.sessions.filter((s) => s.st === 'attn').map((s) => s.id)),
    )
    // 演示语义：p2p-1 运行中、dui-3 需注意（从 demo 的 st 字段推导，见上）
    const vms = PROJECTS.map((p, i) =>
      toConstellationVM(demoProject(p), i, {
        isRunning: (id) => running.has(id),
        attention,
        layout: demoLayout,
      }),
    )
    const expected: ConstellationVM[] = PROJECTS.map((p) => ({
      id: p.id,
      name: p.name,
      accent: asAccent(p.a),
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      sessions: p.sessions.map(expectedNode),
    }))
    expect(vms).toEqual(expected)
  })

  it('TOOLS 经 toToolVM(id, s) 映射后与 demo 字面量逐字段相等', () => {
    expect(TOOLS.map((t) => toToolVM(t.id, t.s))).toEqual(
      TOOLS.map((t) => ({
        id: t.id,
        name: t.name,
        icon: t.icon,
        accent: asAccent(t.a),
        sub: t.s,
        dashed: t.dashed ?? false,
      })),
    )
  })
})

describe('画布布局偏好（LAYOUT_KEY）', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 偏好存储是模块级单例：不重置的话，上一个用例的写入会漏进下一个
    resetUserPreferences()
  })

  afterEach(async () => {
    // 防抖同步在 fake timer 上，推进完再还原，避免悬挂定时器
    await vi.advanceTimersByTimeAsync(500)
    vi.useRealTimers()
  })

  it("LAYOUT_KEY = 'm3xCanvasLayout'，未设置时 readLayout 返回空布局且不写存储", async () => {
    assert.equal(LAYOUT_KEY, 'm3xCanvasLayout')
    const listener = vi.fn()
    subscribeToUserPreferences(listener)
    assert.deepEqual(readLayout(), { nodes: {}, projects: {} })
    await vi.advanceTimersByTimeAsync(500)
    expect(listener).not.toHaveBeenCalled()
    expect(readUserPreference<unknown>(LAYOUT_KEY as never, null)).toBeNull()
  })

  it('saveLayout 往返可读；JSON 相等的重复保存被跳过', async () => {
    const listener = vi.fn()
    subscribeToUserPreferences(listener)
    const next: CanvasLayout = {
      nodes: { 'dui-1': { nx: 5, ny: 16, a: 0 } },
      projects: { dui: { x: 3, y: 10, w: 52, h: 64, a: 0 } },
    }
    saveLayout(next)
    assert.equal(listener.mock.calls.length, 1)
    assert.deepEqual(readLayout(), next)
    // 深拷贝：改返回值不连带改镜像
    readLayout().nodes['dui-1']!.nx = 99
    assert.deepEqual(readLayout(), next)

    saveLayout({ ...next }) // JSON 相等 → 跳过
    assert.equal(listener.mock.calls.length, 1, '相等值不该重复通知')
    saveLayout({ nodes: {}, projects: {} })
    assert.equal(listener.mock.calls.length, 2)
    assert.deepEqual(readLayout(), { nodes: {}, projects: {} })
  })

  it('布局真的存进了偏好镜像（readUserPreference 可读回）', () => {
    const next: CanvasLayout = { nodes: { n1: { nx: 1, ny: 2, a: 3 } }, projects: {} }
    saveLayout(next)
    assert.deepEqual(
      readUserPreference<unknown>(LAYOUT_KEY as never, null),
      next,
    )
  })
})
