// src/m3x/chat/tools/variants.ts —— 工具卡变体路由（任务 5.3）。toolConfigs 注册表
// （src/modules/chat/tools/configs/toolConfigs.ts，行为事实源，原样复用）的每种 input.type
// → SSOT 工具卡变体（.toolcard 家族，design-X1-refine-412.html L307–360）：
// kind ∈ {one-line, collapsible, diff, checklist, wavy, plan, error}——TOOL_VARIANTS 是
// 注册表覆盖单测（chatToolCards.test 的被测物）的映射表；collapsible 基型再按注册表
// contentType 细分（diff → diff、todo-list → checklist），error/denied 状态覆盖一切带
// tc-head 的卡（tc-bad 左缘 + bad 徽标；plan-card 无头不参与）。wavy 不由注册表解析出——
// SSOT 的 wavy 永远活在 Checklist 卡体里（L339–351 的 CSS 家族），kind 词表保留给
// 「纯进度卡」形态，由 ChecklistCard 组合 Wavy 输出。
// 状态推断与 ToolRenderer.deriveToolStatus 同族（该文件不导出，此处按同语义移植，注明出处）。
import type { ToolDisplayConfig } from '@/modules/chat/tools/configs/toolConfigs';
import { formatToolDisplayName, getToolConfig } from '@/modules/chat/tools/configs/toolConfigs';
import { summarizeDiff } from '@/modules/chat/utils/messageTransforms';
import type { DiffLine, DiffStats, ToolResult, TodoItem } from '@/shared/types';

/** 注册表的 input.type（toolConfigs.ts 的四种字面量）。 */
export type ToolInputType = ToolDisplayConfig['input']['type'];

/** SSOT 工具卡变体词表（计划点名七种）。 */
export type ToolVariantKind =
  | 'one-line'
  | 'collapsible'
  | 'diff'
  | 'checklist'
  | 'wavy'
  | 'plan'
  | 'error';

export const TOOL_KINDS: ReadonlyArray<ToolVariantKind> = [
  'one-line',
  'collapsible',
  'diff',
  'checklist',
  'wavy',
  'plan',
  'error',
];

/** input.type → 变体基型。注册表新增类型时必须在此显式登记（覆盖单测会拦住遗漏）。 */
export const TOOL_VARIANTS: ReadonlyMap<ToolInputType, ToolVariantKind> = new Map([
  ['one-line', 'one-line'],
  ['collapsible', 'collapsible'],
  ['plan', 'plan'],
]);

/** collapsible 基型按注册表 contentType 细分；未列出的 content 类型留在可折叠基型。 */
const COLLAPSIBLE_KINDS: ReadonlyMap<NonNullable<ToolDisplayConfig['input']['contentType']>, ToolVariantKind> =
  new Map([
    ['diff', 'diff'],
    ['todo-list', 'checklist'],
    ['markdown', 'collapsible'],
    ['text', 'collapsible'],
    ['file-list', 'collapsible'],
    ['task', 'collapsible'],
    ['question-answer', 'collapsible'],
  ]);

/** 工具 → tc-ic 的 sprite id（SSOT L1197 起实例标记用到的同族图标）。 */
const TOOL_ICONS: ReadonlyMap<string, string> = new Map([
  ['Read', 'i-file'],
  ['Grep', 'i-search'],
  ['Glob', 'i-search'],
  ['WebSearch', 'i-search'],
  ['WebFetch', 'i-fetch'],
  ['Edit', 'i-edit'],
  ['Write', 'i-edit'],
  ['ApplyPatch', 'i-edit'],
  ['Bash', 'i-sqterm'],
  ['PowerShell', 'i-sqterm'],
  ['TodoWrite', 'i-checklist'],
  ['TodoRead', 'i-checklist'],
  ['TaskCreate', 'i-board'],
  ['TaskUpdate', 'i-board'],
  ['TaskList', 'i-board'],
  ['TaskGet', 'i-board'],
  ['Agent', 'i-person'],
  ['Task', 'i-person'],
  ['AskUserQuestion', 'i-chat'],
  ['exit_plan_mode', 'i-checklist'],
  ['ExitPlanMode', 'i-checklist'],
]);

/** tc-ic 的 sprite id：注册表图标表命中，未注册工具走省略号。 */
export const iconFor = (toolName: string): string => TOOL_ICONS.get(toolName) ?? 'i-hdots';

/** tc-name：注册表的统一名（TodoWrite → Checklist、mcp__srv__tool → tool (srv)）。 */
export const displayNameFor = (toolName: string): string => formatToolDisplayName(toolName);

/** 工具生命周期（ToolRenderer.deriveToolStatus 同族语义）：无结果 = 运行中。 */
export type ToolStatusKind = 'running' | 'completed' | 'error' | 'denied';

// Claude 运行时适配器的确切拒绝文案（ToolRenderer 同款——其它 provider 无法可靠表达拒绝）
const CLAUDE_DENIAL_MESSAGES = [
  'user denied tool use',
  'tool disallowed by settings',
  'permission request timed out',
  'permission request cancelled',
];

export const deriveStatus = (toolResult?: ToolResult | null): ToolStatusKind => {
  if (!toolResult) return 'running';
  if (toolResult.isError) {
    const content = String(toolResult.content || '').toLowerCase().trim();
    if (CLAUDE_DENIAL_MESSAGES.some((message) => content.includes(message))) return 'denied';
    return 'error';
  }
  return 'completed';
};

/** 全量路由：基型（input.type）→ contentType 细分 → error/denied 覆盖。 */
export const resolveVariant = (toolName: string, toolResult?: ToolResult | null): ToolVariantKind => {
  const input = getToolConfig(toolName).input;
  let kind = TOOL_VARIANTS.get(input.type);
  if (!kind) return 'collapsible'; // 未登记的 input.type 按可折叠兜底（覆盖单测仍会点名）
  if (input.type === 'collapsible' && input.contentType) {
    kind = COLLAPSIBLE_KINDS.get(input.contentType) ?? kind;
  }
  const status = deriveStatus(toolResult);
  if ((status === 'error' || status === 'denied') && kind !== 'plan') return 'error';
  return kind;
};

/** Checklist 的进度三元组：done 数、总数、百分比（四舍五入；空表 = 0/0）。 */
export const checklistProgress = (todos: ReadonlyArray<TodoItem>) => {
  const total = todos.length;
  const done = todos.filter((todo) => todo.status === 'completed').length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return {
    done,
    total,
    percent,
    /** SSOT demo 同款：`3/5 · 60%`。 */
    label: `${done}/${total} · ${percent}%`,
    /** SSOT demo 同款：`Checklist 进度 60%`。 */
    ariaLabel: `Checklist 进度 ${percent}%`,
  };
};

// ---------------- diff 变体的数据映射（逻辑层 DiffLine → SSOT 行词表/徽标） ----------------

/** SSOT diff 行词表（demo 另有 hunk/ctx 两态，calculateDiff 只产 add/del）。 */
export type DiffRow = { kind: 'add' | 'del' | 'ctx' | 'hunk'; text: string };

/** 逻辑层的 DiffLine（added/removed）→ SSOT 行词表。 */
export const rowsFromDiffLines = (lines: ReadonlyArray<DiffLine>): DiffRow[] =>
  lines.map((line) => ({
    kind: line.type === 'added' ? 'add' : 'del',
    text: line.content,
  }));

/** 由 DiffLine 计数（summarizeDiff 复用，DiffStatsBadge 同源）出的头部徽标统计。 */
export const badgesFromDiffLines = (lines: ReadonlyArray<DiffLine>): DiffStats => summarizeDiff([...lines]);
