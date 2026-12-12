// @vitest-environment node
// src/m3x/tests/viewmodels.test.ts —— §4.4 每条映射规则一测；演示数据经映射后与 SSOT 数据字面量
// 逐字段相等（这条测试把「渲染层只吃 VM」与「SSOT 数据即 VM 形状」焊死）。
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
  toPluginToolVM,
  toToolVM,
  withToolSubs,
  FIXED_TOOLS,
  PLUGIN_TOOL_META,
  pluginToolId,
  TOOL_META,
  type AccentIndex,
  type CanvasLayout,
  type ConstellationVM,
  type NodeVM,
  type ToolSubTruth,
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
    expect(toNodeVM({ id: 's', title: '标题' }, base).title).toBe('标题')
    expect(toNodeVM({ id: 's', name: '名字' }, base).title).toBe('名字')
    expect(toNodeVM({ id: 's', summary: '摘要' }, base).title).toBe('摘要')
    expect(toNodeVM({ id: 's' }, base).title).toBe('')
  })

  it('provider 取 provider ?? __provider，两者皆缺为空串', () => {
    expect(toNodeVM({ id: 's', provider: 'claude' }, base).provider).toBe('claude')
    expect(toNodeVM({ id: 's', __provider: 'kimi' }, base).provider).toBe('kimi')
    expect(toNodeVM({ id: 's', provider: 'claude', __provider: 'zcode' }, base).provider).toBe('claude')
    expect(toNodeVM({ id: 's' }, base).provider).toBe('')
  })

  it('icon 按 PROV_IC[p] || "i-chat"：claude/zcode 有专名，kimi 等回退 i-chat', () => {
    expect(toNodeVM({ id: 's', provider: 'claude' }, base).icon).toBe('i-claude')
    expect(toNodeVM({ id: 's', provider: 'zcode' }, base).icon).toBe('i-zcode')
    expect(toNodeVM({ id: 's', provider: 'kimi' }, base).icon).toBe('i-chat')
    expect(toNodeVM({ id: 's' }, base).icon).toBe('i-chat')
  })

  it('st 三态真值表：isRunning 优先，其次 attention，否则 idle', () => {
    expect(toNodeVM({ id: 's' }, { ...base, isRunning: true, needsAttention: true }).st).toBe('run')
    expect(toNodeVM({ id: 's' }, { ...base, isRunning: true, needsAttention: false }).st).toBe('run')
    expect(toNodeVM({ id: 's' }, { ...base, isRunning: false, needsAttention: true }).st).toBe('attn')
    expect(toNodeVM({ id: 's' }, { ...base, isRunning: false, needsAttention: false }).st).toBe('idle')
  })

  it('msgs = messageCount，缺省 0；unread 来自会话上的派生计数，缺省 0', () => {
    expect(toNodeVM({ id: 's', messageCount: 42, unread: 3 }, base).msgs).toBe(42)
    expect(toNodeVM({ id: 's', messageCount: 42, unread: 3 }, base).unread).toBe(3)
    expect(toNodeVM({ id: 's' }, base).msgs).toBe(0)
    expect(toNodeVM({ id: 's' }, base).unread).toBe(0)
  })

  it('summary 空串兜底；accent 与 pos 由 ctx 传入，pos 缺省为 SSOT 首个落位 (12,18)', () => {
    expect(toNodeVM({ id: 's', summary: '第三章草稿' }, base).summary).toBe('第三章草稿')
    expect(toNodeVM({ id: 's' }, base).summary).toBe('')
    const vm = toNodeVM({ id: 's' }, { ...base, accent: 4, pos: { nx: 46, ny: 60 } })
    expect(vm.accent).toBe(4)
    expect(vm.nx).toBe(46)
    expect(vm.ny).toBe(60)
    expect(toNodeVM({ id: 's' }, base).nx).toBe(12)
    expect(toNodeVM({ id: 's' }, base).ny).toBe(18)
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
      expect(nextNodePlacement(n), `n=${n}`).toStrictEqual({ nx, ny, a })
    }
  })
})

describe('placeProject（C29 补稿 L1443/L2363 + DEC-05：total≤3 手摆槽位；total≥4 全体进等分网格）', () => {
  // 逐字段断言（容差 0.01）：网格坐标由未取整宽高参与运算再取整而来，容差吸收浮点尾差
  const expectSlot = (
    label: string,
    s: { x: number; y: number; w: number; h: number; a: number },
    x: number, y: number, w: number, h: number, a: number,
  ) => {
    expect(Math.abs(s.x - x) <= 0.01, `${label} x=${s.x} 期望 ${x}`).toBeTruthy()
    expect(Math.abs(s.y - y) <= 0.01, `${label} y=${s.y} 期望 ${y}`).toBeTruthy()
    expect(Math.abs(s.w - w) <= 0.01, `${label} w=${s.w} 期望 ${w}`).toBeTruthy()
    expect(Math.abs(s.h - h) <= 0.01, `${label} h=${s.h} 期望 ${h}`).toBeTruthy()
    expect(s.a, `${label} a=${s.a} 期望 ${a}`).toBe(a)
  }

  it('total≤3：index 0/1/2 逐字段等于 SSOT 写死的三个槽位（含 a:0/a:1/a:3）', () => {
    expect(placeProject(0, 3)).toStrictEqual({ x: 3, y: 10, w: 52, h: 64, a: 0 })
    expect(placeProject(1, 3)).toStrictEqual({ x: 59, y: 6, w: 38, h: 44, a: 1 })
    expect(placeProject(2, 3)).toStrictEqual({ x: 58, y: 58, w: 39, h: 34, a: 3 })
  })

  it('total=4：2×2，全部 index 进网格（w=45.5、h=42.5、间距 3）', () => {
    expectSlot('t4 #0', placeProject(0, 4), 3, 6, 45.5, 42.5, 0)
    expectSlot('t4 #1', placeProject(1, 4), 51.5, 6, 45.5, 42.5, 1)
    expectSlot('t4 #2', placeProject(2, 4), 3, 51.5, 45.5, 42.5, 2)
    expectSlot('t4 #3', placeProject(3, 4), 51.5, 51.5, 45.5, 42.5, 3)
  })

  it('total=5：3×2，与 C29 插画（sup-01 L1443 的 sup0-sup4）逐值相等', () => {
    // sup0：left:3%; top:6%; width:29.33%; height:42.5%; --ca:var(--a1)
    expectSlot('t5 #0', placeProject(0, 5), 3, 6, 29.33, 42.5, 0)
    // sup1：left:35.33%; top:6%; …；sup2：left:67.67%; top:6%; …
    expectSlot('t5 #1', placeProject(1, 5), 35.33, 6, 29.33, 42.5, 1)
    expectSlot('t5 #2', placeProject(2, 5), 67.67, 6, 29.33, 42.5, 2)
    // sup3：left:3%; top:51.5%; …；sup4：left:35.33%; top:51.5%; …
    expectSlot('t5 #3', placeProject(3, 5), 3, 51.5, 29.33, 42.5, 3)
    expectSlot('t5 #4', placeProject(4, 5), 35.33, 51.5, 29.33, 42.5, 4)
  })

  it('total=6：3×2 第三列补满，末位 (67.67,51.5)、a=5', () => {
    expectSlot('t6 #0', placeProject(0, 6), 3, 6, 29.33, 42.5, 0)
    expectSlot('t6 #5', placeProject(5, 6), 67.67, 51.5, 29.33, 42.5, 5)
  })

  it('total=7 与 9：3×3，h=27.33，y∈{6,36.33,66.67}，末行底边=94', () => {
    const xs = [3, 35.33, 67.67]
    const ys = [6, 36.33, 66.67]
    for (const total of [7, 9]) {
      for (let i = 0; i < total; i++) {
        expectSlot(`t${total} #${i}`, placeProject(i, total), xs[i % 3], ys[Math.floor(i / 3)], 29.33, 27.33, i % 6)
      }
      const last = placeProject(total - 1, total)
      expect(Math.abs(last.y + last.h - 94) <= 0.01, `total=${total} 末行底边 ${last.y + last.h} ≠ 94`).toBeTruthy()
    }
  })

  it('total=10：4 列 × 3 行，w=(94-3×3)/4=21.25', () => {
    expectSlot('t10 #0', placeProject(0, 10), 3, 6, 21.25, 27.33, 0)
    expectSlot('t10 #1', placeProject(1, 10), 27.25, 6, 21.25, 27.33, 1)
    expectSlot('t10 #4', placeProject(4, 10), 3, 36.33, 21.25, 27.33, 4)
  })

  it('total=16：4×4，h=(88-3×3)/4=19.75，y∈{6,28.75,51.5,74.25}', () => {
    const xs = [3, 27.25, 51.5, 75.75]
    const ys = [6, 28.75, 51.5, 74.25]
    for (const i of [0, 1, 5, 10, 15]) {
      expectSlot(`t16 #${i}`, placeProject(i, 16), xs[i % 4], ys[Math.floor(i / 4)], 21.25, 19.75, i % 6)
    }
  })

  it('total=30：6×5，w=13.17、h=15.2；末行底边=94，末列右边=97', () => {
    expectSlot('t30 #0', placeProject(0, 30), 3, 6, 13.17, 15.2, 0)
    const last = placeProject(29, 30)
    expectSlot('t30 #29', last, 83.83, 78.8, 13.17, 15.2, 5)
    expect(Math.abs(last.y + last.h - 94) <= 0.01, `末行底边 ${last.y + last.h} ≠ 94`).toBeTruthy()
    expect(Math.abs(last.x + last.w - 97) <= 0.01, `末列右边 ${last.x + last.w} ≠ 97`).toBeTruthy()
  })

  it('网格 a = index % 6 循环 0-5（demo 全局连续序号取余的延续）', () => {
    const expected = [3, 4, 5, 0, 1, 2]
    expected.forEach((a, i) => {
      expect(placeProject(i + 3, 9).a, `index=${i + 3}`).toBe(a)
    })
  })

  it('total=4..40 全体：每个矩形都在 [3,97]×[6,94] 内，且两两不相交', () => {
    const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

    for (let total = 4; total <= 40; total++) {
      const slots = Array.from({ length: total }, (_, i) => placeProject(i, total))
      for (const s of slots) {
        expect(
          s.x >= 3 - 0.01 && s.y >= 6 - 0.01 && s.x + s.w <= 97 + 0.01 && s.y + s.h <= 94 + 0.01,
          `total=${total} 越界: ${JSON.stringify(s)}`,
        ).toBeTruthy()
      }
      for (let i = 0; i < slots.length; i++) {
        for (let j = i + 1; j < slots.length; j++) {
          expect(overlaps(slots[i], slots[j]), `total=${total} #${i}/#{j} 相交: ${JSON.stringify([slots[i], slots[j]])}`).not.toBeTruthy()
        }
      }
    }
  })
})

describe('acc 与 TOOL_META / toToolVM（SSOT L1910-1921）', () => {
  it("acc(k) = 'var(--aN)'，N = k%6 循环", () => {
    expect(acc(0)).toBe('var(--a1)')
    expect(acc(2)).toBe('var(--a3)')
    expect(acc(3)).toBe('var(--a4)')
    expect(acc(5)).toBe('var(--a6)')
    expect(acc(6)).toBe('var(--a1)')
  })

  it('TOOL_META 是 SSOT 静态三件的原值表', () => {
    expect(TOOL_META).toStrictEqual({
      term: { icon: 'i-sqterm', accent: 1 },
      files: { icon: 'i-folder', accent: 4 },
      git: { icon: 'i-branch', accent: 5 },
      board: { icon: 'i-board', accent: 2 },
      stats: { icon: 'i-stats', accent: 3, dashed: true },
    })
  })

  it('toToolVM：名字/图标/accent/dashed 来自 SSOT 字面量，sub 由调用方传入', () => {
    expect(
      toToolVM('term', 'v2 · 2 个标签 · zsh/bash'),
    ).toStrictEqual(
      {
      id: 'term', name: 'Terminal', icon: 'i-sqterm', accent: 1, sub: 'v2 · 2 个标签 · zsh/bash', dashed: false,
    },
    )
    expect(toToolVM('stats', 'bundled 插件节点')).toStrictEqual({
      id: 'stats', name: 'Stats', icon: 'i-stats', accent: 3, sub: 'bundled 插件节点', dashed: true,
    })
    expect(toToolVM('board', 'GitHub Issues · Open 5 · Closed 3').name).toStrictEqual('看板')
  })

  // c26 泛化条目（8b-4a 2026-12-12；批准草案 data-note「键名 plugin:* 前缀即泛化机制，
  // 渲染零改动」——TOOL_META 本体不动（上方 toStrictEqual 锁定的 SSOT 静态表），
  // plugin: 前缀的 id 取 PLUGIN_TOOL_META 的插件虚线节点形状）。
  it('PLUGIN_TOOL_META = 草案 data-note 的泛化形状（i-file / a1 / dashed）', () => {
    expect(PLUGIN_TOOL_META).toStrictEqual({ icon: 'i-file', accent: 0, dashed: true })
  })

  it('pluginToolId：plugin:<name> 前缀机制（草案节点 data-tool="plugin:docs" 的实数据对应）', () => {
    expect(pluginToolId('project-stats')).toBe('plugin:project-stats')
    expect(pluginToolId('docs')).toBe('plugin:docs')
  })

  it('toPluginToolVM：displayName 展示名（缺省回退 name）、sub = 插件页签 · plugin:<name>（「示例」字样不进产品）', () => {
    expect(toPluginToolVM({ name: 'project-stats', displayName: 'Project Stats' })).toStrictEqual({
      id: 'plugin:project-stats', name: 'Project Stats', icon: 'i-file', accent: 0, sub: '插件页签 · plugin:project-stats', dashed: true,
    })
    expect(toPluginToolVM({ name: 'docs' })).toStrictEqual({
      id: 'plugin:docs', name: 'docs', icon: 'i-file', accent: 0, sub: '插件页签 · plugin:docs', dashed: true,
    })
  })

  it('toToolVM 对 plugin: 前缀取泛化条目（机制侧：任意插件 id 经同一组装面得到虚线节点形状）', () => {
    expect(toToolVM('plugin:docs', '插件页签示例 · plugin:docs')).toStrictEqual({
      id: 'plugin:docs', name: 'plugin:docs', icon: 'i-file', accent: 0, sub: '插件页签示例 · plugin:docs', dashed: true,
    })
  })
})

// ---------------- R-13①：工具格副标题接真（withToolSubs，2026-12-12） ----------------
describe('withToolSubs（R-13① 三段演示后缀接真值）', () => {
  // 播种真值 = sup-01 设计稿实测字面（L2320）还原的数据（固定装置 FIXTURE_TOOL_TRUTH 同值）。
  const SEED: ToolSubTruth = {
    filesChanged: 6,
    gitBranch: 'feat/terminal-v2',
    gitAheadBehind: '↑2↓1',
    boardOpen: 5,
    boardClosed: 3,
  }

  it('播种真值 → 输出与 FIXED_TOOLS 逐字节相等（parity「固定装置播种复现设计稿字面」的等值锚：skeleton own 文本进比对签名）', () => {
    expect(withToolSubs(FIXED_TOOLS, SEED)).toStrictEqual(FIXED_TOOLS)
    // 元素身份也保持（等值走同一对象引用，渲染层 memo 不空转）。
    expect(withToolSubs(FIXED_TOOLS, SEED)[0]).toBe(FIXED_TOOLS[0])
  })

  it('真值在手：files/git/board 三段按设计稿句式派生，term/stats 与 cli/plugin 节点保持 VM sub 原值', () => {
    const withCli = [...FIXED_TOOLS, toToolVM('cli', 'agent 命令行 · 会话名 · 绕过开关'), toPluginToolVM({ name: 'docs' })]
    const out = withToolSubs(withCli, SEED)
    expect(out.find((t) => t.id === 'files')!.sub).toBe('树 + 编辑器 · 6 个改动文件')
    expect(out.find((t) => t.id === 'git')!.sub).toBe('四视图 · feat/terminal-v2 ↑2↓1')
    expect(out.find((t) => t.id === 'board')!.sub).toBe('GitHub Issues · Open 5 · Closed 3')
    expect(out.find((t) => t.id === 'term')!.sub).toBe('v2 · 2 个标签 · zsh/bash')
    expect(out.find((t) => t.id === 'stats')!.sub).toBe('bundled 插件节点')
    expect(out.find((t) => t.id === 'cli')!.sub).toBe('agent 命令行 · 会话名 · 绕过开关')
    expect(out.find((t) => t.id === 'plugin:docs')!.sub).toBe('插件页签 · plugin:docs')
  })

  it('真值缺位 / 请求在途：后缀位「—」（规则五②），句式前缀保持中性', () => {
    const out = withToolSubs(FIXED_TOOLS, undefined)
    expect(out.find((t) => t.id === 'files')!.sub).toBe('树 + 编辑器 · —')
    expect(out.find((t) => t.id === 'git')!.sub).toBe('四视图 · —')
    expect(out.find((t) => t.id === 'board')!.sub).toBe('GitHub Issues · —')
  })

  it('逐段独立：git 在手而 board 缺位 → git 真值 + board「—」；无 upstream（空串 aheadBehind）省略 ↑↓ 段', () => {
    const partial: ToolSubTruth = { gitBranch: 'main', gitAheadBehind: '' }
    const out = withToolSubs(FIXED_TOOLS, partial)
    expect(out.find((t) => t.id === 'git')!.sub).toBe('四视图 · main')
    expect(out.find((t) => t.id === 'files')!.sub).toBe('树 + 编辑器 · —')
    expect(out.find((t) => t.id === 'board')!.sub).toBe('GitHub Issues · —')
  })
})

describe('toConstellationVM（星座 = 项目）', () => {
  it('无布局时：index 0-2 取 SSOT 固定槽位；会话 accent 按项目内创建顺序 i%6，pos 按 nextNodePlacement(i)', () => {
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
    expect({ x: vm.x, y: vm.y, w: vm.w, h: vm.h, accent: vm.accent }).toStrictEqual(
      { x: 3, y: 10, w: 52, h: 64, accent: 0 },
    )
    expect(vm.id).toBe('dui')
    expect(vm.name).toBe('devanywhere-ui')
    expect(vm.sessions.map((s) => [s.id, s.accent, s.nx, s.ny])).toStrictEqual([
        ['a1', 0, 12, 18], // n=0（压入前该项目有 0 个会话）
        ['a2', 1, 21, 31], // n=1
      ])
  })

  // 补充说明 §1.1 裁定 1：SSOT L2299-2300 的 a/nx/ny 先于 p.sessions.push 求值，
  // n = 「新会话压入之前，这个项目里的会话数」；无持久化布局的会话缺省位置逐值对齐该口径。
  it('无布局且含 3 个会话的项目：三个会话位置逐值等于 nextNodePlacement(0)/(1)/(2)', () => {
    const p: Project = {
      projectId: 'dui',
      displayName: 'devanywhere-ui',
      fullPath: '/demo/dui',
      sessions: [
        { id: 'a1', title: 'A' },
        { id: 'a2', title: 'B' },
        { id: 'a3', title: 'C' },
      ],
    }
    const vm = toConstellationVM(p, 0, { isRunning: () => false, attention: new Set() })
    expect(vm.sessions.map((s) => [s.id, s.accent, s.nx, s.ny])).toStrictEqual([
        ['a1', nextNodePlacement(0).a, nextNodePlacement(0).nx, nextNodePlacement(0).ny],
        ['a2', nextNodePlacement(1).a, nextNodePlacement(1).nx, nextNodePlacement(1).ny],
        ['a3', nextNodePlacement(2).a, nextNodePlacement(2).nx, nextNodePlacement(2).ny],
      ])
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
    expect({ x: vm.x, y: vm.y, w: vm.w, h: vm.h, accent: vm.accent }).toStrictEqual({ x: 12, y: 20, w: 30, h: 40, accent: 2 })
    expect({ nx: vm.sessions[0].nx, ny: vm.sessions[0].ny, accent: vm.sessions[0].accent }).toStrictEqual({ nx: 54, ny: 60, accent: 0 })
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
    expect(vm.sessions.map((s) => s.st)).toStrictEqual(['run', 'attn', 'run', 'idle'])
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
    expect(LAYOUT_KEY).toBe('m3xCanvasLayout')
    const listener = vi.fn()
    subscribeToUserPreferences(listener)
    expect(readLayout()).toStrictEqual({ nodes: {}, projects: {} })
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
    expect(listener.mock.calls.length).toBe(1)
    expect(readLayout()).toStrictEqual(next)
    // 深拷贝：改返回值不连带改镜像
    readLayout().nodes['dui-1']!.nx = 99
    expect(readLayout()).toStrictEqual(next)

    saveLayout({ ...next }) // JSON 相等 → 跳过
    expect(listener.mock.calls.length, '相等值不该重复通知').toBe(1)
    saveLayout({ nodes: {}, projects: {} })
    expect(listener.mock.calls.length).toBe(2)
    expect(readLayout()).toStrictEqual({ nodes: {}, projects: {} })
  })

  it('布局真的存进了偏好镜像（readUserPreference 可读回）', () => {
    const next: CanvasLayout = { nodes: { n1: { nx: 1, ny: 2, a: 3 } }, projects: {} }
    saveLayout(next)
    expect(readUserPreference<unknown>(LAYOUT_KEY as never, null)).toStrictEqual(next)
  })
})
