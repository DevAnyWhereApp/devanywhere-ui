/**
 * Builds one Prism style object whose theme-dependent values are CSS variables.
 *
 * `react-syntax-highlighter` re-tokenizes a block whenever its `style` prop
 * changes, so switching between the light and dark theme objects re-highlighted
 * every mounted code block at once. Emitting a single style object that reads
 * `var(--cc-syntax-N)` makes the prop constant, so the theme toggle becomes a
 * CSS variable flip and memo(Markdown) keeps the tokenization.
 *
 * 任务 5.1 起，主题内容从 SSOT 代码令牌派生（design-X1-refine-412.html 的 .ed-code 家族
 * L521–525 与 .md pre / .md code L297–298）：映射表 PRISM_TO_SSOT 把每个 Prism token 族
 * 折到 SSOT 令牌（--secondary / --tertiary / --on-surface-var / --on-surface 等）。两套输入表
 * 里每个主题相关的值都写成 `var(--ssot-令牌, <prism 原值兜底>)`——m3x 作用域由令牌给色
 * （四套浅色主题随 html[data-theme] 翻转），旧壳（没有 m3x 令牌的作用域）落到 prism 兜底值；
 * 两者不等，buildSyntaxTheme 的既有机制照旧把它们变成 --cc-syntax-N 变量，注入的
 * `:root` / `.dark` 两块声明它们（Markdown.tsx 的 cc-syntax-theme 注入机制一字不改）。
 */

import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';


export type PrismStyleSheet = Record<string, Record<string, string>>;

const VARIABLE_PREFIX = '--cc-syntax';

export type SyntaxTheme = {
  /** Style object handed to SyntaxHighlighter. Stable across theme changes. */
  style: PrismStyleSheet;
  /** `:root` / `.dark` declarations backing every variable in `style`. */
  css: string;
};

/** SSOT 代码令牌：Prism token 族 → 令牌变量名 + 令牌自带的字重 / 字形装饰。 */
export type SsotTokenRef = {
  /** SSOT 令牌变量名（不含 var() 包装）。 */
  token: string;
  fontWeight?: string;
  fontStyle?: string;
};

/**
 * Prism token → SSOT 代码令牌的映射表（design-X1-refine-412.html .ed-code 家族 L521–525）。
 *
 * SSOT 的代码色板只有四个令牌角色：keyword（.k）、string（.s）、comment（.c）、行号（.ln），
 * 外加 .ed-code 本体的正文色。Prism 的其余族按语义折进这五个角色：keyword 家族（atrule、
 * important）→ .k；string 家族（char、attr-value、regex、url）→ .s；comment 家族（prolog、
 * doctype、cdata）→ .c；其余（punctuation、operator、function、tag、…）→ 正文色。
 */
export const PRISM_TO_SSOT: Readonly<Record<string, SsotTokenRef>> = {
  keyword: { token: '--secondary', fontWeight: '700' },
  atrule: { token: '--secondary', fontWeight: '700' },
  important: { token: '--secondary', fontWeight: '700' },
  string: { token: '--tertiary' },
  char: { token: '--tertiary' },
  'attr-value': { token: '--tertiary' },
  regex: { token: '--tertiary' },
  url: { token: '--tertiary' },
  comment: { token: '--on-surface-var', fontStyle: 'italic' },
  prolog: { token: '--on-surface-var', fontStyle: 'italic' },
  doctype: { token: '--on-surface-var', fontStyle: 'italic' },
  cdata: { token: '--on-surface-var', fontStyle: 'italic' },
  'line-number': { token: '--on-surface-var' },
  default: { token: '--on-surface' },
};

/** 组合选择器（'.language-css .token.string'）按其中最后出现的 token 族折叠。 */
const ssotRefFor = (selector: string): SsotTokenRef => {
  if (selector in PRISM_TO_SSOT) return PRISM_TO_SSOT[selector];
  const families = [...selector.matchAll(/token\.([\w-]+)/g)].map((match) => match[1]);
  for (let index = families.length - 1; index >= 0; index -= 1) {
    const hit = PRISM_TO_SSOT[families[index]];
    if (hit) return hit;
  }
  return PRISM_TO_SSOT.default;
};

/** 主题相关的属性名：色值走令牌引用，其余属性（字体度量、排版）保持 prism 原值。 */
const COLOR_PROPS = new Set(['color', 'backgroundColor', 'fill', 'stroke']);
/** prism 主题私有的非令牌属性（暗色的文字浮雕），不属于 SSOT 代码令牌色板，不进产出表。 */
const DROP_PROPS = new Set(['textShadow']);

const isTokenRule = (selector: string): boolean =>
  selector === 'default' || PRISM_TO_SSOT[selector] !== undefined || /token\./.test(selector);

/**
 * react-syntax-highlighter 的对象式样式只消费基础规则与 token 族键（转成内联 style）；
 * prism 插件的 CSS 专属键（toolbar / line-highlight / 行号 / 预览器 / 选中高亮 / 伪元素）
 * 在内联渲染里永远不会命中，不进产出表——它们携带的裸色值因此也不会进注入 CSS。
 */
const isInertChrome = (selector: string): boolean =>
  /:(?:before|after|-moz-selection|selection)$|:(?:before|after|selection)\b/.test(selector)
  || /toolbar|line-highlight|line-numbers|command-line|rainbow-braces|prism-previewer|diff-highlight/.test(selector);

/**
 * 从一套 prism 主题出发，把映射表的令牌引用套到每个选择器上。
 * `base` 同时提供非颜色属性（字体度量、排版）与旧壳兜底色值——兜底是 prism 主题常量
 * （依赖导出值），不是我们源码里的色值字面量。
 */
const ssotSheetFrom = (base: PrismStyleSheet): PrismStyleSheet => {
  const sheet: PrismStyleSheet = {};
  for (const [selector, rule] of Object.entries(base)) {
    if (isInertChrome(selector)) continue;
    const ref = ssotRefFor(selector);
    const isBaseLayout = /\[class\*="language-"\]/.test(selector);
    const isToken = isTokenRule(selector);
    const resolved: Record<string, string> = {};
    for (const [property, value] of Object.entries(rule)) {
      if (DROP_PROPS.has(property)) continue;
      if (property === 'fontFamily') {
        // SSOT .md pre / .md code 的 --font-mono（L297–298）；prism 的字体栈作旧壳兜底
        resolved[property] = `var(--font-mono, ${value})`;
      } else if (COLOR_PROPS.has(property)) {
        // 正文色 / 令牌色都从映射表来；基础规则的背景 = SSOT .md pre 的 --surf-cont
        const tokenName = property === 'color' ? ref.token
          : selector.startsWith(':not(pre)') ? '--surf-high'
            : '--surf-cont';
        resolved[property] = `var(${tokenName}, ${value})`;
      } else if (property === 'background' && isBaseLayout) {
        resolved[property] = `var(--surf-cont, ${value})`;
      } else {
        resolved[property] = value;
      }
    }
    // 令牌自带的装饰（.k 的 700 / .c 的 italic）补到 token 规则上
    if (isToken) {
      if (ref.fontWeight && resolved.fontWeight === undefined) resolved.fontWeight = ref.fontWeight;
      if (ref.fontStyle && resolved.fontStyle === undefined) resolved.fontStyle = ref.fontStyle;
    }
    sheet[selector] = resolved;
  }
  return sheet;
};

/**
 * 明暗两套输入表：同一份映射表套在 light / dark 两套 prism 主题上。两套的令牌引用相同、
 * 兜底色值不同——差值正好是既有机 制（buildSyntaxTheme）要变成变量的那部分。
 */
export const SSOT_SYNTAX_SHEETS: Readonly<{ light: PrismStyleSheet; dark: PrismStyleSheet }> = {
  light: ssotSheetFrom(oneLight as PrismStyleSheet),
  dark: ssotSheetFrom(oneDark as PrismStyleSheet),
};

export function buildSyntaxTheme(light: PrismStyleSheet, dark: PrismStyleSheet): SyntaxTheme {
  const style: PrismStyleSheet = {};
  const lightDeclarations: string[] = [];
  const darkDeclarations: string[] = [];
  let variableCount = 0;

  for (const selector of unionKeys(light, dark)) {
    const lightRule = light[selector] ?? {};
    const darkRule = dark[selector] ?? {};
    const merged: Record<string, string> = {};

    for (const property of unionKeys(lightRule, darkRule)) {
      const lightValue = lightRule[property];
      const darkValue = darkRule[property];

      // Identical in both themes: no variable needed.
      if (lightValue === darkValue) {
        merged[property] = lightValue;
        continue;
      }

      const variableName = `${VARIABLE_PREFIX}-${variableCount}`;
      variableCount += 1;
      merged[property] = `var(${variableName})`;

      // A theme that omits the property leaves the variable undefined, which
      // makes the declaration invalid and drops it — the same result as the
      // theme not setting it. Only the light theme omits properties in the pair
      // this app ships, so the dark side is written unconditionally.
      if (lightValue !== undefined) {
        lightDeclarations.push(`${variableName}:${lightValue};`);
      }
      darkDeclarations.push(`${variableName}:${darkValue};`);
    }

    style[selector] = merged;
  }

  return {
    style,
    css: `:root{${lightDeclarations.join('')}}\n.dark{${darkDeclarations.join('')}}`,
  };
}

function unionKeys(left: Record<string, unknown>, right: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(left), ...Object.keys(right)])];
}
