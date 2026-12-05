// src/m3x/fixture/stress.ts —— 压力装置态（l2.stress，§7.5 任务 3.8）的数据工厂。
// 固定装置专用，不入产品：验证真实用户的长标题、几百个会话不会把界面挤坏（W5 四类归零线）。
// 数据确定：不取随机数、不取时间，同一 kind 每次产出逐字节一致。
import { toConstellationVM, type ConstellationVM } from '@/m3x/viewmodels'
import type { DemoChatMessage } from '@/m3x/fixture/chatDemo'
import type { LLMProvider, Project, ProjectSession } from '@/shared/types'

export const STRESS_KINDS = ['sessions50', 'sessions200', 'longTitles', 'english', 'emoji'] as const
export type StressKind = (typeof STRESS_KINDS)[number]

// 单项目 → toConstellationVM(…, 0, { total: 1 }) 落 placeProject(0, 1) 即手摆槽位 0；
// 会话不传持久化布局 → 逐个走 nextNodePlacement(i + 1)，SSOT L2299 的落位公式
// （nx = 12+(n×9)%60、ny = 18+(n×13)%58）因此被真实压到。节点大量互相叠压是既定行为：
// 判据只查 W5 四类、不查节点相切（补充说明 §2）。
const toWorld = (name: string, sessions: ProjectSession[]): ConstellationVM[] => [
  toConstellationVM(
    { projectId: 'stress', displayName: name, fullPath: '/demo/stress', sessions } satisfies Project,
    0,
    { isRunning: () => false, attention: new Set<string>(), total: 1 },
  ),
]

// sessions50 / sessions200 的会话表：messageCount 取 0–1234 之间按 i 的确定分布；
// 约五分之一带 unread（1–99），其余不带。
const numberedSessions = (count: number): ProjectSession[] =>
  Array.from({ length: count }, (_, i): ProjectSession => ({
    id: `stress-${i}`,
    title: `会话 ${i + 1}`,
    provider: 'claude' as LLMProvider,
    messageCount: (i * 137) % 1235,
    unread: i % 5 === 0 ? (i % 99) + 1 : 0,
  }))

// longTitles：48 个汉字的长名 / 42 个汉字的标题（PROP-004 的中文压力形态）
const LONG_NAME_CJK = '超长项目名称'.repeat(8) // 48 汉字
const LONG_TITLE_CJK = '超长项目名称'.repeat(7) // 42 汉字

// english：80 个字符的单个不可断长词（PROP-004 的英文形态，同 V-31 探针）；
// 标题一半是不可断长词 ×3（PROP-005），一半是带空格、可在词界换行的普通英文长句。
const LONG_WORD = 'w'.repeat(80)
const UNBREAKABLE_TITLE = 'supercalifragilisticexpialidocious'.repeat(3)
const ORDINARY_TITLE =
  'Deterministic stress fixture sentence with many ordinary words that wraps at spaces like a real chat title'

// emoji：11 个 emoji × 4 = 44 字符的项目名；标题 emoji 与中文混排、各 40 字符以上。
const EMOJI = ['🚀', '🌟', '🎨', '🧩', '💡', '🔥', '🌈', '🍀', '🦊', '🍕', '🎉'] as const
const EMOJI_NAME = [...EMOJI, ...EMOJI, ...EMOJI, ...EMOJI].join('')
const emojiTitle = (i: number) => `会话${i + 1} ${EMOJI.join('')} 星尘闪烁 ${EMOJI.join('')} 调色板 ${EMOJI.join('')}`

// 6 个会话的小表：仅标题按 kind 变化（unread / messageCount 不在补充说明的这张表里，留缺省）。
const titledSessions = (title: (i: number) => string): ProjectSession[] =>
  Array.from({ length: 6 }, (_, i): ProjectSession => ({ id: `stress-${i}`, title: title(i), provider: 'claude' as LLMProvider }))

/** 压力世界的唯一入口：kind → 单项目星座数组（固定装置只渲染它，不掺任何演示数据）。 */
export function makeStressWorld(kind: StressKind): ConstellationVM[] {
  switch (kind) {
    case 'sessions50':
      return toWorld('压力测试', numberedSessions(50))
    case 'sessions200':
      return toWorld('压力测试', numberedSessions(200))
    case 'longTitles':
      return toWorld(LONG_NAME_CJK, titledSessions(() => LONG_TITLE_CJK))
    case 'english':
      return toWorld(LONG_WORD, titledSessions((i) => (i < 3 ? UNBREAKABLE_TITLE : ORDINARY_TITLE)))
    case 'emoji':
      return toWorld(EMOJI_NAME, titledSessions(emojiTitle))
  }
}

// ---------------- 任务 5.9：压力转录装置（l0.chat-stress，固定装置专用、不入产品） ----------------

// 转录压力档白名单（与 STRESS_KINDS 分开：world 档由 geometry stress.spec 全档迭代，
// 转录档只做渲染冒烟，不进 geometry——子计划任务 9 Step 1 的判据即冒烟）。
export const STRESS_TRANSCRIPT_KINDS = ['msgs500', 'longWords', 'bigDiff'] as const
export type StressTranscriptKind = (typeof STRESS_TRANSCRIPT_KINDS)[number]

// 确定性时钟：消息时间戳逐字节一致（makeStressWorld 同款纪律——不取随机数、不取时间）。
const transcriptAt = (i: number) => `2026-12-01T10:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}Z`

// msgs500 的用户话轮文本（12 条循环；内容取自真实迁移语气的普通句子，不含演示卡字段）。
const STRESS_USER_LINES = [
  '帮我看看这轮的报错栈，怀疑是流式分页的边界条件',
  '把这个函数拆成两个，命名按现有词表来',
  '跑一下测试再说，我先去倒杯水',
  '上一条 diff 的第 3 段改回原样，其余保留',
  '终端里 npm test 卡住了，帮我看看是不是端口占用',
  '把这个结论记到项目记忆里',
  'grep 一下还有哪里直接读了 layout 文件',
  '顺手把 README 的这段过时描述删了',
  '刚才的重跑过了，看下耗时分布',
  '这个报错在本地复现不了，帮我在隔离实例里试一次',
  '先别动主分支，开个分支做',
  '把这两处的文案统一成同一个词',
] as const

// msgs500 的助手文本话轮（6 条循环）。
const STRESS_ASSISTANT_LINES = [
  '收到，先复现再看栈。',
  '定位到了：滚动容器在分页插入时丢了锚点，补一个锚点保持。',
  '测试全绿，diff 已按你说的第 3 段还原。',
  '端口 5175 被一个残留的 Vite 占着，清掉了。',
  '已记入项目记忆。',
  '分支 `fix/stress-transcript` 已建，改动都在上面。',
] as const

// msgs500 的工具行模板：三种常态（读文件 / 跑命令 / 编辑）+ 每 50 条一个出错卡（tc-bad 变体）。
const stressToolMessage = (i: number): DemoChatMessage => {
  const mod = i % 50
  if (mod === 7) {
    // 工具出错卡（tc-bad 变体）：真实数据形态 = toolResult.isError（variants.deriveStatus 的
    // error 分支）；demoCard 的徽标链与之一致（MsgAi 的 tc-bad 呈现路径）。
    return {
      type: 'assistant',
      isToolUse: true,
      toolName: 'Bash',
      toolId: `stress-bash-${i}`,
      timestamp: transcriptAt(i),
      toolInput: { command: 'npm run typecheck', cwd: '/demo/stress' },
      toolResult: { content: `TS2322: Type '"x"' is not assignable to type 'number'. (stress round ${i})`, isError: true },
      demoCard: {
        ic: 'i-sqterm',
        sub: ' npm run typecheck',
        badge: { kind: 'bad', label: '出错' },
        out: [`TS2322: Type '"x"' is not assignable to type 'number'. (stress round ${i})`],
      },
    }
  }
  if (mod === 13) {
    return {
      type: 'assistant',
      isToolUse: true,
      toolName: 'Read',
      toolId: `stress-read-${i}`,
      timestamp: transcriptAt(i),
      toolInput: { file_path: `src/modules/stress/Module${i}.ts` },
      toolResult: { content: `读取完成 · ${40 + (i % 90)} 行` },
      demoCard: {
        ic: 'i-file',
        sub: ` src/modules/stress/Module${i}.ts`,
        badge: { kind: 'ok', label: `${40 + (i % 90)} 行` },
        out: [`读取完成 · ${40 + (i % 90)} 行`],
      },
    }
  }
  return {
    type: 'assistant',
    isToolUse: true,
    toolName: 'Edit',
    toolId: `stress-edit-${i}`,
    timestamp: transcriptAt(i),
    toolInput: { file_path: `src/modules/stress/Module${i}.ts` },
    toolResult: { content: '已应用' },
    demoCard: {
      ic: 'i-edit',
      sub: ` src/modules/stress/Module${i}.ts`,
      diffBadges: [{ add: '+2', del: '−1' }],
      badge: { kind: 'ok', label: '已应用' },
      diff: [
        { kind: 'hunk', text: `@@ -1,7 +1,8 @@ (stress ${i})` },
        { kind: 'ctx', text: 'export function anchor() {' },
        { kind: 'del', text: '  return null' },
        { kind: 'add', text: '  return anchorRef.current' },
        { kind: 'ctx', text: '}' },
      ],
    },
  }
}

/** 压力转录的唯一入口：kind → 消息数组（固定装置只渲染它；消息形状 = chatDemo 同款）。 */
export function makeStressTranscript(kind: StressTranscriptKind): DemoChatMessage[] {
  switch (kind) {
    case 'msgs500': {
      // 500+ 条混合消息：文本话轮与工具行交替，每 50 条一个出错卡（tc-bad）。
      const messages: DemoChatMessage[] = []
      for (let i = 0; i < 504; i++) {
        if (i % 6 === 0) {
          messages.push({ type: 'user', content: STRESS_USER_LINES[(i / 6) % STRESS_USER_LINES.length | 0], timestamp: transcriptAt(i) })
        } else if (i % 3 === 1) {
          messages.push({ type: 'assistant', content: STRESS_ASSISTANT_LINES[i % STRESS_ASSISTANT_LINES.length], timestamp: transcriptAt(i) })
        } else {
          messages.push(stressToolMessage(i))
        }
      }
      return messages
    }
    case 'longWords': {
      // 不可断长词（PROP-004 的英文形态在转录里的呈现）：正文、工具输出与标题三处都压。
      const longWord = 'w'.repeat(80)
      const longToken = 'supercalifragilisticexpialidocious'.repeat(3)
      return [
        { type: 'user', content: `这段日志帮我看下：${longWord}`, timestamp: transcriptAt(0) },
        {
          type: 'assistant',
          content: `查到了，来源是构建产物里的 ${longToken}，按词界断不开是预期形态（V-31 的 SSOT 有意形态不报）。`,
          timestamp: transcriptAt(1),
        },
        {
          type: 'assistant',
          isToolUse: true,
          toolName: 'Grep',
          toolId: 'stress-longword-grep',
          timestamp: transcriptAt(2),
          toolInput: { pattern: longWord },
          toolResult: { content: `dist/stress.bundle.js:${longWord}` },
          demoCard: {
            ic: 'i-search',
            sub: ` ${longWord}`,
            badge: { kind: 'ok', label: '1 处' },
            out: [`dist/stress.bundle.js:${longWord}`],
          },
        },
        { type: 'user', content: longToken, timestamp: transcriptAt(3) },
        { type: 'assistant', content: longWord.concat(longToken), timestamp: transcriptAt(4) },
      ]
    }
    case 'bigDiff': {
      // 千行 diff：一个 Edit 卡带 ≥1000 行的 .dl 数据（add/del 交替、少量上下文行）。
      const diff: NonNullable<DemoChatMessage['demoCard']>['diff'] = Array.from({ length: 1024 }, (_, row) => {
        const mod = row % 8
        if (mod === 0) return { kind: 'hunk' as const, text: `@@ -${row + 1},8 +${row + 1},9 @@ stress bigDiff` }
        if (mod === 1) return { kind: 'del' as const, text: `const legacy${row} = readLegacy(${row})` }
        if (mod === 2) return { kind: 'add' as const, text: `const modern${row} = readModern(${row})` }
        return { kind: 'ctx' as const, text: `  // ctx line ${row}` }
      })
      return [
        { type: 'user', content: '把这份千行 diff 完整渲染出来，验证大 diff 不挤坏卡片', timestamp: transcriptAt(0) },
        {
          type: 'assistant',
          isToolUse: true,
          toolName: 'Edit',
          toolId: 'stress-bigdiff-edit',
          timestamp: transcriptAt(1),
          toolInput: { file_path: 'src/stress/bigDiff.ts' },
          toolResult: { content: '已应用' },
          demoCard: {
            ic: 'i-edit',
            sub: ' src/stress/bigDiff.ts',
            diffBadges: [{ add: '+256', del: '−128' }],
            badge: { kind: 'ok', label: '已应用' },
            diff,
          },
        },
        { type: 'assistant', content: '渲染完成，滚动与开合行为见冒烟判据。', timestamp: transcriptAt(2) },
      ]
    }
  }
}
