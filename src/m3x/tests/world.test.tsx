// src/m3x/tests/world.test.tsx —— 世界渲染 + 星尘（SSOT renderWorld L1979-2011 / nodeHTML L1922-1937 /
// 星尘 IIFE L2885-2894）。期望 HTML 串是从 SSOT 模板逐字符手抄的（React 序列化形态：<use> 带闭合标签）；
// 节点微漂的随机时长/delay 用确定性 rng（逐调用 0.5）钉值，全骨架比对时剥离。
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

import { seededRandom } from '@/m3x/motion/seededRandom'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { FIXED_TOOLS, type ConstellationVM, type NodeVM, type ToolSubTruth, type ToolVM } from '@/m3x/viewmodels'

// 播种真值（= FIXTURE_TOOL_TRUTH / l1.test SEED 同值）：orb-tool 的 title 含 t.sub 字面
// （SSOT renderOrbit L2118）——renderWorld 模板的字节级对账渲染显式播种（R-13① 残留收口：
// 产品态不播种走 useToolSubTruth；title 不进 parity 骨架签名，播种只服务本文件的模板契约）。
const WORLD_TOOL_TRUTH: Record<string, ToolSubTruth> = {
  dui: { filesChanged: 6, gitBranch: 'feat/terminal-v2', gitAheadBehind: '↑2↓1', boardOpen: 5, boardClosed: 3 },
  p2p: { filesChanged: 6, gitBranch: 'feat/terminal-v2', gitAheadBehind: '↑2↓1', boardOpen: 5, boardClosed: 3 },
  eb: { filesChanged: 6, gitBranch: 'feat/terminal-v2', gitAheadBehind: '↑2↓1', boardOpen: 5, boardClosed: 3 },
}

// ---------------- 演示 VM（与 SSOT PROJECTS 数据字面量同值，见 demo-data.json） ----------------

const vm = (n: Partial<NodeVM> & Pick<NodeVM, 'id' | 'title' | 'provider' | 'st'>): NodeVM => ({
  icon: n.provider === 'claude' ? 'i-claude' : n.provider === 'zcode' ? 'i-zcode' : 'i-chat',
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
  sessions: [
    vm({ id: 'dui-1', title: '修复 Chat 流式 Markdown 抖动', provider: 'claude', st: 'run', unread: 3, msgs: 42, accent: 0, nx: 5, ny: 16 }),
    vm({ id: 'dui-2', title: '升级 Vite 到 7.0', provider: 'claude', st: 'idle', msgs: 18, accent: 1, nx: 52, ny: 4 }),
    vm({ id: 'dui-3', title: '重构 Quick Settings 抽屉', provider: 'zcode', st: 'attn', unread: 2, msgs: 9, accent: 2, nx: 46, ny: 60 }),
  ],
}
const P2P: ConstellationVM = {
  id: 'p2p',
  name: 'PeerToPeer-net',
  accent: 1,
  x: 59,
  y: 6,
  w: 38,
  h: 44,
  sessions: [
    vm({ id: 'p2p-1', title: 'NAT 穿透：ICE 候选超时', provider: 'claude', st: 'run', unread: 1, msgs: 23, accent: 3, nx: 6, ny: 18 }),
    vm({ id: 'p2p-2', title: '信令 relay 重连风暴排查', provider: 'zcode', st: 'idle', msgs: 11, accent: 4, nx: 54, ny: 6 }),
    vm({ id: 'p2p-3', title: 'WebRTC 数据通道分片传输', provider: 'claude', st: 'idle', msgs: 7, accent: 5, nx: 8, ny: 64 }),
    vm({ id: 'p2p-4', title: 'P2P 引擎 v2.4 灰度放量', provider: 'kimi', st: 'idle', msgs: 5, accent: 0, nx: 54, ny: 60 }),
  ],
}
const EB: ConstellationVM = {
  id: 'eb',
  name: 'DemoDocs 文档',
  accent: 3,
  x: 58,
  y: 58,
  w: 39,
  h: 34,
  sessions: [
    vm({ id: 'eb-1', title: '关卡循环设计文档重写', provider: 'zcode', st: 'idle', msgs: 6, accent: 1, nx: 10, ny: 22 }),
    vm({ id: 'eb-2', title: '物理参数平衡表整理', provider: 'claude', st: 'idle', msgs: 4, accent: 2, nx: 54, ny: 30 }),
  ],
}
const WORLD = [DUI, P2P, EB]

// ---------------- SSOT 模板手抄区（design-proposals/m3x/design-X1-refine-412.html） ----------------
// nodeHTML（L1922-1937）与节点外层 article / renderWorld 骨架（L1981-1990）。
// 随机微漂两行（L1992-1994）不进期望串：全骨架比对前从实际输出里剥离。

const nodeMenu = () =>
  '<div class="menu right" data-nodemenu="" style="top:30px;min-width:180px">'
  + '<button class="mi" data-nact="open"><svg class="ic"><use href="#i-maximize"></use></svg><span class="mi-t">打开节点</span></button>'
  + '<button class="mi" data-nact="rename"><svg class="ic"><use href="#i-edit"></use></svg><span class="mi-t">重命名</span></button>'
  + '<button class="mi" data-nact="bubble"><svg class="ic"><use href="#i-bubble"></use></svg><span class="mi-t">拖出为气泡</span></button>'
  // C18（sup-01 c18-node-menu）：归档在「拖出为气泡」之后、分隔线之上。
  + '<button class="mi" data-nact="archive"><svg class="ic"><use href="#i-archive"></use></svg><span class="mi-t">归档</span></button>'
  + '<div class="menu-sep"></div>'
  + '<button class="mi danger" data-nact="delete"><svg class="ic"><use href="#i-delete"></use></svg><span class="mi-t">删除…</span></button>'
  + '</div>'

const nodeHTML = (n: NodeVM) =>
  '<span class="ring"></span>'
  + '<div class="node-head"><span class="node-ava"><svg class="ic s18"><use href="#' + n.icon + '"></use></svg></span>'
  + '<div class="node-t" title="' + n.title + '">' + n.title + '</div></div>'
  + '<div class="node-meta"><span class="prov-chip">' + n.provider + '</span><span class="node-msgs">' + n.msgs + ' 条</span>'
  + (n.unread ? '<span class="unread-badge">' + n.unread + '</span>' : '')
  + '<span class="st-dot" title="' + (n.st === 'run' ? '运行中' : n.st === 'attn' ? '需注意' : '空闲') + '"></span></div>'
  + '<button class="node-more" aria-label="节点菜单" aria-expanded="false"><svg class="ic"><use href="#i-vdots"></use></svg></button>'
  + nodeMenu()

const nodeArticle = (n: NodeVM, p: ConstellationVM) =>
  '<article class="node ' + n.st + '" tabindex="0" data-node="' + n.id + '" data-proj="' + p.id + '"'
  + ' style="left:' + n.nx + '%;top:' + n.ny + '%;--na:var(--a' + (n.accent + 1) + ')"'
  + ' title="' + n.title + '（' + p.name + '）">'
  + nodeHTML(n)
  + '</article>'

const constellation = (p: ConstellationVM) =>
  '<section class="constellation" data-proj="' + p.id + '"'
  + ' style="left:' + p.x + '%;top:' + p.y + '%;width:' + p.w + '%;height:' + p.h + '%;--ca:var(--a' + (p.accent + 1) + ')">'
  + '<header class="const-head">'
  + '<button class="const-label" data-open-proj="' + p.id + '" title="' + p.name + '"><svg class="ic"><use href="#i-folder-open"></use></svg><span class="const-name">' + p.name + '</span><span class="const-n">' + p.sessions.length + ' 会话</span></button>'
  // C18 任务 8a（sup-01 c18-l1）：星座头在 const-label 与 const-halo 之间多 const-star 与
  // const-menu-anchor（项目菜单）两元素——DOM 逐字取 sup-01 的星座头标记；未星标无 data-starred。
  + '<button class="const-star" aria-pressed="false" aria-label="星标项目" title="星标项目"><svg class="ic s16"><use href="#i-star"></use></svg></button>'
  + '<div class="const-menu-anchor">'
  + '<button class="const-more" aria-label="项目菜单" aria-expanded="false" title="项目菜单"><svg class="ic s16"><use href="#i-vdots"></use></svg></button>'
  + '<div class="menu right" data-constmenu="" style="top:36px;min-width:190px">'
  + '<button class="mi"><svg class="ic"><use href="#i-edit"></use></svg><span class="mi-t">重命名项目</span></button>'
  + '<button class="mi"><svg class="ic"><use href="#i-star"></use></svg><span class="mi-t">星标项目</span></button>'
  + '<div class="menu-sep"></div>'
  + '<button class="mi"><svg class="ic"><use href="#i-archive"></use></svg><span class="mi-t">归档项目</span></button>'
  + '</div></div>'
  + '<span class="const-halo">星座</span></header>'
  + '<div class="const-field">'
  + p.sessions.map((n) => nodeArticle(n, p)).join('')
  + '</div></section>'

// 星座轨道条（SSOT 412 专项 IIFE L2909-2987 的 buildRail）：#world 首位子元素。
// .cd 的 background 由挂载后的 layout effect 写入（getComputedStyle 读已解析的 --ca 色串），
// renderToStaticMarkup 不跑 effect，所以这里的期望串里 .cd 没有内联背景。
const railChip = (p: ConstellationVM, i: number) =>
  '<button type="button" class="crail-chip" data-rail="' + i + '"><span class="cd"></span><span>' + p.name + '</span><span class="cn">' + p.sessions.length + '</span></button>'

const constRail = () =>
  '<nav id="constRail" aria-label="星座快速跳转">' + WORLD.map(railChip).join('') + '</nav>'

// 轨道视图（第 4 期任务 4.1 起 World 挂 OrbitView，renderOrbit L2103-2132）：#orbit 在 #world 与
// FAB 之间的兄弟位置，行内容随星座数据来；四个 id（#orbit/#orbitTrack/#orbitRow/#orbitDetail）
// 与空态文案逐字不变（改断言不改纪律）。
const orbNode = (n: NodeVM) =>
  '<button class="orb-node ' + n.st + (n.st === 'run' ? ' lg' : '') + '" data-orb="' + n.id + '" style="--na:var(--a' + (n.accent + 1) + ')" title="' + n.title + '">'
  + '<span class="ring"></span>'
  + '<span class="node-ava"><svg class="ic s16"><use href="#' + n.icon + '"></use></svg></span>'
  + '<span class="node-t" title="' + n.title + '">' + n.title + '</span>'
  + '<span class="node-meta"><span class="prov-chip">' + n.provider + '</span>' + (n.unread ? '<span class="unread-badge">' + n.unread + '</span>' : '') + '</span>'
  + '</button>'

const orbTool = (t: ToolVM) =>
  '<button class="orb-tool" data-orbtool="' + t.id + '" style="--na:var(--a' + (t.accent + 1) + ')" title="' + t.name + ' · ' + t.sub + '"><svg class="ic s20"><use href="#' + t.icon + '"></use></svg></button>'

const orbitProj = (p: ConstellationVM) =>
  '<div class="orbit-proj"><span class="orbit-proj-label" title="' + p.name + '">' + p.name + '</span>'
  + p.sessions.map(orbNode).join('')
  + '<div class="orb-tools">' + FIXED_TOOLS.map(orbTool).join('') + '</div></div>'

const orbitHtml = () =>
  '<div id="orbit">'
  + '<div class="orbit-track" id="orbitTrack">'
  + '<div class="orbit-line"></div>'
  + '<div class="orbit-row" id="orbitRow">' + WORLD.map(orbitProj).join('') + '</div>'
  + '</div>'
  + '<div class="orbit-detail empty" id="orbitDetail">轨道视图 = 空间画布的一维投影 · 点上方节点在此展开预览</div>'
  + '</div>'

const expectedWorldHtml = () => '<div id="world">' + constRail() + WORLD.map(constellation).join('') + '</div>'
  + orbitHtml()
  // 任务 5 起 World 还挂 FAB Menu（补充说明 §1.5 裁定 5）：SSOT 里它是 #l2 的静态 DOM
  // （L1128-1135），经 fragment 挂在 #world 的兄弟位置——这里照抄同一模板。
  + '<div class="cv-fab anchor">'
  + '<button class="fab" id="cvFab" aria-expanded="false" aria-label="新建"><svg class="ic"><use href="#i-add"></use></svg></button>'
  + '<div class="fabmenu" id="cvFabMenu">'
  + '<button class="fm-item" data-fm="session"><svg class="ic"><use href="#i-chat"></use></svg>新建会话节点</button>'
  + '<button class="fm-item" data-fm="project"><svg class="ic"><use href="#i-folder"></use></svg>新建项目（向导）</button>'
  + '<button class="fm-item" data-fm="terminal"><svg class="ic"><use href="#i-sqterm"></use></svg>新建终端节点</button>'
  + '</div></div>'
  // 第 4 期任务 4.2 起 World 还挂预览环容器（SSOT L1138：#l2 尾部 .cv-fab.anchor 之后），
  // 内容随 hover 由控制器写入——骨架期容器为空（改断言不改纪律，任务 1 的 #orbit 换装同款）。
  + '<div id="previewRing" aria-hidden="true"></div>'

// 节点微漂（L1992-1994：duration=(7.5+rand*5)s、delay=-rand*8s）从实际输出剥离（连同级分隔的 ';' 一起）
const stripAnim = (html: string) => html.replace(/;?animation-duration:[^;"]*;animation-delay:[^;"]*/g, '')

// ---------------- reduced-motion 开关 ----------------

let originalMatchMedia: typeof window.matchMedia
const stubReduce = (reduce: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(() => {
  originalMatchMedia = window.matchMedia
  // ConstRail 的 useLayoutEffect 在 renderToStaticMarkup（SSR 形态渲染器）下必然告警；
  // 本应用无 SSR，静音这一条，其余 console.error 照常透传。
  const origError = console.error.bind(console)
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('useLayoutEffect does nothing on the server')) return
    origError(...args)
  })
})
afterEach(() => {
  window.matchMedia = originalMatchMedia
})

// ---------------- 测试 ----------------

test('World：三星座九节点的骨架逐字符等于 SSOT renderWorld 模板（剥离随机微漂后）', () => {
  const actual = stripAnim(renderToStaticMarkup(<World constellations={WORLD} level={2} toolSubTruthByProject={WORLD_TOOL_TRUTH} />))
  expect(actual).toBe(expectedWorldHtml())
})

test('星座定位 4 值 + --ca 内联样式逐字符等于 VM（含小数宽度）', () => {
  const html = renderToStaticMarkup(
    <World
      constellations={[
        DUI,
        { ...P2P, x: 35.33, y: 51.5, w: 29.33, h: 42.5, accent: 4 },
      ]}
      level={2}
    />,
  )
  expect(html.includes('<section class="constellation" data-proj="dui" style="left:3%;top:10%;width:52%;height:64%;--ca:var(--a1)">')).toBeTruthy()
  expect(html.includes('<section class="constellation" data-proj="p2p" style="left:35.33%;top:51.5%;width:29.33%;height:42.5%;--ca:var(--a5)">')).toBeTruthy()
})

test('st class 三态映射 run/idle/attn；st-dot title 三态；unread-badge 非零才渲染', () => {
  const one = (n: Partial<NodeVM>) =>
    renderToStaticMarkup(<World constellations={[{ ...DUI, sessions: [vm({ id: 'x', title: 't', provider: 'claude', st: 'idle', ...n })] }]} level={2} />)

  const run = one({ st: 'run', unread: 3 })
  expect(run.includes('class="node run"'), 'run class').toBeTruthy()
  expect(run.includes('<span class="st-dot" title="运行中"></span>')).toBeTruthy()
  expect(run.includes('<span class="unread-badge">3</span>')).toBeTruthy()

  const attn = one({ st: 'attn', unread: 2 })
  expect(attn.includes('class="node attn"'), 'attn class').toBeTruthy()
  expect(attn.includes('<span class="st-dot" title="需注意"></span>')).toBeTruthy()

  const idle = one({ st: 'idle' })
  expect(idle.includes('class="node idle"'), 'idle class').toBeTruthy()
  expect(idle.includes('<span class="st-dot" title="空闲"></span>')).toBeTruthy()
  expect(idle.includes('unread-badge'), 'unread=0 不渲染 unread-badge').not.toBeTruthy()
})

test('节点微漂：animation-duration=(7.5+r*5)s、animation-delay=-r*8s，按 [duration, delay] 顺序取数', () => {
  const seq = [0.1, 0.2]
  let i = 0
  const html = renderToStaticMarkup(
    <World constellations={[{ ...DUI, sessions: [DUI.sessions[0]] }]} level={2} rng={() => seq[i++] ?? 0.5} />,
  )
  // (7.5+0.1*5).toFixed(1)='8.0'；(-0.2*8).toFixed(1)='-1.6'；duration 在 delay 之前（SSOT 取数顺序）
  expect(html.includes('style="left:5%;top:16%;--na:var(--a1);animation-duration:8.0s;animation-delay:-1.6s"'), html.slice(0, 400)).toBeTruthy()
})

test('随机数消费：Stars 恰 136 次（每星 [left,top,delay,duration]）、World 恰每节点 2 次、先星后节点', () => {
  // 星尘字段顺序：left → top → delay → duration（SSOT L2889 的一行四取）
  const starSeq = [0.1, 0.2, 0.3, 0.4]
  let si = 0
  const stars = renderToStaticMarkup(<Stars rng={() => starSeq[si++] ?? 0.5} />)
  expect(
    stars.includes('<span class="star" style="left:10.0%;top:20.0%;animation-delay:1.5s;animation-duration:5.6s"></span>'),
    stars,
  ).toBeTruthy()

  let calls = 0
  const counting = () => {
    calls++
    return 0.5
  }
  renderToStaticMarkup(<Stars rng={counting} />)
  expect(calls, 'Stars 恰取 34×4 次').toBe(34 * 4)

  calls = 0
  renderToStaticMarkup(<World constellations={WORLD} level={2} rng={counting} />)
  expect(calls, 'World 恰每节点取 2 次').toBe(9 * 2)

  // 顺序钉：预算 136 恰好用完时节点才取数 → 星尘先于节点
  let budget = 136
  const budgeted = () => {
    if (budget <= 0) throw new Error('节点先于星尘取随机数')
    budget--
    return 0.5
  }
  expect(
    () => renderToStaticMarkup(<><Stars rng={budgeted} /><World constellations={WORLD} level={2} rng={budgeted} /></>),
  ).toThrow(
    /节点先于星尘/,
  )
  expect(budget, '星尘恰好用满 136 的预算').toBe(0)
})

test('seededRandom：同 id 两次调用序列逐值相等；不同 id 序列不同；值域 [0,1)', () => {
  const a = seededRandom('dui-1')
  const b = seededRandom('dui-1')
  const seqA = [a(), a(), a(), a()]
  const seqB = [b(), b(), b(), b()]
  expect(seqA).toStrictEqual(seqB)

  const c = seededRandom('dui-2')
  const seqC = [c(), c(), c(), c()]
  expect(seqA).not.toStrictEqual(seqC)

  for (const v of [...seqA, ...seqC]) {
    expect(v >= 0 && v < 1, `值域 [0,1): ${v}`).toBeTruthy()
  }
})

test('星座轨道条：nav#constRail 是 #world 首位子元素，chip 序号/星座名/节点数逐字符等于 SSOT buildRail', () => {
  const html = renderToStaticMarkup(<World constellations={WORLD} level={2} />)
  expect(html.startsWith('<div id="world"><nav id="constRail" aria-label="星座快速跳转">'), '轨道条是 #world 的首位子元素').toBeTruthy()
  for (let i = 0; i < WORLD.length; i++) {
    expect(html.includes(railChip(WORLD[i], i)), `chip ${i}`).toBeTruthy()
  }
})

test('轨道条色点：挂载后 .cd 的内联 background 等于星座 --ca 的已解析值（SSOT buildRail 同款取法）', async () => {
  const { act } = await import('@testing-library/react')
  const { createRoot } = await import('react-dom/client')
  const container = document.createElement('div')
  document.body.appendChild(container)
  try {
    const root = createRoot(container)
    await act(async () => root.render(<World constellations={WORLD} level={2} />))
    const world = container.querySelector('#world')!
    const bands = world.querySelectorAll('.constellation')
    const dots = world.querySelectorAll<HTMLElement>('.crail-chip .cd')
    expect(dots.length).toBe(WORLD.length)
    dots.forEach((cd, i) => {
      const expected = getComputedStyle(bands[i]).getPropertyValue('--ca').trim()
      expect(cd.style.background, `chip ${i} 的色点取同一计算属性`).toBe(expected)
    })
    await act(async () => root.unmount())
  } finally {
    container.remove()
  }
})

test('轨道条色点语义（SSOT L2963-2964）：constellations 变化→以「当时」的计算样式重建；主题单独变化→色点不动', async () => {
  const { act } = await import('@testing-library/react')
  const { createRoot } = await import('react-dom/client')
  // mock getComputedStyle：只对 .constellation 的 --ca 发「按当前主题解析后的色值」——jsdom 没有
  // CSS 级联，主题切换只能这样模拟（等价于 SSOT 里 var(--aN) 展开后的色串）。
  const original = window.getComputedStyle.bind(window)
  // 色值用 CSSOM 序列化形态（rgb(...)）：style.background 回读时本来就会归一化
  const THEME_CA: Record<string, string> = { spring: 'rgb(46, 125, 67)', sky: 'rgb(20, 147, 223)' }
  let theme = 'spring'
  const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
    const decl = original(el, pseudo ?? null)
    if (el instanceof Element && el.classList.contains('constellation')) {
      return new Proxy(decl, {
        get(target, prop, receiver) {
          if (prop === 'getPropertyValue') {
            return (name: string) => (name === '--ca' ? THEME_CA[theme] : target.getPropertyValue(name))
          }
          return Reflect.get(target, prop, receiver)
        },
      }) as unknown as CSSStyleDeclaration
    }
    return decl
  })
  const container = document.createElement('div')
  document.body.appendChild(container)
  try {
    const root = createRoot(container)
    const arr1 = [P2P, EB]
    const dots = () => Array.from(container.querySelectorAll<HTMLElement>('.crail-chip .cd')).map((d) => d.style.background)
    await act(async () => root.render(<World constellations={arr1} level={2} />))
    expect(dots(), '首挂按当时（spring）计算样式取色').toStrictEqual([THEME_CA.spring, THEME_CA.spring])

    // 主题单独切换：重渲染发生（effect 会跑），但 constellations 未变 → 不重建，色点保持
    theme = 'sky'
    await act(async () => root.render(<World constellations={arr1} level={2} />))
    expect(dots(), '主题单独变化不重建').toStrictEqual([THEME_CA.spring, THEME_CA.spring])

    // constellations 变化 → 以「重建那一刻」（sky）的计算样式重取全部色点
    const arr2 = [...arr1]
    await act(async () => root.render(<World constellations={arr2} level={2} />))
    expect(dots(), '数组变化以当时计算样式重建').toStrictEqual([THEME_CA.sky, THEME_CA.sky])

    await act(async () => root.unmount())
  } finally {
    container.remove()
    spy.mockRestore()
  }
})

test('reduced-motion：matchMedia=reduce 时 Stars 返回 null，World 节点不带微漂内联样式', () => {
  stubReduce(true)
  expect(renderToStaticMarkup(<Stars />)).toBe('')
  const html = renderToStaticMarkup(<World constellations={WORLD} level={2} />)
  expect(html.includes('animation-duration'), 'RM 下不写 animation-duration').not.toBeTruthy()
  expect(html.includes('animation-delay'), 'RM 下不写 animation-delay').not.toBeTruthy()
  expect(html.includes('<div id="world">'), '世界本体照常渲染').toBeTruthy()
})
