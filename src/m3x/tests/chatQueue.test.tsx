// src/m3x/tests/chatQueue.test.tsx —— 排队/转向/附件/定时（任务 5.5）的 jsdom 半边：
// ① QueueCard：#qcard DOM 逐字等于 SSOT L1262（静息无 .show；visible → .show class-即-状态，
//    SSOT L2494/L2533 同款）；qSteer 点击派发 onSteer 恰一次（SSOT L2540 的 handler 语义归接线层）；
//    排队/取消/换文案全部由 props/class 驱动（组件零内部状态——既有逻辑层 useChatComposerState
//    的排队/转向/回填语义不动，composerQueuedFollowUps / composerSteering 全绿是判据）。
// ② SteerCard：DOM 逐字等于 SSOT L2544 的注入模板（sdot + STEERING 标签 + qc-msg）。
// ③ AttachRow：#attRow DOM 逐字等于 SSOT L1276（静息 display:none；visible → display:flex，
//    SSOT L2552 同款内联 display）；chip x + cx 移除钮回调带 index。
// ④ 定时四档数据语义：SCHEDULE_CHOICES 逐字等于 SSOT L1288–1291 的 data-sched / mi-t / 图标
//    （菜单本体随任务 5.7 的 splitbtn，本任务只供菜单项数据语义）。
// 序列化口径与 chatPerm 同族：元素逐个展开，同一元素的文本孩子合并归一（对账 harness skeleton 同款）。
import assert from 'node:assert/strict';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, test, vi } from 'vitest';

import { AttachRow } from '@/m3x/chat/queue/AttachRow';
import { QueueCard } from '@/m3x/chat/queue/QueueCard';
import { SCHEDULE_CHOICES } from '@/m3x/chat/queue/schedule';
import { SteerCard } from '@/m3x/chat/queue/SteerCard';

afterEach(cleanup);

// —— design-X1-refine-412.html L1262（#qcard 静息态原样手抄；.show 由 L2494/L2533 的 class 落）——
const SSOT_QCARD_HTML = `
<div class="qcard" id="qcard"><svg class="ic s18" style="color:var(--on-surface-var)"><use href="#i-clock"/></svg><span class="qc-t"><span class="qc-msg" id="qMsg">排队中 · 修复 Chat 流式 Markdown 抖动（续）</span></span><button class="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg class="ic s16"><use href="#i-bolt"/></svg></button></div>
`;

// —— design-X1-refine-412.html L2544（qSteer handler 注入 #steerArea 的 .steer-card 原样手抄）——
const SSOT_STEER_HTML = `
<div class="steer-card"><span class="sdot"></span><span style="flex:1;min-width:0"><span class="steered-label">STEERING · 转向中</span><span class="qc-msg" style="display:block">发送中…</span></span></div>
`;

// —— design-X1-refine-412.html L1276（#attRow 静息态原样手抄；L2552 置 display:flex）——
const SSOT_ATTACH_HTML = `
<div class="att-row" id="attRow" style="display:none">
  <span class="chip x">src/fixture/stream.json<button class="cx" aria-label="移除附件"><svg class="ic s14"><use href="#i-close"/></svg></button></span>
</div>
`;

/** 与对账 harness skeleton 同族的序列化口径：元素逐个展开；同一元素的文本孩子合并、
    空白归一后整体去首尾（skeleton 的 own 同款）；属性全量带 name=value 排序。 */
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
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return `…${a.slice(Math.max(0, i - 60), i + 60)}\n…${b.slice(Math.max(0, i - 60), i + 60)}`;
  }
  return '';
};

const assertSameTree = (html: string, ssotHtml: string, label: string): void => {
  const got = serialize(parse(html));
  const want = serialize(parse(ssotHtml));
  assert.equal(got, want, `${label} DOM 与 SSOT 手抄不等：\n${firstDiffContext(got, want)}`);
};

// ---------------- QueueCard（SSOT L1262） ----------------

test('QueueCard DOM 逐字等于 SSOT L1262（静息：无 .show）', () => {
  const html = renderToStaticMarkup(<QueueCard message="排队中 · 修复 Chat 流式 Markdown 抖动（续）" />);
  assertSameTree(html, SSOT_QCARD_HTML, 'QueueCard');
  assert.equal(html.includes('qcard show'), false, '静息态不带 .show');
});

test('QueueCard visible → .show（class-即-状态，SSOT L2494/L2533 同款）；取消 = prop 摘类', () => {
  const h = render(<QueueCard message="排队中 · 修复 Chat 流式 Markdown 抖动（续）" visible />);
  assert.equal(document.getElementById('qcard')!.classList.contains('show'), true, '呈现态带 .show');
  // 取消不是组件内部状态：接线层把 prop 摘掉，类跟着落（状态持有层语义，Esc 链纪律同族）
  h.rerender(<QueueCard message="排队中 · 修复 Chat 流式 Markdown 抖动（续）" visible={false} />);
  assert.equal(document.getElementById('qcard')!.classList.contains('show'), false, '摘 prop 即取消');
});

test('QueueCard 文案由 prop 驱动（排队换文案不换卡——useChatComposerState 排队语义的显示半边）', () => {
  const h = render(<QueueCard message={'排队中 · 第一条'} visible />);
  assert.equal(document.getElementById('qMsg')!.textContent, '排队中 · 第一条');
  h.rerender(<QueueCard message={'排队中 · 第一条\n\n第二条'} visible />);
  assert.equal(document.getElementById('qMsg')!.textContent, '排队中 · 第一条\n\n第二条');
});

test('qSteer 点击 → onSteer 恰一次（SSOT L2540：摘 show + 建 steer-card 由接线层做）', () => {
  const onSteer = vi.fn();
  render(<QueueCard message="排队中 · 修复 Chat 流式 Markdown 抖动（续）" visible onSteer={onSteer} />);
  fireEvent.click(document.getElementById('qSteer')!);
  assert.equal(onSteer.mock.calls.length, 1);
  // 类不被组件自己摘：转向的呈现（qcard 收起 + steerArea 出卡）归持有层（SSOT 同一 handler 里两件事，
  // 组件只报「转向被点了」）
  assert.equal(document.getElementById('qcard')!.classList.contains('show'), true);
});

// ---------------- SteerCard（SSOT L2544 注入模板） ----------------

test('SteerCard DOM 逐字等于 SSOT L2544 的注入模板（缺省文案 发送中…）', () => {
  const html = renderToStaticMarkup(<SteerCard />);
  assertSameTree(html, SSOT_STEER_HTML, 'SteerCard');
});

test('SteerCard 文案可换（SSOT L2546 的 1.5s 读达改写由接线层驱动，组件收 text prop）', () => {
  const html = renderToStaticMarkup(<SteerCard text="· 将在下一个工具调用边界读取" />);
  assert.equal(html.includes('· 将在下一个工具调用边界读取'), true);
  assert.equal(html.includes('发送中…'), false);
});

// ---------------- AttachRow（SSOT L1276 / L2552） ----------------

test('AttachRow DOM 逐字等于 SSOT L1276（静息 display:none；单 chip + cx 移除钮）', () => {
  const html = renderToStaticMarkup(<AttachRow attachments={['src/fixture/stream.json']} />);
  assertSameTree(html, SSOT_ATTACH_HTML, 'AttachRow');
});

test('AttachRow visible → 内联 display:flex（SSOT L2552 btnAttach 的落法，class 不参与）', () => {
  const html = renderToStaticMarkup(<AttachRow visible attachments={['src/fixture/stream.json']} />);
  assert.equal((parse(html).querySelector('#attRow') as HTMLElement).style.display, 'flex');
});

test('AttachRow 移除钮回调带 index；多附件渲染多 chip（chip x 词表不变）', () => {
  const onRemove = vi.fn();
  render(<AttachRow attachments={['a.json', 'b.png']} onRemove={onRemove} />);
  const buttons = document.querySelectorAll('#attRow .chip.x .cx');
  assert.equal(buttons.length, 2);
  fireEvent.click(buttons[1]);
  assert.deepEqual(onRemove.mock.calls, [[1]]);
});

test('附件为空 → 行仍在（display:none 的空 att-row：SSOT 静息 DOM 的空态形状）', () => {
  const html = renderToStaticMarkup(<AttachRow attachments={[]} />);
  assert.equal((parse(html).querySelector('#attRow') as HTMLElement).style.display, 'none');
  assert.equal(parse(html).querySelectorAll('.chip.x').length, 0);
});

// ---------------- 定时四档数据语义（SSOT L1288–1291；菜单本体随任务 5.7） ----------------

test('SCHEDULE_CHOICES 四档逐字等于 SSOT L1288–1291（data-sched / mi-t / 图标）', () => {
  assert.deepEqual(
    SCHEDULE_CHOICES.map(({ sched, label, icon }) => ({ sched, label, icon })),
    [
      { sched: '10 秒后发送', label: '10 秒后', icon: 'i-clock' },
      { sched: '30 秒后发送', label: '30 秒后', icon: 'i-clock' },
      { sched: '1 分钟后发送', label: '1 分钟后', icon: 'i-clock' },
      { sched: '自定义时间', label: '自定义时间…', icon: 'i-edit' },
    ],
  );
});
