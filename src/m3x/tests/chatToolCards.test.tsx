// src/m3x/tests/chatToolCards.test.tsx —— 工具卡全家族（任务 5.3）的 jsdom 半边：
// ① 注册表全覆盖单测（判据点名）：遍历 toolConfigs 的每一个已注册工具，TOOL_VARIANTS
//    对它的 input.type 都有映射变体，resolveVariant 对每个工具都解析出归属 kind；
// ② 变体 DOM：展开/收起 .open 与 chev 旋转（切片规则）；diff 加/删行与徽标；wavy 进度与
//    label；plan-card 虚线卡；run/bad 左缘与徽标；分组头按 ToolGroupContainer 语义。
// 期望 DOM 逐字取自 SSOT design-X1-refine-412.html L307–360（CSS）与 L1197–1245（实例标记）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, test } from 'vitest';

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
  assert.ok(names.length >= 15, `注册表工具数收口（实测 ${names.length}，防止遍历退化成空集假绿）`);
  for (const name of names) {
    const inputType = TOOL_CONFIGS[name].input.type;
    assert.ok(
      TOOL_VARIANTS.has(inputType),
      `${name} 的 input.type=${inputType} 在 TOOL_VARIANTS 无映射——注册表新增类型必须显式登记变体`,
    );
  }
});

test('注册表全覆盖：resolveVariant 对每个已注册工具都解析出归属 kind，且 kind 是七种之一', () => {
  for (const name of Object.keys(TOOL_CONFIGS)) {
    const kind = resolveVariant(name);
    assert.ok(kind, `${name} 解析不出变体`);
    assert.ok(
      (TOOL_KINDS as readonly string[]).includes(kind),
      `${name} 的 kind=${kind} 不在七种变体词表内`,
    );
  }
  // kind 词表 = 计划点名的七种
  assert.deepEqual(
    [...TOOL_KINDS].sort(),
    ['checklist', 'collapsible', 'diff', 'error', 'one-line', 'plan', 'wavy'],
  );
});

test('注册表全覆盖：collapsible 按 contentType 细分——diff/todo-list 走专变体，其余走可折叠', () => {
  assert.equal(resolveVariant('Edit'), 'diff');
  assert.equal(resolveVariant('Write'), 'diff');
  assert.equal(resolveVariant('ApplyPatch'), 'diff');
  assert.equal(resolveVariant('TodoWrite'), 'checklist');
  // TodoRead 的 input 注册表就是 one-line（todo-list 在它的 result 侧）——路由按 input 侧
  assert.equal(resolveVariant('TodoRead'), 'one-line');
  assert.equal(resolveVariant('Read'), 'one-line');
  assert.equal(resolveVariant('Grep'), 'one-line');
  assert.equal(resolveVariant('Bash'), 'one-line');
  // WebSearch/WebFetch 的 input 是 one-line（collapsible 在 result 侧）——路由按 input 侧
  assert.equal(resolveVariant('WebSearch'), 'one-line');
  assert.equal(resolveVariant('Task'), 'collapsible');
  assert.equal(resolveVariant('ExitPlanMode'), 'plan');
  assert.equal(resolveVariant('exit_plan_mode'), 'plan');
  // 未注册工具经 Default 兜底仍有变体（注册表 getToolConfig 的兜底语义）
  assert.equal(resolveVariant('NotARealTool'), 'collapsible');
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
  assert.ok(card, '渲染出 .toolcard');
  assert.ok(!card.classList.contains('open'), '初始收起');
  assert.ok(card.querySelector('.tc-head[data-toggle]'), 'tc-head 带 data-toggle');
  assert.ok(card.querySelector('.tc-chev'), 'chev 在');

  const head = card.querySelector('.tc-head') as HTMLElement;
  fireEvent.click(head);
  assert.ok(card.classList.contains('open'), '点按后展开');
  fireEvent.click(head);
  assert.ok(!card.classList.contains('open'), '再点收起');

  // chev 旋转与 body 显隐是切片的规则（SSOT L318–319 原样切出）：
  assert.ok(SLICE.includes('.toolcard.open .tc-body{display:block}'));
  assert.ok(SLICE.includes('.toolcard.open .tc-chev{transform:rotate(180deg)}'));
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
  assert.ok(card);

  // 头部徽标：db add/del（SSOT L1208：+N/−M，U+2212）
  const badges = container.querySelector('.diff-badges');
  assert.ok(badges, '头部有 diff-badges');
  assert.equal(badges.querySelector('.db.add')?.textContent, '+2');
  assert.equal(badges.querySelector('.db.del')?.textContent, '−2');

  // 体部 .diff 行：加行/删行与 .g 沟槽符号
  const rows = [...container.querySelectorAll('.diff .dl')];
  assert.equal(rows.length, 4);
  const adds = rows.filter((row) => row.classList.contains('add'));
  const dels = rows.filter((row) => row.classList.contains('del'));
  assert.equal(adds.length, 2);
  assert.equal(dels.length, 2);
  assert.equal(adds[0].querySelector('.g')?.textContent, '+');
  assert.equal(dels[0].querySelector('.g')?.textContent, '−');
  assert.match(adds[0].textContent ?? '', /splitBlocks/);

  // 行色与徽标色是切片规则（SSOT L327–333 原样切出）：
  assert.ok(SLICE.includes('.dl.add{background:color-mix(in srgb,var(--primary) 13%,transparent)}'));
  assert.ok(SLICE.includes('.dl.del{background:color-mix(in srgb,var(--error) 11%,transparent)}'));
  assert.ok(SLICE.includes('.db.add{background:color-mix(in srgb,var(--primary) 20%,transparent)'));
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
  assert.equal(container.querySelector('.tc-name')?.textContent, 'Checklist');
  assert.equal(container.querySelector('.tc-badge.ok')?.textContent, '3/5');

  // 行三态：done（完成）/ doing（进行中）/ 待办
  const rows = [...container.querySelectorAll('.todo')];
  assert.equal(rows.length, 5);
  assert.equal(rows.filter((row) => row.classList.contains('done')).length, 3);
  assert.equal(rows.filter((row) => row.classList.contains('doing')).length, 1);
  assert.equal(rows[0].querySelector('.tag')?.textContent, '完成');
  assert.equal(rows[3].querySelector('.tag')?.textContent, '进行中');
  assert.equal(rows[4].querySelector('.tag')?.textContent, '待办');

  // wavy：进度值、label、aria（SSOT demo：3/5 · 60%）
  const wavy = container.querySelector('.wavy');
  assert.ok(wavy, 'checklist 体里有 wavy 进度');
  assert.equal(wavy.getAttribute('aria-valuenow'), '60');
  assert.equal(wavy.getAttribute('aria-valuemin'), '0');
  assert.equal(wavy.getAttribute('aria-valuemax'), '100');
  assert.equal(wavy.getAttribute('aria-label'), 'Checklist 进度 60%');
  const fill = wavy.querySelector('.wavy-fill') as HTMLElement;
  assert.equal(fill.style.width, '60%');
  assert.equal(wavy.querySelector('.wavy-label')?.textContent, '3/5 · 60%');
});

// ---------------- ⑤ plan-card 虚线卡 ----------------

test('plan 变体：.plan-card 虚线卡（pc-t + ol>li），无 tc-head', () => {
  const { container } = render(
    <ToolCard
      toolName="ExitPlanMode"
      toolInput={{ plan: '第一行\n第二行\n第三行' }}
    />,
  );
  assert.ok(container.querySelector('.plan-card'), '渲染 .plan-card');
  assert.ok(!container.querySelector('.tc-head'), 'plan-card 无 tc-head');
  // 标题走注册表（exit_plan_mode 的 input.title）
  assert.equal(container.querySelector('.pc-t')?.textContent, 'Implementation plan');
  const items = [...container.querySelectorAll('.plan-card ol li')];
  assert.deepEqual(items.map((item) => item.textContent), ['第一行', '第二行', '第三行']);
  // 虚线卡是切片规则（SSOT L357 原样切出）：
  assert.ok(SLICE.includes('.plan-card{border:1px dashed var(--outline)'));
});

// ---------------- ⑥ run / bad 左缘色与徽标（L308–310） ----------------

test('run/bad 变体：tc-run 左缘 + run 徽标（运行中），isError → tc-bad + bad 徽标', () => {
  const running = render(
    <ToolCard toolName="Bash" toolInput={{ command: 'npm run bench -- --save' }} />,
  );
  const runCard = running.container.querySelector('.toolcard');
  assert.ok(runCard?.classList.contains('tc-run'), '运行中卡 tc-run 左缘');
  const runBadge = runCard?.querySelector('.tc-badge.run');
  assert.ok(runBadge, 'run 徽标在');
  assert.match(runBadge?.textContent ?? '', /运行中/);
  assert.equal(runCard?.querySelector('.tc-cmd')?.textContent, '$ npm run bench -- --save');

  const failed = render(
    <ToolCard
      toolName="Grep"
      toolInput={{ pattern: 'x' }}
      toolResult={{ content: 'pattern 无效', isError: true }}
    />,
  );
  const badCard = failed.container.querySelector('.toolcard');
  assert.ok(badCard?.classList.contains('tc-bad'), '错误卡 tc-bad 左缘');
  assert.ok(badCard?.querySelector('.tc-badge.bad'), 'bad 徽标在');
  // 左缘色是切片规则（SSOT L308–310 原样切出）：
  assert.ok(SLICE.includes('.toolcard.tc-run{border-left-color:var(--secondary)}'));
  assert.ok(SLICE.includes('.toolcard.tc-bad{border-left-color:var(--error)}'));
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
  assert.ok(card, '渲染 .toolcard.tc-group');
  assert.equal(card.querySelector('.tc-name')?.textContent, 'Edit');
  assert.match(card.querySelector('.tc-sub')?.textContent ?? '', /a\.ts, b\.ts/);
  assert.match(card.querySelector('.tc-badge')?.textContent ?? '', /x3/);
  // 分组合计（useGroupDiffStats 同族）：3 条各 +1/−1
  assert.equal(card.querySelector('.diff-badges .db.add')?.textContent, '+3');
  assert.equal(card.querySelector('.diff-badges .db.del')?.textContent, '−3');

  assert.ok(!card.classList.contains('open'), '初始收起');
  assert.equal(container.querySelectorAll('.tc-children .toolcard').length, 3, '三个子卡');
  fireEvent.click(card.querySelector('.tc-head') as HTMLElement);
  assert.ok(card.classList.contains('open'), '点按展开（.tc-group.open 显示 tc-children）');
  assert.ok(SLICE.includes('.tc-group.open .tc-children{display:flex}'));
});
