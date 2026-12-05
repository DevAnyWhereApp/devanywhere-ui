import assert from 'node:assert/strict';

import { test } from 'vitest';

import {
  SSOT_SYNTAX_SHEETS,
  buildSyntaxTheme,
} from '@/modules/chat/utils/syntaxHighlightTheme';
import type { PrismStyleSheet } from '@/modules/chat/utils/syntaxHighlightTheme';

/**
 * The variable theme must be a lossless re-encoding of the two SSOT-derived
 * theme sheets: resolving its variables with the `:root` block has to reproduce
 * the light sheet exactly, and with the `.dark` block the dark sheet exactly.
 * (任务 5.1 起两套输入表从 SSOT 代码令牌派生——令牌引用打头、prism 值兜底；映射表与
 * 注入内容的专项断言在 src/m3x/tests/chatSyntaxTheme.test.ts。)
 */

const parseDeclarations = (css: string, blockSelector: string): Map<string, string> => {
  const block = new RegExp(`${blockSelector}\\{([^}]*)\\}`).exec(css);
  assert.ok(block, `expected a ${blockSelector} block`);

  const declarations = new Map<string, string>();
  for (const declaration of block[1].split(';')) {
    if (!declaration.trim()) {
      continue;
    }
    const separator = declaration.indexOf(':');
    declarations.set(declaration.slice(0, separator).trim(), declaration.slice(separator + 1));
  }
  return declarations;
};

const resolve = (
  style: PrismStyleSheet,
  variables: Map<string, string>,
): PrismStyleSheet => {
  const resolved: PrismStyleSheet = {};

  for (const [selector, rule] of Object.entries(style)) {
    const resolvedRule: Record<string, string> = {};
    for (const [property, value] of Object.entries(rule)) {
      const variableMatch = /^var\((--[\w-]+)\)$/.exec(value);
      if (!variableMatch) {
        resolvedRule[property] = value;
        continue;
      }
      const variableValue = variables.get(variableMatch[1]);
      // An undefined variable makes the declaration invalid, i.e. unset.
      if (variableValue !== undefined) {
        resolvedRule[property] = variableValue;
      }
    }
    resolved[selector] = resolvedRule;
  }

  return resolved;
};

const theme = buildSyntaxTheme(SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark);

test('the light variables reproduce the SSOT-derived light sheet exactly', () => {
  const resolved = resolve(theme.style, parseDeclarations(theme.css, ':root'));
  assert.deepEqual(resolved, SSOT_SYNTAX_SHEETS.light);
});

test('the dark variables reproduce the SSOT-derived dark sheet exactly', () => {
  const resolved = resolve(theme.style, parseDeclarations(theme.css, '\\.dark'));
  assert.deepEqual(resolved, SSOT_SYNTAX_SHEETS.dark);
});

test('no theme-dependent value is left as a literal colour', () => {
  // Any literal that differs between the themes would need the style prop to be
  // swapped again, which is what re-tokenized every block on a theme toggle.
  for (const [selector, rule] of Object.entries(theme.style)) {
    for (const [property, value] of Object.entries(rule)) {
      const lightValue = SSOT_SYNTAX_SHEETS.light[selector]?.[property];
      const darkValue = SSOT_SYNTAX_SHEETS.dark[selector]?.[property];
      if (lightValue === darkValue) {
        continue;
      }
      assert.match(
        value,
        /^var\(--cc-syntax-\d+\)$/,
        `${selector}.${property} differs between themes but is not a variable`,
      );
    }
  }
});

test('properties shared by both themes stay literal instead of becoming variables', () => {
  // fontFamily is the same in both themes and must not cost a variable.
  const codeRule = theme.style['code[class*="language-"]'];
  assert.ok(codeRule.fontFamily);
  assert.ok(
    !codeRule.fontFamily.startsWith('var(--cc-syntax-'),
    'identical values must not be turned into variables',
  );
});

test('theme-dependent colours are emitted as variables', () => {
  const preRule = theme.style['pre[class*="language-"]'];
  assert.match(preRule.background, /^var\(--cc-syntax-\d+\)$/);
});

test('every chat code colour reads an SSOT token reference (prism value only as fallback)', () => {
  // 任务 5.1：令牌引用打头——m3x 作用域由 SSOT 令牌给色，prism 兜底只在旧壳生效。
  for (const sheet of [SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark]) {
    for (const rule of Object.values(sheet)) {
      if (rule.color !== undefined) {
        assert.match(rule.color, /^var\(--(secondary|tertiary|on-surface-var|on-surface|font-mono)\b/);
      }
      if (rule.background !== undefined) {
        assert.match(rule.background, /^var\(--(surf-cont|surf-high|font-mono)\b/);
      }
    }
  }
});
