// src/m3x/tests/statsPane.test.tsx —— 第 6 期任务 6：Project Stats 第一方表面（StatsSurface，DEC-10）。
// 事实源 = SSOT design-X1-refine-412.html：
// - 演示模式 renderToStaticMarkup 与手抄 SSOT L1503-1523（.statswrap 整段：.t-title/.t-body-s 副标题
//   原文、三 .stat-card、五 .hbar-row 内联 width 逐值 + accent 逐值、.list-row 两组）逐字符相等
//   （演示 = SSOT 示意值字面量，不发网络请求——DEC-10 的 mock 策略）；
// - statsApi 的 URL 拼装单测（GET /api/plugins/project-stats/rpc/stats?path=<encoded>——既有 rpc 代理
//   plugins.routes.ts:37 的转发路径，不改服务端路由）；
// - 产品模式：fetch 参数（path=projectPath）、成功渲染（数值格式化 + 五横条 top4+其他 + 两组行）、
//   失败/停用渲染三卡「—」+ console.warn（C27 定稿语义：横幅如实说明兜底）；
// - C27/Q13 产品接线（8b-4a 2026-12-12）：副标题真实来源说明（产品不显示「数值为示意」——演示
//   保留 SSOT 原文，上方逐字符断言不动）、.sup-src-banner 数据来源横幅（class 不带 .sup）、
//   加载中 .gh-loadbar.show 波浪进度、onStatsSup 真值上报（c20 onGitSup 同款单写者通道）；
// - s11-stats.css 切片锚点（组件零样式）；
// - ToolPanes 挂载冒烟（stats 路由 + demoStats → #pane-stats 有内容）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, render, waitFor } from '@testing-library/react'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

import { ImmersiveLayer } from '@/m3x/shell/ImmersiveLayer'
import type { ToolsSupTruth } from '@/m3x/shell/supState'
import { StatsSurface } from '@/m3x/tools/stats/StatsSurface'
import { statsRpcPath } from '@/m3x/tools/stats/statsApi'
import { ToolPanes } from '@/m3x/tools/ToolPanes'

// ToolPanes 静态引入 TerminalSurface → useShellRuntime → useShellTerminal → @xterm 全链；本文件
// 不渲染终端表面，惰性桩把 @xterm 的 jsdom canvas 探针 stderr 挡掉（gitPane/filesPane 同款口径）。
vi.mock('@/modules/shell/hooks/useShellTerminal', () => ({
  useShellTerminal: () => ({ isInitialized: false, clearTerminalScreen() {}, disposeTerminal() {} }),
}))

// ---------------- 产品模式的取数层桩（@/shared/api 的 api.plugins.rpc，DEC-10 既有客户端通道） ----------------

const { rpcSpy, jsonResponse } = vi.hoisted(() => {
  const rpcSpy = vi.fn()
  const jsonResponse = (payload: unknown): Response =>
    new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  return { rpcSpy, jsonResponse }
})

vi.mock('@/shared/api', async () => {
  const actual = await import('@/shared/api')
  return {
    ...actual,
    api: {
      ...actual.api,
      plugins: {
        ...actual.api.plugins,
        rpc: (...args: Parameters<typeof actual.api.plugins.rpc>) => rpcSpy(...args),
      },
    },
  }
})

// 演示载荷 = SSOT 示意值同源的数值（三卡 1,247 / 186,420 / 42.6 MB；五横条 58/22/9/6/5 恰好复现
// SSOT 内联 width——1247 件的构成取整后逐值命中，格式化函数的逐值断言锚点）。
const STATS_PAYLOAD = {
  totalFiles: 1247,
  totalLines: 186420,
  totalSize: 44652550, // = 42.589… MB → '42.6 MB'
  byExtension: [
    ['.ts', 723], ['.tsx', 274], ['.css', 112], ['.json', 75], ['.md', 63],
  ] as ReadonlyArray<readonly [string, number]>,
  largest: [
    { name: 'package-lock.json', size: 985664 }, // 962.56 KB → '963 KB'
    { name: 'big-bundle.js', size: 4404019 }, // 4.2001 MB → '4.2 MB'
    { name: 'server/index.ts', size: 21504 }, // 21 KB
  ],
  recent: [
    { name: 'src/modules/chat/composer/SteeredMessageCard.tsx', mtime: Date.now() - 2 * 3600_000 },
    { name: 'src/modules/terminal/TerminalPanel.tsx', mtime: Date.now() - 5 * 3600_000 },
  ],
}

// ---------------- 演示模式：DOM 与 SSOT L1503-1523（.statswrap 手抄）逐字符相等 ----------------

test('演示模式 DOM 与 SSOT L1503-1523（.statswrap 手抄，内联 width 逐值）逐字符相等', () => {
  const html = renderToStaticMarkup(React.createElement(StatsSurface, { demo: {} }))
  expect(
    html,
  ).toBe(
    '<div class="statswrap">'
    + '<div class="t-title">Project Stats</div>'
    + '<div class="t-body-s" style="color:var(--on-surface-var);margin:2px 0 14px">bundled-plugins/project-stats · 画布上的插件节点 · 数值为示意</div>'
    + '<div class="stats-grid">'
    + '<div class="stat-card"><div class="sl">文件数</div><div class="sv">1,247</div></div>'
    + '<div class="stat-card"><div class="sl">代码行数</div><div class="sv">186,420</div></div>'
    + '<div class="stat-card"><div class="sl">总大小</div><div class="sv">42.6 MB</div></div>'
    + '</div>'
    + '<div class="set-sec">文件类型</div>'
    + '<div class="hbar-row"><span class="hn">TypeScript</span><span class="hbar"><span class="hfill" style="width:58%;background:var(--a1)"></span></span><span class="hv">58%</span></div>'
    + '<div class="hbar-row"><span class="hn">TSX</span><span class="hbar"><span class="hfill" style="width:22%;background:var(--a2)"></span></span><span class="hv">22%</span></div>'
    + '<div class="hbar-row"><span class="hn">CSS</span><span class="hbar"><span class="hfill" style="width:9%;background:var(--a4)"></span></span><span class="hv">9%</span></div>'
    + '<div class="hbar-row"><span class="hn">JSON</span><span class="hbar"><span class="hfill" style="width:6%;background:var(--a6)"></span></span><span class="hv">6%</span></div>'
    + '<div class="hbar-row"><span class="hn">其他</span><span class="hbar"><span class="hfill" style="width:5%;background:var(--a3)"></span></span><span class="hv">5%</span></div>'
    + '<div class="set-sec">最大文件</div>'
    + '<div class="list-row"><svg class="ic"><use href="#i-file"></use></svg><span class="lr-main" title="package-lock.json">package-lock.json</span><span class="lr-sub">962 KB</span></div>'
    + '<div class="list-row"><svg class="ic"><use href="#i-file"></use></svg><span class="lr-main" title="src/shared/types.ts">src/shared/types.ts</span><span class="lr-sub">64 KB</span></div>'
    + '<div class="list-row"><svg class="ic"><use href="#i-file"></use></svg><span class="lr-main" title="server/index.ts">server/index.ts</span><span class="lr-sub">21 KB</span></div>'
    + '<div class="set-sec">最近修改</div>'
    + '<div class="list-row"><svg class="ic"><use href="#i-edit"></use></svg><span class="lr-main" title="src/modules/chat/composer/SteeredMessageCard.tsx">src/modules/chat/composer/SteeredMessageCard.tsx</span><span class="lr-sub">2 小时前</span></div>'
    + '<div class="list-row"><svg class="ic"><use href="#i-edit"></use></svg><span class="lr-main" title="src/modules/terminal/TerminalPanel.tsx">src/modules/terminal/TerminalPanel.tsx</span><span class="lr-sub">5 小时前</span></div>'
    + '</div>',
  )
})

// ---------------- statsApi：URL 拼装单测（既有 rpc 代理的转发路径，plugins.routes.ts:37） ----------------

test('statsRpcPath：project-stats rpc 的转发路径 = stats?path=<encodeURIComponent(projectPath)>', () => {
  expect(statsRpcPath('/repo/dir')).toBe('stats?path=%2Frepo%2Fdir')
  expect(statsRpcPath('/home/u/my app')).toBe('stats?path=%2Fhome%2Fu%2Fmy%20app')
})

// ---------------- 产品模式：fetch 参数 + 成功渲染（mock api.plugins.rpc） ----------------

test('产品模式成功：rpc 取数参数 path=projectPath + 三卡/五横条/两组行渲染', async () => {
  rpcSpy.mockResolvedValueOnce(jsonResponse(STATS_PAYLOAD))
  render(<StatsSurface projectPath="/repo/dir" />)
  await waitFor(() => expect(document.querySelectorAll('.stat-card').length).toBe(3))
  expect(rpcSpy.mock.calls[0]).toStrictEqual(['project-stats', 'GET', 'stats?path=%2Frepo%2Fdir'])
  // 三卡：千分位与体积格式化（fmtInt/fmtSize 的逐值锚点）
  const sv = [...document.querySelectorAll('.stat-card .sv')].map((el) => el.textContent)
  expect(sv).toStrictEqual(['1,247', '186,420', '42.6 MB'])
  // 五横条：top4 + 其他；percent 取整恰复现 58/22/9/6/5；accent 按 SSOT 位次 a1/a2/a4/a6/a3
  const bars = [...document.querySelectorAll('.hbar-row')].map((row) => ({
    name: row.querySelector('.hn')!.textContent,
    width: (row.querySelector('.hfill') as HTMLElement).style.width,
    accent: (row.querySelector('.hfill') as HTMLElement).style.background,
    hv: row.querySelector('.hv')!.textContent,
  }))
  expect(bars).toStrictEqual([
    { name: 'TypeScript', width: '58%', accent: 'var(--a1)', hv: '58%' },
    { name: 'TSX', width: '22%', accent: 'var(--a2)', hv: '22%' },
    { name: 'CSS', width: '9%', accent: 'var(--a4)', hv: '9%' },
    { name: 'JSON', width: '6%', accent: 'var(--a6)', hv: '6%' },
    { name: '其他', width: '5%', accent: 'var(--a3)', hv: '5%' },
  ])
  // 两组行：最大文件 3 行（size 格式化）+ 最近修改 2 行（相对时间）
  const rows = [...document.querySelectorAll('.list-row')].map((row) => ({
    main: (row.querySelector('.lr-main') as HTMLElement).getAttribute('title'),
    sub: row.querySelector('.lr-sub')!.textContent,
  }))
  expect(rows).toStrictEqual([
    { main: 'package-lock.json', sub: '963 KB' },
    { main: 'big-bundle.js', sub: '4.2 MB' },
    { main: 'server/index.ts', sub: '21 KB' },
    { main: 'src/modules/chat/composer/SteeredMessageCard.tsx', sub: '2 小时前' },
    { main: 'src/modules/terminal/TerminalPanel.tsx', sub: '5 小时前' },
  ])
})

// ---------------- 产品模式：失败/停用 → 三卡「—」+ console.warn（C27 缺口兜底） ----------------

test('产品模式失败：rpc 拒绝 → 三卡「—」+ console.warn（SSOT 未画错误态，随 C27 定稿）', async () => {
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  rpcSpy.mockRejectedValueOnce(new Error('plugin disabled'))
  render(<StatsSurface projectPath="/repo/dir" />)
  await waitFor(() => {
    const sv = [...document.querySelectorAll('.stat-card .sv')].map((el) => el.textContent)
    expect(sv).toStrictEqual(['—', '—', '—'])
  })
  expect(warnSpy.mock.calls.length > 0, '失败路径有 console.warn').toBeTruthy()
  expect(document.querySelectorAll('.hbar-row').length, '无数据不渲染横条（错误态随 C27 补稿）').toBe(0)
})

test('产品模式停用/缺项目路径（projectPath=null）：不发请求，三卡「—」', () => {
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  render(<StatsSurface projectPath={null} />)
  const sv = [...document.querySelectorAll('.stat-card .sv')].map((el) => el.textContent)
  expect(sv).toStrictEqual(['—', '—', '—'])
  expect(rpcSpy.mock.calls.length, '不发网络请求').toBe(0)
  expect(warnSpy.mock.calls.length, '缺路径是静默空态（非失败，不 warn）').toBe(0)
})

// ---------------- C27/Q13 产品接线（8b-4a：横幅 / 副标题真值 / 加载进度 / 真值上报） ----------------

test('Q13 产品副标题：真实来源说明（插件 rpc /stats + 真实路径），不含「数值为示意」', async () => {
  rpcSpy.mockResolvedValueOnce(jsonResponse(STATS_PAYLOAD))
  render(<StatsSurface projectPath="/repo/dir" />)
  await waitFor(() => expect(document.querySelectorAll('.stat-card').length).toBe(3))
  const subtitle = document.querySelector('.statswrap .t-body-s')!
  expect(subtitle.textContent).toBe('bundled-plugins/project-stats · rpc /stats · /repo/dir')
  expect(subtitle.textContent.includes('数值为示意'), '产品模式不显示演示文案（Q13 批准）').toBeFalsy()
})

test('Q13 缺路径副标题：来源段保留、路径位显示「—」（拿得到的写来源，拿不到显示「—」）', () => {
  render(<StatsSurface projectPath={null} />)
  const subtitle = document.querySelector('.statswrap .t-body-s')!
  expect(subtitle.textContent).toBe('bundled-plugins/project-stats · rpc /stats · —')
})

test('C27 数据来源横幅：.sup-src-banner 在场（class 不带 .sup——产品类名归一）、rpc 路径与真实 path 进文案', () => {
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  render(<StatsSurface projectPath="/repo/dir" />)
  const banner = document.querySelector('.statswrap .sup-src-banner')
  expect(banner, '横幅在 .statswrap 首位（草案同位）').toBeTruthy()
  expect(banner!.className, '产品元素不带 .sup 类（c15 chip 类名归一先例）').toBe('sup-src-banner')
  expect(banner!.getAttribute('role')).toBe('status')
  expect(banner!.textContent!.includes('数据来源：插件 rpc')).toBeTruthy()
  expect(banner!.textContent!.includes('GET /api/plugins/project-stats/rpc/stats?path=/repo/dir'), '真实项目路径进来源说明').toBeTruthy()
  expect(banner!.textContent!.includes('「—」兜底'), '兜底语义如实说明').toBeTruthy()
  // 横幅是首个子元素（.t-title 之前——sup-01 迁入段同位）
  expect(banner!.previousElementSibling).toBeNull()
  // （warnSpy 只为静音无 mock 载荷时 rpc 兜底的异步 warn——失败路径的 warn 断言在专属用例里。）
  void warnSpy
})

test('C27 加载语义：请求在途渲染 .gh-loadbar.show 波浪进度，落定即消失', async () => {
  let resolveRpc: (v: Response) => void = () => {}
  rpcSpy.mockReturnValueOnce(new Promise<Response>((resolve) => { resolveRpc = resolve }))
  render(<StatsSurface projectPath="/repo/dir" />)
  const loadbar = document.querySelector('.statswrap .gh-loadbar.show')
  expect(loadbar, '加载中：波浪进度在场').toBeTruthy()
  expect(loadbar!.getAttribute('aria-label')).toBe('加载中')
  expect(loadbar!.querySelector('.wave-svg'), '波浪 svg（.gh-loadbar 既有基元）').toBeTruthy()
  expect(loadbar!.textContent!.includes('加载中 · 正在读取项目统计（rpc /stats）')).toBeTruthy()
  resolveRpc(jsonResponse(STATS_PAYLOAD))
  await waitFor(() => expect(document.querySelectorAll('.stat-card .sv')[0]!.textContent).toBe('1,247'))
  expect(document.querySelector('.statswrap .gh-loadbar'), '落定后进度条消失').toBeNull()
})

test('C27 兜底态无进度条：rpc 拒绝后三卡「—」且 .gh-loadbar 不在场（横幅如实说明兜底）', async () => {
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
  rpcSpy.mockRejectedValueOnce(new Error('plugin disabled'))
  render(<StatsSurface projectPath="/repo/dir" />)
  await waitFor(() => {
    const sv = [...document.querySelectorAll('.stat-card .sv')].map((el) => el.textContent)
    expect(sv).toStrictEqual(['—', '—', '—'])
  })
  expect(document.querySelector('.statswrap .gh-loadbar'), '失败兜底不是加载中').toBeNull()
  expect(document.querySelector('.statswrap .sup-src-banner')).toBeTruthy()
  expect(warnSpy.mock.calls.length > 0).toBeTruthy()
})

test('onStatsSup 真值上报：产品面挂载回执 {statsSource:true}、卸载回执假值（c20 onGitSup 同款单写者通道）', async () => {
  rpcSpy.mockResolvedValueOnce(jsonResponse(STATS_PAYLOAD))
  const truth: ToolsSupTruth[] = []
  const onStatsSup = (t: ToolsSupTruth): void => { truth.push(t) }
  const { unmount } = render(<StatsSurface projectPath="/repo/dir" onStatsSup={onStatsSup} />)
  await waitFor(() => expect(truth.length).toBeGreaterThan(0))
  expect(truth[0]).toStrictEqual({ statsSource: true })
  unmount()
  expect(truth[truth.length - 1]).toStrictEqual({ statsSource: false })
})

test('演示模式不消费 onStatsSup、不渲染横幅/进度条（l0.stats 既有对账 DOM 不变）', () => {
  const onStatsSup = vi.fn()
  const html = renderToStaticMarkup(React.createElement(StatsSurface, { demo: {}, onStatsSup }))
  expect(html.includes('sup-src-banner'), '演示无横幅').toBeFalsy()
  expect(html.includes('gh-loadbar'), '演示无进度条').toBeFalsy()
  expect(html.includes('数值为示意'), '演示保留 SSOT 原文').toBeTruthy()
  expect(onStatsSup, '演示模式不消费上报（renderToStaticMarkup 不跑 effect，挂载路径也不消费）').not.toHaveBeenCalled()
})

// ---------------- 切片锚点：样式全来自生成切片（组件零样式规则） ----------------

test('s11-stats.css 切片锚点在场（三卡/横条/两组行的规则无 JS 参与）', () => {
  const s11 = readFileSync(resolve(process.cwd(), 'src/m3x/generated/s11-stats.css'), 'utf8')
  expect(s11.includes('.statswrap{'), '.statswrap 在切片').toBeTruthy()
  expect(s11.includes('.stat-card .sv{'), '三卡数值规则在切片').toBeTruthy()
  expect(s11.includes('.hbar-row .hfill{'), '横条填充规则在切片（内联 width/accent 只供取值）').toBeTruthy()
  expect(s11.includes('.list-row .lr-sub{'), '两组行副文本规则在切片').toBeTruthy()
})

// ---------------- ToolPanes 挂载冒烟（stats 路由 + demoStats → #pane-stats 有内容） ----------------

test('ToolPanes：stats 路由 + demoStats → .statswrap 挂进 #pane-stats（PanePortal，不改六 pane 骨架）', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"></div>'
  render(
    <>
      <ImmersiveLayer pane="stats" projName="devanywhere-ui" nodeName="修复 Chat 流式 Markdown 抖动" />
      <ToolPanes
        route={{ name: 'tool', projectId: 'dui', tool: 'stats' }}
        pane="stats"
        projects={[]}
        demoStats={{}}
      />
    </>,
  )
  expect(document.querySelector('#pane-stats .statswrap'), 'StatsSurface 经 PanePortal 挂进 #pane-stats').toBeTruthy()
  expect(document.querySelector('#pane-stats .stats-grid'), '三卡容器在 pane 里').toBeTruthy()
})

// ---------------- 清理 ----------------

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  rpcSpy.mockReset()
  vi.restoreAllMocks()
})
