/// <reference types="node" />
// tests/design-parity/harness.ts
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import sharp from 'sharp';
import { freeze } from './freeze';
import { skeleton } from './skeleton';
import type { ParityState, Theme } from './states';
import type { Size } from '../../src/m3x/shell/CanvasRoot';

export const SSOT_URL = new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url).href;
// 补稿件（CP2 批准，§5.2「或新增补稿件」）：它是其 17 个状态的产品事实源，状态经全局 openSup(id) 驱动。
export const SUP01_URL = new URL('../../design-proposals/m3x/design-X1-412-sup-01.html', import.meta.url).href;
// 补稿02（CP4 批准 2026-11-30）：C30 会话重命名界面，同款驱动（全局 openSup(id)）。
export const SUP02_URL = new URL('../../design-proposals/m3x/design-X1-412-sup-02.html', import.meta.url).href;
export const THEMES: ReadonlyArray<Theme> = ['spring', 'sky', 'lime', 'lilac'];
export const DESIGN_VIEWPORT = {                                    // V-02
  expanded: { width: 1308, height: 900 },
  medium: { width: 788, height: 900 },
  compact: { width: 520, height: 915 },
} as const;
const INNER_WIDTH = { expanded: 1280, medium: 760, compact: 394 } as const;

// CI 的字体与 macOS 不同，依赖字体度量的布局属性在 CI 里不比（§3.4）
export const LAYOUT_METRIC_PROPS: ReadonlyArray<string> = process.env.CI
  ? ['width', 'height', 'top', 'right', 'bottom', 'left', 'line-height', 'transform-origin']
  : [];

// 固定种子：两侧用同一个线性同余序列替换 Math.random（W4 定格帧骨架也用它，任务 4 追加 export）
export const SEED = `(() => { let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();`;

/** 画布内容框在页面坐标里的位置：设计稿一侧要扣掉稿架的舞台与外框，App 一侧就是整个视口。 */
export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * 两侧之一：页面、内容区尺寸、画布内容框，以及"只截这个根自己画出来的像素"的截图。
 * root 为 '#canvas' 时截整个内容区（不隔离）：两侧都是不透明的整幅。
 */
export type Side = { page: Page; inner: { width: number; height: number }; bounds: Bounds; shot: (root: string) => Promise<Buffer> };

/**
 * 隔离截图前的准备。自包含（Playwright 按源码注入页面执行）。
 *
 * 只看某个组件的状态（root 不是整个 #canvas）必须隔离了再比（V-28）：
 * - 根以外的元素一律不可见（保留布局），根的祖先不再画背景 / 边框 / 阴影 / 伪元素——
 *   截图里只剩根本身与它的后代画出来的像素。背后的内容（设计稿里有转录、星座，固定装置里可能还没有）不计入；
 * - 圆角之外、阴影落处透出来的是背景，不隔离的话这些像素永远对不上。
 * - 裁剪区 = 根及其全部可见后代的并集矩形（绝对定位的菜单不在根的布局盒里），再收进画布内容框：
 *   伸到屏幕外的部分两侧一致地裁掉。
 * 配合 page.screenshot({ clip, omitBackground: true })：没画东西的地方是透明像素。
 */
export function isolateRoot({ selector, bounds }: { selector: string; bounds: Bounds }): Bounds {
  const root = document.querySelector(selector)!;
  const keep = new Set<Element>([root, ...root.querySelectorAll('*')]);
  const ancestors: Element[] = [];
  for (let el: Element | null = root.parentElement; el; el = el.parentElement) ancestors.push(el);

  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (!keep.has(el)) el.setAttribute('data-parity-hidden', '');
  }
  for (const el of ancestors) el.setAttribute('data-parity-ancestor', '');

  const style = document.createElement('style');
  style.id = 'parity-isolate';
  style.textContent = [
    'html,body{background:transparent!important}',
    '[data-parity-hidden]{visibility:hidden!important}',
    '[data-parity-ancestor]{background:transparent!important;background-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:0!important;filter:none!important;backdrop-filter:none!important}',
    '[data-parity-ancestor]::before,[data-parity-ancestor]::after{visibility:hidden!important}',
  ].join('\n');
  document.head.appendChild(style);

  const boxes = [root, ...root.querySelectorAll('*')]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0);
  if (boxes.length === 0) {
    // 比对根整体不可见：根与它的全部后代一个像素都画不出来（如 l2.world @ medium —— #world 让位
    // 轨道视图，SSOT L206 `#canvas[data-size="medium"] #world{display:none}`，两侧一致）。
    // 这不是"表面还没移植"（那个快速失败在 openApp 的 locator count），而是该档位的既定形态：
    // 回退整幅内容框，隔离后两侧都是全透明截图，W3 记 0。
    return bounds;
  }
  const left = Math.max(bounds.x, Math.min(...boxes.map((r) => r.left)));
  const top = Math.max(bounds.y, Math.min(...boxes.map((r) => r.top)));
  const right = Math.min(bounds.x + bounds.width, Math.max(...boxes.map((r) => r.right)));
  const bottom = Math.min(bounds.y + bounds.height, Math.max(...boxes.map((r) => r.bottom)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

const shootRoot = async (page: Page, root: string, bounds: Bounds) => {
  const clip = await page.evaluate(isolateRoot, { selector: root, bounds });
  return page.screenshot({ clip, omitBackground: true });
};

// 手工 newContext/newPage 不走 Playwright 的 page 固定装置，测试结束不会自动回收。parity
// 套件每用例开 1–2 页、从不关闭，全部滞留在 worker 常驻的浏览器里：2026-11-30 实测单浏览器
// 滚到 ~99 个 renderer（104 进程 / ~6GB），3–4 个 worker 叠出 276+ 进程 / 16.5–19GB，把
// 16GB 整机压进交换颠簸（连带拖垮其他会话的门禁）。登记全部 harness/用例侧创建的 context，
// 各 spec 的 afterEach 调 closeDesignContexts 统一回收。
const liveContexts = new Set<BrowserContext>();

/** 登记一个手工创建的 context（已 close 的不重复登记），供 afterEach 统一回收。 */
export function trackContext(ctx: BrowserContext): BrowserContext {
  liveContexts.add(ctx);
  ctx.on('close', () => liveContexts.delete(ctx));
  return ctx;
}

/** browser.newPage() 的登记版：隐式 context 一并登记。 */
export async function trackPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  trackContext(page.context());
  return page;
}

/** afterEach 回收：关掉本用例创建、尚未关闭的全部 context（不动 Playwright 固定装置持有的页面）。 */
export const closeDesignContexts = async (): Promise<void> => {
  const pending = [...liveContexts];
  liveContexts.clear();
  await Promise.allSettled(pending.map((ctx) => ctx.close()));
};

async function seededPage(browser: Browser, viewport: { width: number; height: number }) {
  const ctx = trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }));
  await ctx.addInitScript(SEED);
  return ctx.newPage();
}

/** 只打开 SSOT，供“黄金值现算”的测试使用（任务 2.1、2.2）。 */
export async function openDesignPage(browser: Browser): Promise<Page> {
  const page = await seededPage(browser, DESIGN_VIEWPORT.expanded);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  return page;
}

export async function openDesign(browser: Browser, size: Size, theme: Theme, state: ParityState): Promise<Side> {
  const page = await seededPage(browser, DESIGN_VIEWPORT[size]);
  await page.goto(state.designUrl ?? SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(({ theme, size, setup, interact }) => {
    const w = window as any;
    if (typeof w.setTheme === 'function' && typeof w.setSize === 'function') {
      w.userPicked = true;               // 关掉稿架的自动选档（L2783）
      w.setTheme(theme);
      w.setSize(size);
    } else {
      // 补稿件（sup-01）的驱动脚本是 IIFE，只把 openSup 挂上 window——setTheme/setSize 不存在。
      // 直接写同一目标属性（setTheme → html[data-theme]；setSize → #canvas[data-size]）；
      // 稿架的 body.theming 过渡类这里根本不加，freeze 里也不需要摘。autoSize 已按视口
      // 选过同档位，这里的显式写入是幂等的。
      document.documentElement.setAttribute('data-theme', theme);
      document.getElementById('canvas')!.setAttribute('data-size', size);
      // SSOT 的运行时 spring 预计算（refine-412 L1840-1856，产品侧 = src/m3x/motion/spring.ts）：
      // SSOT 自己的脚本在加载时把曲线写到 :root 的内联样式，覆盖 CSS fallback；sup-01 的驱动脚本
      // 没有带这段 IIFE，它的 easing 停留在 CSS fallback（cubic-bezier）。产品永远装着 spring
      // tokens（main.tsx 首帧之前 installSpringTokens），对账两侧必须同一机制——这里逐字符照
      // SSOT 的实现补上（任务 8 裁定，报告「spring tokens」一节）。
      const springLinear = (k: number, zeta: number, dur: number): string => {
        const w0 = Math.sqrt(k), wd = w0 * Math.sqrt(1 - zeta * zeta), T = dur / 1000, N = 56, steps: string[] = [];
        for (let i = 0; i <= N; i++) {
          const t = (i / N) * T;
          let x: number;
          if (zeta < 1) x = 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
          else x = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
          x = Math.max(0, Math.min(1.001, x));
          steps.push(x.toFixed(4));
        }
        return 'linear(' + steps.join(',') + ')';
      };
      const r = document.documentElement.style;
      r.setProperty('--sp-fast', springLinear(1600, 0.80, 240)); r.setProperty('--sp-fast-d', '240ms');
      r.setProperty('--sp-def', springLinear(650, 0.82, 520)); r.setProperty('--sp-def-d', '520ms');
      r.setProperty('--sp-slow', springLinear(320, 0.88, 700)); r.setProperty('--sp-slow-d', '700ms');
      r.setProperty('--ef-fast', 'cubic-bezier(0,0,0,1)'); r.setProperty('--ef-fast-d', '110ms');
      r.setProperty('--ef-def', 'cubic-bezier(0,0,0,1)'); r.setProperty('--ef-def-d', '180ms');
      r.setProperty('--ef-slow', 'cubic-bezier(0,0,0,1)'); r.setProperty('--ef-slow-d', '300ms');
      // SSOT L2976-2986 的「触控/无障碍补丁」同款（产品侧 = Dock.tsx 的 useEffect）：compact 档把
      // dock-btn 的最小触控高度写进内联样式。sup-01 的驱动脚本没带这段，而 SSOT 设计侧在跑——
      // W1 比内联样式，c24-l1/c24-l2 compact 档的 #dock 就差这一条。
      if (size === 'compact') {
        document.querySelectorAll<HTMLElement>('#dock .dock-btn').forEach((b) => { b.style.minHeight = '48px' });
      }
    }
    if (setup) (0, eval)(setup);         // 状态驱动：调用 SSOT 的全局函数
    if (interact) (0, eval)(interact);
  }, { theme, size, setup: state.designSetup, interact: state.interact });
  await page.evaluate(freeze);
  const inner = await page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('#canvas')!;
    c.style.borderRadius = '0px';        // 稿架属性（H2）：设备画框的圆角
    return { width: c.clientWidth, height: c.clientHeight };
  });
  expect(inner.width, 'SSOT 内容区宽度漂移，复核 V-02').toBe(INNER_WIDTH[size]);
  // 截图裁到内容框：不含 412 档的 9px 外框
  const clip = await page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('#canvas')!;
    const r = c.getBoundingClientRect();
    const s = getComputedStyle(c);
    return { x: r.left + parseFloat(s.borderLeftWidth), y: r.top + parseFloat(s.borderTopWidth),
             width: c.clientWidth, height: c.clientHeight };
  });
  return { page, inner, bounds: clip, shot: (root: string) => root === '#canvas' ? page.screenshot({ clip }) : shootRoot(page, root, clip) };
}

export async function openApp(browser: Browser, design: Side, size: Size, theme: Theme, state: ParityState): Promise<Side> {
  const page = await seededPage(browser, design.inner);        // 视口 = SSOT 的内容区尺寸
  const q = new URLSearchParams({ __design: '1', state: state.id, size, theme, ...state.fixture });
  await page.goto(`/m3x.html?${q}`);
  await page.waitForSelector('#canvas');                          // 产品根一定在：固定装置页已挂载
  const root = state.root ?? '#canvas';
  if ((await page.locator(root).count()) === 0) {
    // 快速失败：表面还没移植时不至于空等到测试超时
    throw new Error(`固定装置里找不到比对根 ${root} —— 表面还没移植到 App（state=${state.id}）`);
  }
  if (state.interact) await page.evaluate(state.interact);
  await page.evaluate(freeze);
  const bounds = { x: 0, y: 0, width: design.inner.width, height: design.inner.height };
  return { page, inner: design.inner, bounds, shot: (root: string) => root === '#canvas' ? page.screenshot() : shootRoot(page, root, bounds) };
}

export const skeletonOf = (page: Page, root: string, visibleOnly?: boolean) => page.evaluate(skeleton, { root, visibleOnly: visibleOnly ?? false });

/**
 * W2：每个元素一条指纹。Playwright 按源码把函数注入页面，所以它必须自包含，属性表写死在函数体内、顺序固定。
 * 不要改成遍历 getComputedStyle 的全部属性：实测要 8–36 秒，而且自定义属性的枚举顺序在两次加载之间不稳定（V-15）。
 */
export function styleFingerprints({ root, skip, visibleOnly }: { root: string; skip: ReadonlyArray<string>; visibleOnly?: boolean }): Array<{ el: string; hash: string }> {
  const props = ['display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'box-sizing', 'width', 'height',
    'min-width', 'min-height', 'max-width', 'max-height', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-top-style', 'border-top-color',
    'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius', 'background-color', 'background-image', 'background-size',
    'color', 'opacity', 'box-shadow', 'filter', 'backdrop-filter', 'font-family', 'font-size', 'font-weight', 'font-style',
    'line-height', 'letter-spacing', 'text-align', 'text-decoration-line', 'text-overflow', 'text-shadow', 'white-space',
    'word-break', 'overflow-x', 'overflow-y', 'scroll-behavior', 'overscroll-behavior', 'flex-direction', 'flex-grow',
    'flex-shrink', 'flex-basis', 'flex-wrap', 'align-items', 'align-self', 'justify-content', 'justify-self', 'gap', 'order',
    'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'aspect-ratio', 'transform', 'transform-origin',
    'clip-path', 'mix-blend-mode', 'isolation', 'transition-property', 'transition-duration', 'transition-timing-function',
    'transition-delay', 'animation-name', 'animation-duration', 'animation-timing-function', 'animation-delay',
    'animation-iteration-count', 'animation-fill-mode', 'animation-play-state', 'cursor', 'pointer-events', 'visibility',
    'user-select', 'resize', 'appearance', 'caret-color', 'accent-color', 'outline-style', 'outline-width', 'outline-color',
    'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'list-style-type', 'vertical-align', 'direction',
    'writing-mode'];
  // SSOT 用到的自定义属性（L18–40）。--na / --ca 逐元素赋值，其余在 :root 与主题块里。
  const custom = ['--na', '--ca', '--a1', '--a2', '--a3', '--a4', '--a5', '--a6', '--bg', '--surface', '--surf-low',
    '--surf-cont', '--surf-high', '--surf-highest', '--on-surface', '--on-surface-var', '--primary', '--on-primary',
    '--prim-cont', '--on-prim-cont', '--secondary', '--tertiary', '--outline', '--outline-var', '--error', '--warn',
    '--inverse', '--sh-xs', '--sh-m', '--sh-l', '--sh-xl', '--sh-full', '--sp-fast-d', '--sp-def-d', '--sp-slow-d',
    '--ef-fast-d', '--ef-def-d', '--ef-slow-d'];
  const pseudoProps = ['content', 'display', 'position', 'width', 'height', 'background-color', 'border-top-width', 'border-radius'];
  const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
  const skipped = new Set(skip);
  // visibleOnly（任务 8）：与 skeleton.ts 同一口径——只给实际渲染出来的元素取指纹。
  const isRendered = (el: Element): boolean => {
    if (!visibleOnly) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    for (let e = el.parentElement; e; e = e.parentElement) {
      if (getComputedStyle(e).display === 'none') return false;
    }
    return true;
  };
  return [...document.querySelector(root)!.querySelectorAll('*')].filter(isRendered).map((el) => {
    const cs = getComputedStyle(el);
    const parts: string[] = [];
    for (const p of props) if (!skipped.has(p)) parts.push(p + ':' + cs.getPropertyValue(p));
    for (const v of custom) parts.push(v + ':' + cs.getPropertyValue(v));
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      parts.push(pseudo + '|' + pseudoProps.map((p) => ps.getPropertyValue(p)).join(','));
    }
    return { el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), hash: fnv(parts.join(';')) };
  });
}

/** W2 失败时的定位工具：把第 index 个元素的全部计算属性拉出来。属性名先排序——枚举顺序不稳定（V-15）。
 *  visibleOnly 必须与 styleFingerprints 的过滤一致：index 是过滤后数组里的下标，不过滤就会指到别的元素。 */
export function fullStyleDump({ root, index, visibleOnly }: { root: string; index: number; visibleOnly?: boolean }): Record<string, string> {
  const isRendered = (el: Element): boolean => {
    if (!visibleOnly) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    for (let e = el.parentElement; e; e = e.parentElement) {
      if (getComputedStyle(e).display === 'none') return false;
    }
    return true;
  };
  const el = [...document.querySelector(root)!.querySelectorAll('*')].filter(isRendered)[index];
  const cs = getComputedStyle(el);
  const out: Record<string, string> = {};
  for (const p of Array.from(cs).sort()) out[p] = cs.getPropertyValue(p);
  return out;
}

export function firstDiff(a: ReadonlyArray<string>, b: ReadonlyArray<string>): string | null {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return `元素 #${i}\n  SSOT: ${a[i] ?? '<无>'}\n  App:  ${b[i] ?? '<无>'}`;
  }
  return null;
}

/**
 * W3：差异像素占"实际画了东西的像素"的比例。
 * 隔离截图里两侧都没画的像素是透明的（alpha 0），不计入分母；
 * 一侧画了另一侧没画（alpha 相差大于 8）算差异；两侧都画了就比较颜色（任一通道差值大于 8）。
 * 整幅截图处处不透明，等价于"差异像素占全部像素的比例"。
 */
export async function pixelDiffRatio(a: Buffer, b: Buffer): Promise<number> {
  const load = (x: Buffer) => sharp(x).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ra, rb] = await Promise.all([load(a), load(b)]);
  if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) return 1;
  let painted = 0;
  let diff = 0;
  for (let i = 0; i < ra.data.length; i += 4) {
    const alphaA = ra.data[i + 3];
    const alphaB = rb.data[i + 3];
    if (alphaA === 0 && alphaB === 0) continue;
    painted++;
    if (Math.abs(alphaA - alphaB) > 8) { diff++; continue; }
    if (alphaA < 32) continue;                       // 太透明的边缘像素，颜色没有比较意义
    if (Math.abs(ra.data[i] - rb.data[i]) > 8 || Math.abs(ra.data[i + 1] - rb.data[i + 1]) > 8
      || Math.abs(ra.data[i + 2] - rb.data[i + 2]) > 8) diff++;
  }
  return painted === 0 ? 0 : diff / painted;
}
