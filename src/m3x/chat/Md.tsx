// src/m3x/chat/Md.tsx —— m3x 转录的 Markdown 渲染（任务 5.1/5.2）。
// SSOT DOM 的 React 移植（Architecture 段）：块级元素走浏览器原生标签（p / code / pre / ol / ul…），
// 样式全部来自切片 s06-chat.css 的 .md 规则——组件零样式规则。旧壳 Markdown.tsx 的 Tailwind
// 组件映射继续服务旧壳，不被这里复用（也不 import——它的 katex / mermaid 旧壳图会拖重每个
// 固定装置状态的模块加载）；管线复用的是同一套底层事实源：
//   · normalizeInlineCodeFences（utils/chatFormatting，逻辑层原样）；
//   · 任务 1 的 SSOT 派生语法主题（同一 buildSyntaxTheme + 同一 cc-syntax-theme 注入元素 id，
//     先到先得、重复求值安全——markdownSyntaxThemeInjection 的机制断言同款守卫）；
//   · SyntaxHighlighter（shared 的 PrismLight 封装）。
import { useMemo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { normalizeInlineCodeFences } from '@/modules/chat/utils/chatFormatting'
import { SSOT_SYNTAX_SHEETS, buildSyntaxTheme } from '@/modules/chat/utils/syntaxHighlightTheme'
import { SyntaxHighlighter } from '@/shared/syntaxHighlighter'

// 与旧壳 Markdown.tsx 同构的主题单例 + 注入（同一 id，先到先得）。模块作用域守卫同款。
const syntaxTheme = buildSyntaxTheme(SSOT_SYNTAX_SHEETS.light, SSOT_SYNTAX_SHEETS.dark)
if (!document.getElementById('cc-syntax-theme')) {
  const styleElement = document.createElement('style');
  styleElement.id = 'cc-syntax-theme';
  styleElement.textContent = syntaxTheme.css;
  document.head.appendChild(styleElement);
}

type MdProps = {
  children: string
  className?: string
}

// 行内 code 走浏览器默认标签（切片 .md code 给样式）；围栏块经 SyntaxHighlighter 按任务 1 的
// SSOT 主题高亮。外层 pre 摘掉（SyntaxHighlighter 自带 <pre>，双层嵌套会让切片的 .md pre
// 套在 highlighter 外面）。
const mdComponents: Components = {
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const match = /language-(\w+)/.exec(className ?? '')
    if (!match) return <code>{children}</code>
    const raw = (Array.isArray(children) ? children.join('') : String(children ?? '')).replace(/\n$/, '')
    return (
      <SyntaxHighlighter
        language={match[1]}
        style={syntaxTheme.style}
        customStyle={{
          margin: 0,
          background: 'transparent',
        }}
        codeTagProps={{
          style: {
            fontFamily: 'var(--font-mono)',
            background: 'transparent',
          },
        }}
      >
        {raw}
      </SyntaxHighlighter>
    )
  },
}

/** 转录行（MsgAi）与后续 chat 面的 markdown 正文渲染：`<div class="md">` + 原生标签 DOM。 */
export function Md({ children, className }: MdProps) {
  const content = useMemo(() => normalizeInlineCodeFences(String(children ?? '')), [children])
  const remarkPlugins = useMemo(() => [remarkGfm], [])
  return (
    <div className={className ?? 'md'}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={mdComponents}>
        {content}
      </ReactMarkdown>
    </div>
  )
}
