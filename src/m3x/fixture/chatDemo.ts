// src/m3x/fixture/chatDemo.ts —— 与 SSOT 演示转录（design-X1-refine-412.html L1181–1253）
// 逐字对应的 fixture 消息数据（任务 5.2）。消息形状对齐 useChatMessages 的 ChatMessage；
// 工具卡的 SSOT 呈现字段经 demoCard 附加值携带（ChatMessage 的 index signature），
// DOM 层（MsgAi）按它逐字渲染——「对账证明的是渲染路径」：msg-user / .md / msg-actions 走
// 真实管线（Md = ReactMarkdown + SSOT 切片样式 + 任务 1 的语法主题），工具卡的
// input→变体注册表映射随任务 5.3 的 variants.ts 接管，届时 demoCard 退役。
// settled 态（Review Focus 1）：fixture 消息不带流式计时器，W4 定格帧与对账截图期间
// 没有任何 pending 段。
import type { ChatMessage } from '@/shared/types'
import type { DemoToolCard } from '@/m3x/chat/Transcript'

export type DemoChatMessage = ChatMessage & {
  demoCard?: DemoToolCard
  /** SSOT rich-more 组（L1206–1251）：「更早的工具卡」在 compact 收进折叠组。 */
  demoRichMore?: boolean
}

const at = (minutes: number) => `2026-11-30T09:${String(minutes).padStart(2, '0')}:00Z`

export const CHAT_DEMO_MESSAGES: DemoChatMessage[] = [
  {
    type: 'user',
    content: 'composer 里流式渲染 Markdown 时整块高度抖动，先把 settled/pending 分段缓存做掉',
    timestamp: at(0),
  },
  {
    type: 'assistant',
    content: '收到。先看一下 `StreamingMarkdown` 的渲染路径，定位每次全量重渲染的位置。',
    timestamp: at(1),
  },
  {
    type: 'assistant',
    isToolUse: true,
    toolName: 'Read',
    toolId: 'demo-read',
    timestamp: at(2),
    toolInput: { file_path: 'src/modules/chat/StreamingMarkdown.tsx' },
    toolResult: { content: '读取完成 · 128 行 · 3.1 KB' },
    demoCard: {
      ic: 'i-file',
      sub: ' src/modules/chat/StreamingMarkdown.tsx',
      badge: { kind: 'ok', label: '128 行' },
      cmd: 'export function renderStream(container, message) { … }',
      out: ['读取完成 · 128 行 · 3.1 KB'],
    },
  },
  {
    type: 'assistant',
    isToolUse: true,
    toolName: 'Grep',
    toolId: 'demo-grep',
    timestamp: at(3),
    toolInput: { pattern: 'renderMarkdown\\(' },
    toolResult: { content: 'src/modules/chat/StreamingMarkdown.tsx:38\nsrc/modules/chat/MessageList.tsx:112\ntests/chat/stream.spec.ts:26' },
    demoCard: {
      ic: 'i-search',
      sub: ' renderMarkdown\\(',
      badge: { kind: 'ok', label: '7 处' },
      out: [
        'src/modules/chat/StreamingMarkdown.tsx:38',
        'src/modules/chat/MessageList.tsx:112',
        'tests/chat/stream.spec.ts:26',
      ],
    },
  },
  {
    type: 'assistant',
    isToolUse: true,
    toolName: 'Edit',
    toolId: 'demo-edit',
    timestamp: at(4),
    toolInput: { file_path: 'StreamingMarkdown.tsx' },
    toolResult: { content: '已应用' },
    demoRichMore: true,
    demoCard: {
      ic: 'i-edit',
      sub: ' StreamingMarkdown.tsx',
      diffBadges: [{ add: '+6', del: '−2' }],
      badge: { kind: 'ok', label: '已应用' },
      diff: [
        { kind: 'hunk', text: '@@ -38,6 +38,10 @@ export function renderStream(' },
        { kind: 'del', text: '  const html = renderMarkdown(message.fullText);' },
        { kind: 'del', text: '  container.innerHTML = html;' },
        { kind: 'add', text: '  const blocks = splitBlocks(message.fullText);' },
        { kind: 'add', text: '  const closed = blocks.slice(0, -1);' },
        { kind: 'add', text: '  const open = blocks.at(-1);' },
        { kind: 'ctx', text: ' ' },
        { kind: 'add', text: '  closed.forEach(commitBlock);' },
        { kind: 'add', text: '  if (open) renderBlock(container, open);' },
      ],
    },
  },
  {
    type: 'assistant',
    isToolUse: true,
    toolName: 'Checklist',
    toolId: 'demo-checklist',
    timestamp: at(5),
    toolInput: { title: '流式抖动修复计划' },
    demoRichMore: true,
    demoCard: {
      ic: 'i-checklist',
      sub: ' 流式抖动修复计划',
      badge: { kind: 'ok', label: '3/5' },
      todos: [
        { state: 'done', text: '拆分 settled / pending 块', tag: '完成' },
        { state: 'done', text: '已关闭块 memo 缓存', tag: '完成' },
        { state: 'done', text: '边界回退渲染等价', tag: '完成' },
        { state: 'doing', text: '基准测试防回归', tag: '进行中' },
        { state: 'todo', text: '更新 changelog', tag: '待办' },
      ],
      wavy: { value: 60, label: '3/5 · 60%', ariaLabel: 'Checklist 进度 60%' },
    },
  },
  {
    type: 'assistant',
    isToolUse: true,
    toolName: 'ExitPlanMode',
    toolId: 'demo-plan',
    timestamp: at(6),
    toolInput: { plan: '块级缓存方案' },
    demoRichMore: true,
    demoCard: {
      ic: 'i-checklist',
      plan: {
        title: 'Plan · 块级缓存方案',
        items: [
          'splitBlocks 按空行切段，末段 = pending 开放块',
          'closed 段逐一 commitBlock（memo 命中不重排）',
          '仅开放块随流式增量 renderBlock',
        ],
      },
    },
  },
]
