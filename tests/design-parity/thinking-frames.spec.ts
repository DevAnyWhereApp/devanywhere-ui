/// <reference types="node" />
// tests/design-parity/thinking-frames.spec.ts —— W4 定格帧：思考指示器的循环两侧逐相位比（任务 5.6，
// 判据「W4 定格帧」落在这里、不进 zoom-frames）。门槛 0.001（同 parity.spec 的 W3）。
//
// 【定格协议】复用 frame-kit.ts 的协议（第 4 期从 zoom-frames.spec.ts 抽出的公共件，commit c0db30e
// 语义）。frame-kit.ts 在本工作树还不存在（p6/p7 车道各自抽出，集成时合并）——下面内嵌同一套协议
// 的本地副本（firstFrame / takeOverTimers / freezeAt / normalizeDecorations 与 zoom-frames 逐字同源），
// 集成后可改 import。W4 教训照办：触发前先两帧 rAF；takeOverTimers 装在触发之前；装饰归一放定格
// 之后、截图之前（触发引起的重渲染会覆盖此前写入的值）。
//
// 【morph 的定格方式】morph 是 rAF 驱动的 JS 循环（SSOT L1869–1883），不在 document.getAnimations()
// 里、无法被动画时钟定格——两侧用同一移植算法把循环输出钉在同一相位：morphPath（src/m3x/motion/
// morph.ts；morph.test.ts 已与 SSOT 源码同引擎逐字节对账）在 t ∈ {0, ¼, ½, ¾, 1}×460ms 算出路径，
// 两侧 #indicator .morph-ind path 的 d 属性置同一串（设计侧 M.running=false 停循环后置值；App 侧
// 固定装置本就 morph=false、置值为同值 no-op——states.ts l0.chat.thinking 的 interact 同一落法）。
// shimmer（CSS 无限动画，1.8s）走 freezeAt 的动画时钟定格同一 currentTime——真正的 W4 定格落在它上面。
// 计时文本：设计侧 clearInterval(ind.timer) 后钉 '0s'（indStart 与钉值在同一个 evaluate 里，同一
// JS 轮次没有缝隙）；App 侧固定装置受控 seconds=0 不开表，同串 no-op。
import { expect, test, type Browser, type Page } from '@playwright/test';

import { DESIGN_VIEWPORT, closeDesignContexts, pixelDiffRatio, SEED, SSOT_URL, trackContext } from './harness';
import { SHAPE_POINTS, SEQ, morphPath } from '../../src/m3x/motion/morph';

const GATE = 0.001;
const CYCLE = 460; // SSOT L1871 的 morph 周期（var cyc=460）
const PHASES = [0, 1 / 4, 1 / 2, 3 / 4, 1] as const;

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故；泄漏纪律硬规则）
test.afterEach(closeDesignContexts);

// 每例要开两侧（SSOT 稿架整页 + 固定装置），固定装置是懒加载 chunk——独立跑本 spec 时第一例还要
// 付 vite 的冷编译（实测 30s 默认预算下前四例全部 goto 超时、零断言差异；全量 parity 里因为 vite
// 已被前面的用例焐热而看不出）。预算放到 120s/例，只影响本 spec。
test.setTimeout(120_000);
// SSOT L1872 的缓动（prog<0.5?2*prog*prog:1-Math.pow(-2*prog+2,2)/2）——与 src/m3x/motion/morph.ts
// 的移植版及 chatIndicator.test 的断言同式
const easeAt = (ms: number) => {
  const prog = (ms % CYCLE) / CYCLE;
  return prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
};
// 相位 ms 处的循环输出（idx=0：squircle → softburst——indStart/morphMount 的初始 idx）
const pinnedPath = (ms: number) => morphPath(SHAPE_POINTS[SEQ[0]], SHAPE_POINTS[SEQ[1]], easeAt(ms));

// ---------------- 定格协议本地副本（frame-kit.ts / zoom-frames.spec.ts 同源） ----------------

// 等两帧 rAF：headless 页面渲染过一帧后渲染循环才在跑（zoom-frames 2026-11-29 归因）
const firstFrame = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

// CP4 裁定①：接管墙钟 setTimeout（登记式桩，永不自响、clearTimeout 可撤销）
const takeOverTimers = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      setTimeout: typeof setTimeout;
      clearTimeout: typeof clearTimeout;
      __timers?: Map<number, { fn: () => void; delay: number }>;
    };
    if (w.__timers) return;
    const timers = new Map<number, { fn: () => void; delay: number }>();
    w.__timers = timers;
    const origST = w.setTimeout.bind(w);
    const origCT = w.clearTimeout.bind(w);
    w.setTimeout = ((fn: () => void, delay?: number) => {
      const id = origST(() => {}, 2 ** 31 - 1) as unknown as number;
      timers.set(id, { fn, delay: delay ?? 0 });
      return id;
    }) as typeof setTimeout;
    w.clearTimeout = ((id: number) => {
      timers.delete(id);
      origCT(id);
    }) as typeof clearTimeout;
  });

const freezeAt = (page: Page, ms: number) =>
  page.evaluate((t) => {
    // 到期定时器先补触发，再定格剩余动画（shimmer 在这里被钉到同一 currentTime）
    const w = window as unknown as { __timers?: Map<number, { fn: () => void; delay: number }> };
    if (w.__timers) {
      for (const [id, entry] of [...w.__timers]) {
        if (entry.delay <= t) {
          w.__timers!.delete(id);
          entry.fn();
        }
      }
    }
    document.getAnimations().forEach((a) => {
      a.pause();
      a.currentTime = t;
    });
  }, ms);

// 装饰随机归一：放定格之后、截图之前（协议时点；#indicator 的截图裁不到星尘/微漂，纯守协议）
const normalizeDecorations = (page: Page) =>
  page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('#world .node').forEach((el, i) => {
      el.style.animationDuration = '9s';
      el.style.animationDelay = -i + 's';
    });
    document.querySelectorAll<HTMLElement>('#l2 .star').forEach((el, i) => {
      el.style.left = (i * 37) % 100 + '%';
      el.style.top = (i * 53) % 100 + '%';
      el.style.animationDelay = '0s';
      el.style.animationDuration = '6s';
    });
  });

// ---------------- 两侧的打开与触发 ----------------

// 设计侧：SSOT 稿架（spring/expanded）→ openNode(…, instant) 稳定态
const openDesignSide = async (browser: Browser): Promise<Page> => {
  const page = await trackContext(await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript(SEED);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(() => {
    const w = window as unknown as {
      userPicked?: boolean; setTheme: (t: string) => void; setSize: (s: string) => void;
      openNode: (n: unknown, p: unknown, instant?: boolean) => void;
      PROJECTS: Array<{ sessions: unknown[] }>;
    };
    w.userPicked = true;
    w.setTheme('spring');
    w.setSize('expanded');
    w.openNode(w.PROJECTS[0].sessions[0], w.PROJECTS[0], true);
  });
  await page.evaluate(async () => { await document.fonts.ready; });
  await firstFrame(page);
  return page;
};

// App 侧：固定装置 l0.chat.thinking（钉帧演示态：morph 关、受控 seconds=0）；视口 = 设计侧内容区
const openAppSide = async (browser: Browser, inner: { width: number; height: number }): Promise<Page> => {
  const ctx = trackContext(await browser.newContext({ viewport: { width: inner.width, height: inner.height }, deviceScaleFactor: 1 }));
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  await page.goto('/m3x.html?__design=1&state=l0.chat.thinking&size=expanded&theme=spring');
  await page.waitForSelector('#canvas');
  // DesignFixturePage 的 driven effect 走 openNode(…, instant)：#l0.show + data-level=0 才算到达
  await page.waitForFunction(() => {
    const l0 = document.getElementById('l0');
    return l0?.classList.contains('show') === true
      && document.getElementById('canvas')?.getAttribute('data-level') === '0';
  }, undefined, { timeout: 10_000 });
  await page.waitForSelector('#indicator');
  await page.evaluate(async () => { await document.fonts.ready; });
  await firstFrame(page);
  return page;
};

// 设计侧触发（indStart 同启）+ 立即钉停：M.running=false 停 rAF 循环（停之前循环一帧都没跑，
// 同一 JS 轮次没有缝隙）、clearInterval 停计时、文本钉 '0s'——与 states.ts l0.chat.thinking 的
// interact 同一落法；App 侧固定装置本就静态（无循环/无表），触发步无需动作。
const triggerDesign = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      indStart: (label?: string) => void;
      M?: { running: boolean };
      ind?: { timer?: number };
    };
    w.indStart('正在思考…');
    if (w.M) w.M.running = false;
    if (w.ind?.timer) clearInterval(w.ind.timer);
    document.getElementById('indTime')!.textContent = '0s';
  });

// morph 循环输出的相位钉值：两侧 path 的 d 置同一串（App 侧同值 no-op）
const pinMorphPath = (page: Page, ms: number) =>
  page.evaluate((d) => {
    document.querySelector('#indicator .morph-ind path')!.setAttribute('d', d);
  }, pinnedPath(ms));

for (const phase of PHASES) {
  const ms = Math.round(phase * CYCLE);
  test(`W4 定格帧 thinking @ ${Math.round(phase * 100)}% · ${ms}ms`, async ({ browser }) => {
    const design = await openDesignSide(browser);
    const inner = await design.evaluate(() => {
      const c = document.querySelector<HTMLElement>('#canvas')!;
      return { width: c.clientWidth, height: c.clientHeight };
    });
    const app = await openAppSide(browser, inner);

    // 协议：takeOverTimers 在触发之前装（两侧都装；App 侧无墙钟定时器，纯守协议）
    await takeOverTimers(design);
    await takeOverTimers(app);
    await triggerDesign(design);

    // morph 输出钉在同一相位（两侧同串），shimmer 由 freezeAt 定格同一动画时钟时刻
    await pinMorphPath(design, ms);
    await pinMorphPath(app, ms);
    await freezeAt(design, ms);
    await freezeAt(app, ms);
    // 归一在定格之后（协议时点；触发引起的重渲染会覆盖此前写入的值）
    await normalizeDecorations(design);
    await normalizeDecorations(app);

    const [designShot, appShot] = await Promise.all([
      design.locator('#indicator').screenshot(),
      app.locator('#indicator').screenshot(),
    ]);
    const ratio = await pixelDiffRatio(designShot, appShot);
    const measured = `${(ratio * 100).toFixed(3)}%`;
    test.info().annotations.push({ type: 'w4-frame', description: `thinking @ ${ms}ms diff ${measured}` });
    if (ratio > GATE) {
      await test.info().attach('design', { body: designShot, contentType: 'image/png' });
      await test.info().attach('app', { body: appShot, contentType: 'image/png' });
    }
    expect(ratio, `W4 定格帧 thinking @ ${ms}ms：差异占比 ${measured}`).toBeLessThanOrEqual(GATE);
  });
}
