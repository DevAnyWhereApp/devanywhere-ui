// src/m3x/tests/chatPerm.test.tsx —— 权限横幅与交互式面板（任务 5.4）的 jsdom 半边：
// ① PermCard：#permPending DOM 逐字等于 SSOT L1263–1273（showPerm 之后的稳定态：display:block
//    + pop class）；批准/拒绝/记住三动作回调恰一次；perm-x 点按开合 .open 与 aria-expanded 翻转
//    （class-即-状态，切片规则在位）。
// ② QuestionPanel / ElicitationPanel：DOM 逐元素等于补稿 sup-01 L1636–1681；选项提交（含逐题
//    推进与跳过 = 空 answers）；问卷表单提交/取消。决策语义对齐逻辑层 AskUserQuestionPanel /
//    McpElicitationPanel（src/modules/chat/tools/InteractiveRenderers，原样不动）。
// 序列化口径与对账 harness 的 skeleton 同族：元素逐个展开，文本孩子合并归一（同 skeleton 的 own）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

import { PermCard } from '@/m3x/chat/perm/PermCard';
import { QuestionPanel } from '@/m3x/chat/perm/QuestionPanel';
import { ElicitationPanel } from '@/m3x/chat/perm/ElicitationPanel';

afterEach(cleanup);

/** s06-chat 切片（SSOT L362–374 原样切出）的规则文本——permcard 的样式事实源。 */
const CHAT_SLICE = readFileSync(join(process.cwd(), 'src/m3x/generated/s06-chat.css'), 'utf8');
/** s22-sup 切片（sup-01 原样切出）——qpanel 的样式与 data-sup 门控事实源。 */
const SUP_SLICE = readFileSync(join(process.cwd(), 'src/m3x/generated/s22-sup.css'), 'utf8');

// —— design-X1-refine-412.html L1263–1273（#permPending 原样手抄；showPerm 后 = display:block + pop）——
const SSOT_PERM_HTML = `
<div class="permcard pop" id="permPending" style="display:block">
  <div class="perm-head">
    <span class="perm-ic"><svg class="ic"><use href="#i-shield-alert"/></svg></span>
    <span style="flex:1;min-width:0"><span class="perm-t">Bash 命令请求权限</span><span class="perm-d">npm run bench -- --save <span class="rulechip">规则：Bash(npm run *)</span></span></span>
    <button class="perm-x" data-perm-toggle aria-expanded="false">查看工具输入<svg class="ic s16"><use href="#i-down"/></svg></button>
  </div>
  <div class="perm-input" id="permInput">{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}</div>
  <div class="perm-actions">
    <button class="btn btn-text" data-perm="deny">Deny</button>
    <button class="btn btn-outlined sm" data-perm="once">Allow once</button>
    <button class="btn btn-filled sm" data-perm="remember">Allow &amp; remember</button>
  </div>
</div>
`;

// —— design-X1-412-sup-01.html L1636–1655（.sup-qpanel-question 原样手抄）——
const SUP01_QUESTION_HTML = `
<div class="sup qpanel sup-qpanel-question">
  <div class="qp-card" role="region" aria-live="polite" aria-label="Claude 需要你的选择">
    <div class="qp-head">
      <span class="qp-ic"><svg class="ic"><use href="#i-person"/></svg></span>
      <span class="qp-title">Claude 需要你的选择</span>
      <span class="qp-step">第 1 / 2 题</span>
      <button class="icon-btn small" aria-label="跳过全部" title="跳过全部"><svg class="ic s16"><use href="#i-close"/></svg></button>
    </div>
    <div class="qp-q">验证抖动修复，你想用哪种方式？</div>
    <div class="qp-opts" role="radiogroup" aria-label="选项">
      <button class="qp-opt sel" role="radio" aria-checked="true"><span class="qp-mark"></span><span class="qp-ot">浏览器录屏逐帧对比<span class="qp-od">最直观 · 需要手动录 2 分钟</span></span><span class="kbd">1</span></button>
      <button class="qp-opt" role="radio" aria-checked="false"><span class="qp-mark"></span><span class="qp-ot">Performance 面板采样<span class="qp-od">量化帧间隔 · 可以自动化</span></span><span class="kbd">2</span></button>
      <button class="qp-opt" role="radio" aria-checked="false"><span class="qp-mark"></span><span class="qp-ot">两种都做</span><span class="kbd">3</span></button>
    </div>
    <button class="qp-other" aria-expanded="false"><svg class="ic s16"><use href="#i-edit"/></svg>其他：自己写一个</button>
    <div class="qp-foot">
      <span class="qp-hint"><span class="kbd">1–3</span> 选择 <span class="kbd">Enter</span> 确认 <span class="kbd">Esc</span> 跳过本题</span>
      <span class="qp-acts"><button class="btn btn-text sm">跳过</button><button class="btn btn-filled sm">下一题<svg class="ic s16"><use href="#i-chev-r"/></svg></button></span>
    </div>
  </div>
</div>
`;

// —— design-X1-412-sup-01.html L1657–1681（.sup-qpanel-elicitation 原样手抄）——
const SUP01_ELICITATION_HTML = `
<div class="sup qpanel sup-qpanel-elicitation">
  <div class="qp-card" role="region" aria-live="polite" aria-label="MCP 服务器请求输入">
    <div class="qp-head">
      <span class="qp-ic warn"><svg class="ic"><use href="#i-network"/></svg></span>
      <span class="qp-title">github-mcp 请求输入<span class="qp-tag">MCP</span></span>
      <button class="icon-btn small" aria-label="拒绝" title="拒绝"><svg class="ic s16"><use href="#i-close"/></svg></button>
    </div>
    <div class="qp-q">连接仓库前，需要你确认组织与访问范围。</div>
    <div class="qp-form">
      <label class="qp-field"><span class="qp-fl">组织</span><input class="tfield" value="devanywhere" aria-label="组织"></label>
      <label class="qp-field"><span class="qp-fl">仓库</span><input class="tfield" value="devanywhere-ui" aria-label="仓库"></label>
      <div class="qp-field"><span class="qp-fl">访问范围</span><div class="seg2 qp-seg" data-seg><button class="on">只读</button><button>读写</button></div></div>
      <div class="qp-row"><span>同时启用 issue 写入</span><button class="switch" role="switch" aria-checked="false" aria-label="issue 写入"><span class="thumb"></span></button></div>
    </div>
    <div class="qp-err" role="alert"><svg class="ic s16"><use href="#i-shield-alert"/></svg>组织名只能包含字母、数字与连字符</div>
    <div class="qp-foot">
      <span class="qp-hint">由 MCP 服务器发起 · 令牌不会显示在页面里</span>
      <span class="qp-acts"><button class="btn btn-text sm">拒绝</button><button class="btn btn-filled sm">提交</button></span>
    </div>
  </div>
</div>
`;

/** 与对账 harness skeleton 同族的序列化口径：元素逐个展开；同一元素的文本孩子合并、
    空白归一后整体去首尾（skeleton 的 own 同款）；属性含 data-*（aria-* 也在属性表里）。 */
const serialize = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Element): void => {
    const attrs = [...node.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' ');
    parts.push(`<${node.tagName.toLowerCase()}${attrs ? ' ' + attrs : ''}>`);
    const own = [...node.childNodes].filter((n) => n.nodeType === 3)
      .map((n) => (n.nodeValue ?? '').replace(/\s+/g, ' ')).join('').trim();
    if (own) parts.push(`"${own}"`);
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) walk(child as Element);
    }
    parts.push(`</${node.tagName.toLowerCase()}>`);
  };
  walk(el);
  return parts.join('');
};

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
  return `首个差异在偏移 ${index}：\n  App:  …${a.slice(from, index + 120)}…\n  期望: …${b.slice(from, index + 120)}…`;
};

const assertSameDom = (appHtml: string, expectedHostHtml: string, label: string): void => {
  const rendered = parse(appHtml).firstElementChild;
  if (!rendered) throw new Error(`${label} 渲染出根元素`);
  const app = serialize(rendered);
  const expected = serialize(parse(expectedHostHtml).firstElementChild as Element);
  expect(app, `${label} 的 DOM 与 SSOT/补稿手抄标记不等。\n${firstDiffContext(app, expected)}`).toBe(expected);
};

// ---------------- ① PermCard ----------------

const PERM_PROPS = {
  title: 'Bash 命令请求权限',
  description: 'npm run bench -- --save',
  rule: '规则：Bash(npm run *)',
  input: '{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}',
  visible: true,
  pop: true,
} as const;

test('PermCard(visible+pop) 与 SSOT L1263–1273 手抄 DOM 逐元素相等（showPerm 后稳定态）', () => {
  // 契约断言走 renderToStaticMarkup（chatTranscript 同款）：保住 JSX 授权的属性串
  // （display:block / flex:1;min-width:0——浏览器与 jsdom 的 style 属性 getter 会归一化它）。
  assertSameDom(renderToStaticMarkup(<PermCard {...PERM_PROPS} />), SSOT_PERM_HTML, 'PermCard');

  const { container } = render(<PermCard {...PERM_PROPS} />);
  const card = container.querySelector('.permcard');
  if (!card) throw new Error('渲染出 .permcard');
  expect(card.id, '#permPending 是 DOM 契约 id').toBe('permPending');
  expect(card.classList.contains('pop'), 'pop class 在（showPerm 进场动画）').toBeTruthy();
  expect((card as HTMLElement).style.display, '内联 display:block（showPerm 同款，进 W1 骨架）').toBe('block');
});

test('PermCard 静息态：display:none 内联（SSOT 静态标记同款）、无 pop', () => {
  const { container } = render(<PermCard {...PERM_PROPS} visible={false} pop={false} />);
  const card = container.querySelector('.permcard') as HTMLElement;
  expect(card.className).toBe('permcard');
  expect(card.style.display).toBe('none');
});

test('批准/拒绝/记住三动作各回调恰一次，data-perm 语义齐备', () => {
  const onDecide = vi.fn();
  const { container, getByText } = render(<PermCard {...PERM_PROPS} onDecide={onDecide} />);
  const actions = container.querySelector('.perm-actions');
  if (!actions) throw new Error('.perm-actions 在');
  expect(
    [...actions.querySelectorAll('[data-perm]')].map((b) => b.getAttribute('data-perm')),
  ).toStrictEqual(
    ['deny', 'once', 'remember'],
  );

  fireEvent.click(getByText('Deny'));
  expectCalls(onDecide, 1, 'deny');
  fireEvent.click(getByText('Allow once'));
  expectCalls(onDecide, 2, 'once');
  fireEvent.click(getByText('Allow & remember'));
  expectCalls(onDecide, 3, 'remember');
});

const expectCalls = (mock: ReturnType<typeof vi.fn>, count: number, arg: string): void => {
  expect(mock.mock.calls.length, `第 ${count} 次回调缺失`).toBe(count);
  expect(mock.mock.calls[count - 1]?.[0], `第 ${count} 次回调载荷 = ${arg}`).toBe(arg);
};

test('perm-x 点按开合 .open（class-即-状态）并翻转 aria-expanded；切片规则在位', () => {
  const { container } = render(<PermCard {...PERM_PROPS} />);
  const card = container.querySelector('.permcard') as HTMLElement;
  const toggle = card.querySelector('.perm-x') as HTMLElement;
  expect(toggle.hasAttribute('data-perm-toggle'), 'data-perm-toggle 语义在').toBeTruthy();
  expect(toggle.getAttribute('aria-expanded')).toBe('false');

  fireEvent.click(toggle);
  expect(card.classList.contains('open'), '点按后展开（.permcard.open）').toBeTruthy();
  expect(toggle.getAttribute('aria-expanded'), 'aria-expanded 翻转为 true').toBe('true');
  fireEvent.click(toggle);
  expect(card.classList.contains('open'), '再点收起').not.toBeTruthy();
  expect(toggle.getAttribute('aria-expanded'), 'aria-expanded 翻回 false').toBe('false');

  // perm-input 显隐与 perm-x 图标旋转是切片的规则（SSOT L370 / L368–369 原样切出）：
  expect(CHAT_SLICE.includes('.permcard.open .perm-input{display:block}')).toBeTruthy();
  expect(CHAT_SLICE.includes('.permcard.open .perm-x .ic{transform:rotate(180deg)}')).toBeTruthy();
  expect(CHAT_SLICE.includes('.perm-input{display:none;'), '静息隐藏规则在位').toBeTruthy();
});

test('pop 动画 class 是切片规则（.permcard.pop → popin）；comp-top 直子卡全宽', () => {
  expect(CHAT_SLICE.includes('.permcard.pop{animation:popin')).toBeTruthy();
  expect(CHAT_SLICE.includes('@keyframes popin{from{opacity:0;transform:translateY(10px) scale(.97)}')).toBeTruthy();
  expect(CHAT_SLICE.includes('.comp-top>.permcard,.comp-top>.qcard,.comp-top>.steer-card{width:100%}')).toBeTruthy();
});

// ---------------- ② QuestionPanel（补稿 c10-question） ----------------

const QUESTION_DEMO = [
  {
    question: '验证抖动修复，你想用哪种方式？',
    options: [
      { label: '浏览器录屏逐帧对比', description: '最直观 · 需要手动录 2 分钟' },
      { label: 'Performance 面板采样', description: '量化帧间隔 · 可以自动化' },
      { label: '两种都做' },
    ],
  },
  { question: '结果怎么归档？', options: [{ label: '写入周报' }, { label: '只留在会话里' }] },
];

test('QuestionPanel 与补稿 L1636–1655 手抄 DOM 逐元素相等（第一题选项 1 预选）', () => {
  assertSameDom(
    renderToStaticMarkup(
      <QuestionPanel
        questions={QUESTION_DEMO}
        initialSelections={{ 0: ['浏览器录屏逐帧对比'] }}
        onDecide={() => {}}
      />,
    ),
    SUP01_QUESTION_HTML,
    'QuestionPanel',
  );
});

test('选项提交：单选互斥、aria 翻转、逐题推进、提交 = allow + buildAnswers', () => {
  const onDecide = vi.fn();
  const { container, getByText, getByRole } = render(
    <QuestionPanel questions={QUESTION_DEMO} initialSelections={{ 0: ['浏览器录屏逐帧对比'] }} onDecide={onDecide} />,
  );

  const group = getByRole('radiogroup', { name: '选项' });
  const opt1 = getByText('浏览器录屏逐帧对比').closest('button') as HTMLElement;
  const opt2 = getByText('Performance 面板采样').closest('button') as HTMLElement;
  expect(opt1.getAttribute('aria-checked')).toBe('true');
  expect(opt1.className).toBe('qp-opt sel');

  fireEvent.click(opt2);
  expect(opt2.getAttribute('aria-checked'), '选中项 aria-checked 翻转').toBe('true');
  expect(opt1.getAttribute('aria-checked'), '单选互斥（原选中撤下）').toBe('false');
  expect(opt2.className).toBe('qp-opt sel');
  expect(group.getAttribute('role') === 'radiogroup').toBeTruthy();

  // 逐题推进：下一题 → 第 2 / 2 题，主钮变提交
  fireEvent.click(getByText('下一题'));
  expect(container.querySelector('.qp-step')?.textContent).toBe('第 2 / 2 题');
  fireEvent.click(getByText('写入周报'));
  const submit = getByText('提交');
  fireEvent.click(submit);

  expect(onDecide.mock.calls.length, '提交回调恰一次').toBe(1);
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({
    allow: true,
    answers: { '验证抖动修复，你想用哪种方式？': 'Performance 面板采样', '结果怎么归档？': '写入周报' },
  });
});

test('跳过 = allow + 空 answers（旧面板 handleSkip 同语义）；头部跳过全部同语义', () => {
  const onDecide = vi.fn();
  const { getByText, getByTitle } = render(
    <QuestionPanel questions={QUESTION_DEMO} onDecide={onDecide} />,
  );
  fireEvent.click(getByText('跳过'));
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({ allow: true, answers: {} });

  const headSkip = getByTitle('跳过全部');
  fireEvent.click(headSkip);
  expect(onDecide.mock.calls[1]?.[0], '头部 ✕ = 跳过全部').toStrictEqual({ allow: true, answers: {} });
  expect(onDecide.mock.calls.length).toBe(2);
});

test('multiSelect 题多选并存（qp-opt.multi 方形标）；other 翻转 aria-expanded 并入答案', () => {
  const onDecide = vi.fn();
  const { container, getByText } = render(
    <QuestionPanel
      questions={[{ question: '选哪些？', multiSelect: true, options: [{ label: '甲' }, { label: '乙' }] }]}
      onDecide={onDecide}
    />,
  );
  expect(container.querySelector('.qp-opts')?.getAttribute('role'), '多选容器 role=group').toBe('group');

  const jia = getByText('甲').closest('button') as HTMLElement;
  const yi = getByText('乙').closest('button') as HTMLElement;
  fireEvent.click(jia);
  fireEvent.click(yi);
  expect(jia.className.includes('sel') && jia.className.includes('multi'), 'multi 方形标 class').toBeTruthy();
  expect(yi.className.includes('sel'), '多选并存').toBeTruthy();

  const other = container.querySelector('.qp-other') as HTMLElement;
  expect(other.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(other);
  expect(other.getAttribute('aria-expanded'), 'other 展开翻转').toBe('true');
  const input = container.querySelector('.qp-other + .qp-field input') as HTMLInputElement;
  expect(input, 'other 展开出输入行').toBeTruthy();
  fireEvent.change(input, { target: { value: '都要，按周汇总' } });

  fireEvent.click(getByText('提交'));
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({
    allow: true,
    answers: { '选哪些？': '甲, 乙, 都要，按周汇总' },
  });
});

// ---------------- 评审 P2 跟进：「其他」按题存储与单选互斥（逻辑层 toggleOther/toggleOption 同构） ----------------

test('单选开「其他」清空本题已选（不送「选项A, 自写文本」的逻辑层不可能形状）', () => {
  const onDecide = vi.fn();
  const { container, getByText } = render(
    <QuestionPanel questions={[QUESTION_DEMO[0]]} onDecide={onDecide} />,
  );
  const opt1 = getByText('浏览器录屏逐帧对比').closest('button') as HTMLElement;
  fireEvent.click(opt1);
  expect(opt1.getAttribute('aria-checked'), '先选中选项 1').toBe('true');

  const other = container.querySelector('.qp-other') as HTMLElement;
  fireEvent.click(other);
  expect(other.getAttribute('aria-expanded'), '「其他」展开').toBe('true');
  expect(opt1.getAttribute('aria-checked'), '开「其他」清空本题已选').toBe('false');

  const input = container.querySelector('.qp-other + .qp-field input') as HTMLInputElement;
  fireEvent.change(input, { target: { value: '自写文本' } });
  fireEvent.click(getByText('提交'));
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({
    allow: true,
    answers: { '验证抖动修复，你想用哪种方式？': '自写文本' },
  });
});

test('跨题「其他」不丢：第 1 题自写文本 → 步进不残留展开态 → 提交答案含第 1 题键', () => {
  const onDecide = vi.fn();
  const { container, getByText } = render(
    <QuestionPanel questions={QUESTION_DEMO} onDecide={onDecide} />,
  );
  const other = container.querySelector('.qp-other') as HTMLElement;
  fireEvent.click(other);
  const input = container.querySelector('.qp-other + .qp-field input') as HTMLInputElement;
  fireEvent.change(input, { target: { value: '都要，按周汇总' } });

  fireEvent.click(getByText('下一题'));
  // otherActive/otherTexts 按题存储：步进后第 2 题不残留第 1 题的展开态
  expect(container.querySelector('.qp-other + .qp-field input'), '第 2 题无残留输入行').toBeNull();
  expect(
    (container.querySelector('.qp-other') as HTMLElement).getAttribute('aria-expanded'),
    '第 2 题的「其他」收起',
  ).toBe(
    'false',
  );

  fireEvent.click(getByText('提交'));
  expect(onDecide.mock.calls.length, '提交回调恰一次').toBe(1);
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({
    allow: true,
    answers: { '验证抖动修复，你想用哪种方式？': '都要，按周汇总' },
  });
});

// ---------------- ③ ElicitationPanel（补稿 c10-elicitation） ----------------

const ELICITATION_DEMO_FIELDS = [
  { key: 'org', label: '组织', kind: 'text', initial: 'devanywhere' },
  { key: 'repo', label: '仓库', kind: 'text', initial: 'devanywhere-ui' },
  { key: 'scope', label: '访问范围', kind: 'choice', choices: ['只读', '读写'], initial: 0 },
  { key: 'issueWrite', label: '同时启用 issue 写入', kind: 'boolean', initial: false, ariaLabel: 'issue 写入' },
] as const;

const ELICITATION_PROPS = {
  title: 'github-mcp 请求输入',
  tag: 'MCP',
  message: '连接仓库前，需要你确认组织与访问范围。',
  fields: [...ELICITATION_DEMO_FIELDS],
  error: '组织名只能包含字母、数字与连字符',
  hint: '由 MCP 服务器发起 · 令牌不会显示在页面里',
} as const;

test('ElicitationPanel 与补稿 L1657–1681 手抄 DOM 逐元素相等', () => {
  assertSameDom(
    renderToStaticMarkup(<ElicitationPanel {...ELICITATION_PROPS} onDecide={() => {}} />),
    SUP01_ELICITATION_HTML,
    'ElicitationPanel',
  );
});

test('表单提交：文本改写 / seg 单选 / switch 翻转按 key 收进 content（choice 送选项文本）', () => {
  const onDecide = vi.fn();
  const { container, getByText, getByLabelText } = render(
    <ElicitationPanel {...ELICITATION_PROPS} onDecide={onDecide} />,
  );

  fireEvent.change(getByLabelText('组织'), { target: { value: 'dev-org-1' } });
  fireEvent.click(getByText('读写'));
  const switchBtn = getByLabelText('issue 写入');
  fireEvent.click(switchBtn);
  expect(switchBtn.getAttribute('aria-checked'), 'switch 翻转').toBe('true');
  expect(container.querySelector('.seg2 .on')?.textContent, 'seg 选中位移').toBe('读写');

  fireEvent.click(getByText('提交'));
  expect(onDecide.mock.calls.length, '提交回调恰一次').toBe(1);
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({
    allow: true,
    content: { org: 'dev-org-1', repo: 'devanywhere-ui', scope: '读写', issueWrite: true },
  });
});

test('取消：头部 ✕ 与 footer「拒绝」各回调恰一次（allow:false）', () => {
  const onDecide = vi.fn();
  const { getByText, getByTitle } = render(
    <ElicitationPanel {...ELICITATION_PROPS} onDecide={onDecide} />,
  );
  fireEvent.click(getByTitle('拒绝'));
  expect(onDecide.mock.calls[0]?.[0]).toStrictEqual({ allow: false });
  fireEvent.click(getByText('拒绝'));
  expect(onDecide.mock.calls[1]?.[0]).toStrictEqual({ allow: false });
  expect(onDecide.mock.calls.length).toBe(2);
});

// ---------------- ④ 切片门控（s22-sup 原样切出） ----------------

test('qpanel 的 data-sup 门控与 compact 适配是切片规则（CSS 一字不改）', () => {
  expect(SUP_SLICE.includes('#canvas[data-sup="c10-question"] .composer,#canvas[data-sup="c10-elicitation"] .composer{display:none}')).toBeTruthy();
  expect(SUP_SLICE.includes('#canvas[data-sup="c10-question"] .sup-qpanel-question,#canvas[data-sup="c10-elicitation"] .sup-qpanel-elicitation{display:block}')).toBeTruthy();
  expect(SUP_SLICE.includes('.qp-card{background:var(--surf-low);border:1.5px solid color-mix(in srgb,var(--primary) 38%,var(--outline-var))')).toBeTruthy();
  expect(SUP_SLICE.includes('#canvas[data-size="compact"] .qpanel{padding:8px 12px 10px}')).toBeTruthy();
  expect(SUP_SLICE.includes('[data-sup] .sup{display:none}'), '静息隐藏门控在位').toBeTruthy();
});
