// src/m3x/tests/chatToolWiring.test.tsx —— 工具卡接线（Chat 产品接线批 W1-b）的 jsdom 半边。
// W1-b 判据：MsgAi 的卡改由变体注册表（chat/tools/ToolCard.tsx，已对账）接管——真实会话的
// 工具调用按 toolConfigs 的 input.type 映射变体（diff / Checklist / plan / 分组 / 通用），
// demoCard 独占路径退役；演示路径保留（固定装置逐字符断言保真，chatTranscript 的 SSOT 手抄
// 序列化测试是保真判据——本文件另钉一枚「demo 行不走注册表」的定点守卫）。
// 工具出错 / 加载中的呈现（5.9 两项）随接线接上：run（无结果 = 运行中）/ bad（isError）形态
// 按已对账 ToolCard 的既有形态渲染，不新画。
// 消息形状对齐真实会话链的实际输出（useChatMessages.normalizedToChatMessages）：toolInput 是
// JSON 字符串、toolResult 是 { content, isError }。
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { MsgAi } from '@/m3x/chat/MsgAi';
import type { TranscriptMessage } from '@/m3x/chat/Transcript';
import { CHAT_DEMO_MESSAGES } from '@/m3x/fixture/chatDemo';
import type { ChatMessage } from '@/shared/types';

afterEach(cleanup);

/** 真实会话形状的工具行（无 demoCard；toolInput 按 useChatMessages 的 JSON 字符串口径）。 */
const realTool = (patch: Partial<ChatMessage>): TranscriptMessage => ({
  type: 'assistant',
  content: '',
  isToolUse: true,
  toolName: 'Read',
  toolId: 't-1',
  timestamp: '2026-12-07T10:00:00.000Z',
  ...patch,
});

// ---------------- ① 接线本体：真实工具行经注册表出卡 ----------------

test('真实工具行经注册表出卡：通用 one-line 变体（tc-name/tc-sub/tc-out），此前 demoCard 独占时什么都不渲染', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'Read',
          toolInput: JSON.stringify({ file_path: 'src/modules/chat/StreamingMarkdown.tsx' }),
          toolResult: { content: '读取完成 · 128 行 · 3.1 KB', isError: false },
        }),
      ]}
    />,
  );
  const card = container.querySelector('.msg-ai .toolcard');
  if (!card) throw new Error('真实工具行应渲染 .toolcard（注册表接管）');
  expect(card.querySelector('.tc-name')?.textContent).toBe('Read');
  expect(card.querySelector('.tc-sub')?.textContent).toContain('src/modules/chat/StreamingMarkdown.tsx');
  expect(card.querySelector('.tc-head[data-toggle]'), 'tc-head 带 data-toggle（SSOT 开合契约）').toBeTruthy();
  expect(card.querySelector('.tc-out')?.textContent).toBe('读取完成 · 128 行 · 3.1 KB');
});

test('真实行点按 tc-head 开合 .open（class-即-状态，注册表卡与演示卡同语义）', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'Grep',
          toolInput: JSON.stringify({ pattern: 'renderMarkdown' }),
          toolResult: { content: 'src/modules/chat/StreamingMarkdown.tsx:38', isError: false },
        }),
      ]}
    />,
  );
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('渲染 .toolcard');
  expect(card.classList.contains('open'), '初始收起').not.toBeTruthy();
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  expect(card.classList.contains('open'), '点按后展开').toBeTruthy();
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  expect(card.classList.contains('open'), '再点收起').not.toBeTruthy();
});

// ---------------- ② 变体映射：diff / Checklist / plan / 分组 ----------------

test('diff 变体：真实 Edit 行（old_string/new_string）→ 头部 diff-badges + 体部 .diff 行', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'Edit',
          toolId: 't-edit',
          toolInput: JSON.stringify({
            file_path: 'src/modules/chat/StreamingMarkdown.tsx',
            old_string: 'const html = renderMarkdown(message.fullText);\ncontainer.innerHTML = html;',
            new_string: 'const blocks = splitBlocks(message.fullText);\nconst closed = blocks.slice(0, -1);',
          }),
          toolResult: { content: '已应用', isError: false },
        }),
      ]}
    />,
  );
  const badges = container.querySelector('.toolcard .diff-badges');
  if (!badges) throw new Error('diff 变体的头部 diff-badges 在场');
  expect(badges.querySelector('.db.add')?.textContent).toBe('+2');
  expect(badges.querySelector('.db.del')?.textContent).toBe('−2');
  const rows = [...container.querySelectorAll('.diff .dl')];
  expect(rows.filter((row) => row.classList.contains('add')).length).toBe(2);
  expect(rows.filter((row) => row.classList.contains('del')).length).toBe(2);
  expect(rows[0].querySelector('.g')?.textContent).toBe('−');
});

test('checklist 变体：真实 TodoWrite 行 → Checklist 卡 + 3/5 徽标 + wavy 进度', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'TodoWrite',
          toolInput: JSON.stringify({
            todos: [
              { id: '1', content: '拆分 settled / pending 块', status: 'completed' },
              { id: '2', content: '已关闭块 memo 缓存', status: 'completed' },
              { id: '3', content: '边界回退渲染等价', status: 'completed' },
              { id: '4', content: '基准测试防回归', status: 'in_progress' },
              { id: '5', content: '更新 changelog', status: 'pending' },
            ],
          }),
          toolResult: { content: 'ok', isError: false },
        }),
      ]}
    />,
  );
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('TodoWrite 渲染 .toolcard');
  expect(card.querySelector('.tc-name')?.textContent).toBe('Checklist');
  expect(card.querySelector('.tc-badge.ok')?.textContent).toBe('3/5');
  expect(card.querySelectorAll('.todo-rows .todo').length).toBe(5);
  if (!card.querySelector('.wavy')) throw new Error('checklist 体里有 wavy 进度');
  expect(card.querySelector('.wavy')?.getAttribute('aria-valuenow')).toBe('60');
});

test('plan 变体：真实 ExitPlanMode 行 → .plan-card 虚线卡（无 tc-head）', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'ExitPlanMode',
          toolInput: JSON.stringify({ plan: '第一行\n第二行\n第三行' }),
        }),
      ]}
    />,
  );
  expect(container.querySelector('.plan-card'), '渲染 .plan-card').toBeTruthy();
  expect(container.querySelector('.tc-head'), 'plan-card 无 tc-head').not.toBeTruthy();
  const items = [...container.querySelectorAll('.plan-card ol li')];
  expect(items.map((item) => item.textContent)).toStrictEqual(['第一行', '第二行', '第三行']);
});

test('分组变体：同一回合连续两条 Edit → .toolcard.tc-group（x2 徽标 + 两个子卡）', () => {
  const editRow = (id: string, file: string): TranscriptMessage =>
    realTool({
      toolName: 'Edit',
      toolId: id,
      toolInput: JSON.stringify({ file_path: file, old_string: 'a\nb', new_string: 'a\nc' }),
      toolResult: { content: '已应用', isError: false },
    });
  const { container } = render(
    <MsgAi messages={[editRow('t-g1', 'a.ts'), editRow('t-g2', 'b.ts')]} />,
  );
  const group = container.querySelector('.toolcard.tc-group');
  if (!group) throw new Error('连续同名真实工具行应收进 .toolcard.tc-group');
  expect(group.querySelector('.tc-badge')?.textContent).toBe('x2');
  expect(group.querySelectorAll('.tc-children .toolcard').length).toBe(2);
  // 不该再有散卡（两条都进了分组）
  expect(container.querySelectorAll('.msg-ai > .toolcard:not(.tc-group)').length).toBe(0);
});

// ---------------- ③ 5.9 两项：加载中 / 出错形态（随接线接上，不新画） ----------------

test('加载中形态：无 toolResult 的真实行 → tc-run 左缘 + run 徽标「运行中」（i-loader 旋转）', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'Bash',
          toolInput: JSON.stringify({ command: 'npm run build' }),
          // 无 toolResult = 运行中（deriveStatus 同族语义）
        }),
      ]}
    />,
  );
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('运行中的工具行也必须出卡（5.9 加载中呈现）');
  expect(card.classList.contains('tc-run'), 'tc-run 左缘').toBeTruthy();
  const badge = card.querySelector('.tc-badge.run');
  expect(badge, 'run 徽标在场').toBeTruthy();
  expect(badge?.textContent).toContain('运行中');
  expect(card.querySelector('.tc-cmd')?.textContent).toBe('$ npm run build');
  expect(card.querySelector('.tc-badge.run .ic.spin'), 'i-loader 旋转类').toBeTruthy();
});

test('出错形态：isError 结果的真实行 → tc-bad 左缘 + bad 徽标（首行结果作标签）', () => {
  const { container } = render(
    <MsgAi
      messages={[
        realTool({
          toolName: 'Grep',
          toolInput: JSON.stringify({ pattern: 'x' }),
          toolResult: { content: 'pattern 无效', isError: true },
        }),
      ]}
    />,
  );
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('出错的工具行也必须出卡（5.9 工具出错呈现）');
  expect(card.classList.contains('tc-bad'), 'tc-bad 左缘').toBeTruthy();
  const badge = card.querySelector('.tc-badge.bad');
  expect(badge, 'bad 徽标在场').toBeTruthy();
  expect(badge?.textContent).toContain('pattern 无效');
});

// ---------------- ④ 演示路径保真守卫（固定装置逐字符断言由 chatTranscript 序列化测试钉） ----------------

test('demoCard 行仍走演示卡（逐字呈现，不经注册表）：demo 徽标 128 行 保真', () => {
  // CHAT_DEMO_MESSAGES[2] = Read 演示卡（tc-badge ok「128 行」——注册表对同一结果的徽标是
  // 结果首行全文，二者不同值，可作分道路标）。
  const demoRead = CHAT_DEMO_MESSAGES.find((message) => message.demoCard && !message.demoCard.plan);
  if (!demoRead) throw new Error('fixture 里有 demoCard 工具行');
  const { container } = render(<MsgAi messages={[demoRead]} />);
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('演示卡照常渲染');
  expect(card.querySelector('.tc-badge.ok')?.textContent).toBe('128 行');
  expect(card.querySelector('.tc-sub')?.textContent).toBe(' src/modules/chat/StreamingMarkdown.tsx');
});
