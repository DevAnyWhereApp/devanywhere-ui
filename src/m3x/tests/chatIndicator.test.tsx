// src/m3x/tests/chatIndicator.test.tsx —— 思考指示器（任务 5.6）的 jsdom 半边：
// ① #indicator DOM 逐字等于 SSOT L1258（indStart 之后的稳定态：.show + morphMount 的初始 svg）；
//    静息无 .show（切片 .indicator{display:none} 生效——L389–390，组件不加内联 display）。
// ② 计时每秒 +1 与 SSOT L2482 的格式（59s → 1m 0s）；受控 seconds 不开表（固定装置钉帧用）。
// ③ #indStop 点击 → onStop 恰一次（SSOT L2485 的 click→indStop；snack 归接线层——组件不发 snack）。
// ④ Esc ⑥ 两路径（keyboard.ts 的登记改动）：无回调维持摘类（第 3 期行为，keyboard.test 既有用例
//    同款、保持全绿）；有回调走 onIndicatorStop、类留给状态持有层（Esc 链纪律：状态持有层走回调，
//    摘类会失配复活——onDialogClose 同款）。
// ⑤ morph 循环与 SSOT L1870–1877 逐帧同族：同一相位产出与移植 morphPath 相同的串（缓动
//    prog<0.5?2p²:1-(-2p+2)²/2、周期 460ms、prog≥0.97 换下一对形状——morph.test.ts 的断言族）。
// ⑥ reduced-motion：s18 切片的 0.01ms 规则在位且被引入（组件依赖切片，不带内联 animation——
//    SSOT 的 shimmer 动画时长同样由 s18 的媒体查询接管）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

import { Indicator } from '@/m3x/chat/Indicator';
import { SHAPE_POINTS, SEQ, morphPath } from '@/m3x/motion/morph';
import { installKeyboard } from '@/m3x/shell/keyboard';

afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// —— design-X1-refine-412.html L1258（indStart 之后：.show + morphMount 注入的初始 svg，原样手抄）——
const SSOT_INDICATOR_HTML = `
<div class="indicator show" id="indicator"><span class="morph-ind" id="indLoader"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6 21.4 12 12 21.4 2.6 12Z"></path></svg></span><span class="shimmer" id="indText">正在思考…</span><span class="ind-time" id="indTime">0s</span><button class="icon-btn small" id="indStop" aria-label="停止（Esc）" title="停止"><svg class="ic s16"><use href="#i-stop"/></svg></button></div>
`;

const serialize = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Element): void => {
    const attrs = [...node.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' ');
    parts.push(`<${node.tagName.toLowerCase()}${attrs ? ' ' + attrs : ''}>`);
    const own = [...node.childNodes].filter((n) => n.nodeType === 3)
      .map((n) => (n.nodeValue ?? '').replace(/\s+/g, ' ')).join('').trim();
    if (own) parts.push(`"${own}"`);
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) walk(child as Element);
    }
    parts.push(`</${node.tagName.toLowerCase()}>`);
  };
  walk(el);
  return parts.join('');
};

const parse = (html: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};

const firstDiffContext = (a: string, b: string): string => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return `…${a.slice(Math.max(0, i - 60), i + 60)}\n…${b.slice(Math.max(0, i - 60), i + 60)}`;
  }
  return '';
};

// ---------------- DOM 契约（SSOT L1258） ----------------

test('Indicator DOM 逐字等于 SSOT L1258（running：.show + morphMount 的初始菱形 svg）', () => {
  const html = renderToStaticMarkup(<Indicator running label="正在思考…" seconds={0} />);
  const got = serialize(parse(html));
  const want = serialize(parse(SSOT_INDICATOR_HTML));
  expect(got, `Indicator DOM 与 SSOT 手抄不等：\n${firstDiffContext(got, want)}`).toBe(want);
});

test('静息（缺省）：无 .show——切片 .indicator{display:none} 生效；组件零内联 animation/display（零样式规则）', () => {
  const html = renderToStaticMarkup(<Indicator seconds={0} />);
  expect(html.includes('indicator show')).toBe(false);
  expect(html.includes('animation')).toBe(false);
  expect(html.includes('display')).toBe(false);
});

test('label 缺省 = 正在思考…（SSOT L2480 的 label||正在思考…）', () => {
  const html = renderToStaticMarkup(<Indicator running seconds={0} />);
  expect(parse(html).querySelector('#indText')!.textContent).toBe('正在思考…');
});

// ---------------- 计时（SSOT L2481–2482） ----------------

test('计时每秒 +1，格式逐字等于 SSOT L2482（59s → 1m 0s → 2m 1s）', () => {
  vi.useFakeTimers();
  try {
    render(<Indicator running />);
    expect(document.getElementById('indTime')!.textContent).toBe('0s');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(document.getElementById('indTime')!.textContent).toBe('1s');
    act(() => { vi.advanceTimersByTime(58000); });
    expect(document.getElementById('indTime')!.textContent).toBe('59s');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(document.getElementById('indTime')!.textContent).toBe('1m 0s');
    act(() => { vi.advanceTimersByTime(61000); });
    expect(document.getElementById('indTime')!.textContent).toBe('2m 1s');
  } finally {
    vi.useRealTimers();
  }
});

test('静息或受控 seconds 都不开表（固定装置钉帧：显示随 prop 走）', () => {
  vi.useFakeTimers();
  try {
    const h = render(<Indicator running seconds={7} />);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.getElementById('indTime')!.textContent, '受控 seconds 不自走').toBe('7s');
    h.unmount();
    render(<Indicator seconds={0} />);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.getElementById('indTime')!.textContent, '静息不开表').toBe('0s');
  } finally {
    vi.useRealTimers();
  }
});

// ---------------- 停止（SSOT L2485） ----------------

test('#indStop 点击 → onStop 恰一次（snack 归接线层——组件不发 snack）', () => {
  const onStop = vi.fn();
  render(<Indicator running onStop={onStop} />);
  fireEvent.click(document.getElementById('indStop')!);
  expect(onStop.mock.calls.length).toBe(1);
});

// ---------------- Esc ⑥ 两路径（keyboard.ts 的登记改动） ----------------

const noop = () => {};
let uninstall: (() => void) | null = null;
const pressEsc = () => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
};

test('Esc ⑥（无 onIndicatorStop）：维持第 3 期的摘类行为——keyboard.test 既有用例同款保持全绿', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"><div id="indicator" class="indicator show"></div></div>';
  uninstall = installKeyboard({ onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop, onDialogClose: noop, onPaletteClose: noop, onScrLoginEsc: noop });
  pressEsc();
  expect(document.getElementById('indicator')!.classList.contains('show')).toBe(false);
});

test('Esc ⑥（有 onIndicatorStop）：走回调、不摘类——类由状态持有层落（摘类会失配复活）', () => {
  document.body.innerHTML = '<div id="canvas" data-level="0"><div id="indicator" class="indicator show"></div></div>';
  const onIndicatorStop = vi.fn();
  uninstall = installKeyboard({ onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop, onDialogClose: noop, onPaletteClose: noop, onScrLoginEsc: noop, onIndicatorStop });
  pressEsc();
  expect(onIndicatorStop.mock.calls.length).toBe(1);
  expect(document.getElementById('indicator')!.classList.contains('show'), '键盘不摘类').toBe(true);
});

// ---------------- morph 循环（SSOT L1870–1877；morph.test.ts 的断言族） ----------------

// 与 SSOT L1872 逐字同式的缓动（测试内自证公式，组件用它、morphPath 用移植版）
const easeAt = (ts: number, t0: number) => {
  const prog = ((ts - t0) % 460) / 460;
  return prog < 0.5 ? 2 * prog * prog : 1 - Math.pow(-2 * prog + 2, 2) / 2;
};

test('morph 循环逐帧同族：同一相位产出移植 morphPath 的同一串；prog≥0.97 换下一对形状', () => {
  vi.spyOn(performance, 'now').mockReturnValue(1000);
  let frame: ((ts: number) => void) | null = null;
  vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => { frame = cb; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  render(<Indicator running />);
  const path = () => document.querySelector('#indicator .morph-ind path')! as SVGPathElement;
  // 首帧未跑 = morphMount（L1879–1883）的静态菱形
  expect(path().getAttribute('d')).toBe('M12 2.6 21.4 12 12 21.4 2.6 12Z');
  act(() => frame?.(1000));
  expect(path().getAttribute('d'), 't=0').toBe(morphPath(SHAPE_POINTS[SEQ[0]], SHAPE_POINTS[SEQ[1]], easeAt(1000, 1000)));
  act(() => frame?.(1115));
  expect(path().getAttribute('d'), 't=¼ 周期').toBe(morphPath(SHAPE_POINTS[SEQ[0]], SHAPE_POINTS[SEQ[1]], easeAt(1115, 1000)));
  act(() => frame?.(1230));
  expect(path().getAttribute('d'), 't=½ 周期').toBe(morphPath(SHAPE_POINTS[SEQ[0]], SHAPE_POINTS[SEQ[1]], easeAt(1230, 1000)));
  act(() => frame?.(1345));
  expect(path().getAttribute('d'), 't=¾ 周期').toBe(morphPath(SHAPE_POINTS[SEQ[0]], SHAPE_POINTS[SEQ[1]], easeAt(1345, 1000)));
  // prog≈0.9826 ≥0.97：idx 步进，下一帧换 softburst→cookie9
  act(() => frame?.(1452));
  act(() => frame?.(1460));
  expect(path().getAttribute('d'), '换形后的第一帧').toBe(morphPath(SHAPE_POINTS[SEQ[1]], SHAPE_POINTS[SEQ[2]], easeAt(1460, 1000)));
});

test('morph=false 或静息：不装循环（固定装置对账态钉在 morphMount 的静态菱形）', () => {
  let scheduled = 0;
  vi.stubGlobal('requestAnimationFrame', () => { scheduled += 1; return 1; });
  render(<Indicator running seconds={0} morph={false} />);
  expect(scheduled).toBe(0);
  cleanup();
  document.body.innerHTML = '';
  render(<Indicator seconds={0} />);
  expect(scheduled).toBe(0);
});

// ---------------- reduced-motion（s18 切片） ----------------

test('reduced-motion：s18 切片的 0.01ms 规则在位且被引入（组件依赖切片、零内联 animation）', () => {
  const s18 = readFileSync(join(process.cwd(), 'src/m3x/generated/s18-reduced-motion.css'), 'utf8');
  expect(s18.includes('@media (prefers-reduced-motion:reduce)'), 's18 的 reduce 块在位').toBeTruthy();
  expect(s18.includes('animation-duration:.01ms!important'), '动画时长 0.01ms 规则在位').toBeTruthy();
  const index = readFileSync(join(process.cwd(), 'src/m3x/generated/index.css'), 'utf8');
  expect(index.includes('s18-reduced-motion.css'), 's18 被切片入口引入').toBeTruthy();
});
