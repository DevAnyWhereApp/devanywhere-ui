# X1-412 第 5 期（Chat）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建成 Chat 面的展示层——Markdown 管线接入、转录行、工具卡全家族、权限横幅与交互式面板、排队/转向/定时/附件、思考指示器、Composer 全套、消息动作与 `/cost`、异常与瞬态（WS 断线、会话 404、空转录、长转录）、第二批补稿的 Chat 部分（计划 §7.5 第 5 期，R01–R05）。

**Architecture:** **逻辑层原样复用，展示层重建**。`src/modules/chat/**` 的 hooks（`useChatComposerState`、`useChatSessionState`、`useScheduledMessages`、`useSessionStore`…）与注册表（`toolConfigs`、`permissionPanelRegistry`）是行为事实源，本期一字不改地继续驱动；`src/m3x/chat/**` 新建 SSOT DOM 的 React 移植（转录、工具卡、permcard、composer、指示器），把旧展示组件（`MessageComponent`、`ChatComposer`、`ToolRenderer` 的 DOM 层…）替换出去。固定装置的演示转录**经真实渲染路径**吃一份与 SSOT 演示逐字对应的 fixture 消息数据——对账证明的是"我们的组件在真实管线下产出 SSOT 的 DOM"，不是静态快照（第 3 期 Architecture 同款原则；纯静态补稿标记的移植仅限 C24 空态卡，已有先例 `C24EmptyChatPane`）。

**Tech Stack:** React 18 + TypeScript、@playwright/test 1.65.1、vitest、react-dropzone（既有依赖，`useChatComposerState.ts:708` 在用）。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §7.5 第 5 期表（范围/来源/判据，本子计划不得改动这三样）；SSOT = `design-proposals/m3x/design-X1-refine-412.html`；补稿 = `design-X1-412-sup-01.html`（C02、C10、C24 状态已在，CP2 批准；C03–C09、C11–C16 本期按 §5.2 补稿通道新增，先评审后施工）。

**SSOT 行号核实记录（2026-11-30 重勘：第 2 期修订 + CP3 修订的两段式位移已机械重勘——draft ≤160 不动、161–820 +1、≥821 +2，锚点抽查过；执行者开工前照此再核一遍）：**

| 区域 | 上位计划引用 | 实测现行行号 |
|---|---|---|
| `#pane-chat` / `#transcript` | — | L1179 / L1181（转录区止于 L1255） |
| 转录行 5.1/5.2 | L1186–1250、L1177–1252 | `#btnLoadEarlier` L1182；msg-user L1183–1186（u-actions L1184–1185：fork L1185、编辑并重发 L1186）；msg-ai L1189–1245（md L1192、msg-actions L1193–1194、toolcard 实例 L1197 起）；`#msgStream` L1248–1251 |
| 工具卡 5.3 | L307–360 | CSS `.toolcard` L307–321、diff L326–337、Checklist+wavy L339–351、`.plan-card` L357–358（**未漂移**） |
| permcard 5.4 | L362–374、L1260–1270 | CSS L362–374（未漂移）；标记 `#permPending` **L1263–1273** |
| 排队/转向/附件 5.5 | L1277–1335 | qcard CSS L433–435、steer-card CSS L437；标记 comp-top **L1260–1277**（steerArea L1261、qcard L1262、attRow L1276–1276） |
| 思考指示器 5.6 | L388–394、L2474–2479 | CSS L388–394、标记 L1258（**未漂移**）；JS `indStart`/`indStop` **L2478–2483**；Esc 第⑥条 L2873 |
| Composer 5.7 | L1277–1335 | 全区 **L1259–1340**：comp-top L1260、inputcard L1280、`#ta` L1281、comp-tools L1282、splitbtn L1283–1293（schedMenu L1287–1291）、btnSlash+slashMenu L1296–1311、btnAttach L1314、tokenChip L1315、modelChip+modelMenu L1316–1326、permChip+permMenu L1329–1336 |
| msg-actions / cost 5.8 | — | CSS L301–304；copy JS L2430–2432；`#dlgCost` **L1715–1726** |
| 杂项 | L1173 附近 | `#bubbleDemoBtn` L1173（未漂移）；compact comp-tools 两行 order L954–963；代码令牌 `.ed-code .ln/.k/.s/.c` L522–524；键盘监听 L2860、Esc 分支 L2866–2884 |
| sup-01（data-sup 实测） | — | `c02-picker` 标记 L1544；`c10-question` L1638；`c10-elicitation` L1659；`sup-empty-chat` L1525；`sup-empty-transcript` L1534。**C15（WS 断线）不在 sup-01**——本期新画 |

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改；DOM 契约（§4.2）：ID 与 class 名不改，动态内容以 SSOT 的 JS 模板/静态标记为准。
- **逻辑层禁改**：`src/modules/chat/hooks/**`、`utils/**`、`tools/configs/**` 与 `src/modules/chat/tests/**` 的行为测试不动（§7.5 各行判据点名的 `streamingMarkdown*`、`permissionPromptReplay`、`composerQueuedFollowUps`、`composerSteering`、`transcriptStreamingRerenders` 全绿是硬门禁）；主题派生（任务 1）按锁定范围替换，其主题断言测试随新映射更新，机制断言（注入元素 id）保留。
- **文件所有权（§7.7）**：本期实现代理只写 `src/m3x/chat/**`；`App.tsx`、`src/m3x/shell/{ImmersiveLayer,keyboard}.ts(x)`、`src/m3x/fixture/{states.tsx,stress.ts}` 三类接线/共享文件只做本计划显式登记的 scoped 追加（见各任务），与第 6/7 期并行时由集成者串行改、rebase 解冲突。
- **共享文件只追加**：`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`X1-412-DEVIATIONS.md`、`src/m3x/viewmodels.ts`、两份 i18n 语言包（`src/modules/i18n/locales/{en,zh-CN}/chat.json` 追加键，成对补）。
- 对账豁免只引用 `X1-412-DEVIATIONS.md` 已批准编号；`visibleOnly` 口径**只对补稿件状态**（states.ts L21–26 既有约定）。
- Esc 链纪律（第 3 期任务 7 复审裁定）：已由 React 状态持有的层，Esc 必须经状态回调关闭（`handlers.onDialogClose` 同款），摘类会失配复活；classList 即状态的层（`.menu.open`/`.fabmenu.open`）维持 DOM 检测。新 composer 的菜单必须继续走 `src/m3x/ui/Menu` 的 `.menu.open` 约定。
- 补稿件状态机制（PROP-007 既有裁定）：对应状态成立时 App 在 `#canvas` 上如实设置同名 `data-sup` 属性，CSS 一字不改（`src/m3x/shell/supState.ts`）。
- npm install 一律 `HUSKY=0`；服务端全量测试不与其它重活并行（V-27）；全量 parity 用 `--workers=2`（第 3 期裁定：4 workers 引擎 spec 轮转超时）。
- 文案：本期 DOM 内静态中文逐字取自 SSOT/补稿件（沿用第 3 期裁定①，i18n 键位成对追加、en 文案同键补齐）。
- 每个任务收尾：全绿（`npm run test:client` + 该任务新增对账/单测）→ commit（conventional 中文 message）。
- 补稿新增（C03–C09、C11–C16）先走 §5.2 补稿通道评审、经用户确认后施工；未评审通过的项停在起草态，不算完成。

## Review Focus

1. **流式与定格的相互作用**：`StreamingMarkdown` 的 settled/pending 分段在 W4 定格帧与对账截图期间必须处于静止稳定态（无 pending 段、无计时器）；L0 序列解除沿用第 3 期定格协议——`firstFrame` 两帧 rAF 先行（zoom-frames.spec.ts L40）、装饰归一放在 `getAnimations` 定格**之后**（第 3 期任务 8 实测：先归一会被触发重渲染覆盖）。
2. **键盘规则原样保留 + 层语义变化**：`useChatComposerState.ts:1453-1508` 的 handleKeyDown（Tab 循环权限模式、Ctrl/Cmd+Enter、Shift+Enter、输入法守卫）经新 composer DOM 原样接出；转录/composer 接入后 Esc 链 ①⑥④ 的层语义复审（任务 9），状态持有层接回调。
3. **真实数据形态**：500+ 条转录、超长不可断词、大 diff、超长权限输入 JSON、图片/大附件、en 长文案（394 宽 composer 溢出判据）→ 压力装置 + W5 归零（沿用 V-31 审计排除规则：SSOT 有意形态不报）。
4. **三档 composer 布局**：compact 两行 order 规则（L954–963）与 `.anchor:has(#modelChip)` 等条件选择器在新 DOM 下成立；菜单向上展开（`.menu.up`）在 expanded/medium 的可见性依赖 `overflow-x:visible`（PROP-001 已修订 SSOT，别回退）。
5. **对账口径**：hover/copied 这类瞬态两侧用同一段 interact 定格（`.u-actions`/`.msg-actions` opacity 强制 1；同 l2.node-menu 既有做法）；补稿件状态 visibleOnly + 整画布 + DEV-012 归一集（同 c24-chat 既有口径）。

---

## 执行拓扑（与第 6/7 期并行；期内 SDD 串行派单）

第 3 期裁定：同一 git 工作树内实现代理**串行**执行（文件所有权表用于防跨任务越界）；第 5/6/7 期的并行由 §7.7 目录隔离承担（本期独占 `src/m3x/chat/`）。

| 批 | 任务 | 文件所有权 |
|---|---|---|
| 1 | 任务 1（Markdown 管线） | `src/m3x/chat/ syntaxTheme 派生`、`src/m3x/tests/chatSyntaxTheme.test.ts` |
| 2 | 任务 2（转录行）∥ 任务 3（工具卡） | 任务 2：`src/m3x/chat/{ChatPane,Transcript,MsgUser,MsgAi}.tsx`、`src/m3x/fixture/chatDemo.ts`、`src/m3x/tests/chatTranscript.test.tsx`；任务 3：`src/m3x/chat/tools/**`、`src/m3x/tests/chatToolCards.test.tsx` |
| 3 | 任务 4（权限/面板）∥ 任务 5（排队/转向/定时/附件）∥ 任务 6（思考指示器） | 任务 4：`src/m3x/chat/perm/**`；任务 5：`src/m3x/chat/queue/**`；任务 6：`src/m3x/chat/Indicator.tsx` + `keyboard.ts`/`App.tsx` scoped 追加 |
| 4 | 任务 7（Composer） | `src/m3x/chat/composer/**`（复用第 2 期 `src/m3x/chat/ModelMenuAnchor.tsx`）、`states.ts` 追加 |
| 5 | 任务 8（消息动作与 /cost）∥ 任务 9（异常瞬态 + 接线 + 挂起解除） | 任务 8：`src/m3x/chat/{MsgActions,CostDialog}.tsx`；任务 9：`src/m3x/chat/ChatPane` 瞬态分支、`fixture/stress.ts` 追加、`tests/reachability/chat.spec.ts`、`zoom-frames.spec.ts` 转正 |
| 6 | 任务 10（第二批补稿 Chat 部分） | 补稿件（设计评审）→ `src/m3x/chat/supplements/**`、`states.ts` 追加 |
| 7 | 任务 11（收尾 CP4） | 主会话（原生），文档与记录 |

共享文件纪律（§7.7）：`states.ts` / `fixture/states.tsx` / `X1-412-DEVIATIONS.md` / `viewmodels.ts` / 两份 i18n chat.json **只允许追加**。每批合并后由集成者跑一次全量对账（`--workers=2`）。

## 第 3 期遗留承接台账（.superpowers/sdd/X1-412-phase-3/progress.md）

| 第 3 期挂起 / 教训 | 本期承接点 |
|---|---|
| W4 的 L1→L0 与 L0→L1 两条 zoom-frames 序列挂 fixme（「L0 的转录随第 5 期进来」） | 任务 9 Step 4：`PROMOTED` 加两条序列、删 fixme 守卫；沿用定格协议——`firstFrame` 两帧 rAF 先行（zoom-frames.spec.ts L40 既有 helper）、装饰归一移到定格**后**（第 3 期任务 8 实测教训：先归一会被触发重渲染覆盖） |
| c24-chat 在产品里只在属性上成立、可见呈现随 5.9「会话 404」接线（supState.ts L16-18 注释承诺） | 任务 9 Step 1/3：404 时 L0 渲染空会话壳 + `sup-empty-chat` 卡；可达性用例钉住 |
| `l0.chat.menu-model` 的 medium W3 挂起（工具条其余 chip 未移植，states.ts L43-47） | 任务 7 Step 6/7：真实 comp-tools 两侧同构后删 `w3Blocked.medium` 并在 medium 复跑 |
| DEV-012（bubbleDemoBtn 文案）两侧归一在 composer 真实接入后重新审视 | 任务 9 Step 5：逐状态复核 interact 归一（文案 / `#l0` origin / `.comp-tools` 基线注入）哪些可撤；`exempt: ['DEV-012']` 保留至文案回写 SSOT |
| Esc 链状态持有层必须走回调（任务 7 复审裁定；keyboard.ts Esc ④ 已改 `handlers.onDialogClose`） | 任务 6（indicator 接 `onIndicatorStop`）、任务 8（#dlgCost 接 onDialogClose 泛化）、任务 9 Step 6 十条复审；composer 菜单维持 `.menu.open` class-即-状态 |
| 补稿件状态机制：`#canvas[data-sup]` 属性由 App 如实设置（PROP-007 裁定） | 任务 4/9/10 全部补稿状态沿用 `useSupState`；CSS 一字不改 |
| 可达性测试不得依赖隔离实例干净（第 3 期裁定） | 任务 9 Step 7：测试自建自删数据，不设「实例干净」前置 |
| W5 审计排除规则（V-31：SSOT 有意形态不报假阳性） | 任务 7 Step 5 与任务 9 的几何钉沿用同一审计定义，不另立口径 |
| SSOT 行号先 grep 核实（第 2 期修订 +3 漂移） | 本计划头部行号核实记录全部为实测值；各任务引用行号开工前再核 |
| `visibleOnly` 只对补稿件状态（states.ts L21-26 约定） | 任务 2/4/10 的补稿状态带 `visibleOnly: true`；SSOT 侧状态一律不带 |

---

### 任务 1：Markdown 管线（= §7.5 任务 5.1）

**Files:**
- Modify: `src/modules/chat/utils/syntaxHighlightTheme.ts`（主题内容从 SSOT 令牌派生）、`src/modules/chat/tests/syntaxHighlightTheme.test.ts`（断言随新映射更新）、`src/modules/chat/transcript/Markdown.tsx`（仅当注入机制需对齐时 scoped 改）
- Create: `src/m3x/tests/chatSyntaxTheme.test.ts`

**Interfaces:**
- Consumes: `buildSyntaxTheme`（syntaxHighlightTheme.ts:25）；SSOT 代码令牌色板 = `.ed-code` 家族规则（L522–524：`.ln` = `--on-surface-var`、`.k` = `--secondary` 700、`.s` = `--tertiary`、`.c` = `--on-surface-var` italic）与 `.md code`（L297）
- Produces: Prism token → SSOT 令牌的映射表（导出常量，测试可直接断言）；注入机制不变（`Markdown.tsx:215` 的 `cc-syntax-theme` 元素 id 保留）

- [ ] **Step 1 写失败测试**（`chatSyntaxTheme.test.ts`）：映射表逐条等于 SSOT 令牌（keyword→secondary、string→tertiary、comment→on-surface-var italic、line-number→on-surface-var）；明暗两套经 `buildSyntaxTheme` 产出且注入 CSS 含 `--` 变量引用（不硬编码色值）。
- [ ] **Step 2 跑** `npx vitest run src/m3x/tests/chatSyntaxTheme.test.ts` → FAIL。
- [ ] **Step 3 实现**：映射表 + `buildSyntaxTheme` 传入；`markdownSyntaxThemeInjection.test.tsx` 的机制断言不动、内容断言随映射更新。
- [ ] **Step 4 跑** → PASS；`npx vitest run src/modules/chat/tests/streamingMarkdown.test.ts src/modules/chat/tests/streamingMarkdownRenderEquivalence.test.tsx` → 全绿（不动）。
- [ ] **Step 5 Commit**: `feat(m3x): 语法高亮主题从 SSOT 代码令牌派生（流式管线既有测试全绿）`

---

### 任务 2：转录行（= §7.5 任务 5.2）

**Files:**
- Create: `src/m3x/chat/ChatPane.tsx`（#pane-chat 组装根，本期先挂转录 + 占位 composer 插槽）、`src/m3x/chat/Transcript.tsx`、`src/m3x/chat/MsgUser.tsx`、`src/m3x/chat/MsgAi.tsx`、`src/m3x/fixture/chatDemo.ts`、`src/m3x/tests/chatTranscript.test.tsx`
- Modify: `src/m3x/fixture/states.tsx`（追加 `ChatState`）、`tests/design-parity/states.ts`（追加 `l0.chat` 等）、`src/m3x/App.tsx`（ImmersiveLayer children 接 ChatPane——**登记的接线点**，scoped 一处）

**Interfaces:**
- Consumes: `StreamingMarkdown`/`Markdown`（原样复用，任务 1 主题）；`MessageComponent` 的逻辑分支（抽只读分支复用或按 props 重建 DOM 层——逻辑不在本任务重写）；`useChatSessionState` 的滚动与分页（滚动所有权不变，`transcriptScrollOwnership.test.tsx` 全绿）；SSOT 转录 DOM L1181–1253
- Produces:
  - `<Transcript messages onLoadEarlier …>` —— `.chat-inner#transcript`；`#btnLoadEarlier`（L1182）；msg-user（u-actions：fork L1185、编辑并重发 L1186）；msg-ai（ava + `.md` + msg-actions）；流式占位 `#msgStream` 结构（L1248）
  - `src/m3x/fixture/chatDemo.ts` —— 与 SSOT 演示转录逐字对应的 fixture 消息数据（含工具卡内容、代码块、checklist、diff、plan-card），**经真实管线渲染**（Review Focus 1：settled 态，无流式计时器）

- [ ] **Step 1 写失败测试**（jsdom）：`renderToStaticMarkup(Transcript(chatDemo))` 与从 SSOT L1181–1253 手抄的期望 DOM 去随机后相等；u-actions 两钮的 title/aria 逐字；空会话渲染 C02 选择器入口（`ProviderSelectionEmptyState` 挂 `.sup-picker` 位，标记按补稿 L1544）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS。
- [ ] **Step 5 对账状态登记**（`states.ts` 追加；`fixture/states.tsx` 追加 `ChatState`）：
  - `ChatState`（fixture/states.tsx 追加，不动 `C24EmptyChatPane`/`ModelMenuState`——共享文件只追加）：经 `useM3xNav` 走到 openNode 之后稳定态，`#pane-chat` 内挂真实 `ChatPane`（`chatDemo` 数据），composer 插槽本期先渲染占位条（任务 7 换真身——届时任务 7 一并换）。
  - `chatDemo.ts` 导出 `CHAT_DEMO_MESSAGES`：与 SSOT L1181–1253 演示逐字对应（msg-user 文本、msg-ai 三段 md、三个工具卡、checklist+wavy、diff、代码块、plan-card），类型对齐 `useChatMessages` 的消息形状——**对账证明的是渲染路径**（Architecture 段），不等的残留登记 interact 归一。

```ts
{ id: 'l0.chat', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);' },
{ id: 'l0.chat.hover-actions', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelectorAll('.u-actions,.msg-actions').forEach(function(a){a.style.opacity='1';});" },
{ id: 'l0.chat.copied', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  // 裁定①（见文末）：SSOT 侧已复制反馈 = snack + 按钮态；两侧各自驱动自己的反馈后只比转录根。
  interact: "document.querySelectorAll('.u-actions,.msg-actions').forEach(function(a){a.style.opacity='1';});" /* + 各自反馈驱动，见任务 8 */ },
{ id: 'c02-picker', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c02-picker');", visibleOnly: true,
  // 归一集同 c24-chat 既有状态（DEV-012 文案 / #l0 origin / .comp-tools 基线），任务 9 接线后复核
},
```
- [ ] **Step 6 跑** `npm run parity -- --grep 'l0\.chat\.' --workers=2` → `l0.chat`/`hover-actions` 过（`copied` 在任务 8 补反馈驱动后收口）；`c02-picker` 过。
- [ ] **Step 7 Commit**: `feat(m3x): 转录行与演示转录经真实管线对齐 SSOT（l0.chat 三档全过）`

---

### 任务 3：工具卡全家族（= §7.5 任务 5.3）

**Files:**
- Create: `src/m3x/chat/tools/ToolCard.tsx`、`src/m3x/chat/tools/variants.ts`（`toolConfigs` 每种 `input.type` → 变体映射）、`src/m3x/chat/tools/{DiffBlock,ChecklistCard,Wavy,PlanCard}.tsx`、`src/m3x/tests/chatToolCards.test.tsx`
- Modify: `tests/design-parity/states.ts`（追加 `l0.chat.tool-open`）

**Interfaces:**
- Consumes: `toolConfigs.ts` 注册表（遍历用）、`ToolRenderer`/`ToolGroupContainer` 的路由与分组逻辑（逻辑复用）、`ToolDiffViewer`/`DiffStatsBadge` 的 diff 计算、SSOT L307–360 + L1197 起的实例标记
- Produces: `.toolcard` 变体——run/bad 左缘色（L308–308）、`tc-head/tc-body/tc-chev`、`tc-out`、diff（`.dl.add/.del` + `.diff-badges`）、Checklist + wavy（L339–351）、`.plan-card`；分组头按 `ToolGroupContainer` 语义。`variants.ts` 导出 `TOOL_VARIANTS: ReadonlyMap<inputType, VariantKind>`，kind ∈ {one-line, collapsible, diff, checklist, wavy, plan, error}——映射表是注册表覆盖单测的被测物，组件按 kind 走对应子组件

- [ ] **Step 1 写失败测试**：**遍历 `toolConfigs` 注册表**——每个已注册工具都有映射变体（判据点名的注册表全覆盖单测）；展开/收起 `.open` 与 chev 旋转；diff 加/删行色与徽标；wavy 进度与 label；plan-card 虚线卡。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/chat/tests/toolGrouping.test.ts` 等既有工具测试全绿。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'l0.chat.tool-open', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#transcript .toolcard .tc-head').click();" /* 两侧同段；SSOT 通用 data-toggle 绑定已能开（PROP-003 同款核实） */ },
```
- [ ] **Step 6 跑** `npm run parity -- --grep l0.chat.tool-open --workers=2` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): 工具卡全家族变体与注册表全覆盖映射（l0.chat.tool-open 三档全过）`

---

### 任务 4：权限横幅与交互式面板（= §7.5 任务 5.4）

**Files:**
- Create: `src/m3x/chat/perm/PermCard.tsx`、`src/m3x/chat/perm/QuestionPanel.tsx`、`src/m3x/chat/perm/ElicitationPanel.tsx`、`src/m3x/tests/chatPerm.test.tsx`
- Modify: `tests/design-parity/states.ts`（追加 `l0.chat.perm`、`c10-question`、`c10-elicitation`）、`src/m3x/fixture/states.tsx`（追加面板状态）

**Interfaces:**
- Consumes: `PermissionRequestsBanner`、`AskUserQuestionPanel`、`McpElicitationPanel` 的逻辑（`permissionPanelRegistry`）；SSOT permcard CSS L362–374 + 标记 L1263–1273；补稿标记 c10 L1638/L1659
- Produces: `#permPending` 结构（perm-head/perm-x 展开 perm-input/perm-actions 三钮 + `data-perm` 语义）；qpanel 两面板 DOM 逐元素等于补稿标记

- [ ] **Step 1 写失败测试**：批准/拒绝/记住三动作回调；perm-x 展开输入 JSON（`aria-expanded` 翻转）；`pop` 动画 class；AskUserQuestion 选项提交；elicitation 表单提交/取消。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/chat/tests/permissionPromptReplay.test.tsx src/modules/chat/tests/mcpElicitationPanel.test.tsx` 全绿（不动）。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'l0.chat.perm', sizes: ['expanded', 'medium', 'compact'], root: '.comp-top',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true); showPerm();' },  // SSOT 全局函数 L2505
{ id: 'c10-question', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c10-question');", visibleOnly: true },
{ id: 'c10-elicitation', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c10-elicitation');", visibleOnly: true },
```
- [ ] **Step 6 跑** `npm run parity -- --grep 'l0\.chat\.perm|c10-' --workers=2` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): permcard 与 AskUserQuestion/MCP 问卷面板（l0.chat.perm + C10 补稿对账）`

---

### 任务 5：排队、转向、定时、附件（= §7.5 任务 5.5）

**Files:**
- Create: `src/m3x/chat/queue/{QueueCard,SteerCard,AttachRow}.tsx`、`src/m3x/tests/chatQueue.test.tsx`
- Modify: `tests/design-parity/states.ts`（追加 `.queue`/`.steer`/`.attach`/`.menu-sched` 四状态）

**Interfaces:**
- Consumes: `useChatComposerState.ts:1189-1322`（排队草稿/转向/恢复语义，逻辑不动）、`useScheduledMessages`、`useDropzone`（useChatComposerState.ts:708）、SSOT qcard CSS L433–435 + 标记 L1262、steer-card CSS L437 + JS 注入模板 L2543、attRow L1276–1276、schedMenu L1287–1291
- Produces: `.qcard`（qc-msg 单行省略 + qSteer 钮）、`.steer-card`（primary 描边卡）、`.att-row`（chip x + 移除钮）；定时菜单本体在任务 7 的 splitbtn 里，本任务只供菜单项数据语义（`data-sched` 四档）

- [ ] **Step 1 写失败测试**：排队卡显示/取消/转向派发；停止后草稿回填 composer（既有语义经新 DOM 复验）；附件添加/移除/拖放入口；定时四档选择回调（`useScheduledMessages` 会话切换测试 `useScheduledMessagesSessionSwitch` 全绿）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/chat/tests/composerQueuedFollowUps.test.ts src/modules/chat/tests/composerSteering.test.ts src/modules/chat/tests/queuedCardSteerAction.test.tsx` 全绿（判据点名）。
- [ ] **Step 5 对账状态**（瞬态一律两侧同段 interact 定格，同 Review Focus 5）：

```ts
{ id: 'l0.chat.queue', root: '.comp-top', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#qcard').classList.add('show');" },
{ id: 'l0.chat.steer',  root: '.comp-top', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#qSteer').click();" },        // SSOT 经既有 handler 建 .steer-card（L2540-2545）
{ id: 'l0.chat.attach', root: '.comp-top', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.getElementById('attRow').style.display='flex';" },
{ id: 'l0.chat.menu-sched', root: '.comp-tools .anchor:has(#sbArrow)', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#sbArrow').setAttribute('aria-expanded','true'); document.querySelector('#schedMenu').classList.add('open');" },
```
- [ ] **Step 6 跑** `npm run parity -- --grep 'l0\.chat\.(queue|steer|attach|menu-sched)' --workers=2` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): 排队/转向/附件/定时菜单对账（composer 既有测试全绿）`

---

### 任务 6：思考指示器（= §7.5 任务 5.6）

**Files:**
- Create: `src/m3x/chat/Indicator.tsx`、`src/m3x/tests/chatIndicator.test.tsx`、`tests/design-parity/thinking-frames.spec.ts`
- Modify: `src/m3x/shell/keyboard.ts`（**登记的 scoped 追加**：`KeyboardHandlers.onIndicatorStop?`，第⑥条改为「有回调走回调、无回调维持摘类」——向后兼容第 3 期）、`src/m3x/App.tsx`（接回调）

**Interfaces:**
- Consumes: `src/m3x/motion/morph.ts`（第 1/2 期形变基元）、`motion/reducedMotion.ts`；SSOT CSS L388–394、标记 L1258、JS L2478–2483（计时器 + shimmer + 停止）
- Produces: `<Indicator running label seconds onStop />` —— `#indicator`：morph svg + shimmer 文本 + `indTime` 计时 + `indStop` 钮；`show` class 由 React 状态驱动（**状态持有层**，Esc 走回调——Global Constraints 纪律）

- [ ] **Step 1 写失败测试**：形变循环与 SSOT keyframes 逐帧同族（复用 `morph.test.ts` 的断言族）；计时每秒 +1；停止回调；reduced-motion 下时长 0.01ms（s18 切片已带，断言 class 生效）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现** + keyboard/App 接线。**Step 4 跑** → PASS；`npx vitest run src/m3x/tests/keyboard.test.tsx` 全绿（Esc ⑥ 现在有两条路径的用例）。
- [ ] **Step 5 对账状态 + W4 定格帧**：

```ts
{ id: 'l0.chat.thinking', root: '#indicator', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true); indStart(\'正在思考…\');',
  // App 侧 fixture 状态卡同启；morph 循环动画两侧同刻——freeze.ts 装饰归一按动画相位归一（沿用既有机制）
},
```
  `thinking-frames.spec.ts`：两侧 `indStart` 同启 → `document.getAnimations()` 定格 t ∈ {0, 1/4, 1/2, 3/4, 1} × 循环周期，比 `#indicator` 截图（门槛 0.001）——判据「W4 定格帧」落在这里（不进 zoom-frames）。
- [ ] **Step 6 跑** `npm run parity -- --grep 'l0\.chat\.thinking' --workers=2` + `npx playwright test tests/design-parity/thinking-frames.spec.ts` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): 思考指示器形变 loader（对账 + W4 循环定格帧；Esc ⑥ 改走状态回调）`

---

### 任务 7：Composer（= §7.5 任务 5.7）

**Files:**
- Create: `src/m3x/chat/composer/Composer.tsx`（inputcard + comp-tools）、`src/m3x/chat/composer/{SplitSend,SlashMenu,PermMenu,AttachChip,TokenChip}.tsx`、`src/m3x/tests/chatComposer.test.tsx`
- Modify: `src/m3x/chat/ModelMenuAnchor.tsx`（第 2 期基元，按需补 props——模型菜单本体已就位）、`tests/design-parity/states.ts`（追加 `menu-slash`/`menu-perm`；**解除 `l0.chat.menu-model` 的 `w3Blocked.medium`**）、`src/m3x/fixture/states.tsx`（fixture 的 composer 从 sup-01 静态移植 `C24EmptyChatPane` 换成真实 `Composer`）

**Interfaces:**
- Consumes: `useChatComposerState` 全量（**1453-1508 键盘规则原样保留**——组件只做 DOM 接线，不得复制/改写规则）；`useSlashCommands`/`useFileMentions`/`useInputHistory`；SSOT L1259–1340 全区 + compact 两行 order L954–963
- Produces: `.composer#composer`（comp-top 插槽 + inputcard + comp-tools）；comp-tools 顺序 = splitbtn、slash、attach、token、model（Anchor 复用）、perm、gap——DOM 顺序与 L1282–1337 一致；`#sendBtn`/`#sbArrow`/`#btnSlash`/`#btnAttach`/`#tokenChip`/`#modelChip`/`#permChip` id 照抄。`ModelMenuAnchor` 只允许追加 props（模型/推理力度菜单本体第 2 期已对账——`l0.chat.menu-model` 既有状态就是它的），不重排其 DOM；compact 两行布局靠切片 `#canvas[data-size="compact"] .comp-tools` 的 order 规则（L954–963），组件不加内联样式

- [ ] **Step 1 写失败测试**：键盘四条（判据点名各一测）——Tab 在 textarea 循环权限模式（default→acceptEdits→plan→bypassPermissions→default）、Ctrl/Cmd+Enter 发送、Shift+Enter 换行不发送、输入法合成中 Enter 守卫（`isComposing`）；chips 的 aria-expanded 与 `.menu.open` 走 `ui/Menu` 约定（Esc ① 可关——Global Constraints）；compact 394 宽两行布局的 class/order 断言（jsdom 层）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/chat/tests/composerSoftKeyboardEnter.test.tsx src/modules/chat/tests/composerPermissionMenuYolo.test.tsx src/modules/chat/tests/composerToolsSettingsResolution.test.ts` 全绿。
- [ ] **Step 5 W5 几何钉**（判据：en 语言下 composer 工具条 394 宽无溢出）：`tests/design-geometry/composer.spec.ts`——固定装置 `?state=l0.chat&size=compact&theme=*&lang=en` 跑审计 `tinyTargets`/横向溢出为 0（V-31 排除规则沿用）；zh-CN/en 两语言各一遍。
- [ ] **Step 6 对账状态**：

```ts
{ id: 'l0.chat.menu-slash', root: '.comp-tools .anchor:has(#btnSlash)', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#btnSlash').setAttribute('aria-expanded','true'); document.querySelector('#slashMenu').classList.add('open');" },
{ id: 'l0.chat.menu-perm', root: '.comp-tools .anchor:has(#permChip)', sizes: ['expanded','medium','compact'],
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  interact: "document.querySelector('#permChip').setAttribute('aria-expanded','true'); document.querySelector('#permMenu').classList.add('open');" },
// l0.chat.menu-model：删除 w3Blocked.medium（states.ts L43-47）——整条工具条两侧已同构，
// 注释改为「任务 5.7 解除（2026-MM-DD 实测）」。
```
- [ ] **Step 7 跑** `npm run parity -- --grep 'l0\.chat\.menu' --workers=2` → 含既有 `menu-model` 在 medium 复跑，12+8 用例全过（**挂起解除判据**）。
- [ ] **Step 8 Commit**: `feat(m3x): Composer 全套（键盘规则原样接线；menu-model medium W3 挂起解除）`

---

### 任务 8：消息动作与 `/cost`（= §7.5 任务 5.8）

**Files:**
- Create: `src/m3x/chat/MsgActions.tsx`（md/text 两钮 + copy-seg 格式选择）、`src/m3x/chat/CostDialog.tsx`（`#dlgCost`）、`src/m3x/tests/chatMsgActions.test.tsx`
- Modify: `tests/design-parity/states.ts`（追加 `ov.cost`；`l0.chat.copied` 的反馈驱动收口）、`src/m3x/App.tsx`（**登记的 scoped 追加**：`handlers.onDialogClose` 扩展为「关最上层 `.dialog-layer.open`」，#dlgCost 经状态关闭——第 3 期 onDialogClose 语义的泛化，#dlgConfirm 分支保持）

**Interfaces:**
- Consumes: `MessageCopyControl` 的复制/格式逻辑与 `copied` 态（2s 超时）、`showCostModal`（ChatInterface.tsx / useChatComposerState.ts）的开关逻辑、`copyTextToClipboard`；SSOT msg-actions CSS L301–304 + 标记 L1193–1194、`#dlgCost` L1715–1726
- Produces: msg-ai 行尾的复制 Markdown/纯文本钮；`.copy-seg.show` 格式段；`#dlgCost`（`.dialog-layer > .dlg`，五行 set-row + 关闭钮——DOM 逐字 L1716–1725）

- [ ] **Step 1 写失败测试**：复制成功后按钮进 copied 态（2s 复位）；copy-seg 两格式切换；tokenChip 与 `/cost` 菜单项都能开 `#dlgCost`；Esc 经 `onDialogClose` 关闭且重渲染不复活（第 3 期裁定用例同款）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'ov.cost', sizes: ['expanded', 'medium', 'compact'], root: '#dlgCost .dlg',
  designSetup: "openDlg('#dlgCost');" },
// l0.chat.copied 收口：interact 追加两侧各自的反馈定格——SSOT 侧 snack('已复制 Markdown')（snackbar
// 属 ov.snackbar 第 7 期，不在 #transcript 根内）；App 侧 copied 态按钮。裁定①见文末。
```
- [ ] **Step 6 跑** `npm run parity -- --grep 'ov\.cost|copied' --workers=2` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): 消息动作与 /cost 对话框（ov.cost 三档全过；onDialogClose 泛化到 chat 对话框）`

---

### 任务 9：异常与瞬态 + 跨任务接线 + 挂起解除（= §7.5 任务 5.9 + 第 3 期遗留）

**Files:**
- Create: `tests/reachability/chat.spec.ts`、`src/m3x/fixture/stress.ts` 追加 `makeStressTranscript(kind: 'msgs500' | 'longWords' | 'bigDiff')`、C15 断线状态 chip
- Modify: `src/m3x/chat/ChatPane.tsx`（瞬态分支）、`tests/design-parity/zoom-frames.spec.ts`（PROMOTED 加 `L1-L0-openNode`、`L0-L1-trail1`，删 L190-193 的 fixme 守卫）、`tests/design-parity/states.ts`（`c24-chat`/`c24-transcript` 的 fixture 换真实组件 + interact 归一复核）、`src/m3x/fixture/states.tsx`（追加重数状态）

**Interfaces:**
- Consumes: `WorkspaceConnectionStatus`（`src/modules/project-workspace/`）的断线状态语义、`useSessionStore` 的 `status = 'error'`、`EmptySessionMissing`（`src/m3x/shell/EmptyStates.tsx`，第 3 期已建）、`supState.ts` 的 c24-chat 属性（L16-18 注释承诺的接线）
- Produces: WS 断线 chip 挂 `.cv-top` 的 `.statuschip` 位（C15，新补稿走评审——状态名 `c15-offline`，起草先于施工，见裁定③）；会话 404 → L0 显示 `sup-empty-chat` 卡（data-sup 已由 useSupState 设置，本任务补「可见呈现」：404 时导航引擎放行到 L0 渲染空会话壳——**引擎「未知会话维持 L2」的既有裁定只约束真实导航，深链占位场景按 supState 的 URL 声明走，两侧机制已在 c24-chat 对账口径中对齐**）；工具出错卡（tc-bad 变体）；转录空态（c24-transcript 复验）。压力装置 `makeStressTranscript` 三档：`msgs500`（500+ 条混合消息）、`longWords`（不可断长词）、`bigDiff`（千行 diff）——固定装置专用，不入产品

- [ ] **Step 1 写失败测试**：404 深链 → L0 + 空态卡可见（supState 承诺收口）；断线 chip 出现且三档下无遮挡（geometry 断言：chip 矩形与 trail、dock、composer 的矩形不相交——W5 审计同函数）；`msgs500` 固定装置渲染冒烟 + 滚动到底/回顶各一次不抛错；`transcriptStreamingRerenders` 既有全绿（判据点名）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现瞬态分支 + C15 补稿起草**（走评审，见裁定③）。
- [ ] **Step 4 W4 两条 L0 序列转正**（第 3 期遗留，判据）：`zoom-frames.spec.ts` 的 `PROMOTED` 加两条 L0 序列——`firstFrame` 两帧 rAF 先行（既有 helper）；装饰归一在定格**后**；L0 帧里 `#pane-chat` 两侧 = SSOT 演示转录 vs fixture `chatDemo`（任务 2 已对齐的同一 DOM）；像素门槛 ≤ 0.1%。跑 `npx playwright test tests/design-parity/zoom-frames.spec.ts` → 4 序列 × 5 帧 = 20 帧全过。
- [ ] **Step 5 DEV-012 复核**（第 3 期遗留）：composer 真实接入后，`l0.shell`/`c24-chat`/`c24-transcript` 的 bubbleDemoBtn 文案 interact 归一与 `.comp-tools` 基线注入是否仍必要——能去掉的从 interact 里删（`exempt: ['DEV-012']` 行保留至文案回写 SSOT）；复跑受影响状态。
- [ ] **Step 6 键盘链复审**（第 3 期裁定落点）：Esc 十条逐一验——① composer 菜单关（不加层退）；④ #dlgCost 关且状态不失配；⑥ indicator 停；⑨ L0 退出不受 composer 焦点影响。补 keyboard.test 用例。
- [ ] **Step 7 可达性**（`chat.spec.ts`，隔离实例，**不依赖实例干净**——第 3 期裁定）：真实会话发一条消息 → 行出现；Esc 层序两条；404 卡可达；dock chat 高亮。
- [ ] **Step 8 跑** 全部相关门禁 → 全绿。**Step 9 Commit**: `feat(m3x): 异常瞬态与跨任务接线（W4 L0 序列转正、c24-chat 可见呈现、DEV-012 复核）`

---

### 任务 10：第二批补稿（Chat 部分）并施工（= §7.5 任务 5.10）

**Files:**
- Modify: `design-proposals/m3x/design-X1-412-sup-01.html`（或按评审定的承接稿）追加 C03–C09、C11–C14、C16（C15 已随任务 9）；`src/m3x/chat/supplements/**`（各状态组件）；`tests/design-parity/states.ts` 追加各补稿状态；两份 i18n chat.json 追加键

**范围与 SSOT 对照（C 表，上位计划 L305–317；逻辑锚点已逐一核实存在）：**

| 项 | 内容（呈现面） | 逻辑锚点（复用，禁改） |
|---|---|---|
| C03 | 模型库（`.dlg`） | `ModelLibraryPanel.tsx` |
| C04 | `/help` `/status` `/models` 命令结果弹窗（`.dlg`） | `CommandResultModal.tsx` |
| C05 | 子代理面板（`.toolcard` 家族） | `tools/SubagentPanel.tsx` |
| C06 | 推理（思考）行（`.toolcard` 家族） | `transcript/Reasoning.tsx` |
| C07 | 记忆引用（转录行） | `transcript/MemoryCitations.tsx` |
| C08 | 压缩上下文行（转录分隔行） | `MessageComponent.tsx:162-191` 分支 |
| C09 | 任务通知行（转录行） | `MessageComponent.tsx:192-199` 分支 |
| C11 | 定时发送列表（composer 上方，qcard 旁） | `composer/ScheduledMessageList.tsx` |
| C12 | 图片/灯箱/下载 chip（`.att-row` 与转录） | `MarkdownImage.tsx`、`ChatMessageImages.tsx`、`ChatMessageFiles.tsx` |
| C13 | mermaid、KaTeX 公式、表格（`.md` 内） | `Markdown.tsx:127-129,284-298` |
| C14 | 文件提及（@）、输入历史（`.menu`） | `useFileMentions.tsx`、`useInputHistory.ts` |
| C16 | 滚动到底按钮、「加载全部」浮层（`.chat-scroll`） | `ChatInterface.tsx:486-498`、`LoadAllMessagesOverlay.tsx` |

**拆分粒度随补稿评审定（裁定③）**：C12/C13/C14/C16 各含 2–3 个可视状态。

**Interfaces:**
- Consumes: 旧展示组件的逻辑锚点（C 表「代码来源」列：`ModelLibraryPanel.tsx`、`CommandResultModal.tsx`、`SubagentPanel.tsx`、`Reasoning.tsx`、`MemoryCitations.tsx`、`MessageComponent.tsx:162-199`、`ScheduledMessageList.tsx`、`MarkdownImage/ChatMessageImages/ChatMessageFiles`、`Markdown.tsx:127-129,284-298`、`useFileMentions/useInputHistory`、`ChatInterface.tsx:486-498`/`LoadAllMessagesOverlay.tsx`）
- Produces: 每个补稿状态一个 `data-sup` 状态名 + 对应组件（`visibleOnly` 对账，走 `designUrl + openSup`）

- [ ] **Step 1 逐项起草**进补稿件（每状态：DOM 标记 + `style#sup` 作用域规则 + SUPS 登记 + 说明条目），**每批交用户评审**（§5.2 补稿通道），未过评审不施工。
- [ ] **Step 2 评审通过后施工**：组件（逻辑复用锚点）→ fixture 状态 → states.ts 登记（`visibleOnly: true`）。 **【2026-12-06 补注】**本步的文件清单只到组件 + 固定装置 + 对账登记，产品接线点（`SessionChatPane` / `ChatPane` / composer / `supStateFor`）不在本任务的 Files 里——这是子计划的缺口，不是实现偏离。12 个组件已按本步做完并对账通过；产品接线立「Chat 产品接线批」承接（GATE-RECORD「预裁落地」节、`X1-412-HANDOFF.md` §4）。
- [ ] **Step 3 每项对账** `npm run parity -- --grep 'c0[3-9]|c1[1-6]' --workers=2` → 逐项全过（判据：每项对账通过）。
- [ ] **Step 4 Commit**: `feat(m3x): 第二批补稿 Chat 部分施工（C03-C09/C11-C16 逐项对账过补稿源）`

---

### 任务 11：收尾（= §7.5 任务 5.11，主会话原生执行）

- [ ] `npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity --workers=2 && npm run geometry && npm run reachability`（与第 6/7 期合并后由集成者跑一次全量）。
- [ ] `git fetch origin && git rebase main` 后重跑。
- [ ] 结果写入 `X1-412-GATE-RECORD.md` 第 5 期行；计划 §7.5 第 5 期表勾选；`X1-412-DEVIATIONS.md` 追加本期新增偏差行（只追加）。
- [ ] 挂起清单核对（本期判据）：zoom-frames 4/4 序列真跑；`l0.chat.menu-model` 无 w3Blocked；c24-chat 产品可见呈现达成；DEV-012 复核结论记录。
- [ ] **CP4**：请用户肉眼验收 Chat（隔离 dev 实例：真实会话收发、权限横幅、工具卡、排队/转向、composer 菜单、断线/404/空态；固定装置各 l0.chat.* 状态；compact 三档）。

## 新增对账状态总表（对 §7.5「对账状态」列的展开；登记时按任务内代码块为准）

| 状态 id | 事实源 | 根 | 登记任务 | 备注 |
|---|---|---|---|---|
| `l0.chat` | SSOT | `#transcript` | 任务 2 | 演示转录经真实管线 |
| `l0.chat.hover-actions` | SSOT | `#transcript` | 任务 2 | interact 强制 opacity |
| `l0.chat.copied` | SSOT | `#transcript` | 任务 2/8 | 裁定①；任务 8 收口反馈驱动 |
| `c02-picker` | sup-01 | `#canvas` | 任务 2 | visibleOnly；归一集同 c24-chat |
| `l0.chat.tool-open` | SSOT | `#transcript` | 任务 3 | interact 打开第一个卡 |
| `l0.chat.perm` | SSOT | `.comp-top` | 任务 4 | designSetup 调 `showPerm()` |
| `c10-question` / `c10-elicitation` | sup-01 | `#canvas` | 任务 4 | visibleOnly |
| `l0.chat.queue` / `l0.chat.steer` / `l0.chat.attach` / `l0.chat.menu-sched` | SSOT | `.comp-top` 等 | 任务 5 | 瞬态 interact 定格 |
| `l0.chat.thinking` + thinking-frames 5 帧 | SSOT | `#indicator` | 任务 6 | 判据「W4 定格帧」 |
| `l0.chat.menu-slash` / `l0.chat.menu-perm` | SSOT | `.comp-tools .anchor` | 任务 7 | 同 menu-model 既有写法 |
| `l0.chat.menu-model`（既有） | SSOT | 同上 | 任务 7 | **解除 `w3Blocked.medium`** |
| `ov.cost` | SSOT | `#dlgCost .dlg` | 任务 8 | designSetup `openDlg` |
| `c15-offline` | 新补稿（任务 9 起草） | `.cv-top` | 任务 9 | 评审后施工 |
| C03–C09、C11–C14、C16 各状态 | 新补稿（任务 10） | 各呈现面 | 任务 10 | visibleOnly；粒度裁定③ |

合计：states.ts 核心新增登记 13 个 + 既有 1 个解除挂起；补稿件已有 3 个接线（c02/c10×2）；新补稿约 13–18 个（含 C15 与拆分粒度）。W4 zoom-frames 转正 2 条序列（+既有 2 条 = 4/4）。

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 5 期表 5.1–5.11 逐项 → 任务 1–11 一一对应（5.6 的 W4 定格帧在任务 6 的 thinking-frames.spec；5.9 的 C15 在任务 9 起草施工，任务 10 不复列；第 3 期四项遗留——W4 L0 序列、c24-chat 可见、menu-model W3、DEV-012 复审——分别落任务 9 Step 4/3/（任务 7 Step 7）/9 Step 5，台账承诺全部有承接）。R01–R05 → 任务 1/2/8（R01）、3/10（R02）、4（R03）、5/7/10（R04/R05）。
2. **Step 扫描**：每步一个可检结果；实现步骤只给签名、映射表出处与 DOM 对照行号（全部实测核实），无组件体转录；瞬态对账一律 interact 两侧同段定格。
3. **类型一致**：`ParityState` 复用既有类型不扩字段；`KeyboardHandlers.onIndicatorStop?` 可选追加向后兼容第 3 期测试；`makeStressTranscript` 与既有 `makeStressWorld` 同构；`SUP01_URL`/`openSup`/`openDlg` 与 harness 既有一致。
4. **Review Focus**：流式定格（任务 2 fixture settled + 任务 9 Step 4 协议）、键盘（任务 7 Step 1 四测 + 任务 9 Step 6 复审）、真实数据形态（任务 9 压力转录 + 任务 7 Step 5 W5）、三档 composer（任务 7 Step 5/7）、对账口径（Review Focus 5 + 裁定①③）。
5. **比例**：计划 ≈ 400 行（「新增对账状态总表」为准：states.ts 核心新增 13 + 补稿件已有接线 3 + 新补稿约 13–18，W4 转正 2 条），对应约 25 个新文件——无组件体转录；第 5 期最大（chat 非测试代码 20,454 行）但逻辑层零改动是体量的主要抵扣。

**需用户确认的裁定**（§7.6 规则 4）：
- ① `l0.chat.copied` 的两侧呈现口径：SSOT 侧「已复制」反馈是 snack（`ov.snackbar` 第 7 期才建），本期 interact 在两侧各自定格自己的反馈、只比 `#transcript` 根——snackbar 不入根；
- ② `#dlgCost` 落 `src/m3x/chat/CostDialog.tsx`（chat 自带对话框，不进 `src/m3x/overlays/`——该目录归第 2/7 期）；焦点陷阱随第 7 期对话框体系统一接管，跨期登记；
- ③ C15（WS 断线）补稿随任务 9 先行起草评审（其判据在 5.9 行），C03–C09/C11–C14/C16 随任务 10 分批评审；C12/C13/C14/C16 的状态拆分粒度（各 2–3 个）由补稿评审现场定；
- ④ 第 3 期文件（`App.tsx`、`ImmersiveLayer.tsx`、`keyboard.ts`）的 scoped 接线改动归属本期对应任务（任务 2/6/8/9 显式登记），与第 6/7 期并行时 App.tsx 接线由集成者串行落、rebase 解冲突。
