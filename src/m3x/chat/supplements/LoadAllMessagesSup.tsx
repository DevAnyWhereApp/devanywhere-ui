// src/m3x/chat/supplements/LoadAllMessagesSup.tsx —— 补稿 C16 加载更早（批 10d：批准草案
// design-X1-412-sup-01-draft-c12-c16.html 的 C16 段，用户整体批准，已迁入 sup-01——DOM 契约
// 与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 五个 .sup 分居三处挂载点（可见性由 #canvas[data-sup="c16-*"] 的切片规则放出，sup-01 同机制）：
//   LoadAllOverlaySup（.sup c16-loadall-bar ×2，挂 .chat-scroll 顶、#transcript 之前——sticky top:10px；
//     c16-load-all 放出待触发胶囊，c16-load-all-done 放出完成态胶囊）；
//   LoadAllTranscriptSup（.sup-c16-long / .sup-c16-full，挂真实 #transcript 内——
//     c16-scroll-bottom 与 c16-load-all 共用长对话语境，c16-load-all-done 用会话起点态）；
//   ScrollBottomSup（.sup c16-scroll-wrap sup-c16-scrollbtn，挂 .composer 首位——
//     绝对定位 bottom:calc(100% + 12px) 贴 composer 顶缘；c16-scroll-bottom 与 c16-load-all 放出）。
// 组件零内部状态、零样式；胶囊三态（idle/loading/done 的 .loading/.done 类与 data-c16-phase）、
// 浮钮 at-bottom 归一（.c16-scroll-wrap.at-bottom）、完成态 2500ms 自动淡出均为切片/产品承接——
// 草案页「点击演示三态流转 / 点击回底重演浮钮」是评审行为，静态补稿保留 DOM 契约（组件零状态）。
// 逻辑锚点（数据形状，只读，禁改）：LoadAllMessagesOverlay.tsx（三态：showLoadAllOverlay 待触发 /
// isLoadingAllMessages 加载中 / loadAllJustFinished 已加载自动淡出 2500ms——文案 zh-CN/chat.json
// session.messages.loadAll「加载全部消息」+ (totalMessages)、allLoaded「全部消息已加载」）；
// ChatInterface.tsx:486-498（滚动到底钮：isUserScrolledUp && chatMessages.length > 0，
// 文案 input.scrollToBottom「滚动到底部」）；Q23 落定：胶囊走 --prim-cont/--on-prim-cont 与
// --tert-cont/--on-tert-cont（lime 主题下 primary+白字对比度不足 4.5:1，批准草案既定取舍）。

import type { CSSProperties } from 'react'

// 「--na:var(--a1)」（草案逐字）在多个 msg-ai 上重复（ReasoningSup 同款常量）。
const NA_A1 = { '--na': 'var(--a1)' } as CSSProperties

/** 补稿 C16 · 顶部 sticky「加载全部」双胶囊浮层（待触发 idle + 已加载 done，各状态各放出一枚）。
 * onLoadAll（W1-e 小批③ 产品接线，追加不重排）：点击待触发胶囊 → 接线层的既有 loadAllMessages
 * 出口（锚点 useChatSessionState 同名链）。缺省 undefined = 固定装置静态形态（DOM 契约零变化）。 */
export function LoadAllOverlaySup({
  total = 148,
  doneText = '全部消息已加载',
  onLoadAll,
}: {
  total?: number
  doneText?: string
  onLoadAll?: () => void
}) {
  return (
    <>
      {/* ===== C16 状态 2：c16-load-all（待触发态；点击三态流转是草案页评审演示，DOM 契约常挂） ===== */}
      <div className="sup c16-loadall-bar sup-c16-loadall" role="region" aria-label="加载全部消息浮层">
        <button className="c16-loadall-pill" id="c16LoadAllBtn" type="button" data-c16-phase="idle" onClick={onLoadAll}>
          <svg className="ic ic-def"><use href="#i-pull" /></svg>
          <svg className="ic ic-spin spin"><use href="#i-loader" /></svg>
          <svg className="ic ic-ok"><use href="#i-check" /></svg>
          <span id="c16LoadAllTxt">{`加载全部消息 (${total})`}</span>
        </button>
      </div>

      {/* ===== C16 状态 3：c16-load-all-done（完成态胶囊；点击切换加载中预览是草案页评审演示） ===== */}
      <div className="sup c16-loadall-bar sup-c16-loadall-done" role="status" aria-live="polite">
        <button className="c16-loadall-pill done" id="c16LoadDoneBtn" type="button" title="点击切换加载中/已完成预览">
          <svg className="ic ic-spin spin"><use href="#i-loader" /></svg>
          <svg className="ic ic-ok"><use href="#i-check" /></svg>
          <span id="c16LoadDoneTxt">{doneText}</span>
        </button>
      </div>
    </>
  )
}

/** 补稿 C16 · 转录内长对话两态（.sup-c16-long 向上翻阅语境 / .sup-c16-full 会话起点完成态）。 */
export function LoadAllTranscriptSup() {
  return (
    <>
      {/* ===== C16 状态 1 & 2：c16-scroll-bottom / c16-load-all（向上翻阅长对话上下文） ===== */}
      <div className="sup sup-c16-long">
        <div className="c16-load-earlier-row">
          <button className="btn btn-outlined sm" id="btnLoadEarlier" type="button">加载更早消息（还有 124 条）</button>
        </div>
        <div className="msg-user">我们先检查一下 <code>useChatSessionState</code> 在切回旧会话时的分页游标逻辑。</div>
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="md"><p>默认只拉取最近 20 条消息以保证首屏打开速度；当会话总消息数超过首屏页宽且用户往上翻阅时，顶部会浮现「加载全部消息」胶囊，方便一次拉齐整段上下文。</p></div>
            <div className="toolcard">
              <button className="tc-head" data-toggle="" aria-expanded="false"><span className="tc-ic"><svg className="ic s16"><use href="#i-file" /></svg></span><span><span className="tc-name">Read</span><span className="tc-sub"> src/modules/chat/transcript/LoadAllMessagesOverlay.tsx</span></span><span className="tc-badge ok"><svg className="ic"><use href="#i-check" /></svg>72 行</span><svg className="ic s18 tc-chev"><use href="#i-down" /></svg></button>
              <div className="tc-body"><div className="tc-out">三态：showLoadAllOverlay（待触发）/ isLoadingAllMessages（加载中）/ loadAllJustFinished（已加载自动淡出）</div></div>
            </div>
          </div>
        </div>
        <div className="msg-user">如果我在中间位置看历史消息，底部有快捷回到最新一条的按钮吗？</div>
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="md"><p>有的。当检测到 <code>isUserScrolledUp &amp;&amp; chatMessages.length &gt; 0</code> 时，Composer 顶缘上方居中会浮出一枚圆形「滚动到底部」按钮；点击即平滑回到最新消息并恢复自动跟随。</p></div>
          </div>
        </div>
        <div className="msg-user">好的，顺便再核对一下 compact 412px 下顶部浮层和底部浮钮会不会互相挡住。</div>
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="md"><p>顶部胶囊通过 <code>sticky top: 10px</code> 吸附在转录区上缘，底部按钮锚定在 <code>.composer</code> 顶缘上方 12px，两者分居滚动视口上下两端，且 compact 档触控尺寸统一升至 44×44px。</p></div>
          </div>
        </div>
      </div>

      {/* ===== C16 状态 3：c16-load-all-done（全部消息已加载完成态） ===== */}
      <div className="sup sup-c16-full">
        <div className="c16-origin-banner"><span>会话起点 · 共 148 条消息已全部加载</span></div>
        <div className="msg-user">开始第 5 期 Chat 面重构，先盘点 SSOT 转录、工具卡与权限横幅的行号锚点。</div>
        <div className="msg-ai" style={NA_A1}>
          <span className="ava"><svg className="ic s18"><use href="#i-claude" /></svg></span>
          <div className="ai-body">
            <div className="md"><p>已完成 148 条历史消息的全量拉取，当前视图已定位到最早一轮对话。顶部绿色「全部消息已加载」胶囊在产品中展示 2.5 秒后自动淡出（<code>prefers-reduced-motion</code> 下保持静止）。</p></div>
            <div className="toolcard">
              <button className="tc-head" data-toggle="" aria-expanded="false"><span className="tc-ic"><svg className="ic s16"><use href="#i-checklist" /></svg></span><span><span className="tc-name">Summary</span><span className="tc-sub"> 会话全文索引就绪 · 148 条</span></span><span className="tc-badge ok"><svg className="ic"><use href="#i-check" /></svg>100%</span><svg className="ic s18 tc-chev"><use href="#i-down" /></svg></button>
              <div className="tc-body"><div className="tc-out">全部历史回合已挂载到转录列表，可继续全文检索或回滚到任意锚点分叉。</div></div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/** 补稿 C16 · 滚动到底部悬浮钮（.sup-c16-scrollbtn；at-bottom 恢复钮两态由切片规则承载）。
 * onScrollToBottom（W1-e 小批③ 产品接线，追加不重排）：点击浮钮 → 接线层的既有
 * scrollToBottomAndReset 出口（锚点 ChatInterface.tsx:486-498 的同语义链）。缺省 undefined =
 * 固定装置静态形态（DOM 契约零变化）。 */
export function ScrollBottomSup({
  label = '滚动到底部',
  restoreText = '已滚动到底部 · 点击重新演示浮钮',
  onScrollToBottom,
}: {
  label?: string
  restoreText?: string
  onScrollToBottom?: () => void
}) {
  return (
    <div className="sup c16-scroll-wrap sup-c16-scrollbtn" id="c16ScrollWrap">
      <button className="c16-scroll-btn" id="c16ScrollBtn" type="button" title={label} aria-label={label} onClick={onScrollToBottom}>
        <svg className="ic"><use href="#i-down" /></svg>
      </button>
      <button className="btn btn-outlined sm c16-scroll-restore" id="c16ScrollRestore" type="button">{restoreText}</button>
    </div>
  )
}
