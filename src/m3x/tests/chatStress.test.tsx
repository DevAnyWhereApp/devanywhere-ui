// src/m3x/tests/chatStress.test.tsx —— 任务 5.9 的压力转录装置（makeStressTranscript 三档）的
// 固定装置冒烟：真实用户形态（500+ 条混合消息、不可断长词、千行 diff）经真实渲染路径不挤坏界面。
// 判据（子计划任务 9 Step 1）：三档渲染冒烟 + 滚动到底/回顶各一次不抛错；msgs500 混合消息里
// 含工具出错卡（tc-bad 变体）；transcriptStreamingRerenders 既有全绿是并行门禁（不在本文件）。
import { render } from '@testing-library/react';
import { expect, test } from 'vitest';

import { ChatPane } from '@/m3x/chat/ChatPane';
import { makeStressTranscript, STRESS_TRANSCRIPT_KINDS } from '@/m3x/fixture/stress';

test('三档白名单：msgs500 / longWords / bigDiff（fixture 专用，不入产品）', () => {
  expect([...STRESS_TRANSCRIPT_KINDS]).toStrictEqual(['msgs500', 'longWords', 'bigDiff']);
});

test('msgs500：≥500 条混合消息，含 user/assistant 文本与工具卡，含 tc-bad 出错卡', () => {
  const messages = makeStressTranscript('msgs500');
  expect(messages.length >= 500, `msgs500 至少 500 条（实测 ${messages.length}）`).toBeTruthy();
  expect(messages.some((m) => m.type === 'user'), '混合消息含 user').toBeTruthy();
  expect(messages.some((m) => m.isToolUse), '混合消息含工具行').toBeTruthy();
  // 工具出错卡（tc-bad 变体）：真实数据形态走 toolResult.isError（variants.deriveStatus 的
  // error 分支）；demoCard 的徽标链与之同值（MsgAi 的 tc-bad 呈现路径）。
  const bad = messages.find((m) => m.isToolUse && m.toolResult?.isError);
  expect(bad, 'msgs500 含 isError 工具行（tc-bad）').toBeTruthy();
  expect(bad?.demoCard?.badge?.kind, 'demoCard 徽标 kind=bad（tc-badge bad）').toBe('bad');
});

test('longWords：80 字符不可断长词在场（不取随机数，同一 kind 逐字节一致）', () => {
  const a = makeStressTranscript('longWords');
  const b = makeStressTranscript('longWords');
  expect(JSON.stringify(a), '同一 kind 产出逐字节一致（stress.ts 同款纪律）').toBe(JSON.stringify(b));
  expect(
    a.some((m) => typeof m.content === 'string' && /w{80}/.test(m.content)),
    '长词档含 80×w 的不可断长词',
  ).toBeTruthy();
});

test('bigDiff：千行 diff（≥1000 行 .dl 数据），+/- 行都在场', () => {
  const messages = makeStressTranscript('bigDiff');
  const diffMessage = messages.find((m) => m.demoCard?.diff && m.demoCard.diff.length >= 1000);
  expect(diffMessage, 'bigDiff 含 ≥1000 行的 diff 卡').toBeTruthy();
  const diff = diffMessage!.demoCard!.diff!;
  expect(diff.some((row) => row.kind === 'add'), '含 add 行').toBeTruthy();
  expect(diff.some((row) => row.kind === 'del'), '含 del 行').toBeTruthy();
});

test('固定装置渲染冒烟（ChatPane + msgs500）：不抛错 + 滚动到底/回顶各一次不抛错', { timeout: 30_000 }, () => {
  // 504 条消息经真实 Markdown 管线（ReactMarkdown + 语法主题）在整测负载下可超 5s 默认
  // （单跑 ~4.5s；thinking-frames 的 120s 预算同款先例——只放宽墙钟、断言一字不动）。
  const messages = makeStressTranscript('msgs500');
  const { container } = render(<ChatPane messages={messages} hasMore />);
  const scroll = container.querySelector<HTMLElement>('#chatScroll');
  expect(scroll, 'chat-scroll 在场').toBeTruthy();
  // jsdom 无布局：scrollTop 赋值即滚动语义（真实滚动行为由 transcriptScrollOwnership 既有测试钉）。
  expect(() => {
    scroll!.scrollTop = scroll!.scrollHeight;
    scroll!.scrollTop = 0;
  }, '滚动到底/回顶不抛错').not.toThrow();
  expect(container.querySelectorAll('.msg-ai,.msg-user').length > 0, '转录行已渲染').toBeTruthy();
  expect(typeof container.querySelector('#btnLoadEarlier')?.textContent === 'string', '分页钮在场').toBeTruthy();
});
