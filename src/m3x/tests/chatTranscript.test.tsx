import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

import { ChatPane } from '@/m3x/chat/ChatPane';
import { Transcript, type TranscriptMessage } from '@/m3x/chat/Transcript';
import { CHAT_DEMO_MESSAGES } from '@/m3x/fixture/chatDemo';

/**
 * 转录行对账（任务 5.2）的 jsdom 半边：
 * Transcript 吃与 SSOT 演示逐字对应的 fixture 消息，经真实渲染路径（ReactMarkdown + 切片样式）
 * 产出 SSOT 的 DOM——期望 DOM 从 design-X1-refine-412.html L1181–1253 逐字手抄。
 * 序列化比较按对账 harness 的骨架口径归一（同一转换作用在两侧）。
 */

// —— design-X1-refine-412.html L1181–1253（#transcript 的 innerHTML，原样手抄）——
const SSOT_TRANSCRIPT_HTML = `
<button class="btn btn-outlined sm" id="btnLoadEarlier" style="align-self:center" title="滚动近顶自动分页">加载更早消息</button>
<div class="msg-user">composer 里流式渲染 Markdown 时整块高度抖动，先把 settled/pending 分段缓存做掉<svg class="ic s16" style="display:none"></svg>
  <span class="u-actions">
    <button class="icon-btn small" data-uact="fork" title="Fork 此消息为新会话分支" aria-label="Fork"><svg class="ic s16"><use href="#i-fork"/></svg></button>
    <button class="icon-btn small" data-uact="resend" title="编辑并重发" aria-label="编辑并重发"><svg class="ic s16"><use href="#i-edit"/></svg></button>
  </span>
</div>
<div class="msg-ai">
  <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
  <div class="ai-body">
    <div class="md"><p>收到。先看一下 <code>StreamingMarkdown</code> 的渲染路径，定位每次全量重渲染的位置。</p></div>
    <div class="msg-actions">
      <button class="icon-btn small" data-copy="md" title="复制 Markdown" aria-label="复制 Markdown"><svg class="ic s16"><use href="#i-copy"/></svg></button>
      <button class="icon-btn small" data-copy="text" title="复制纯文本" aria-label="复制纯文本"><svg class="ic s16"><use href="#i-check"/></svg></button>
    </div>
    <div class="toolcard">
      <button class="tc-head" data-toggle><span class="tc-ic"><svg class="ic s16"><use href="#i-file"/></svg></span><span><span class="tc-name">Read</span><span class="tc-sub"> src/modules/chat/StreamingMarkdown.tsx</span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>128 行</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
      <div class="tc-body"><div class="tc-cmd">export function renderStream(container, message) { … }</div><div class="tc-out">读取完成 · 128 行 · 3.1 KB</div></div>
    </div>
    <div class="toolcard">
      <button class="tc-head" data-toggle><span class="tc-ic"><svg class="ic s16"><use href="#i-search"/></svg></span><span><span class="tc-name">Grep</span><span class="tc-sub"> renderMarkdown\\(</span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>7 处</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
      <div class="tc-body"><div class="tc-out">src/modules/chat/StreamingMarkdown.tsx:38</div><div class="tc-out">src/modules/chat/MessageList.tsx:112</div><div class="tc-out">tests/chat/stream.spec.ts:26</div></div>
    </div>
    <button class="btn btn-outlined sm" id="richMoreBtn" title="展开更早的工具卡（Edit diff / Checklist / Plan）"><svg class="ic s16"><use href="#i-history"/></svg>展开更早的工具卡</button>
    <div class="rich-more" id="richMore">
    <div class="toolcard">
      <button class="tc-head" data-toggle><span class="tc-ic"><svg class="ic s16"><use href="#i-edit"/></svg></span><span><span class="tc-name">Edit</span><span class="tc-sub"> StreamingMarkdown.tsx</span><span class="diff-badges"><span class="db add">+6</span><span class="db del">−2</span></span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>已应用</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
      <div class="tc-body">
        <div class="diff">
          <div class="dl hunk">@@ -38,6 +38,10 @@ export function renderStream(</div>
          <div class="dl del"><span class="g">−</span>  const html = renderMarkdown(message.fullText);</div>
          <div class="dl del"><span class="g">−</span>  container.innerHTML = html;</div>
          <div class="dl add"><span class="g">+</span>  const blocks = splitBlocks(message.fullText);</div>
          <div class="dl add"><span class="g">+</span>  const closed = blocks.slice(0, -1);</div>
          <div class="dl add"><span class="g">+</span>  const open = blocks.at(-1);</div>
          <div class="dl ctx"> </div>
          <div class="dl add"><span class="g">+</span>  closed.forEach(commitBlock);</div>
          <div class="dl add"><span class="g">+</span>  if (open) renderBlock(container, open);</div>
        </div>
      </div>
    </div>
    <div class="toolcard">
      <button class="tc-head" data-toggle><span class="tc-ic"><svg class="ic s16"><use href="#i-checklist"/></svg></span><span><span class="tc-name">Checklist</span><span class="tc-sub"> 流式抖动修复计划</span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>3/5</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
      <div class="tc-body">
        <div class="todo-rows">
          <div class="todo done"><span class="tic"><svg class="ic"><use href="#i-check-circle"/></svg></span><span class="tt">拆分 settled / pending 块</span><span class="tag">完成</span></div>
          <div class="todo done"><span class="tic"><svg class="ic"><use href="#i-check-circle"/></svg></span><span class="tt">已关闭块 memo 缓存</span><span class="tag">完成</span></div>
          <div class="todo done"><span class="tic"><svg class="ic"><use href="#i-check-circle"/></svg></span><span class="tt">边界回退渲染等价</span><span class="tag">完成</span></div>
          <div class="todo doing"><span class="tic"><svg class="ic"><use href="#i-loader"/></svg></span><span class="tt">基准测试防回归</span><span class="tag">进行中</span></div>
          <div class="todo"><span class="tic"><svg class="ic"><use href="#i-checklist"/></svg></span><span class="tt">更新 changelog</span><span class="tag">待办</span></div>
        </div>
        <div class="wavy" role="progressbar" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100" aria-label="Checklist 进度 60%">
          <svg class="wave-svg" width="56" height="16" viewBox="0 0 56 16" aria-hidden="true"><path class="wave-path" d="M2 8 q3.5 -4 7 0 t7 0 t7 0 t7 0 t7 0 t7 0 t7 0"/></svg>
          <div class="wavy-track"><div class="wavy-fill" style="width:60%"></div></div>
          <span class="wavy-label">3/5 · 60%</span>
        </div>
      </div>
    </div>
    <div class="plan-card">
      <div class="pc-t"><svg class="ic s18"><use href="#i-checklist"/></svg>Plan · 块级缓存方案</div>
      <ol>
        <li>splitBlocks 按空行切段，末段 = pending 开放块</li>
        <li>closed 段逐一 commitBlock（memo 命中不重排）</li>
        <li>仅开放块随流式增量 renderBlock</li>
      </ol>
    </div>
    <div class="msg-ai" id="msgStream" style="display:none">
      <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
      <div class="ai-body"><div class="md" id="streamBody"></div></div>
    </div>
    <div class="toolcard" id="demoBashHost"></div>
    </div>
  </div>
</div>
`;

// —— design-X1-412-sup-01.html L1544–1561（.sup-picker 的 innerHTML，原样手抄）——
const SUP01_PICKER_HTML = `
<div class="pk" role="region" aria-label="选择模型">
  <div class="pk-head">
    <div class="pk-ava"><svg class="ic"><use href="#i-sparkles"/></svg></div>
    <div style="min-width:0"><div class="pk-t">选一个模型，开始对话</div><div class="pk-d">新会话还没有模型。先选 Provider，再选它下面的模型；选好就记住，下次不用再选。</div></div>
  </div>
  <div class="pk-provs" role="tablist" aria-label="Provider"><button class="pk-prov on" role="tab" aria-selected="true"><svg class="ic s18"><use href="#i-claude"/></svg>Claude</button><button class="pk-prov" role="tab" aria-selected="false"><svg class="ic s18"><use href="#i-zcode"/></svg>ZCode</button><button class="pk-prov" role="tab" aria-selected="false"><span class="mg">Cx</span>Codex</button><button class="pk-prov" role="tab" aria-selected="false"><span class="mg">Cu</span>Cursor</button><button class="pk-prov" role="tab" aria-selected="false"><span class="mg">K</span>Kimi</button><button class="pk-prov" role="tab" aria-selected="false"><span class="mg">OC</span>OpenCode</button></div>
  <div class="pk-models" role="listbox" aria-label="Claude 的模型">
    <button class="mi sel" role="option" aria-selected="true" tabindex="-1"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-sonnet-4-5<span class="mi-sub">默认 · 均衡</span></span><svg class="ic ck"><use href="#i-check"/></svg></button>
    <button class="mi" role="option" aria-selected="false" tabindex="-1"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-opus-4-1<span class="mi-sub">最强 · 较慢</span></span><svg class="ic ck"><use href="#i-check"/></svg></button>
    <button class="mi" role="option" aria-selected="false" tabindex="-1"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-haiku-4-5<span class="mi-sub">最快 · 轻任务</span></span><svg class="ic ck"><use href="#i-check"/></svg></button>
  </div>
  <div class="pk-foot"><button class="btn btn-text sm"><svg class="ic s16"><use href="#i-add"/></svg>添加自定义模型</button><span class="t-body-s">模型库 · 设置 → 智能体</span></div>
</div>
`;

/** 与对账 harness skeleton 同族的序列化口径：去空白差异，标签 / 属性 / 文本逐项比对。 */
const serialize = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Element): void => {
    const attrs = [...node.attributes]
      .map((a) => `${a.name}=${a.value}`)
      .sort()
      .join(' ');
    parts.push(`<${node.tagName.toLowerCase()}${attrs ? ' ' + attrs : ''}>`);
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const text = (child.nodeValue ?? '').replace(/\s+/g, ' ');
        if (text.trim()) parts.push(`"${text}"`);
        continue;
      }
      if (child.nodeType === 1) walk(child as Element);
    }
    parts.push(`</${node.tagName.toLowerCase()}>`);
  };
  walk(el);
  return parts.join('');
};

/** 手抄片段的宿主 div 不参与比较：只序列化它的孩子（对齐 #transcript 的 innerHTML 口径）。 */
const serializeChildren = (host: Element): string =>
  [...host.childNodes]
    .filter((node) => node.nodeType === 1)
    .map((node) => serialize(node as Element))
    .join('');

const parse = (html: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};

/** 首个差异点的上下文（harness firstDiff 同款思路），避免整棵树淹没断言输出。 */
const firstDiffContext = (a: string, b: string): string => {
  let index = 0;
  while (index < a.length && index < b.length && a[index] === b[index]) index += 1;
  const from = Math.max(0, index - 80);
  return `首个差异在偏移 ${index}：\n  App:    …${a.slice(from, index + 120)}…\n  SSOT:   …${b.slice(from, index + 120)}…`;
};

test('Transcript(chatDemo) 与 SSOT L1181–1253 手抄 DOM 逐元素相等', () => {
  const html = renderToStaticMarkup(
    <Transcript messages={CHAT_DEMO_MESSAGES} hasMore onLoadEarlier={() => {}} />,
  );
  const rendered = parse(html).firstElementChild;
  if (!rendered) throw new Error('Transcript 渲染出根元素');
  expect(`${rendered.tagName.toLowerCase()}#${rendered.id}.${rendered.className}`).toBe('div#transcript.chat-inner');

  const renderedSerialized = serializeChildren(rendered);
  const expectedSerialized = serializeChildren(parse(SSOT_TRANSCRIPT_HTML));
  expect(
    renderedSerialized,
    `经真实渲染路径的转录 DOM 与 SSOT 手抄标记不等。\n${firstDiffContext(renderedSerialized, expectedSerialized)}`,
  ).toBe(
    expectedSerialized,
  );
});

test('u-actions 两钮的 title/aria 逐字', () => {
  const html = renderToStaticMarkup(
    <Transcript messages={CHAT_DEMO_MESSAGES} hasMore onLoadEarlier={() => {}} />,
  );
  const root = parse(html);
  const fork = root.querySelector('[data-uact="fork"]');
  const resend = root.querySelector('[data-uact="resend"]');
  expect(fork?.getAttribute('title')).toBe('Fork 此消息为新会话分支');
  expect(fork?.getAttribute('aria-label')).toBe('Fork');
  expect(resend?.getAttribute('title')).toBe('编辑并重发');
  expect(resend?.getAttribute('aria-label')).toBe('编辑并重发');
});

test('空会话渲染 C02 选择器入口（.sup-picker 标记按补稿 L1544）', () => {
  const html = renderToStaticMarkup(<ChatPane messages={[]} />);
  const root = parse(html);
  const picker = root.querySelector('.sup-picker');
  if (!picker) throw new Error('空会话渲染 .sup-picker');
  // 逐元素等于补稿标记（.sup-picker 的孩子 = .pk）
  const pickerSerialized = serialize(picker.firstElementChild as Element);
  const pickerExpected = serialize(parse(SUP01_PICKER_HTML).firstElementChild as Element);
  expect(
    pickerSerialized,
    `.sup-picker 的 DOM 与补稿 L1544 不等。\n${firstDiffContext(pickerSerialized, pickerExpected)}`,
  ).toBe(
    pickerExpected,
  );
});

// ---------------- 任务 5.9：会话 404 的瞬态分支（supState.ts L16-18 注释承诺收口） ----------------

test('sessionMissing：chat-scroll 内渲染 sup-empty-chat 卡（sup-01 L1523 标记；返回画布接回调）', () => {
  const onBackToCanvas = (): void => {};
  const html = renderToStaticMarkup(
    <ChatPane messages={[]} emptyPicker={false} sessionMissing onBackToCanvas={onBackToCanvas} />,
  );
  const root = parse(html);
  const card = root.querySelector('.sup-empty-chat');
  expect(card, '404 分支渲染 .sup-empty-chat 卡').toBeTruthy();
  expect(card?.getAttribute('role')).toBe('status');
  // 文案逐字取自补稿（EmptyStates 组件已逐字对过，这里钉分支挂载点与文档序：卡在 #transcript 之前）
  expect(card?.querySelector('.e-t')?.textContent).toBe('找不到这个会话');
  const scroll = root.querySelector('#chatScroll');
  expect(scroll && scroll.firstElementChild === card, '卡是 chat-scroll 的第一个孩子（sup-01 文档序）').toBeTruthy();
  const back = card?.querySelector('.btn-filled');
  expect(back, '「返回画布」钮在场').toBeTruthy();
});

test('缺省（无 sessionMissing）：不渲染 sup-empty-chat 卡——产品会话视图零 .sup 泄漏', () => {
  const html = renderToStaticMarkup(
    <ChatPane messages={CHAT_DEMO_MESSAGES} hasMore emptyPicker={false} />,
  );
  const root = parse(html);
  expect(root.querySelector('.sup-empty-chat'), '无 404 卡').toBeNull();
  expect(root.querySelector('.sup-picker'), 'emptyPicker=false 时选择器也不渲染').toBeNull();
});

// ---------------- W1-d（2026-12-10）：空转录卡本体进产品路径 ----------------

test('emptyTranscript 槽：空转录渲染 sup-empty-transcript 卡（sup-01 L1532 标记；三枚建议钮在场）', () => {
  const html = renderToStaticMarkup(
    <ChatPane messages={[]} emptyPicker={false} emptyTranscript onSuggestion={() => {}} />,
  );
  const root = parse(html);
  const card = root.querySelector('.sup-empty-transcript');
  expect(card, '空转录渲染 .sup-empty-transcript 卡').toBeTruthy();
  expect(card?.getAttribute('role'), '补稿件无 role=status——原样保留').toBeNull();
  expect(card?.querySelector('.e-t')?.textContent).toBe('开始新会话');
  expect(card?.querySelectorAll('.sugg button').length, '三枚起手建议').toBe(3);
  expect(
    root.querySelector('#chatScroll')?.children[0]?.className,
    '卡在 chat-scroll 首位（本形态无 404 卡在前——固定装置 C24EmptyChatPane 同序）',
  ).toContain('sup-empty-transcript');
});

test('缺省（无 emptyTranscript）：不渲染 sup-empty-transcript 卡——固定装置/既有 jsdom 零变化', () => {
  const html = renderToStaticMarkup(<ChatPane messages={[]} emptyPicker={false} />);
  const root = parse(html);
  expect(root.querySelector('.sup-empty-transcript'), '无 emptyTranscript 槽位时不渲染空转录卡').toBeNull();
});

// ---------------- 批 8（批 7 评审 P2-1）：连续用户消息逐条渲染 ----------------

const userMsg = (content: string): TranscriptMessage => ({
  type: 'user',
  content,
  timestamp: '2026-12-02T10:00:00.000Z',
});

test('连续两条 user 消息渲染为两条独立 .msg-user 转录行（第二条不被静默丢弃）', () => {
  const html = renderToStaticMarkup(
    <Transcript messages={[userMsg('第一条连发用户消息'), userMsg('第二条连发用户消息')]} />,
  );
  const root = parse(html);
  const userRows = [...root.querySelectorAll('#transcript > .msg-user')];
  expect(userRows.length, '相邻两条 user 消息应产出两条独立 .msg-user 行').toBe(2);
  expect(userRows[0]?.textContent?.includes('第一条连发用户消息'), '第一条用户消息文本在场').toBeTruthy();
  expect(userRows[1]?.textContent?.includes('第二条连发用户消息'), '第二条用户消息文本在场').toBeTruthy();
});

test('混合序列：连续 user 逐条成行，相邻非 user（assistant/tool）仍合并为单一 .msg-ai 行', () => {
  const mixed: TranscriptMessage[] = [
    userMsg('连续用户 A'),
    userMsg('连续用户 B'),
    { type: 'assistant', content: '助手回复段', timestamp: '2026-12-02T10:00:01.000Z' },
    {
      type: 'assistant',
      content: '',
      isToolUse: true,
      toolName: 'Read',
      toolId: 't-1',
      timestamp: '2026-12-02T10:00:02.000Z',
    },
    userMsg('连续用户 C'),
    userMsg('连续用户 D'),
  ];
  const html = renderToStaticMarkup(<Transcript messages={mixed} />);
  const root = parse(html);
  const children = [...root.querySelectorAll('#transcript > *')];
  expect(
    children.map((el) => el.className),
    'user 每条独立成 .msg-user，相邻非 user 侧仍合并为单个 .msg-ai',
  ).toStrictEqual(
    ['msg-user', 'msg-user', 'msg-ai', 'msg-user', 'msg-user'],
  );
  const userRows = children.filter((el) => el.className === 'msg-user');
  expect(userRows[0]?.textContent?.includes('连续用户 A')).toBeTruthy();
  expect(userRows[1]?.textContent?.includes('连续用户 B')).toBeTruthy();
  expect(userRows[2]?.textContent?.includes('连续用户 C')).toBeTruthy();
  expect(userRows[3]?.textContent?.includes('连续用户 D')).toBeTruthy();
});
