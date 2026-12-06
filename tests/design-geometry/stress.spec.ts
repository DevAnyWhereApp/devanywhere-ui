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
  // CP5 议程②【12-06 预裁】：本例含 3 轮 SSOT 基线 + 3 轮 App 采样，单跑实测 20.5–34.8s，
  // 贴 30s 默认预算（2 worker 全量下曾 30.0s 超时；命令行放宽到 120s 后冷热全过）——判据本身
  // 过，是墙钟不够。只放宽墙钟，断言一字不动。
  test.setTimeout(120_000);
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

// ---------------- 工具面压力档（X1-412 第 6 期任务 7：l0.stress-git / l0.stress-files） ----------------
// 与上面的 l2.stress 同一条 auditCase 口径（自己开页、不 openDesign、只跑 spring、freeze 后量），
// 但审计根换成工具面自己的容器（与 tests/design-parity/states.ts 里 l0.git.* / l0.files 的 root 一致）。
//
// 截断口径（计划 Review Focus 5）：commits200 的数据工厂先生成 200 条提交、喂给表面之前截断到
// 50——模拟控制器 RECENT_COMMITS_LIMIT = 50（useGitPanelController.ts:10、:569）的输出口径；
// 表面层不许再截断、也不引入虚拟化。下面的 COMMIT_ROWS = 50 就是这条上限契约的断言钉。
//
// 卡片 / 行选择器按表面的真实 DOM 定（选择器取舍说明）：
// - git 用 ['.chg', '.commit-row']——被压的行家族：更改行（changes30）与提交行（commits200 的
//   history 视图）。分支行的 class 也是 .chg，但 branches 视图 display:none，visible 语义下不参与；
//   worktree 行（.wt-row）不被这三档数据压到，不进卡片集。
// - files 用 ['.trow']——树的全部行（kgroup 头 + 文件行同为 .trow）；行是纵向堆叠的块级元素，
//   两两不相交是设计的几何事实。
//
// compact 档 tinyTargets 的判据说明（与 l2.stress 的绝对归零不同，这里按设计契约收窄）：
//   设计自己的 412 compact 触控补强（生成的切片 s21-x1r412.css「3b. 触控目标补强」）对次级控件
//   的下限是 40px（.btn.sm / .tchip = 40px，只有主控件拉到 44px），且 .trow / .chg 行高本身约
//   30px——对 #pane-git / #pane-files 断言绝对 44×44 归零与已定稿的设计相矛盾（parity W5 对这些
//   状态是两侧报告相等，从未要求绝对零）。压力档在这里要钉的是「大数据量不引入新的触控目标
//   违例」：compact 档的 tinyTargets 里每个元素名都必须属于设计自己的控件清单（下面
//   COMPACT_BASELINE_TARGETS，与非压力态 l0.git.changes / l0.files 在 compact 下渲染的元素名同集）；
//   压力数据新增任何 44px 以下的控件种类都会被这条断言抓到。其余三类（横向溢出 / 矩形相交 /
//   文本溢出）仍按绝对归零断言。
const COMPACT_BASELINE_TARGETS_GIT = [
  'button.branch-chip',       // #branchChip（34px）
  'button.gbtn',              // 五个 data-gop 图标钮（34px）
  'button.on',                // #gviews 当前视图键（class="on"，34px）
  'button.',                  // #gviews 其余三键（无 class；audit 的 name() 对空 classList 产生 button.）
  'button.chg',               // 更改 / 分支行（约 31px）
  'button.chg.sel',           // 选中的更改行（.chg sel）
  'button.btn.btn-text.sm',   // 全部暂存 / 全部取消暂存（.btn.sm 34px，compact 切片拉到 40px）
  'button.ai-commit',         // #aiCommit（32px）
  'button.btn.btn-filled.sm', // #btnCommit（同 .btn.sm）
];
const COMPACT_BASELINE_TARGETS_FILES = [
  'button.trow',              // 树的全部行（kgroup 头 + 文件行，约 30px）
  'button.trow.sel',          // 选中的文件行（.trow sel）
];

// 三档的行数契约（钉数据工厂，工厂内部注释说明构成与边角覆盖点）：
const CHANGES30_ROWS = 30;   // changes 视图可见的更改行（已暂存 12 + 未暂存 18）
const COMMIT_ROWS = 50;      // history 视图渲染的提交行 = RECENT_COMMITS_LIMIT 上限口径
const FILES_NODES = 2000;    // 树的 .trow 总数（含收起组里 display:none 的行——DOM 全量渲染）

const sizeOf = (url: string): Size => {
  const m = url.match(/[?&]size=(\w+)/);
  if (!m) throw new Error(`stress URL 缺 size 参数：${url}`);
  return m[1] as Size;
};

type ToolAuditArgs = {
  browser: Browser
  url: string
  root: string
  cards: ReadonlyArray<string>
  /** compact 档的基线清单；null = 非 compact，tinyTargets 绝对归零。 */
  allowlist: ReadonlyArray<string> | null
  /** 审计前要等的行数（把「数据真的进了 DOM」并入用例前置，避免对空表面量出一个假归零）。 */
  waitRows?: { selector: string; count: number }
  /** 审计前点真实的 history 视图钮（commits200 压的是 history 视图，50 行提交行）。 */
  history?: boolean
}

const toolAuditCase = async ({ browser, url, root, cards, allowlist, waitRows, history }: ToolAuditArgs) => {
  const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT[sizeOf(url)], deviceScaleFactor: 1 })).newPage();
  await page.goto(url);
  await page.waitForFunction(() => {
    const pane = document.querySelector('.l0pane.on');
    return pane !== null && (pane as HTMLElement).querySelector('.gitwrap, .fileswrap') !== null;
  }, undefined, { timeout: 15_000 });
  if (history) {
    await page.locator('#gviews [data-gview="history"]').click();
  }
  if (waitRows) {
    await page.waitForFunction(
      (probe: { selector: string; count: number }) => document.querySelectorAll(probe.selector).length === probe.count,
      waitRows,
      { timeout: 15_000 },
    );
  }
  await page.evaluate(freeze); // 停掉微漂动画再量（panein 过渡被 finish，同 l2.stress 口径）
  const report = await page.evaluate(auditGeometry, { root, compact: allowlist !== null, cards });
  // 前三类绝对归零；tinyTargets 按「元素名 ∈ 设计基线清单」判（compact 档才查，见上面的判据说明）。
  // 数量不设上限——2000 行的行钮当然逐个都在报告里，钉的是「不许出现清单之外的违例种类」。
  expect(report.overlaps).toEqual([]);
  expect(report.hOverflow).toEqual([]);
  expect(report.smallText).toEqual([]);
  const offenders = allowlist === null
    ? report.tinyTargets
    : report.tinyTargets.filter((name) => !allowlist.includes(name));
  expect(offenders, `compact 档出现了设计基线之外的触控目标违例：${[...new Set(offenders)].join(', ')}`).toEqual([]);
  await page.context().close();
};

for (const size of SIZES) {
  test(`工具面压力档 l0.stress-git changes30 @ ${size}：W5 四类发现为 0`, ({ browser }) => toolAuditCase({
    browser,
    url: `/m3x.html?__design=1&state=l0.stress-git&kind=changes30&size=${size}&theme=spring`,
    root: '#pane-git',
    cards: ['.chg', '.commit-row'],
    allowlist: size === 'compact' ? COMPACT_BASELINE_TARGETS_GIT : null,
    waitRows: { selector: '#gview-changes .chg', count: CHANGES30_ROWS },
  }));
  test(`工具面压力档 l0.stress-git commits200 @ ${size}：W5 四类发现为 0`, ({ browser }) => toolAuditCase({
    browser,
    url: `/m3x.html?__design=1&state=l0.stress-git&kind=commits200&size=${size}&theme=spring`,
    root: '#pane-git',
    cards: ['.chg', '.commit-row'],
    allowlist: size === 'compact' ? COMPACT_BASELINE_TARGETS_GIT : null,
    history: true,
    waitRows: { selector: '#gview-history .commit-row', count: COMMIT_ROWS },
  }));
  test(`工具面压力档 l0.stress-files nodes2000 @ ${size}：W5 四类发现为 0`, ({ browser }) => toolAuditCase({
    browser,
    url: `/m3x.html?__design=1&state=l0.stress-files&kind=nodes2000&size=${size}&theme=spring`,
    root: '#pane-files',
    cards: ['.trow'],
    allowlist: size === 'compact' ? COMPACT_BASELINE_TARGETS_FILES : null,
    waitRows: { selector: '#pane-files .trow', count: FILES_NODES },
  }));
}

// commits200 的上限口径断言（显式钉一次：上面的审计用例里的 waitRows 只保证等到过 50，
// 这里在 freeze 之后重新数一遍——多说明表面层没按控制器口径截断、少说明喂入数据缺斤短两。
// 截断只发生在数据工厂喂表面之前，表面自身不截断、不虚拟化（计划 Review Focus 5）。
test('工具面压力档 l0.stress-git commits200：history 视图渲染行数 = 50（RECENT_COMMITS_LIMIT 上限口径）', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
  await page.goto('/m3x.html?__design=1&state=l0.stress-git&kind=commits200&size=expanded&theme=spring');
  await page.waitForFunction(() => document.querySelector('#pane-git .gitwrap') !== null, undefined, { timeout: 15_000 });
  await page.locator('#gviews [data-gview="history"]').click();
  await page.waitForFunction((n) => document.querySelectorAll('#gview-history .commit-row').length === n, COMMIT_ROWS, { timeout: 15_000 });
  await page.evaluate(freeze);
  expect(await page.locator('#gview-history .commit-row').count()).toBe(COMMIT_ROWS);
  await page.context().close();
});
