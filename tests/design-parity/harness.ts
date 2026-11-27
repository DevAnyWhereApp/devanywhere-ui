/// <reference types="node" />
// tests/design-parity/harness.ts
import { expect, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import { freeze } from './freeze';
import { skeleton } from './skeleton';
import type { ParityState, Theme } from './states';
import type { Size } from '../../src/m3x/shell/CanvasRoot';

export const SSOT_URL = new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url).href;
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

// 固定种子：两侧用同一个线性同余序列替换 Math.random
const SEED = `(() => { let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();`;

/** 两侧之一：页面、内容区尺寸、以及"截到比对根为止"的截图。root 为 '#canvas' 时截整个内容区。 */
export type Side = { page: Page; inner: { width: number; height: number }; shot: (root: string) => Promise<Buffer> };

// 截图裁到比对根的矩形。部分状态（root 不是整个 #canvas）必须这样比：
// 否则设计稿那张里有星座、节点、星尘，而固定装置里只画了这一个表面，整幅比较毫无意义（V-23）。
const shootRoot = (page: Page, root: string) => page.evaluate((selector: string) => {
  const r = document.querySelector(selector)!.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}, root).then((clip) => page.screenshot({ clip }));

async function seededPage(browser: Browser, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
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
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(({ theme, size, setup, interact }) => {
    const w = window as any;
    w.userPicked = true;                 // 关掉稿架的自动选档（L2783）
    w.setTheme(theme);
    w.setSize(size);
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
  return { page, inner, shot: (root: string) => root === '#canvas' ? page.screenshot({ clip }) : shootRoot(page, root) };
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
  return { page, inner: design.inner, shot: (root: string) => root === '#canvas' ? page.screenshot() : shootRoot(page, root) };
}

export const skeletonOf = (page: Page, root: string) => page.evaluate(skeleton, root);

/**
 * W2：每个元素一条指纹。Playwright 按源码把函数注入页面，所以它必须自包含，属性表写死在函数体内、顺序固定。
 * 不要改成遍历 getComputedStyle 的全部属性：实测要 8–36 秒，而且自定义属性的枚举顺序在两次加载之间不稳定（V-15）。
 */
export function styleFingerprints({ root, skip }: { root: string; skip: ReadonlyArray<string> }): Array<{ el: string; hash: string }> {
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
  return [...document.querySelector(root)!.querySelectorAll('*')].map((el) => {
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

/** W2 失败时的定位工具：把第 index 个元素的全部计算属性拉出来。属性名先排序——枚举顺序不稳定（V-15）。 */
export function fullStyleDump({ root, index }: { root: string; index: number }): Record<string, string> {
  const el = document.querySelector(root)!.querySelectorAll('*')[index];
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

/** W3：任一通道差值大于 8 的像素占比。 */
export async function pixelDiffRatio(a: Buffer, b: Buffer): Promise<number> {
  const load = (x: Buffer) => sharp(x).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ra, rb] = await Promise.all([load(a), load(b)]);
  if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) return 1;
  let diff = 0;
  for (let i = 0; i < ra.data.length; i += 4) {
    if (Math.abs(ra.data[i] - rb.data[i]) > 8 || Math.abs(ra.data[i + 1] - rb.data[i + 1]) > 8
      || Math.abs(ra.data[i + 2] - rb.data[i + 2]) > 8) diff++;
  }
  return diff / (ra.info.width * ra.info.height);
}
