// src/m3x/chat/supplements/MarkdownExtensionSup.tsx —— 补稿 C13 Markdown 扩展（批 10d：批准草案
// design-X1-412-sup-01-draft-c12-c16.html 的 C13 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 三个 .sup 同挂于真实 #transcript（可见性由 #canvas[data-sup="c13-*"] 的切片规则放出，sup-01 同机制）：
//   .sup-c13-mermaid（Mermaid 渲染完成态静态 SVG + 流式源码回退块）、
//   .sup-c13-katex（KaTeX 行内公式 + 块级公式，宽块级公式 412px 下容器内横滚）、
//   .sup-c13-table（GFM 4 列标准表 + 6 列宽表窄屏横滚）。
// 组件零内部状态、零样式；静态呈现是批准形态（Q21 落定）：产品运行时的动态 mermaid 库 /
// rehype-katex 渲染归产品接线批——对账取草案的全令牌静态 SVG / 静态排版呈现，不等待异步渲染。
// 草案页「查看源码 / 查看渲染图」切换是评审行为，静态补稿保留 DOM 契约
// （.md-mermaid-card.show-src 两分支由切片规则承载，组件零状态，toggle 钉 aria-pressed=false）。
// 逻辑锚点（只读，禁改）：Markdown.tsx:125-127（mermaid 围栏）+ MermaidDiagram.tsx:68-74
// （加载中/未闭合静默回退为原始源码块）；Markdown.tsx:86,283-300（remark-math + rehype-katex，
// 关闭单 $ 防误伤货币金额）；Markdown.tsx:255-270（remark-gfm 表格 + overflow-x-auto 圆角容器）。
// km-* 数学排版族（km-frac/km-sqrt/km-sum-wrap…）与 md-table 全部逐字取批准草案样例。
import type { CSSProperties } from 'react'

// 「--na:var(--a1)」（草案逐字）在多个 msg-ai 上重复（ReasoningSup 同款常量）。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

/** 补稿 C13 · Mermaid 流程图（.sup-c13-mermaid）：渲染完成态 SVG 卡 + 未闭合源码回退块。 */
export function MermaidSup() {
  return (
    <div className="sup sup-c13-mermaid">
      <div className="msg-user">画一张 Mermaid 流程图说明 StreamingMarkdown 的分段管线，顺便确认一下未闭合时的回退表现。</div>
      <div className="msg-ai" style={NA_A1}>
        <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
        <div className="ai-body">
          <div className="md">
            <p>下面是 <code>StreamingMarkdown</code> 的渲染管线图（渲染完成态由动态 <code>mermaid</code> 库输出 SVG，本草案以全令牌静态 SVG 呈现在四主题下的最终排版效果）：</p>
            <div className="md-mermaid-card" id="c13MermaidCard">
              <div className="md-mermaid-head">
                <span className="md-mermaid-lbl"><svg className="ic" aria-hidden="true"><use href="#i-tree" /></svg>Mermaid · 流程图</span>
                <button className="md-mermaid-toggle" type="button" id="c13MermaidToggle" aria-pressed="false">查看源码</button>
              </div>
              <div className="md-mermaid-canvas">
                <svg className="md-mermaid-svg" viewBox="0 0 640 166" role="img" aria-label="StreamingMarkdown 分段渲染流程图">
                  <path d="M126 83 L166 83" fill="none" stroke="var(--outline)" strokeWidth="2" />
                  <polygon points="166,83 158,78 158,88" fill="var(--outline)" />
                  <path d="M294 70 C320 70, 322 44, 352 44" fill="none" stroke="var(--primary)" strokeWidth="2" />
                  <polygon points="352,44 344,39 344,49" fill="var(--primary)" />
                  <path d="M294 96 C320 96, 322 122, 352 122" fill="none" stroke="var(--secondary)" strokeWidth="2" strokeDasharray="5 3" />
                  <polygon points="352,122 344,117 344,127" fill="var(--secondary)" />
                  <path d="M490 44 C512 44, 514 70, 532 76" fill="none" stroke="var(--outline)" strokeWidth="2" />
                  <path d="M490 122 C512 122, 514 96, 532 90" fill="none" stroke="var(--outline)" strokeWidth="2" />
                  <polygon points="534,83 526,78 526,88" fill="var(--outline)" />
                  <rect x="8" y="57" width="118" height="52" rx="12" fill="var(--surf-cont)" stroke="var(--outline-var)" strokeWidth="1.5" />
                  <text x="67" y="79" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--on-surface)">SSE Chunk</text>
                  <text x="67" y="97" textAnchor="middle" fontSize="12" fill="var(--on-surface-var)">流式增量文本</text>
                  <rect x="168" y="57" width="126" height="52" rx="12" fill="var(--prim-cont)" stroke="var(--primary)" strokeWidth="1.5" />
                  <text x="231" y="79" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--on-prim-cont)">Segmenter</text>
                  <text x="231" y="97" textAnchor="middle" fontSize="12" fill="var(--on-prim-cont)">块级边界切分</text>
                  <rect x="354" y="18" width="136" height="52" rx="12" fill="var(--tert-cont)" stroke="var(--tertiary)" strokeWidth="1.5" />
                  <text x="422" y="40" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--on-tert-cont)">Settled 段</text>
                  <text x="422" y="58" textAnchor="middle" fontSize="12" fill="var(--on-tert-cont)">memo 冻结不重排</text>
                  <rect x="354" y="96" width="136" height="52" rx="12" fill="var(--sec-cont)" stroke="var(--secondary)" strokeWidth="1.5" />
                  <text x="422" y="118" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--on-sec-cont)">Pending 尾段</text>
                  <text x="422" y="136" textAnchor="middle" fontSize="12" fill="var(--on-sec-cont)">增量轻量重绘</text>
                  <rect x="536" y="57" width="96" height="52" rx="12" fill="var(--surf-high)" stroke="var(--outline)" strokeWidth="1.5" />
                  <text x="584" y="79" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--on-surface)">转录视图</text>
                  <text x="584" y="97" textAnchor="middle" fontSize="12" fill="var(--on-surface-var)">0 抖动输出</text>
                </svg>
              </div>
              <pre className="md-mermaid-src">{`flowchart LR
  A[SSE Chunk] --> B[Segmenter]
  B -->|已闭合块| C[Settled 段]
  B -.->|流式尾段| D[Pending 尾段]
  C --> E[转录视图]
  D --> E`}</pre>
            </div>
            <p>当 Mermaid 代码块仍在流式输出中或语法尚未闭合时，锚点 <code>MermaidDiagram</code> 静默回退为原始源码块，避免闪烁报错框：</p>
            <div className="md-mermaid-fallback">
              <div className="md-mermaid-fallback-head">
                <span>Mermaid · 加载中 / 源码回退态</span>
                <span className="mono">raw</span>
              </div>
              <pre>{`sequenceDiagram
  participant UI as ChatPane
  participant WS as WebSocket
  UI->>WS: sendMessage(prompt)
  WS-->>UI: stream_delta(chunk)...`}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 补稿 C13 · KaTeX 数学公式（.sup-c13-katex）：行内分式/上下标 + 两块块级公式（含窄屏横滚长式）。 */
export function KatexSup() {
  return (
    <div className="sup sup-c13-katex">
      <div className="msg-user">写一下缩放点积注意力的公式和复杂度，确认行内与块级 KaTeX 在窄屏下不会撑破气泡。</div>
      <div className="msg-ai" style={NA_A1}>
        <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
        <div className="ai-body">
          <div className="md">
            <p>在标准多头注意力中，内积结果需要乘以缩放因子 <span className="km-inline"><span className="km-frac"><span className="km-num">1</span><span className="km-den"><span className="km-sqrt">√<span className="km-rad"><span className="km-var">d</span><span className="km-sub">k</span></span></span></span></span></span> 以避免梯度进入饱和区；对于序列长度 <span className="km-inline"><span className="km-var">n</span></span> 与隐藏维度 <span className="km-inline"><span className="km-var">d</span></span>，单层计算复杂度为 <span className="km-inline"><span className="km-var">O</span>(<span className="km-var">n</span><span className="km-sup">2</span><span className="km-var">d</span> <span className="km-op">+</span> <span className="km-var">n</span><span className="km-var">d</span><span className="km-sup">2</span>)</span>。</p>
            <div className="md-math-block" role="math" aria-label="Attention(Q, K, V) = softmax(Q K^T / sqrt(d_k)) V">
              <div className="md-math-eq">
                <span className="km-fn">Attention</span>(<span className="km-var">Q</span>, <span className="km-var">K</span>, <span className="km-var">V</span>)
                <span className="km-op">=</span>
                <span className="km-fn">softmax</span>
                <span className="km-paren">(</span>
                <span className="km-frac">
                  <span className="km-num"><span className="km-var">Q</span><span className="km-var">K</span><span className="km-sup">T</span></span>
                  <span className="km-den"><span className="km-sqrt">√<span className="km-rad"><span className="km-var">d</span><span className="km-sub">k</span></span></span></span>
                </span>
                <span className="km-paren">)</span>
                <span className="km-var">V</span>
              </div>
            </div>
            <p>较长的跨步长平滑目标公式在 412px 紧凑画布下由 <code>.md-math-block</code> 容器内部横向滚动承接，不产生外层溢出：</p>
            <div className="md-math-block" role="math" aria-label="L(theta) = (1 / N) sum_{i=1}^N [ -log p_theta(y_i | x_i) + lambda ||theta||_2^2 ]">
              <div className="md-math-eq">
                <span className="km-var">L</span>(<span className="km-var">θ</span>)
                <span className="km-op">=</span>
                <span className="km-frac"><span className="km-num">1</span><span className="km-den"><span className="km-var">N</span></span></span>
                <span className="km-sum-wrap">
                  <span className="km-sum-lim">N</span>
                  <span className="km-sum-sym">∑</span>
                  <span className="km-sum-lim">i=1</span>
                </span>
                <span>[</span>
                <span className="km-op">−</span>
                <span className="km-fn">log</span>
                <span><span className="km-var">p</span><span className="km-sub">θ</span>(<span className="km-var">y</span><span className="km-sub">i</span> | <span className="km-var">x</span><span className="km-sub">i</span>)</span>
                <span className="km-op">+</span>
                <span><span className="km-var">λ</span> ‖<span className="km-var">θ</span>‖<span className="km-sub">2</span><span className="km-sup">2</span></span>
                <span>]</span>
              </div>
              <div className="md-math-note">注：锚点仅对 <code>$$...$$</code>、<code>\[...\]</code>、<code>\(...\)</code> 启用 <code>remark-math + rehype-katex</code>（关闭单 <code>$</code> 避免误伤货币金额）。</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 一行 GFM 表格单元数据（锚点 remark-gfm 的 table 形状：th/td + 可选 num 等宽右对齐列）。 */
export type MdTableCell = { text: string; num?: boolean; tag?: 'default' | 'sec'; code?: boolean }

/** 补稿 C13 · GFM 表格（.sup-c13-table）：4 列标准规格表 + 6 列宽门禁表（窄屏横滚容器）。 */
export function MdTableSup() {
  return (
    <div className="sup sup-c13-table">
      <div className="msg-user">把当前常用模型规格和第 5 期发布门禁整理成 Markdown 表格给我核对。</div>
      <div className="msg-ai" style={NA_A1}>
        <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
        <div className="ai-body">
          <div className="md">
            <p>以下是标准 4 列规格表（表头填充 <code>--surf-cont</code>，数值列等宽右对齐，行内 <code>code</code> 保底 12px）：</p>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>模型标识</th>
                    <th className="num">上下文</th>
                    <th>推理力度</th>
                    <th>推荐场景</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>claude-sonnet-4-5</code></td>
                    <td className="num">200k</td>
                    <td><span className="md-table-tag">高 / 中 / 低</span></td>
                    <td>日常开发、重构与设计对账</td>
                  </tr>
                  <tr>
                    <td><code>claude-opus-4-1</code></td>
                    <td className="num">200k</td>
                    <td><span className="md-table-tag">高 / 中</span></td>
                    <td>跨模块架构分析与复杂排错</td>
                  </tr>
                  <tr>
                    <td><code>gpt-5-codex</code></td>
                    <td className="num">400k</td>
                    <td><span className="md-table-tag sec">xhigh 可选</span></td>
                    <td>批量单测修复与静默脚本执行</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>下方为 6 列宽对比表，用于检验 412px 紧凑视口下 <code>.md-table-wrap</code> 横向滚动不撑破转录列：</p>
            <div className="md-table-wrap">
              <table className="md-table wide">
                <thead>
                  <tr>
                    <th>门禁项</th>
                    <th>命令</th>
                    <th className="num">阈值</th>
                    <th>覆盖档位</th>
                    <th>状态</th>
                    <th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>视觉像素对账</td>
                    <td><code>npm run parity -- --workers=2</code></td>
                    <td className="num">≤ 0.1%</td>
                    <td>1280 / 760 / 412</td>
                    <td><span className="md-table-tag">必过</span></td>
                    <td>与 SSOT / 补稿件逐状态比对</td>
                  </tr>
                  <tr>
                    <td>W5 几何审计</td>
                    <td><code>npm run geometry</code></td>
                    <td className="num">0 项</td>
                    <td>zh-CN / en</td>
                    <td><span className="md-table-tag">必过</span></td>
                    <td>溢出、重叠、小字号、compact 44px 触控</td>
                  </tr>
                  <tr>
                    <td>动效定格帧</td>
                    <td><code>playwright zoom-frames</code></td>
                    <td className="num">20 帧</td>
                    <td>L2 ↔ L1 ↔ L0</td>
                    <td><span className="md-table-tag sec">转正</span></td>
                    <td>4 序列 × 5 关键相位像素一致</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 补稿 C13 三态同挂（mermaid + katex + table，可见性由 #canvas[data-sup="c13-*"] 切片放出）。 */
export function MarkdownExtensionSup() {
  return (
    <>
      <MermaidSup />
      <KatexSup />
      <MdTableSup />
    </>
  )
}
