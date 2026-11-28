// src/m3x/fixture/stress.ts —— 压力装置态（l2.stress，§7.5 任务 3.8）的数据工厂。
// 固定装置专用，不入产品：验证真实用户的长标题、几百个会话不会把界面挤坏（W5 四类归零线）。
// 数据确定：不取随机数、不取时间，同一 kind 每次产出逐字节一致。
import { toConstellationVM, type ConstellationVM } from '@/m3x/viewmodels'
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
