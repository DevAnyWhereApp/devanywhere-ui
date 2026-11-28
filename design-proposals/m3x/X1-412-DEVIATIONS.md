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
| PROP-004 | 星座头 · 项目名过长 | `.const-label` 无 overflow/text-overflow 处理（L160；compact L809 只改高度字号），名字是裸文本节点，超长时整串画出胶囊、compact 下画出画布右缘（V-31 实测：72 字名 expanded 档文本 x 到 1008、compact 档到 1035 > 394；截图 `.superpowers/sdd/X1-412-phase-3/evidence/shots/name-*`） | 暂忠实复现（真实项目路径会很长） | SSOT 只画了短演示名；真实数据的必然形态没画 | 建议修订 SSOT：`.const-label` 内名字加 `overflow:hidden;text-overflow:ellipsis`（与 `#modelChipTxt` 同款手法，L421） | 待用户决定 |
| PROP-005 | 节点标题 · 超长不可断词 | `.node-t` 无断词/省略处理（L1925 的 title 属性已有，视觉层裸排），超长不可断词（长英文串）把节点标题行撑出星座 | 暂忠实复现 | 同 PROP-004：真实数据形态没画 | 建议修订 SSOT：`.node-t` 加 `overflow:hidden`（多行截断策略请用户定：单行省略 or 双行 -webkit-line-clamp） | 待用户决定 |

## 待用户决定

（空——CP2 于 2026-11-28 清零。此后新条目先入本节，批准后移入上表。）
