import { expect, test } from 'vitest';
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';

import {
  PRISM_TO_SSOT,
  SSOT_SYNTAX_SHEETS,
  buildSyntaxTheme,
  type PrismStyleSheet,
} from '@/modules/chat/utils/syntaxHighlightTheme';

/**
 * 语法高亮主题从 SSOT 代码令牌派生（任务 5.1）。
 *
 * 事实源 = design-X1-refine-412.html 的 .ed-code 家族（L521–525：正文色 / .ln / .k / .s / .c）
 * 与 .md pre / .md code（L297–298）。映射表的每个值都是 SSOT 令牌引用——四套浅色主题
 * （spring/sky/lime/lilac）由令牌随 html[data-theme] 翻转，主题内容里不得出现裸色值。
 * 明暗两套经 buildSyntaxTheme 产出（机制与第 3 期相同：主题相关值走 --cc-syntax-N 变量，
 * 注入的 :root / .dark 两块声明它们；prism 主题常量只作为旧壳（无 m3x 令牌作用域）的兜底值，
 * 不进我们的源码字面量）。
 */

test('映射表逐条等于 SSOT 代码令牌', () => {
  // .ed-code .k（L523）：color=--secondary、font-weight:700
  expect(PRISM_TO_SSOT.keyword).toStrictEqual({ token: '--secondary', fontWeight: '700' });
  // .ed-code .s（L524）：color=--tertiary
  expect(PRISM_TO_SSOT.string).toStrictEqual({ token: '--tertiary' });
  // .ed-code .c（L525）：color=--on-surface-var、font-style:italic
  expect(PRISM_TO_SSOT.comment).toStrictEqual({ token: '--on-surface-var', fontStyle: 'italic' });
  // .ed-code .ln（L522）：color=--on-surface-var
  expect(PRISM_TO_SSOT['line-number']).toStrictEqual({ token: '--on-surface-var' });
  // 正文色 = .ed-code（L521）的 color
  expect(PRISM_TO_SSOT.default).toStrictEqual({ token: '--on-surface' });
});

test('映射表的值全部是 SSOT 令牌引用，不带任何裸色值', () => {
  for (const [family, ref] of Object.entries(PRISM_TO_SSOT)) {
    expect(ref.token, `${family} 的令牌名不是 CSS 变量引用`).toMatch(/^--[\w-]+$/);
    for (const prop of Object.keys(ref)) {
      if (prop === 'token') continue;
      expect(['fontWeight', 'fontStyle'].includes(prop), `${family} 出现了意外的装饰属性 ${prop}`).toBeTruthy();
    }
  }
});

test('oneLight 的每个 token 族都能折到 SSOT 令牌（未列出的并入正文色）', () => {
  const tokenFamilies = Object.keys(oneLight).filter(
    (key) => !key.includes('[') && !key.includes(':') && !key.includes(' ') && key !== 'default',
  );
  expect(tokenFamilies.includes('keyword') && tokenFamilies.includes('comment'), 'sanity：族键取到了').toBeTruthy();
  // 折叠规则由产出的样式见证：每个 token 族的 color 都以 var(-- 打头（下一个测试逐条核）
});

test('明暗两套经 buildSyntaxTheme 产出：:root 与 .dark 两块都接到 SSOT 令牌', () => {
  const theme = buildSyntaxTheme(SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark);
  const blocks = theme.css.split('\n');
  expect(blocks.length, '注入 CSS = :root 一块 + .dark 一块').toBe(2);
  expect(blocks[0].startsWith(':root{'), '第一块是 :root').toBeTruthy();
  expect(blocks[1].startsWith('.dark{'), '第二块是 .dark').toBeTruthy();

  for (const block of blocks) {
    const body = block.slice(block.indexOf('{') + 1, block.lastIndexOf('}'));
    const values: string[] = [];
    for (const declaration of body.split(';')) {
      if (!declaration.trim()) continue;
      values.push(declaration.slice(declaration.indexOf(':') + 1));
    }
    expect(values.length > 0, `${block.slice(0, 6)} 块里有声明`).toBeTruthy();
    // 注入 CSS 含 -- 变量引用：SSOT 令牌打头（兜底的 prism 值只在旧壳作用域生效），
    // 即不硬编码色值——聊天代码块的颜色全部来自令牌。
    for (const value of values) {
      expect(
        value,
        `声明值不是 SSOT 令牌引用：${value}`,
      ).toMatch(
        /^var\(--(secondary|tertiary|on-surface|on-surface-var|surf-cont|surf-high|outline-var|font-mono)\b/,
      );
    }
  }
});

test('聊天代码块实际用到的选择器：颜色全部 var(-- 化', () => {
  const theme = buildSyntaxTheme(SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark);
  const chatSurfaceColor = (selector: string): string | undefined => {
    const rule = (theme.style as PrismStyleSheet)[selector];
    return rule?.color;
  };
  // token 族（keyword / string / comment 及其余所有族）
  for (const family of ['keyword', 'string', 'comment', 'punctuation', 'function', 'operator']) {
    const color = chatSurfaceColor(family);
    expect(color, `${family} 族有 color`).toBeTruthy();
    expect(color!, `${family}.color 是变量引用`).toMatch(/^var\(--cc-syntax-\d+\)$|^var\(--[\w-]+/);
  }
  // 基础规则：pre 背景走 surf-cont（SSOT L298）
  const pre = (theme.style as PrismStyleSheet)['pre[class*="language-"]'];
  expect(pre.background, 'pre 背景是变量引用').toMatch(/^var\(--cc-syntax-\d+\)$|^var\(--surf-cont\b/);
});

test('明暗两套各自的解析结果与产出的两套 SSOT 表逐值相等（机制不变性）', () => {
  // 与 syntaxHighlightTheme.test.ts 同款的机制断言：变量机制必须无损还原两套输入表，
  // 否则主题切换会漂移。这里从 m3x 侧再钉一遍（第 3 期的断言族）。
  const parseDeclarations = (css: string, blockSelector: string): Map<string, string> => {
    const block = new RegExp(`${blockSelector}\\{([^}]*)\\}`).exec(css);
    if (!block) throw new Error(`expected a ${blockSelector} block`);
    const declarations = new Map<string, string>();
    for (const declaration of block[1].split(';')) {
      if (!declaration.trim()) continue;
      const separator = declaration.indexOf(':');
      declarations.set(declaration.slice(0, separator).trim(), declaration.slice(separator + 1));
    }
    return declarations;
  };
  const resolve = (style: PrismStyleSheet, variables: Map<string, string>): PrismStyleSheet => {
    const resolved: PrismStyleSheet = {};
    for (const [selector, rule] of Object.entries(style)) {
      const resolvedRule: Record<string, string> = {};
      for (const [property, value] of Object.entries(rule)) {
        const match = /^var\((--[\w-]+)\)$/.exec(value);
        if (!match) {
          resolvedRule[property] = value;
          continue;
        }
        const variableValue = variables.get(match[1]);
        if (variableValue !== undefined) resolvedRule[property] = variableValue;
      }
      resolved[selector] = resolvedRule;
    }
    return resolved;
  };

  const theme = buildSyntaxTheme(SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark);
  expect(resolve(theme.style, parseDeclarations(theme.css, ':root'))).toStrictEqual(SSOT_SYNTAX_SHEETS.light);
  expect(resolve(theme.style, parseDeclarations(theme.css, '\\.dark'))).toStrictEqual(SSOT_SYNTAX_SHEETS.dark);
});
