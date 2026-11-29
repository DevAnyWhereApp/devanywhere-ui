/// <reference types="node" />
// tests/design-geometry/stress.spec.ts —— 压力装置态的 W5 归零线（§7.5 任务 3.8 / 补充说明 §2、§4、§5）。
// 这个状态没有 SSOT 一侧（不需要 openDesign）：自己开页面。几何与主题无关，只跑 spring。
// 卡片选择器不含 .node：节点按 SSOT 自己的落位公式本就互相叠压（允许重叠，不查节点相切）。
import { test, expect, type Browser } from '@playwright/test';
import { freeze } from '../design-parity/freeze';
import { DESIGN_VIEWPORT, SSOT_URL } from '../design-parity/harness';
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

// SSOT 自身缺陷曾让 6 个档位挂 fixme（PROP-004 项目名溢出 / PROP-005 不可断词撑破节点，实测值见
// 任务 3 报告与 git 历史）。CP3（2026-11-29）用户批准按登记表方案修订 SSOT（const-name span +
// max-width/ellipsis + overflow-wrap:anywhere + compact .node min-width:0），切片重提后归零线
// 恢复全覆盖，fixme 解除。挂起机制曾用 REGISTERED 注记表，修订后不再需要——若未来再登记新的
// SSOT 缺陷，按同一模式（先真跑失败、登记表行、fixme 挂起、修订后解除）走一遍。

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
    test(`压力装置态 ${kind} @ ${size}：W5 四类发现为 0`, ({ browser }) => auditCase({ browser }, kind, size));
  }
}

// 首帧性能钉（补充说明 §5）。CP3 裁定（2026-11-29，用户选「改相对口径」）：
//   gate = max(300ms, 3 × 同轮同机实测的 SSOT 原生首帧)。
// 证据链（任务 3 / 任务 9 / 门禁记录第 3 期行）：
//   ① 原判据「< 100ms」写于无基线时；SSOT 自己的原生渲染实测 90–100ms——100ms 隐含的本意是
//     「不比设计稿明显慢」，不是字面 100ms；
//   ② App 生产构建同代码跨轮 232.0/233.3 → 360.6/362.6/391.4/416.8 ms，机器噪声 > 30%，
//     绝对阈值会红绿翻转（违反门禁稳定性纪律）；CDP 归因无便宜就地修；
//   ③ 相对口径：SSOT 基线每轮同机重测 → 机器快慢自动归一；300ms 兜底防基线异常小；
//     3× 保留回归报警力（劣化到 ~10× 会红）。
// 量纲说明（如实申报）：App 侧 t0 取固定装置模块求值起点（不含页面加载，StressState 协议原样）；
// SSOT 基线从 init script 注入起量（含 300KB HTML 解析）。两侧量纲不完全同构——方向上 SSOT 基线
// 偏大 → 门槛偏松，在慢机器上对 App 是保守方向，可接受；两轮实测（232 与 362）均落在 300ms 兜底内。
test('压力装置态 sessions200 @ expanded：首帧中位数 ≤ max(300ms, 3×SSOT 原生首帧)（CP3 相对口径）', async ({ browser }) => {
  const ssotBase: number[] = [];
  const samples: number[] = [];
  for (let i = 0; i < 3; i++) {
    // 同轮先量 SSOT 基线（全新 context）：t0 注入在页面脚本之前，#world .node 出现即止
    const dctx = await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 });
    const dpage = await dctx.newPage();
    await dpage.addInitScript(() => {
      (window as unknown as { __ssotT0: number }).__ssotT0 = performance.now();
    });
    await dpage.goto(SSOT_URL);
    await dpage.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
    ssotBase.push(await dpage.evaluate(() => performance.now() - (window as unknown as { __ssotT0: number }).__ssotT0));
    await dctx.close();

    // App 一侧（协议原样）：每次全新页面加载；测量写在固定装置的 StressState 里（t0 渲染前、t1 强制布局后）
    const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
    await page.goto('/m3x.html?__design=1&state=l2.stress&kind=sessions200&size=expanded&theme=spring');
    await page.waitForFunction(() => document.querySelectorAll('#world .node').length === 200);
    const first = await page.evaluate(() => (window as unknown as { __m3xStressFirstFrame?: number }).__m3xStressFirstFrame);
    expect(first, 'StressState 的 useLayoutEffect 应已写入首帧测量').toBeGreaterThan(0);
    samples.push(first!);
    await page.context().close();
  }
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const ssotMedian = median(ssotBase);
  const gate = Math.max(300, 3 * ssotMedian);
  const appMedian = median(samples);
  expect(
    appMedian,
    `App 首帧 ${samples.map((v) => v.toFixed(1)).join(' / ')} ms；SSOT 基线 ${ssotBase.map((v) => v.toFixed(1)).join(' / ')} ms（中位 ${ssotMedian.toFixed(1)}）→ 门槛 ${gate.toFixed(1)} ms`,
  ).toBeLessThanOrEqual(gate);
});
