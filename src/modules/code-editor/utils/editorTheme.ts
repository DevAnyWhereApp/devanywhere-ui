// src/modules/code-editor/utils/editorTheme.ts —— CodeMirror 主题从 .ed-code 令牌派生（X1-412
// 第 6 期任务 3，Review Focus 1）。SSOT design-X1-refine-412.html 只画了 .ed-code 的容器令牌
// 与四个语义令牌，没有画完整的语言高亮色板——因此这里的派生是**手写映射表 + 对账锚点**
// （计划原文），不许「从截图取色」。
//
// 对账锚点（映射表必须逐值相等的令牌，SSOT L521–525 ↔ generated/s08-files.css 同源）：
//   .ed-code{ flex:1; overflow:auto; padding:12px 14px 24px; font-family:var(--font-mono);
//             font-size:12px; line-height:1.75; white-space:pre; color:var(--on-surface) }  ← L521 容器令牌
//   .ed-code .ln{ color:var(--on-surface-var); ... }            ← L522 行号 → lineNumber
//   .ed-code .k{ color:var(--secondary); font-weight:700 }      ← L523 关键字 → keyword
//   .ed-code .s{ color:var(--tertiary) }                        ← L524 字符串 → string
//   .ed-code .c{ color:var(--on-surface-var); font-style:italic } ← L525 注释 → comment
//
// 令牌值取 CSS var() 引用而非十六进制常量：CodeMirror 产出的是 DOM/CSS，var() 随
// <html data-theme> 的四套主题（spring/sky/lime/lilac）自动跟随；xterm 画到 canvas 才需要
// 十六进制常量表（tools/terminal/xtermTheme.ts 同一张映射表的不同形态）。
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { syntaxHighlighting } from '@codemirror/language';
// CodeMirror 家族的直接引用（@codemirror/view / @codemirror/language 同为既有的提升直引先例，
// 见 modules/code-editor/utils/editorExtensions.ts）；classHighlighter 给语法令牌挂上
// cm-keyword / cm-string / cm-comment 稳定类名（不带颜色），颜色由本映射表的 EditorView.theme
// 提供——basicSetup 里的 defaultHighlightStyle 带 fallback:true，有其它高亮器在场时自动让位。
import { classHighlighter } from '@lezer/highlight';

/** 派生表吃进来的令牌槽位（值 = 十六进制色或 CSS var() 引用，本文件只用 var()）。 */
export type CodeMirrorTokens = {
  /** keyword（对账锚点 L523：.ed-code .k）。 */
  secondary: string;
  /** string（对账锚点 L524：.ed-code .s）。 */
  tertiary: string;
  /** comment 与行号（对账锚点 L522/L525：.ed-code .ln/.c）。 */
  onSurfaceVar: string;
  /** 正文前景（对账锚点 L521 容器令牌的 color）。 */
  onSurface: string;
  /** 正文等宽字体（对账锚点 L521 容器令牌的 font-family）。 */
  fontMono: string;
};

/** 产品表：令牌槽位全部走 CSS 变量（四主题跟随，无需 JS 侧感知主题）。 */
export const CSS_CODE_TOKENS: CodeMirrorTokens = {
  secondary: 'var(--secondary)',
  tertiary: 'var(--tertiary)',
  onSurfaceVar: 'var(--on-surface-var)',
  onSurface: 'var(--on-surface)',
  fontMono: 'var(--font-mono)',
};

/**
 * 手写映射表：.ed-code 令牌 → CodeMirror 主题 spec。容器令牌逐值相等的锚点见文件头注释；
 * 单独导出纯 spec 供测试逐项钉住（xtermTheme 的 deriveXtermTheme 可直接断言同款口径）。
 */
export function codeMirrorThemeSpec(tokens: CodeMirrorTokens): Record<string, Record<string, string>> {
  return {
    // L521 容器令牌：mono 12px/1.75 + on-surface 前景
    '&': { color: tokens.onSurface, fontFamily: tokens.fontMono, fontSize: '12px', lineHeight: '1.75' },
    // L522 .ln：行号弱化
    '.cm-lineNumbers .cm-gutterElement': { color: tokens.onSurfaceVar },
    // L523 .k：keyword → secondary 粗体
    '.cm-keyword': { color: tokens.secondary, fontWeight: '700' },
    // L524 .s：string → tertiary
    '.cm-string': { color: tokens.tertiary },
    // L525 .c：comment → on-surface-var 斜体
    '.cm-comment': { color: tokens.onSurfaceVar, fontStyle: 'italic' },
  };
}

/**
 * 手写映射表 → CodeMirror Extension：容器/语义类样式（EditorView.theme）+ 稳定类名高亮器
 * （classHighlighter）。浅色表（m3x 四主题全浅色，DEC-03 无暗色）。
 */
export function deriveCodeMirrorTheme(tokens: CodeMirrorTokens): Extension {
  return [
    EditorView.theme(codeMirrorThemeSpec(tokens), { dark: false }),
    syntaxHighlighting(classHighlighter),
  ];
}
