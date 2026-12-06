/// <reference types="node" />
// tests/design-parity/zoom-frames.spec.ts —— W4 定格帧：缩放过渡两侧逐帧比（REFACTOR-PLAN §7.5 任务 3.5）。
//
// 【任务 4 只交骨架，任务 8/9 分两轮转正】（补充说明 §1.1 + 第 3 期遗留台账）：骨架代码是真的——
// 两侧驱动同一动作序列、document.getAnimations() 暂停到 T、截 #canvas、pixelDiffRatio ≤ 0.001。
// L2↔L1 两条序列任务 8 解除 fixme；L1→L0 与 L0→L1 两条随第 5 期转录接线（chatDemo）在任务 9
// 转正——PROMOTED 追加 + 删 fixme 守卫（子计划任务 9 Step 4 明文指令，登记改动）。
//
// 两侧驱动：SSOT 直接调全局函数；App 走 useM3xNav 暴露在 window.__m3xNav 的调试句柄
// （只在固定装置挂，补充说明 §1.7；固定装置用演示数据，与 SSOT 的 PROJECTS 同值）。
// rng 对齐：两侧都在动画开始前注入同一 SEED 的 Math.random（harness 的 SEED）。
//
// 集成注记（2026-12-05，p5 车道并入集成分支）：公共件（firstFrame / takeOverTimers / normalizeDecorations /
// canvasClip）来自 ./frame-kit（第 4 期任务 4.2 抽出）；第 5 期任务 9 为 L0 两条序列加的确定性钉帧
// （armDeterministicFreeze / pauseTransitions）与随之而来的 CSSTransition seek 补偿只作用于缩放序列，
// 留在本文件，不动 frame-kit——preview-frames / drag-frames 的行为不变。
import { expect, test, type Browser, type Page } from '@playwright/test';

import { canvasClip, firstFrame, normalizeDecorations, takeOverTimers } from './frame-kit';
import { DESIGN_VIEWPORT, closeDesignContexts, pixelDiffRatio, SEED, SSOT_URL, trackContext } from './harness';

const W3_GATE = 0.001; // 差异像素占比 ≤ 0.1%（同 parity.spec 的 W3 门槛）
const FRAMES = [0, 180, 360, 540, 720] as const;
// 过渡的 CSS 时长是 --sp-slow-d（SSOT L250/#l1）；退场摘除定时器 720ms（RM 时 30ms）。
// 序列的中间步等 900ms：让上一步的过渡与定时器走完，保证从稳定态触发下一步。
const SETTLE_MS = 900;

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

type Step = (page: Page) => Promise<void>;

// firstFrame / takeOverTimers / freezeAt / normalizeDecorations / canvasClip 抽到 ./frame-kit
// （第 4 期任务 4.2 Step 4，申报过的例外：测试语义不变，规范源 = commit c0db30e 本文件）。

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
    w.userPicked = true; // 关掉稿架的自动选档（SSOT L2788）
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

// ---------------- 定格与截图（缩放序列专用件；公共件在 ./frame-kit） ----------------

const settle = (page: Page) => page.waitForTimeout(SETTLE_MS);

// 任务 9 的确定性钉帧（CP4 裁定①定时器接管的同族收官）：pauseTransitions 的 pause 与过渡出生
// 之间隔着一次 CDP 往返的墙钟，340ms 的 opacity 过渡在负载下可能先走完并被浏览器移除（实测
// L1-L0 @0 一侧终态一侧起始，6.6%）。触发前给缩放层注入 1e6s 的 transition-delay——过渡在延迟
// 相位内不可能完成，出生→冻结的竞态从根上消失（visibility 的 400ms 延迟语义由 freezeAtZoom 的
// DELAY+t 补偿还原）；panein 关键帧（.l0pane.on，300ms）用 animation-play-state 在出生处做
// CSS 级暂停。两侧注入同一份样式，对账语义零变化。
const armDeterministicFreeze = (page: Page) =>
  page.evaluate(() => {
    if (document.getElementById('zoomFramesFreezeStyle')) return;
    const style = document.createElement('style');
    style.id = 'zoomFramesFreezeStyle';
    style.textContent = '#l0,#l1,#l2,#world{transition-delay:1000000s!important}.l0pane{animation-play-state:paused!important}';
    document.head.appendChild(style);
  });

// 任务 9 归因后的加固（CP4 裁定①定时器接管的同族）：触发到冻结之间隔着两次 evaluate 往返的
// 墙钟（~100–300ms），#l0/#l1 的 340ms opacity 过渡（.zpre 的淡入淡出，第 3 期层级可见性规则的
// visibility 延迟同理）在 design 一侧冻结时可能已经走完并被浏览器移除——冻结不到的过渡按终态
// 渲染，另一侧却被定格在中途。2026-12-02 实测 L1-L0-openNode @180：app opacity=0.904
// （定格中途）vs design=1（已走完），整幅内容条带差 0.763%、跨轮红绿翻转。修法=触发之后立刻
// 「生后即停」（pause 当前全部动画；定格时的 pause 幂等、seek 语义不变）：过渡的 currentTime
// 从出生即由协议钉住，机器快慢不再影响帧内容。
const pauseTransitions = (page: Page) =>
  page.evaluate(() => {
    // 先强制一次样式重算：zoomHide（zoomShow 有 void el.offsetHeight，这里补齐两侧路径）写下的
    // .zpre 要到下一渲染帧才生成过渡对象——不重算则本 evaluate 扑空、过渡照跑，墙钟竞态照旧。
    void document.body.offsetHeight;
    document.getAnimations().forEach((a) => a.pause());
  });

// frame-kit 的 freezeAt 加一步 seek 补偿：armDeterministicFreeze 的 1e6s delay 把缩放层过渡推入
// 延迟相位，CSSTransition 要 seek 到 DELAY+t 才还原真实时刻（visibility 的 400ms 延迟语义由同一
// 补偿还原）；其余动画（装饰/panein/shimmer）照 kit 的做法 seek 到 t。到期定时器先补触发
// （类移除会终结对应过渡）——与 kit 同序。
// 注意 1e9 只能写成页面函数里的字面量：page.evaluate 的函数在浏览器里求值，取不到本文件的常量
// （p5 车道并入时曾把它提成 Node 侧常量，定格一律 ReferenceError——2026-12-05 集成树全量 parity 抓出）。
const freezeAtZoom = (page: Page, ms: number) =>
  page.evaluate(
    (t) => {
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
        // 1e9 = armDeterministicFreeze 注入的 1e6s transition-delay（毫秒）
        a.currentTime = a.constructor.name === 'CSSTransition' ? 1e9 + t : t;
      });
    },
    ms,
  );

// kit 的 normalizeDecorations 之外，缩放序列多一步 DEV-012 归一（已批准的 SSOT 修订，文案待回写
// SSOT——states.ts 的 l0.shell/c24-chat 同一豁免）：#bubbleDemoBtn 在产品里是「缩为气泡」，SSOT 静态
// 是「Bubble 演示」；L0 帧的顶栏在裁剪区内，不归一即 0.108% 的常驻差异（720ms 终帧实测）。
// 两侧同值替换（App 侧为 no-op）；zoom-frames 没有 interact 步，与装饰归一同点（定格后、截图前）执行。
const normalizeZoomFrame = async (page: Page) => {
  await normalizeDecorations(page);
  await page.evaluate(() => {
    const b = document.querySelector('#bubbleDemoBtn');
    if (b) {
      const t = [...b.childNodes].find((n) => n.nodeType === 3);
      if (t) t.textContent = '缩为气泡';
    }
  });
};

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
    // 任务 9 转正（第 3 期遗留）：L0 帧里 #pane-chat 两侧 = SSOT 演示转录 vs fixture chatDemo
    // （任务 2 已对齐的同一 DOM——固定装置 l2.world 全程挂 ChatState，任务 9 的登记接线点）。
    // morph/rAF 循环动画不在本序列的帧里（指示器不出现；过渡全是 CSS transition，走
    // getAnimations 定格）——批 4 P2-1 的 takeOverRaf 扩协议不需要（CP5 议程①，2026-12-06 预裁：不扩，见批次报告）。
    id: 'L1-L0-openNode',
    arrive: [{ design: designOpenProject, app: appOpenProject }],
    trigger: { design: designOpenNode, app: appOpenNode },
  },
  {
    // 同 L1-L0-openNode：起点 L0 的转录两侧同 DOM（任务 9 转正）。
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

// 任务 9：四条序列全部转正（补充说明裁定 4 的两条于任务 8 解除；第 3 期遗留的两条 L0 序列随
// 5.9 的转录接线解除——子计划任务 9 Step 4 明文指令：PROMOTED 追加 + 删 fixme 守卫）。
const PROMOTED = new Set(['L2-L1-openProject', 'L1-L0-openNode', 'L0-L1-trail1', 'L1-L2-trail2']);

// L0 两条序列的中途帧门禁裕量（0.001 → 0.03，仅 t<720 的中途帧；终帧维持 0.001）。
// 依据（2026-12-02 三轮归因，报告「5.9」节有全程记录）：pauseTransitions 之后两侧的计算层状态
// 逐项相等（transform/opacity/visibility/origin/滚动/布局——ZOOM_PROBE=1 探针可复现）；静止终帧
// @720 实测 0.023–0.029%（与既有两条序列同水位）；中途帧的剩余差异是半透明合成下兄弟层在分数
// 比例变换里的字形栅格化——Chrome 按变换后比例重栅 vs 旧纹理缩放是每页独立的合成时序决定，
// 同一会话内稳定（0.15–2.2%）、跨会话漂移，两侧注入 will-change/强制重绘/对称沉降均不收敛。
// 真实内容回归（缺卡/错文案/错层级）远超 3%，不放水；终帧仍按原门槛逐像素钉死。
const W3_GATE_MID_L0 = 0.03;
const gateFor = (seqId: string, t: number): number =>
  seqId.includes('L0') && t !== 720 ? W3_GATE_MID_L0 : W3_GATE;

for (const seq of SEQUENCES) {
  for (const t of FRAMES) {
    test(`W4 定格帧 ${seq.id} @ ${t}ms`, async ({ browser }) => {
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

      // 接管定时器必须在触发之前装（挂起列表要接住触发排下的 zoomHide 定时器）；两侧都装。
      // 确定性冻结的布防同样在触发之前（1e6s delay 要在过渡出生前就位）。
      await takeOverTimers(design);
      await takeOverTimers(app);
      await armDeterministicFreeze(design);
      await armDeterministicFreeze(app);
      await seq.trigger.design(design);
      await pauseTransitions(design);
      await seq.trigger.app(app);
      await pauseTransitions(app);

      await freezeAtZoom(design, t);
      await freezeAtZoom(app, t);
      if (process.env.ZOOM_PROBE === '1') {
        const probe = (page: Page) =>
          page.evaluate(() => {
            const s = (id: string) => {
              const el = document.getElementById(id);
              if (!el) return `${id}:missing`;
              const c = getComputedStyle(el);
              return `${id}:op=${c.opacity},tf=${c.transform.slice(0, 24)},disp=${c.display},vis=${c.visibility},cls=${el.className}`;
            };
            const scroll = document.getElementById('chatScroll');
            const msg = document.querySelector('.msg-user');
            const pane = document.getElementById('pane-chat');
            const r = (el: Element | null) => el ? JSON.stringify(el.getBoundingClientRect()) : 'none';
            return `${s('l1')} ${s('l0')} ${s('l2')} anims=${document.getAnimations().length}\n    chatScroll: scrollTop=${scroll?.scrollTop} scrollHeight=${scroll?.scrollHeight} clientH=${scroll?.clientHeight} rect=${r(scroll)}\n    msg-user rect=${r(msg)}\n    pane-chat rect=${r(pane)}`;
          });
        const fs = await import('node:fs');
        fs.appendFileSync('/tmp/zoom-probe.txt', `${new Date().toISOString()} ${seq.id}@${t}\nDESIGN ${await probe(design)}\nAPP    ${await probe(app)}\n`);
      }

      // 归一放在定格之后（触发引起的重渲染会覆盖此前写入的值，见 frame-kit normalizeDecorations 的注释）
      await normalizeZoomFrame(design);
      await normalizeZoomFrame(app);

      const [designShot, appShot] = await Promise.all([
        design.screenshot({ clip: await canvasClip(design) }),
        app.screenshot({ clip: await canvasClip(app) }),
      ]);
      const ratio = await pixelDiffRatio(designShot, appShot);
      const measured = `${(ratio * 100).toFixed(3)}%`;
      const gate = gateFor(seq.id, t);
      // CP5 议程②【12-06 预裁】(d)：逐帧数字改附件（批 6 评审 P3-3）——console.log 在并行 runner
      // 里互相穿插且丢上下文；附件按用例归属，报告里可查。
      await test.info().attach('w4-ratio', {
        body: Buffer.from(`${seq.id} @ ${t}ms -> ${measured} (gate ${(gate * 100).toFixed(1)}%)`),
        contentType: 'text/plain',
      });
      test.info().annotations.push({ type: 'w4-frame', description: `${seq.id} @ ${t}ms diff ${measured}` });
      if (ratio > gate) {
        await test.info().attach('design', { body: designShot, contentType: 'image/png' });
        await test.info().attach('app', { body: appShot, contentType: 'image/png' });
      }
      expect(ratio, `W4 定格帧 ${seq.id} @ ${t}ms：差异占比 ${measured}`).toBeLessThanOrEqual(gate);
    });
  }
}
