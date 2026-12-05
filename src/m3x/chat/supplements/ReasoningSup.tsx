// src/m3x/chat/supplements/ReasoningSup.tsx —— 补稿 C06 推理（思考）行（批 10b：批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 C06 段，2026-12-04 用户整体批准，已迁入
// sup-01——DOM 契约与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 两个 .sup（稳态 sup-c06-done / 流式 sup-c06-stream）同挂、零内部开合状态：可见性由
// #canvas[data-sup="c06-reasoning(-streaming)"] 的切片规则放出（sup-01 同机制）。
// 逻辑锚点（数据形状，只读，禁改）：src/modules/chat/transcript/Reasoning.tsx +
// MessageComponent.tsx:301-328 —— 双路径：① 独立思考消息（message.isThinking）→ 展开态
// Markdown 推理正文 + 底部 .rs-actions 复制按钮（MessageCopyControl）；② 回答前置伴随思考
// （showThinking && message.reasoning）→ 折叠态（思考了 N 秒）+ white-space:pre-wrap 纯文本
// + 紧接 .md 正式回复；流式态 isStreaming === true → 自动展开 .tc-reason.tc-run.open + 标题
// .shimmer「正在思考…」+ 旋转 i-loader + 正文尾部 .caret，结束后 AUTO_CLOSE_DELAY = 1000ms
// 自动收起并切「思考了 N 秒」（锚点 Thought for N seconds 的中文呈现）。标题秒数经
// 「思考了 N 秒」模板派生（单串模板字面量——批 10a：拆文本节点会带来 W2 亚像素宽差）。
// 图标复用 i-sparkles（疑虑落定：不新画 i-brain，零新增 symbol）。组件零样式。
import type { CSSProperties } from 'react'

import { Md, type MdParagraphs } from '@/m3x/chat/supplements/SubagentSup'

// 「--na:var(--a1)」（草案逐字）在多个 msg-ai 上重复。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

export type ReasoningSupProps = {
  /** 路径 A（独立思考，锚点 message.isThinking）的思考秒数（锚点 Thought for N seconds）。 */
  activeSeconds?: number
  /** 路径 A 的 Markdown 推理正文（rs-body > .md）。 */
  activeBody?: MdParagraphs
  /** 路径 B（回答前置伴随思考，锚点 showThinking && message.reasoning）的思考秒数。 */
  collapsedSeconds?: number
  /** 路径 B 的纯文本推理（rs-body.plain，white-space:pre-wrap——换行逐字）。 */
  plainBody?: string
  /** 路径 B 紧接的正式回复正文（.md）。 */
  answerBody?: MdParagraphs
  /** 流式态（锚点 isStreaming === true）的纯文本推理（rs-body.plain；.caret 由组件挂在文末）。 */
  streamingBody?: string
}

// 草案静态样例（稳态双路径 + 流式态）。
const DEMO_ACTIVE_BODY: MdParagraphs = [
  [
    { text: '先核对两条路径：' }, { code: 'Markdown.tsx' }, { text: ' 在 ' }, { code: 'useEffect' },
    { text: ' 里把 Prism 主题写进 ' }, { code: '#cc-syntax-theme' }, { text: '，若规则里硬编码了十六进制色值，切换 ' },
    { code: 'html[data-theme]' }, { text: ' 时会比 CSS 变量慢一帧。' },
  ],
  [
    { text: '如果高亮规则全部引用 ' }, { code: 'var(--secondary)' }, { text: '、' }, { code: 'var(--tertiary)' },
    { text: ' 与 ' }, { code: 'var(--on-surface-var)' }, { text: '，则随 ' }, { code: '.theming' },
    { text: ' 同步过渡，不会闪屏。' },
  ],
]
const DEMO_PLAIN_BODY = `检查 syntaxHighlightTheme.ts 与 s08-files.css：
1. .ed-code .k 使用 var(--secondary)，.s 使用 var(--tertiary)，.c 使用 var(--on-surface-var)
2. buildSyntaxTheme 改为直接输出 CSS 变量后，无需在主题切换时重写 style 标签。`
const DEMO_ANSWER_BODY: MdParagraphs = [
  [
    { text: '根因是旧版语法主题把具体色值写进了 ' }, { code: '#cc-syntax-theme' },
    { text: '，在主题切换时比 CSS 自定义属性晚一帧刷新。改为全部引用 SSOT 令牌（' },
    { code: '--secondary' }, { text: ' / ' }, { code: '--tertiary' }, { text: ' / ' }, { code: '--on-surface-var' },
    { text: '）后即可消除闪烁。' },
  ],
]
const DEMO_STREAMING_BODY = `对照 s21-x1r412.css 第 177–193 行：
第一行按 order 1–4 依次是附件、Token、斜杠命令、权限模式，由 .gap (order:5, flex:1 1 100%) 强制换行；
第二行左侧是模型选择（order:6, max-width:58%），右侧是发送 splitbtn（order:7, margin-left:auto）……`

/** 补稿 C06 推理（思考）行：稳态双路径 + 流式态两 .sup 同挂（可见性由 #canvas[data-sup] 切片放出）。 */
export function ReasoningSup({
  activeSeconds = 4,
  activeBody = DEMO_ACTIVE_BODY,
  collapsedSeconds = 6,
  plainBody = DEMO_PLAIN_BODY,
  answerBody = DEMO_ANSWER_BODY,
  streamingBody = DEMO_STREAMING_BODY,
}: ReasoningSupProps) {
  return (
    <>
      {/* ===== C06 状态 1：c06-reasoning（稳态：独立思考展开含复制 + 回答前置折叠） ===== */}
      <div className="sup sup-c06-done">
        <div className="msg-user">为什么切换主题时代码块偶尔闪一下旧高亮色？</div>

        {/* 路径 A：独立思考消息（message.isThinking，展开态 + Markdown + 底部复制动作） */}
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="toolcard tc-reason open">
              <button className="tc-head" data-toggle="" aria-expanded="true">
                <span className="tc-ic"><svg className="ic s16"><use href="#i-sparkles" /></svg></span>
                <span><span className="rs-title">{`思考了 ${activeSeconds} 秒`}</span></span>
                <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
              </button>
              <div className="tc-body">
                <div className="rs-body">
                  <Md paragraphs={activeBody} />
                  <div className="rs-actions">
                    <button className="icon-btn small" title="复制 Markdown" aria-label="复制思考内容（Markdown）"><svg className="ic s16"><use href="#i-copy" /></svg></button>
                    <button className="icon-btn small" title="复制纯文本" aria-label="复制思考内容（纯文本）"><svg className="ic s16"><use href="#i-check" /></svg></button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 路径 B：回答前置伴随推理（showThinking && message.reasoning，默认折叠态 + 紧接正文） */}
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="toolcard tc-reason">
              <button className="tc-head" data-toggle="" aria-expanded="false">
                <span className="tc-ic"><svg className="ic s16"><use href="#i-sparkles" /></svg></span>
                <span><span className="rs-title">{`思考了 ${collapsedSeconds} 秒`}</span></span>
                <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
              </button>
              <div className="tc-body">
                <div className="rs-body plain">{plainBody}</div>
              </div>
            </div>
            <Md paragraphs={answerBody} />
            <div className="msg-actions" style={{ opacity: 1 }}>
              <button className="icon-btn small" title="复制 Markdown" aria-label="复制 Markdown"><svg className="ic s16"><use href="#i-copy" /></svg></button>
              <button className="icon-btn small" title="复制纯文本" aria-label="复制纯文本"><svg className="ic s16"><use href="#i-check" /></svg></button>
            </div>
          </div>
        </div>
      </div>

      {/* ===== C06 状态 2：c06-reasoning-streaming（流式思考中：自动展开 + shimmer + caret） ===== */}
      <div className="sup sup-c06-stream">
        <div className="msg-user">帮我核对一下 compact 档下 composer 两行工具条的 order 顺序</div>
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="toolcard tc-reason tc-run open">
              <button className="tc-head" data-toggle="" aria-expanded="true">
                <span className="tc-ic"><svg className="ic s16"><use href="#i-sparkles" /></svg></span>
                <span><span className="shimmer">正在思考…</span></span>
                <span className="tc-badge run"><svg className="ic spin"><use href="#i-loader" /></svg>推理中</span>
                <svg className="ic s18 tc-chev"><use href="#i-down" /></svg>
              </button>
              <div className="tc-body">
                {/* pre-wrap 纯文本 + 文末光标（锚点流式推理；.caret 动画由 freeze 定格 0 相位）。 */}
                <div className="rs-body plain">{streamingBody}<span className="caret" aria-hidden="true"></span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
