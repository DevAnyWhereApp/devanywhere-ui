# X1-412 偏差登记表

App 与设计稿（SSOT：`design-X1-refine-412.html`）不同的每一处都必须在这张表里有一行。对账测试（`tests/design-parity`）里的豁免只能引用本表里**已批准**的编号；“批准”一栏里带“待”字的条目不能用于豁免（`tests/design-parity/deviations.ts` 负责拦）。

类别只有三种：

- **稿架替身**：设计稿里属于预览工具、不进产品的东西（计划 §1.4 的 H 表，以及由它派生的决定）。
- **平台必需**：产品运行环境要求、而设计稿没画的东西。
- **SSOT 修订**：设计稿改了（或待回写）、App 随之不同的地方。

改设计稿的唯一通道是计划 §5.2 的修订协议；这张表不授权任何人绕过它。

## 已批准

| 编号 | 表面 | SSOT | App | 原因 | 类别 | 批准 |
|------|------|------|-----|------|------|------|
| DEV-001 | 产品根 | `#canvas` 有 16px 圆角与投影（L118） | 直角、无投影 | H2：设备画框属稿架 | 稿架替身 | CP1（2026-11-28 批准计划） |
| DEV-002 | 产品根 | `#canvas` 宽度上限 `min(1280px, 100%)` / 760 / 412；412 档有 9px 黑色外框与 40px 圆角（L118–120） | 产品根占满视口，无外框 | H2：`--cw` 是稿架用来模拟设备宽度的；412 是带外框的设备宽，内容区实为 394 | 稿架替身 | CP1 |
| DEV-003 | 页面底色 | `body` 背景是稿架的深色 `#1d1a17`（L72）；`#stage` 有 14px 内边距（L117） | `body` 背景 `var(--bg)`，没有舞台 | H2；同时满足“无大面积深色”的规定 | 稿架替身 | CP1 |
| DEV-004 | 稿架工具条 | `#toolbar`、`#sizebar`、主题 chip、说明按钮（L98–115、L1080–1100） | 不存在 | H1：注释原文“稿架 chrome（中性炭色，非产品色）” | 稿架替身 | CP1 |
| DEV-005 | 设计说明面板 | `#notesPanel`（L742–754、L1743–1831） | 不存在 | H3：给评审者看的说明，不是产品 | 稿架替身 | CP1 |
| DEV-006 | 窄屏媒体查询 | `@media (max-width:480px)` 里针对 `#stage`、`#canvas`、`#toolbar`、`.tb-desc` 的规则（L758） | 不存在；只保留 `.cv-top`、`#world`、`#orbit`、`#l1Body` 四条 | H4 | 稿架替身 | CP1 |
| DEV-007 | 演示桩 | 15 处 `data-demo` 按钮、`runDemoRound`、`openScr('login')`、“演示：…”提示（L1888、L2488、L2848–2853） | 控件保留，绑定真实行为 | H5：桩不是产品行为 | 稿架替身 | CP1 |
| DEV-008 | 数据 | 演示数据 `PROJECTS`、`TOOLS`、`GH_O`、`GH_C`、`TM.tabs`（L1893–1915 等） | 只进固定装置，不进产品数据层 | H6：说明面板 §6 声明“均为演示样例” | 稿架替身 | CP1 |
| DEV-009 | 装饰性随机 | 星尘位置、节点微漂的时长与延迟取自 `Math.random`（L1991、L2886） | 按节点 id 播种的伪随机数，重渲染不跳变；对账时两侧统一归一化 | H7：纯装饰，随机会让界面每次刷新都变 | 稿架替身 | CP1 |
| DEV-010 | 宽窗口 | `#canvas` 最宽 1280 并居中 | 大于 1280 的窗口流式铺满 | 宽度上限是稿架的设备模拟；Expanded 档在 M3 里本就是流式（`DEC-08`） | 稿架替身 | CP1 |
| DEV-011 | 视口 meta | `width=device-width, initial-scale=1`（L5） | 另加 `viewport-fit=cover`、`interactive-widget=resizes-content`；去掉旧壳的缩放锁定 | 刘海屏与软键盘需要；缩放锁定妨碍 200% 缩放（`DEC-12`） | 平台必需 | CP1 |
| DEV-012 | L0 顶栏 | “Bubble 演示”按钮（L1168） | 文案改为产品动作“缩为气泡”；位置与样式不变，⌘K 与节点菜单提供同一动作 | “演示”二字是 `_kit.md` 要求的评审入口，不是产品文案（`DEC-09`） | SSOT 修订（文案待回写 SSOT） | CP1 |
| DEV-013 | 回填补稿 | C01/C02/C10/C18/C21/C24/C28/C29 的 17 个状态：SSOT 没有画出（§1.7 的 C 表第一批） | 按 §5.2“或新增补稿件”通道，`design-X1-412-sup-01.html` 是这些状态的产品事实源；其 `style#sup` 段切为 `s22-sup.css` 进产品级联，对账经 `designUrl` 打开补稿件 | 这些状态不实现产品就无法正常使用（§7.4 任务 2.7 的 8 项阻塞回填） | — | SSOT 修订（新增补稿件） | CP2（2026-11-28，逐项确认 17 状态） |
| PROP-001 | 模型菜单 · expanded / medium | `.comp-tools{overflow-x:auto}`（L409）把向上展开的菜单整块裁掉；可见性取样 0 / 140（CP2 执行期实测复核成立） | 随 SSOT 修订改为 `overflow-x:visible`（工具条在 expanded / medium 不再是滚动条，compact 的两行布局由 412 层自有规则接管） | 菜单完全在工具条盒子之外，用户永远看不到它；设计稿里从没被真正打开过 | 已按“工具条也用 overflow:visible”修订 SSOT（L409） | SSOT 修订 | CP2（2026-11-28） |
| PROP-002 | 模型菜单 · compact | 菜单可见（取样 98 / 140），但右对齐使左缘伸出内容区约 60px（CP2 执行期实测：menuLeft 111 → 修订前 −6，内容左缘 63） | 随 SSOT 修订：412 层加 `#canvas[data-size="compact"] #modelMenu{left:0;right:auto}`，菜单改左对齐 chip 展开 | 菜单左侧伸出屏幕 | 已按“夹紧左边缘”修订 SSOT（412 层追加一条规则） | SSOT 修订 | CP2（2026-11-28） |
| PROP-003 | 模型菜单 · 触发方式 | **执行期更正：原判断有误。** SSOT 的通用 anchor 绑定（L2569–2576）本来就覆盖 `#modelChip`，点 chip 即开合菜单——CP2 执行期在真实浏览器里点击实测：`aria-expanded` 翻转、`.open` 挂上 | 点 chip 开合菜单——与设计稿行为一致，无需改任何一侧 | 原登记“设计稿没绑触发脚本”是对 L2555–2563 附近的误读；SSOT 无需回写 | 已在 CP2 追认“点 chip 开合”即设计稿行为；`states.ts` 的过时注释一并更正 | SSOT 修订（核实后无需改动） | CP2（2026-11-28） |
| PROP-004 | 星座头 · 项目名过长 | 修订前 `.const-label`（L160）没有溢出处理、项目名是按钮里的裸文本节点（L1985），`inline-flex` 里是不可收缩的匿名 flex 项——V-31 实测 72 汉字项目名胶囊 x 74..681、文本裸露到 x 1008；compact 档 `#world` scrollWidth/clientWidth = 1078/394 | 随 SSOT 修订：L1985 项目名包进 `<span class="const-name">`；`.const-label` 加 `max-width:100%`；新增 `.const-label .const-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`（手法同 `#modelChipTxt`，L421 修订前行号） | SSOT 只画了演示数据，真实长名会让它自己的样式出错；修订后长名单行省略，几何归零线恢复全覆盖（6 个压力档 fixme 解除） | SSOT 修订 | CP3（2026-11-29，两处都修） |
| PROP-005 | 会话节点标题 · 超长不可断词 | 修订前 `.node-t`（L180）没有 `overflow-wrap`——V-31 实测 108 字符不可断词 scrollWidth/clientWidth = 641/145 被硬裁；compact 档 `.node` 被 `min-width:auto` 撑到 x 27..781（画布右缘 394） | 随 SSOT 修订：`.node-t` 加 `overflow-wrap:anywhere`；412 层 compact `.node` 加 `min-width:0`（两处均 CSS，App DOM 不变） | 同 PROP-004：真实数据下 SSOT 自己的样式出错；修订后两行截断 + 断词省略 | SSOT 修订 | CP3（2026-11-29，两处都修） |
| PROP-006 | 新会话节点的默认标题 | SSOT 演示脚本（L2300）`var n={id:'new-'+(newSeq++),t:'新会话 · 第 '+newSeq+' 号',…}` 先自增再拼接，新建的第一个节点显示「第 2 号」——演示桩的差一，不是设计意图 | App 的标题 `新会话 · 第 N 号`，N 从 1 起（`useCanvasActions` 的内存计数） | 「第 1 号」才是设计意图；演示脚本本身不改 | SSOT 修订（核实后无需改动；App 按设计意图从 1 起） | CP3（2026-11-29，追认） |
| PROP-007 | 补稿件状态的作用域属性 | 补稿件 `style#sup` 的 71 条状态规则以稿架属性 `#canvas[data-sup="<状态 id>"]` 为作用域（`s22-sup.css` L6 注释原文）；补稿件元素默认 `display:none`，靠它显隐 | 对应补稿状态成立时 App 在 `#canvas` 上如实设同一属性（`supState.ts`），CSS 一字不改，对账两侧同机制 | 属性名沿用补稿件的稿架叫法；改名（如 `data-state`）无功能收益、成本是一次 §5.2 机械修订 + c24 对账重跑——CP3 裁定维持现名，反悔窗口常开（第 5 期派发前最佳） | SSOT 修订（补稿件机制载体；维持 `data-sup` 不改名） | CP3（2026-11-29，维持现名） |
| DEV-014 | L0 composer 工具条（补稿基线漂移） | 补稿件 sup-01 把 SSOT 基线的 `.comp-tools{overflow-x:visible}`（PROP-001 修订后的 L409）未经 §5.2 改写为 `overflow-x:auto;scrollbar-width:none` | 对账经 `states.ts` 的两侧同段 interact 归一回 SSOT 基线值（c24-chat / c24-transcript）；产品切片走 SSOT 原值 | 补稿执行期的未申报改动（任务 8 发现并申报）；第 9 期回填第二批补稿时修订 sup-01 并按 §5.2 重钉 | SSOT 修订（补稿件待回写） | CP3（2026-11-29，登记并维持归一） |
| DEV-015 | 回填补稿 | C30 会话重命名界面：SSOT 没有画出（§1.7 C30，CP3 登记的用户裁定项） | 按 §5.2「或新增补稿件」通道，`design-X1-412-sup-02.html` 是产品事实源；其 `style#sup` 段切为 `s23-sup2.css` 进产品级联，对账经 designUrl/openSup | 界面全由 SSOT 既有基元合成（零新增规则），行为提案=Enter 保存/Esc 取消/预填全选 | SSOT 修订（新增补稿件） | CP4（2026-11-30，草案确认） |
| PROP-008 | L2 节点长按（compact） | `armLongPress`（L2045-2061）在全稿无调用点（仅 L2045 定义与 L2046 `_lpBound` 守卫两处，grep 证实）——SSOT 工件里长按行为不存在 | App 按其函数语义接到节点 pointerdown：仅 compact（L2048）、450ms（L2055）、移动 >8px（L2056，严格大于）或抬起取消 → `onBubbleRequest` 占位回调（气泡本体第 8 期，与 compact dblclick 汇同一回调）；长按/取消/档位矩阵有单测（`nodeDrag.test.ts`） | SSOT 死代码按函数语义接线是上位计划 §7.5 任务 4.3 锁定范围（含 armLongPress）；若后续裁定不接线，回退为仅登记不实现（约十行） | SSOT 修订（死代码接线） | CP4（2026-11-30，死代码按函数语义接线） |

## 待用户决定

CP3 于 2026-11-29 清零（PROP-004/005/006/007 移入已批准；补稿基线漂移补登为 DEV-014）。此后新条目先入本节，批准后移入上表。

| 编号 | 表面 | SSOT / 补稿工件侧 / 计划 | App 侧 | 动机 / 原因 | 类别 / 归宿 | 状态 |
|---|---|---|---|---|---|---|
| DEV-016 | sup-02 页面环境（C30 对账） | `design-X1-412-sup-02.html` 整合时缺装三段切片原文：SSOT L72 的 body 规则（字体/平滑继承源，sup-01 L69 同文）、L118-120「舞台与设备画框」的 `#canvas` 三条（内容框宽高）、s21 L107/L113 的 compact 对话框两条（页头自称「s21 既有规则提供」但切片清单无 s21）——补稿 sha 钉死不可就地改 | 零改动（产品级联本就带：o01-root.css 替身 H2 + generated s21-x1r412.css）；对账经 states.ts c30-rename 的 designSetup 仅设计侧注入三段原文（略 4 个与内容框无关的稿装/等值属性，注释申报） | 环境还原而非掩盖：对账根 `#dlgRename .dlg` 仍逐属性真比；与 DEV-014 同族（补稿工件待回写），回写 sup-02 后可删注入恢复裸 `openSup('c30-rename');` | SSOT 修订（补稿件待回写） | 待 CP5 追认（2026-11-30，C30 接线评审建议登记） |
| DEV-017 | xterm 派生主题 · cursorAccent | 计划 Interfaces 行「cursor/cursorAccent=on-surface」（X1-412-phase-6 任务 1）按字面会让块光标内的文字与光标同色不可读 | 取 cursor=on-surface、cursorAccent=surf-low（块内文字=底色，与旧两套常量的配对语义一致；`xtermTheme.ts` 映射表注释已注明） | 块光标内文字必须可读 | 建议随下次 §5.2 回写计划 Interfaces 行 | 待用户决定（第 6 期批 1 评审跟进，2026-12-01） |
| DEV-018 | xterm 派生主题 · ANSI 亮系 | spring 每族只有一个令牌值、无「亮」档；旧板（VS Code / GitHub Primer）的「每色逐项 ≥4.5:1」是围绕旧色板手调的口径 | bright 彩族=同族同值（粗体增亮由 xterm 渲染承担），可读性由保留的 `minimumContrastRatio: 4.5` 渲染期兜底（`useShellTerminal` 语义不变，钉测见 `shellTerminalTheme.test.ts` ansiMapping） | 不许从截图取色（Review Focus 1），同族同值是映射表的既定策略 | 旧「逐项 ≥4.5」口径退役；蓝→secondary（实值橙）、黄→a1（实值绿）的视觉口径待设计层确认 | 待用户决定（第 6 期批 1 评审跟进，2026-12-01） |
| DEV-019 | xterm 派生主题 · 黄/品/青位次 | 计划行「黄/品/青→--a1/--a2/--a4 族」按位次直读会把品映到 a2（青）、青映到 a4（紫） | 按色相近义取用：黄→a1、品→a4、青→a2（a2 本就是青色） | 「族」= accent 家族内就近取用是计划本意；位次一一对应非本意 | 建议计划原文补注（随下次 §5.2） | 待用户决定（第 6 期批 1 评审跟进，2026-12-01） |
| DEV-020 | 终端空态 × 重开环 | SSOT 的 tm-empty 分支（tmRender L2598）没画 reopen-bar——关闭最后一个标签时 startRing 无处安放（原型缺口） | 产品模式在空态仍保留重开条与搜索条，到期经 recentlyClosed 清理抵达空态；演示/对账按 SSOT 原样（tm-empty 不带条，parity 48/48 过） | 关闭最后一个标签的 8s 重开窗在产品里必须可达 | 建议 SSOT 修订空态叠 reopen-bar（到期后抵达空态） | 待用户决定（第 6 期批 1 评审跟进，2026-12-01） |
| DEV-022 | C03 模型库表单（批 10a 补稿组件） | sup-01 迁入段两个 `<form>` 的 `onsubmit="return false"` 内联属性原样保留（design-X1-412-sup-01.html L2423 / L2443，草案 c03-c06 同行号段逐字迁移） | React 组件 `ModelLibrarySup.tsx` 与测试手抄常量两侧同步省略该属性——React 对 on* 非事件属性一律丢弃（实测 onsubmit / ONSUBMIT / 字符串 onSubmit 均被拦，React 18），组件以 `onSubmit` + `preventDefault` 承接同一「阻止表单默认提交」语义 | 批 10a 独立评审 P2-1 裁定：技术判断与语义等价成立、对三道对账判据零影响（W1 skeleton 只比 data-* 属性，skeleton.ts L21；W2 固定属性表不含该属性，harness.ts L226-241；W3 只看像素）、不需要用户裁定——按台账开篇「App 与设计稿不同的每一处都必须在这张表里有一行」的字面口径补一行登记（豁免已在 lane5-report-batch10a.md / chatSupplements.test.tsx 头注 / ModelLibrarySup.tsx L126-129 / 批 10a commit message 四处留痕） | 平台必需（React on* 属性表达限制） | 待用户决定（批 10b 步骤 0 登记，2026-12-05；批准后移入上表） |
