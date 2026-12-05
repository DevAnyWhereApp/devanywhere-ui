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
| DEV-030 | 星座头（`.const-head`；`l2.world` 对账可比及——`l1.project` / `c18-l1` 在 level 1 下 `#l2` 为 visibility:hidden，星座头不参与这两状态的比对） | 星座头只有 const-label 与 const-halo 两元素（L1985-2003） | C18 补稿（sup-01 c18-l1 段）在两者之间加 const-star 与 const-menu-anchor（const-more + `[data-constmenu]` 项目菜单：重命名项目 / 取消星标·星标项目 / 归档项目）两元素；DOM 与静态中文逐字取 sup-01（星标态经 starred prop 驱动 aria-pressed / data-starred；菜单项用 JSX onClick 派发、不带 data-* 与补稿一致）；hover 显隐与星标 warn 态样式来自补稿切片 s22-sup.css 的既有规则（组件零样式） | 设计稿取消侧栏后，星标 / 项目菜单要在星座头安家（sup-01 c18-l1 说明）；已星标「常显」的样式缺口随 §5.2 另行裁定 | SSOT 修订（补稿件增量） | C18 补稿 CP2 已批准；第 7 期计划任务 8 随计划批准 |
| DEV-031 | `l2.node-menu` | 节点菜单四动作（open / rename / bubble / delete，L1946-1961） | 菜单多「归档」项（`data-nact="archive"`，i-archive 图标 + 文案「归档」，位置照补稿在「拖出为气泡」之后、分隔线之上） | 归档能力随 C18 补稿进节点菜单（非破坏性，不与删除为伍——sup-01 c18-node-menu 说明） | SSOT 修订（补稿件增量） | C18 补稿 CP2 已批准；第 7 期计划任务 8 随计划批准 |

## 待用户决定

CP3 于 2026-11-29 清零（PROP-004/005/006/007 移入已批准；补稿基线漂移补登为 DEV-014）。此后新条目先入本节，批准后移入上表。

> 编号续接（2026-12-02 控制者注记）：DEV-016 已被集成树占用（C30 sup-02 页面环境，待 CP5 追认）；DEV-017～020 由第 6 期车道登记（`feat/m3x-p6-tools`，xterm 派生主题四项，待用户决定）。本车道新条目从 **DEV-021** 起号——本节各车道分支合并时按此序去重。
>
> 编号预留（批 8a 派单简报确认的全局分配，2026-12-05）：DEV-023～029 预留给 p5 车道；DEV-030～039 预留给第 7 期车道（p7）任务 8 两批使用——8a 已用 **DEV-030 / DEV-031**（进「已批准」表），8b 预计从 **DEV-032** 起号。各车道分支合并时按编号去重。

| DEV-021 | 设置 · 外观分区主题卡圆点 | 设置 DOM（L1625–1628）的主题卡复用了稿架工具条的 `.tb-dot` 类（`<span class="tb-dot" style="background:#…">`），该类的尺寸/圆角规则定义在稿架段 L115：`.tb-dot{width:10px;height:10px;border-radius:4px;background:#a7e79c;flex:none;transition:background-color var(--ef-slow-d) var(--ef-slow)}` | DOM 逐元素转录照抄 SSOT（类名不改——DOM 契约 §4.2）。`ov.settings.*` 八状态 parity 0/96 是**两段根因**：① W1 段（84/96：appear/git/api/notif/remote/security/about 七个点按状态）——活动 `data-pane` 的内联样式与 SSOT 行为脚本 L2734 不同构（设计侧 designSetup 点 nav 后活动 pane 带 `display:block`，App 侧渲染无 style；agents 静态态不受影响）；② W2 段（本行主体，管线缺口）——提取管线按 §1.4 H 表把 `^\.tb-` 一律视为稿架选择器从产品切片剔除（`scripts/design/extract.mjs` 的 HARNESS/HARNESS_LEAK，extract.test 盯着），`.tb-dot` 因此不在任何切片——固定装置与产品侧的圆点无尺寸/圆角/过渡。段①已于 2026-12-02 评审跟进按独立评审 P1-1 修法①修复（`SettingsDialog` SetBody 的 switched 语义：经切换激活的活动 pane 写内联 `display:block`，fixture 按 demo.section 预置已切换态，初始 agents 静态态保持无 style=L1583 同构）；修复后全量复跑（`--workers=2`，2026-12-02）：96 例仍 0 过，但 W1 全收敛——每例首个差异元素均为 span.tb-dot（W2，parity.spec.ts:43；agents/git/api/notif/remote/security/about 84 例 × 142 属性、appear 12 例 × 144 属性；`--cw`/`--frame-r` 两项是 o01-root.css 既定替身 H2 有意去掉的稿架参数，属已批准噪音；`--cc-syntax-0…135` 为产品侧注入的语法高亮 token，SSOT 全文 0 处）。即残余失败全部落在段②，待本行三选项裁定 | SSOT 在产品 DOM 里复用稿架类与提取器的稿架过滤相撞（段②）；修复选项：① SSOT §5.2 修订——设置区加一条非稿架前缀的等值规则（如 `.theme-card .tb-dot{…}`，选择器不以 `.tb-` 开头即可过稿架过滤）或主题卡改用非稿架类名（DOM 与 W1 随之重钉）；② 提取器为 `.tb-dot` 开稿架表特例（动共享工具与 extract.test 的 HARNESS_LEAK 断言）；③ `src/m3x/styles/o01-root.css` 手写替身通道补一条逐字抄 L115 的规则（注明 SSOT 行号）。裁定前 `ov.settings.*` 不挂 exempt（无已批准编号可引用），parity 门禁维持红 | SSOT 修订（待回写） | 待 CP5 裁定（2026-12-01 第 7 期批 2 登记；编号 DEV-016→DEV-021 改号于 2026-12-02——集成树 DEV-016 已被 C30 占用、DEV-017～020 归 p6 车道，见登记注记。2026-12-02 评审跟进后：段① W1 已由本车道闭环，CP5 只需裁定段② tb-dot 管线项） |

