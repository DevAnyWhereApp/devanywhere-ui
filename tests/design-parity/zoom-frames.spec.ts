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

import { DESIGN_VIEWPORT, closeDesignContexts, pixelDiffRatio, SEED, SSOT_URL, trackContext } from './harness';

const W3_GATE = 0.001; // 差异像素占比 ≤ 0.1%（同 parity.spec 的 W3 门槛）
const FRAMES = [0, 180, 360, 540, 720] as const;
// 过渡的 CSS 时长是 --sp-slow-d（SSOT L250/#l1）；退场摘除定时器 720ms（RM 时 30ms）。
// 序列的中间步等 900ms：让上一步的过渡与定时器走完，保证从稳定态触发下一步。
const SETTLE_MS = 900;

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

type Step = (page: Page) => Promise<void>;

// 等两帧 rAF：保证页面真的渲染过至少一帧。实测（2026-11-29 归因，见任务 8 报告）：headless 页面
// 加载后若尚未渲染过任何一帧，CSS transition 根本不会启动（transition 对象不存在、元素停在终态），
// freezeAt 就没有东西可定格，两侧必然不等。渲染过一帧之后渲染循环已在跑，触发即起过渡。
const firstFrame = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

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

const openAppSide = async (browser: Browser, inner: { width: number; height: number }): Promise<Page> => {
  // 视口 = 设计侧 #canvas 的内容区尺寸（harness.openApp 的同款做法）：稿架有工具栏与舞台内边距，
  // #canvas 的内容盒比 DESIGN_VIEWPORT 小；两侧的截图都裁 #canvas 内容框，视口不同则像素阵
  // 列尺寸不同，pixelDiffRatio 直接按 1 判（骨架期两侧都 fixme 没暴露这一点，任务 8 转正时修复）。
  const ctx = trackContext(await browser.newContext({ viewport: { width: inner.width, height: inner.height }, deviceScaleFactor: 1 }));
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  // state=l2.world：固定装置画出 L2（顶栏 + 星尘 + 世界，演示数据）；__design=1 才有 __m3xNav
  await page.goto('/m3x.html?__design=1&state=l2.world&size=expanded&theme=spring');
  await page.waitForSelector('#canvas');
  await page.waitForFunction(() => {
    const w = window as unknown as { __m3xNav?: unknown };
    return typeof w.__m3xNav === 'object' && w.__m3xNav !== null;
  }, undefined, { timeout: 10_000 });
  await firstFrame(page);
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

// CP4 裁定①（2026-11-30）：定格协议接管墙钟定时器。zoomHide 的 720ms 摘除定时器走墙钟，
// 触发→定格的墙钟间隔一超过它，一侧（或两侧）的层已被摘掉，freezeAt 拍不到 t 时刻——
// 2026-11-30 终验 trail2 @0/180 差 98.6%、串行复跑翻转为另一序列，跨轮翻转即墙钟竞态签名。
// 修法：触发前两侧把 window.setTimeout 换成登记式桩（返回 2^31-1 延迟的真实 id，永不自响、
// clearTimeout 仍可撤销登记），freezeAt(t) 里先补触发「delay ≤ t」的到期回调、其余保持挂起——
// 定时器与 CSS 过渡在同一动画时钟上推进，机器快慢不再影响帧内容。回调只可能是类移除
// （两侧 zoomHide 的 cb 全部为空，grep 证实），先触发再定格即得 t ≥ 720 的真实终态。
const takeOverTimers = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      setTimeout: typeof setTimeout;
      clearTimeout: typeof clearTimeout;
      __timers?: Map<number, { fn: () => void; delay: number }>;
    };
    if (w.__timers) return; // StrictMode 双挂载等重复进入时幂等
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
    // 到期定时器先补触发（类移除会终结对应过渡），再定格剩余动画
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

// 装饰随机归一（freeze.ts 的 H7 段，任务 8 转正时补上）：星尘位置与节点微漂的相位归到同一组
// 值。骨架期假设「同一 SEED ⇒ 同一消费序列」即可对齐——实测不成立（固定装置在 dev 的
// StrictMode 下双渲染，Math.random 的消费次数翻倍，星尘/微漂的相位整组错开，逐帧比满屏差异）。
// 【调用时点】在 freezeAt 之后、截图之前：触发（openProject 等）会让固定装置重渲染、把此前写入的
// 归一 inline 样式用新随机值整体覆盖（实测 2026-11-29），所以归一必须放在触发之后。定格之后才改
// duration/delay/位置是安全的：被定格的过渡（#l1/#l2/#world）不在这些选择器里；星尘与微漂是
// CSSAnimation，两侧同值同 currentTime ⇒ 同一相位。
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
    // 任务 8 转正（补充说明裁定 4）：L1 的壳与内容已在（任务 6），两侧逐帧可比。
    id: 'L2-L1-openProject',
    arrive: [],
    trigger: { design: designOpenProject, app: appOpenProject },
  },
  {
    // 仍 fixme：L0 的转录与 composer 随第 5 期进来（那一帧里 pane-chat 的内容两侧必不等），
    // 届时解除。
    id: 'L1-L0-openNode',
    arrive: [{ design: designOpenProject, app: appOpenProject }],
    trigger: { design: designOpenNode, app: appOpenNode },
  },
  {
    // 同上：序列的起点就是 L0（转录随第 5 期进来，届时解除）。
    id: 'L0-L1-trail1',
    arrive: [
      { design: designOpenProject, app: appOpenProject },
      { design: designOpenNode, app: appOpenNode },
    ],
    trigger: { design: designTrail1, app: appTrail1 },
  },
  {
    // 任务 8 转正：从 L1 退回 L2 的逐帧比（L1 内容任务 6 已在，L2 世界任务 3 已在）。
    id: 'L1-L2-trail2',
    arrive: [{ design: designOpenProject, app: appOpenProject }],
    trigger: { design: designTrail2, app: appTrail2 },
  },
];

// 补充说明裁定 4：L2→L1 与 L1→L2 两条序列本任务解除 fixme 真跑（像素门槛 ≤ 0.1%）；
// L1→L0 与 L0→L1 保持 fixme，理由改成「L0 的转录随第 5 期进来，届时解除」。
const PROMOTED = new Set(['L2-L1-openProject', 'L1-L2-trail2']);

for (const seq of SEQUENCES) {
  for (const t of FRAMES) {
    test(`W4 定格帧 ${seq.id} @ ${t}ms`, async ({ browser }) => {
      if (!PROMOTED.has(seq.id)) {
        test.fixme(true, 'L0 的转录随第 5 期进来，届时解除（补充说明裁定 4）');
      }
      const design = await openDesignSide(browser);
      const inner = await design.evaluate(() => {
        const c = document.querySelector<HTMLElement>('#canvas')!;
        return { width: c.clientWidth, height: c.clientHeight };
      });
      const app = await openAppSide(browser, inner);

      for (const step of seq.arrive) {
        await step.design(design);
        await step.app(app);
        await settle(design);
        await settle(app);
      }

      // 接管定时器必须在触发之前装（挂起列表要接住触发排下的 zoomHide 定时器）；两侧都装
      await takeOverTimers(design);
      await takeOverTimers(app);
      await seq.trigger.design(design);
      await seq.trigger.app(app);

      await freezeAt(design, t);
      await freezeAt(app, t);

      // 归一放在定格之后（触发引起的重渲染会覆盖此前写入的值，见 normalizeDecorations 的注释）
      await normalizeDecorations(design);
      await normalizeDecorations(app);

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
