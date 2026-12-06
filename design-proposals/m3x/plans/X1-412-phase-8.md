# X1-412 第 8 期（412 专项与 Bubbles）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 移植 412 专项的三段行为——星座轨道条（chip 跳转 + 滚动联动高亮）、设置分区药丸 compact 滚动、Bubbles 浮窗多任务全家族（拖动 / 顶部关闭 / 磁吸成组 / 点击展开）；触控目标按两档口径验收并撤 allowlist，同批补回对话框打开自动聚焦、Tab 焦点陷阱栈感知与滚动锁守卫（CP5 ⑩ 评审 P3-1/P3-2/P3-4）；C25 安全区补稿起草并落地 `o02-safe-area.css`；composer 两行与 trail 省略核对；减弱动效 / 200% 缩放 / 横竖屏 / 对比度令牌级验收；三档同权总扫与 CP5 收尾核对（计划 §7.5 第 8 期，N05、N06 的交互部分）。

**Architecture:** 行为批，无新表面目录——壳层内（`src/m3x/shell/`：ConstRail 补行为、新增 BubbleLayer + useBubbles）、设置内（`src/m3x/settings/SettingsNav.tsx`）、覆盖层内（`src/m3x/overlays/DialogLayer.tsx` 无障碍三件）、手写 CSS 封闭集（`o01-root.css` 命中区扩展、`o02-safe-area.css` C25 正文）；几何与行为断言进 `tests/design-geometry/`，令牌对比度进 vitest。本期零 `src/modules/**`、`src/shared/**` 触碰。DOM 与行为逐函数对照 SSOT 的 412 专项脚本与 Bubbles 家族，像素由生成切片（s13-bubbles / s21-x1r412）自动承担，产品只如实写状态属性。

**Tech Stack:** React 18 + TypeScript、@playwright/test 1.65.1、vitest（沿用既有测试与对账设施，不新增依赖）。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §7.5 第 8 期表（范围 / 来源 / 判据，本子计划不得改动这三样）、§7.6 子计划规则、§7.7 并行施工规则；SSOT = `design-proposals/m3x/design-X1-refine-412.html`；补稿 = `design-X1-412-sup-01.html`（C25 三状态随本计划确认后追加，确认通道 = GATE-RECORD「预裁落地」节登记）；开工参数 = GATE-RECORD「预裁落地」节 + CP5 议程⑩⑬⑭的【12-06 预裁】条目 + `X1-412-HANDOFF.md` §4 的 B3 段。**开工前置 = B2 三车道并入集成树**（HANDOFF §4 顺序）；凡 B2 会动的共享文件，本计划的锚点在派单前复核一遍（见事实核对记录末尾 ⚠ 清单）。

## 事实核对记录（2026-12-06，grep 实测；核对基线 = 集成树 `5ea95d9`）

上位计划引用的 SSOT 行号有漂移，本计划一律用 **当日 grep 实测行号**（第 7 期重勘先例同款：后续施工时若再漂移，以 grep 为准重新定位，不盲抄）：

| 锚点 | 实测行号 | 内容 |
|---|---|---|
| `x1r412js` 专项脚本整体 | L2906–2990（IIFE L2911–2989） | 8.1/8.2/8.5 的移植源（上位计划写 L2913–2953，漂移） |
| 8.1 轨道条段 | L2918–2967：rail 创建 L2919–2921、`bandName` L2922–2927、`buildRail` L2928–2945、`lastActive` L2946、`spy` L2947–2959、`canvasSize` L2960–2963、scroll 监听（rAF）L2964、MutationObserver L2965–2966、init L2967 | chip 跳转 + 滚动联动高亮 |
| `#constRail` CSS | L841–852（expanded 隐藏 / compact 吸顶）、L881（compact 边距） | 生成切片 s21 已带，产品零样式 |
| 8.2 分区药丸滚动 | L2969–2975（document 级 click 委托 + compact 判定 + 30ms 后 `scrollIntoView` inline:center） | 上位计划写约 L2964–2970，漂移 |
| 8.4 Bubbles 全家族 | L2327–2422：段注释 L2327、`bubbleMode` L2328、`bubbles` L2329、`waveRingPath` L2330–2334、`enterBubbles` L2335–2339、`exitBubbles` L2340–2346、`killBubble` L2347–2350、`makeBubble` L2351–2416（拖动 L2370–2414、**顶部关闭 L2393–2398**、**磁吸 L2399–2410**）、`#bubbleDemoBtn` click L2417–2421、`#bubbleExit` L2422 | 上位计划写约 L2323–2418，漂移；气泡模式在 `toCanvas` 序里退出：L2247 `if(bubbleMode())exitBubbles(true);` |
| 气泡 CSS | `#bubbleLayer`/`.bubble` 全家族 L624–641；compact 修正 L982–990；7b wave-ring 伪影修正 L994–997 | 生成切片 s13-bubbles.css 已带 |
| 8.5 触控/无障碍补丁 | L2977–2988：`#bubbleDemoBtn` aria-label L2978–2979、`markTargets`（dock 48px）L2980–2983、init L2984、data-size MutationObserver L2985–2988 | 上位计划写约 L2972–2985，漂移 |
| 触控两档规则（3b 段） | 注释 L867「412 最小 44px 命中区」、`.trail-chip` 44×44 L868、`.btn.sm` 40 L869–870、`.searchpill .sb-main/.sb-arrow` 40 L871–872、`.tchip` 40 / `.tchip.primary` 44 L873–874、`.l0-top .trail-sep` L875；另 `.searchpill` 高 40 L138、`.icon-btn` 40×40 L142、dock 按钮 48 L2982 | 两档口径的 SSOT 原文（议程⑬；段注释「44px」与 40px 规则的矛盾随 B4 回写批改写） |
| 8.8 reduced-motion | 全量降级 `@media` 规则 L757（注释 L756）；JS 侧 `RM` 变量 L1888（上位计划写 L756/L1883，漂移）；稿架说明 bullet L1803（不进产品） | CSS 半边 = 生成切片 s18；JS 半边见下 |

**产品侧现状（当日 grep 实测）：**

1. **`l2.topbar` 的 compact `w3Blocked` 已不存在（8.1 判据的「删字段」半边已是既成事实）。** `tests/design-parity/states.ts:43-46`：l2.topbar 条目只剩注释——「compact 的 W3 自任务 1 修复轮起不再挂起——修复轮实测四个主题差异均 0.000%（≤ 0.1% 门槛）」。解除提交 = `28d96ed`（2026-11-28，第 2 期任务 1 修复轮），原挂起理由「顶栏背后是尚未移植的星座图鉴 / 轨道条（任务 3.2、8.1）」随世界渲染移植而消失。全文件现存 `w3Blocked` 引用仅类型定义 L20 与历史注释 L46（`l0.chat.menu-model` 的 medium 解除记录），**无活跃挂起**。上位计划 8.1 行的「实测差异应从 6.7% 降到门槛以内」是成文时点的历史数字（GATE-RECORD 无 6.7% 记载）。→ 任务 8.1 的对应判据落地方式 = 轨道条落地后**复测** l2.topbar compact 四主题 W3 仍 ≤ 0.1% 并留数字；不存在可删的字段，不许为走流程复活或回滚该字段。
2. **allowlist 现状（8.5 撤除对象）**：`tests/design-geometry/stress.spec.ts` L153-154 `allowlist: ReadonlyArray<string> | null` 参数 + 两份基线清单——`COMPACT_BASELINE_TARGETS_GIT`（L127–137，9 项：branch-chip/gbtn/on/空 class/chg/chg.sel/btn.sm/ai-commit/btn-filled.sm）与 `COMPACT_BASELINE_TARGETS_FILES`（L138–141，2 项：trow/trow.sel）；L112–125 的判据说明注释（「设计契约收窄」口径，与两档预裁对齐后改写）。另有独立词表探针：`composer.spec.ts:39-59`（V-31，SSOT 40px 词表有效性探针，非 stress allowlist）。`audit.ts:62-64` 的 compact 阈值固定 44px = 两档化改造点。世界面 `crail-chip` 44px 绝对归零先例（B1 后 geometry 36/36）不动。
3. **`DialogLayer.tsx` 现状（164 行；task9pre `28219ec`→`309f3fa` 已落地栈感知 Esc + 引用计数滚动锁）**：模块级 `openStack` + Esc 仅栈顶 `onClose`+`stopPropagation`（L122–131）、`acquireScrollLock`/`releaseScrollLock` 引用计数（L48–68）。8.5 的三个落点实测——**P3-1**：`releaseScrollLock` 无下限守卫（L61–68，depth 可被越额调用打穿为负、saved 值不再还原）；**P3-2**：无「先关底层、顶层仍开」用例（`dialogLayer.test.tsx` 402 行 / 72 例内没有）；**P3-4**：Tab 焦点陷阱非栈感知（L122–136：两层各自的 document capture 监听对同一 Tab 事件**都会**执行循环逻辑）；**打开自动聚焦未移植**（尾注 L141–145 自述原因：移植圈定范围不含 + 固定装置态 `:focus-visible` 外框会进 W3；关闭还焦已有 L88–97）。预裁（议程外事项表）：补回自动聚焦 + 固定装置侧 blur 归一保 W3 + Tab 陷阱栈感知。
4. **`src/m3x/styles/o02-safe-area.css` = 一行注释**（「C25 回填后才写。……」），已由 `src/m3x/main.tsx:11` 导入（`o01-root.css` 同列手写封闭集，§3.2）。
5. **reduced-motion 现状**：CSS 半边已接线——生成切片 `s18-reduced-motion.css` 在树（L1–2 = SSOT L757 逐字）且由 `generated/index.css:18` 导入、`main.tsx:9` 导 generated/index.css；JS 半边已接线——`src/m3x/motion/reducedMotion.ts`（`prefersReducedMotion`，SSOT L1888 `RM` 同源）被 `Stars.tsx:6` 消费（第 3 期 3.3「reduced-motion 下不渲染」已钉）与 `BoardSurface.tsx:99-100`。**缺口**：产品侧断言（模拟 reduce 下 animation/transition 实测 0.01ms 的用例）不存在；200% 缩放与横竖屏用例也不存在（grep `zoom/orientation/200%` 在 tests/design-geometry、tests/design-parity 零命中）。
6. **Bubbles 产品侧零实现**：`#bubbleLayer` / `data-bubble` 全树无；`Node.tsx` 的 `onBubbleRequest` 是占位回调（L30、L92、L105 注释「Bubbles 第 8 期」）；`useCanvasActions.onNodeMenuAction`（L197）只接 `delete`/`archive`；`NodeMenuAction` 类型已含 `'bubble'`（`Node.tsx:22`）。SSOT DOM 序 `#bubbleLayer`→`#dock`→`#searchview` 有 `Dock.tsx:3` 注释佐证。SSOT 段注释 L2327 自题「Bubbles 浮窗多任务（Compact）」→ 对账态 sizes 取 `['compact']`。
7. **`ConstRail.tsx` 已渲染 `nav#constRail`**（chip 色点重建逻辑在位），但 chip 无 click、无 scroll spy；头注 L4 自述「chip 点击 scrollIntoView 的接线随任务 4/5」= 过时注释（HANDOFF §6 列明归 8.1 改准）。
8. **状态矩阵现状**：`states.ts` 91 个状态；**仅 `l2.orbit-detail`（sizes `['medium']`，L224）与 `l2.preview-ring`（`['expanded']`，L234）不含 compact**（SSOT 只画这两档）。`l2.rail-scrolled` / `bubble.mode` / `c25-safe-*` 均不存在（本计划新登记）。parity = 每状态 × sizes × THEMES 四主题（`parity.spec.ts:24-25`）；全量四片机制 = `scripts/parity-shards.sh`（A `c[0-9]{2}-` / B `ov\.` / C `l[0-2]\.` / D 其余；B0 实测 A524/B180/C388/D58 = 1150，边界随登记漂移）。interact 由 harness 两侧同段同步求值（`harness.ts:185-186,215`），内嵌 await 不可用。
9. **C25 无草案**：grep `C25|safe-area|安全区` 在 design-proposals 只命中上位计划 C 表（L327：旧壳代码来源 `src/index.css:60-63,160-184`）、§3.2 手写通道清单与 o02 注记——第三批补稿确实还没有草案，起草任务在本计划内（任务 8.6）。
10. **DEV 台账尾部 = DEV-040**（B1 落地）；`DEV-033～039` 为 p7 批 8b 预留段 → 本期新 DEV 行自 **DEV-041** 顺延（登记时以台账实况为准，不许跳占他人预留段）。
11. **8.3 的核对对象在生成切片**：`s21-x1r412.css` L182–187 的 `:has()` 条件选择器（`.comp-tools .anchor:has(#btnSlash)` order 3、`:has(#permChip)/:has([data-perm])` order 4、`:has(#modelChip)` order 6 + `max-width:58%`）；`l0.chat.menu-model` 的对账 root 就是 `.comp-tools .anchor:has(#modelChip)` 且既有子集全绿 → 8.3 预期零改动，纯核对 + 回归。
12. **主题令牌（8.8 对比度基线）**：`s01-tokens-base.css`——spring `--primary:#2e7d43`（L5）、sky `#1493df`（L28）、lime `#1fb5e0`（L37）、lilac `#6d5bd0`（L46），四主题 `--on-primary:#fff`。议程⑭(b) 实测：lime `.btn-text` 2.00 / `.btn-outlined` 2.22 / `.prompt` 2.22 / `.btn-filled` 2.40，sky 2.85–3.35，spring / lilac 多数达标（实现者数字，落地时按 8.8 Step 复测为准）。

**⚠ B2 并入后开工前复核**（核对基线 `5ea95d9` = B2 三车道未并入；下列文件与锚点在 B3 派单前重验一遍，以并入后的实况为准）：`tests/design-parity/states.ts`（状态数、对话框态清单、`w3Blocked` 注释）、`src/m3x/shell/supState.ts`（SupStateId 值数——B2 的 p5 W1-a…e 要扩 `supStateFor`）、`src/m3x/fixture/states.tsx` 与 `DesignFixturePage.tsx`（B2 追加组件与 override 分支）、`X1-412-DEVIATIONS.md`（DEV 编号尾部）、`design-X1-412-sup-01.html`（B2 的 p5 W1-e / p7 9b 会追加状态段）、`tests/design-parity/sup-states.spec.ts`（EXPECTED 行数）、全量 parity 基线数（B2 并入后 >1150）。本计划各任务的行号锚点凡落在上述文件者，开工时以当日 grep 为准。

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改；样式改 SSOT / 补稿件走 §5.2，产品侧手写只限封闭集 `o01-root.css` / `o02-safe-area.css`（§3.2）。
- DOM 契约（§4.2）：id 与 class 名不改；`#constRail` / `#bubbleLayer` / `#dock` 的 DOM 序照 SSOT（bubbleLayer 在 dock 之前）；`data-bubble` / `data-sup` / `data-rail` 属性名照 SSOT / 补稿件，产品只**如实设置**、CSS 一字不改（PROP-007 纪律；第 3 期台账 L181「状态持有层不许摘类」同款纪律适用于 data-bubble——它走 React 属性，不许组件手工 addAttribute 冒充）。
- 共享文件**只允许追加**：`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`src/m3x/fixture/DesignFixturePage.tsx`、`src/m3x/shell/supState.ts`、`X1-412-DEVIATIONS.md`、`design-X1-412-sup-01.html`、`tests/design-parity/sup-states.spec.ts`。**本期唯一例外**：8.5 给既有对话框态的 `interact` 追加 blur 归一尾段（14 处既有行修改）——按规则五第 4 条在批次报告**逐行申报**；除该例外与各任务点名的测试文件外无删行。
- 门禁分层（EXECUTION-RULES 规则一）：实现代理批内只跑任务级 vitest / parity `--grep` / lint / typecheck / 本批自有 spec；全量 parity（四片）、geometry、entry、reachability、test:client、design:check 归控制者合并窗口。测试命令一律经 npm scripts（已内置包装器）；跑前 `export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"` + `npm run gate:precheck`（规则六）。
- 对账通道：8.x 新状态沿用既有通道——SSOT 态走 `designSetup`（页面全局函数），补稿件态走 `SUP01_URL` + `openSup(…)` + `visibleOnly` + data-sup 通道（PROP-007 先例）。对账用系统 Chrome（`channel: 'chrome'`），无 922 端口事项。
- npm install 一律 `HUSKY=0`；文案：气泡 / 轨道条 / snack 的静态中文逐字取 SSOT（W1 连文本一起比）。
- 与 B2 的互踩防线：B3 开工 = B2 并入后（HANDOFF §4 顺序）；若控制者提前派单任何一节，派单简报必须附「⚠ B2 并入后开工前复核」清单的重验结果。第 8 期内部共享文件碰撞见执行拓扑。
- 每个任务收尾：全绿（`npm run test:client -- <本批文件>` 点名 + 该任务新增对账/单测 + lint + typecheck）→ commit（conventional 中文 message）。

## Review Focus

1. **既成事实的处置纪律（8.1）**：`l2.topbar` 的 `w3Blocked` 已于 `28d96ed` 解除且实测 0.000%——不得为「完成判据字面」复活/回滚字段；轨道条落地后**复测** compact 四主题 W3 留数字。若复测超标：查星座图鉴 / 轨道条之外的残留（世界渲染 / 星尘 / 顶栏自身的 compact 形态），走「定位 → 修产品 → 再测」，**不许静默续挂 w3Blocked，也不许挂 exempt**（豁免只能引用台账已批准编号）。
2. **气泡模式是全壳级状态，不是组件私有（8.4）**：`data-bubble="1"` 的全部视觉副作用（`#l0/#dock/#l1` display:none、`#l2` blur+scale）由生成切片 s13 承担——产品只写属性 + 渲染 `#bubbleLayer`，不许手写遮罩/模糊/层级；气泡的定位钳制、磁吸偏移、顶部关闭阈值（y<84 / <6px 判未动 / <88px 磁吸 / 340ms popping / 320ms 磁吸过渡 / 96px 落位步进）逐常量照抄 SSOT L2365/L2375-2410，不「改进」；退出路径接层级导航（SSOT L2247：`toCanvas` 序里 `exitBubbles(true)`——产品接 `useM3xNav` 的回画布动作）。
3. **触控两档的口径与撤除纪律（8.5）**：audit 两档化按**元素族**取阈值——默认 44；SSOT 画成 40px 的次级控件族（`.btn.sm`、`.tchip` 非 primary、`.searchpill` 两部件、`.icon-btn`；SSOT L867–875、L138、L142）40；`.tchip.primary` / `.trail-chip` / dock 按钮属默认档。不许全站降 40。allowlist 撤除 = 删除参数与两份清单（不是注释掉）。工具面行族（30–34px）用**不可见命中区扩展**（透明伪元素 / padding，像素零变化）补到 ≥40，逐族以 audit 实报名单为准；确实无法不动像素补到的行走 SSOT 修订（B4 回写批），**不进任何名单式豁免**；o01-root 扩展按「平台必需」类 DEV 行登记（编号 DEV-041 顺延，避开 033–039 预留段）。audit 的 tinyTargets 判定同步扩为「有效命中区 = 元素矩形 ∪ ::before/::after 矩形」，否则伪元素扩展量不进审计。
4. **对话框 blur 归一的两侧同段纪律（8.5）**：blur 尾段进 `interact`（harness 两侧同段同步求值，`harness.ts:185/215`）——App 侧语义 = 撤销自动聚焦的 `:focus-visible` 像素副作用、设计侧 no-op；**不许单侧 App-only 归一**（那是对账管线红线）。尾段公式全批一字不差：`if(document.activeElement&&document.activeElement!==document.body){document.activeElement.blur();}`。覆盖清单 = DialogLayer 消费态：`ov.confirm` / `ov.worktree` / `ov.issue` / `ov.cost` / `ov.settings.*` 八个 / `c28-wizard1|2`（14 处；⚠ B2 若新增对话框态，并入后同步清点）。
5. **C25 确认前不开工（8.6）**：三状态的 sup-01 追加与 o02 正文都在草案确认之后（§2.7 规则）；确认通道 = GATE-RECORD「预裁落地」节登记。o02 正文只消费 `--safe-*` 自定义属性链（缺省 `env(safe-area-inset-*, 0px)`），**env=0 时任何现有像素不变**（「env 为 0 时不影响对账」判据）；演示注入值烙在状态作用域规则里（两侧同值），o02 与 sup-01 的 calc 公式逐字同源（B4 回写时二选一收敛）。
6. **8.8 的判据时序如实登记**：reduced-motion / 200% 缩放 / 横竖屏三断言本批到绿（现状应过；红即产品缺陷修复）；对比度 ≥4.5 的**转正挂 B4 回写批**（sky/lime 令牌落稿 + 一次重钉）——8.8 落地的是验收机制 + 四主题基线数字 + 候选令牌方案（预裁⑭(b) 已批「最小改动方案」）。测试挂起形态必须可审计（`test.skip` + 注明预裁出处与转正条件），不许静默跳过或预先放宽判据。

---

## 跨任务 / 跨期接线登记表（动这些点的任务负责接上；收尾终审逐条核）

| 接线点 | 现状（2026-12-06 实测） | 接线任务 |
|---|---|---|
| `ConstRail.tsx` chip click / scroll spy | 无（组件只渲染） | 8.1 |
| `ConstRail.tsx:3-4` 头注「接线随任务 4/5」 | 过时注释（HANDOFF §6 点名） | 8.1 改准 |
| `Node.tsx:30,92,105` `onBubbleRequest` 占位 | 回调占位（dblclick 已接，菜单 bubble 已分发） | 8.4（Node 组件不改，App 侧接实现） |
| `useCanvasActions.onNodeMenuAction` `'bubble'` 分支 | 无（仅 delete/archive，L197） | 8.4 |
| `#canvas` `data-bubble` 属性 | 无此属性 | 8.4（CanvasRoot 透传 props） |
| `#bubbleLayer` 挂点（#dock 之前） | 无（`Dock.tsx:3` 注释佐证 DOM 序） | 8.4（App 挂载） |
| 层级退出的气泡退出（SSOT L2247 `toCanvas` 序） | 无 | 8.4（`useM3xNav` 回画布动作接 `exitBubbles(true)`） |
| `SettingsNav` compact 药丸 `scrollIntoView` | 无 | 8.2 |
| `DialogLayer` 打开自动聚焦 / 栈感知 Tab / `releaseScrollLock` 守卫 | 未移植 / 非栈感知 / 无守卫（L61–68、L122–136、尾注 L141–145） | 8.5 |
| 对话框态 `interact` blur 归一（14 处） | 无 | 8.5（既有行修改，逐行申报） |
| `audit.ts:62-64` compact 阈值 44 固定 | 单档 | 8.5 两档化 |
| `stress.spec.ts` allowlist 参数 + 两份基线清单 | 过渡口径（L127–154） | 8.5 撤除 |
| `o02-safe-area.css` 正文 | 一行注释（`main.tsx:11` 已导入） | 8.6 |
| `supState.ts` SupStateId / `sup-states.spec.ts` EXPECTED | 27 值 / C25 三值待追加 | 8.6（⚠ B2 并入后以实况为准顺延） |
| B4 回写批输入：⑭(b) 候选令牌与基线数字、C25 落稿确认、工具面命中区的 SSOT 吸收 | 本期产出 | 8.8 / 8.6 / 8.5 产出，8.9 登记 |

---

## 执行拓扑（SDD 串行派发 + 每任务独立评审；批间门禁分层）

三车道经验既定：同一工作树内实现代理**串行**执行（并行撞 git index）；下表的「并行」指**不同车道工作树**（B3 若拆多车道）或控制者串行派发时的文件所有权边界。8.7 / 8.9 必须**串行殿后**（依赖全部任务落树）。并行度建议：**8.1 / 8.4 / 8.8 / 8.2+8.3 四车道并行度最高**；8.5 在批 1 的 states.ts 追加落定后串行（它要修改既有 interact 行）；8.6 的草案起草随批 1 走（文档性），整合待用户确认。

| 批 | 任务 | 主要文件所有权 | 门禁分层（规则一） |
|---|---|---|---|
| 1 | 8.1 轨道条 | `src/m3x/shell/ConstRail.tsx`（+World 接线）、`src/m3x/tests/constRail.test.tsx`（新）、states.ts/fixture/**追加** | 批内：constRail vitest + `parity --grep 'l2\.(rail-scrolled\|topbar\|world)'` + lint + typecheck |
| 1 | 8.4 Bubbles | `src/m3x/shell/{BubbleLayer.tsx,useBubbles.ts}`（新）、`src/m3x/tests/bubbles.test.tsx`（新）、`App.tsx`/`CanvasRoot.tsx`/`useCanvasActions.ts`、states.ts/fixture **追加** | 批内：bubbles vitest + `parity --grep 'bubble\.mode'` + `l2.world` 回归 + lint + typecheck；reachability 追加例随批 |
| 1 | 8.2+8.3 设置药丸滚动 + composer 核对 | `src/m3x/settings/SettingsNav.tsx`、`settingsDialog.test.tsx` 追加；8.3 零代码（核对报告） | 批内：settings vitest + `parity --grep 'ov\.settings\.\|l0\.chat\.'` 回归 + lint + typecheck |
| 1 | 8.8 环境/对比度断言 | `tests/design-geometry/environment.spec.ts`（新）、`src/m3x/tests/contrast.test.ts`（新）——纯新文件，零碰撞 | 批内：两个新 spec 点名跑 + lint + typecheck |
| 1 | 8.6 草案起草（仅文档） | 无代码；草案全文见任务 8.6，随批 1 报告呈确认 | 无门禁（不动树） |
| 2 | 8.5 触控两档 + 对话框无障碍 | `DialogLayer.tsx`、`dialogLayer.test.tsx`、`audit.ts`、`stress.spec.ts`、`composer.spec.ts`、`touch-targets.spec.ts`（新）、`o01-root.css`、DEVIATIONS.md 追加、states.ts **既有 interact 行修改（14 处，逐行申报）** | 批内：dialogLayer + audit/stress/composer/touch-targets 四 spec 点名 + `parity --grep 'ov\.'` 全族回归 + lint + typecheck |
| 3 | 8.6 C25 整合（确认后） | `design-X1-412-sup-01.html` 追加、`design:extract --accept-ssot`、`sup-states.spec.ts`、states.ts/fixture/supState 追加、`o02-safe-area.css` 正文 | 批内：sup-states 可驱动性 + `parity --grep 'c25-safe'` + `npm run test:client -- src/m3x/tests` 点名 + lint + typecheck + design:check |
| 4 | 8.7 总扫（控制者合并窗口） | 无代码 | `bash scripts/parity-shards.sh all` 四片 + `npm run geometry` + entry + test:client + design:check + reachability 全量 |
| 4 | 8.9 收尾（主会话原生） | GATE-RECORD、计划勾选、HANDOFF §6 核对 | rebase main 后重跑全门禁 |

共享文件纪律：批 1 的 8.1 与 8.4 都追加 states.ts / fixture——**只追加**、登记序按批内先后（8.1 先 8.4 后，或由控制者合并时定序）；8.5 的 interact 修改在批 1 全部落定后单一批次执行，删行逐行申报（规则五第 4 条）。每批合并后由控制者在合并窗口跑一次受影响族的全 grep 回归。

---

### 任务 8.1：星座轨道条（= §7.5 任务 8.1）

**Files:**
- Modify: `src/m3x/shell/ConstRail.tsx`（chip click + scroll spy）、`src/m3x/shell/World.tsx`（world scroll 事件挂点，若 spy effect 放 ConstRail 则零改动）、`src/m3x/shell/supState.ts` 不涉及
- Create: `src/m3x/tests/constRail.test.tsx`
- Modify（共享，追加）: `tests/design-parity/states.ts`（追加 `l2.rail-scrolled`）、`src/m3x/fixture/states.tsx`（追加 `RailScrolledState`）、`src/m3x/fixture/DesignFixturePage.tsx`（接线）

**Interfaces:**
- Consumes: `ConstellationVM[]`（ConstRail 既有 props）；#world 滚动容器（compact 流式布局）；s21 的 `#constRail` CSS（生成切片已带，产品零样式）
- Produces:
  - chip onClick：对应星座带 `scrollIntoView({behavior:'smooth',block:'start'})`（SSOT L2938–2940 逐语义）。
  - spy：仅 compact 生效（非 compact 直接 return，L2948）；`wtop = world.getBoundingClientRect().top + 64`（L2950）；`idx` = 最后一个 `top <= wtop` 的星座带；`.on` 类随 idx 切换，且 `rail.scrollLeft > 0` 时激活 chip 自身 `scrollIntoView({inline:'nearest',block:'nearest'})`（L2953–2958）。
  - 触发：world `scroll` → `requestAnimationFrame(spy)` passive 监听（L2964）；星座带集合变动 → 既有重建信号（ConstRail 的 `constellations` 身份比较已覆盖 MutationObserver L2965–2966 语义）。
- [ ] **Step 1 写失败测试**（`constRail.test.tsx`，vitest + jsdom）：chip click 对第 i 星座带调 `scrollIntoView`（spy on Element.prototype，断言参数与目标 band）；滚动世界使第 2 带顶过 wtop → chip[1] 有 `.on`、其余无；`rail.scrollLeft>0` 时激活 chip 自身被 `scrollIntoView`（inline:nearest）；非 compact（data-size=expanded 的容器）不标 `.on`。
- [ ] **Step 2 跑** `npm run test:client -- src/m3x/tests/constRail.test.tsx` → FAIL。
- [ ] **Step 3 实现**：ConstRail 内挂 world scroll 监听（rAF 节流 + 组件卸载清理）；chip onClick 照 SSOT；spy 逻辑逐常量照抄（64 / inline:nearest）。顺手改准头注 L3–4 的过时说明（HANDOFF §6 点名项）。
- [ ] **Step 4 跑** → PASS；`npm run parity -- --grep 'l2\.(topbar\|world)'` 回归（12+12 全绿）。
- [ ] **Step 5 对账状态**（三段脚本；§7.6 规则 2）：

```ts
// tests/design-parity/states.ts 追加。compact 专属（#constRail expanded 隐藏，SSOT L841）。
// designSetup：无（SSOT 侧无需预置——滚动由两侧同段 interact 驱动）。
// interact：两侧同段执行——把第 2 星座带滚到吸顶判据线上（wtop = world.top + 64，L2950）；
//   布局两侧同构 → spy 结果一致。scroll 事件 + rAF 在截图前完成（harness freeze 在 interact 之后）；
//   实现者先以探针验证两侧 `.crail-chip.on` 均为第 2 枚再进对账。
// fixture：RailScrolledState = WorldState 同款组合（顶栏 + 星尘 + 世界，states.tsx 追加），
//   compact 档挂载；product 侧同 interact 驱动 spy。
{ id: 'l2.rail-scrolled', sizes: ['compact'], root: '#constRail',
  interact: "var w=document.getElementById('world'); var b=w.querySelectorAll('.constellation')[1]; if(b){w.scrollTop=b.offsetTop-64;}" },
```

- [ ] **Step 6 l2.topbar 复测（判据半边的既成事实处置）**：`npm run parity -- --grep 'l2\.topbar'` 12/12 过且 compact 四主题 W3 差异 ≤ 0.1%（从 parity 输出/附件留四个数字）。**不删任何字段**（`w3Blocked` 已于 `28d96ed` 解除）；历史数字 6.7% 作为上位计划成文时点出处登记进任务报告。若复测超标：按 Review Focus 1 查残留，禁止静默续挂。
- [ ] **Step 7 跑** `npm run parity -- --grep 'l2\.(rail-scrolled\|topbar)'` → 4+12 全绿。
- [ ] **Step 8 Commit**: `feat(m3x): 星座轨道条行为（chip 跳转 + 滚动联动高亮）对账过 SSOT，l2.topbar compact W3 复测门槛内`

---

### 任务 8.2：全屏设置的分区药丸滚动（= §7.5 任务 8.2）

**Files:**
- Modify: `src/m3x/settings/SettingsNav.tsx`（compact 药丸点击滚动）、`src/m3x/tests/settingsDialog.test.tsx`（追加用例）

**Interfaces:**
- Consumes: `#dlgSettingsLayer .set-nav .ni`（既有 DOM）；compact 判定（`useWindowSize` 或容器 data-size，实现者从 SettingsDialog 既有取道）
- Produces: nav 级点击委托——命中 `.ni` 且 compact 时，30ms 后对该药丸 `scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'})`（SSOT L2970–2975 逐语义：closest 命中、compact 判定、30ms 延迟、四参数一致）。
- [ ] **Step 1 写失败测试**：compact 下点第 5 枚药丸 →（假计时器 30ms）该 `.ni` 被调 `scrollIntoView` 且参数 `inline:'center',block:'nearest',behavior:'smooth'`；非 compact 下点击不调。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现**（SettingsNav onClick 委托 + setTimeout 30ms）。
- [ ] **Step 4 跑** → PASS；`npm run parity -- --grep 'ov\.settings\.'` 96 例回归全绿（无新状态——§7.5 对账列「compact 下的 `ov.settings.*`」即既有状态）。
- [ ] **Step 5 Commit**: `feat(m3x): 设置分区药丸 compact 点击滚到可见（SSOT 专项脚本第 2 段），ov.settings 96 例回归绿`

---

### 任务 8.3：composer 两行与 trail 省略核对（= §7.5 任务 8.3；核对任务，预期零改动）

**Files:**
- Modify: 无（若核对发现不成立才修产品 DOM，并登记差异行）

**Interfaces:**
- Consumes: 生成切片 `s21-x1r412.css` L182–187 的条件选择器；既有对账态 `l0.chat.menu-model`（root 即 `.comp-tools .anchor:has(#modelChip)`）与其余 `l0.chat.*` compact 用例
- Produces: 批次报告的「8.3 核对清单」节（选择器 → 产品 DOM 证据 → 探针数字逐条对应）

**Steps:**
- [ ] **Step 1 逐条核对**（grep + 固定装置探针）：s21 切片 L182–187 的条件选择器在产品 DOM 下成立——`#btnSlash` / `#permChip` / `[data-perm]` / `#modelChip` 各自位于 `.comp-tools .anchor` 容器内（`grep -rn "btnSlash\|permChip\|modelChip" src/m3x/chat`）；`.comp-tools` 的 compact 两行 wrap 与 `.trail-chip` 省略（ellipsis）规则生效（固定装置 compact 探针量测）。
- [ ] **Step 2 回归证据**：`npm run parity -- --grep 'l0\.chat\.'` 全绿（compact 档含在其中）。
- [ ] **Step 3 报告**：核对清单（逐条：选择器 → 产品 DOM 证据 → 探针数字）进批次报告；任一条不成立 → 修产品 DOM（不修切片）、登记 DEV 行、重跑对账。
- [ ] **Step 4 Commit**（若零改动则本任务随 8.2 同批报告，无独立 commit）: `test(m3x): 8.3 composer 条件选择器核对（s21 L182-187 对产品 DOM 成立）`

---

### 任务 8.4：Bubbles 浮窗多任务（= §7.5 任务 8.4）

**Files:**
- Create: `src/m3x/shell/useBubbles.ts`（状态机）、`src/m3x/shell/BubbleLayer.tsx`（#bubbleLayer + 气泡渲染与指针行为）、`src/m3x/tests/bubbles.test.tsx`
- Modify: `src/m3x/App.tsx`（挂 BubbleLayer——DOM 位次在 #dock 之前）、`src/m3x/shell/CanvasRoot.tsx`（#canvas 透传 `data-bubble`）、`src/m3x/shell/useCanvasActions.ts`（`bubble` 动作 → makeBubble；`onBubbleRequest` 占位回调接实现）、`useM3xNav.ts` 的回画布动作（`exitBubbles(true)`，SSOT L2247）
- Modify（共享，追加）: `tests/design-parity/states.ts`（追加 `bubble.mode`）、`src/m3x/fixture/states.tsx`（追加 `BubbleState`）、`src/m3x/fixture/DesignFixturePage.tsx`、`tests/reachability/shell.spec.ts`（追加一条）

**Interfaces:**
- Consumes: `NodeVM`（st/accent/provider/unread/title）、`acc()`、`Icon`（provider sprite，回退 `i-chat` §4.4）、`showSnackbar`（文案逐字取 SSOT）、s13-bubbles.css（切片已带，产品零样式）、`useM3xNav.openNode`
- Produces:

```ts
// useBubbles.ts —— SSOT L2327–2422 的 React 化；bubbleMode = bubbles.length > 0
// （data-bubble 属性由 App 经 CanvasRoot props 如实写，不许 DOM 直改）。
export type BubbleVM = {
  id: string; nodeId: string; projectId: string
  title: string; st: NodeVM['st']; accent: number; icon: string; unread: number
  x: number; y: number                                   // px，相对 #canvas（SSOT b.x/b.y）
}
export function useBubbles(deps: {
  canvasEl: HTMLElement | null                            // #canvas：定位钳制与落位（r = canvas.getBoundingClientRect()）
  onOpenNode: (nodeId: string, projectId: string) => void // 点击气泡展开：exitBubbles(true) → 回画布 → openNode（L2385–2391）
}): {
  bubbles: BubbleVM[]
  makeBubble(node: NodeVM, projectId: string): void       // 重复 → snack('该节点已在气泡中')（L2352）
  exitBubbles(opts?: { silent?: boolean }): void          // 缺省 snack('已退出气泡模式 · 回到画布')（L2345）
  killBubble(id: string): void
}
```

- 常量逐字照抄 SSOT：落位 `bx = max(20, w/2-28+n*96)`、`by = max(120, h*0.58)`（L2365）；拖动阈值 `<6px` 判未动（L2375）；钳制 `x∈[6, w-62]、y∈[6, h-62]`（L2377–2378）；顶部关闭 `y<84` → `.popping` + 340ms 后 kill + snack「气泡已关闭（拖到顶部边缘）· 节点回到画布」（L2393–2398）；磁吸距离 `<88` → `x=other.x+42, y=other.y-64` + 320ms cubic-bezier(0,0,0,1) 过渡 + snack「磁性吸附：两枚气泡已组成 8 字组」（L2399–2410）；首泡 snack L2415 文案。气泡 DOM：`button.bubble(.run/.attn)` + `data-bubble-id` + `aria-label="气泡：<标题>"` + `--na` accent + wave-ring svg + `.ring` + icon + `.b-dot` + `.b-unread`（L2354–2363 逐元素）；`#bubbleLayer` chrome = `.bl-chrome`（bubble-hint + `#bubbleExit` trail-chip，L1531–1536 逐元素，文案逐字）。
- [ ] **Step 1 写失败测试**（`bubbles.test.tsx`，vitest + jsdom + 假计时器 + fireEvent.pointer*）：makeBubble 建泡与重复 snack；data-bubble 随 bubbles.length 翻转；拖动更新 x/y 且钳制生效；未过 6px 的 pointerup → 点击路径（exitBubbles(true) + onOpenNode 恰一次）；拖到 y<84 → `.popping` 类、340ms 后 kill、snack 文案逐字；两泡距离 <88 → 磁吸坐标（+42/−64）与 320ms 过渡、snack 文案逐字；`#bubbleExit` → exitBubbles（带 snack）；bubble 模式下层级退出（mock useM3xNav 回画布）→ `exitBubbles(true)` 静默。
- [ ] **Step 2 跑** `npm run test:client -- src/m3x/tests/bubbles.test.tsx` → FAIL。
- [ ] **Step 3 实现**：useBubbles + BubbleLayer 按上述接口与常量；App 挂载（#dock 前）+ CanvasRoot `data-bubble` props；`useCanvasActions` 的 `bubble` 动作与 `onBubbleRequest` 接 makeBubble；`useM3xNav` 回画布接 `exitBubbles(true)`。气泡定位基准 r 取实现时的 canvas rect（与 SSOT 同款快照语义，L2364）。
- [ ] **Step 4 跑** → PASS；`npm run parity -- --grep 'l2\.world'` 回归全绿（data-bubble 缺省不出现，既有像素零变化）。
- [ ] **Step 5 对账状态**（三段脚本）：

```ts
// tests/design-parity/states.ts 追加。SSOT 段自题「（Compact）」（L2327）→ sizes 取 compact。
// designSetup：SSOT 侧 makeBubble 页面全局函数直接驱动（PROJECTS 全局——l0.chat.menu-model 先例）。
//   注：首泡 snack（L2415）两侧同现，但 #snackbar 在 #l0 内、气泡模式 display:none → 两侧一致
//   不可见，W3 无影响（实现者探针核实一次）。
// interact：无（烙值态；拖动后的气泡位置不做对账——行为由 Step 1 单测钉）。
// fixture：BubbleState = App 壳 compact + 演示星座 + 挂载即 makeBubble(首个会话, 首个项目)
//   （走 useBubbles 同一 API，不手写 DOM 冒充；DesignFixturePage 接线）。
{ id: 'bubble.mode', sizes: ['compact'], root: '#bubbleLayer',
  designSetup: "makeBubble(PROJECTS[0].sessions[0], PROJECTS[0]);" },
```

- [ ] **Step 6 可达性**（规则五第 1 条）：`tests/reachability/shell.spec.ts` 追加一条——compact 档真实实例：节点菜单「拖出为气泡」→ 气泡出现 → 点气泡回到会话（自建自清）。
- [ ] **Step 7 跑** `npm run parity -- --grep 'bubble\.mode'` → 4/4（compact × 四主题）。
- [ ] **Step 8 Commit**: `feat(m3x): Bubbles 浮窗多任务（拖动/顶部关闭/磁吸成组/点击展开）对账过 SSOT，节点菜单与双击入口接通`

---

### 任务 8.5：触控两档验收 + 对话框无障碍批（= §7.5 任务 8.5；CP5 ⑩ 跟进 P3-1/P3-2/P3-4 + 议程外「打开自动聚焦」；议程⑬ allowlist 撤除）

**Files:**
- Modify: `tests/design-geometry/audit.ts`（compact 阈值两档化 + tinyTargets 判定扩「有效命中区」）、`tests/design-geometry/stress.spec.ts`（撤 allowlist 参数与两份清单；判据说明 L112–125 改写）、`tests/design-geometry/composer.spec.ts`（词表探针口径随两档更新）
- Create: `tests/design-geometry/touch-targets.spec.ts`（360/394/430 三内宽 × 世界/工具面/composer/settings 表面）
- Modify: `src/m3x/styles/o01-root.css`（工具面行族不可见命中区扩展）、`src/m3x/overlays/DialogLayer.tsx`（自动聚焦 + 栈感知 Tab + 守卫）、`src/m3x/tests/dialogLayer.test.tsx`（追加用例）
- Modify（共享）: `tests/design-parity/states.ts`（14 处对话框态 interact 追加 blur 尾段——**既有行修改，逐行申报**）、`X1-412-DEVIATIONS.md`（追加 DEV-041 平台必需行，编号以台账实况为准）

**Interfaces:**
- audit.ts Produces: `tinyTargets` = 交互元素（button/a/input/select/textarea/[role=button]/[tabindex]）且 `min(有效命中区宽, 高) < threshold(el)`；`threshold(el)` 两档——元素（含伪元素扩展后的命中体）命中 SSOT 40px 次级族（`.btn.sm`、`.tchip` 非 `.primary`、`.searchpill .sb-main/.sb-arrow`、`.icon-btn`）→ 40，其余 → 44；`.tchip.primary` / `.trail-chip` / dock 按钮属 44 档（SSOT L867–875、L138、L142、L2982）。有效命中区 = 元素矩形 ∪ 已渲染 ::before/::after 矩形（getComputedStyle(content) 非空才计）。
- DialogLayerProps 签名不变（自动聚焦为内置行为）：open 翻 true → rAF 后首个可聚焦元素 `.focus()`（FOCUSABLE_SELECTOR 同一条）；Tab/Shift+Tab 循环仅由**栈顶**实例处理（与 Esc 同一栈顶判定）；`releaseScrollLock` 加下限守卫（depth 已为 0 时 no-op——P3-1）。
- [ ] **Step 1 写失败测试**（`dialogLayer.test.tsx` 追加）：open=true 后焦点落内容首个可聚焦元素；关闭回焦到打开前元素（回归既有）；双层叠开（设置层 + requestConfirm）：Tab 循环只在栈顶层内容内循环（底层实例的监听对同一 Tab 事件不调用 focus）；「先关底层、顶层仍开」——关底层后 Esc 由顶层响应且仅顶层关闭、滚动锁 depth=1 不还原 body（P3-2）；`releaseScrollLock` 在 depth=0 时越额调用不还原 saved 值、后续正常开合不受污染（P3-1 守卫）。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现**：DialogLayer 三件（自动聚焦 / 栈感知 Tab / 守卫）——Esc 栈顶判定逻辑复用（`openStack[openStack.length-1] === stackTokenRef.current`）。
- [ ] **Step 4 blur 归一（14 处）**：上述对话框态的 `interact` 尾段统一追加 `if(document.activeElement&&document.activeElement!==document.body){document.activeElement.blur();}`（无 interact 字段的状态新增该字段）。⚠ 既有行修改逐行申报（规则五第 4 条）；B2 新增对话框态在并入后一并清点。
- [ ] **Step 5 跑** `npm run parity -- --grep 'ov\.(confirm\|worktree\|issue\|cost\|settings\.)'` + c28 两态 → 全绿（W3 焦点框差异被 blur 归一吸收）。
- [ ] **Step 6 两档化（RED 先行）**：Step 6a 改 audit（两档 + 伪元素命中区）→ Step 6b 撤 stress 的 allowlist 参数与两份基线清单（判据说明改写为两档口径；**删行申报**）→ 跑 stress 预期 **RED**（工具面行族 30–34px 裸暴露）→ Step 6c `o01-root.css` 命中区扩展（工具面行族：`.trow`、`.chg`、`.gbtn`、`.branch-chip`、`.on`、`.ai-commit` 等以 audit 在三内宽下的实际违例名单逐族补；透明 `::after` 负偏移扩展，视觉像素零变化）→ stress 五档 compact 全绿（两档口径绝对归零）→ Step 6d `composer.spec.ts` 词表探针更新（词表 = 40px 族，探针先证审计在工作、再断言词表元素不进违例——V-31 语义保留）。
- [ ] **Step 7 三内宽扫**（`touch-targets.spec.ts`）：viewport 校准使 fixture 页 `#canvas` 内宽 = 360 / 394 / 430（compact 基准 520→394 的 chrome 差值同比例应用；以内宽实测为准，不硬编码 viewport 数）× 表面（世界 / chat / files / git / board / settings + dock）→ `tinyTargets` 为 0（两档口径）+ `hOverflow`/`overlaps`/`smallText` 三类照旧绝对归零。
- [ ] **Step 8 DEV 行**（`X1-412-DEVIATIONS.md` 追加，编号 DEV-041 起、避开 033–039 预留段）：o01-root 工具面命中区扩展——类别「平台必需」（触控可用性，产品运行环境要求而 SSOT 未画；透明伪元素像素零变化；SSOT 回写批可吸收）。
- [ ] **Step 9 跑** `npm run test:client -- src/m3x/tests/dialogLayer.test.tsx` + `npx playwright test --project=geometry --grep 'stress\|audit\|composer\|touch-targets'`（批内点名）→ 全绿。
- [ ] **Step 10 Commit**: `feat(m3x): 触控两档验收（audit 族阈值 + 命中区扩展）并撤 allowlist，对话框自动聚焦/栈感知 Tab/滚动锁守卫（P3-1/2/4）`

**判据（§7.5 原文口径）**：视口 360 / 394 / 430 三档下 `tinyTargets` 为 0（两档口径：默认 44×44，SSOT 画成 40px 的次级控件族 40×40；工具面行族补到 ≥40px——CP5 议程⑬ 12-06 预裁）；allowlist 撤除后 stress 回到绝对归零（两档）；对话框打开自动聚焦、栈感知 Tab、「先关底层顶层仍开」、滚动锁守卫用例全绿。

---

### 任务 8.6：C25 安全区补稿起草与 `o02-safe-area.css` 落地（= §7.5 任务 8.6 + 8.9 前半）

**Files:**
- 草案（本节 Produces，随本计划确认；**确认前不动树**）
- Modify（确认后）: `design-proposals/m3x/design-X1-412-sup-01.html`（追加三状态，tbNav + SUPS + data-note 四件套，批 10d 先例）、重提取 `npm run design:extract -- --accept-ssot`、`tests/design-parity/sup-states.spec.ts`（EXPECTED 追加三行）、`tests/design-parity/states.ts`（追加三状态）、`src/m3x/fixture/states.tsx`（追加 `SafeAreaState`）、`src/m3x/fixture/DesignFixturePage.tsx`、`src/m3x/shell/supState.ts`（SupStateId 追加三值 ⚠ B2 复核后顺延）、`src/m3x/styles/o02-safe-area.css`（正文落地——手写封闭集）

**C25 补稿草案（随本计划确认；确认通道 = GATE-RECORD「预裁落地」节登记）：**
- 设计点：① 产品规则走 `--safe-*` 自定义属性链——`o02-safe-area.css` 形如 `padding-top:calc(<SSOT 原值> + var(--safe-top, env(safe-area-inset-top, 0px)))`（顶栏顶/左/右、dock 底；expanded/medium/compact 三档顶栏与 compact dock 为应用点，§7.5 C 表「compact 的顶栏与 dock」+ 三档各一态的来源）；缺省 env=0 → 任何现有像素不变。② 演示注入 = 状态作用域规则 `#canvas[data-sup="c25-safe-<档>"]{--safe-top:44px;--safe-bottom:34px;--safe-left:0px;--safe-right:0px}`（iPhone 竖屏量级；稿内烙值、两侧同值）——sup-01 的状态规则同时携带与 o02 逐字同源的 padding 公式（设计侧无 o02，靠状态规则呈现同一布局）。③ 标记只用 SSOT 令牌/基元，不发明新样式族；每条规则带 `#canvas[data-sup=…]` 作用域（PROP-007 纪律，extract 强制）。④ 旧壳代码来源 `src/index.css:60-63,160-184` 的语义（四边 inset + 顶栏/dock 应用点）为蓝本，不抄旧壳选择器。
- 三状态：`c25-safe-expanded` / `c25-safe-medium` / `c25-safe-compact`（level 2 世界可见态，构图同 c18-consthead）。
- 对账状态（三段脚本；interact 无——烙值态）：

```ts
// tests/design-parity/states.ts 追加（确认后）。visibleOnly 与 data-sup 通道（PROP-007 先例）。
// fixture：SafeAreaState = App 壳（按 sizes 各档）+ data-sup override 通道（c24-chat 同款）；
//   产品侧 padding 公式在 o02（常挂）+ s22 提取的 --safe-* 注入（data-sup 在场时）共同生效。
{ id: 'c25-safe-expanded', sizes: ['expanded'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c25-safe-expanded');", visibleOnly: true },
{ id: 'c25-safe-medium', sizes: ['medium'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c25-safe-medium');", visibleOnly: true },
{ id: 'c25-safe-compact', sizes: ['compact'], root: '#canvas',
  designUrl: SUP01_URL, designSetup: "openSup('c25-safe-compact');", visibleOnly: true },
```

- [ ] **Step 1 草案确认**：本节草案随本子计划一并确认；控制者在 GATE-RECORD「预裁落地」节登记。草案与设计点有出入时才需要再问（预裁同款口径）。
- [ ] **Step 2 确认后追加 sup-01 + 重提取**：`npm run design:extract -- --accept-ssot` → `design:check` 过 → `sup-states.spec.ts` EXPECTED 三行 → 三档×四主题可驱动性键验（特征元素可见、零控制台错误——第 2 期任务 2.7 先例）。
- [ ] **Step 3 o02 正文**：四边 `--safe-*` 链落到顶栏（三档）与 dock（compact）；公式与 sup-01 状态规则逐字同源。
- [ ] **Step 4 写失败测试**（Playwright，随 touch-targets.spec 或独立块）：fixture 页注入 `--safe-top:44px;--safe-bottom:34px` → 顶栏矩形 top ≥ 44、dock 矩形 bottom 距视口底 ≥ 34（不遮挡判据）；env=0（缺省）时 `l0`/compact 壳三档 parity 零变化（既有状态回归即证）。
- [ ] **Step 5 跑** `npm run parity -- --grep 'c25-safe'` → 12/12（3 态 × 4 主题）+ sup-states 可驱动性 3 例。
- [ ] **Step 6 Commit**: `design(m3x): C25 安全区补稿三状态入库，o02-safe-area 按 --safe-* 链落地（env=0 零影响）`

**判据（§7.5 原文）**：模拟 insets（注入 CSS 变量）时顶栏与 dock 不被遮挡；env 为 0 时不影响对账。

---

### 任务 8.7：三档同权总扫（= §7.5 任务 8.7；控制者合并窗口执行）

- [ ] **实现侧前置（批 3 收尾时一并交）**：无 compact 档状态清单核对——`l2.orbit-detail`（medium-only）、`l2.preview-ring`（expanded-only），SSOT 只画这两档、无 compact 形态 → 「三档同权」释为**有 compact 形态的状态全部 compact 过同标准**（登记说明，不改判据、不补画）；分片边界核对 `npx playwright test --project=parity --list`（B0 基线 1150；本期新增 l2.rail-scrolled 4 + bubble.mode 4 + c25-safe 12 = 预期 1170 ± B2 增量）。
- [ ] **门禁（控制者）**：`bash scripts/parity-shards.sh all`（A/B/C/D 四片，各自 5400s 墙钟）+ `npm run geometry` + entry + `npm run test:client` + `design:check` + `npm run reachability`。
- [ ] **记录**：每片过/败数回填 GATE-RECORD 第 8 期行；compact 档任何失败单独列出并归因（判据「任何状态在 compact 下与 expanded 同标准通过」）；红哪片补哪片（预裁②口径）。

---

### 任务 8.8：减弱动效、缩放、朝向、对比度（= §7.5 任务 8.8）

**Files:**
- Create: `tests/design-geometry/environment.spec.ts`（geometry project 自动收编，testMatch `design-geometry/.*\.spec\.ts`）
- Create: `src/m3x/tests/contrast.test.ts`（vitest，纯令牌数学）

**Interfaces:**
- environment.spec 消费：fixture 页（`__design=1`）+ `page.emulateMedia({ reducedMotion: 'reduce' })` + `page.setViewportSize`；contrast.test 消费：`src/m3x/generated/s01-tokens-base.css` 四主题令牌段（spring L5 / sky L25-28 / lime L34-37 / lilac L43-46）。
- [ ] **Step 1 写失败测试（environment.spec）**：
  - **reduced-motion**：emulateMedia reduce 后抽点断言 `getComputedStyle().animationDuration` 与 `transitionDuration` ∈ {`0.01ms`, `0.00001ms`}——抽点集：`.node`（drift）、`.bubble .wave-ring path`（spin）、`.snackbar.show`、`.dlg`（dlgin）、composer 过渡元素；对照组（不 emulate）时长非 0.01ms（证断言有效）。JS 侧：reduce 下 Stars 不渲染（`prefersReducedMotion` 已接线——若第 3 期单测已覆盖则引用其编号，否则补一条集成断言）。
  - **200% 缩放**：三档 fixture 页缩放 200%（实现者择一并注明口径：`document.documentElement.style.zoom='2'` 或 CDP `Emulation.setPageScaleFactor`）→ `document.documentElement.scrollWidth <= clientWidth`（横向溢出 0）+ `#canvas` 内主容器 rect 右缘 ≤ 视口右缘。
  - **横竖屏**：产品语义不丢状态——fixture 壳先建立状态（选中节点 / 开着设置对话框某分区 / palette 打开）→ `setViewportSize` 竖→横（档位按断点如实切换，DEC-07 600/1024）→ 断言路由层级、选中会话、开着的对话框与分区保持（不丢状态 ≠ 档位不变）。
- [ ] **Step 2 跑** → 红/记录（这三组现状应过；红即产品缺陷，按缺陷修复后到绿）。
- [ ] **Step 3 写失败测试（contrast.test.ts，基线形态）**：读 s01 四主题令牌 → WCAG 相对亮度对比度计算 → 对承载文字原语断言 ≥ 4.5:1（`.btn-text` / `.btn-outlined` / `.prompt` 文字色 = `--primary` 于 `--surface` 与 `--surf-low`；`.btn-filled` 文字 = `--on-primary` 于 `--primary`）——**现状 sky / lime 不达标（预裁⑭(b) 实测：lime 2.00–2.40、sky 2.85–3.35；本测试落地时复测为准）**。落地形态：四主题 × 原语的全部计算值输出进测试报告（基线数字，B4 回写批的验收输入）；≥4.5 断言以 `test.skip` 挂起并注明「B4 回写批落稿后转正 + 预裁⑭(b) 出处」，**不许静默跳过或放宽**。
- [ ] **Step 4 候选令牌成文（落 B4 回写批，最小改动方案——预裁⑭(b) 已批）**：
  - sky：`--primary:#1493df`（s01 L28）→ 加深同相蓝（候选 `#0f76b8` 一类，使 `--primary` 文字于 `--surface`/`--surf-low` ≥ 4.5 且 `#fff` 于新 `--primary`（`.btn-filled`）≥ 4.5；终值以实现者实测取最小改动）。
  - lime：`--primary:#1fb5e0`（s01 L37）→ 同法压暗（青蓝相深档）；同验 `.btn-filled`。
  - 备选结构案（不作首选）：保 `--primary` 不动，文字承载原语字色改 `--on-surface`——影响面大，仅当加深案算不出 ≥4.5 时启用。
  - 两主题改动只动 s01 主题段令牌值；随 B4 一次重钉 + 全量 parity + 四主题键验（议程⑭(b) 落地条款）。
- [ ] **Step 5 跑** `npm run test:client -- src/m3x/tests/contrast.test.ts` + `npx playwright test --project=geometry --grep environment` → 绿（基线 + 挂起形态）。
- [ ] **Step 6 Commit**: `test(m3x): 减弱动效 0.01ms/200% 缩放/横竖屏三断言落地，对比度令牌级验收机制与四主题基线（≥4.5 转正挂 B4）`

**判据（§7.5 原文口径）**：reduced-motion 下动画与过渡时长为 0.01ms；200% 缩放下无横向溢出；横竖屏切换不丢状态；承载文字的原语在四个主题里对比度 ≥ 4.5:1（CP5 议程⑭ 12-06 预裁）——**机制与基线本批落地，≥4.5 判据随 B4 回写批落稿转正**（见裁定清单①）。

---

### 任务 8.9：收尾（= §7.5 任务 8.9；主会话原生 + 控制者合并窗口）

- [ ] 全门禁（控制者）：`npm run lint && npm run typecheck && npm run test:client && npm run design:check` + `bash scripts/parity-shards.sh all` + `npm run geometry` + entry + `npm run reachability`。
- [ ] **CP5 核对（只核对、不再逐项呈裁）**：核对清单来源 = GATE-RECORD CP5 议程各项末尾的【12-06 预裁】标记——本期相关项逐条对落地证据：⑩（task9pre 跟进 P3-1/P3-2/P3-4 + 打开自动聚焦 = 8.5 报告与测试）、⑬（两档 + allowlist 撤除 = 8.5）、⑭(b)（机制 + 四主题基线 + B4 登记与候选令牌 = 8.8）、②（8.7 分片数字）、⑦（W4 口径未被本期触碰的核查）；「建议本人过目」清单 = HANDOFF §7（触控两档、对话框自动聚焦、对比度调整幅度三项与本期直接相关，随 CP5 一并请用户过目）。
- [ ] **接线登记表终审**：逐行核对本计划登记表（`data-bubble` 走 props、blur 归一两侧同段、o02 env=0 零影响、ConstRail 注释已改准）；`grep -rn "第 8 期" src/m3x` 的占位注释清零（Node.tsx L92/L105 的「第 8 期」注记随 8.4 改准）。
- [ ] **记录**：GATE-RECORD 第 8 期行（含 8.7 四片数字与 l2.topbar 复测数字）；上位计划 §7.5 第 8 期表标注施工完成；B4 回写批输入登记（⑭(b) 候选令牌与基线、C25 落稿确认记录、工具面命中区的 SSOT 吸收清单、议程⑬ L867 段注释两档改写）。
- [ ] `git fetch origin && git rebase main` 后重跑门禁（控制者）。

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 8 期表 8.1–8.9 逐行 → 任务 8.1/8.2/8.3/8.4/8.5/8.6/8.7/8.8/8.9 一一对应；8.1 判据两半（对账 + W3 挂起解除）——「解除」半边的既成事实处置在事实核对 1 与任务 8.1 Step 6（复测留数字，不删不复活字段，超标走残留排查）；8.2 判据「compact 下的 ov.settings.*」= 任务 8.2 Step 4 回归；8.3 核对清单进任务 8.3；8.4 判据「拖到顶部边缘关闭、两气泡靠近成组的行为测试」= 任务 8.4 Step 1；8.5 判据两档口径原文进任务 8.5 判据节；8.6 判据「模拟 insets 不遮挡 / env=0 零影响」= Step 4；8.7 判据 = 8.7 记录方式；8.8 四半判据 = 任务 8.8（对比度转正时序的裁定缺口见裁定①）；8.9 的 C25 = 任务 8.6、CP5 = 8.9 核对清单。N05/N06 交互部分的可达性 = 8.4 Step 6。
2. **Step 扫描**：每步一个可检结果；实现步骤只给签名、常量与 DOM 对照出处，不写组件体；四个新对账状态（l2.rail-scrolled / bubble.mode / c25-safe-expanded / c25-safe-medium / c25-safe-compact——共五个登记位）全部给出 designSetup / fixture / interact 三段的具名内容（无 interact 的烙值态显式写「无」及理由）。
3. **类型一致**：`useBubbles` 返回形状（任务 8.4 定义，App/fixture 消费）；`BubbleVM` 字段对 SSOT b 对象（id/el/x/y）的 React 化映射（el → 组件自持）；audit 两档阈值函数 `threshold(el)` 签名（8.5 定义，stress/composer/touch-targets 消费）；`SafeAreaState` 走既有 override 通道不改 DesignFixturePage 契约。
4. **Review Focus 覆盖**：既成事实纪律（8.1 Step 6 + RF1）；全壳级状态（8.4 RF2）；两档口径与撤除（8.5 RF3）；blur 两侧同段（8.5 RF4）；C25 确认门槛（8.6 RF5）；判据时序（8.8 RF6）。
5. **比例**：计划 ≈ 300 行，对应约 6 个新文件（2 组件/hook、4 测试 spec/test）、5 个新对账登记位（约 20 个 parity 用例）+ 既有状态回归若干；无组件体转录；判据原文凡引用均注明预裁/§7.5 出处。
6. **B2 依赖核对**：开工前置 = B2 并入（HANDOFF §4 B3 段）；所有落在共享文件的锚点带 ⚠ 复核标记（事实核对记录末尾清单）；本期与 B2 车道无共同文件写点（B2 不碰 geometry/audit/DialogLayer/ConstRail）。

## 需用户确认的裁定（§7.6 规则 4）

- ① **对比度 ≥4.5 验收的转正时序**：预裁⑭(b) 原文写「在第 8 期 8.8 按令牌级处理」，而起草简报口径为「落 SSOT 修订通道 = B4 回写批」。本计划按简报口径执行（8.8 = 验收机制 + 四主题基线 + 候选令牌成文；SSOT 令牌修订随 B4 与其它回写一次重钉——与 HANDOFF B4「只重钉一遍」的设计一致）。差异 = 8.9 门禁时对比度判据是否已绿（简报口径下 8.9 记录「机制就位、转正挂 B4」）。**倾向：简报口径**。若控制者取「8.8 内落稿」，任务 8.8 Step 3/4 改为 `design:extract --accept-ssot` + sky/lime 令牌落稿 + 全量回归，测试当批转正。
- ② **8.7 对两个无 compact 档状态的释法**：`l2.orbit-detail`（SSOT 仅 medium）与 `l2.preview-ring`（仅 expanded）不补画 compact 形态，「任何状态在 compact 下与 expanded 同标准通过」释为「有 compact 形态的状态全部过同标准 + 两单档状态登记说明」。**倾向：如此释**（不改判据原文、不扩 SSOT 画布）。
- ③ **C25 三状态草案与设计点**（任务 8.6 Produces：`--safe-*` 链 + 三档各一态 + 烙值注入 + o02/sup-01 公式同源）：随本计划确认即视为 §5.2 第 2 步批准（预裁同款），控制者登记 GATE-RECORD「预裁落地」节。
- 其余无——触控两档、allowlist 撤除、对话框自动聚焦与栈感知、FAB 前移（归 B4）、C24 等均已预裁（GATE-RECORD「预裁落地」节 + CP5 议程⑩⑬⑭⑲）。
