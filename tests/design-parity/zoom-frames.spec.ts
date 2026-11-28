/// <reference types="node" />
// tests/design-parity/zoom-frames.spec.ts —— W4 定格帧：缩放过渡两侧逐帧比（REFACTOR-PLAN §7.5 任务 3.5）。
//
// 【任务 4 只交骨架，不是本任务的门禁】（补充说明 §1.1）：四条序列的每一帧里都有 L1 / L0 的内容——
// L1 的会话卡与工具节点随任务 6、L0 的壳随任务 7 进来，现在两侧整画布逐帧比必然不等，
// 所以全部 20 个用例（4 序列 × 5 帧）整体 test.fixme。骨架代码是真的：两侧驱动同一动作序列、
// document.getAnimations() 暂停到 T、截 #canvas、pixelDiffRatio ≤ 0.001——任务 8 集成时只删 fixme。
//
// 两侧驱动：SSOT 直接调全局函数；App 走 useM3xNav 暴露在 window.__m3xNav 的调试句柄
// （只在固定装置挂，补充说明 §1.7；固定装置用演示数据，与 SSOT 的 PROJECTS 同值）。
// rng 对齐：两侧都在动画开始前注入同一 SEED 的 Math.random（harness 的 SEED）。
import { expect, test, type Browser, type Page } from '@playwright/test';

import { DESIGN_VIEWPORT, pixelDiffRatio, SEED, SSOT_URL } from './harness';

const W3_GATE = 0.001; // 差异像素占比 ≤ 0.1%（同 parity.spec 的 W3 门槛）
const FRAMES = [0, 180, 360, 540, 720] as const;
// 过渡的 CSS 时长是 --sp-slow-d（SSOT L250/#l1）；退场摘除定时器 720ms（RM 时 30ms）。
// 序列的中间步等 900ms：让上一步的过渡与定时器走完，保证从稳定态触发下一步。
const SETTLE_MS = 900;

type Step = (page: Page) => Promise<void>;

// ---------------- SSOT 一侧（直接调全局函数） ----------------

const openDesignSide = async (browser: Browser): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: DESIGN_VIEWPORT.expanded, deviceScaleFactor: 1 })).newPage();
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
  return page;
};

const designOpenProject: Step = (page) =>
  page.evaluate(() => {
    const w = window as unknown as { openProject: (p: unknown, originEl?: Element | null) => void; PROJECTS: unknown[] };
    w.openProject(w.PROJECTS[0]);
  });
const designOpenNode: Step = (page) =>
  // 非 instant（简报：SSOT 侧注意 openNode(PROJECTS[0].sessions[0], PROJECTS[0])）
  page.evaluate(() => {
    const w = window as unknown as {
      openNode: (n: unknown, p: unknown, instant?: boolean) => void;
      PROJECTS: Array<{ sessions: unknown[] }>;
    };
    w.openNode(w.PROJECTS[0].sessions[0], w.PROJECTS[0]);
  });
const designTrail1: Step = (page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#l0 [data-trail="1"]')!.click());
const designTrail2: Step = (page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#l1 [data-trail="2"]')!.click());

// ---------------- App 一侧（固定装置 + window.__m3xNav 调试句柄） ----------------

const openAppSide = async (browser: Browser): Promise<Page> => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  // state=l2.world：固定装置画出 L2（顶栏 + 星尘 + 世界，演示数据）；__design=1 才有 __m3xNav
  await page.goto('/m3x.html?__design=1&state=l2.world&size=expanded&theme=spring');
  await page.waitForSelector('#canvas');
  await page.waitForFunction(() => {
    const w = window as unknown as { __m3xNav?: unknown };
    return typeof w.__m3xNav === 'object' && w.__m3xNav !== null;
  }, undefined, { timeout: 10_000 });
  return page;
};

const appOpenProject: Step = (page) =>
  page.evaluate(() => (window as unknown as { __m3xNav: { openProject: (id: string) => void } }).__m3xNav.openProject('dui'));
const appOpenNode: Step = (page) =>
  page.evaluate(() => (window as unknown as { __m3xNav: { openNode: (id: string) => void } }).__m3xNav.openNode('dui-1'));
const appTrail1: Step = (page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#l0 [data-trail="1"]')!.click());
const appTrail2: Step = (page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#l1 [data-trail="2"]')!.click());

// ---------------- 定格与截图 ----------------

const freezeAt = (page: Page, ms: number) =>
  page.evaluate((t) => {
    document.getAnimations().forEach((a) => {
      a.pause();
      a.currentTime = t;
    });
  }, ms);

// #canvas 的内容框（SSOT 一侧扣掉稿架画框的边框，App 一侧 #canvas 占满视口），同 harness.openDesign 的取法
const canvasClip = (page: Page) =>
  page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('#canvas')!;
    const r = c.getBoundingClientRect();
    const s = getComputedStyle(c);
    return {
      x: r.left + parseFloat(s.borderLeftWidth),
      y: r.top + parseFloat(s.borderTopWidth),
      width: c.clientWidth,
      height: c.clientHeight,
    };
  });

const settle = (page: Page) => page.waitForTimeout(SETTLE_MS);

// ---------------- 四条序列（W4） ----------------

type Sequence = {
  id: string;
  /** 从 L2 稳定态出发，到达触发前稳定态要走的步（每步之后 settle） */
  arrive: Array<{ design: Step; app: Step }>;
  /** 被定格的那次动作 */
  trigger: { design: Step; app: Step };
};

const SEQUENCES: Sequence[] = [
  {
    id: 'L2-L1-openProject',
    arrive: [],
    trigger: { design: designOpenProject, app: appOpenProject },
  },
  {
    id: 'L1-L0-openNode',
    arrive: [{ design: designOpenProject, app: appOpenProject }],
    trigger: { design: designOpenNode, app: appOpenNode },
  },
  {
    id: 'L0-L1-trail1',
    arrive: [
      { design: designOpenProject, app: appOpenProject },
      { design: designOpenNode, app: appOpenNode },
    ],
    trigger: { design: designTrail1, app: appTrail1 },
  },
  {
    id: 'L1-L2-trail2',
    arrive: [{ design: designOpenProject, app: appOpenProject }],
    trigger: { design: designTrail2, app: appTrail2 },
  },
];

for (const seq of SEQUENCES) {
  for (const t of FRAMES) {
    test(`W4 定格帧 ${seq.id} @ ${t}ms`, async ({ browser }) => {
      // 任务 4 只交骨架（补充说明 §1.1）：L1 内容随任务 6、L0 壳随任务 7 进来，两侧整画布逐帧比
      // 必然不等；任务 8 集成时删掉下面这一行就能跑（骨架代码是真的）。
      test.fixme(true, 'L1 内容随任务 6、L0 壳随任务 7 进来；任务 8 集成时解除');
      const design = await openDesignSide(browser);
      const app = await openAppSide(browser);

      for (const step of seq.arrive) {
        await step.design(design);
        await step.app(app);
        await settle(design);
        await settle(app);
      }

      await seq.trigger.design(design);
      await seq.trigger.app(app);

      await freezeAt(design, t);
      await freezeAt(app, t);

      const [designShot, appShot] = await Promise.all([
        design.screenshot({ clip: await canvasClip(design) }),
        app.screenshot({ clip: await canvasClip(app) }),
      ]);
      const ratio = await pixelDiffRatio(designShot, appShot);
      const measured = `${(ratio * 100).toFixed(3)}%`;
      test.info().annotations.push({ type: 'w4-frame', description: `${seq.id} @ ${t}ms diff ${measured}` });
      if (ratio > W3_GATE) {
        await test.info().attach('design', { body: designShot, contentType: 'image/png' });
        await test.info().attach('app', { body: appShot, contentType: 'image/png' });
      }
      expect(ratio, `W4 定格帧 ${seq.id} @ ${t}ms：差异占比 ${measured}`).toBeLessThanOrEqual(W3_GATE);
    });
  }
}
