/// <reference types="node" />
// tests/design-parity/frame-kit.ts —— W4 定格帧的公共件（第 4 期任务 4.2 Step 4 从
// zoom-frames.spec.ts 原样抽出，export 供 preview-frames / drag-frames 复用；zoom-frames 改
// import 是申报过的例外，测试语义不变）。抽出的规范源 = commit c0db30e 的 zoom-frames：
// freezeAt 必须是 CP4 裁定①后的接管式版本（配 takeOverTimers 用）。killPendingTimers 是
// freeze.ts 清定时器手法（L5-6 的成段循环）的函数化，供 drag-frames 清 520ms 摘除定时器用。
//
// W4 教训（2026-11-30 落地，调用方照办）：定格帧触发前先两帧 rAF（firstFrame）；takeOverTimers
// 必须装在触发之前（挂起列表要接住触发排下的定时器）；装饰/位置归一放定格之后、截图之前
// （触发引起的重渲染会覆盖此前写入的值）。
import type { Page } from '@playwright/test';

// 等两帧 rAF：保证页面真的渲染过至少一帧。实测（2026-11-29 归因，见任务 8 报告）：headless 页面
// 加载后若尚未渲染过任何一帧，CSS transition 根本不会启动（transition 对象不存在、元素停在终态），
// freezeAt 就没有东西可定格，两侧必然不等。渲染过一帧之后渲染循环已在跑，触发即起过渡。
export const firstFrame = (page: Page) =>
  page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

// CP4 裁定①（2026-11-30）：定格协议接管墙钟定时器。墙钟定时器（如 zoomHide 的 720ms 摘除）
// 触发→定格的墙钟间隔一超过它，一侧（或两侧）的类已被摘掉，freezeAt 拍不到 t 时刻——
// 2026-11-30 终验 trail2 @0/180 差 98.6%、串行复跑翻转为另一序列，跨轮翻转即墙钟竞态签名。
// 修法：触发前两侧把 window.setTimeout 换成登记式桩（返回 2^31-1 延迟的真实 id，永不自响、
// clearTimeout 仍可撤销登记），freezeAt(t) 里先补触发「delay ≤ t」的到期回调、其余保持挂起——
// 定时器与 CSS 过渡在同一动画时钟上推进，机器快慢不再影响帧内容。
export const takeOverTimers = (page: Page) =>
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

export const freezeAt = (page: Page, ms: number) =>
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
export const normalizeDecorations = (page: Page) =>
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
export const canvasClip = (page: Page) =>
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

// freeze.ts L5-6 清定时器手法的函数化：把挂起的墙钟 setTimeout 全部清掉（排一个 0 延迟的探针
// 定时器拿当前最大 id，逐个撤销），顺带取消全部挂起 rAF。供 drag-frames 等「摘除定时器不必走
// 定格时钟、直接清」的场景用（W4 教训③：settle 的 520ms 摘除定时器不清，截图瞬间类会被摘）。
export const killPendingTimers = (page: Page) =>
  page.evaluate(() => {
    for (let i = window.setTimeout(() => {}, 0); i > 0; i--) clearTimeout(i);
    for (let i = requestAnimationFrame(() => {}); i > 0; i--) cancelAnimationFrame(i);
  });
