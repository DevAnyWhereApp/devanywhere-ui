// src/m3x/fixture/stress.ts —— 压力装置态（l2.stress，§7.5 任务 3.8）的数据工厂。
// 固定装置专用，不入产品：验证真实用户的长标题、几百个会话不会把界面挤坏（W5 四类归零线）。
// 数据确定：不取随机数、不取时间，同一 kind 每次产出逐字节一致。
import type { TreeModel } from '@/m3x/tools/files/FilesSurface'
import type { DemoGit } from '@/m3x/tools/git/GitSurface'
import { toConstellationVM, type ConstellationVM } from '@/m3x/viewmodels'
import type { DemoChatMessage } from '@/m3x/fixture/chatDemo'
import type { FileStatusCode, LLMProvider, Project, ProjectSession } from '@/shared/types'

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

// ---------------- 工具面压力档（X1-412 第 6 期任务 7：l0.stress-git / l0.stress-files） ----------------
// 三档工具面压力数据（计划任务 7 的 makeStressGit / makeStressFiles，固定装置专用、不入产品）。
// 同上面 makeStressWorld 的纪律：数据确定（不取随机数、不取时间），同一 kind 逐字节一致。
// 边角覆盖（计划 Step 3 原文）：超长路径（git 行 400+ 字符走 .chg .nm 的设计省略；files 树用
// 12 层深链，整条路径 ~180 字符）、长 hash（16 位十六进制，超出 SSOT 样例的 7 位）、
// 没有 expando 内容的深目录（链末端的空组 + 全收起的深组）。

export const TOOL_GIT_STRESS_KINDS = ['changes30', 'commits200'] as const
export type ToolGitStressKind = (typeof TOOL_GIT_STRESS_KINDS)[number]

export const TOOL_FILES_STRESS_KINDS = ['nodes2000'] as const
export type ToolFilesStressKind = (typeof TOOL_FILES_STRESS_KINDS)[number]

// ---------- git：changes30（30 条更改行）与 commits200（生成 200 条、喂表面前截断到 50） ----------

// 十六进制伪 hash（确定性）：取 16 位——比 SSOT 样例的 7 位长（长 hash 边角），同时留出 compact
// 394px 行宽的预算（graph 23px + hash 16×7.2≈115px + 日期 ~35px + 间隙 30px ≈ 203px < 294px 可用）。
// 真实控制器走 git log --pretty=%H（40 位全 hash）：40 位在 compact 需要 ~288px，与 graph/日期同行
// 必然横向溢出——这是设计层缺口（.hash 无省略号，切片 s09 没有 max-width），登记在任务报告的
// 「疑虑清单」走 PROP-004/005 同款 SSOT 修订流程，不在本批数据里硬塞。
const hexHash = (seed: number, len: number): string => {
  const HEX = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < len; i++) out += HEX[(seed * 7 + i * 13) % 16]
  return out
}

// 相对时间（确定性分段：分钟 / 小时 / 天），与 GitSurface 的 .nums 段同形。
const commitDate = (i: number): string =>
  i === 0 ? '刚刚' : i < 60 ? `${i} 分钟前` : i < 1440 ? `${Math.floor(i / 60)} 小时前` : `${Math.floor(i / 720)} 天前`

// 提交信息模板（i % 7 轮转）：混入 90+ 字符的中文长主题与 100+ 字符的英文长主题——
// .commit-row 的信息段是内联 ellipsis（SSOT L1441 同款），任意长度都收在行内。
const commitMessage = (i: number): string => {
  switch (i % 7) {
    case 0: return `fix: 压力样例提交 ${i + 1}（${'块级缓存与流式渲染归一'.repeat(6)}）`
    case 1: return `feat: deterministic stress commit ${i + 1} with a fairly long english subject line that keeps going well past the usual column width`
    case 2: return `chore: 升级依赖批次 ${i + 1}`
    case 3: return `refactor: 抽出模块 ${hexHash(i, 8)} 的公共渲染段`
    case 4: return `test: 补压力用例 ${i + 1}（几何归零线）`
    case 5: return `docs: 修订第 ${i + 1} 篇接入说明`
    default: return `style: 排版微调 ${i + 1}`
  }
}

// 200 条完整提交史（i = 0 最新）。不直接喂表面！
const generateCommits = (count: number): NonNullable<DemoGit['commits']> =>
  Array.from({ length: count }, (_, i) => ({
    hash: hexHash(i + 1, 16),
    message: commitMessage(i),
    date: commitDate(i),
  }))

// 长路径行（.chg .nm 是 flex:1 + min-width:0 + ellipsis，任意长度都收在行内——超长路径边角的载体）。
const LONG_CHANGES_PATH = [
  'stress-changes',
  ...Array.from({ length: 14 }, (_, i) => `segment-${String(i + 1).padStart(2, '0')}-with-long-name`),
  'deeply-nested-stress-fixture-file.tsx',
].join('/')

// 更改行路径族（确定性轮转）：深路径 / 中文路径 / 带空格路径 / 浅短路径。
const changePath = (i: number): string => {
  switch (i % 8) {
    case 0: return `src/modules/area${i}/StressComponent${i}.tsx`
    case 1: return `docs/说明文档/第${i}节-接入指南.md`
    case 2: return `assets/brand images/banner ${i}.png`
    case 3: return `scripts/e2e/stress-${i}.machine.json`
    case 4: return `server/modules/area${i}/stressRoutes${i}.ts`
    case 5: return `README.md`
    case 6: return `src/shared/stressTypes${i}.ts`
    default: return i === 7 ? LONG_CHANGES_PATH : `packages/ui/Field${i}.stories.tsx`
  }
}

const STRESS_STATUS: readonly FileStatusCode[] = ['M', 'A', 'D', 'U']

// nums 段：仿 SSOT 的 +38 −6（U+2212）；U 行给「未跟踪」原文（L1434 同款）。
const changeNums = (i: number, status: FileStatusCode): string | undefined =>
  status === 'U' ? '未跟踪' : i % 3 === 0 ? `+${(i * 13) % 400} −${(i * 7) % 60}` : undefined

const changeRows = (count: number, offset: number): NonNullable<DemoGit['staged']> =>
  Array.from({ length: count }, (_, k) => {
    const i = offset + k
    const status = STRESS_STATUS[i % 4]!
    return { path: changePath(i), status, nums: changeNums(i, status) }
  })

// 分支 / worktree 样例（形状与 DEMO_GIT 一致，压力态只换名字——W5 审计压的是行家族，这两族
// 各 3 行只负责把四视图填成非空）。
const STRESS_BRANCHES: DemoGit['localBranches'] = [
  { name: 'feat/stress-tools', current: true, mark: '当前 · ↑12↓3', deletable: true, menuSub: '↑12↓3 origin' },
  { name: 'main', mark: '落后 3', switchable: true },
  { name: 'release/stress', switchable: true },
]
const STRESS_WORKTREES: DemoGit['worktrees'] = [
  { key: 'main', icon: 'i-folder', name: 'main', path: '…/devanywhere-ui', main: true, current: true },
  { key: 'stress-tools', icon: 'i-branch', name: 'feat/stress-tools', path: '…/worktrees/stress-tools', current: true, canMerge: true, canRemove: true },
  { key: 'stress-locked', icon: 'i-lock', name: 'stress-locked', path: '…/worktrees/stress-locked', locked: true, canOpen: true, canMerge: true, mergeDisabled: true },
]

/** git 压力档唯一入口：kind → 喂给 GitSurface 的演示数据。
 *  commits200 的截断落点（计划任务 7 Interfaces 原文口径）：先生成 200 条提交，**喂给表面之前**
 *  截断到 50——模拟控制器 `RECENT_COMMITS_LIMIT = 50`（src/modules/git-panel/hooks/
 *  useGitPanelController.ts:10、:569）的输出口径；截断之后的 DemoGit 才是「控制器会交给表面」的
 *  形状。表面层不许再截断、也不引入虚拟化（Review Focus 5）；表面拿到多少就渲染多少。 */
export function makeStressGit(kind: ToolGitStressKind): DemoGit {
  switch (kind) {
    case 'changes30':
      // 30 条更改行 = 已暂存 12 + 未暂存 18（stress.spec.ts 的 CHANGES30_ROWS 钉的就是它）。
      return {
        branch: 'feat/stress-tools',
        aheadBehind: '↑12↓3',
        remoteName: 'origin',
        staged: changeRows(12, 0),
        changes: changeRows(18, 12),
        commits: generateCommits(200).slice(0, 3),
        localBranches: STRESS_BRANCHES,
        remoteBranches: ['origin/main', 'origin/feat/stress-tools'],
        worktrees: STRESS_WORKTREES,
      }
    case 'commits200':
      return {
        branch: 'feat/stress-tools',
        aheadBehind: '↑12↓3',
        remoteName: 'origin',
        staged: changeRows(2, 0),
        changes: changeRows(3, 2),
        // 截断落点：生成 200 → slice(0, 50)。stress.spec.ts 断言 history 视图渲染行数 = 50。
        commits: generateCommits(200).slice(0, 50),
        localBranches: STRESS_BRANCHES,
        remoteBranches: ['origin/main', 'origin/feat/stress-tools'],
        worktrees: STRESS_WORKTREES,
      }
  }
}

// ---------- files：nodes2000（精确 2000 个节点的树，组 id = 路径，与 FilesSurface 的树模型同构） ----------

// 深链的逐层段名（字符数按 300px 树宽 + 每层 18px 缩进的行内文本预算递减，见 tests/design-geometry/
// stress.spec.ts 的口径注记；全部显式字符串、无运行期拼算）。12 层全展开 + 末端文件：
// 整条路径 183 字符（超长路径边角），而每一行都仍在自己那层的预算内——设计对「深路径」的
// 展示能力就这样被真实压到。
const CHAIN_SEGMENTS: readonly string[] = [
  'stress-root-area-long-segment',   // 29 —— d0 组头预算 ~34 字符
  'second-level-longer-name',        // 24 —— d1 ~31
  'third-level-segment',             // 19 —— d2 ~28
  'fourth-level-seg',                // 16 —— d3 ~25
  'fifth-level-seg',                 // 15 —— d4 ~23
  'fifth-level-seg',                 // 15 —— d5 ~20
  'seventh-seg',                    // 11 —— d6 ~17
  'eighth-seg',                     // 10 —— d7 ~14
  'ninth-seg',                      //  9 —— d8 ~12
  'ten-seg',                        //  7 —— d9 ~9
  'penult',                         //  6 —— d10 ~6
  'end',                            //  3 —— d11 ~3
] as const
const CHAIN_ROOTS: readonly string[] = ['stress-area-alpha-root-segment', 'stress-area-beta-root-segment', 'stress-area-gamma-root-segment', 'stress-area-delta-root-segment'] as const
const CHAIN_LEAF = 'x.ts' // d12 文件预算 ~28px，4 字符收在行内

// 全展开深链：12 层组（组 id = 整条路径）+ 末端文件 + 一个「没有 expando 内容」的深空目录
// （作为第 10 层组（下标 9）的子节点、自身在 d10、无 children——组头有折叠钮但没有可展开的内容）。
const buildChain = (root: string): TreeModel => {
  let current: TreeModel = { kind: 'file', path: `${root}/${CHAIN_SEGMENTS.join('/')}/${CHAIN_LEAF}`, name: CHAIN_LEAF }
  for (let d = CHAIN_SEGMENTS.length - 1; d >= 0; d--) {
    const id = d === 0 ? root : `${root}/${CHAIN_SEGMENTS.slice(1, d + 1).join('/')}`
    const children: TreeModel[] = [current]
    if (d === 9) children.unshift({ kind: 'group', id: `${id}/tip`, name: 'tip', children: [] })
    current = { kind: 'group', id, name: CHAIN_SEGMENTS[d]!, children }
  }
  return current
}

// 深链组 id 的收集（openGroups 用：整条链全展开）。
const chainGroupIds = (root: string): string[] =>
  CHAIN_SEGMENTS.map((_, d) => (d === 0 ? root : `${root}/${CHAIN_SEGMENTS.slice(1, d + 1).join('/')}`))

// 行内文本预算的安全上限（d0 文件行 ~37 字符），长短混排不越线。
const wideName = (i: number): string => {
  const pad = String(i).padStart(4, '0')
  switch (i % 7) {
    case 0: return `long-name-row-${pad}.module.css`          // 29
    case 1: return `widget-${i}.ts`                            // 短
    case 2: return `组件-表格-行-${i}.tsx`                       // CJK（≤15 汉字预算）
    case 3: return `bundle.min.${i}.js`                        // 多点扩展名
    case 4: return `pretty-long-stress-fixture-${pad}.svg`     // 34
    case 5: return `Config${i}Options.json`                    // 驼峰
    default: return `README-${pad}.md`
  }
}
const longTopName = (i: number): string => {
  const pad = String(i).padStart(4, '0')
  const SHAPES = [
    `a-very-long-fixture-name-${pad}.md`,          // 31
    `lengthy-stress-fixture-file-${pad}.txt`,      // 34
    `another-descriptive-top-file-${pad}.json`,    // 34
    `wide-shallow-area-long-name-${pad}.tsx`,      // 33
  ] as const
  return SHAPES[i % SHAPES.length]!
}

const fileList = (parent: string, count: number, nameOf: (i: number) => string): TreeModel[] =>
  Array.from({ length: count }, (_, i) => {
    const name = nameOf(i)
    return { kind: 'file', path: parent === '' ? name : `${parent}/${name}`, name }
  })

const makeGroup = (parent: string, name: string, children: TreeModel[]): TreeModel => ({
  kind: 'group',
  id: parent === '' ? name : `${parent}/${name}`,
  name,
  children,
})

export type StressFilesDemo = {
  tree: readonly TreeModel[]
  openGroups: readonly string[]
  selectedPath: string | null
}

/** files 压力档唯一入口：kind → 喂给 FilesSurface 演示模式的树。
 *  构成（精确 2000 节点 = 组头 + 文件行，stress.spec.ts 用 .trow 的 DOM 总数钉住）：
 *  - 4 条全展开深链 ×（12 组 + 1 文件 + 1 深空目录）= 56（超长路径 ~183 字符 / 深目录边角）；
 *  - 3 个宽组 ×（1 组头 + 140 文件）= 423（长短混排、CJK、多点扩展名的可见行）；
 *  - 1 个长名组 ×（1 + 30）= 31（贴近预算上限的浅层长名）；
 *  - 收起区：70 组 ×（1 + 20）+ 1 组 ×（1 + 16）= 1487（DOM 全量渲染、display:none 的深目录，
 *    渲染层不做任何虚拟化/截断——这正是要压的点）；
 *  - 3 个顶层散文件。合计 56 + 423 + 31 + 1487 + 3 = 2000。 */
export function makeStressFiles(kind: ToolFilesStressKind): StressFilesDemo {
  switch (kind) {
    case 'nodes2000': return buildNodes2000()
  }
}

const buildNodes2000 = (): StressFilesDemo => {
  const chains: TreeModel[] = CHAIN_ROOTS.map((root) => buildChain(root))
  const chainIds = CHAIN_ROOTS.flatMap(chainGroupIds)
  const wide = ['wide-area-one', 'wide-area-two', 'wide-area-three'].map((name, g) =>
    makeGroup('', name, fileList(name, 140, (i) => wideName(g * 50 + i))),
  )
  const longTop = makeGroup('', 'long-name-area', fileList('long-name-area', 30, longTopName))
  const loose: TreeModel[] = [
    { kind: 'file', path: 'README.md', name: 'README.md' },
    { kind: 'file', path: 'package.json', name: 'package.json' },
    { kind: 'file', path: 'vite.config.ts', name: 'vite.config.ts' },
  ]
  const structured = [...chains, ...wide, longTop, ...loose]
  const countEntries = (nodes: readonly TreeModel[]): number =>
    nodes.reduce((sum, n) => sum + 1 + (n.kind === 'group' ? countEntries(n.children) : 0), 0)
  let remaining = 2000 - countEntries(structured)
  const collapsed: TreeModel[] = []
  while (remaining > 1) {
    const name = `collapsed-area-${String(collapsed.length + 1).padStart(2, '0')}`
    const take = Math.min(20, remaining - 1)
    collapsed.push(makeGroup('', name, fileList(name, take, (i) => `hidden-row-${String(i).padStart(4, '0')}.ts`)))
    remaining -= take + 1
  }
  return {
    tree: [...structured, ...collapsed],
    openGroups: [...chainIds, 'wide-area-one', 'wide-area-two', 'wide-area-three', 'long-name-area'],
    selectedPath: null,
  }
}
