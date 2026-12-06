# X1-412 第 7 期（设置与覆盖层）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建成对话框体系（焦点陷阱 / Esc / 滚动锁）、设置 8 分区（含 §1.6 三份分区清单与 `VALID_TABS` 的修正）、确认 / worktree / Issue / cost 对话框、登录与首账户初始化（C21）、统一反馈 snackbar（替换 FileTree toast 与全部原生 `window.confirm`）、新建项目向导（C28）、⌘K 空间搜索与会话管理归宿（C18）；第二批补稿的设置与覆盖层部分（C17、C22、C23）设计并施工（计划 §7.5 第 7 期，R10、R11、N06、N11）。

**Architecture:** 全部覆盖层挂在 `src/m3x/overlays/`（对话框容器 / snackbar / 登录屏 / 向导 / ⌘K）与 `src/m3x/settings/`（设置对话框）两个本期目录；行为与数据一律复用旧模块——设置走 `useSettingsController` 与各 tab 的 hooks，会话管理从 `useSidebarController` 抽纯函数（第 3 期 `renameSessionPure`/`deleteSessionPure` 同款先例），登录走 `AuthContext`，向导走 `ProjectCreationWizard` 的模块逻辑；DOM 逐元素转录 SSOT / 补稿件并经 parity 对账锁定。

**Tech Stack:** React 18 + TypeScript、@playwright/test 1.65.1、vitest（沿用第 1–3 期已装的测试与对账设施，不新增依赖）。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §7.5 第 7 期表（范围 / 来源 / 判据，本子计划不得改动这三样）、§7.6 子计划规则、§7.7 并行施工规则；SSOT = `design-proposals/m3x/design-X1-refine-412.html`；补稿 = `design-X1-412-sup-01.html`（C21 / C28 / C18 已在 CP2 批准的 17 状态内；C17 / C22 / C23 的状态随本计划一并请用户确认，见任务 9）。

## 事实核对记录（2026-11-29，grep 实测）

上位计划引用的 SSOT 行号有漂移，本计划一律用 **2026-11-30 重勘实测行号**（第 2 期 + CP3 两段式位移已机械重勘并抽查；后续施工时若再漂移，以 grep 为准重新定位，不盲抄）：

| 锚点 | 实测行号 | 内容 |
|---|---|---|
| `.dialog-layer` / `.dlg` / `.dlg-scrim` / `.dlg-actions` | L658–665（compact 变体 L884–888） | 对话框层样式 |
| 设置样式 `.set-nav` / `.set-main` / `.set-sec` / `.set-row` | L668–684（compact L891–913；`.tfield` L719–719） | 设置 8 节样式 |
| `#scrLogin` / `.snackbar` 样式 | L721–736 / L738–741 | 登录屏、反馈条 |
| 设置 DOM | L1567–1672（`#setNav` L1570–1577；`.set-head` / `.set-body` 与八个 `data-pane` L1580–1671） | `ov.settings.*` 的转录源 |
| `#dlgConfirm` / `#dlgWorktree` / `#dlgIssue` / `#dlgCost` DOM | L1676–1681 / L1685–1698 / L1702–1711 / L1715–1726 | 任务 1/3 |
| `#searchview` DOM | L1557–1561（`#svInput` L1560、`#svBody` L1563） | ⌘K 面板 |
| `#scrLogin` DOM / snackbar DOM | L1731–1739 / L1743 | 任务 4/5 |
| `snack()` / `openDlg` / `[data-demo]` 通用 | L1886–1890（`snack` L1889，2600ms 自动消失） | 反馈原语 |
| 设置行为脚本 | L2729–2759（`SEC_T` L2730、nav 切换 L2731–2733、provPills L2736–2737、provSub L2740–2742、`flashSave` L2745、switch/`authSwitch` L2746–2750、seg L2753–2755、tfield L2758、theme-card L2759、`openSettings` L2760、gearBtn L2761） | 任务 2 行为对照 |
| ⌘K 脚本 | L2793–2849（`buildPalette` L2796–2826、`paletteGo` L2829–2831、`paletteFilter` L2834–2838、`togglePalette` L2841–2844、input/Enter L2847–2848、btnSearch L2851） | 任务 7 逐函数移植 |
| Esc 链 | L2866–2881（第③ `#searchview` L2868、第④ `.dialog-layer.open` L2869、第⑧ `#scrLogin` L2879） | 任务 1/4/7 接线 |
| `setTheme` | L2764–2768 | 外观主题卡 |

**§1.6 三份分区清单与 `VALID_TABS` 的实测现状**（计划 D25 行点名，任务 2 修正对象；简报里猜的 `SettingsSidebar.tsx:20-27` / `types.ts:121` 实际无恙——`SettingsSidebar.tsx:19-28` 的 8 项与 SSOT 一致、`types.ts:1301` 的 `SettingsMainTab` 8 值是正确基准，均不动）：

1. `src/modules/settings/hooks/useSettingsController.ts:57` `KNOWN_MAIN_TABS` 只有 6 值（缺 `security`、`remoteAccess`）；
2. `src/shared/constants.ts:54-61` `SETTINGS_MAIN_TABS` 只有 6 值（同缺两项）；
3. `src/modules/project-workspace/hooks/useProjectsState.ts:15-17` `KNOWN_SETTINGS_TABS` 有 9 值（多一个死值 `plugins`——旧 `Settings.tsx` 并不渲染 plugins 页签）；
4. `src/modules/project-workspace/hooks/useProjectsState.ts:332` `VALID_TABS = ['chat','files','shell','git','tasks','browser']`，对 `AppTab`（`types.ts:1303`：`chat|files|shell|terminal|git|github-board|plugin:*`）过期——缺 `terminal` / `github-board`，含死值 `tasks` / `browser`。

**`window.confirm` 实测 5 处**（计划成文时为 4 处，现多 1 处；判据是 grep 归零，5 处全替换）：`useCredentialsSettings.ts:79`、`CodeEditor.tsx:87`、`useEditorSidebar.ts:61`、`useChatComposerState.ts:469`、`useMcpServers.ts:489`。

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改；要改样式改 SSOT / 补稿件，走 §5.2。
- DOM 契约（§4.2）：id 与 class 名不改；对话框 / 设置 / 登录 / ⌘K 的 DOM 逐元素等于 SSOT 或补稿件对应标记；`data-sup` 语义照任务 8 既定裁定（PROP-007 沿用：状态成立时在 `#canvas` 上如实设属性，CSS 一字不改）。
- 共享文件**只允许追加**：`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`X1-412-DEVIATIONS.md`、两份 i18n 语言包、`design-X1-412-sup-01.html`（追加状态）。i18n 键位不补（继承第 3 期裁定①：本期 DOM 内静态中文逐字取自 SSOT / 补稿件，键位第 9 期成对回填）。
- 旧模块（`src/modules/**`、`src/shared/**`）的改动只限四类：① §1.6 点名的三份清单 + `VALID_TABS` 修正；② 7.5 点名的 FileTree toast 与 `window.confirm` 替换；③ C18 抽取的纯函数（在既有文件内追加导出，不搬逻辑）；④ 纯函数导出型小改（`sanitizeBranchForFolder` 加 export）。其余一概不碰（范围蔓延防线）。
- 对账豁免只能引用 `X1-412-DEVIATIONS.md` **已批准**编号；本期预登记的三条新 DEV 行（任务 8）随本计划确认后即视为已批准。
- npm install 一律 `HUSKY=0`；服务端全量测试不与其它重活并行（V-27）；全量 parity 用 `--workers=2`（第 3 期裁定，4 workers 会放大引擎 spec 超时）。
- 文案：本期 DOM 内的静态中文逐字取自 SSOT / 补稿件（W1 连文本一起比）。
- 第 5、6 期并行时的互踩防线：`src/modules/**` 的四类小改与第 5/6 期的文件可能重叠（`useChatComposerState.ts`、`FileTree.tsx`），SDD 控制器在派发任务 5 前先 rebase 并核对冲突；冲突时以先落地者为准、重排任务 5。
- 每个任务收尾：全绿（`npm run test:client` + 该任务新增对账/单测）→ commit（conventional 中文 message）。

## Review Focus

1. **对话框三件套的原样移植纪律**：焦点陷阱 / Esc / 滚动锁从 `src/shared/ui/Dialog.tsx:101,122-174` 原样移植进 m3x 容器（同一条 `FOCUSABLE_SELECTOR`、capture 阶段 `stopPropagation`、Tab 首尾循环、`body.style.overflow` 还原、关闭还焦）；`ov.confirm` 既有 12 例必须原样保持绿。Esc 有两条通道（DialogLayer 的 capture 先行并拦截，keyboard 链的 bubble 兜底），同一对话框只能关一次——单测钉住。
2. **状态持有层 × 键盘链（第 3 期台账 L181 裁定的落地）**：凡被 React 状态持有的层，Esc 必须经状态回调关闭、不许摘类。任务 7 把 ③（`#searchview`）改回调、任务 4 把 ⑧（`#scrLogin`）改回调、任务 1 把 ④ 改成「关最上层开着的对话框」；每接入一个状态持有层都要接回调，**终审时逐条再核一遍**（写进任务 10 清单）。
3. **清单修正的口径**：统一到 `SettingsMainTab` 的 8 值（`types.ts:1301`）；SSOT 的 `data-sec` id（`appear`/`notif`/`remote`）与 `SettingsMainTab` 值（`appearance`/`notifications`/`remoteAccess`）不同——m3x DOM 用 SSOT id（W1 比 `data-*`），控制器用类型值，映射表进单测；`?settings=plugins` 深链回退 `agents`（旧行为变化，单测钉住）；`VALID_TABS` 对齐 `AppTab`，`localStorage.activeTab` 里的旧死值（`tasks`/`browser`）走既有回退分支。
4. **`window.confirm` 归零的两壳并存**：替换不能让旧壳在迁移期（至第 10 期）丢失确认——丢弃未保存更改的 confirm 变 no-op 是数据丢失。裁定（见裁定③）：统一反馈服务放 `src/m3x/overlays/feedback.tsx`（store + `<FeedbackHost/>`），新旧两个入口各挂一个 host；`grep -rn "window.confirm" src` 归零是任务 5 的验收命令，原文写进 Step。
5. **补稿状态的产品化与 DEV 行**：7.8 给既有 DOM 增补元素（节点菜单加归档项、星座头加星标/项目菜单、⌘K 加模式行），会打破 `l2.node-menu`、`l1.project`、`ov.palette` 的既有 W1——三条 DEV 行随计划预登记，不许静默漂移（第 3 期任务 7 M4 教训：每一处差异都必须有一行）。

---

## 跨任务 / 跨期接线登记表（动这些点的任务负责接上；收尾终审逐条核）

| 接线点 | 现状（占位） | 接线任务 |
|---|---|---|
| `keyboard.ts:54-59` Esc ③ `#searchview` 摘类 | DOM 查询兜底 | 任务 7 → `handlers.onPaletteClose()`（状态关闭；DOM 检测保留） |
| `keyboard.ts:60-67` Esc ④ `handlers.onDialogClose` | 只关 `#dlgConfirm`（App.tsx:212） | 任务 1 → `dialogs.closeTopmost() \|\| canvas.cancelDelete()`；后续每个状态持有层接入时并进 closeTopmost |
| `keyboard.ts:85-90` Esc ⑧ `#scrLogin` 摘类 | DOM 查询兜底 | 任务 4 → `handlers.onScrLoginEsc()`（产品实现为 no-op，见裁定④） |
| `App.tsx:61` `onNewProjectRequest` / `useCanvasActions.onFabAction('project')` / `onDockFabAction('project')` | no-op | 任务 6 → `dialogs.openDialog('wizard')`；`EmptyCanvas.onNewProject` 同（任务 6 一并接） |
| `App.tsx:66` `onPalettePlaceholder` | no-op | 任务 7 → `togglePalette()` |
| `CanvasTopBar.tsx:19` `gearBtn` 无 onClick | 死按钮 | 任务 2 → `dialogs.openDialog('settings')` |
| `CanvasTopBar.tsx:16` `btnSearch` 无 onClick | 死按钮 | 任务 7 → `togglePalette(true)` |
| `EmptyStates.tsx:58` `onViewArchived` | 回调占位（C24） | 任务 8 → 打开 ⌘K「已归档」模式 |
| `useCanvasActions.ts` L2314 注记：新建会话的 snack 属第 7 期 | 不弹 | 任务 5 → 成功后 `snack('已新建「<标题>」')`（文案照 SSOT newSessionNode 的 snack 语义） |
| `#dlgCost` 的触发源（`#tokenChip`、`data-cost` 菜单项，SSOT L2553/L2557） | 在 composer（第 5 期） | 任务 3 交 `dialogs.openDialog('cost')`；触发接线登记给 5.8——5 未落地前产品入口无触发（固定装置可开） |
| Git / 文件 / 提交 / 分支的 palette 条目数据源 | 第 6 期面板 | 任务 7 用 provider 注册表占结构，6.x 落地后注册真源；在此之前这些分区的产品入口不渲染（固定装置喂演示数据做对账） |
| `SidebarRecentConversations` / SSE 会话搜索 / 归档列表 | 旧壳侧栏 | 任务 8 抽纯函数 /薄 hook 接入 ⌘K 三模式 |

---

## 执行拓扑（SDD 串行 + 每任务独立评审）

第 3 期台账既定裁定：同一工作树内实现代理**串行**执行（并行会撞 git index）；下表文件所有权用于防跨任务越界。第 5/6 期并行互踩见 Global Constraints。

| 序 | 任务 | 主要文件所有权 |
|---|---|---|
| 1 | 任务 1 对话框体系 | `src/m3x/overlays/{DialogLayer.tsx,useDialogs.ts,ConfirmDialog.tsx}`、`src/m3x/tests/dialogLayer.test.tsx`、`src/m3x/App.tsx`、`src/m3x/shell/keyboard.ts`(④) |
| 2 | 任务 2 设置 8 分区 + 清单修正 | `src/m3x/settings/**`、`src/m3x/tests/settingsDialog.test.tsx` + 三份清单/`VALID_TABS` 所在 4 文件的小改与单测 |
| 3 | 任务 3 worktree/Issue/cost 对话框 | `src/m3x/overlays/{WorktreeDialog,IssueDialog,CostDialog}.tsx`、`src/m3x/tests/dialogs.test.tsx`、`NewWorktreeModal.tsx`(加 export) |
| 4 | 任务 5 统一反馈 | `src/m3x/overlays/feedback.tsx`、`src/m3x/tests/feedback.test.tsx`、5 处 confirm 所在文件、`FileTree.tsx`、`src/App.tsx`(挂 host)、`useCanvasActions.ts`(snack) |
| 5 | 任务 4 登录与首账户 | `src/m3x/overlays/{AuthGate,LoginScreen}.tsx`、`src/m3x/tests/login.test.tsx`、`src/m3x/shell/keyboard.ts`(⑧)、`tests/reachability/` |
| 6 | 任务 6 新建项目向导 | `src/m3x/overlays/WizardDialog.tsx`、`src/m3x/tests/wizard.test.tsx`、`App.tsx`(接线) |
| 7 | 任务 7 ⌘K | `src/m3x/overlays/Palette.tsx`、`src/m3x/tests/palette.test.tsx`、`CanvasTopBar.tsx`、`keyboard.ts`(③) |
| 8 | 任务 8 会话管理归宿 | `useSidebarController.ts`(追加纯函数)、`src/m3x/shell/{Node,ProjectLayer}.tsx`、`src/m3x/overlays/Palette.tsx`(模式)、`src/m3x/tests/sessionMgmt.test.tsx`、`tests/reachability/` |
| 9 | 任务 9 C17/C22/C23 补稿 + 施工 | `design-X1-412-sup-01.html`(追加)、`src/m3x/settings/**` 追加、`src/m3x/tests/settingsDialog.test.tsx` 追加 |
| 10 | 任务 10 收尾 | 门禁、rebase、`X1-412-GATE-RECORD.md`、计划勾选（主会话原生） |

共享文件纪律：`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`X1-412-DEVIATIONS.md` 各任务**只追加**；每任务合并后跑一次 `npm run parity -- --grep 'ov\.|c2[18]'` 全量回归。

---

### 任务 1：对话框体系（= §7.5 任务 7.1）

**Files:**
- Create: `src/m3x/overlays/DialogLayer.tsx`、`src/m3x/overlays/useDialogs.ts`、`src/m3x/tests/dialogLayer.test.tsx`
- Modify: `src/m3x/overlays/ConfirmDialog.tsx`（改由 DialogLayer 承载）、`src/m3x/App.tsx`（Esc ④ 组合）、`src/m3x/shell/keyboard.ts`（④ 注释与语义不变，动作经回调）、`tests/design-parity/states.ts`（追加 `ov.worktree`）、`src/m3x/fixture/states.tsx`（追加 WorktreeState）

**Interfaces:**
- Consumes: `ConfirmDialog`（m3x 既有）；`Dialog.tsx:101,122-174` 的三件套逻辑（移植源）
- Produces:

```ts
// DialogLayer.tsx —— .dialog-layer/.dlg-scrim/.dlg（SSOT L658-665 DOM，含 compact 变体类，切片已带 CSS）
export type DialogLayerProps = {
  id: string                       // .dialog-layer 的 id（dlgSettingsLayer/dlgConfirm/…）
  open: boolean
  variant?: 'default' | 'wide'     // .dlg | .dlg.wide（设置/向导用 wide）
  role?: 'dialog' | 'alertdialog'  // 缺省 dialog；删除确认用 alertdialog
  ariaLabel: string
  onClose: () => void              // scrim 点击、[data-dlg-close]、Esc 统一走它（状态关闭）
  style?: React.CSSProperties      // #dlgIssue 的内联宽 min(600px,100%) 等
  children: React.ReactNode
}
// useDialogs.ts —— 顶层对话框状态机（单个 hook 持有全部顶层对话框，Esc ④ 由此关最上层）
export type DialogKind = 'settings' | 'wizard' | 'worktree' | 'issue' | 'cost'
export function useDialogs(): {
  isOpen: (k: DialogKind) => boolean
  settingsTab: SettingsMainTab                              // openDialog('settings', {tab}) 带的初值
  openDialog(k: DialogKind, arg?: { settingsTab?: SettingsMainTab }): void
  closeDialog(k: DialogKind): void
  /** 按 SSOT DOM 顺序（settings→wizard→worktree→issue→cost）关第一个开着的；全关返回 false。 */
  closeTopmost(): boolean
}
```

- [ ] **Step 1 写失败测试**（`dialogLayer.test.tsx`，vitest + jsdom）：Tab 在首/尾可聚焦元素上循环不出容器（含单可聚焦元素退化）；Esc → `onClose` 恰一次且 `stopPropagation`（keyboard 链不再收到）；开时 `body.style.overflow='hidden'`、关时还原原值；关闭后焦点还原到打开前的元素；`[data-dlg-close]` 子元素与 scrim 点击都触发 `onClose`；`open=false` 不渲染。
- [ ] **Step 2 跑** `npx vitest run src/m3x/tests/dialogLayer.test.tsx` → FAIL。
- [ ] **Step 3 实现**：`DialogLayer` 按 Dialog.tsx 三件套逐行移植（选择器、capture、时序都照抄）；`useDialogs` 按 Produces 实现；`ConfirmDialog` 改为 DialogLayer 的薄壳（DOM 输出不变——`ov.confirm` 12 例回归必须全绿）；App 的 Esc ④ 改 `onDialogClose: () => { if (!dialogs.closeTopmost()) canvas.cancelDelete() }`。
- [ ] **Step 4 跑** → PASS；`npm run parity -- --grep ov.confirm` 12/12 回归。
- [ ] **Step 5 对账状态**：`ov.worktree`（首个消费者，DOM 是任务 3 的——本任务先以 SSOT 直录的静态 WorktreeState 占位对账，任务 3 换真组件）：

```ts
// tests/design-parity/states.ts 追加。只比 .dlg：scrim 半透明，背后是画布内容（ov.confirm 同款口径）。
{ id: 'ov.worktree', sizes: ['expanded', 'medium', 'compact'], root: '#dlgWorktree .dlg',
  designSetup: "openDlg('#dlgWorktree');" },
```

- [ ] **Step 6 跑** `npm run parity -- --grep 'ov\.(confirm|worktree)'` → 24/24。
- [ ] **Step 7 Commit**: `feat(m3x): 对话框容器（焦点陷阱/Esc/滚动锁自 Dialog 原样移植）与顶层对话框状态机`

---

### 任务 2：设置 8 分区 + 三份清单修正（= §7.5 任务 7.2）

**Files:**
- Create: `src/m3x/settings/SettingsDialog.tsx`、`src/m3x/settings/SettingsNav.tsx`、`src/m3x/settings/panes.tsx`（八分区行词汇的展示层）、`src/m3x/tests/settingsDialog.test.tsx`
- Modify: `useSettingsController.ts:57`、`src/shared/constants.ts:54-61`、`useProjectsState.ts:15-17,332`（四处清单小改）、`src/m3x/App.tsx`（挂 SettingsDialog + gearBtn 接线）、`src/m3x/shell/CanvasTopBar.tsx`（gearBtn onClick prop）、`tests/design-parity/states.ts`（追加 `ov.settings.*` 八个）、`src/m3x/fixture/states.tsx`（追加八个 fixture）、新建各清单的单测文件（跟在被改模块的 tests 目录约定处）

**Interfaces:**
- Consumes: `useSettingsController({isOpen, initialTab})` 原样（含 `providerAuthStatus`/`projectSortOrder`/`codeEditorSettings`/`notificationPreferences` 等）；各 tab 的 hooks 原样（`useGitSettings`、`useCredentialsSettings`、`useDesktopNotifications`、`useWebPush`）；任务 1 `DialogLayer variant="wide"` + `useDialogs`；m3x 主题引擎（主题卡 → `data-theme-pick`，对应 SSOT `setTheme` L2764–2768）；`i18n.language`（语言 seg2）
- Produces:
  - `<SettingsDialog open initialTab onClose />` —— `#dlgSettingsLayer`（DOM 对照 SSOT L1567–1672）：`.set-nav` 八个 `ni[data-sec]`（顺序 = SSOT：agents/appear/git/api/notif/remote/security/about）+ `.set-head`（`#setTitle` 语义的 h2、`.saves` 保存指示、关闭钮）+ `.set-body` 八个 `data-pane`。分区块级切换、`SEC_T` 标题、`.saves` 的 `show`（由 `saveStatus` 映射，1600ms 退场——`flashSave` L2745 语义）各一条单测。
  - 分区 id ↔ `SettingsMainTab` 映射表（`appear↔appearance`、`notif↔notifications`、`remote↔remoteAccess`，其余同名）导出常量，单测遍历两侧集合相等。
  - 各分区的控制绑定（逻辑用旧 hooks，DOM 用 SSOT 行词汇 `.set-row/.switch/.m3-select/.tfield/.pillbar/.seg2/.theme-cards`）：agents（provPills 绑 `providerAuthStatus`、provSub 四子页签）、appear（主题卡/语言/项目排序/编辑器四行）、git（user.name/email）、api（令牌列表 + 删除 → 任务 5 的 `requestConfirm`）、notif（通道 + 事件类型 + 提示音测试）、remote（RemoteAccessTab 数据，展示层重画）、security（`authRequired` 开关 → SecuritySettingsTab 的 api，行为接任务 4）、about（版本行）。SSOT 里 `data-demo` 占位按钮一律换成真实动作或留给任务 9 的 C22（逐行登记到任务报告）。
- [ ] **Step 1 写失败测试**：四个清单修正的单测（KNOWN_MAIN_TABS=8 且含 security/remoteAccess；SETTINGS_MAIN_TABS=8；KNOWN_SETTINGS_TABS=8 且不含 plugins、`?settings=plugins` 归一为 agents；VALID_TABS 接受 terminal/github-board、拒绝 tasks/browser、`plugin:` 前缀照常）+ nav 切换/pill/subtab/saves 映射/分区绑定冒烟。
- [ ] **Step 2 跑** → FAIL（清单还是 6/6/9 与旧 VALID_TABS）。
- [ ] **Step 3 实现**：清单修正（最小 diff，逻辑不动）+ SettingsDialog 八分区。
- [ ] **Step 4 跑** → PASS；`npx vitest run src/modules/settings src/modules/project-workspace` 既有测试全绿（旧 tab 组件与控制器测试不动）。
- [ ] **Step 5 对账状态**（八个，全部 `root: '#dlgSettingsLayer .dlg'`；designSetup 两行——先开再切节）：

```ts
{ id: 'ov.settings.agents', sizes: ['expanded','medium','compact'], root: '#dlgSettingsLayer .dlg',
  designSetup: "openSettings();" },   // 缺省节即 agents（SSOT L1580 初始态）
{ id: 'ov.settings.appear', …, designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"appear\"]').click();" },
// git / api / notif / remote / security / about 同款，换 data-sec 值
```

fixture 每个状态渲染 SettingsDialog 并喂与 SSOT 字面量同值的演示数据（provider 行、PAT 尾号 6f2a 等）。
- [ ] **Step 6 跑** `npm run parity -- --grep 'ov\.settings\.'` → 96/96（compact 的 set-nav 横排药丸布局由切片保证）。
- [ ] **Step 7 Commit**: `feat(m3x): 设置 8 分区对账过 SSOT，三份分区清单与 VALID_TABS 修正各有单测`

---

### 任务 3：确认、worktree、Issue、cost 对话框（= §7.5 任务 7.3）

**Files:**
- Create: `src/m3x/overlays/{WorktreeDialog,IssueDialog,CostDialog}.tsx`、`src/m3x/tests/dialogs.test.tsx`
- Modify: `src/modules/git-panel/modals/NewWorktreeModal.tsx`（`sanitizeBranchForFolder` 加 `export`，逻辑不动）、`tests/design-parity/states.ts`（追加 `ov.issue`、`ov.cost`）、`src/m3x/fixture/states.tsx`、`src/m3x/App.tsx`（三个对话框挂载 + `useDialogs` 已有状态）

**Interfaces:**
- Consumes: 任务 1 `DialogLayer`；`NewWorktreeModal` 的分支名 → 文件夹名预览逻辑（导入导出的 `sanitizeBranchForFolder`）；`GithubIssueDetailModal` 的数据形状（`{issue, owner, repo, onClose}`，展示层按 SSOT 重画：`gh-num`/`statuschip`/`lpill`/评论 `.set-row`）；`#dlgCost` DOM 转录（SSOT L1715–1726）；`DELETE_CONFIRM_PROPS`（#dlgConfirm 既有，复审即可）
- Produces:
  - `<WorktreeDialog open branch basebranches repositoryRoot onClose onCreate />` —— `#dlgWorktree`（DOM 对照 L1685–1698）：分支名 `tfield`、基于 `m3-select`、目标文件夹 `rulechip` 预览（真 `sanitizeBranchForFolder`）、「创建后打开」`switch`、动作条；`onCreate(branch, base, openAfter)` 由 App 注入 git 侧创建流程（与旧 `NewWorktreeModal.onCreate` 同一服务端端点；git 面板属第 6 期，未落地前产品入口不触发，登记表已载）。
  - `<IssueDialog open issue onClose />` —— `#dlgIssue`（L1702–1711）；「在 GitHub 查看」外链（`window.open`，与旧模态一致）。
  - `<CostDialog open onClose usage />` —— `#dlgCost`（L1715–1726）；触发源接线归 5.8（登记表）。
- [ ] **Step 1 写失败测试**：worktree 预览逐字符等于 sanitize 结果（含 `feat/expressive-ui → feat-expressive-ui`）；三个对话框 Esc/scrim/`data-dlg-close` → `onClose`；Issue 外链参数正确；cost 关闭即 `closeDialog('cost')`。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS；`ov.confirm` 与既有 `githubBoardPanel` 测试回归绿。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'ov.issue', sizes: ['expanded','medium','compact'], root: '#dlgIssue .dlg',
  designSetup: "openDlg('#dlgIssue');" },
{ id: 'ov.cost',  sizes: ['expanded','medium','compact'], root: '#dlgCost .dlg',
  designSetup: "openDlg('#dlgCost');" },
```

fixture 喂 SSOT 同值演示数据（#214 / Open / refactor / 两评论；12.4k 用量行）。
- [ ] **Step 6 跑** `npm run parity -- --grep 'ov\.(issue|cost|worktree|confirm)'` → 48/48。
- [ ] **Step 7 Commit**: `feat(m3x): worktree/Issue/cost 对话框对账过 SSOT，确认链复审接入对话框状态机`

---

### 任务 4：统一反馈 snackbar（= §7.5 任务 7.5）

**Files:**
- Create: `src/m3x/overlays/feedback.tsx`、`src/m3x/tests/feedback.test.tsx`
- Modify: `FileTree.tsx:38-53`（toast → `showSnackbar`）、5 处 `window.confirm` 所在文件、`src/App.tsx`（旧壳挂 `<FeedbackHost/>`，两行）、`useCanvasActions.ts`（新建会话成功 snack，登记表行）、`tests/design-parity/states.ts`（追加 `ov.snackbar`）、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: snackbar DOM / 行为（SSOT L738–741、L1743、`snack()` L1889：2600ms 自动退场、`知道了` 立即关）；`ConfirmDialog`（确认语义复用）
- Produces:

```ts
// feedback.tsx —— 模块级 store，新旧两壳共用的唯一反馈入口（取代 toast 与 window.confirm）
export function showSnackbar(message: string): void        // 2600ms 自动消失；重复调用重置计时（SSOT 同款）
export function requestConfirm(opts: {
  ariaLabel: string; title: string; body: string
  confirmLabel: string; cancelLabel?: string               // 缺省「取消」
}): Promise<boolean>
export function FeedbackHost(): JSX.Element                // 挂在 #canvas 内（m3x App）与旧壳根（src/App.tsx）各一次
```

- [ ] **Step 1 写失败测试**：store 契约（show 后 host 呈现 `.snackbar.show`、2600ms 假计时器自动消失、`知道了` 立即关、连击重置计时）；`requestConfirm` 确认/取消两个 resolve 分支（Esc=取消）；`FileTree` 的复制/重命名等反馈改走 store（旧 toast 断言随改）；每处被替换的 confirm 在其模块测试里改为断言 `requestConfirm` 被调（拒绝则不执行原动作）。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现**：store + host；替换 5 处 confirm（语义映射：破坏性/丢弃确认 → `requestConfirm`；信息性反馈 → `showSnackbar`）；FileTree 的 `showToast` 内部改调 `showSnackbar`（组件 API 不变，调用方零改动）；`useCanvasActions` 加 `notify` 依赖并在新建成功处弹「已新建「<标题>」」。
- [ ] **Step 4 跑** `npm run test:client` 全绿。
- [ ] **Step 5 验收命令（判据原文）**：`grep -rn "window.confirm" src` → **0 行**；`grep -rn "showToast" src/modules/file-tree` 的旧 toast DOM 断言清零。
- [ ] **Step 6 对账状态**：

```ts
{ id: 'ov.snackbar', sizes: ['expanded','medium','compact'], root: '#snackbar',
  designSetup: "snack('已新建「新会话 · 第 1 号」');" },
```

- [ ] **Step 7 跑** `npm run parity -- --grep ov.snackbar` → 12/12。
- [ ] **Step 8 Commit**: `feat(m3x): 统一反馈 snackbar 与确认服务，FileTree toast 与 5 处 window.confirm 替换归零`

---

### 任务 5：登录与首账户初始化（= §7.5 任务 7.4）

**Files:**
- Create: `src/m3x/overlays/AuthGate.tsx`、`src/m3x/overlays/LoginScreen.tsx`、`src/m3x/tests/login.test.tsx`、`tests/reachability/settings-overlays.spec.ts`
- Modify: `src/m3x/App.tsx`（M3xApp 的 AuthProvider 内挂 AuthGate）、`src/m3x/shell/keyboard.ts`（⑧ → `handlers.onScrLoginEsc`）、`tests/design-parity/states.ts`（追加 `ov.login`、`c21-setup`）、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `AuthContext`（`user`/`isLoading`/`needsSetup`/`login`/`logout`，`AuthContext.tsx:143,337`）；`SetupForm` 的首账户初始化流程逻辑；任务 4 `showSnackbar`（登录失败反馈——SSOT 登录卡无错误槽位，用统一反馈原语）；`ProtectedRoute.tsx:14-31` 的门序（loading → setup → login）
- Produces:
  - `<AuthGate>{children}</AuthGate>` —— 门序同 ProtectedRoute：`isLoading` → 现成 `AuthLoadingScreen`（过渡件，无对账状态）；`needsSetup` → `#scrLogin.open` + C21 初始化卡（DOM 对照 sup-01 L2212–2216：`.login-card.sup` + `.login-steps`「创建账户→进入画布」），并在 `#canvas` 上设 `data-sup="c21-setup"`（PROP-007 裁定沿用）；`!user` → `#scrLogin.open` + 登录卡（DOM 对照 SSOT L1731–1739：brand / `t-headline` 欢迎回来 / 两个浮动标签 `.field` / 眼睛切换 / 登录钮 / `.login-foot` 与版本号）；文案逐字取 SSOT。
  - keyboard ⑧ 改回调 `onScrLoginEsc(): void`——产品实现为 no-op（裁定④：真实鉴权门不可 Esc 退出；SSOT 的 `openScr('workspace')` 是演示稿架语义）。链结构不变（命中即 return）。
- [ ] **Step 1 写失败测试**：门序三态矩阵；登录卡 DOM 与 SSOT L1731–1739 逐元素相等（去动态值）；提交 → `auth.login` 调用、失败 → `showSnackbar`、成功 → children 呈现；初始化卡 DOM 对照 sup-01；Esc 在登录屏时只命中 ⑧ 的回调且不解除门。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS（`AuthContext` 既有测试不动）。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'ov.login', sizes: ['expanded','medium','compact'], root: '#scrLogin',
  designSetup: "openScr('login');" },
{ id: 'c21-setup', sizes: ['expanded','medium','compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c21-setup');", visibleOnly: true },
```

- [ ] **Step 6 可达性测试**（`settings-overlays.spec.ts`，真实隔离后端，自建自清）：设置 → 安全 → 开「需要登录」→ 重载 → 登录屏出现 → 用测试账户登录 → 工作区可达 → 关回「需要登录」并确认免登录恢复；实例无账户时（needsSetup）走一遍 C21 初始化再登录。
- [ ] **Step 7 跑** `npm run parity -- --grep 'ov\.login|c21-setup'` + `npm run reachability` → 全过。
- [ ] **Step 8 Commit**: `feat(m3x): 登录屏与首账户初始化对账过 SSOT/补稿，需要登录流程可达`

---

### 任务 6：新建项目向导（= §7.5 任务 7.6）

**Files:**
- Create: `src/m3x/overlays/WizardDialog.tsx`、`src/m3x/tests/wizard.test.tsx`
- Modify: `src/m3x/App.tsx`（`onNewProjectRequest` / `canvas.onFabAction('project')` / `onDockFabAction('project')` / `EmptyCanvas.onNewProject` 四处接 `openDialog('wizard')`）、`tests/design-parity/states.ts`（追加 `c28-wizard1`、`c28-wizard2`）、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `ProjectCreationWizard` 的步骤机与全部 hooks/utils（`initialFormState`：workspacePath/githubUrl/tokenMode/令牌，`ProjectCreationWizard.tsx:15-29`；`FolderBrowserModal`、`GithubAuthenticationCard` 的数据流原样复用）；`{onClose, onProjectCreated}` 同签名；任务 1 `DialogLayer variant`（#dlgWizard 宽 min(580px,100%)，切片已带）
- Produces: `<WizardDialog open onClose onProjectCreated />` —— `#dlgWizard`（DOM 对照 sup-01 L2225–2252）：`.wz-steps` 三步（类型/配置/确认）、`.wz-1` 类型卡（`wz-types` radiogroup：现有工作区/新建工作区）+ 配置字段（路径 + 浏览 + GitHub URL + 身份验证下拉）、`.wz-2` 配置回看（`wz-review` 的 `.set-row`）、创建中 `.wz-progress`、动作条两组（`wz-acts-1/2`）。步骤 1 时 `#canvas` 设 `data-sup="c28-wizard1"`、步骤 2/3 设 `c28-wizard2`（步骤指示的 done 样式由 `.ws.done` 类自管，CSS 零改动）。「添加现有工作区」（EmptyCanvas 次按钮）= 同一向导预选「现有工作区」类型（C24 补稿说明里「并入向导第一步」的待定项维持待定，不在本期另作裁定）。**【2026-12-06 预裁】**维持「并入向导第一步并预选」，不拆独立动作。
- [ ] **Step 1 写失败测试**：三步推进（类型选择 → 配置校验 → 回看 → 创建）；类型卡 radiogroup 语义（sel/aria-checked）；预选现有工作区入口；创建成功 → `onProjectCreated` → 关闭；取消/`data-dlg-close` → 关闭；`data-sup` 随步骤切换。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS（wizard 模块既有测试不动）。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'c28-wizard1', sizes: ['expanded','medium','compact'], root: '#dlgWizard .dlg',
  designUrl: SUP01_URL, designSetup: "openSup('c28-wizard1');", visibleOnly: true },
{ id: 'c28-wizard2', sizes: ['expanded','medium','compact'], root: '#dlgWizard .dlg',
  designUrl: SUP01_URL, designSetup: "openSup('c28-wizard2');", visibleOnly: true },
```

- [ ] **Step 6 跑** `npm run parity -- --grep c28` → 24/24；可达性：0 项目实例点「新建项目」走到向导第一步（补第 3 期遗留的占位）。
- [ ] **Step 7 Commit**: `feat(m3x): 新建项目向导对账过 C28 补稿，画布/FAB/dock/空态四处入口接通`

---

### 任务 7：⌘K 空间搜索（= §7.5 任务 7.7）

**Files:**
- Create: `src/m3x/overlays/Palette.tsx`、`src/m3x/tests/palette.test.tsx`
- Modify: `src/m3x/shell/keyboard.ts`（③ → `handlers.onPaletteClose`）、`src/m3x/shell/CanvasTopBar.tsx`（btnSearch 接 `togglePalette(true)`）、`src/m3x/App.tsx`（挂 Palette、`onPalettePlaceholder` 退役）、`tests/design-parity/states.ts`（追加 `ov.palette`）、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: `buildPalette`/`paletteFilter`/`togglePalette`（SSOT L2796–2849 逐函数移植）；`#searchview` DOM（L1557–1561）；VM 层（`constellations` 的项目/会话、`FIXED_TOOLS`）；任务 1 `useDialogs`（打开设置）、任务 4 `showSnackbar`（Git 动作的反馈文案照 SSOT）、`useM3xNav`（`openProject`/`openNode`/`openTool`）、m3x 主题引擎（切换主题）
- Produces:

```ts
export type PaletteItem = { sec?: string; icon: string; label: string; sub: string; go: () => void }
export type PaletteProviders = {
  operations(): PaletteItem[]      // 新建会话节点/新建终端/打开设置/切换主题/Bubble 演示（go 全部接真实回调）
  projects(sources): PaletteItem[] // 星座 · 项目（VM）
  sessions(sources): PaletteItem[] // 会话节点（VM）
  tools(sources): PaletteItem[]    // 工具节点（FIXED_TOOLS）
  git?(): PaletteItem[]; files?(): PaletteItem[]; commits?(): PaletteItem[]   // 第 6 期落地后注册
}
export function togglePalette(force?: boolean): void   // open 状态在 App；开时清空输入、聚焦 #svInput
// paletteFilter(q)：子串（toLowerCase includes）过滤 .sv-item；Enter 触发第一个可见项（L2848-2848）
```

- [ ] **Step 1 写失败测试**：`buildPaletteItems` 分区顺序与 SSOT L2796–2818 逐区一致（操作 5 项 / 星座 / 会话 / 工具 / Git / 文件 / 提交·分支）；过滤子串命中与清空；Enter 直达第一个可见；open 时 `#svInput` 聚焦；Esc ③ 经回调关闭且键盘链不再下探；每个 `go` 派发正确回调（Bubble 演示无会话时 snack 文案照 SSOT L2803）。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS；`keyboard.test` 既有 26 例随 ③ 回调化更新（先 RED 后 GREEN）。
- [ ] **Step 5 对账状态**：

```ts
{ id: 'ov.palette', sizes: ['expanded','medium','compact'], root: '#searchview',
  designSetup: "togglePalette(true);" },
```

fixture 喂全部分区演示数据（含 Git/文件/提交，产品入口在这些 provider 未注册前不渲染对应分区——登记表行）。
- [ ] **Step 6 跑** `npm run parity -- --grep ov.palette` → 12/12。
- [ ] **Step 7 Commit**: `feat(m3x): ⌘K 空间搜索对账过 SSOT（buildPalette/paletteFilter/togglePalette），键盘③与 btnSearch 接通`

---

### 任务 8：会话管理的归宿（= §7.5 任务 7.8，C18）

**Files:**
- Create: `src/m3x/tests/sessionMgmt.test.tsx`、`tests/reachability/session-mgmt.spec.ts`
- Modify: `useSidebarController.ts`（追加导出 `archiveSessionPure`/`restoreSessionPure`/`toggleStarProjectPure`，逻辑从 `:645`/`:928`/`:1046` 分支抽取，原 hook 改调纯函数——第 3 期 rename/delete 先例）、`src/m3x/shell/Node.tsx`（菜单加 `data-nact="archive"` 项）、`src/m3x/shell/ProjectLayer.tsx`（const-star/const-more 项目菜单、`sess-filters`、`.big-node.archived` 变体 + `bn-restore`）、`src/m3x/shell/useCanvasActions.ts`（`NodeMenuAction` 扩 `'archive'`）、`src/m3x/overlays/Palette.tsx`（`.sv-modes` 四模式：画布节点/最近对话/对话内容/已归档 + 三个模式列表）、`src/m3x/App.tsx`（`EmptySessionMissing.onViewArchived` → ⌘K 已归档模式）、`X1-412-DEVIATIONS.md`（追加 DEV-013/014/015）、`tests/design-parity/states.ts`（追加五个 c18 状态 + 三个既有状态挂 exempt）、`src/m3x/fixture/states.tsx`

**Interfaces:**
- Consumes: 补稿 c18 标记（const-star/menu sup-01 L1409–1427、sess-filters L1478–1481、archived 卡 L1484 起、`sup-sv-*` L2010–2033、c18-node-menu 说明 L2333——归档项在「拖出为气泡」后、分隔线之上）；`api.archiveSession`/`api.restoreSession`/星标 api（经抽取的纯函数）；最近对话分页与 SSE 内容搜索（`useSidebarController.ts:472-545` 的请求/去重逻辑抽薄函数复用，200ms 防抖输入即搜——CP2 已按补稿画法批准）
- Produces:
  - 节点菜单五动作：`archive` → `archiveSessionPure` → 会话出 VM（数据层事件）+ 归档计数入筛选胶囊；项目菜单（`.const-more`）三项照补稿：重命名项目（回调占位同节点重命名裁定）/ 切换星标（`toggleStarProjectPure`）/ 归档项目（api）。
  - L1：`sess-filters` 四胶囊（全部/运行中/需注意/已归档，带 `.cnt` 计数，role=tablist）+ 归档会话以 `.big-node.archived` 渲染、`bn-restore` → `restoreSessionPure`。渲染规则：项目无归档会话时不渲染筛选条与归档卡（演示数据因此不触发 `l1.project` 的结构差——差异只在 const-star/const-more，见 DEV-013）。
  - ⌘K：`.sv-modes` 四胶囊；「最近对话」= 跨项目按更新时分页（「加载更早的对话」接分页 api）；「对话内容」= 汇总行（命中数/扫描项目数/耗时）+ 按会话分组的高亮命中（`sv-hit`/`sv-hl`），点行进会话；「已归档」= 归档会话/项目两组，行内「恢复」。
- [ ] **Step 1 写失败测试**：三个纯函数的成功/失败分支（假 api）；节点菜单 archive 派发；筛选胶囊计数与过滤；归档卡恢复调用；⌘K 模式切换显隐（`sv-modes` 开、基础列表隐）；内容搜索防抖与去重序号；`onViewArchived` 打开已归档模式。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS；`npx vitest run src/modules/sidebar` 既有 32+ 例全绿（hook 改调纯函数，行为层不动）。
- [ ] **Step 5 DEV 行登记 + 既有状态挂 exempt**（三条随本计划批准，编号顺延）：

```md
| DEV-013 | l1.project：星座头多 const-star/const-more 两元素（hover 显隐样式来自补稿切片 s22-sup.css） | C18 补稿 CP2 已批准 | W1 |
| DEV-014 | l2.node-menu：菜单多「归档」项（data-nact=archive，位置照补稿） | 同上 | W1 |
| DEV-015 | ov.palette：搜索条下多 .sv-modes 模式行 | 同上 | W1 |
```

- [ ] **Step 6 对账状态**（五个新状态；既有三个在 `exempt` 数组补编号）：

```ts
{ id: 'c18-l1',             sizes: ['expanded','medium','compact'], root: '#l1',
  designUrl: SUP01_URL, designSetup: "openSup('c18-l1');", visibleOnly: true },
{ id: 'c18-node-menu',      sizes: ['expanded','medium','compact'], root: '#world .constellation:first-of-type .node:first-of-type',
  designUrl: SUP01_URL, designSetup: "openSup('c18-node-menu');", visibleOnly: true },
{ id: 'c18-search-recent',  … root: '#searchview', designSetup: "openSup('c18-search-recent');", visibleOnly: true },
{ id: 'c18-search-content', … 同款 }, { id: 'c18-search-archived', … 同款 },
```

- [ ] **Step 7 可达性测试**（每能力一条，自建自清）：归档（节点菜单）→ 会话出列表；恢复（⌘K 已归档 / L1 归档卡）→ 回列表；星标（星座头）→ 状态翻转；最近（⌘K 模式）→ 分页行出现；内容搜索（⌘K 模式）→ 命中行出现。
- [ ] **Step 8 跑** `npm run parity -- --grep 'c18|l1\.project|l2\.node-menu|ov\.palette'` + `npm run reachability` → 全过（exempt 生效）。
- [ ] **Step 9 Commit**: `feat(m3x): C18 会话管理归宿——归档/星标/最近/内容搜索/已归档对账过补稿，纯函数抽取既有测试不动`

---

### 任务 9：C17 / C22 / C23 补稿设计与施工（= §7.5 任务 7.9 前半）

**Files:**
- Modify: `design-proposals/m3x/design-X1-412-sup-01.html`（`<style id="sup">` 与标记**只追加**五个状态）、`scripts` 产物经 `npm run design:extract -- --accept-ssot` 重提取（生成物，禁手改）、`tests/design-parity/sup-states.spec.ts`（状态清单 17 → 22）、`tests/design-parity/states.ts`（追加五个状态）、`src/m3x/fixture/states.tsx`、`src/m3x/settings/panes.tsx`（追加绑定）、`src/m3x/tests/settingsDialog.test.tsx`（追加）
- Create: 无新文件（状态全在 sup-01 追加，沿用「一张自包含页」先例）

**Interfaces:**
- Consumes: C17（`QuickSettingsContent.tsx:27-41` 的 `showRawParameters`/`showThinking`/`sendByCtrlEnter` → 设置→外观）、C22（`ProviderLoginModal`、`McpServerFormModal`、`ProviderSkills` 的流程逻辑 → `.dlg.wide` 内嵌对话框）、C23（`RemoteAccessTab.tsx:215-318` 的两步确认语义 → remote 分区行内确认；通知行绑真实偏好）
- Produces: 五个补稿状态（命名建议，作者可调）：`c17-appearance`（外观分区含 QuickSettings 三行）、`c22-provider-login`、`c22-mcp-form`、`c22-skills`（设置对话框内嵌对话框，`.dialog-layer` 叠在 `.dlg.wide` 内，Esc 先关内层——DialogLayer 天然支持，capture 拦截）、`c23-remote-confirm`（设备解绑两步确认行）。标记与规则只用 SSOT 已有令牌/基元（`.set-row`/`.switch`/`.dlg`/`.menu`），每条新规则带 `#canvas[data-sup=…]` 作用域（稿架规则混入即失败，extract 强制）。
- [ ] **Step 1 起草五个状态的标记与 sup 规则（追加进 sup-01）** → 交用户确认（随计划确认一起，或单独问一轮）。
- [ ] **Step 2 确认后** `npm run design:extract -- --accept-ssot` → `sup-states.spec.ts` 清单更新 → 三档×四主题逐状态键验（特征元素可见、零控制台错误——第 2 期任务 2.7 第 3 条先例）。
- [ ] **Step 3 写失败测试**：外观三开关绑定（值落 `writeUserPreference` 同旧 QuickSettings 键）；C22 三内嵌对话框开合与 Esc 层序；C23 两步确认（确认中态、取消回退）。
- [ ] **Step 4/5 实现 → PASS；对账状态登记（五个，`designUrl: SUP01_URL` + `openSup(…)` + `visibleOnly`）→ `npm run parity -- --grep 'c1[7]|c22|c23'` → 60/60。
- [ ] **Step 6 Commit**: `design(m3x): C17/C22/C23 补稿五状态入库并施工对账`

---

### 任务 10：收尾（= §7.5 任务 7.9 后半，主会话原生执行）

- [ ] 全门禁：`npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity -- --workers=2 && npm run geometry && npm run reachability`。
- [ ] **接线登记表终审**：逐行核对本计划登记表 + 第 3 期裁定「每个状态持有层都接了 Esc 回调」——settings/wizard/worktree/issue/cost/palette/scrLogin 七层各一条 Esc 用例在 `keyboard.test`/`dialogLayer.test`/`palette.test`/`login.test` 里可查。
- [ ] `git fetch origin && git rebase main` 后重跑门禁。
- [ ] 结果写入 `X1-412-GATE-RECORD.md` 第 7 期行；计划 §7.5 第 7 期表标注施工完成；本期无独立 CP（上位计划只在 5.11/8.9 设 CP4/CP5），肉眼验收并入 CP4/CP5 一并进行。
- [ ] 第 9 期回填清单登记：本期硬编码中文的 i18n 键位清单（附在任务报告）。

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 7 期表 7.1–7.9 逐项 → 任务 1/2/3/5/4/6/7/8/9+10 一一对应（表序 7.4 与执行序任务 5 的错位是依赖排序：反馈服务先于登录反馈存在）；7.2 判据的两半（对账 + 三清单/VALID_TABS 修正各有单测）都在任务 2；7.5 判据的 grep 命令原文进任务 4 Step 5；7.7 判据「回车直达、子串过滤」进任务 7 Step 1；7.8 判据「每项能力一条可达性测试」= 任务 8 Step 7 五条；7.9 的 C17/C22/C23 补稿 = 任务 9。R10/R11/N06/N11 的验收随各任务对账与可达性。
2. **Step 扫描**：每步一个可检结果；实现步骤只给签名、DOM 对照出处与绑定映射，不写组件体；对账状态全部给出 designSetup / designUrl / root 具体值。
3. **类型一致**：`DialogLayerProps`/`DialogKind`/`useDialogs`（任务 1 定义，2/3/4/6/7 消费）；`PaletteItem`/`PaletteProviders`（任务 7 定义，任务 8 扩展 git?/files? 之外的模式层不改签名——`sv-modes` 走组件状态）；三个纯函数签名沿用 `deleteSessionPure` 的 `(api, args) => Promise<Result>` 形状；SSOT id ↔ `SettingsMainTab` 映射在任务 2 导出并被 1/2 共用。
4. **Review Focus**：三件套移植纪律（任务 1 单测 + ov.confirm 回归）；键盘链状态关闭（任务 7/5/1 各改一条 + 任务 10 终审清单）；清单口径（任务 2 Step 1 四组单测）；confirm 归零两壳并存（裁定③ + 任务 4 Step 5）；DEV 行（任务 8 Step 5 预登记，不静默漂移）。
5. **比例**：计划 ≈ 470 行，对应约 15 个新文件、27 个新对账状态（22 + 任务 9 的 5）、约 330 个新对账用例、5 条可达性能力——无组件体转录。

## 需用户确认的裁定（§7.6 规则 4）

- ① **PROP-006 追认**：新会话标题 `新会话 · 第 N 号` N 从 1 起——已是 App 现行为（`useCanvasActions.ts:115`），与登记表「待用户决定（CP3）」一致，本期一并追认即可，无代码改动。
- ② **清单修正口径**：三份清单统一到 `SettingsMainTab` 8 值；`?settings=plugins` 深链回退 `agents`（旧行为变化，单测钉住）；`VALID_TABS` 对齐 `AppTab`，持久化的死值走既有回退。
- ③ **统一反馈的两壳并存**：`feedback.tsx` 放 `src/m3x/overlays/`，旧壳 `src/App.tsx` 挂同一个 `<FeedbackHost/>`（约两行）——否则迁移期内旧壳的「丢弃未保存更改」确认变 no-op，是数据丢失。代价：本期触碰旧壳入口一处、与第 5/6 期共用文件按 Global Constraints 的 rebase 纪律串行。
- ④ **Esc ⑧（登录屏）产品语义为 no-op**：真实鉴权门不可 Esc 退出；SSOT 的 `openScr('workspace')` 是演示稿架语义。链结构保留（命中即 return），对账不受影响（登录屏状态里两侧 Esc 前的状态一致）。
- ⑤ **预登记三条 DEV 行**（DEV-013/014/015，见任务 8 Step 5）：C18 已批准补稿给既有 DOM 增补的三处结构差，随本计划批准即视为可引用的已批准豁免。
- ⑥ **C17/C22/C23 补稿状态清单**（任务 9 的五个状态与命名）：补稿件确认之前对应实现不开工（§2.7 规则）；批准方式随本计划确认或单独一轮。
- ⑦ **C24 的「添加现有工作区」并入向导第一步并预选**——补稿说明里的待定项维持「并入」这个已画的呈现，是否拆独立动作仍留待定，不在此重裁。**【2026-12-06 预裁】**维持「并入向导第一步并预选」，不拆独立动作。
