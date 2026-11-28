/// <reference types="node" />
// tests/design-geometry/stress.spec.ts —— 压力装置态的 W5 归零线（§7.5 任务 3.8 / 补充说明 §2、§4、§5）。
// 这个状态没有 SSOT 一侧（不需要 openDesign）：自己开页面。几何与主题无关，只跑 spring。
// 卡片选择器不含 .node：节点按 SSOT 自己的落位公式本就互相叠压（允许重叠，不查节点相切）。
import { test, expect, type Browser } from '@playwright/test';
import { freeze } from '../design-parity/freeze';
import { DESIGN_VIEWPORT } from '../design-parity/harness';
import { auditGeometry, type GeometryArgs } from './audit';
import { STRESS_KINDS, type StressKind } from '../../src/m3x/fixture/stress';

type Size = keyof typeof DESIGN_VIEWPORT;
const SIZES: ReadonlyArray<Size> = ['expanded', 'medium', 'compact'];
const NODES: Record<StressKind, number> = { sessions50: 50, sessions200: 200, longTitles: 6, english: 6, emoji: 6 };
const EMPTY = { overlaps: [], hOverflow: [], smallText: [], tinyTargets: [] };

const args = (size: Size): GeometryArgs => ({
  root: '#world',                            // 本任务压的是世界这一面；整画布的归零扫描是第 8 期任务 8.7 的事
  compact: size === 'compact',               // compact 档才查触控目标
  cards: ['.constellation', '.crail-chip'],  // 不含 .node（见文件头注记）
});

// 已登记的 SSOT 缺陷（design-proposals/m3x/X1-412-DEVIATIONS.md「待用户决定」，第 3 期 CP3 由用户定夺；
// 编号只允许 PROP-004 / PROP-005）。命中的档位标 fixme，注记里的实测值来自本 spec 在未加 fixme 时的
// 真实失败（先跑过一遍、亲眼看过它失败，见任务 3 报告）；用户批准并回写 SSOT 后解除标记。
const REGISTERED: Record<StressKind, Partial<Record<Size, string>>> = {
  sessions50: {},
  sessions200: {},
  longTitles: {
    expanded: 'PROP-004（项目名过长溢出胶囊）：实测 hOverflow=[button.const-label]，.const-label scrollWidth/clientWidth = 676/620',
    compact: 'PROP-004：实测 hOverflow=[button.const-label]，.const-label = 726/464，#world = 754/520（名字伸出画布右缘 520 被裁）',
  },
  english: {
    expanded: 'PROP-004 + PROP-005（标题含超长不可断词）：实测 hOverflow=[button.const-label, div.node-t×3]，.const-label = 920/620；.node-t = 641/145（被 overflow:hidden 硬裁、无省略号）',
    compact: 'PROP-004 + PROP-005：实测 hOverflow=[button.const-label, div.const-field]，.const-label = 984/464；.node 被内容撑到 x 27..795（画布右缘 520），#world = 1012/520',
  },
  emoji: {
    expanded: 'PROP-004：实测 hOverflow=[button.const-label]，.const-label scrollWidth/clientWidth = 780/620（44 个 emoji 的项目名溢出胶囊）',
    compact: 'PROP-004：实测 hOverflow=[button.const-label]，.const-label = 826/464，#world = 854/520（伸出画布右缘被裁）',
  },
};

const auditCase = async ({ browser }: { browser: Browser }, kind: StressKind, size: Size) => {
  const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT[size], deviceScaleFactor: 1 })).newPage();
  await page.goto(`/m3x.html?__design=1&state=l2.stress&kind=${kind}&size=${size}&theme=spring`);
  // medium 档 #world 本就 display:none（SSOT L206，让位给第 4 期的轨道视图），这一档量不到东西、
  // 断言为空是如实的空；节点仍在 DOM 里，attached 语义的等待照样成立。
  // 第 4 期任务 4.1 移植轨道视图后，压力装置态要扩到 #orbit。
  await page.waitForFunction((n) => document.querySelectorAll('#world .node').length === n, NODES[kind]);
  await page.evaluate(freeze); // 停掉微漂动画再量
  const report = await page.evaluate(auditGeometry, args(size));
  expect(report).toEqual(EMPTY);
  await page.context().close();
};

for (const kind of STRESS_KINDS) {
  for (const size of SIZES) {
    const note = REGISTERED[kind][size];
    test(`压力装置态 ${kind} @ ${size}：W5 四类发现为 0`, ({ browser }) => {
      // 本套 Playwright（1.65）没有 test.fixme(condition, description, body) 三参重载：
      // 运行时注记 test.fixme(condition, description) 在跑出报告前中止测试，注记进报告、标题保留。
      if (note) test.fixme(true, note);
      return auditCase({ browser }, kind, size);
    });
  }
}

// 首帧性能钉（补充说明 §5）。实测（2026-11-29，Vite 开发模式，系统 Chrome，t0 取固定装置模块求值起点）：
// 中位数超线——与其它用例并发跑 784.1 / 346.3 / 308.1 ms；干净复测（单浏览器顺序加载）三次取中位
// 292.2 ms（原始值 292.2 / 312.6 / 278.6）。超线来源是开发态 React + StrictMode 双渲染对
// 6453 个 #world 后代的提交与首布局（环境暖机后强制布局本身只占 0.1–0.2ms）。
// 按 §5 门槛不改、待控制者裁定：断言保持 < 100 原样，先 fixme 挂起；裁定后解除标记（解法可能是
// 提门槛 / 换生产构建量 / 优化提交成本），届时建议单独跑（--workers=1）避免与其它用例抢 CPU。
test('压力装置态 sessions200 @ expanded：首帧（渲染+样式+布局）三次取中位 < 100ms', async ({ browser }) => {
  test.fixme(true, '首帧性能钉超线待裁定：中位 292.2 ms（原始值 292.2/312.6/278.6）> 100 ms，见任务 3 报告');
  const samples: number[] = [];
  for (let i = 0; i < 3; i++) {
    // 每次全新页面加载（新 context）；测量写在固定装置的 StressState 里（t0 渲染前、t1 强制布局后）
    const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
    await page.goto('/m3x.html?__design=1&state=l2.stress&kind=sessions200&size=expanded&theme=spring');
    await page.waitForFunction(() => document.querySelectorAll('#world .node').length === 200);
    const first = await page.evaluate(() => (window as unknown as { __m3xStressFirstFrame?: number }).__m3xStressFirstFrame);
    expect(first, 'StressState 的 useLayoutEffect 应已写入首帧测量').toBeGreaterThan(0);
    samples.push(first!);
    await page.context().close();
  }
  const median = [...samples].sort((a, b) => a - b)[1];
  expect(median, `三次原始值 ${samples.map((v) => v.toFixed(1)).join(' / ')} ms`).toBeLessThan(100);
});
