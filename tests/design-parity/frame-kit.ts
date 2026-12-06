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
    // DEV-030 / DEV-031（C18 任务 8a）：星座头的 const-star / const-menu-anchor 与节点菜单的
    // 「归档」项（data-nact=archive）是 App 按 sup-01 补齐的新元素，SSOT 基线没有。W4 定格帧比的是
    // 运动呈现（拖动 / 悬停 / 缩放的过渡相位），星座头新元素本身的 DOM 与像素由 c18-l1 /
    // c18-node-menu 状态对账（states.ts l2.world 的 interact 用同一选择器把它们归一到无）——W4 三
    // 套件走 harness 的 openAppSide 路径，没有人移除它们。批 8a-1 归因证据（报告
    // lane7-report-batch8a1.md）：两枚 32×32 元素即使 opacity:0 不直接出像素，也把 .const-head 撑宽
    // 80px（32+8gap+32+8gap；实测三星座 head 宽度两侧差恒为 +80），position:absolute;right:16px 的
    // .const-halo 锚在变宽的头上整体右移 80px——帧差就是三处光环双影（1,307px ≈ 全帧 78%，
    // 0.147–0.160%）；「标签省略」（label 宽两侧同值 192.9/189.8/187.4、name scrollW=clientW）与
    // 「按钮显形」（const-star opacity:0）两种机制实测不成立。对照探针在触发前移除两元素，占比
    // 0.160% → 0.035%（残差 = SSOT 舞台圆角楔形 0.023% + 节点「N 条」字位微移 0.013%，皆批 7
    // 既有、亚门槛）。两侧同段移除归一到无（SSOT 侧无匹配 = no-op），不放宽任何门槛。
    // R1 修订（2026-12-06，议程⑮）落地后：expanded / medium 档按钮已定位到流外（.const-head 的
    // 流内宽度回到主稿值、DEV-032 的光环位移随之消除），本归一在 expanded / medium 已非必需；
    // 保留是因为 compact 档按钮常显且 44px（真实像素）而 SSOT 主稿侧没有这两个元素——W4 与主稿
    // 比，归一仍要。星座头新元素本身的对账由不归一的正向状态 c18-consthead 承担（states.ts）。
    document
      .querySelectorAll('#world .const-star, #world .const-menu-anchor, #world [data-nact=archive]')
      .forEach((el) => el.remove());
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
