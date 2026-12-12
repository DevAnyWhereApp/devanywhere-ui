// src/m3x/tests/supState.test.tsx —— 任务 8：补稿件状态属性 data-sup（补充说明 §1.1 裁定 1）。
// supStateFor 是纯函数：路由 + 星座列表 + pane → 当前成立的补稿件状态 id（或 null）。成立条件
// （补充说明 §1.1）：c24-l2 ⟺ 0 项目且画布层；c24-l1 ⟺ 当前项目会话数为 0；c24-chat ⟺
// /session/:id 指向的会话不存在或已归档；c24-transcript ⟺ 会话存在且 0 条消息且 pane 为 chat
// （挂着 c10 待答时让位——W1-a 续跑更正，msgs 的服务端源恒 0，不能作互斥依据，见 supState 头注）。
// useSupState 把它如实写到 #canvas[data-sup]：成立设属性、不成立摘掉（s22-sup.css 的全部状态规则
// 以这个属性为作用域；CSS 一字不改，对账两侧用同一机制）。override 仅固定装置用（c24-chat 的
// 演示会话存在，状态按 URL 声明强制——报告「裁定」一节）。
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'

import { supStateFor, useSupState, type SettingsSupTruth, type SupStateId, type TranscriptSupTruth } from '@/m3x/shell/supState'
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

const routeOf = (r: { name: string; projectId?: string; sessionId?: string; tool?: string }) => r as never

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
  // 第 4 参是 W1-a 的 interactive（c10），归档计数走第 5 参（8b 并入 dev 时与 W1-a 约定归一的口径）
  expect(supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat', undefined, archivedCount)).toBeNull()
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

// —— c24-transcript 的会话真值（W1-b 取证 2026-12-09）：VM 的 msgs 三处硬编码 0 不能作产品真值，
//    WiredSessionChat 从转录消息数组派生、经 App 透传第 6 参 sessionHasMessages（W1-a interactive
//    同款单写者通道）。取证：恒 0 曾让 c24-transcript 在任何有消息的真实会话上永久成立，
//    #transcript 被 s22-sup.css L32 永久隐藏（GATE-RECORD「W1-b 工具卡核验」节）。

test('c24-transcript 第 6 参：会话有消息（sessionHasMessages=true）时状态摘除——传入真值即覆盖 VM msgs', () => {
  // VM 里 msgs=42（dui-1 的既有夹具）——即使 VM 报有消息，上报 false 仍成立（传入即覆盖 VM）
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, false),
  ).toBe('c24-transcript')
  // 产品关键格：VM msgs=0（三处硬编码的现状）但转录里有消息 → 摘除（转录可见）
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, true),
  ).toBeNull()
  // 会话无消息 → 空态卡照常成立（DUI msgs=42 同样被 false 覆盖成立，见上；零消息 false 双格同断）
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, false),
  ).toBe('c24-transcript')
})

test('c24-transcript 缺省：undefined 维持 VM msgs 旧口径（固定装置 / 既有单测不变）', () => {
  // 既有形态：msgs>0 不成立（DUI 的 dui-1 msgs=42）
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat')).toBeNull()
  // msgs=0 成立
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat')).toBe('c24-transcript')
})

test('两个都成立时不存在：条件按路由互斥（c24-l2 只看 canvas，c24-l1 只看 project）', () => {
  // 0 项目 + 会话深链：c24-chat 成立（会话不存在），c24-l2 不成立（路由不是画布）——单值返回
  const got = supStateFor([], routeOf({ name: 'session', sessionId: 'nope' }), 'chat')
  expect(got).toBe('c24-chat')
})

// —— c10 两值（W1-a）：interactive 参数（会话待答请求的布尔对，App 经 SessionChatPane 上报）——

test('c10-question：会话路由 + 挂着 AskUserQuestion 待答 + pane 为 chat', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', { question: true }),
  ).toBe('c10-question')
})

test('c10-elicitation：挂着 McpElicitation 待答时成立', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', { elicitation: true }),
  ).toBe('c10-elicitation')
})

test('c10 两值同挂时 question 先成立（面板串行应答）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', {
      question: true,
      elicitation: true,
    }),
  ).toBe('c10-question')
})

test('c10 不成立：无待答（缺省参数）时回 null——既有 c24 用例的零参形态不受影响', () => {
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat')).toBeNull()
})

test('c10 不成立：pane 不是 chat（面板本体在 #pane-chat）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'term', { question: true }),
  ).toBeNull()
})

test('c10 优先于 c24-transcript：msgs=0 但挂着待答时 c10-question 成立（W1-a 续跑更正）', () => {
  // 初稿假设「待答出现时转录必有消息（msgs≥1）」——实跑证伪：星座 msgs 的服务端源硬编码
  // messageCount=0，产品里 msgs 恒 0，先判 c24-transcript 会把 c10 永久遮死（R-PERM-2 取证）。
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', { question: true }),
  ).toBe('c10-question')
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', { elicitation: true }),
  ).toBe('c10-elicitation')
})

// —— c11/c12 三态（W1-c2）：composer 参数（第 7 参，SessionChatPane 上报的布尔三元组——
//    定时列表在挂 / 排队卡在挂 / 待发附件在挂；追加不重排，缺省 undefined 三态不成立）——

test('c11-scheduled：定时列表在挂（scheduled=true）且 pane 为 chat', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
    }),
  ).toBe('c11-scheduled')
})

test('c11-scheduled-with-qcard：定时列表与排队卡共存（scheduled+queued）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
      queued: true,
    }),
  ).toBe('c11-scheduled-with-qcard')
})

test('c11 不成立：仅排队卡在挂（queued 单独）——排队卡的呈现走 .show（W1-c1），不占 data-sup', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      queued: true,
    }),
  ).toBeNull()
})

test('c12-composer-attachments：待发附件在挂（attachments=true）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      attachments: true,
    }),
  ).toBe('c12-composer-attachments')
})

test('c11 优先于 c12：定时列表与附件同挂时 c11-scheduled 赢（单写者单值；chips 的可见性是 AttachRow 内联 display，不吃 data-sup）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
      queued: true,
      attachments: true,
    }),
  ).toBe('c11-scheduled-with-qcard')
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
      attachments: true,
    }),
  ).toBe('c11-scheduled')
})

test('c11/c12 优先于 c24-transcript：空会话（msgs=0）挂定时列表/附件时更具体的态赢（c10 待答同款口径——否则列表被 c24 切片规则遮死）', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
    }),
  ).toBe('c11-scheduled')
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      attachments: true,
    }),
  ).toBe('c12-composer-attachments')
})

test('c10 优先于 c11/c12：待答在场时面板赢（composer 三态同挂仍是 c10-question）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', { question: true }, undefined, undefined, {
      scheduled: true,
      attachments: true,
    }),
  ).toBe('c10-question')
})

// —— c02-picker（W1-d 2026-12-10）：composer.picker 位（追加不重排）——
// 真实谓词 = 空会话且模型目录已加载而当前 provider 的 OPTIONS 为空（头注 c02 段）。

test('c02-picker：空会话（msgs=0）且 picker 位成立——模型目录已加载而 OPTIONS 为空的真实「还没有模型」态', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      picker: true,
    }),
  ).toBe('c02-picker')
})

test('c02 优先于 c24-transcript：同是空会话，选择器（可恢复态）比空态卡更具体', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, false, {
      picker: true,
    }),
  ).toBe('c02-picker')
})

test('c02 不成立：picker 位缺省（undefined——loading 瞬态窗 / 未上报），空会话回落 c24-transcript（既有钉子行为不变）', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      scheduled: false,
    }),
  ).toBe('c24-transcript')
})

test('c11/c12 优先于 c02：定时列表/附件比选择器更具体（composer 区的可操作态排前）', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
      picker: true,
    }),
  ).toBe('c11-scheduled')
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, undefined, {
      attachments: true,
      picker: true,
    }),
  ).toBe('c12-composer-attachments')
})

test('c02 不成立：会话有消息（picker 位只由空会话上报；非空转录即使 picker 位为真也让位 c10/c11/c12 之后的转录本体）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      picker: true,
    }),
  ).toBeNull()
})

test('c11/c12 不成立：pane 不是 chat（列表与附件行本体在 #pane-chat 的 comp-top）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'term', undefined, undefined, undefined, {
      scheduled: true,
      attachments: true,
    }),
  ).toBeNull()
})

test('c11/c12 缺省：undefined 维持既有形态（固定装置 / 既有单测不变——追加不重排）', () => {
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat')).toBeNull()
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, true),
  ).toBeNull()
})

// —— c16 三态（W1-e 小批③ 2026-12-12）：composer 真值通道的 scrollBottom/loadAll/loadAllDone
// 三位（追加不重排）。长对话翻阅浮层/浮钮；transcriptEmpty 门为防御双保险（picker 位先例）。

test('c16-scroll-bottom：浮钮在挂（scrollBottom=true）——isUserScrolledUp && 转录非空的产品上报', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scrollBottom: true,
    }),
  ).toBe('c16-scroll-bottom')
})

test('c16-load-all：浮层窗在挂（loadAll=true）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      loadAll: true,
    }),
  ).toBe('c16-load-all')
})

test('c16-load-all 同窗含浮钮：loadAll 与 scrollBottom 同真时胶囊赢（切片 c16-load-all 两枚都放——「同屏共存」）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      loadAll: true,
      scrollBottom: true,
    }),
  ).toBe('c16-load-all')
})

test('c16-load-all-done：完成窗在挂（loadAllDone=true）——同真时压过 load-all 与 scroll-bottom（2500ms 淡出窗内胶囊独放）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      loadAllDone: true,
      loadAll: true,
      scrollBottom: true,
    }),
  ).toBe('c16-load-all-done')
})

test('c16 三态优先于 c11/c12：上翻窗里定时列表/附件让位（设计侧 c16 态本身收起 comp-top 的 .sup 托盘——states.ts c16 fixture 同构；chips 是 AttachRow 内联 display 不吃 data-sup，零损失）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scrollBottom: true,
      scheduled: true,
      attachments: true,
    }),
  ).toBe('c16-scroll-bottom')
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      loadAll: true,
      scheduled: true,
    }),
  ).toBe('c16-load-all')
})

test('c10 优先于 c16：待答在场时面板赢（面板整体替换 composer——浮钮锚在被藏的 composer 上）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', { question: true }, undefined, undefined, {
      scrollBottom: true,
      loadAll: true,
    }),
  ).toBe('c10-question')
})

test('c16 防御门：空转录（sessionHasMessages=false）时三位让位 c24-transcript（picker 位先例——产品只在非空转录上报；防御位挡下后空态卡照常成立）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, false, {
      scrollBottom: true,
      loadAll: true,
      loadAllDone: true,
    }),
  ).toBe('c24-transcript')
})

test('c16 不成立：pane 不是 chat（浮钮与胶囊本体在 #pane-chat）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'term', undefined, undefined, undefined, {
      scrollBottom: true,
      loadAll: true,
    }),
  ).toBeNull()
})

test('c16 缺省：undefined 三态不成立（固定装置 / 既有单测零变化——追加不重排）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, {
      scheduled: true,
    }),
  ).toBe('c11-scheduled')
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat')).toBeNull()
})

test('useSupState 透传 composer（第 7 参）：c11-scheduled 成立时如实设 data-sup', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ composer }: { composer?: { scheduled?: boolean; queued?: boolean; attachments?: boolean } }) => {
    useSupState({ projects: [DUI], route: routeOf({ name: 'session', sessionId: 'dui-1' }), pane: 'chat', composer })
    return null
  }
  render(<Probe composer={{ scheduled: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c11-scheduled')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c11-scheduled"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '条件消失时摘掉').toBeNull()
})

test('override 透传：override 与 supStateFor 计算值不同时 override 赢（固定装置的 URL 声明状态名）', () => {
  // 议程⑫的遗留钉子：单写者通道里 override 是最高优先——计算态算出 c24-l2（0 项目 + 画布），
  // 固定装置仍按 URL 声明写 c10-question（c24-chat 先例：演示星座算不出产品成立条件）。
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ args, override }: { args: Parameters<typeof supStateFor>; override?: SupStateId }) => {
    useSupState({ projects: args[0], route: args[1], pane: args[2], override })
    return null
  }
  const empty: [never, never, never] = [[], routeOf({ name: 'canvas' }), 'chat'] as never
  render(<Probe args={empty} override="c10-question" />)
  expect(
    document.getElementById('canvas')!.getAttribute('data-sup'),
    'override 不被计算态覆盖（透传 = 原样落属性）',
  ).toBe('c10-question')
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

// —— c20 两态（C20 施工批 2026-12-10）：git 参数（第 8 参，GitSurface 上报的弹窗开态布尔对——
//    真值在 GitSurface 内派生、经 ToolPanes onGitSup 透传、App 接入 useSupState 第 8 参；
//    App 端接线随控制者跟进，见 supState.ts 头注「c20 两态」段）。追加不重排：前 7 参既有
//    用例零变化。 ——

test('c20-git-confirm：Git 面确认弹窗开（tool/git 路由 + pane git + confirm=true）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, {
      confirm: true,
    }),
  ).toBe('c20-git-confirm')
})

test('c20-git-newbranch：新建分支弹窗开（newBranch=true）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, {
      newBranch: true,
    }),
  ).toBe('c20-git-newbranch')
})

test('c20 防御性排序：confirm 与 newBranch 同挂时 confirm 赢（GitSurface 弹窗互斥——遮罩挡住另一入口——排序与 c10/c11「更具体赢」同向）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, {
      confirm: true,
      newBranch: true,
    }),
  ).toBe('c20-git-confirm')
})

test('c20 不成立：pane 不是 git（keep-alive 下 GitSurface 切走 pane 仍挂着，弹窗开而面不在前台不算成立——SUPS 表 {level:0,pane:pane-git}）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'term', undefined, undefined, undefined, undefined, {
      confirm: true,
      newBranch: true,
    }),
  ).toBeNull()
})

test('c20 不成立：路由不是 tool/git（session 画布等路由下 Git 面真值不参与计算）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, undefined, {
      confirm: true,
    }),
  ).toBeNull()
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'terminal' }), 'term', undefined, undefined, undefined, undefined, {
      confirm: true,
    }),
  ).toBeNull()
})

test('c20 缺省：undefined 维持既有形态（tool 路由仍无补稿件空态——固定装置 / 既有单测不变）', () => {
  expect(supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git')).toBeNull()
})

test('useSupState 透传 git（第 8 参）：c20-git-confirm 成立时如实设 data-sup、条件消失摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ git }: { git?: { confirm?: boolean; newBranch?: boolean } }) => {
    useSupState({ projects: [DUI], route: routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), pane: 'git', git })
    return null
  }
  render(<Probe git={{ confirm: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c20-git-confirm')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c20-git-confirm"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '条件消失时摘掉').toBeNull()
})

// —— c15-offline（W1-d2 2026-12-10）：wsOffline 参数（第 9 参，App 从 useWebSocket().connectionStatus
//    折成布尔——消费通道在 M3xWorkspace 层建立，ZoomTrail 头注）。优先链裁决（supState.ts 头注
//    「c15 优先链裁决」段）：data-sup 归会话态、c15 链末让位；chip 的产品可见性由 React 挂载承载、
//    不依赖本属性。追加不重排：前 8 参既有用例零变化。 ——

test('c15-offline 成立：会话路由无任何会话态认领 data-sup 且断线（wsOffline=true）', () => {
  // 有消息的会话（DUI 的 dui-1 msgs=42）：c10/c11/c12/c24-transcript 都不成立 → 链末 c15 认领
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, undefined, undefined, true),
  ).toBe('c15-offline')
  // tool 路由（非 git）同样链末认领（chip 载体是 L0 顶栏，tool 路由同为 L0）
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'terminal' }), 'term', undefined, undefined, undefined, undefined, undefined, true),
  ).toBe('c15-offline')
})

test('c15 让位：断线与 c10 待答同挂——会话态持有 data-sup（更具体的可操作态赢，c10 先例）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', { question: true }, undefined, undefined, undefined, undefined, true),
  ).toBe('c10-question')
})

test('c15 让位：断线与空转录同挂——c24-transcript 赢（空转录恰是断线反馈最需要的场景，chip 可见性不依赖 data-sup，见头注裁决 (2)）', () => {
  const zero = { ...DUI, sessions: [vm({ id: 'dui-0', title: '空会话', provider: 'claude', st: 'idle', msgs: 0 })] }
  expect(
    supStateFor([zero], routeOf({ name: 'session', sessionId: 'dui-0' }), 'chat', undefined, undefined, false, undefined, undefined, true),
  ).toBe('c24-transcript')
})

test('c15 不占 L2/L1 路由：画布/项目路由先行返回（chip 载体 #l0 整层隐藏，属性无呈现也就不占位）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'canvas' }), 'chat', undefined, undefined, undefined, undefined, undefined, true),
  ).toBeNull()
  const empty = { ...DUI, sessions: [] }
  expect(
    supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat', undefined, undefined, undefined, undefined, undefined, true),
  ).toBe('c24-l1')
})

test('c15 恢复消失：连接回来（wsOffline=false/缺省）状态摘除——既有用例零参形态不受影响（追加不重排）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat', undefined, undefined, undefined, undefined, undefined, false),
  ).toBeNull()
  expect(supStateFor([DUI], routeOf({ name: 'session', sessionId: 'dui-1' }), 'chat')).toBeNull()
})

test('c20 与 c15 同路由族：git 面弹窗开时 c20 赢（弹窗态比链末的连接态更具体）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, { confirm: true }, true),
  ).toBe('c20-git-confirm')
})

test('useSupState 透传 wsOffline（第 9 参）：c15-offline 成立时如实设 data-sup、恢复摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ wsOffline }: { wsOffline?: boolean }) => {
    useSupState({ projects: [DUI], route: routeOf({ name: 'session', sessionId: 'dui-1' }), pane: 'chat', wsOffline })
    return null
  }
  render(<Probe wsOffline />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c15-offline')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c15-offline"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '恢复连接时摘掉').toBeNull()
})

// —— W1-e 小批①（2026-12-10）：五个转录行态（第 10 参 transcript）——
// 位置参数：projects / route / pane / interactive / archivedSessionsCount / sessionHasMessages /
// composer / git / wsOffline / transcript（追加不重排）。

const W1E_ROUTE = { name: 'session', sessionId: 'dui-1' } as const

test('W1-e c05-subagent：转录挂子代理容器行（transcript.subagent）→ data-sup 形态如实成立', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, { subagent: true }),
  ).toBe('c05-subagent')
})

test('W1-e c06-reasoning：思考行或伴随推理在场（transcript.reasoning）→ c06-reasoning', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, { reasoning: true }),
  ).toBe('c06-reasoning')
})

test('W1-e c07/c08/c09：记忆引用 / 压缩分隔 / 任务通知行各自成立', () => {
  const base = [[DUI], routeOf(W1E_ROUTE), 'chat'] as const
  expect(supStateFor(...base, undefined, undefined, undefined, undefined, undefined, undefined, { memoryCitations: true })).toBe('c07-memory-citations')
  expect(supStateFor(...base, undefined, undefined, undefined, undefined, undefined, undefined, { compaction: true })).toBe('c08-compaction')
  expect(supStateFor(...base, undefined, undefined, undefined, undefined, undefined, undefined, { taskNotification: true })).toBe('c09-task-notification')
})

test('W1-e 并存取编号序最前：subagent 与通知行同挂 → c05-subagent（data-sup 单值，行可见性不依赖它）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, {
      subagent: true,
      reasoning: true,
      memoryCitations: true,
      compaction: true,
      taskNotification: true,
    }),
  ).toBe('c05-subagent')
})

test('W1-e 可操作态赢过行态：c10 待答 / c11 定时列表在场时行态让位（更具体可操作态先赢——c10 先例同向）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', { question: true }, undefined, undefined, undefined, undefined, undefined, { subagent: true }),
  ).toBe('c10-question')
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, { scheduled: true }, undefined, undefined, { compaction: true }),
  ).toBe('c11-scheduled')
})

test('W1-e 真值缺省不成立：transcript 缺省（undefined）五态不出现——既有调用点零变化', () => {
  expect(supStateFor([DUI], routeOf(W1E_ROUTE), 'chat')).toBeNull()
  expect(supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, true)).toBeNull()
})

test('W1-e pane 非 chat：行态不成立（行本体在 #pane-chat）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'terminal', undefined, undefined, undefined, undefined, undefined, undefined, { subagent: true }),
  ).toBeNull()
})

test('W1-e 行态在 c24-transcript/picker 之前：行在场即转录非空，两态互斥由构造保证（行态赢）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, { picker: true }, undefined, undefined, { reasoning: true }),
  ).toBe('c06-reasoning')
})

test('useSupState 透传 transcript（第 10 参）：行态成立时如实设 data-sup、条件消失摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ transcript }: { transcript?: Partial<TranscriptSupTruth> }) => {
    useSupState({ projects: [DUI], route: routeOf(W1E_ROUTE), pane: 'chat', transcript })
    return null
  }
  render(<Probe transcript={{ compaction: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c08-compaction')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c08-compaction"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '行形态消失时摘掉').toBeNull()
})

// ---------------- 设置面五状态（9b-乙 2026-12-11，supStateFor 第 11 参 settings，追加不重排） ----------------
// 成立条件与优先链见 supState.ts 头注「c17-appearance / c22-* / c23-remote-confirm」段：设置对话框
// 开着并落到对应分区/子页签（C22 再加内层对话框开；C23 再加设备行确认态）；设置分支在最前
// （对话框层在最上，c28 向导 override 同语义），无对应组合时如实让位底层路由态。

const SETTINGS_ROUTE = { name: 'session', sessionId: 'dui-1' }
// 空转录星座（DUI 的会话 msgs=42 不出 c24-transcript——让位断言要用 0 消息会话）。
const DUI_EMPTY: ConstellationVM = { ...DUI, sessions: [vm({ id: 'dui-1', title: '空转录会话', provider: 'claude', st: 'idle', msgs: 0 })] }

test('9b c17-appearance：设置开 + appear 分区（不要求任何内层对话框）', () => {
  const truth: Partial<SettingsSupTruth> = { open: true, sec: 'appear' }
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, truth)).toBe('c17-appearance')
})

test('9b c22-provider-login：设置开 + agents + 登录内层对话框开（SUPS 落点 agents/account）', () => {
  const truth: Partial<SettingsSupTruth> = { open: true, sec: 'agents', sub: 'account', providerLogin: true }
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, truth)).toBe('c22-provider-login')
})

test('9b c22-mcp-form / c22-skills：内层对话框只认对应子页签（mcp/skills）', () => {
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'agents', sub: 'mcp', mcpForm: true })).toBe('c22-mcp-form')
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'agents', sub: 'mcp' })).toBeNull()
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'agents', sub: 'skills', skills: true })).toBe('c22-skills')
})

test('9b c23-remote-confirm：设置开 + remote 分区 + 设备行确认态在场', () => {
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'remote', deviceConfirming: true })).toBe('c23-remote-confirm')
  // 设备段在场但无确认行：不成立（c23 = 两步确认态，不是设备列表态）
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'remote' })).toBeNull()
})

test('9b 分区错位不成立：mcpForm 只认 agents、deviceConfirming 只认 remote（SUPS 落点逐字）', () => {
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'remote', mcpForm: true })).toBeNull()
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'appear', deviceConfirming: true })).toBe('c17-appearance')
})

test('9b 设置开而无对应组合：如实让位底层路由态（git/api/notif/security/about 分区与空组合不占 data-sup）', () => {
  for (const sec of ['git', 'api', 'notif', 'security', 'about'] as const) {
    expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec }), `${sec} 分区无登记状态`).toBeNull()
  }
  // agents/account 无内层 → 让位（会话无消息 → c24-transcript 照常成立）
  expect(supStateFor([DUI_EMPTY], routeOf(SETTINGS_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: true, sec: 'agents', sub: 'account' })).toBe('c24-transcript')
})

test('9b 设置分支在最前：压过底层会话态（对话框层在最上——c10 待答 / c24-transcript 让位；c28 向导 override 同语义）', () => {
  const truth: Partial<SettingsSupTruth> = { open: true, sec: 'appear' }
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', { question: true, elicitation: false }, undefined, undefined, undefined, undefined, undefined, undefined, truth)).toBe('c17-appearance')
  // 设置关（open=false 或缺省）：c10 照常赢——既有优先链零变化
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat', { question: true, elicitation: false }, undefined, undefined, undefined, undefined, undefined, undefined, { open: false, sec: 'appear' })).toBe('c10-question')
})

test('9b 缺省不成立：settings 缺省（undefined）五态不出现——既有调用点零变化（追加不重排）', () => {
  expect(supStateFor([DUI_EMPTY], routeOf(SETTINGS_ROUTE), 'chat')).toBe('c24-transcript')
  expect(supStateFor([DUI], routeOf(SETTINGS_ROUTE), 'chat'), '有消息会话：无任何补稿态（既有口径不变）').toBeNull()
  expect(supStateFor([], routeOf({ name: 'canvas' }), 'chat')).toBe('c24-l2')
})

test('9b useSupState 透传 settings（第 11 参）：成立时如实设 data-sup、设置关闭摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ settings }: { settings?: Partial<SettingsSupTruth> }) => {
    useSupState({ projects: [DUI], route: routeOf(SETTINGS_ROUTE), pane: 'chat', settings })
    return null
  }
  render(<Probe settings={{ open: true, sec: 'remote', deviceConfirming: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c23-remote-confirm')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c23-remote-confirm"></div>'
  render(<Probe settings={{ open: false, sec: 'remote', deviceConfirming: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '设置关闭时摘掉（data-sup 回到底层路由态口径）').toBeNull()
})

// —— W1-e 小批②（2026-12-11）：c03/c04 五态的弹窗真值（dialogs 参——原第 11 位，9b-乙 settings 并入后按规则七⑥逐成员并集顺延为第 12 参，2026-12-12）——
// 位置参数：projects / route / pane / interactive / archivedSessionsCount / sessionHasMessages /
// composer / git / wsOffline / transcript / settings / dialogs（追加不重排）。open 四值互斥由构造保证
// （useDialogs 追加四类一次只开一屏）；c03 两分支按 customOnly 真值取（锚点 builtInModelsHidden
// 同一谓词）；弹窗态在会话路由链最前（c24-chat 的 404 检查之后）——模态层是最具体的可操作态。
// 注意：pane 非 chat 时弹窗态仍成立——弹窗层壳在 #canvas 层、盖住全部 pane（c20 的 pane 限定
// 不适用：c20 载体在 pane 内，弹窗载体在 pane 上）。

test('W1-e② c04-help：命令结果弹窗开着且为 help 屏（dialogs.open=help）→ c04-help', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'help' }),
  ).toBe('c04-help')
})

test('W1-e② c04-status / c04-models：同理各按 open 枚举成立（三形态按命令结果真值分支）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'status' }),
  ).toBe('c04-status')
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'models' }),
  ).toBe('c04-models')
})

test('W1-e② c03-modellib：模型库开、目录非「仅我的模型」形态（customOnly 缺省/假）→ 常规态', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'modellib' }),
  ).toBe('c03-modellib')
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'modellib', customOnly: false }),
  ).toBe('c03-modellib')
})

test('W1-e② c03-modellib-custom-only：CUSTOM_MODELS_ONLY 开且有自定义模型（customOnly=true）→ 内置隐藏分支', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'modellib', customOnly: true }),
  ).toBe('c03-modellib-custom-only')
})

test('W1-e② dialogs 缺省：undefined 五态不成立——既有调用点零变化（追加不重排）', () => {
  expect(supStateFor([DUI], routeOf(W1E_ROUTE), 'chat')).toBeNull()
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, { subagent: true }),
  ).toBe('c05-subagent')
})

test('W1-e② 弹窗态赢过全部会话态：c10 待答 / c11 定时 / 转录行态同挂时模态弹窗先成立（更具体可操作态赢——模态是链首）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', { question: true }, undefined, undefined, { scheduled: true }, undefined, undefined, { subagent: true }, undefined, { open: 'help' }),
  ).toBe('c04-help')
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'chat', { question: true }, undefined, undefined, { scheduled: true }, undefined, undefined, { compaction: true }, undefined, { open: 'modellib', customOnly: true }),
  ).toBe('c03-modellib-custom-only')
})

test('W1-e② c24-chat 仍在弹窗态之前：会话 404 时弹窗数据链已断（App 回执 null 关闭弹窗），404 照常成立', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'session', sessionId: 'nope' }), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'help' }),
  ).toBe('c24-chat')
})

test('W1-e② pane 非 chat：弹窗态仍成立（弹窗层壳在 #canvas 层盖住全部 pane——不 gate pane）', () => {
  expect(
    supStateFor([DUI], routeOf(W1E_ROUTE), 'terminal', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'status' }),
  ).toBe('c04-status')
})

test('W1-e② 路由非 session：弹窗真值不参与计算（弹窗入口只在会话路由；canvas/project/tool 各回各态）', () => {
  expect(
    supStateFor([], routeOf({ name: 'canvas' }), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'help' }),
  ).toBe('c24-l2')
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { open: 'models' }),
  ).toBeNull()
})

test('useSupState 透传 dialogs（第 12 参）：弹窗态成立时如实设 data-sup、关闭摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ dialogs }: { dialogs?: { open?: 'help' | 'status' | 'models' | 'modellib'; customOnly?: boolean } }) => {
    useSupState({ projects: [DUI], route: routeOf(W1E_ROUTE), pane: 'chat', dialogs })
    return null
  }
  render(<Probe dialogs={{ open: 'modellib', customOnly: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c03-modellib-custom-only')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c03-modellib-custom-only"></div>'
  render(<Probe />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '弹窗关闭时摘掉').toBeNull()
})

// —— c26/c27 两态（8b-4a 2026-12-12）：tools 参数（第 13 参，c20 的 git 第 8 参施工批先例——
// 追加不重排；头注「c26/c27 的产品成立条件已随施工补进」段）。缺省 undefined 两态不成立，
// 既有调用点零变化。

test('c26-plugin-node：项目路由 + L1 工具格真实插件节点在场（pluginNode=true，SUPS {level:1}）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'project', projectId: 'dui' }), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { pluginNode: true }),
  ).toBe('c26-plugin-node')
})

test('c26 让位 c24-l1：空项目态更需要 data-sup（空态卡可见性吃切片规则；插件节点族渲染不带 .sup，不依赖属性）', () => {
  const empty = { ...DUI, sessions: [] }
  expect(
    supStateFor([empty], routeOf({ name: 'project', projectId: 'dui' }), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { pluginNode: true }),
  ).toBe('c24-l1')
})

test('c26 不成立：pluginNode 缺省 / 非项目路由（工具格节点只在 L1 项目层在场）', () => {
  expect(supStateFor([DUI], routeOf({ name: 'project', projectId: 'dui' }), 'chat')).toBeNull()
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'stats' }), 'stats', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { pluginNode: true }),
  ).toBeNull()
  expect(
    supStateFor([], routeOf({ name: 'canvas' }), 'chat', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { pluginNode: true }),
  ).toBe('c24-l2')
})

test('c27-stats-source：tool/stats 路由 + pane 前台 + 数据来源横幅在场（statsSource=true，SUPS {level:0,pane:pane-stats}）', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'stats' }), 'stats', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { statsSource: true }),
  ).toBe('c27-stats-source')
})

test('c27 不成立：pane 切走（keep-alive 横幅仍挂而面不在前台——c20 的 pane 限定同款）/ 路由非 stats / statsSource 缺省', () => {
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'stats' }), 'git', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { statsSource: true }),
  ).toBeNull()
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'git' }), 'git', undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { statsSource: true }),
  ).toBeNull()
  expect(
    supStateFor([DUI], routeOf({ name: 'tool', projectId: 'dui', tool: 'stats' }), 'stats'),
  ).toBeNull()
})

test('useSupState 透传 tools（第 13 参）：c26/c27 成立时如实设 data-sup、条件消失摘掉', () => {
  document.body.innerHTML = '<div id="canvas"></div>'
  const Probe = ({ route, pane, tools }: { route: { name: string; projectId?: string; tool?: string }; pane: string; tools?: { pluginNode?: boolean; statsSource?: boolean } }) => {
    useSupState({ projects: [DUI], route: routeOf(route), pane, tools })
    return null
  }
  render(<Probe route={{ name: 'project', projectId: 'dui' }} pane="chat" tools={{ pluginNode: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c26-plugin-node')
  cleanup()
  render(<Probe route={{ name: 'tool', projectId: 'dui', tool: 'stats' } } pane="stats" tools={{ statsSource: true }} />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup')).toBe('c27-stats-source')
  cleanup()
  document.body.innerHTML = '<div id="canvas" data-sup="c27-stats-source"></div>'
  render(<Probe route={{ name: 'tool', projectId: 'dui', tool: 'stats' } } pane="stats" />)
  expect(document.getElementById('canvas')!.getAttribute('data-sup'), '条件消失时摘掉').toBeNull()
})
