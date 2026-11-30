/// <reference types="node" />
// tests/design-parity/drag-frames.spec.ts —— W4 拖动定格帧：节点拖动重排两侧逐帧比
// （第 4 期任务 4.3 Step 6，判据「拖动中与回弹各 1 帧」，门槛 pixelDiffRatio ≤ 0.001）。
//
// 序列（仅 expanded；两侧同参数合成 PointerEvent：down @ 节点中心 → move(+40,+24) → [up]；
// frame-kit 全套复用——firstFrame / takeOverTimers / freezeAt / normalizeDecorations / canvasClip）：
// - node-drag-mid：down+move 定格 freezeAt(0)。拖动态无动画（.node.dragging：transition:none +
//   animation:none，s02 切片与 SSOT L170 同段），两侧静态可比。
// - node-drag-settle：down+move+up 定格 freezeAt(250)。settle 是 CSS 动画（.5s，s02 L171 = SSOT
//   L171），定格在 250ms。【CP4 裁定①接管式形态】520ms 摘除定时器**不再 killPendingTimers**：
//   takeOverTimers 装在触发之前，摘类定时器进登记式桩自然挂起；freezeAt(250) 只补触发 delay ≤ 250
//   的回调（60ms 的 _moved 清理照常到期，无视觉影响），520ms 的摘类保持挂起——t < 520 时类必在，
//   语义比 killPendingTimers 更准；若 freeze 帧 T ≥ 520 则由接管式补触发正确摘类（W4 教训③的同型
//   竞态被协议整体消解）。装饰/位置归一放定格之后、截图之前（W4 教训：触发引起的重渲染会覆盖
//   此前写入的值）。
// 【申报（CP4 裁定③）】拖动位移与 settle 相位参与逐帧比；落盘不进帧比——固定装置 l2.world 不接
// onSaveNodePosition（WorldState 追加-only 不能改），落盘正确性由 nodeDrag.test 与产品冒烟钉住，
// 帧比只比拖动/回弹的呈现。normalizeDecorations 会把节点动画时长归一到 9s——settle 相位随之归一
// （两侧同值同 currentTime，相位仍逐帧相等；与 zoom-frames 对微漂的既有处理同款）。
// 【相位钉（W4 默认序的本套件申报例外，2026-11-30 实测归因）】SSOT onNodeDown 用
// getBoundingClientRect 记 ox/oy（L2019-2020），而 .node 微漂是 margin 关键帧（drift：margin-top
// 0→3px / margin-left 0→−2px，SSOT L173）——矩形含触发时刻的微漂相位。默认序（归一放定格后）下
// 两侧触发时刻相位不同（固定装置 StrictMode 双渲染令 rng 消费翻倍 + 两页加载墙钟不同），写入的
// left/top 落点差 2–3px，212px 文本卡整卡平移 ≈ 0.6–0.8% 像素差（实测 0.662%/0.792% 两序列同因）。
// 拖动序列全程无重渲染覆盖（固定装置不接落盘回调、拖动只直写 DOM），W4「归一放定格之后」防的
// 正是重渲染覆盖——故本套件改为：takeOverTimers → normalizeDecorations → freezeAt(0)（先归一并
// 把动画时钟钉在确定性相位）→ 触发（两侧同相位下读矩形）→ freezeAt(T) → 截图。
// App 侧走 state=l2.world：World 内部闭环让拖动直接可用，无需 __m3xNav 驱动（固定装置仍会挂，
// 只是不用它驱动）。视口 = 设计侧 #canvas 内容区（preview-frames openAppSide 同款）。
import { expect, test, type Browser, type Page } from '@playwright/test';

import { canvasClip, firstFrame, freezeAt, normalizeDecorations, takeOverTimers } from './frame-kit';
import { DESIGN_VIEWPORT, closeDesignContexts, pixelDiffRatio, SEED, SSOT_URL, trackContext } from './harness';

// 泄漏纪律（2026-11-30 事故，评审 P1）：手工 context 全部经 trackContext 登记，用例收尾统一回收
// ——与 preview-frames:25 / zoom-frames:24 同款。
test.afterEach(closeDesignContexts);

const W4_GATE = 0.001; // 差异像素占比 ≤ 0.1%（同 parity.spec / zoom-frames / preview-frames 的门槛）

// 门禁记录备案的「30s 默认超时裕量薄」：本套件两侧双页加载 + fonts.ready + 全画布像素比，
// 合法耗时本机实测可顶破 30s（2026-11-30 首跑两例同报 timeout+断言差）。提高到 90s，不改定格语义。
test.setTimeout(90_000);

// 两条序列：release=false 只拖不松（拖动态）；release=true 拖后松手（回弹 settle）
const SEQUENCES = [
  { id: 'node-drag-mid', release: false, freezeMs: 0 },
  { id: 'node-drag-settle', release: true, freezeMs: 250 },
] as const;

// 两侧同参数触发：down @ 节点中心 → move(+40,+24) → release 可选（浏览器侧用真 PointerEvent）
const dragTrigger = (page: Page, release: boolean) =>
  page.evaluate((doRelease) => {
    const n = document.querySelector('#world .node') as HTMLElement;
    const r = n.getBoundingClientRect();
    const x0 = r.left + r.width / 2;
    const y0 = r.top + r.height / 2;
    n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x0, clientY: y0 }));
    document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x0 + 40, clientY: y0 + 24 }));
    if (doRelease) {
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x0 + 40, clientY: y0 + 24 }));
    }
  }, release);

// ---------------- SSOT 一侧（直接走它自己的 onNodeDown 绑定，bindNode L1942） ----------------

const openDesignSide = async (browser: Browser): Promise<Page> => {
  const page = await trackContext(await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript(SEED);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown> & {
      userPicked?: boolean; setTheme: (t: string) => void; setSize: (s: string) => void;
    };
    w.userPicked = true; // 关掉稿架的自动选档（SSOT L2788）
    w.setTheme('spring');
    w.setSize('expanded');
  });
  await firstFrame(page);
  await page.evaluate(() => document.fonts.ready);
  return page;
};

// ---------------- App 一侧（固定装置 l2.world：顶栏 + 星尘 + 全接线世界） ----------------

const openAppSide = async (browser: Browser, inner: { width: number; height: number }): Promise<Page> => {
  const ctx = trackContext(await browser.newContext({ viewport: { width: inner.width, height: inner.height }, deviceScaleFactor: 1 }));
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  await page.goto('/m3x.html?__design=1&state=l2.world&size=expanded&theme=spring');
  await page.waitForSelector('#canvas');
  await page.waitForFunction(() => {
    const w = window as unknown as { __m3xNav?: unknown };
    return typeof w.__m3xNav === 'object' && w.__m3xNav !== null;
  }, undefined, { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await firstFrame(page);
  await page.evaluate(() => document.fonts.ready);
  return page;
};

// ---------------- 序列 node-drag-mid / node-drag-settle（W4 拖动定格帧） ----------------

for (const seq of SEQUENCES) {
  test(`W4 拖动定格帧 ${seq.id} @ ${seq.freezeMs}ms`, async ({ browser }) => {
    const design = await openDesignSide(browser);
    const inner = await design.evaluate(() => {
      const c = document.querySelector<HTMLElement>('#canvas')!;
      return { width: c.clientWidth, height: c.clientHeight };
    });
    const app = await openAppSide(browser, inner);

    // takeOverTimers 必须在触发之前装（W4 教训：挂起列表要接住触发排下的定时器——settle 的
    // 520ms 摘除定时器由此自然挂起，freezeAt(250) 只补触发 ≤250ms 的 60ms _moved 清理）；两侧都装
    await takeOverTimers(design);
    await takeOverTimers(app);

    // 相位钉（见文件头申报）：先归一（inline duration/delay 两侧同值）再 freezeAt(0) 把动画时钟
    // 钉死——onNodeDown 的矩形读取含微漂 margin 相位，必须两侧同相位下触发。拖动序列无重渲染
    // 覆盖（固定装置不接落盘回调），归一不会被冲掉，W4 默认序「归一放定格后」在此不适用。
    await normalizeDecorations(design);
    await normalizeDecorations(app);
    await freezeAt(design, 0);
    await freezeAt(app, 0);

    await dragTrigger(design, seq.release);
    await dragTrigger(app, seq.release);

    await freezeAt(design, seq.freezeMs);
    await freezeAt(app, seq.freezeMs);

    const [designShot, appShot] = await Promise.all([
      design.screenshot({ clip: await canvasClip(design) }),
      app.screenshot({ clip: await canvasClip(app) }),
    ]);
    const ratio = await pixelDiffRatio(designShot, appShot);
    const measured = `${(ratio * 100).toFixed(3)}%`;
    test.info().annotations.push({ type: 'w4-frame', description: `${seq.id} @ ${seq.freezeMs}ms diff ${measured}` });
    if (ratio > W4_GATE) {
      await test.info().attach('design', { body: designShot, contentType: 'image/png' });
      await test.info().attach('app', { body: appShot, contentType: 'image/png' });
    }
    expect(ratio, `W4 拖动定格帧 ${seq.id} @ ${seq.freezeMs}ms：差异占比 ${measured}`).toBeLessThanOrEqual(W4_GATE);
  });
}
