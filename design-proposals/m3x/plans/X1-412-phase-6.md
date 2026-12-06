# X1-412 第 6 期（工具面）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建成 L0 的五个工具面与 CLI 面——Terminal v2（子标签/状态点/picker/搜索条/空态/8s 重开环）、CLI 会话面（C01 补稿）、Files 与编辑器（`.ed-back` 返回流）、Git 四视图（connected button group/更改/提交框/AI 提交/历史/分支/worktree）、GitHub 看板（ghRender/Load wavy/Issue 对话框）、Stats 与插件节点（DEC-10 第一方表面）、大数据量压力档、第二批补稿工具面部分（计划 §7.5 第 6 期，R06–R09；与第 5、7 期并行）。

**Architecture:** 每个工具面 = 纯展示表面组件（SSOT DOM，样式全部来自生成的切片 s07–s11/s22）+ 产品数据适配（复用既有模块 hooks/接口）。表面组件放 `src/m3x/tools/<tool>/`（§7.7 并行目录），经 createPortal 挂进第 3 期 ImmersiveLayer 已就位的 `.l0pane#pane-<id>` 容器——**不改 ImmersiveLayer 的六 pane 骨架**（唯一的例外是 C01 需要追加的 `#pane-cli`/`#trailNodeCli`/sup 工具节点三处，见任务 2，登记为跨任务接线）。每个表面都有**演示模式**：渲染 SSOT 字面量（终端的 `.tl` 演示行、Git 四视图样例、看板 8 条 issue、Stats 示意值），不发网络请求、不启 xterm/WS——对账与第 3 期同款「真实数据与演示数据走同一条渲染路径」。挂载点 `ToolPanes`（任务 1 一次性建）让 App.tsx 只改一行。

**Tech Stack:** React 18 + TypeScript、@xterm/xterm + @xterm/addon-search（已在依赖）、CodeMirror（code-editor 既有栈）、vitest、@playwright/test 1.65.1。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §7.5 第 6 期表（范围/来源/判据，本子计划不得改动这三样）；SSOT = `design-proposals/m3x/design-X1-refine-412.html`；补稿 = `design-X1-412-sup-01.html`（C01 已入库；C19/C20/C26/C27 **尚不存在**，随任务 8 新写入库）。

**行号勘正（简报所引行号有 +3 漂移，2026-11-29 grep 实测定稿；2026-11-30 按 CP3 两段式位移机械重勘：draft ≤160 不动、161–820 +1、≥821 +2，锚点抽查过。执行者以此为准）**：终端 CSS L465–497、终端 JS L2591–2653（`tmRender` 2592、`newTmTab` 2623、`tmClose` 2624–2629、`startRing` 2630–2643、`tmSearch*` 2644–2652）；Files CSS L499–527（`.ed-code` 令牌 `.ln/.k/.s/.c` = L522–524）、Files JS L2720–2726（`data-files="editor"` L2726、`#edBack` 移除属性 L2283）、编辑器标记 L1349–1393；Git CSS L529–571、Git JS L2656–2686（`switchGitView` 2655、`aiCommit` 2661–2666、`data-gop` 2675–2682）、标记 L1398–1467；看板 CSS L573–596、JS L2689–2717（`ghRender` 2691、`ghLoad` 2713–2717）、标记 L1472–1497；Stats CSS L598–611、标记 L1502–1523；键盘 L2859–2881（Ctrl+Shift+\` L2862、Ctrl+Shift+F L2863–2863、Esc ⑤ tmSearch L2872）。sup-01：`c01-cli` 状态定义 L2397、`#pane-cli` 标记 L1767–1781、L1 sup CLI 工具节点 L1501、`#trailNodeCli` L1514。

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改；补稿追加后走 `npm run design:extract` 重新提取（§5.2），`--check` 进门禁。
- DOM 契约（§4.2）：ID 与 class 名不改；动态内容 DOM 以 SSOT 的 JS 模板为准（`tmRender`/`ghCard`/`ghRender` 逐字符串移植）；sprite 原始字符串挂载。
- 共享文件**只追加**：`tests/design-parity/states.ts`、`src/m3x/viewmodels.ts`、两份 i18n 语言包、`X1-412-DEVIATIONS.md`、`design-X1-412-sup-01.html`、`src/m3x/fixture/states.tsx`、`src/m3x/fixture/stress.ts`。第 3 期文件的例外改动逐条登记在「跨任务接线登记表」，除此之外不碰 `src/m3x/shell/**`。
- W4/定格帧两条已验证的根因照搬（第 3 期任务 8 接管收尾）：headless 未渲染过帧时 transition 不启动 → 对比前先 `firstFrame` 同步；装饰归一（文本/offset 归一）放在定格**之后**执行，避免被触发的重渲染覆盖。
- **React 状态持有的层，Esc 必须经状态关闭**（第 3 期任务 7 I1 裁定）：终端搜索条接入后，键盘 Esc 链第⑤条从 DOM 摘类改为回调（同 `onDialogClose` 先例）；类即状态的层才可继续摘类。
- rAF/计时不在渲染期取（第 3 期任务 3 裁定）：重开环的 rAF 循环在 effect 里起，t0 从 effect 闭包取。
- aria 与 SSOT 的每一处不同（含未移植的 aria-label）都必须在 `X1-412-DEVIATIONS.md` 有行（第 3 期任务 5 M4 / 任务 7 M2 教训）。
- 对账豁免只能引用 `X1-412-DEVIATIONS.md` 里**已批准**的编号（`deviations.ts` 强制）；新偏差先登记待批。
- 文案：静态中文逐字取自 SSOT/sup-01（W1 连文本一起比）；i18n 键位成对补齐放第 9 期（沿用第 3 期裁定①）。
- npm install 一律 `HUSKY=0`；服务端全量测试不与其它重活并行（V-27）。
- `tests/design-parity` 有 4 个既有 lint error 在 `npm run lint`（只扫 src/ server/）范围之外（第 3 期 M6 仓级债）——本期新增状态不得扩大这笔债，追加代码过 `npx oxlint tests/design-parity` 自查。
- 既有模块测试不许动：`terminalPanel.test.tsx`、`githubBoardPanel.test.tsx`、`shellTerminalTheme.test.ts`（最后一项按判据**改断言**，见任务 1）、git-panel/files 既有测试全绿。
- 每个任务收尾：全绿（`npm run test:client` + 该任务新增对账/单测）→ commit（conventional 中文 message）。

## Review Focus

1. **xterm/CodeMirror 主题派生的对账锚点**：SSOT 只画了 `.tmbody` 容器令牌（L479：`surf-low` 底、`outline-var` 边、`font-mono` 12.5px/1.7）与 `.ed-code` 四个令牌（L522–524），没有画 ANSI 16 色与语义高亮的完整色板——派生必须是**手写映射表 + 对账锚点**（容器令牌逐值相等、ANSI/高亮映射到 spring 令牌族的近义色并在测试里逐项钉住），不许发明「从截图取色」。→ 任务 1/任务 3。
2. **重开环的时序与对账**：`startRing`（L2632–2643）是 rAF 驱动的 JS 动画（DUR=8000、C=69.1），`document.getAnimations()` 冻不住它；对账态必须两侧 interact 归一（offset=0、文案定格「重新打开 zsh（8s）」），App 演示模式不启动 rAF。产品模式到期语义照 SSOT：环走完 → 永久关闭（对应既有 `recentlyClosed` 的过期清理，TerminalPanel.tsx:110-131 已有骨架）。→ 任务 1。
3. **compact 的 `.ed-back` 返回流**：`data-files="editor"` 是 `#canvas` 级属性（L516–516 两档都生效：打开文件即编辑器替换树；`.ed-back` 仅 compact 可见 L527–527），由 React 状态直写 DOM（supState 同款手法），返回时移除（L2283）。路径测试覆盖 树 → 文件 → 返回。→ 任务 3。
4. **Git 真实逻辑与演示桩的分界**：AI 提交首次接 UI（`useGitPanelController.generateCommitMessage` :612–638）；fetch/pull/push 等走既有 controller（DEC-13：保留现有确认行为，确认弹窗外观按 C20 补稿）；演示模式逐字复刻 SSOT snack 文案（L2667、L2679–2680）。四视图切换 `switchGitView`（L2657–2659）语义：commit-box 仅 changes 视图显示。→ 任务 4。
5. **大数据量下的上限行为**：200+ 提交时历史视图只渲染控制器上限输出（`RECENT_COMMITS_LIMIT = 50`，useGitPanelController.ts:10、:569）——不许在表面层再 invent 截断或虚拟化；W5 四类发现为 0 是唯一判据。→ 任务 7。

---

## 执行拓扑（子代理分批 + 每批独立评审；第 3 期台账裁定：SDD 硬规则为单实现代理串行，文件所有权表防跨任务越界）

| 批 | 任务 | 文件所有权（防冲突） |
|---|---|---|
| 1 | 任务 1（Terminal v2 + 接线） | `src/m3x/tools/**`、`src/m3x/App.tsx`（一行挂载 + 键盘/FAB 回调）、`src/m3x/shell/keyboard.ts`（Esc ⑤ 回调化）、`src/m3x/shell/useCanvasActions.ts`（FAB terminal 分支）、`src/modules/shell/hooks/useShellTerminal.ts`（主题常量）、`src/modules/shell/tests/shellTerminalTheme.test.ts` |
| 2 | 任务 2（CLI/C01） | `src/m3x/tools/cli/**`、`src/m3x/shell/{ImmersiveLayer,ZoomTrail,ProjectLayer,supState}.ts(x)`（各一处追加）、`src/m3x/tests/cliPane.test.tsx` |
| 3 | 任务 3（Files/编辑器）∥ 任务 4（Git） | 任务 3：`src/m3x/tools/files/**`、`src/modules/code-editor/utils/editorTheme.ts`、`src/m3x/tests/filesPane.test.tsx`；任务 4：`src/m3x/tools/git/**`、`src/m3x/tests/gitPane.test.tsx` |
| 4 | 任务 5（看板）∥ 任务 6（Stats） | 任务 5：`src/m3x/tools/board/**`、`src/m3x/overlays/IssueDialog.tsx`、`src/m3x/tests/boardPane.test.tsx`；任务 6：`src/m3x/tools/stats/**`、`src/m3x/tests/statsPane.test.tsx`、`server/modules/plugins/tests/*stats*` |
| 5 | 任务 7（压力档）+ 任务 8（补稿 C19/C20/C26/C27 并施工） | `src/m3x/fixture/stress.ts`（追加）、`tests/design-geometry/*`（追加）、`design-X1-412-sup-01.html`（追加）、`src/m3x/tools/**`（补稿施工） |
| 6 | 任务 9（收尾：全门禁、rebase、记录） | 主会话（原生） |

共享文件追加纪律同第 3 期；每批合并后集成者跑一次全量对账。工具面与第 5/7 期并行时互不写对方目录。

**与并行期（第 5、7 期）的边界**：`#pane-chat` 的内容归第 5 期（ImmersiveLayer children 既有通道）；`.dialog-layer`/`.dlg` 的通用体系归第 7 期 7.1——任务 5 的 `#dlgIssue` 与任务 8 的 C20 弹窗先按 SSOT 标记做**最小自洽实现**（开/关/焦点基本可用），Interface 注明「7.1 进来后并轨」，不做通用化预支；`.snackbar` 归第 7 期 7.5——本期 snack 一律 `console.info` + 预留回调 prop（演示模式的 SSOT snack 文案进 DOM title/aria-label 供 W1 比对），不实现 snackbar 本体。

### 跨任务接线登记表（教训：跨任务接线显式登记；开工前锁定）

| 接线点 | 现状 | 本期归宿 | 任务 |
|---|---|---|---|
| canvas FAB terminal 动作 | `useCanvasActions.ts:183` no-op 注释「随第 6 期进来」 | openTool('term')+setPane('term')+新建标签（SSOT L2862 同款） | 任务 1 |
| dock 五钮 | `App.tsx` onDock 已接 `nav.openTool+setPane`（第 3 期任务 7）；pane 为空容器 | 不改接线；pane 有内容后行为自然完整，补一条冒烟断言 | 任务 1 |
| keyboard `onTermNew`/`onTermSearch` | 占位回调（`keyboard.ts`；keyboard.test 以 spies 断言触发，注明「仅 pane-term.on」前置） | 接真实行为：新建标签 / 打开搜索条；keyboard.test 追加集成断言（批 1 评审注：断言落 `terminalPane.test.tsx:414-460` 与 App 同构 harness，实质覆盖 keyboard.test 字面） | 任务 1 |
| Esc 链第⑤条 tmSearch | DOM 查询摘类（未移植层约定） | 终端搜索条是 React 状态 → 改 `onTermSearchClose` 回调（任务 7 I1 先例） | 任务 1 |
| tool 路由 TOOL_PANE | `useM3xNav.ts:42` 五工具映射已接；URL 锁表 §4.3 不加 cli | 不改；CLI 不走 URL（裁定②，见文末） | — |
| sup 状态机制 `data-sup` | `supState.ts` 四个 c24 条件 + 固定装置 override | 追加 `c01-cli`（PROP-007 属性名沿用） | 任务 2 |

---

### 任务 1：Terminal v2 + 终端接线（= §7.5 任务 6.1 + 接线表前三行）

**Files:**
- Create: `src/m3x/tools/ToolPanes.tsx`、`src/m3x/tools/PanePortal.tsx`、`src/m3x/tools/terminal/TerminalSurface.tsx`、`src/m3x/tools/terminal/xtermTheme.ts`、`src/m3x/tests/terminalPane.test.tsx`
- Modify: `src/m3x/App.tsx`（挂 `<ToolPanes/>` 一行；键盘/FAB 回调接真实行为）、`src/m3x/shell/keyboard.ts`（Esc ⑤ 回调化）、`src/m3x/shell/useCanvasActions.ts`（terminal 分支）、`src/modules/shell/hooks/useShellTerminal.ts`（两套主题常量改为派生）、`src/modules/shell/tests/shellTerminalTheme.test.ts`（断言新主题）、`tests/design-parity/states.ts`（追加 4 状态）、`src/m3x/fixture/states.tsx`（追加 TerminalState 家族）

**Interfaces:**
- Consumes: `useShellRuntime`（`src/modules/shell/hooks/useShellRuntime.ts`，含 `interactiveTag`/`interactiveShell` 多标签 PTY 键）、`useTerminalSearch`（`src/modules/terminal/hooks/useTerminalSearch.ts`）、TerminalPanel 的标签状态机（tabs/active/recentlyClosed/reopenTab，`TerminalPanel.tsx:46-131`）、`nav.openTool`/`nav.setPane`
- Produces:

```ts
// ToolPanes.tsx —— 五个表面的挂载总线；App.tsx 只加 <ToolPanes route={nav.route} pane={nav.pane} projects={projects} /> 一行
export function ToolPanes(props: { route: M3xRoute; pane: string; projects: ConstellationVM[] }): JSX.Element;
// PanePortal.tsx —— createPortal 到 .l0pane#pane-<id>；容器由第 3 期 ImmersiveLayer 常驻渲染，portal 不改它的骨架
export function PanePortal(props: { paneId: string; children: ReactNode }): JSX.Element | null;
// 演示模式 props 家族（各表面同名约定）：不传 = 产品模式（真实 hooks/接口）
export type DemoTerminal = { tabs?: DemoTab[]; searchOpen?: boolean; reopen?: { name: string; offset: number; secs: number } | null; empty?: boolean };
```

  - `<ToolPanes route pane projects />` —— 按路由/pane 经 `PanePortal`（createPortal 到 `#pane-term|files|git|board|stats`）挂五个表面；未完成的表面先渲染空，后续任务逐个填。
  - `<TerminalSurface project demo? />` —— DOM = `tmRender()`（SSOT L2594–2622）的 React 化：`.tmtabs`（role=tablist、`.tmtab` + `.tdot` 三态 connected/connecting/disconnected + `.tx` 关闭钮）+ `.tmadd` + `.tmpicker`（select zsh/bash/fish，变更只影响新标签 L2617）+ `.tmbody#tmBody`；空态 `.tm-empty`（L2598）；演示模式渲染 `tmLine()` 字面量（L2593）。产品模式每标签一个 `useShellRuntime` 实例挂 xterm，`useTerminalSearch` 只在活动标签监听。
  - `deriveXtermTheme(tokens): ITheme` —— 手写映射：`background=surf-low`、`foreground=on-surface`、`cursor/cursorAccent=on-surface`、`selection=primary@12%`；ANSI 16 色 → spring 令牌近义映射表（红→`--error`、绿→`--tertiary`、蓝→`--secondary`、黄/品/青→`--a1/--a2/--a4` 族，中性梯→surface 梯）；亮色档保留 `minimumContrastRatio: 4.5` 策略（useShellTerminal.ts:88-91 语义不变）。对账锚点写进映射表注释：L479 三个容器令牌逐值相等。
  - 重开环：`.reopen-bar`/`.reopen-ring`/`.rg-fg`（L2610、L485–489）+ `startRing` 语义（L2632–2643）：8s rAF、`strokeDashoffset = C*(1-left)`、文案 `重新打开 <name>（Ns）`；到期 → 永久关闭并清 `recentlyClosed`（对齐 TerminalPanel 既有过期清理）。

**对账状态（states.ts 追加；SSOT 侧函数均为页面全局）：**

```ts
{ id: 'l0.term', sizes: ['expanded','medium','compact'], root: '#pane-term',
  designSetup: "openTool('term', PROJECTS[0]);" },
{ id: 'l0.term.search', sizes: ['expanded','medium','compact'], root: '#pane-term',
  designSetup: "openTool('term', PROJECTS[0]); tmSearchShow();" },            // L2646
{ id: 'l0.term.reopen', sizes: ['expanded','medium','compact'], root: '#pane-term',
  designSetup: "openTool('term', PROJECTS[0]); tmClose(1);",                  // L2626
  interact: "var f=document.getElementById('rgFg'); if(f)f.style.strokeDashoffset='0'; var t=document.getElementById('reopenTxt'); if(t)t.textContent='重新打开 zsh（8s）';" },
{ id: 'l0.term.empty', sizes: ['expanded','medium','compact'], root: '#pane-term',
  designSetup: "openTool('term', PROJECTS[0]); tmClose(1); tmClose(2);" },
```
（App 侧固定装置用演示模式 props 直出同态：searchOpen/reopen/empty；reopen 定格 offset=0、不启 rAF——interact 两侧同段执行，App 侧同值为 no-op。）

固定装置（`fixture/states.tsx` 追加，走 URL `?state=` 声明）：

```tsx
export const TerminalState = ({ variant }: { variant?: 'search' | 'reopen' | 'empty' }) => {
  const projects = useDemoProjects()                       // 与 WorldState 同源的演示星座
  const nav = useFixtureNav({ route: { name: 'tool', projectId: projects[0].id, tool: 'terminal' } })
  const demo = variant === 'empty' ? { empty: true }
    : variant === 'reopen' ? { reopen: { name: 'zsh', offset: 0, secs: 8 } }
    : variant === 'search' ? { searchOpen: true } : undefined
  return <ToolPanes route={nav.route} pane={nav.pane} projects={projects} demoTerminal={demo} />
}
```

- [ ] **Step 1 写失败测试**：`terminalPane.test.tsx`——标签三态 class 与 aria-selected、`.tx` stopPropagation 关闭、picker 变更只改 `TM.picker` 语义（新标签用它）、空态渲染 `#tmEmptyNew`、重开环文案/offset 公式（fake rAF）、到期清理 `recentlyClosed`；演示模式 `renderToStaticMarkup` 与手抄 SSOT L2598-2609 期望串相等（去动画）。接线测试：Ctrl+Shift+\` → pane-term.on + 新标签出现；Ctrl+Shift+F（pane-term.on）→ 搜索条出现；Esc → 搜索条经状态关闭（复现 be3c7d3 场景：触发重渲染后不复活）；canvas FAB terminal 同款。`shellTerminalTheme.test.ts` 改断言：两套 App 主题下 `theme.background` 等于派生表输出、ANSI 映射逐项、亮色 4.5 策略保留（先 RED）。
- [ ] **Step 2 跑** `npx vitest run src/m3x/tests/terminalPane.test.tsx src/modules/shell/tests/shellTerminalTheme.test.ts` → FAIL。
- [ ] **Step 3 实现**：表面 + 派生表 + 接线（keyboard.ts Esc ⑤ 加 `onTermSearchClose` 回调、App 接线、useCanvasActions terminal 分支、useShellTerminal 常量替换为 `deriveXtermTheme(...)`）。旧 TerminalPanel/Shell 不动（迁移期两壳并存，第 10 期删）。
- [ ] **Step 4 跑** → PASS；`npx vitest run src/modules/terminal src/modules/shell` 既有全绿。
- [ ] **Step 5 对账状态登记 + 跑** `npm run parity -- --grep 'l0\.term'`（12 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): Terminal v2 表面与 xterm 令牌派生主题（终端三快捷键接线）`

---

### 任务 2：CLI 会话面（= §7.5 任务 6.2，C01 补稿状态 `c01-cli`）

**Files:**
- Create: `src/m3x/tools/cli/CliSurface.tsx`、`src/m3x/tests/cliPane.test.tsx`
- Modify（三处追加 + supState 扩展，均在登记表内）: `src/m3x/shell/ImmersiveLayer.tsx`（`#pane-term` 之后追加 `<section class="l0pane" id="pane-cli" />`，位置= sup-01 L1767）、`src/m3x/shell/ZoomTrail.tsx`（L0 顶栏追加 `<span class="sup trail-cur" id="trailNodeCli" title="CLI">CLI</span>`，sup-01 L1514）、`src/m3x/shell/ProjectLayer.tsx`（`#l1Tools` 末尾追加 sup CLI 工具节点，sup-01 L1501 原文：`data-tool="cli"`、`--na:var(--a3)`、文案「agent 命令行 · 会话名 · 绕过开关」）、`src/m3x/shell/supState.ts`（SupStateId 追加 `'c01-cli'` + override 支持）、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: sup-01 `c01-cli`（`openSup('c01-cli')` → level 0、pane-cli，L2397；s22-sup.css L270–272 的四条放出规则已在切片）；CLI 会话行为锚点（上位计划 §1.7 C01 行）：`WorkspaceTabs.tsx:34`、`Shell.tsx:40`、`ShellHeader.tsx:29`——会话名、断开、重启、仅 claude 显示的绕过权限开关；`useShellRuntime` 的 `bypassPermissions`/`isClaudeThemeOutdated`
- Produces: `<CliSurface session demo? />` —— DOM = sup-01 L1767–1781：`.cliwrap` > `.cli-bar`（`.statuschip.ok` 已连接、`.cli-name mono`、断开/重启两钮、`.cli-bypass` + `.switch.warn` role=switch）+ `.tmbody.cli-body`。产品模式接既有 CLI 会话逻辑，判据三件套可达：断开 / 重启 / 绕过开关（仅 claude 时渲染）。

产品模式行为映射（演示模式渲染 sup-01 L1776–1781 的 CLI 输出演示行字面量）：

| sup-01 控件 | 现有逻辑归宿 |
|---|---|
| `.statuschip.ok` 已连接 | `useShellRuntime().isConnected`（connecting → `.statuschip` 无 ok 变体，SSOT 未画中间态，随 C27 类缺口登记 CP） |
| `.cli-name mono` | 会话名（CLI 会话的 `title ?? name`，与 viewmodels 同款取法） |
| 断开钮 | `disconnectFromShell({ suppressAutoConnect: true })` |
| 重启钮 | `connectToShell({ forceRestart: true })` |
| `.switch.warn` 绕过权限 | `bypassPermissions` 偏好读写；仅 `provider === 'claude'` 渲染整段 `.cli-bypass` |

**对账状态：**

```ts
{ id: 'c01-cli', sizes: ['expanded','medium','compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c01-cli');", visibleOnly: true },
```
（App 侧固定装置走 supState override：URL 声明 `c01-cli` → 设属性 + `nav.setPane('cli')`——与 c24-chat 的 override 同款；`#pane-cli.on` 由 setPane 写。整画布比对 + visibleOnly 口径同 c24 四态。）

- [ ] **Step 1 写失败测试**：表面 DOM 与 sup-01 L1767-1781 逐元素相等；绕过开关仅 `provider === 'claude'` 渲染；断开/重启回调触发；sup CLI 工具节点仅在 `data-sup="c01-cli"` 可见（jsdom 断 class/display 语义）；setPane('cli') 时 `#pane-cli.on` 且 dock 高亮不受影响（TOOL_PANE 无 cli）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**（三处追加 + supState + 表面）。**Step 4 跑** → PASS。
- [ ] **Step 5 跑** `npm run parity -- --grep c01-cli`（12 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): CLI 会话面（C01 补稿对账过，断开/重启/绕过开关可达）`

---

### 任务 3：Files 与编辑器（= §7.5 任务 6.3）

**Files:**
- Create: `src/m3x/tools/files/FilesSurface.tsx`（树+编辑器一体的表面）、`src/modules/code-editor/utils/editorTheme.ts`、`src/m3x/tests/filesPane.test.tsx`
- Modify: `src/m3x/tools/ToolPanes.tsx`（挂表面）、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `FileTree` 的数据逻辑参考（`useFileTreeData`/`useExpandedDirectories`，`src/modules/file-tree/hooks/`）、`EditorSidebar`/`CodeEditor`（`src/modules/code-editor/`）的打开文件/未保存守卫行为（C19 深化留任务 8）、`editorExtensions`（CodeMirror 栈）
- Produces:
  - `<FilesSurface project demo? />` —— DOM = SSOT L1349–1393：`.fileswrap` > `.ftree`（`.fbar` 标题行 + `.ftree-list` 的 `.kgroup/.trow[data-kg|data-file]`）+ `.editor`（`.ed-head#edBack+.ed-file+.dirty`、`.ed-code#edCode`、`.ed-foot`）。行为 = L2720–2726 + L2283：`data-kg` 折叠、`data-file` 选中并打开（compact 时 `#canvas` 设 `data-files="editor"`，L2726）、`#edBack` 移除属性（L2283）。`data-files` 由表面状态直写 `#canvas`（supState 同款）。
  - `deriveCodeMirrorTheme(tokens)` —— 手写映射（`editorTheme.ts`）：keyword→`--secondary` 粗体、string→`--tertiary`、comment→`--on-surface-var` 斜体、lineNumber→`--on-surface-var`、正文 `--on-surface` mono 12px/1.75；对账锚点 = `.ed-code` 四令牌（L522–524）+ L521 容器令牌，逐项写进映射表注释与测试。

**对账状态：**

```ts
{ id: 'l0.files', sizes: ['expanded','medium','compact'], root: '#pane-files',
  designSetup: "openTool('files', PROJECTS[0]);" },
```
（SSOT 初始态：树可见、`StreamingMarkdown.tsx` 行 `.sel`、编辑器隐藏——演示模式渲染同一棵树字面量。）

- [ ] **Step 1 写失败测试**：树 DOM 与 L1351-1378 逐元素相等；`data-kg` 折叠/展开；compact 下点文件 → `data-files="editor"` + `.editor` 可见 + `.ed-back` 可见（jsdom 直设 `data-size="compact"`）；点 `#edBack` → 属性移除回树；expanded 下同样属性生效（树隐藏、编辑器出现，L516–516 两档同规则）；`deriveCodeMirrorTheme` 逐项断言。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/code-editor src/modules/file-tree` 既有全绿。
- [ ] **Step 5 跑** `npm run parity -- --grep l0.files`（12 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): Files 与编辑器表面（.ed-back 返回流 + CodeMirror 令牌派生主题）`

---

### 任务 4：Git 四视图（= §7.5 任务 6.4）

**Files:**
- Create: `src/m3x/tools/git/GitSurface.tsx`、`src/m3x/tests/gitPane.test.tsx`
- Modify: `src/m3x/tools/ToolPanes.tsx`、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `useGitPanelController`（`src/modules/git-panel/hooks/useGitPanelController.ts`：status/stage/unstage/commit/branches/worktrees；**`generateCommitMessage` :612–638 首次接上 UI**）；`api.git.*`；既有 modals（C20 外观随任务 8）
- Produces:
  - `<GitSurface project demo? />` —— DOM = SSOT L1398–1467：`.git-bar`（`#branchChip` anchor + `#branchMenu` 菜单、5 个 `.gbtn[data-gop]`、`#gviews` connected button group）+ `.git-main` 四个 `#gview-*` + `#commitBox`。行为 = L2656–2686：`switchGitView`（bgroup `.on` 切换、四视图显隐、`#commitBox.show` 仅 changes）；`#aiCommit` → 真实调 `generateCommitMessage(selected files)` 填入 textarea 并触发 input（演示模式 = L2665 固定文案 + snack 原文）；textarea input ↔ `#btnCommit.disabled`；`data-branch` 切换（`#branchTxt` 更新）、`data-act="worktrees"` 跳工作树视图、`data-gop` 全家族映射到 controller 动作（演示模式 = L2679–2680 snack 原文）；`.chg` 单选。bgroup 的 `:active` flex-grow 动画（L537–538）由切片 CSS 承担，无 JS。
  - 演示数据 = SSOT 字面量（`fixture/states.tsx` 里声明成与 VM 同构的常量，测试逐字段比对）：
    - 更改（L1430–1435）：已暂存 1（`TerminalPanel.tsx` M +38 −6）+ 更改 3（`GithubBoardPanel.tsx` A、`SteeredMessageCard.tsx` M、`scripts/e2e/machines.json` U 未跟踪）；
    - 历史（L1440–1440）：`a3f21c7` 刚刚 / `8ce04d2` 昨天 / `41c09ab` 3 天前，各带 `.graph`（gl+gd）；
    - 分支（L1446–1449）：本地 3（当前 feat/terminal-v2 ↑2↓1、main 落后 2、feat/github-board）+ 远程 2；
    - worktree（L1454–1454）：main 主工作树/当前、feat/terminal-v2 当前（可合并/移除）、docs-site 已锁定（打开/合并禁用态）。
  - `.chg .st` 四态徽章（L547–550）：M/A/D/U → `m/a/d/u` class，产品模式从 controller 的 status 字段映射，映射表进测试。

**对账状态：**

```ts
{ id: 'l0.git.changes',  sizes: ['expanded','medium','compact'], root: '#pane-git',
  designSetup: "openTool('git', PROJECTS[0]);" },
{ id: 'l0.git.commit',   sizes: ['expanded','medium','compact'], root: '#commitBox',
  designSetup: "openTool('git', PROJECTS[0]);" },
{ id: 'l0.git.history',  sizes: ['expanded','medium','compact'], root: '#pane-git',
  designSetup: "openTool('git', PROJECTS[0]); switchGitView('history');" },
{ id: 'l0.git.branches', sizes: ['expanded','medium','compact'], root: '#pane-git',
  designSetup: "openTool('git', PROJECTS[0]); switchGitView('branches');" },
{ id: 'l0.git.worktrees',sizes: ['expanded','medium','compact'], root: '#pane-git',
  designSetup: "openTool('git', PROJECTS[0]); switchGitView('worktrees');" },
```

- [ ] **Step 1 写失败测试**：四视图切换互斥 + commit-box 仅 changes；AI 提交（mock api）填 textarea、disabled 解除、失败路径返回 null 时按钮不动；`data-gop` 每个键派发到 controller 对应动作（假 controller）；`data-branch`/`data-act` 分支；`.chg` 单选；演示模式 DOM 与 L1400-1464 手抄串相等。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/git-panel` 既有全绿。
- [ ] **Step 5 跑** `npm run parity -- --grep 'l0\.git'`（30 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): Git 四视图表面（AI 提交首次接 generateCommitMessage）`

---

### 任务 5：GitHub 看板（= §7.5 任务 6.5）

**Files:**
- Create: `src/m3x/tools/board/BoardSurface.tsx`、`src/m3x/overlays/IssueDialog.tsx`、`src/m3x/tests/boardPane.test.tsx`
- Modify: `src/m3x/tools/ToolPanes.tsx`、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `GithubBoardPanel` + `useGithubIssuesColumns`（`src/modules/github-board/`：load/loadMore/columns/rateLimit）
- Produces:
  - `<BoardSurface project demo? />` —— DOM = SSOT L1472–1497：`.gh-toolbar`（`#ghRepo`、`#ghLoad`、`#ghSearch`、`#ghLabel`/`#ghSort` m3-select、`#ghDir` 方向、`#ghRefresh`）+ `.gh-banner.show`（只读横幅原文）+ `.gh-loadbar`（wave-svg + wavy-label 原文）+ `.gh-cols` 两列（`ghCard` 模板 L2692 逐字符串移植：`.gh-num/.gh-title/.lpill(.alt)/.gh-as/.gh-cmts`）。行为 = L2689–2717：搜索（标题子串或 `#num` 前缀）、label 过滤、三键排序 + 方向翻转、刷新**不清空**搜索与过滤（L2714 语义）、Load → loadbar show + 按钮禁用 → 数据刷新 → 收起（真实走 hook.load；演示模式 = 固定 1300ms/RM 200ms 定时）。计数 `#cntOpen/#cntClosed`。
  - `<IssueDialog num state label title onClose />` —— `#dlgIssue`（`.dialog-layer` > `.dlg`，SSOT L1702–1710：`#dlgIssueNum`、`#dlgIssueState` statuschip、`#dlgIssueLabel` lpill、`#dlgIssueTitle` + `.dlg-actions` 关闭钮）：本任务实现最小对话框（markup + open/close + Esc/遮罩关闭），第 7 期 7.1 对话框体系进来后并轨（Interface 注明，勿扩散）；焦点陷阱与滚动锁不在本期范围（7.1 判据）。

**对账状态：**

```ts
{ id: 'l0.board', sizes: ['expanded','medium','compact'], root: '#pane-board',
  designSetup: "openTool('board', PROJECTS[0]);" },
{ id: 'l0.board.loading', sizes: ['expanded','medium','compact'], root: '#pane-board',
  designSetup: "openTool('board', PROJECTS[0]);",
  interact: "document.getElementById('ghLoadBar').classList.add('show'); document.getElementById('ghLoad').disabled = true;" },
{ id: 'ov.issue', sizes: ['expanded','medium','compact'], root: '#dlgIssue .dlg',
  designSetup: "openTool('board', PROJECTS[0]); openDlg('#dlgIssue');" },
```
（wavy 波浪是 CSS 动画——由 harness 冻结协议处理，无需人工归一；`l0.board.loading` 两侧同段 interact，App 侧 React 状态直出。）

- [ ] **Step 1 写失败测试**：ghCard 模板与 L2692 输出逐字符串相等（含 `data-*` 属性与引号剥离）；过滤/排序/方向四条纯函数用例；刷新保留搜索与过滤；Load 流程状态机（show→禁用→收起）；Issue 卡点击打开 `#dlgIssue` 且三字段回填；演示数据 = GH_O/GH_C 字面量（L2690–2689）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/github-board` 既有全绿。
- [ ] **Step 5 跑** `npm run parity -- --grep 'l0\.board|ov\.issue'`（27 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): GitHub 看板表面（ghRender 移植 + Load wavy + Issue 对话框）`

---

### 任务 6：Stats 与插件节点（= §7.5 任务 6.6，DEC-10）

**Files:**
- Create: `src/m3x/tools/stats/StatsSurface.tsx`、`src/m3x/tools/stats/statsApi.ts`、`src/m3x/tests/statsPane.test.tsx`
- Modify: `src/m3x/tools/ToolPanes.tsx`、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`server/modules/plugins/tests/`（追加一条代理路由用例；若现有 rpc 代理已覆盖则只加测试）

**Interfaces:**
- Consumes（DEC-10 数据来源与 mock 策略，判据）:
  - **真实数据**：插件服务端接口。`bundled-plugins/project-stats/dist/server.js` 自起 HTTP（listen(0)）并应答 `GET /stats?path=…`（L99–103）；服务端既有 rpc 代理 `router.all('/:name/rpc/*')`（`server/modules/plugins/plugins.routes.ts:37`）已可转发——客户端取数 = `GET /api/plugins/project-stats/rpc/stats?path=<projectPath>`，**不改服务端路由**，用一条服务端测试钉住转发路径。失败/插件停用时三卡显示 `—` 并 console.warn（SSOT 未画错误态——缺口随任务 8 的 C27 补稿一并请用户定，登记 CP 清单）。
  - **Mock 策略**：固定装置与对账**不发网络请求**——演示模式渲染 SSOT 示意值字面量（L1505 副标题原文 + L1507–1521 的三卡/五横条/最大文件/最近修改），不 fetch。
  - `PluginTabContent`（`src/modules/plugins/PluginTabContent.tsx`）宿主机制**原样保留**给其它插件（DEC-10）；本表面是第一方实现，不走插件 iframe 宿主。
- Produces: `<StatsSurface projectPath demo? />` —— DOM = SSOT L1502–1523：`.statswrap` > `.t-title/.t-body-s` + `.stats-grid` 三 `.stat-card` + `.set-sec` + `.hbar-row`（`.hfill` 内联 width 与 accent）+ `.list-row` 两组。

**对账状态：**

```ts
{ id: 'l0.stats', sizes: ['expanded','medium','compact'], root: '#pane-stats',
  designSetup: "openTool('stats', PROJECTS[0]);" },
```

- [ ] **Step 1 写失败测试**：演示模式 DOM 与 L1503-1522 逐元素相等（内联 width 逐值）；真实模式 fetch 参数（path=projectPath）、成功渲染、失败渲染 `—`（mock fetch）；statsApi 的 URL 拼装单测；服务端测试：rpc 代理对 `/rpc/stats` 的转发命中插件 `/stats`（现有测试文件追加）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS（含 `npm test` 该条服务端用例）。
- [ ] **Step 5 跑** `npm run parity -- --grep l0.stats`（12 用例）。
- [ ] **Step 6 Commit**: `feat(m3x): Stats 第一方表面（DEC-10：数据走插件 rpc /stats，装置用 SSOT 示意值）`

---

### 任务 7：大数据量压力档（= §7.5 任务 6.7）

**Files:**
- Modify: `src/m3x/fixture/stress.ts`（追加三档数据工厂）、`src/m3x/fixture/states.tsx`（追加 ToolStressState）、`tests/design-geometry/stress.spec.ts`（追加用例）

**Interfaces:**
- Consumes: 任务 3/4 表面的演示模式 props
- Produces: `makeStressGit(kind: 'changes30' | 'commits200')`、`makeStressFiles(kind: 'nodes2000')` —— 固定装置专用（不入产品）。commits200 喂给表面**前**先截断到 50（模拟控制器 `RECENT_COMMITS_LIMIT` 的输出口径，Review Focus 5；注释钉住，不在表面层再截断）。

- [ ] **Step 1 写失败测试**（Playwright geometry）：固定装置 `?state=l0.stress-git&kind=changes30|commits200`、`?state=l0.stress-files&kind=nodes2000`，跑 W5 四类审计（横向溢出/矩形相交/compact 触控目标/文本溢出）断言发现 = 0；commits200 渲染行数 = 50（上限口径断言）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现数据工厂与状态**（超长路径、长 hash、无 expando 的深目录都覆盖）。**Step 4 跑** `npm run geometry` → PASS。
- [ ] **Step 5 Commit**: `test(m3x): 工具面压力档（30 变更/200 提交截断口径/2000 节点树，W5 归零）`

---

### 任务 8：第二批补稿（工具面：C19、C20、C26、C27）并施工（= §7.5 任务 6.8 前半）

**事实**：sup-01 现有 17 个状态里没有这四项（`data-sup` 全表 grep 核实）——先写补稿再施工。

**Files:**
- Modify: `design-X1-412-sup-01.html`（追加四组状态的 CSS+标记+openSup 定义+tbNav 按钮，只追加）、`src/m3x/generated/**`（`npm run design:extract` 重提取，禁手改）、`src/m3x/tools/{files,git,stats}/**`、`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`

**补稿内容范围（归宿按上位计划 §1.7 C 表）:**
- **C19** 编辑器能力 → `.ed-head` 与 `.fbar`：弹出与展开布局、三种视图模式、搜索、右键菜单、上传、未保存守卫、Cmd+S（现状代码锚点 `EditorSidebar.tsx:30`、`FileTreeHeader.tsx:30`、`FileContextMenu.tsx:47`）。建议状态粒度：`c19-editor-views`（视图模式三态）、`c19-editor-search`、`c19-editor-menu`（右键菜单），其余能力落在交互测试不画新稿。
- **C20** Git 操作确认弹窗 → `.dlg` + `.dlg-actions`：新建分支、合并/移除 worktree、删除分支确认（现有 `ConfirmActionModal`/`NewBranchModal`/`MergeWorktreeModal`/`RemoveWorktreeModal`/`NewWorktreeModal` 五个迁到 SSOT 对话框外观；DEC-13：确认**行为**保留现状）。建议状态：`c20-git-confirm`（一稿代表全部确认弹窗，标记用 `#dlgConfirm` 外壳）、`c20-git-newbranch`。
- **C26** 插件页签通用容器 → `.tool-node.dashed` 泛化（第二个示例插件节点）。建议状态：`c26-plugin-node`。
- **C27** Stats 数据源 → 按 DEC-10 画数据来源/加载说明态（与任务 6 登记的「—」缺口一并定稿）。建议状态：`c27-stats-source`。

入库形态（与既有 17 状态同构，逐项）：
- CSS 追加到补稿件的状态区（`[data-sup="<id>"]` 作用域 + `.sup` 元素，L1022–1022 的既有规则）；
- 标记追加到 `#canvas` 对应位置（`.sup` 默认不显示）；
- `SUPS` 表（L2392–2396）追加 `'<id>':{level:…,pane:…}`；
- `#tbNav`（L1305）追加状态按钮；
- `data-note` 说明面板追加一段 `<div data-note="<id>">`（L2354 的 C01 先例）。

**流程（第 3 期教训：补稿件先键验再入库）:**
- [ ] Step 1 起草四组状态（SSOT 令牌与既有组件复用，不发明新样式族）；**真实浏览器逐状态键验**（特征元素可见、三档切换、零控制台错误）后追加入库；补稿草案要点先请用户确认（§5.2）。
- [ ] Step 2 `npm run design:extract` 重提取；`npm run design:check` 过。
- [ ] Step 3 施工：C19 → FilesSurface 增强（守卫/视图模式接既有 hooks）；C20 → git modals 换 `.dlg` 外观 + `l0.git` 各确认动作接上；C26 → `TOOL_META` 泛化机制（viewmodels.ts 追加）+ 表面渲染；C27 → StatsSurface 加载说明态。各配对账状态（`c19-*`/`c20-*`/`c26-*`/`c27-*`，走 `SUP01_URL + openSup`，visibleOnly）。
- [ ] Step 4 `npm run parity -- --grep 'c1[9]|c2[067]'` 全过；`npm run test:client` 全绿。
- [ ] Step 5 Commit: `feat(m3x): 工具面第二批补稿（C19/C20/C26/C27）施工与对账`

---

### 任务 9：收尾（= §7.5 任务 6.8 后半，主会话原生执行）

- [ ] `npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity && npm run geometry && npm run reachability`（对账含第 5/7 期并行批的合并全量，由集成者跑）。
- [ ] `git fetch origin && git rebase main` 后重跑。
- [ ] 结果写入 `X1-412-GATE-RECORD.md` 第 6 期行；计划 §7.5 第 6 期表勾选；deferred minors 与缺口（Stats 错误态、重命名 no-op 类的 CP 清单续页）汇总进 CP 议程（本期无独立 CP，并入下一验收节点）。

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 6 期表 6.1–6.8 逐项 → 任务 1（6.1+接线）、2（6.2/C01）、3（6.3）、4（6.4/C20 弹窗施工在任务 8）、5（6.5）、6（6.6）、7（6.7）、8（6.8 补稿）、9（6.8 收尾）。判据逐条落位：terminalPanel 全绿+shellTerminalTheme 改断言（任务 1 Step 4/5）、断开/重启/绕过可达（任务 2 Step 1）、compact 树→文件→返回（任务 3 Step 1）、C20 按补稿（任务 8）、githubBoardPanel 全绿（任务 5 Step 4）、`RECENT_COMMITS_LIMIT=50` 不变（任务 7）、W5=0（任务 7）。
2. **Step 扫描**：每步一个可检结果；表面组件只给签名与 SSOT 行号对照，组件体不转录；补稿任务保留「草案→用户确认→键验→入库」闸门。
3. **类型一致**：`ToolPanes`/`PanePortal` 任务 1 定义、后续任务只挂载；演示模式 props 家族（demo）在任务 1–6 各自锁定；`SUP01_URL`/`openSup` 与第 2/3 期 harness 一致；states.ts 追加的 15+4 状态 id 与上位计划 6.x 表对账状态列逐一对应。
4. **Review Focus**：主题派生锚点（任务 1/3 映射表+测试）、重开环时序（任务 1 interact 归一+fake rAF）、`.ed-back` 返回流（任务 3 路径测试）、Git 真实/演示分界（任务 4 假 controller 分派表）、压力上限口径（任务 7 截断注释+断言）。
5. **比例**：计划 ≈ 380 行，对应约 18 个新文件、19+3 条新增对账状态族、4 组补稿——无组件体转录，与第 3 期子计划粒度一致。

**需用户确认的裁定**（§7.6 规则 4）：
- ① 文案本期硬编码 zh-CN（SSOT/sup-01 逐字），i18n 键第 9 期成对补——沿用第 3 期裁定①；
- ② CLI 入口：本期按补稿 L2359 的方案 B（仅 L1 工具格进入，dock 五钮不变），**不改 §4.3 锁定的五工具 URL 表**；dock 合并方案（点按进上次用的、长按切换）留待用户裁定后再动；**【2026-12-06 预裁】**dock 合并方案不采用，CLI 入口维持方案 B（L1 工具格进入，dock 五钮不变）；
- ③ `#pane-cli` 的插入位置与 sup-01 一致（`#pane-term` 之后、L0 顶栏追加 `#trailNodeCli`）——两处是对账必需的宿主标记，非功能改动；
- ④ Stats 错误态 SSOT 未画：先以 `—` + console.warn 兜底，正式状态随 C27 补稿定稿（任务 8）。
