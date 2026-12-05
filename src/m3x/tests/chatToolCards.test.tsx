// src/m3x/tests/chatToolCards.test.tsx —— 工具卡全家族（任务 5.3）的 jsdom 半边：
// ① 注册表全覆盖单测（判据点名）：遍历 toolConfigs 的每一个已注册工具，TOOL_VARIANTS
//    对它的 input.type 都有映射变体，resolveVariant 对每个工具都解析出归属 kind；
// ② 变体 DOM：展开/收起 .open 与 chev 旋转（切片规则）；diff 加/删行与徽标；wavy 进度与
//    label；plan-card 虚线卡；run/bad 左缘与徽标；分组头按 ToolGroupContainer 语义。
// 期望 DOM 逐字取自 SSOT design-X1-refine-412.html L307–360（CSS）与 L1197–1245（实例标记）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { calculateDiff } from '@/modules/chat/utils/messageTransforms';
import { TOOL_CONFIGS } from '@/modules/chat/tools/configs/toolConfigs';
import { TOOL_VARIANTS, resolveVariant, TOOL_KINDS } from '@/m3x/chat/tools/variants';
import { ToolCard, ToolGroupCard } from '@/m3x/chat/tools/ToolCard';
import type { ChatMessage, ToolGroupItem } from '@/shared/types';

afterEach(cleanup);

/** s06-chat 切片（SSOT L307–360 原样切出）的规则文本——变体的样式事实源。 */
const SLICE = readFileSync(join(process.cwd(), 'src/m3x/generated/s06-chat.css'), 'utf8');

const toolMessage = (patch: Partial<ChatMessage>): ChatMessage => ({
  type: 'assistant',
  isToolUse: true,
  toolName: 'Read',
  toolId: 't1',
  timestamp: '2026-11-30T09:00:00Z',
  ...patch,
});

// ---------------- ① 注册表全覆盖（判据点名） ----------------

test('注册表全覆盖：每个已注册工具的 input.type 都在 TOOL_VARIANTS 有映射变体', () => {
  const names = Object.keys(TOOL_CONFIGS);
  expect(names.length >= 15, `注册表工具数收口（实测 ${names.length}，防止遍历退化成空集假绿）`).toBeTruthy();
  for (const name of names) {
    const inputType = TOOL_CONFIGS[name].input.type;
    expect(
      TOOL_VARIANTS.has(inputType),
      `${name} 的 input.type=${inputType} 在 TOOL_VARIANTS 无映射——注册表新增类型必须显式登记变体`,
    ).toBeTruthy();
  }
});

test('注册表全覆盖：resolveVariant 对每个已注册工具都解析出归属 kind，且 kind 是七种之一', () => {
  for (const name of Object.keys(TOOL_CONFIGS)) {
    const kind = resolveVariant(name);
    expect(kind, `${name} 解析不出变体`).toBeTruthy();
    expect(
      (TOOL_KINDS as readonly string[]).includes(kind),
      `${name} 的 kind=${kind} 不在七种变体词表内`,
    ).toBeTruthy();
  }
  // kind 词表 = 计划点名的七种
  expect([...TOOL_KINDS].sort()).toStrictEqual(
    ['checklist', 'collapsible', 'diff', 'error', 'one-line', 'plan', 'wavy'],
  );
});

test('注册表全覆盖：collapsible 按 contentType 细分——diff/todo-list 走专变体，其余走可折叠', () => {
  expect(resolveVariant('Edit')).toBe('diff');
  expect(resolveVariant('Write')).toBe('diff');
  expect(resolveVariant('ApplyPatch')).toBe('diff');
  expect(resolveVariant('TodoWrite')).toBe('checklist');
  // TodoRead 的 input 注册表就是 one-line（todo-list 在它的 result 侧）——路由按 input 侧
  expect(resolveVariant('TodoRead')).toBe('one-line');
  expect(resolveVariant('Read')).toBe('one-line');
  expect(resolveVariant('Grep')).toBe('one-line');
  expect(resolveVariant('Bash')).toBe('one-line');
  // WebSearch/WebFetch 的 input 是 one-line（collapsible 在 result 侧）——路由按 input 侧
  expect(resolveVariant('WebSearch')).toBe('one-line');
  expect(resolveVariant('Task')).toBe('collapsible');
  expect(resolveVariant('ExitPlanMode')).toBe('plan');
  expect(resolveVariant('exit_plan_mode')).toBe('plan');
  // 未注册工具经 Default 兜底仍有变体（注册表 getToolConfig 的兜底语义）
  expect(resolveVariant('NotARealTool')).toBe('collapsible');
});

// ---------------- ② 展开收起（.open 与 chev 旋转） ----------------

test('tc-head 点按开合 .open（class-即-状态），chev 旋转来自切片规则', () => {
  const { container } = render(
    <ToolCard
      toolName="Read"
      toolInput={{ file_path: 'src/modules/chat/StreamingMarkdown.tsx' }}
      toolResult={{ content: '读取完成 · 128 行 · 3.1 KB' }}
    />,
  );
  const card = container.querySelector('.toolcard');
  if (!card) throw new Error('渲染出 .toolcard');
  expect(card.classList.contains('open'), '初始收起').not.toBeTruthy();
  expect(card.querySelector('.tc-head[data-toggle]'), 'tc-head 带 data-toggle').toBeTruthy();
  expect(card.querySelector('.tc-chev'), 'chev 在').toBeTruthy();

  const head = card.querySelector('.tc-head') as HTMLElement;
  fireEvent.click(head);
  expect(card.classList.contains('open'), '点按后展开').toBeTruthy();
  fireEvent.click(head);
  expect(card.classList.contains('open'), '再点收起').not.toBeTruthy();

  // chev 旋转与 body 显隐是切片的规则（SSOT L318–319 原样切出）：
  expect(SLICE.includes('.toolcard.open .tc-body{display:block}')).toBeTruthy();
  expect(SLICE.includes('.toolcard.open .tc-chev{transform:rotate(180deg)}')).toBeTruthy();
});

// ---------------- ③ diff 变体：加/删行与徽标 ----------------

test('diff 变体：dl add/del 行与 .g 符号、头部 diff-badges 按真实 diff 计数', () => {
  const { container } = render(
    <ToolCard
      toolName="Edit"
      toolInput={{
        file_path: 'src/modules/chat/StreamingMarkdown.tsx',
        old_string: 'const html = renderMarkdown(message.fullText);\ncontainer.innerHTML = html;',
        new_string: 'const blocks = splitBlocks(message.fullText);\nconst closed = blocks.slice(0, -1);',
      }}
      toolResult={{ content: '已应用' }}
      createDiff={calculateDiff}
    />,
  );
  const card = container.querySelector('.toolcard');
  expect(card).toBeTruthy();

  // 头部徽标：db add/del（SSOT L1208：+N/−M，U+2212）
  const badges = container.querySelector('.diff-badges');
  if (!badges) throw new Error('头部有 diff-badges');
  expect(badges.querySelector('.db.add')?.textContent).toBe('+2');
  expect(badges.querySelector('.db.del')?.textContent).toBe('−2');

  // 体部 .diff 行：加行/删行与 .g 沟槽符号
  const rows = [...container.querySelectorAll('.diff .dl')];
  expect(rows.length).toBe(4);
  const adds = rows.filter((row) => row.classList.contains('add'));
  const dels = rows.filter((row) => row.classList.contains('del'));
  expect(adds.length).toBe(2);
  expect(dels.length).toBe(2);
  expect(adds[0].querySelector('.g')?.textContent).toBe('+');
  expect(dels[0].querySelector('.g')?.textContent).toBe('−');
  expect(adds[0].textContent ?? '').toMatch(/splitBlocks/);

  // 行色与徽标色是切片规则（SSOT L327–333 原样切出）：
  expect(SLICE.includes('.dl.add{background:color-mix(in srgb,var(--primary) 13%,transparent)}')).toBeTruthy();
  expect(SLICE.includes('.dl.del{background:color-mix(in srgb,var(--error) 11%,transparent)}')).toBeTruthy();
  expect(SLICE.includes('.db.add{background:color-mix(in srgb,var(--primary) 20%,transparent)')).toBeTruthy();
});

// ---------------- ④ wavy 进度与 label（Checklist 家族） ----------------

const DEMO_TODOS = [
  { id: '1', content: '拆分 settled / pending 块', status: 'completed' },
  { id: '2', content: '已关闭块 memo 缓存', status: 'completed' },
  { id: '3', content: '边界回退渲染等价', status: 'completed' },
  { id: '4', content: '基准测试防回归', status: 'in_progress' },
  { id: '5', content: '更新 changelog', status: 'pending' },
] as const;

test('checklist 变体：todo-rows 三态行 + wavy 进度与 label（SSOT L1227–1244 同族）', () => {
  const { container } = render(
    <ToolCard
      toolName="TodoWrite"
      toolInput={{ todos: [...DEMO_TODOS] }}
      // 定格的 TodoWrite 行：结果成功（旧壳 hideOnSuccess——结果行不重复显示，卡体即状态）
      toolResult={{ content: 'ok' }}
    />,
  );
  // 头：统一名 Checklist（formatToolDisplayName）+ 徽标 3/5
  expect(container.querySelector('.tc-name')?.textContent).toBe('Checklist');
  expect(container.querySelector('.tc-badge.ok')?.textContent).toBe('3/5');

  // 行三态：done（完成）/ doing（进行中）/ 待办
  const rows = [...container.querySelectorAll('.todo')];
  expect(rows.length).toBe(5);
  expect(rows.filter((row) => row.classList.contains('done')).length).toBe(3);
  expect(rows.filter((row) => row.classList.contains('doing')).length).toBe(1);
  expect(rows[0].querySelector('.tag')?.textContent).toBe('完成');
  expect(rows[3].querySelector('.tag')?.textContent).toBe('进行中');
  expect(rows[4].querySelector('.tag')?.textContent).toBe('待办');

  // wavy：进度值、label、aria（SSOT demo：3/5 · 60%）
  const wavy = container.querySelector('.wavy');
  if (!wavy) throw new Error('checklist 体里有 wavy 进度');
  expect(wavy.getAttribute('aria-valuenow')).toBe('60');
  expect(wavy.getAttribute('aria-valuemin')).toBe('0');
  expect(wavy.getAttribute('aria-valuemax')).toBe('100');
  expect(wavy.getAttribute('aria-label')).toBe('Checklist 进度 60%');
  const fill = wavy.querySelector('.wavy-fill') as HTMLElement;
  expect(fill.style.width).toBe('60%');
  expect(wavy.querySelector('.wavy-label')?.textContent).toBe('3/5 · 60%');
});

// ---------------- ⑤ plan-card 虚线卡 ----------------

test('plan 变体：.plan-card 虚线卡（pc-t + ol>li），无 tc-head', () => {
  const { container } = render(
    <ToolCard
      toolName="ExitPlanMode"
      toolInput={{ plan: '第一行\n第二行\n第三行' }}
    />,
  );
  expect(container.querySelector('.plan-card'), '渲染 .plan-card').toBeTruthy();
  expect(container.querySelector('.tc-head'), 'plan-card 无 tc-head').not.toBeTruthy();
  // 标题走注册表（exit_plan_mode 的 input.title）
  expect(container.querySelector('.pc-t')?.textContent).toBe('Implementation plan');
  const items = [...container.querySelectorAll('.plan-card ol li')];
  expect(items.map((item) => item.textContent)).toStrictEqual(['第一行', '第二行', '第三行']);
  // 虚线卡是切片规则（SSOT L357 原样切出）：
  expect(SLICE.includes('.plan-card{border:1px dashed var(--outline)')).toBeTruthy();
});

// ---------------- ⑥ run / bad 左缘色与徽标（L308–310） ----------------

test('run/bad 变体：tc-run 左缘 + run 徽标（运行中），isError → tc-bad + bad 徽标', () => {
  const running = render(
    <ToolCard toolName="Bash" toolInput={{ command: 'npm run bench -- --save' }} />,
  );
  const runCard = running.container.querySelector('.toolcard');
  expect(runCard?.classList.contains('tc-run'), '运行中卡 tc-run 左缘').toBeTruthy();
  const runBadge = runCard?.querySelector('.tc-badge.run');
  expect(runBadge, 'run 徽标在').toBeTruthy();
  expect(runBadge?.textContent ?? '').toMatch(/运行中/);
  expect(runCard?.querySelector('.tc-cmd')?.textContent).toBe('$ npm run bench -- --save');

  const failed = render(
    <ToolCard
      toolName="Grep"
      toolInput={{ pattern: 'x' }}
      toolResult={{ content: 'pattern 无效', isError: true }}
    />,
  );
  const badCard = failed.container.querySelector('.toolcard');
  expect(badCard?.classList.contains('tc-bad'), '错误卡 tc-bad 左缘').toBeTruthy();
  expect(badCard?.querySelector('.tc-badge.bad'), 'bad 徽标在').toBeTruthy();
  // 左缘色是切片规则（SSOT L308–310 原样切出）：
  expect(SLICE.includes('.toolcard.tc-run{border-left-color:var(--secondary)}')).toBeTruthy();
  expect(SLICE.includes('.toolcard.tc-bad{border-left-color:var(--error)}')).toBeTruthy();
});

// ---------------- ⑦ 分组头（ToolGroupContainer 语义） ----------------

test('分组卡：tc-group 开合 tc-children，头按 ToolGroupContainer 语义（x 计数 + preview + diff 合计）', () => {
  const message = (id: string, file: string): ChatMessage =>
    toolMessage({
      toolId: id,
      toolName: 'Edit',
      toolInput: {
        file_path: file,
        old_string: 'a\nb',
        new_string: 'a\nc',
      },
      toolResult: { content: '已应用' },
    });
  const group: ToolGroupItem = {
    _isGroup: true,
    toolName: 'Edit',
    messages: [message('1', 'a.ts'), message('2', 'b.ts'), message('3', 'c.ts')],
    timestamp: '2026-11-30T09:00:00Z',
    preview: 'a.ts, b.ts, +1 more',
  };
  const { container } = render(<ToolGroupCard group={group} createDiff={calculateDiff} />);

  const card = container.querySelector('.toolcard.tc-group');
  if (!card) throw new Error('渲染 .toolcard.tc-group');
  expect(card.querySelector('.tc-name')?.textContent).toBe('Edit');
  expect(card.querySelector('.tc-sub')?.textContent ?? '').toMatch(/a\.ts, b\.ts/);
  expect(card.querySelector('.tc-badge')?.textContent ?? '').toMatch(/x3/);
  // 分组合计（useGroupDiffStats 同族）：3 条各 +1/−1
  expect(card.querySelector('.diff-badges .db.add')?.textContent).toBe('+3');
  expect(card.querySelector('.diff-badges .db.del')?.textContent).toBe('−3');

  expect(card.classList.contains('open'), '初始收起').not.toBeTruthy();
  expect(container.querySelectorAll('.tc-children .toolcard').length, '三个子卡').toBe(3);
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  expect(card.classList.contains('open'), '点按展开（.tc-group.open 显示 tc-children）').toBeTruthy();
  expect(SLICE.includes('.tc-group.open .tc-children{display:flex}')).toBeTruthy();
});
