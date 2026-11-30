// src/m3x/tools/terminal/xtermTheme.ts —— xterm 主题从 spring/.tmbody 令牌派生（X1-412 第 6 期任务 1，
// Review Focus 1）。SSOT design-X1-refine-412.html 只画了 .tmbody 容器令牌（L479：surf-low 底、
// outline-var 边、font-mono 12.5px/1.7），没有画 ANSI 16 色与语义高亮的完整色板——因此这里的派生是
// **手写映射表 + 对账锚点**（计划原文），不许「从截图取色」。
//
// 对账锚点（映射表必须逐值相等的容器令牌，SSOT L479 ↔ generated/s01-tokens-base.css :root spring）：
//   .tmbody{ background:var(--surf-low);  border:1px solid var(--outline-var);
//            font-family:var(--font-mono); font-size:12.5px; line-height:1.7 }
//   → background = --surf-low = #f4f9ef（spring）；前景/光标 = --on-surface = #20351f。
//
// ANSI 16 色 → spring 令牌族近义映射（计划原文「红→--error、绿→--tertiary、蓝→--secondary、
// 黄/品/青→--a1/--a2/--a4 族，中性梯→surface 梯」）：spring 每族只有一个值，没有「亮」档，所以
// bright* 取同族同值（粗体增亮由 xterm 渲染承担）；白系取 outline/outline-var（中性梯）。
import type { ITheme } from '@xterm/xterm';

/** 派生表吃进来的 spring 令牌槽位（值 = 十六进制色）。 */
export type XtermTokens = {
  /** .tmbody 底色（对账锚点 L479）。 */
  surfLow: string;
  /** 前景 / 光标。 */
  onSurface: string;
  /** selection 的基色（primary @ 12%）。 */
  primary: string;
  secondary: string;
  tertiary: string;
  error: string;
  a1: string;
  a2: string;
  a4: string;
  /** 中性梯：white 近义 / brightBlack 近义 / brightWhite 近义 / black 近义。 */
  outline: string;
  outlineVar: string;
  onSurfaceVar: string;
  inverse: string;
};

// SSOT L18–26（:root spring，generated/s01-tokens-base.css 同源）逐值对照。
export const SPRING_XTERM_TOKENS: XtermTokens = {
  surfLow: '#f4f9ef',   // --surf-low
  onSurface: '#20351f', // --on-surface
  primary: '#2e7d43',   // --primary
  secondary: '#e0703a', // --secondary
  tertiary: '#7aa03a',  // --tertiary
  error: '#b3261e',     // --error
  a1: '#2e7d43',        // --a1
  a2: '#1fb5e0',        // --a2
  a4: '#8d78e8',        // --a4
  outline: '#8fa088',   // --outline
  outlineVar: '#ccdac0', // --outline-var
  onSurfaceVar: '#3e4d37', // --on-surface-var
  inverse: '#2f3d2b',   // --inverse
};

// 暗档（旧壳 dark 分支）：m3x 没有暗色主题，暗档取 spring 令牌族的暗侧近义——底/前景换
// --inverse/--on-inverse 对，彩族取各自的 -cont 亮值（a2/a4 原值在暗底上本就达标），
// 中性梯反向（black→--on-surface、白系→outline-var/surf-low）。每个值仍是 spring 令牌，无自造色。
export const SPRING_DARK_XTERM_TOKENS: XtermTokens = {
  surfLow: '#2f3d2b',   // --inverse（spring 最深中性）
  onSurface: '#eef5e8', // --on-inverse
  primary: '#a7e79c',   // --prim-cont
  secondary: '#fadfd0', // --sec-cont
  tertiary: '#e2efc0',  // --tert-cont
  error: '#fbdbcf',     // --err-cont
  a1: '#a7e79c',        // --prim-cont（spring --a1 与 --primary 同值，暗档同取 -cont）
  a2: '#1fb5e0',        // --a2（原值）
  a4: '#8d78e8',        // --a4（原值）
  outline: '#ccdac0',   // --outline-var（暗档下 white 的近义取亮档）
  outlineVar: '#f4f9ef', // --surf-low（暗档下 brightWhite 的近义取亮端）
  onSurfaceVar: '#dfead2', // --surf-high（暗档下 brightBlack 的近义取亮档）
  inverse: '#20351f',   // --on-surface（暗档下 black 的近义取最深前景）
};

const hexToRgbChannels = (hex: string): readonly [number, number, number] => {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
};

/** primary @ 12% 的选区色（SSOT 未画 selection，按计划的 primary@12% 语义表达成 rgba）。 */
export const selectionOf = (primary: string): string => {
  const [r, g, b] = hexToRgbChannels(primary);
  return `rgba(${r}, ${g}, ${b}, 0.12)`;
};

/**
 * 手写映射表：spring 令牌 → xterm ITheme。容器令牌逐值相等的锚点见文件头注释；
 * cursorAccent 取底色（块光标内的文字色）——旧两套常量的配对语义是 cursor=前景、
 * cursorAccent=背景，计划行「cursor/cursorAccent=on-surface」按该配对语义落在
 * cursor=on-surface、cursorAccent=surf-low 上（登记在任务报告）。
 */
export function deriveXtermTheme(tokens: XtermTokens): ITheme {
  return {
    background: tokens.surfLow,
    foreground: tokens.onSurface,
    cursor: tokens.onSurface,
    cursorAccent: tokens.surfLow,
    selectionBackground: selectionOf(tokens.primary),
    // 中性梯 → surface 梯
    black: tokens.inverse,
    brightBlack: tokens.onSurfaceVar,
    white: tokens.outline,
    brightWhite: tokens.outlineVar,
    // 彩族近义映射（红→error、绿→tertiary、蓝→secondary、黄/品/青→a1/a4/a2）
    red: tokens.error,
    brightRed: tokens.error,
    green: tokens.tertiary,
    brightGreen: tokens.tertiary,
    yellow: tokens.a1,
    brightYellow: tokens.a1,
    blue: tokens.secondary,
    brightBlue: tokens.secondary,
    magenta: tokens.a4,
    brightMagenta: tokens.a4,
    cyan: tokens.a2,
    brightCyan: tokens.a2,
  };
}
