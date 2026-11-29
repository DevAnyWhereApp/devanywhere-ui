/// <reference types="node" />
// tests/design-parity/preview-frames.spec.ts —— W4 悬停定格帧：预览环 hover 两侧逐帧比
// （第 4 期任务 4.2 Step 7，判据「悬停后 0 / 100 / 250ms 三帧像素一致」，门槛 pixelDiffRatio ≤ 0.001）。
//
// 序列 hover-ring：从 L2 稳定态出发，两侧同参数触发 mouseenter + mousemove（states.ts
// l2.preview-ring 的 interact 去掉归一段——归一在定格之后做，见下方流程）。
// 流程（W4 教训 + frame-kit 公共件）：firstFrame → takeOverTimers → trigger → freezeAt(T) →
// normalizeDecorations → 归一 ring left/top（两侧同值 + 就地取消 pending rAF）→ 截 #canvas 比。
// 【申报（CP4 裁定③）】spring left/top 不参与逐帧比——rAF 循环（prLoop）冻不住（getAnimations
// 只冻 CSS 过渡）、两侧帧数不同落点不同，定格后两侧同值归一并就地取消 pending rAF；入场
// scale/opacity（CSS 过渡）由 freezeAt 定格在 T 参与。帧位不是任意的：入场过渡是 transform
// --sp-fast-d 240ms + opacity --ef-fast-d 110ms（s04 切片）——0 = 未动、100 = opacity 接近完成
// 而 transform 中段、250 = 两者皆终态，三帧各测一段。
// App 侧走 state=l2.world：World 内部闭环让 hover 直接可用，无需 __m3xNav（固定装置仍会挂，
// 只是不用它驱动）。视口 = 设计侧 #canvas 内容区（zoom-frames openAppSide 同款）。
import { expect, test, type Browser, type Page } from '@playwright/test';

import { canvasClip, firstFrame, freezeAt, normalizeDecorations, takeOverTimers } from './frame-kit';
import { DESIGN_VIEWPORT, closeDesignContexts, pixelDiffRatio, SEED, SSOT_URL, trackContext } from './harness';

const W4_GATE = 0.001; // 差异像素占比 ≤ 0.1%（同 parity.spec / zoom-frames 的门槛）
const FRAMES = [0, 100, 250] as const;

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

// 两侧同参数触发（states.ts l2.preview-ring 的 interact 去掉归一段：不写 left/top、不取消 rAF）
const hoverRing = (page: Page) =>
  page.evaluate(() => {
    const n = document.querySelector('#world .node')!;
    const l2 = document.getElementById('l2')!;
    n.dispatchEvent(new MouseEvent('mouseenter'));
    l2.dispatchEvent(new MouseEvent('mousemove', { clientX: l2.getBoundingClientRect().left + 300, clientY: l2.getBoundingClientRect().top + 200 }));
  });

// 归一 ring left/top + 就地取消 pending rAF（两侧同值，定格后写；CP4 裁定③ 的 W4 形态——
// spring 位置不参与逐帧比，ring 从 (0.62, 0.42) 首显位向 mousemove 目标的落点被归一抹平）
const normalizeRing = (page: Page) =>
  page.evaluate(() => {
    const pr = document.getElementById('previewRing')!;
    pr.style.left = '300px';
    pr.style.top = '200px';
    for (let i = requestAnimationFrame(function () {}); i > 0; i--) cancelAnimationFrame(i);
  });

// ---------------- SSOT 一侧（直接调全局函数） ----------------

const openDesignSide = async (browser: Browser): Promise<Page> => {
  const page = await trackContext(await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript(SEED);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown> & {
      userPicked?: boolean; setTheme: (t: string) => void; setSize: (s: string) => void;
    };
    w.userPicked = true; // 关掉稿架的自动选档（SSOT L2787）
    w.setTheme('spring');
    w.setSize('expanded');
  });
  await firstFrame(page);
  return page;
};

// ---------------- App 一侧（固定装置 l2.world：顶栏 + 星尘 + 全接线世界） ----------------

const openAppSide = async (browser: Browser, inner: { width: number; height: number }): Promise<Page> => {
  // 视口 = 设计侧 #canvas 的内容区尺寸（harness.openApp / zoom-frames openAppSide 同款做法）：
  // 两侧的截图都裁 #canvas 内容框，视口不同则像素阵列尺寸不同，pixelDiffRatio 直接按 1 判。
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
  await page.evaluate(() => document.fonts.ready); // 预览环文案是首次出现的字形，等字体就绪再触发
  return page;
};

// ---------------- 序列 hover-ring（W4 悬停定格帧） ----------------

for (const t of FRAMES) {
  test(`W4 悬停定格帧 hover-ring @ ${t}ms`, async ({ browser }) => {
    const design = await openDesignSide(browser);
    const inner = await design.evaluate(() => {
      const c = document.querySelector<HTMLElement>('#canvas')!;
      return { width: c.clientWidth, height: c.clientHeight };
    });
    const app = await openAppSide(browser, inner);

    // takeOverTimers 必须在触发之前装（W4 教训：挂起列表要接住触发排下的定时器；本序列无墙钟
    // 定时器参与，统一机制防未来漂移）；两侧都装
    await takeOverTimers(design);
    await takeOverTimers(app);
    await hoverRing(design);
    await hoverRing(app);

    await freezeAt(design, t);
    await freezeAt(app, t);

    // 归一放在定格之后（触发引起的重渲染会覆盖此前写入的值）：装饰 → ring left/top（含取消 rAF）
    await normalizeDecorations(design);
    await normalizeDecorations(app);
    await normalizeRing(design);
    await normalizeRing(app);

    const [designShot, appShot] = await Promise.all([
      design.screenshot({ clip: await canvasClip(design) }),
      app.screenshot({ clip: await canvasClip(app) }),
    ]);
    const ratio = await pixelDiffRatio(designShot, appShot);
    const measured = `${(ratio * 100).toFixed(3)}%`;
    test.info().annotations.push({ type: 'w4-frame', description: `hover-ring @ ${t}ms diff ${measured}` });
    if (ratio > W4_GATE) {
      await test.info().attach('design', { body: designShot, contentType: 'image/png' });
      await test.info().attach('app', { body: appShot, contentType: 'image/png' });
    }
    expect(ratio, `W4 悬停定格帧 hover-ring @ ${t}ms：差异占比 ${measured}`).toBeLessThanOrEqual(W4_GATE);
  });
}
