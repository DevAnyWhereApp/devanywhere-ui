# M3X UI 重构实施计划 —— 以 design-X1-refine-412.html 为唯一事实源

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 DevAnyWhere 整个 Web UI 重构为与 `design-X1-refine-412.html` 逐 DOM、逐计算样式、逐像素一致的 Spatial Canvas 界面，且不丢失任何既有功能。

**Architecture:** 设计稿是唯一事实源（SSOT）：CSS 按行区间原样切片移植，DOM 契约原样复刻，JS 行为逐函数移植。“像不像”不由人眼判断，而由对账管线度量——同一个浏览器里现场渲染设计稿与 App 的固定装置页，逐状态比对 DOM 骨架、计算样式、像素和运行时几何。设计稿没画到的状态不直接写代码，先回补设计稿、经确认后纳入 SSOT，再施工。

**Tech Stack:** React 18 + Vite 7 + TypeScript（不变）；新增 `@playwright/test`（对账管线）；收尾期移除 Tailwind 与旧令牌。

**Spec:** `design-proposals/m3x/design-X1-refine-412.html`（下称 SSOT；sha256 `5d253a052f6672097676c1705d185344a2231b6077e098cffbf4188b49ec821a`，`main@fd609cd`）；配套约束 `design-proposals/m3x/_kit.md`。

## Global Constraints

每条都带 SSOT 行号或用户原话，任务的要求默认包含本节全部内容。

- **G-SSOT**：SSOT 的任何改动走 §5.2 修订协议；施工代码不得“顺手改设计”。设计稿与代码不一致时，改代码。
- **G-Theme**：只有 4 套浅色主题 `spring / sky / lime / lilac`（L18–68），默认 `spring`（L2、L2898）。无暗色，无大面积深色（用户规定）。
- **G-Size**：窗口档位 `compact ≤600px`、`medium 600–1023px`、`expanded ≥1024px`（L2785）。基准画布：expanded 1280×818、medium 760×770、compact 内容区 394×725（§1.5 实测）。
- **G-Font**：`--font-ui`、`--font-mono` 字体栈原样（L39–40），不打包网络字体。
- **G-Motion**：spring 预计算 `springLinear(k, ζ, dur)`——fast `(1600, 0.80, 240ms)`、def `(650, 0.82, 520ms)`、slow `(320, 0.88, 700ms)`（L1834–1851）；effects `110 / 180 / 300ms`、`cubic-bezier(0,0,0,1)`（L32–35）。
- **G-Shape**：`--sh-xs:6px; --sh-m:14px; --sh-l:20px; --sh-xl:28px; --sh-full:999px`（L31）。
- **G-Touch**：compact 档触控目标 ≥44×44（设计说明 L1751）。
- **G-Text**：字号 ≥12px，文本对比度 ≥4.5:1（`_kit.md` §7）。
- **G-Motion-A11y**：`prefers-reduced-motion: reduce` 全量降级（L756、L1883）。
- **G-i18n**：zh-CN 文案逐字取自 SSOT；en 文案为派生物。
- **G-No-Dark-Artifacts**：终端、diff、代码块等一律用 SSOT 的浅色令牌。
- **G-Branch**：全部改动在独立 worktree 的分支上进行，合并前 `main` 不动。worktree 里不放 `.env`，隔离变量用仓库外的环境脚本导出（§6）。
- **G-Commit**（用户的提交约定）：相关的小步骤并入同一个 commit；刚提交、未推送又来了同类小改动，用 `--amend` 合并；message 按仓库的 conventional-commits 规范——`type(scope)` 加中文主题，正文逐条列内容；未经用户要求不 push。

## Review Focus

SSOT 没有画到、但没有哪个任务的测试天然覆盖、又最可能伤到真实用户的五类输入。每一条都在归属任务里补了测试。

1. **首次使用的空数据**（0 个项目 / 0 个会话）：SSOT 画的是 3 项目 9 会话的满数据态。→ 任务 3.9、5.9。
2. **394px 宽度下的长文本与英文**（英文平均比中文长 1.3–1.5 倍；SSOT 只有中文）。→ 任务 3.8、5.7、8.7。
3. **大数据量**（单项目 50+ 会话、500+ 条消息的转录、30+ issue / 变更）。→ 任务 3.8、5.9、6.7。
4. **异常与瞬态**（WebSocket 断线重连、会话 404、工具出错、加载中）。SSOT 只画了看板 Load 一个加载态。→ 任务 5.9。
5. **纯键盘 + 减弱动效 + 200% 缩放**。→ 任务 3.7、8.8。

---

## 0. 怎么读这份计划

**证据编号约定。** 每条事实都带出处，可逐条复核：

| 前缀 | 含义 | 例 |
|---|---|---|
| `L123` / `L12–40` | SSOT 的行号 | `L2785` |
| `path:line` | 代码仓的文件与行号 | `src/hooks/useDeviceSettings.ts:33` |
| `V-nn` | 本次计划编写时的实测证据（命令 + 输出，见附录 A） | `V-02` |
| `Cnn` | 差距登记编号（§1.7） | `C01` |
| `D-nn` | 决策记录（§5.1），都给默认值，可被推翻 | `DEC-03` |

**文档结构对应的推理链。**

1. §1 先把两侧事实钉死：SSOT 里有什么（§1.1–1.5）、代码里有什么（§1.6）、两边差在哪（§1.7）。
2. §2 把“所见即所得”从形容词变成 7 条可度量的判据。
3. §3 给出满足这 7 条判据的管线，并引用实测证明它可行。
4. §4 是目标架构，§5 是决策——每条决策都回指 §1 的证据。
5. §6 worktree，§7 分期任务，§8 验收，§9 风险。任务只做 §4 定义的事，验收只认 §2 的判据。

**范围与拆分。** 这是一次整仓 UI 重构，横跨多个可独立交付的子系统，所以本文是**总控计划**：它完整定义事实基线、判据、管线、架构、决策、worktree 与分期，并把第 0–2 期写到可直接执行的粒度；第 3–10 期每个表面给出了范围、SSOT 行号、DOM 契约来源、数据绑定来源、状态矩阵条目与完成判据，其逐组件代码在各自开工前写成**子计划**（§7.13），子计划沿用本文同一套判据与自审清单。这样拆的原因是：早期任务的真实产出（对账差异报告、DOM 归一化规则）会修正后期任务的写法，提前写死等于凭空猜测。

---

## 1. 事实基线

### 1.1 SSOT 身份与结构

| 项 | 值 |
|---|---|
| 路径 | `design-proposals/m3x/design-X1-refine-412.html` |
| sha256 | `5d253a052f6672097676c1705d185344a2231b6077e098cffbf4188b49ec821a` |
| 提交 | `fd609cd`（`main`，已纳管） |
| 规模 | 2987 行 / 247,437 字节 |

| 区段 | 行号 | 体量 | 内容 |
|---|---|---|---|
| style#1 | L8–243 | 23.3K | 令牌、base、字阶、图标、稿架 chrome、L2 画布、Medium 轨道、Expanded 预览环、层级可见性、L1、L0 壳 |
| style#2 | L244–775 | 51.2K | Chat、Terminal v2、Files、Git 四视图、GitHub 看板、Stats、Compact dock、Bubbles、⌘K、对话框、登录、snackbar、说明面板、reduced-motion、窄屏媒体查询 |
| style#x1r412 | L776–999 | 12.0K | 412 专项层：星座图鉴、星座轨道条、全屏设置、composer 两行、触控补丁、气泡环修复 |
| SVG sprite | L1002–1076 | 10.6K | 72 个自绘 `<symbol>`（stroke 2px） |
| DOM | L1078–1739 | ~65K | 稿架工具条 → `#stage` → `#canvas` → `#l2/#l1/#l0` → 气泡层、dock、⌘K、5 个对话框层、登录屏、snackbar |
| 设计说明 | L1743–1831 | 12.1K | 设计稿自述的规格（底层逻辑、三档、导航禁令、14 项动效、四主题、与旧稿差异、演示数据声明） |
| script#1 | L1832–2900 | 64.1K | spring 预计算、形变 loader、数据模型、世界渲染、节点拖动、预览环、轨道、缩放状态机、FAB、Bubbles、Chat、Terminal、Git、看板、设置、主题、尺寸、⌘K、键盘、初始化 |
| script#x1r412js | L2901–2985 | 3.5K | 星座轨道条（吸顶地图 + 滚动联动）、设置分区滚动、触控目标补丁 |

**级联顺序是契约。** 三段 style 的先后顺序不可调换：style#1 的 compact 规则（L759–774）被 x1r412 层用 `!important` 覆盖（全文件 `!important` 39 处）。移植时必须保持 `style#1 → style#2 → x1r412` 的顺序，不得“清理去重”——去重就是改写，改写就偏离。

### 1.2 设计稿状态驱动接口

SSOT 的行为是全局函数，对账脚本靠它们把设计稿摆到任意状态（`V-02` 已实测可从无头浏览器调用）。

| 函数 | 行号 | 作用 |
|---|---|---|
| `setTheme(t)` / `cycleTheme()` | L2759 / L2767 | 写 `<html data-theme>`，body 加 `.theming` 420ms |
| `setSize(s)`（需先置 `userPicked=true`，L2783） | L2770 | 写 `#canvas[data-size]`；compact 默认停在画布 |
| `renderWorld()` | L1976 | 按 `PROJECTS` 的百分比坐标渲染星座与节点 |
| `openProject(p, originEl)` / `renderL1()` | L2162 / L2175 | 进入 L1，zoom 原点取自触发元素中心（钳 8–92%） |
| `openNode(n, p, instant)` | L2206 | 进入 L0 的会话面 |
| `openTool(tid, p)` | L2223 | 进入 L0 的工具面 |
| `toCanvas(instant)` / `setPane(id)` | L2241 / L2258 | 回画布 / 切 L0 面板 |
| `zoomShow` / `zoomHide` | L2150 / L2155 | 层的弹簧进出；退场 720ms（reduced-motion 30ms） |
| `makeBubble(n,p)` / `enterBubbles()` / `exitBubbles()` | L2346 / L2330 / L2335 | Bubbles 浮窗多任务 |
| `showPerm()` / `indStart()` / `indStop()` | L2500 / L2473 / L2479 | 权限横幅、思考指示器 |
| `tmRender` / `newTmTab` / `tmClose` / `tmSearchShow` | L2589 / L2620 / L2621 / L2641 | Terminal v2 |
| `switchGitView(v)` | L2652 | Git 四视图 |
| `ghRender()` | L2688 | 看板 |
| `openSettings()` / `openDlg(id)` / `closeDlg(id)` | L2755 / L1885 / L1886 | 对话框 |
| `togglePalette(force)` | L2836 | ⌘K 空间搜索 |
| `openScr(name)` | L2848 | 稿架：切到登录屏 |
| `initStars()` | L2882 | 星尘（`Math.random`） |

### 1.3 产品面登记表

施工单元以此为准。每个 D 项 = 一组 CSS 规则 + 一段 DOM + 若干行为函数。

| ID | 表面 | CSS | DOM | 行为 JS |
|---|---|---|---|---|
| D01 | 令牌与 base：四主题、accent 队列、形状/动效/投影/字体变量、reset、`.theming`、focus ring、滚动条、字阶 `.t-*`、`.ic`、`.kbd` | L18–97 | — | — |
| D02 | L2 画布顶栏：品牌块、`.hint-chip`、`.searchpill`、齿轮 | L132–153 | L1107–1116 | L2846 |
| D03 | 星座与节点：`.constellation`、`.const-head`、`.node`（idle/run/attn）、未读徽标、节点菜单 | L130–131、L155–192 | 由 JS 生成 | `nodeHTML` L1919、`bindNode` L1935、`renderWorld` L1976 |
| D04 | 节点拖动重排 + 释放回弹 + 长按拉气泡 | L169–172 | — | L2010–2057 |
| D05 | FAB + FAB Menu（L2） | L193–203 | L1125–1132 | `bindFab` L2280、`newSessionNode` L2294、`fabAction` L2311 |
| D06 | Medium 轨道视图 + 下半屏详情 | L204–231 | L1118–1124 | `renderOrbit` L2098、`orbitDetail` L2128、轨道拖动 L2141 |
| D07 | Expanded 预览环 | L232–244 | L1133 | L2059–2095 |
| D08 | 层级可见性与缩放状态机 L2↔L1↔L0、zoom trail | L245–253 | L1137–1170 | L2147–2256、Esc 链 L2861–2877 |
| D09 | L1 项目星座：`.big-node` 列 + `.tool-grid` 五工具节点 | L254–278 | L1148–1154 | `renderL1` L2175 |
| D10 | L0 壳：`.l0-panes` / `.l0pane` / 面板切换 | L279–283 | L1159–1171 | `setPane` L2258 |
| D11 | Chat 转录：`.chat-scroll`、`.msg-user`、`.msg-ai`、`.md`、流式光标、消息动作、复制 MD/文本 | L285–305 | L1175–1252 | `bindTranscript` L2420、`loadTranscript` L2447 |
| D12 | 工具卡：`.toolcard`（run/ok/bad）、命令与输出、diff（±徽标）、分组、Checklist + wavy、`.plan-card` | L306–360 | 转录内 | — |
| D13 | 权限横幅 `.permcard`（查看输入、Deny / Allow once / Allow & remember） | L361–374 | L1258–1270 | `showPerm` L2500 |
| D14 | 按钮体系 `.btn-*`、通用菜单 `.menu/.mi`、`.anchor` | L376–386、L446–463 | — | — |
| D15 | 思考指示器（形变 loader + 计时 + 停止） | L387–394 | L1253 | `shapePts/SH/morphPath/morphFrame/morphMount` L1852–1878、`indStart/indStop` L2473–2479 |
| D16 | Composer：排队卡、转向卡、附件行、输入卡、工具条 chips、split button、模型/推理力度菜单、权限模式菜单、斜杠命令菜单、定时发送菜单 | L395–445 | L1254–1337 | L2481–2500 |
| D17 | Terminal v2：子标签、状态点、shell picker、重开倒计时环、搜索 n/m、空态 | L464–497 | 由 JS 生成 | L2587–2650 |
| D18 | Files：文件树 + 编辑器（含 `.ed-back` 返回） | L498–527 | L1344–1390 | L2715 |
| D19 | Git 四视图：Connected button group、更改列表、提交框、AI 提交信息、历史、分支、worktree | L528–571 | L1393–1464 | L2652–2684 |
| D20 | GitHub 看板：工具条、Load wavy、双列、卡片、Issue 详情对话框 | L572–596 | L1467–1494、L1697–1708 | L2685–2723 |
| D21 | Project Stats：3 卡 + 类型横条 + 最大文件 + 最近修改 | L597–611 | L1497–1520 | — |
| D22 | Compact 浮动工具 dock + FAB Menu | L612–621 | L1535–1549 | L2263–2322 |
| D23 | Bubbles：56px 可拖圆形气泡、波浪状态环、磁吸成组、顶部边缘关闭 | L622–641 | L1526–1532 | L2323–2418 |
| D24 | ⌘K 空间搜索 | L642–655 | L1552–1559 | L2789–2846 |
| D25 | 对话框体系 + 表单件：`.dialog-layer/.dlg`、`.set-nav/.set-main/.set-sec/.set-row`、`.statuschip`、`.pillbar`、`.subtabs`、主题卡、`.seg2`、`.switch`、`.tfield`、`.m3-select` | L656–719 | L1562–1723 | 设置 L2724–2756 |
| D26 | 登录屏（仅 `auth_required`） | L720–736 | L1726–1736 | L2848–2853 |
| D27 | Snackbar | L737–741 | L1738 | L1884 |
| D28 | reduced-motion 全量降级 | L756 | — | `RM` L1883 |
| D29 | 窄屏媒体查询中的产品部分：`.cv-top`、`#world`、`#orbit`、`#l1Body` 内边距 | L758 | — | — |
| D30 | 一轮 compact 规则（被 x1r412 部分覆盖，须原样保留以维持级联） | L759–774 | — | — |
| D31 | 412 专项层：星座纵向图鉴（全宽磁贴 + 交错缩进 + 着色带）、`#constRail` 轨道条、全屏设置 + 横向分区药丸、composer 两行、trail 省略、L1 单列、气泡环修复、触控补丁 | L776–999 | 轨道条由 JS 生成 | L2901–2985 |
| D32 | 主题引擎 / 尺寸引擎（MQS 三档） | — | — | L2757–2787 |
| D33 | 键盘：⌘K、Ctrl+Shift+`、Ctrl+Shift+F、Esc 链 | — | — | L2854–2878 |
| D34 | 星尘背景 | L130 | 由 JS 生成 | L2882 |

### 1.4 稿架面登记表（不进产品）

SSOT 是一份带预览工具的设计稿，约一半的顶层 DOM 是给评审者用的。不做切分就会把预览工具条当产品 UI 抄进去。

| ID | 元素 | 行号 | 判定依据 | 处置 |
|---|---|---|---|---|
| H1 | `#toolbar` 整块：稿名、徽标、`#tbNav` 演示屏切换、`#sizebar`、主题 chip、`#tbNotes` | CSS L98–115；DOM L1080–1100 | 注释原文“稿架 chrome（中性炭色，非产品色）”（L98） | 不移植 |
| H2 | `#stage` 舞台、`body` 的深色底 `#1d1a17`、`#canvas` 外框（`--cw` 宽度上限、`--frame-r` 圆角、compact 的 9px 黑边框、投影） | L72、L116–120 | 注释“舞台与设备画框”（L116） | 产品根直接占满视口；`body` 背景改 `var(--bg)`。由唯一一段手写 CSS 承担（任务 2.3） |
| H3 | `#notesPanel` 设计说明面板 | CSS L742–754；DOM L1743–1831 | 标题“设计说明” | 不移植；其文字是规格来源 |
| H4 | `@media (max-width:480px)` 里的稿架部分 | L758 | `#stage{padding:0}`、`#canvas{…}`、`#toolbar`、`.tb-desc` | 切片时只保留产品部分（D29） |
| H5 | 演示桩：15 处 `data-demo` 按钮、`runDemoRound`、`openScr('login')`、“演示：…”文案 | L1888、L2488、L2848–2853 | 点击只弹提示 | 桩不移植；控件本身属于产品面，绑定真实行为（§1.8） |
| H6 | 演示数据 `PROJECTS / TOOLS / GH_O / GH_C / TM.tabs` | L1893–1915、L2587、L2685–2686 | 说明面板 §6：“均为演示样例”（L1826） | 只进固定装置，不进产品数据层 |
| H7 | 装饰性随机：星尘位置、节点微漂时长与延迟 | L2886、L1991 | 纯视觉 | 产品内改用按节点 id 播种的 PRNG，保证重渲染不跳变（`DEC-06`）；对账时两侧统一归一化 |

**两处需要定性的灰色项**（已列入决策，默认按“尊重设计稿”处理）：

- `#bubbleDemoBtn`“Bubble 演示”（L1168）：是 `_kit.md` §3 要求的演示入口。位置与样式属于产品面，但“演示”二字不是产品文案。→ `DEC-09`。
- `.hint-chip` 操作提示（L1113、L1143）：产品样式，compact 下隐藏（L769）。→ 保留，列入待设计确认（§5.3）。

### 1.5 实测基线（V-01 ~ V-04）

**V-01 探针脚本**：`/tmp/m3x-probe/probe2.mjs`，`playwright-core` + 系统 Chrome（`/Applications/Google Chrome.app`），`Math.random` 固定种子，等 900ms 后测量并截 `#canvas`。

**V-02 三档画布尺寸与几何基线**

| 档位 | 探针视口 | `#canvas` 外框 | 内容区 | 节点 | 节点重叠 | `#world` |
|---|---|---|---|---|---|---|
| expanded | 1308×900 | 1280×818 @ (14, 68) | 1280×818 | 9 个，宽 212px | **2 对**（[5,6]、[7,8]） | display block，746 / 746，不可滚 |
| medium | 788×900 | 760×770 @ (14, 116) | 760×770 | 隐藏（0 宽） | — | display none（轨道接管） |
| compact | 520×915 | 412×743 @ (54, 158) | **394×725** | 9 个，宽 326–340px | 0 | flex，669 / 1261，可滚 |

页面错误 0。两档扩展测量：视口 440 时内容区 422×764，视口 394 时 376×693（L758 的窄屏规则去掉圆角但 9px 边框因选择器优先级保留）。

两点推论：

- **compact 档的基准内容宽度是 394，不是 412。** “412”是带外框的设备宽。产品里没有外框，真实手机拿到的是整个视口宽度（360–430），布局是流式的；对账时把 App 视口直接设成 394。
- **expanded 档设计稿自身有 2 对节点相切**（都在小星座里）。所以几何审计的基线是“与设计稿一致”，不是绝对零重叠；真实数据下的不重叠由布局算法另行保证（`DEC-05`）。

**V-03 设计稿实际渲染字体**（CDP `CSS.getPlatformFontsForNode`）

| 元素 | 实际字体 |
|---|---|
| `.cv-name`（纯中文 4 字） | `PingFang SC` |
| `.node-t`（中英混排） | `PingFang SC`(6) + `.SF NS`(15) |

`--font-ui` 里的 `Google Sans / Roboto / Segoe UI` 在参考机器上都没安装，全部回退到 `system-ui`（SF）。用户看到并认可的效果是 **SF + 苹方**。这决定了两件事：像素对账必须让设计稿与 App 在同一台机器、同一浏览器里现场渲染（§3.1），以及现网的 Encode Sans / Merriweather 必须移除（`DEC-02`）。

**V-04 定格与动画可控性**：`document.getAnimations()` 在 expanded 初始态返回 47 条 `CSSAnimation`，全部可暂停并置 `currentTime`；`--sp-fast` 运行时已被 JS 预计算为 406 字符的 `linear(…)`。

### 1.6 代码仓基线

**规模**（`V-09`）：482 个 `.ts/.tsx`（360 非测试 + 122 测试），非测试 61,570 行；`src/index.css` 1008 行是 `src` 下唯一的 CSS。

| 方面 | 事实 | 出处 |
|---|---|---|
| 入口 | `#root` → `createRoot` + `StrictMode`；CSS 入口是 `src/index.css` 和 `katex.min.css`；i18n 靠副作用导入 | `index.html:64-65`、`src/main.tsx:6-7,10,37-40` |
| Provider 链 | I18next → Theme → UiPreferences → Auth → WebSocket → Plugins → ProtectedRoute → Router | `src/App.tsx:112-131` |
| 路由 | 只有三处：`/`、`/session/:sessionId`、深链 `?settings=<tab>`。项目选择不进 URL（状态 + localStorage `workspace-location`）；页签存 localStorage `activeTab` | `src/App.tsx:119-122`、`src/modules/project-workspace/hooks/useProjectsState.ts:332-347,677-680` |
| 外壳 | 根节点 `fixed inset-0`；桌面停靠侧栏 + 移动端抽屉；顶栏（标题 + 连接状态 + `PillBar` 页签）；没有底部栏 | `ProjectWorkspaceShell.tsx:18-35`、`ProjectSidebarRegion.tsx:30-60`、`WorkspaceHeader.tsx:91-150` |
| 视图切换 | `chat / files / shell / terminal / github-board / git / plugin:*`；`ChatInterface` 常驻挂载，切走只是隐藏 | `WorkspaceMain.tsx:126-218`、`WorkspaceTabs.tsx:32-42` |
| 状态层 | 没有外部状态库；`useProjectsState`（1293 行）+ 5 个 Context | `useProjectsState.ts:390-1293`、`ProjectsStateContext.tsx:54-58` |
| 响应式 | 二档：`isMobile = innerWidth < 768`（resize 监听）；`useCompactSidebar` ≤767；Tailwind 默认断点 640/768/1024；CSS `(max-width: 768px)` 三处。`isMobile` 被 32 个文件消费 178 处 | `src/shared/hooks/useDeviceSettings.ts:14,33`、`useCompactSidebar.ts:4`、`src/index.css:608,755,761` |
| 令牌 | `:root` 裸 HSL 三元组 + `.dark` 覆盖；`ThemeContext` 切 `<html>` 的 `dark` 类；`ThemeMode` 含 `system` | `src/index.css:25-75,87-119`、`ThemeContext.tsx:73,86`、`src/shared/types.ts:1496` |
| 字体 | Google Fonts 外链加载 Encode Sans + Merriweather（依赖网络，未自托管） | `index.html:11-16`、`src/index.css:132` |
| 样式现状 | Tailwind 3.4.19 + preflight；调色板类直用 2039 处、`dark:` 804 处（93 文件）、十六进制字面量 96 处（8 文件）；`tailwindcss-animate` 未安装但 `animate-in` 用了 9 处；`brand/tokens.css` 无人引用 | `tailwind.config.js`、`package.json` |
| 组件基元 | 自研，20 个文件 1438 行（`Dialog` 自带焦点陷阱与滚动锁）；无 Radix；`cmdk` 只用于命令面板 | `src/shared/ui/`、`src/shared/ui/Dialog.tsx:125-157` |
| 图标 | `lucide-react`（114 个文件、135 个图标名）；没有 sprite | `package.json` |
| 动效 | 无动效库；全局 `transition: all 150ms` 等固定曲线；reduced-motion 一条总开关 | `src/index.css:187-206,229-238` |
| 测试 | 客户端 vitest 122 个文件；服务端 node:test 153 个文件；没有 e2e / 视觉 / 快照测试；`vitest.setup.ts` 的 `matchMedia` 桩恒返回 `matches: false` | `vitest.config.ts:16-30`、`vitest.setup.ts:17-28` |
| CI | `npm ci → lint → typecheck → test`，ubuntu + `.nvmrc`（`v22`）。**客户端测试和 `vite build` 都不在 CI 里**；git hooks 未生效（仓库没有 `.husky/`） | `.github/workflows/ci.yml:20-23` |
| i18n | i18next；8 个命名空间 × 2 语言（en、zh-CN），各 1456 键；默认 `en`；`<html lang>` 写死为 `en`；部分文案硬编码英文 | `src/modules/i18n/config.ts:83`、`languages.ts:17-28` |
| 层叠 | z-index 没有统一阶梯，50 / 70 / 100 / 9998 / 9999 / 10000 混用 | 各 modal 文件 |

工具面与覆盖层——SSOT 各 D 项在代码里的落点，以及迁移时要留意的差异：

| SSOT | 代码落点 | 迁移时要留意的差异 |
|---|---|---|
| D17 Terminal | `src/modules/terminal/TerminalPanel.tsx:30`；重开窗 `REOPEN_WINDOW_MS = 8000`（`TerminalTabContent.tsx:12`） | 代码是静态“重开”按钮（`:275-281`），SSOT 是环形倒计时（`.reopen-ring`） |
| （无）CLI | `src/modules/shell/Shell.tsx:40`、`ShellHeader.tsx:29` | SSOT 没有对应面（差距 C01） |
| 终端着色 | `src/modules/shell/hooks/useShellTerminal.ts:41-121` 两套写死的 xterm 调色板；搜索高亮 `#ffc600 / #ff9900`（`useTerminalSearch.ts:9-14`） | 要从 SSOT 令牌派生新的 xterm 主题；`shellTerminalTheme.test.ts` 钉着旧值 |
| D18 Files | `src/modules/file-tree/FileTree.tsx:35`；`src/modules/code-editor/EditorSidebar.tsx:30`（CodeMirror） | 编辑器浅色无主题、深色用 `oneDark`（`CodeEditorSurface.tsx:76`）；编辑器样式写死十六进制（`editorStyles.ts`） |
| D19 Git | `src/modules/git-panel/GitPanel.tsx:28`；四视图；动作在 `useGitPanelController.ts` | AI 提交信息函数存在（`:612-638`）但没有 UI 消费；fetch 无确认、Ctrl+Enter 直接提交 |
| D20 看板 | `src/modules/github-board/GithubBoardPanel.tsx:29` | 只读、每页 30，与 SSOT 一致 |
| D21 Stats | `bundled-plugins/project-stats`——第三方产物，只有 `dist/`，自带调色板 | 见 `DEC-10` |
| D25 设置 | `src/modules/settings/Settings.tsx:31`；8 个分区（`SettingsSidebar.tsx:20-27`） | 三份分区清单互不一致（`useSettingsController.ts:57`、`src/shared/constants.ts:54-61`、`useProjectsState.ts:15-17`）；`VALID_TABS` 过期（`:326`） |
| D24 ⌘K | `src/modules/command-palette/CommandPalette.tsx:58`（cmdk + Dialog） | 代码有模糊搜索、文件/提交/分支浏览、会话内消息搜索 |
| D26 登录 | `src/modules/auth/ProtectedRoute.tsx:14-31` | 多一个首账户初始化 `SetupForm`（差距 C21） |
| D27 反馈 | 没有 toast 库；唯一的 toast 在 `FileTree.tsx:38-53`；4 处原生 `window.confirm` | SSOT 用 `.snackbar` 与 `#dlgConfirm` |

开发隔离——第 6 节 worktree 配置的依据：

| 事实 | 出处 |
|---|---|
| 本 checkout 没有 `.env`（`V-10`） | `ls -la .env .env.*` |
| 服务端读 `APP_ROOT/.env`，且**只在变量未设置时**赋值——shell 环境变量优先 | `server/load-env.ts:23-33` |
| 仓库根目录的 `.env` 还会被测试启动的子进程加载，所以 worktree 里不能放 `.env` | `server/shared/tests/config-home.test.ts`、`env-contract-bootstrap.test.ts`；`V-20` |
| 注册表路径可用 `DEVANYWHERE_INSTANCE_REGISTRY` 覆盖；它“刻意放在两个状态目录之外”，所以 `DEVANYWHERE_HOME` 隔离不了它 | `server/shared/instanceRegistry.ts:100-115` |
| rank：host 3 > p2p-net 2 > 其它 1。遇到同 rank 或更高 rank 的存活实例就退出（码 3）；认领时 SIGTERM 更低 rank 的实例 | `instanceRegistry.ts:131-135,267-277`、`server/index.ts:333-350` |
| 机器注册表当前挂着一个 `supervisor: "host"` 的桌面版实例（`V-08`） | `~/.devanywhere/instance-registry.json` |
| 端口：`SERVER_PORT`（默认 3001）、`VITE_PORT`（默认 5173）；Vite 把 `/api`、`/ws`、`/shell`、`/plugin-ws` 代理到后端 | `server/index.ts:270,277`、`vite.config.js:31,45-58` |
| `DEVANYWHERE_HOME` 只隔离 `auth.db`、`local-server.json`、资源与插件；**各 Provider 的家目录（`~/.claude` 等）是共享的** | `server/shared/utils.ts:115-120` 及各 provider 文件 |
| 生产静态服务：`express.static(dist)` + HTML 路由回退到 `dist/index.html`，多入口的 `*.html` 可直接作静态文件访问 | `server/index.ts:196-238` |
| 仓库里没有 Electron 目录，桌面壳不在这个仓 | `package.json` 的 `build` 块无对应物；`src` 无 electron 引用 |

### 1.7 四类差距登记

SSOT 与代码仓逐项对照后，所有差异归入四类。这张表就是**功能对账表**：验收时每一行都必须有归宿、有测试（§8）。

**N — 新建**（SSOT 有画面或行为，代码没有）

| 编号 | 内容 | SSOT |
|---|---|---|
| N01 | 三层空间画布外壳：L2 星座与节点、L1、缩放状态机与 trail、星尘 | D03、D08、D09、D34 |
| N02 | Medium 轨道视图与下半屏详情 | D06 |
| N03 | Expanded 预览环、节点拖动重排、长按拉气泡 | D04、D07 |
| N04 | FAB + FAB Menu、Compact 浮动 dock | D05、D22 |
| N05 | Bubbles 浮窗多任务 | D23 |
| N06 | 412 专项层：星座图鉴、星座轨道条、全屏设置、composer 两行 | D31 |
| N07 | 四主题与 `.theming` 全页过渡 | D01、D32 |
| N08 | spring 动效体系：形变 loader、wavy progress、split button、connected button group、按压 shape morph（共 14 项，设计说明 L1780–1797） | D05、D12、D14、D15、D16 |
| N09 | 终端重开环形倒计时（代码只有 8 秒窗口加一个静态按钮） | D17 |
| N10 | AI 提交信息入口（代码有函数、无 UI） | D19 |
| N11 | 统一 snackbar | D27 |
| N12 | 节点数据：未读数、accent 序号、画布坐标（`DEC-05`、`DEC-06`） | D03 |

**R — 替换**（两边都有；外观与交互按 SSOT 重做，业务逻辑复用现有 hooks）

| 编号 | 内容 | SSOT | 复用的代码 |
|---|---|---|---|
| R01 | Chat 转录与消息动作 | D11 | `StreamingMarkdown`、`Markdown`、`MessageComponent` 的逻辑分支 |
| R02 | 工具卡全家族（单行、可折叠、diff、Checklist、分组、计划） | D12 | `toolConfigs.ts` 注册表、`ToolRenderer` 路由、diff 计算 |
| R03 | 权限横幅 | D13 | `PermissionRequestsBanner`、`useChatRealtimeHandlers` |
| R04 | 按钮、菜单、chip | D14 | — |
| R05 | Composer 全套 | D16 | `useChatComposerState`、`useSlashCommands`、`useFileMentions`、`useInputHistory`、`useScheduledMessages` |
| R06 | Terminal v2 | D17 | `TerminalPanel`、`useShellRuntime`、`useTerminalSearch` |
| R07 | Files 与编辑器 | D18 | `FileTree`、`EditorSidebar`、CodeMirror 集成 |
| R08 | Git 四视图 | D19 | `useGitPanelController`、四个 view |
| R09 | GitHub 看板与 Issue 详情 | D20 | `GithubBoardPanel`、`useGithubIssuesColumns` |
| R10 | 设置 8 个分区 | D25 | `useSettingsController` 与各 tab |
| R11 | 对话框体系、登录屏、删除确认、worktree 新建 | D25、D26 | `Dialog` 的焦点陷阱与滚动锁逻辑、`AuthContext` |

**C — 回填**（代码里有用户可达的功能，SSOT 没有画面。按 §5.2 先补稿、确认、纳入 SSOT，再施工）

“SSOT 取证”列是关键词全文检索的命中数（`V-11`），0 表示连文字都没有出现。

| 编号 | 功能 | 代码出处 | SSOT 取证 | 建议归宿（供补稿参考） |
|---|---|---|---|---|
| C01 | CLI（agent Shell）会话面：会话名、断开、重启、绕过开关 | `WorkspaceTabs.tsx:34`、`Shell.tsx:40`、`ShellHeader.tsx:29` | `CLI` 仅 1 处，是说明面板里描述**旧稿**页签的一行（L1812） | 新增一个工具节点；控件并入 L0 顶栏 trail 右侧 |
| C02 | 空会话的模型 / Provider 选择器 | `ProviderSelectionEmptyState.tsx:88` | `添加模型`、`ProviderSelection` 均 0 | L0 会话面的空态 |
| C03 | 模型库 | `ModelLibraryPanel.tsx:46` | `模型库` 0 | `.dlg` |
| C04 | `/help` `/status` `/models` 命令结果弹窗 | `CommandResultModal.tsx:543` | `/models` 0；SSOT 只有 `/cost` 对话框（L1710） | `.dlg` |
| C05 | 子代理面板 | `SubagentPanel.tsx:101` | `子代理`、`Subagent` 0 | `.toolcard` 家族 |
| C06 | 推理（思考）行 | `Reasoning.tsx:40` | `Reasoning` 0；只有菜单标签“推理力度”（L1319） | `.toolcard` 家族 |
| C07 | 记忆引用 | `MemoryCitations.tsx:18` | 0（只有 `/memory` 菜单项） | 转录行 |
| C08 | 压缩上下文行 | `MessageComponent.tsx:162-191` | 只有 `/compact` 菜单项 | 转录分隔行 |
| C09 | 任务通知行 | `MessageComponent.tsx:192-199` | — | 转录行 |
| C10 | AskUserQuestion 面板、MCP 问卷面板 | `AskUserQuestionPanel.tsx:14`、`McpElicitationPanel.tsx:249` | `AskUser`、`elicitation` 0 | `.permcard` 家族 |
| C11 | 定时发送列表 | `ScheduledMessageList.tsx:19` | 只有定时菜单（L1282–1288） | composer 上方，`.qcard` 旁 |
| C12 | 图片附件、灯箱、文件下载 chip | `MarkdownImage.tsx:105`、`ChatMessageImages.tsx:176`、`ChatMessageFiles.tsx:84` | `图片`、`大图`、`下载` 0；附件行只有文件 chip（L1271–1273） | `.att-row` 与转录 |
| C13 | Markdown 内容类型：mermaid、KaTeX 公式、表格 | `Markdown.tsx:127-129,284-298` | `mermaid`、`katex`、`公式` 0 | `.md` 内 |
| C14 | 文件提及（@）、输入历史 | `useFileMentions.tsx:57`、`useInputHistory.ts:96` | `提及`、`输入历史` 0 | `.menu` |
| C15 | WebSocket 断线重连状态 | `WorkspaceConnectionStatus.tsx:11` | `Reconnecting` 0 | `.cv-top` 的 `.statuschip` |
| C16 | 滚动到底部按钮、“加载全部”浮层 | `ChatInterface.tsx:486-498`、`LoadAllMessagesOverlay.tsx:28` | `滚动到底` 0 | `.chat-scroll` |
| C17 | QuickSettings：`showRawParameters`、`showThinking`、`sendByCtrlEnter` | `QuickSettingsContent.tsx:53` | `快速设置` 2 处，都是看板演示数据里的 issue 标题（L2685–2686） | 设置 → 外观 |
| C18 | 侧栏承载的会话管理：会话搜索、最近、运行中、已归档、归档与恢复、项目星标、重命名 | `SidebarContent.tsx:175-683` 四种模式、`useSidebarController.ts` | 节点菜单只有 打开 / 重命名 / 拖出为气泡 / 删除（L1927–1933） | ⌘K + 节点菜单 + 项目星座头 |
| C19 | 编辑器能力：弹出与展开布局、三种视图模式、搜索、右键菜单、上传、未保存守卫、Cmd+S | `EditorSidebar.tsx:30`、`FileTreeHeader.tsx:30`、`FileContextMenu.tsx:47` | SSOT 只画了树 + 编辑器 + 返回（L1344–1390） | `.ed-head` 与 `.fbar` |
| C20 | Git 操作确认、新建分支、合并与移除 worktree 的弹窗 | `ConfirmActionModal.tsx:78` 等 5 个 modal | 只有 `#dlgConfirm`（删除）与 `#dlgWorktree`（新建） | `.dlg` + `.dlg-actions` |
| C21 | 首账户初始化（创建账户） | `ProtectedRoute.tsx:25` `SetupForm` | 只在登录屏的一句说明里提到（L1734） | `.login-card` |
| C22 | Provider 登录弹窗、MCP 服务器表单、Skills 管理 | `ProviderLoginModal.tsx:107`、`McpServerFormModal.tsx:108`、`ProviderSkills.tsx` | 设置行只有占位按钮“管理 / 登录 / 添加 MCP 服务器”（L1594–1608） | `.dlg.wide` |
| C23 | 通知 UI、远程访问的两步确认、文件树 toast | `useDesktopNotifications.ts`、`RemoteAccessTab.tsx:253-340`、`FileTree.tsx:38-53` | — | `.snackbar`、`.set-row` |
| C24 | 空态、加载态、错误态（工作区、转录、看板、Git） | `WorkspaceStateView.tsx:13-61`、`WorkspaceErrorBoundary.tsx`、`ErrorBanner.tsx` | `空态`、`暂无` 0；只有 `.tm-empty` 与 `.orbit-detail.empty` 两个空态 | 各表面内 |
| C25 | 安全区（刘海、Home 条） | `src/index.css:60-63,160-184` | `safe-area-inset` 0 | compact 的顶栏与 dock |
| C26 | 插件页签（`plugin:*`）的通用容器 | `PluginTabContent.tsx:47` | 只有“Stats”一个虚线插件节点（L1912） | L1 的 `.tool-node.dashed` 泛化 |
| C27 | Project Stats 的数据源：第三方插件，只有 `dist/` | `bundled-plugins/project-stats` | SSOT 画了确定的样式（D21） | 见 `DEC-10` |
| C28 | 新建项目向导 | `ProjectCreationWizard.tsx:135` | FAB 动作只是一句提示，指向“真实向导见 project-creation-wizard 模块”（L2314） | `.dlg` |
| C29 | 新项目的星座落位 | — | 3 个演示星座的矩形是写死的（L1894、L1898、L1903） | 见 `DEC-05` |
| C30 | 会话重命名的输入界面（CP3 登记；**用户已裁定补稿**，2026-11-29） | `useSidebarController.ts` 的 `renameSessionPure`（第 3 期任务 5 抽出）已被节点菜单「重命名」调用到回调，但输入界面设计稿没画 | 节点菜单五项里「重命名」点击后无反应（`L1935-1963` 的 bindNode 也只派发动作） | 补稿件：CP3 批准起草（第 4 期墙钟内起草、随 CP4 呈确认；确认前动作保持回调占位） |

**X — 移除**（SSOT 明确废除；删除前逐条经用户确认，见 §5.3）

| 编号 | 被废除的东西 | SSOT 依据 | 能力去向 |
|---|---|---|---|
| X01 | 侧栏的四种列表模式 | “无侧栏列表主导航”（L1776） | C18 |
| X02 | 顶部 `PillBar` 页签条 | “全程无水平 tab 条”（L1776） | N01 |
| X03 | 暗色主题与跟随系统 | “仅浅色”（L16、L1799）+ 用户规定 | 无 |
| X04 | Encode Sans / Merriweather 与 Google Fonts 外链 | 字体栈（L39–40） | 无 |
| X05 | QuickSettings 抽屉里的暗色开关 | 主题入口在 设置 → 外观（L1618）与 ⌘K（L2797） | 其余开关见 C17 |
| X06 | Esc 全局中止会话 | SSOT 的 Esc 链（L2861–2877）：指示器显示时 Esc 才是“停止”，否则逐层退出 | 指示器的停止按钮 |
| X07 | 命令面板的 cmdk 模糊搜索交互 | SSOT 是子串过滤 + 回车直达（L2829–2845） | 能力保留，交互按 SSOT |
| X08 | 视口缩放锁定 | SSOT 的视口 meta 只有 `width=device-width, initial-scale=1`（L5） | `DEC-12` |

---

## 2. “所见即所得”的 7 条判据

“看起来一样”没法验收。下面 7 条把“极度尊重设计稿”翻译成可执行的检查，每条对应 §3 管线里的一个门禁。

| 判据 | 定义 | 怎么量 | 通过线 |
|---|---|---|---|
| **W1 结构一致** | 固定装置态下，App 与 SSOT 的 DOM 骨架逐元素相等：标签、id、class 集合、`data-*`、自有文本、内联样式（CSSOM 归一化后） | 对账测试（任务 1.6） | 0 处未登记差异 |
| **W2 样式一致** | 每个对应元素在一张精选属性表（约 120 个高信号属性）、SSOT 用到的自定义属性、`::before/::after` 的内容与盒属性上相等；有差异时再拉该元素的全量属性定位 | 同上 | 0 处未登记差异（CI 里排除依赖字体度量的布局属性，见 §3.4） |
| **W3 像素一致** | 同一个浏览器里，SSOT 的 `#canvas` 内容区截图与 App 视口截图相等 | 定格后逐像素比较（`sharp` 解码）：整幅状态比整个内容区；组件状态隔离截图后只比该组件自己画的像素 | 差异像素 ≤ 0.1%，目标 0（比对根周围尚未移植的内容影响比较时，在 `states.ts` 里用 `w3Blocked` 写明原因并挂起该档位，W1 / W2 照判） |
| **W4 动效一致** | 动效元素的 `transition-*` / `animation-*` 计算值相等（W2 已覆盖）；JS 驱动的动画函数同输入同输出；层级缩放在 5 个定格帧上像素一致 | 黄金值取自设计稿的源码或页面，但**必须在同一个 JS 引擎里比**（`V-26`）；过渡用 `document.getAnimations()` 定格 | 全部相等 |
| **W5 几何健康** | 无横向溢出；卡片矩形不相交；compact 触控目标 ≥44×44；文本不出容器 | 运行时几何审计（任务 1.7），固定装置态与 SSOT **对账**，真实数据与压力装置态**归零** | 见左 |
| **W6 设计审计** | design skill 的 `audit.mjs` 对 App 页面无 must-fix | `audit.mjs <url> 1280,760,394` | must-fix = 0 |
| **W7 功能不丢失** | 功能对账表（§1.7）每一行都有归宿并有可达性测试；既有测试迁移或等价替换后全绿；lint、typecheck、服务端测试全绿 | 可达性测试 + 既有门禁 | 全绿 |

三点说明：

- **W1 + W2 是 W3 的充分条件。** DOM 相同、计算样式相同、字体相同，像素必然相同。把 W3 单列出来是因为它会抓住前两条够不到的东西：伪元素绘制、层叠与裁剪、行内空白文本节点造成的排版差异。三条互为交叉验证。
- **W5 是上一轮 412 的教训。** `audit.mjs` 只看文本碰撞、对比度、字号，对卡片矩形重叠和下钻视图是盲区——X1-refine 在 1440 / 390 两档都报 must-fix = 0，而 412 下实际有 7 处重叠、设置内容列只有 126px。所以几何必须单独量，而且要在每一期、三档同权地量。
- **固定装置态与真实数据态分开判。** 固定装置态（用 SSOT 的演示数据）要求与 SSOT **一致**，包括 SSOT 自身的 2 对节点相切（`V-02`）；真实数据与压力装置态没有 SSOT 对照，要求**归零**。

---

## 3. 对账管线

### 3.1 四条原则

1. **基准不落盘。** 仓库里不存任何基准截图或基准 JSON。每次运行时现场打开 SSOT，把它摆到目标状态，当场采样。设计稿改了，基准自动跟着改，不可能漂移，也不会给仓库增加二进制体积。这也绕开了字体问题（`V-03`）：SSOT 和 App 在同一台机器、同一个浏览器里渲染，比对结论与平台无关。
2. **移植，不翻译。** CSS 按行区间原样切片，DOM 按 SSOT 的标签、id、class 复刻，JS 逐函数移植。每多一次“改写成 Tailwind / 换个类名 / 顺手清理”，就多一次偏离的机会。
3. **生成物不可手改。** 从 SSOT 生成的东西（切片、sprite、演示数据）只能由脚本重生成。CI 用 `--check` 验证磁盘上的生成物与现场重算一致（§3.7）。要改样式，改 SSOT。
4. **偏差必须登记。** 任何一处“App 与 SSOT 不同”必须在偏差登记表里有一行：编号、位置、SSOT 是什么、App 是什么、为什么、谁批准。对账测试的豁免清单只能引用登记表里的编号。

### 3.2 切片表

`scripts/design/extract.mjs` 按下表把 SSOT 切成 `src/m3x/generated/` 下的文件。**行的先后顺序就是级联顺序**。

| 切片 | SSOT 行号 | 内容 | 处理 |
|---|---|---|---|
| `s01-tokens-base.css` | L18–71、L73–97 | 四主题令牌、accent 队列、形状 / 动效 / 投影 / 字体变量、reset、`.theming`、focus ring、滚动条、字阶、`.ic`、`.kbd`、`#app`、`@keyframes spin` | 原样；**剔除 L72**（`body` 规则里混着稿架底色） |
| `s02-canvas-l2.css` | L121–203 | L2 顶栏、星尘、trail、星座、节点、FAB；`@keyframes twinkle / settle / drift / breathe / pulse / fmin` | 原样 |
| `s03-orbit.css` | L204–231 | Medium 轨道视图 | 原样 |
| `s04-preview-ring.css` | L232–242 | Expanded 预览环 | 原样 |
| `s05-levels.css` | L245–283 | 层级可见性、L1、L0 壳；`@keyframes panein` | 原样 |
| `s06-chat.css` | L284–463 | Chat、按钮、菜单；`@keyframes blink / waveline / popin / shimmer / sdot / menuin` | 原样 |
| `s07-terminal.css` | L464–497 | Terminal v2 | 原样 |
| `s08-files.css` | L498–527 | Files | 原样 |
| `s09-git.css` | L528–571 | Git 四视图 | 原样 |
| `s10-board.css` | L572–596 | GitHub 看板 | 原样 |
| `s11-stats.css` | L597–611 | Project Stats | 原样 |
| `s12-compact-dock.css` | L612–621 | Compact dock + FAB Menu | 原样 |
| `s13-bubbles.css` | L622–641 | Bubbles；`@keyframes bpop` | 原样 |
| `s14-search.css` | L642–655 | ⌘K；`@keyframes svin` | 原样 |
| `s15-dialogs.css` | L656–719 | 对话框与表单件；`@keyframes dlgin` | 原样 |
| `s16-login.css` | L720–736 | 登录屏 | 原样 |
| `s17-snackbar.css` | L737–741 | snackbar；`@keyframes snackin` | 原样 |
| （不移植） | L742–754 | 说明面板样式 | 排除（H3） |
| `s18-reduced-motion.css` | L755–756 | reduced-motion | 原样 |
| `s19-narrow-media.css` | L758 | ≤480px 媒体查询 | **规则级过滤**：只留 `.cv-top`、`#world`、`#orbit`、`#l1Body`（H4） |
| `s20-compact-v1.css` | L759–774 | 一轮 compact 规则 | 原样（D30） |
| `s21-x1r412.css` | L777–998（`<style id="x1r412">` 与 `</style>` 之间） | 412 专项层；`@keyframes breatheRing` | 原样 |
| （不移植） | L98–120 | 稿架 chrome、舞台、设备画框 | 排除（H1、H2） |

19 个 `@keyframes` 全部落在切片区间内。`generated/index.css` 按上表顺序 `@import` 各切片，最后接手写覆盖层。

区间不能跨越 `<style>` 标签行：把标签行切进 CSS 文件，解析器会把它和下一条真实规则拼成一个畸形选择器，那条规则就悄悄失效。写这份计划时两处区间（s04、s21）都犯了这个错，是空跑无损校验抓出来的（`V-18`）；任务 1.2 的 `slices.spec.ts` 把这道校验固化下来。

**手写 CSS 是一个封闭集合**，只有两个文件，每条规则都要注明它替代的是 SSOT 的哪一行：

- `src/m3x/styles/o01-root.css`（替身 H2）：

```css
/* 替身 H2。逐属性来源：
   L72 去掉稿架底色 #1d1a17，其余原样 */
body{font-family:var(--font-ui);background:var(--bg);color:var(--on-surface);display:flex;flex-direction:column;height:100dvh;overflow:hidden;-webkit-font-smoothing:antialiased}
/* L118 去掉 --cw 宽度上限、--frame-r 圆角、投影、宽度过渡；产品根占满视口 */
#canvas{position:relative;flex:1;min-height:0;overflow:hidden;background:var(--surface);color:var(--on-surface)}
```

- `src/m3x/styles/o02-safe-area.css`：C25 回填并确认后才写内容，在此之前是空文件。

### 3.3 新入口与固定装置

施工期间新旧并存，靠**两个 HTML 入口**把两套 CSS 世界彻底隔开（不是同一个页面里的开关——SSOT 的 `*{margin:0;padding:0}`、`.btn`、`.menu` 这类全局规则会和 Tailwind preflight 互相污染）：

| 入口 | 内容 | 存在期 |
|---|---|---|
| `index.html` → `src/main.tsx` | 现有应用，原封不动 | 全程，直到第 10 期被替换 |
| `m3x.html` → `src/m3x/main.tsx` | 新壳 | 第 1 期加入；第 10 期与 `index.html` 互换 |

开发时 `http://127.0.0.1:<VITE_PORT>/` 是旧界面，`/m3x.html` 是新界面，两者连同一个隔离后端、同一份数据，可随时并排对照功能。生产构建里 `m3x.html` 由 `express.static(dist)` 直接作为静态文件提供（`server/index.ts:200`）。

固定装置是 `m3x.html` 里一条只在开发态存在的路由：

```
/m3x.html?__design=1&state=<状态ID>&size=<档位>&theme=<主题>
```

它把**纯展示组件**配上**生成的演示数据**渲染出来，不发任何网络请求。为此定一条结构规则：

> **每个表面 = 纯展示组件（输入视图模型）+ 纯映射函数（线上数据 → 视图模型）+ 容器（接现有 hooks）。**

对账测试只渲染纯展示组件。映射函数用同一份演示数据写单测。这样证据链是闭合的：线上数据 →（映射函数，有单测）→ 视图模型 →（展示组件，有对账）→ DOM。

### 3.4 对账协议

每个状态、每档、每主题各跑一次，两侧用完全相同的步骤：

1. **SSOT 侧**：固定种子覆盖 `Math.random` → 打开 SSOT 文件，视口取 §3.5 的档位视口 → 读出 `#canvas` 内容区尺寸 → 调状态驱动函数（§1.2）摆到目标状态 → 把 `#canvas` 圆角置 0（稿架属性）。
2. **App 侧**：同一个固定种子 → 把视口直接设成刚才读出的内容区尺寸 → 打开固定装置 URL → 同样摆到目标状态。
3. **两侧一起定格**。与 design skill `audit.mjs` 的 `settle()`（L223–227）是同一手法——跑完一次性动画、把循环动画停在 0、清掉定时器与 rAF 循环：

```ts
// tests/design-parity/freeze.ts
export async function freeze(): Promise<void> {
  // window.setTimeout：显式取浏览器版（返回 number），避免 DOM 与 Node 类型并存时解析成 Node 的 Timeout
  for (let i = window.setTimeout(() => {}, 0); i > 0; i--) clearTimeout(i);
  for (let i = requestAnimationFrame(() => {}); i > 0; i--) cancelAnimationFrame(i);
  for (const a of document.getAnimations()) {
    try {
      if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      else { a.pause(); a.currentTime = 0; }
    } catch {}
  }
  // 终结瞬态：setTheme() 给 body 加的 .theming 过渡类本该在 420ms 后由定时器移除，
  // 而上面刚清掉了所有定时器——不手动摘掉，设计稿一侧就会被定格在过渡态里（V-23）。
  document.body.classList.remove('theming');
  // 归一化装饰性随机参数（H7）：节点的微漂、星尘的位置与闪烁节奏，两侧拉平，不参与比对
  document.querySelectorAll<HTMLElement>('#world .node').forEach((el, i) => {
    el.style.animationDuration = '9s';
    el.style.animationDelay = -i + 's';
  });
  document.querySelectorAll<HTMLElement>('#l2 .star').forEach((el, i) => {
    el.style.left = (i * 37) % 100 + '%';
    el.style.top = (i * 53) % 100 + '%';
    el.style.animationDelay = '0s';
    el.style.animationDuration = '6s';
  });
  await document.fonts.ready;
}
```

4. **W1**：两侧各自把根节点下所有元素拍成骨架数组，逐项比较：

```ts
// tests/design-parity/skeleton.ts
export function skeleton(root: string): string[] {
  return [...document.querySelector(root)!.querySelectorAll<HTMLElement | SVGElement>('*')].map((el) => {
    const isSvg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    const style = Array.from(el.style).sort().map((p) => p + ':' + el.style.getPropertyValue(p)).join(';');
    const own = [...el.childNodes].filter((n) => n.nodeType === 3)
      .map((n) => n.nodeValue!.replace(/\s+/g, ' ')).join('').trim();
    const data = [...el.attributes].filter((a) => a.name.startsWith('data-'))
      .map((a) => a.name + '=' + a.value).sort().join(' ');
    return [(isSvg ? 'svg:' : '') + el.tagName.toLowerCase(), el.id,
            [...el.classList].sort().join(' '), data, own, style].join('|');
  });
}
```

5. **W2**：骨架相等后，按相同下标配对元素，给每个元素算一条样式指纹：一张**顺序固定的精选属性表**（约 120 个高信号属性），加上 SSOT 用到的自定义属性，加上 `::before` / `::after` 的内容与盒属性。指纹两两相等。

   不要写成“遍历全部计算属性”。写这份计划时实测过这个写法，有两个坑（`V-15`）：一是慢，1924 个元素要 8–36 秒，精选表只要约 1 秒；二是 `Array.from(getComputedStyle(el))` 会把自定义属性也枚举出来，而**枚举顺序在两次加载之间不稳定**（`--surf-low` 与 `--surface` 会换位），值一样、顺序不同，拼出来的指纹就让 1924 个元素全部假阳性。指纹不等时，再对该元素做一次**排序后的**全量属性比对，把差异属性列出来。

   CI 的字体与 macOS 不同，所以 CI 里跳过一张具名清单 `LAYOUT_METRIC_PROPS`（`width`、`height`、`top`、`right`、`bottom`、`left`、`line-height`、`transform-origin`）；本机一张不跳。
6. **W3**：两侧截图，`sharp` 解码成原始像素，统计任一通道差值大于 8 的像素占比。
7. **W5**：两侧各跑一次几何审计函数，结果必须相等（§3.6）。
8. **自检**：基准自己必须是确定的。同一状态把 SSOT 加载两次，按同样协议比，骨架、指纹、像素三项必须全等（`V-14`）。这是 `selfcheck.spec.ts`，改过定格协议或指纹算法都要先过它。

两条 Playwright 的硬约束，注入页面的函数都要遵守（`V-16`）：函数必须**自包含**，不能引用模块作用域里的常量；参数只能有**一个**，多个值包成对象传。

第一次真实对账（任务 1.6，`V-23`）又给协议补了三条，都已写进 harness：

- **定格要终结瞬态。** `setTheme()` 给 body 加的 `.theming` 过渡类靠一个 420ms 的定时器移除，而定格会清掉所有定时器——不手动摘掉它，设计稿一侧就被冻在过渡态里，全部元素的 `transition-*` 都对不上。
- **W3 截到比对根为止。** 部分状态（`root` 不是整个 `#canvas`）如果比整幅画布，设计稿那张里的星座、节点、星尘全算成差异。裁到根的矩形后，顶栏在 expanded 下的差异从 48.6% 降到 0.021%。
- **只看某个组件的状态，截图要隔离。** 把根以外的元素设为不可见、祖先的背景设为透明，用透明底截图，只比较两侧实际画了东西的像素；裁剪区取根及其全部可见后代的并集矩形（绝对定位的菜单不在根的布局盒里），再收进画布内容框。不隔离的话，圆角之外、阴影落处透出来的都是背后的内容，永远对不上（`V-28`）。
- **比对根背后尚未移植的内容，用 `w3Blocked` 明确挂起。** 顶栏是透明的：expanded / medium 下透进来的是几颗星点（0.02%–0.05%，在门槛内）；compact 下底部 4 行被星座图鉴的顶边占据（6.7%）。这种情况不放宽门槛、不裁行，而是在 `states.ts` 里对该档位写明原因，W3 挂起并打印实测值，W1 / W2 照判，等背后的内容移植后解除。

### 3.5 状态矩阵

规则：**SSOT 能摆出来的每一个状态都必须在矩阵里**，因为基准是现场生成的，多一个状态的边际成本很低。矩阵是代码（`tests/design-parity/states.ts`），下表是它的首批内容。

```ts
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';
import type { M3xTheme } from '../../src/m3x/theme';

export type Theme = M3xTheme;                      // 与 App 共用同一个类型（src/m3x/theme.ts）

export type ParityState = {
  id: string;
  sizes: ReadonlyArray<Size>;
  designSetup?: string;                    // 只在 SSOT 页面执行：调用它的状态驱动函数
  fixture?: Record<string, string>;        // 固定装置的初始参数
  interact?: string;                       // 两侧执行的同一串 DOM 操作
  root?: string;                           // 只比对的子树，缺省 '#canvas'
  exempt?: ReadonlyArray<string>;          // 偏差登记编号
  // W3（像素）在指定档位上明确挂起，并写明原因：只允许用于“比对根背后尚未移植的内容”
  // （顶栏是透明的，背后还没画的东西会透进裁剪区）。W1 / W2 在这些档位上照常判。
  w3Blocked?: Partial<Record<Size, string>>;
};

export const STATES: ParityState[] = [
  {
    id: 'l2.topbar', sizes: ['expanded', 'medium', 'compact'], root: '#l2 .cv-top',
    // 顶栏裁剪区的底部 4 行（y=56–59）被 412 专项层的星座图鉴顶边占据（--surf-low 底色）；
    // 图鉴随世界渲染移植（任务 3.2）与轨道条（任务 8.1）到位后解除挂起。
    w3Blocked: { compact: '顶栏背后是尚未移植的星座图鉴 / 轨道条（任务 3.2、8.1）' },
  },
  {
    // 模型 chip + 展开的模型 / 推理力度菜单（SSOT L1311–1322）。
    // 设计稿没有给 #modelChip 绑打开菜单的脚本，所以"展开"由两侧执行的同一段 interact 直接加 .open 来呈现——
    // .menu.open 的样式是设计稿自己定义的。
    id: 'l0.chat.menu-model', sizes: ['expanded', 'medium', 'compact'], root: '.comp-tools .anchor:has(#modelChip)',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#modelMenu').classList.add('open'); document.querySelector('#modelChip').setAttribute('aria-expanded', 'true');",
    w3Blocked: {
      // 固定装置的工具条里目前只有这一个 chip，它落在行首（设计稿里它前面还有斜杠 / 附件 / Token / 权限四个 chip，靠右）；
      // medium 档下向上展开的 240px 菜单因此伸出屏幕左缘，两侧裁剪区宽度不同。整条工具条随第 5 期的 composer 进来后解除。
      medium: '工具条的其余 chip 尚未移植（任务 5.7），模型 chip 落在行首，菜单伸出屏幕左缘',
    },
  },
  {
    // 删除确认对话框（SSOT L1671–1678）。只比 .dlg：遮罩是半透明的，它背后是尚未移植的画布内容。
    id: 'ov.confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgConfirm .dlg',
    designSetup: "openDlg('#dlgConfirm');",
  },
];
```

| 组 | 状态 | 档位 |
|---|---|---|
| 档位视口 | expanded 1308×900（内容区 1280×818）、medium 788×900（760×770）、compact 520×915（394×725） | `V-02` |
| L2 | `l2.world`、`l2.node-menu`、`l2.fab-menu` | 三档 |
| L2 | `l2.preview-ring` | expanded |
| L2 | `l2.orbit-detail` | medium |
| L2 | `l2.rail-scrolled` | compact |
| L1 | `l1.project` | 三档 |
| L0 Chat | `l0.chat`、`.hover-actions`、`.copied`、`.tool-open`、`.perm`、`.queue`、`.steer`、`.thinking`、`.attach`、`.menu-slash`、`.menu-model`、`.menu-perm`、`.menu-sched`、`.rich-more` | 三档 |
| L0 工具 | `l0.term`、`.term.search`、`.term.reopen`、`.term.empty`、`l0.files`、`l0.git.changes`、`.git.history`、`.git.branches`、`.git.worktrees`、`.git.commit`、`l0.board`、`.board.loading`、`l0.stats` | 三档 |
| 覆盖层 | `ov.settings.agents / appearance / git / api / notifications / remoteAccess / security / about`、`ov.confirm`、`ov.worktree`、`ov.issue`、`ov.cost`、`ov.palette`、`ov.login`、`ov.snackbar` | 三档 |
| Bubbles | `bubble.mode` | compact |

主题维度不省：**全部状态 × 四主题**。按适用档位算约 280 次采样。实测（`V-30`）每个用例平均 14 秒、4 个 worker 并行，63 个用例 3.7 分钟；照此外推全量约 16 分钟。初稿估的 2 分钟是按“单侧 2 秒、两侧串行”算的，漏掉了每个用例都要新开浏览器上下文、重新打开设计稿并等待它稳定这一截。后续若嫌慢，优化方向是按（状态、档位、主题）复用已打开的设计稿页面。

### 3.6 运行时几何审计

`tests/design-geometry/audit.ts`（任务 1.7）导出一个不引用模块作用域的纯函数，Playwright 把它的源码注入页面执行。输入 `{ root, compact, cards }`，输出四类发现：

| 发现 | 判定 |
|---|---|
| 卡片重叠 | 表面卡片选择器（`.node`、`.big-node`、`.toolcard`、`.msg-user`、`.msg-ai`、`.gh-card`、`.chg`、`.stat-card`、`.bubble` 等）两两矩形相交面积 > 4px² |
| 横向溢出 | 任意元素 `scrollWidth - clientWidth > 1` 且自身不是滚动容器 |
| 小字 | 可见文本元素计算字号 < 12px |
| 小触控目标 | compact 档下可聚焦元素尺寸 < 44×44 |

固定装置态：两侧输出必须相等（SSOT 自身的 2 对相切两侧都有）。压力装置态：四类发现全部为 0。

### 3.7 漂移防护与 CI

- `npm run design:check`：重跑提取并与磁盘比对，任何不一致即失败；同时校验 SSOT 的 sha256 与 `extract.mjs` 里钉住的值一致——SSOT 改了而没走修订协议（§5.2），这一步就会拦下。
- CI 新增 `design-parity` 作业（ubuntu，`npx playwright install --with-deps chromium`）：W1、W2、W3、W5 全量。两侧同机渲染，结论与平台无关。
- CI 现有 `gate` 作业补上 `npm run test:client`：客户端 122 个测试文件是这次重构的回归安全网，而它们现在不进 CI（`ci.yml:20-23`）。

本机（macOS，系统 Chrome）跑同一套命令，看到的就是用户屏幕上的字体与渲染（`V-03`）。

### 3.8 偏差登记表

`design-proposals/m3x/X1-412-DEVIATIONS.md`，一行一条：

```markdown
| 编号 | 表面 | SSOT | App | 原因 | 类别 | 批准 |
|------|------|------|-----|------|------|------|
| DEV-001 | 产品根 | `#canvas` 有 16px 圆角与投影（L118） | 直角、无投影 | H2：设备画框属稿架 | 稿架替身 | CP1（2026-11-28 批准计划） |
| DEV-012 | L0 顶栏 | “Bubble 演示”按钮（L1168） | 文案改为产品动作“缩为气泡”；位置与样式不变 | “演示”二字不是产品文案（`DEC-09`） | SSOT 修订（文案待回写 SSOT） | CP1 |

## 待用户决定

| 编号 | 表面 | SSOT | App（当前） | 问题 | 建议 | 批准 |
|------|------|------|------|------|------|------|
| PROP-001 | 模型菜单 · expanded / medium | …被 `.comp-tools{overflow-x:auto}` 裁掉，可见性取样 0 / 140 | 同样不可见 | 用户永远看不到这个菜单 | 让菜单不被裁剪 | 待用户决定 |
```

“批准”一栏里带“待”字的条目被读成未批准。完整内容见仓库里的 `design-proposals/m3x/X1-412-DEVIATIONS.md`。

表分两节。**已批准**一节的编号可以用于豁免；**待用户决定**一节的条目不能——在用户批准之前，App 忠实复现设计稿的现状，包括已知的缺陷。类别只有三种：**稿架替身**（H 表里的东西）、**平台必需**（安全区、视口 meta 等产品运行环境要求而 SSOT 没画的）、**SSOT 修订**（SSOT 改了或待回写、App 随之不同）。对账测试里的豁免只能引用已批准的编号，由 `tests/design-parity/deviations.ts` 在 `parity.spec.ts` 加载时强制；没有编号的差异就是失败。

---

## 4. 目标架构

### 4.1 目录结构

```
src/m3x/
  main.tsx                 # 新入口：复用现有 Provider 链 + 路由 + 样式导入
  App.tsx                  # 路由表（§4.3）
  generated/               # ← scripts/design/extract.mjs 生成，禁止手改
    index.css  s01…s21.css  sprite.inner.html  demo-data.json  manifest.json
  styles/
    o01-root.css  o02-safe-area.css          # 手写 CSS 的封闭集合（§3.2）
  viewmodels.ts            # 视图模型类型，字段与 SSOT 数据模型一一对应
  motion/                  # JS 动效的逐函数移植
    spring.ts  morph.ts  previewRing.ts  seededRandom.ts
  shell/                   # N01–N06
    CanvasRoot.tsx  World.tsx  Constellation.tsx  Node.tsx  ZoomTrail.tsx
    ProjectLayer.tsx  ImmersiveLayer.tsx  OrbitView.tsx  PreviewRing.tsx
    Dock.tsx  FabMenu.tsx  Bubbles/  SearchView.tsx  ConstRail.tsx
  chat/                    # R01–R05
  tools/                   # R06–R09
  settings/                # R10
  overlays/                # 对话框、snackbar、登录
  ui/                      # D14：按钮、菜单、chip、图标
  fixture/                 # 固定装置路由与数据装配
scripts/design/
  extract.mjs  ssot-pin.json
tests/
  design-parity/  design-geometry/  reachability/
```

现有代码的去留（第 10 期执行）：

| 类别 | 处置 |
|---|---|
| 行为层：hooks、状态、api、utils、types、i18n | 原地保留，新壳直接 import |
| 纯逻辑子模块：`splitStreamingMarkdown`、diff 计算、`toolConfigs`、权限规则 | 原地保留 |
| 旧展示组件：`src/modules/**` 的 tsx、`src/shared/ui/*` | 被 `src/m3x/**` 逐个取代后删除；其测试随之删除或改写 |
| `src/index.css`、`tailwind.config.js`、`postcss.config.js`、Tailwind 依赖 | 旧入口删除时一并删除 |
| `src/modules/sidebar/**` | 删除（X01），能力按 C18 迁移 |
| `bundled-plugins/project-stats` | 服务端保留；客户端按 `DEC-10` |

### 4.2 DOM 契约

App 的 DOM 就是 SSOT 的 DOM：

- 根：`<div id="canvas" data-size data-level>` 之下是 `#l2`、`#l1`、`#l0`、`#bubbleLayer`、`#dock`、`#searchview`、5 个 `.dialog-layer`、`#scrLogin`、`#snackbar`。**ID 与 class 名不改**——CSS 是原样的，选择器靠它们命中。
- 动态内容的 DOM 以 SSOT **自己的 JS 模板**为准：`nodeHTML()`（L1919）、`renderWorld()`（L1976）、`renderL1()`（L2175）、`orbitDetail()`（L2128）、`ghCard()`（L2687）、`tmRender()`（L2589）。
- 静态内容的 DOM 以 SSOT 的 HTML（L1078–1739）为准，JSX 逐元素复刻。
- SVG sprite 以**原始字符串**挂载（`?raw` 导入 + `dangerouslySetInnerHTML`），零转换。
- `data-full-bleed` 这类给 `audit.mjs` 用的标注属性照留。
- JSX 要复现 SSOT 静态 HTML 里参与行内排版的空白文本节点——W3 会指出哪里需要。
- 焦点陷阱、滚动锁复用 `src/shared/ui/Dialog.tsx:125-157` 的做法，但渲染出来的 DOM 必须等于 SSOT 的 `.dialog-layer > .dlg-scrim + .dlg`；SSOT 的 `role`、`aria-modal`、`aria-label` 原样带过来。

### 4.3 状态模型与 URL

SSOT 的导航状态是 `state = { lv, proj, node, pane }`（L1915），加上 `#canvas` 上的 `data-size`、`data-level`、`data-bubble`、`data-files`。映射到 URL（`DEC-04`）：

| SSOT 状态 | URL | 对应的 SSOT 动作 |
|---|---|---|
| L2 画布 | `/` | `toCanvas()` |
| L1 项目星座 | `/project/:projectId` | `openProject(p, originEl)` |
| L0 会话 | `/session/:sessionId`（现有路由，保留） | `openNode(n, p, instant)` |
| L0 工具 | `/project/:projectId/:tool`，`tool ∈ terminal \| files \| git \| board \| stats` | `openTool(tid, p)` |
| 设置 | 任意 URL + `?settings=<section>`（现有深链，保留） | `openSettings()` |

- 直接打开 L0 URL（刷新、通知点击、外链）走 `instant = true`，不播入场动画。SSOT 自己就有这条路径（L2206 的 `instant` 参数、L2160–2161）。
- 浏览器后退等同于点上一层的 trail：L0 → L1 → L2，播放退场动画。前进是重新进入（instant）。
- `data-bubble`（气泡模式）不入 URL，是会话期内的瞬时状态。
- `data-size` 由 MQS 三档决定（L2785），与 URL 无关。

### 4.4 节点 = 会话：数据绑定

SSOT 的节点字段（L1895）与 `ProjectSession`（`src/shared/types.ts:188-204`）的对应：

| 节点字段 | 来源 | 性质 |
|---|---|---|
| `id` | `ProjectSession.id` | 直接 |
| `t` 标题 | `title`，空则 `name`，再空则 `summary` | 直接 |
| `prov` | `provider ?? __provider`；图标按 SSOT 规则 `PROV_IC[p] \|\| 'i-chat'`（L1891–1892） | 直接。SSOT 只给了 claude、zcode 两个图标，其余 Provider 走它自己定义的回退 |
| `msgs` | `messageCount` | 直接 |
| `sub` | `summary` | 直接 |
| `st` | `run` ⇔ 该会话正在处理；`attn` ⇔ 在 `attentionSessionIds` 里；否则 `idle` | 映射规则，单测 |
| `unread` | 新增的客户端计数：上次离开后新增的 AI 消息数 | 派生状态（N12） |
| `a` accent | 新增的持久化字段。新建会话按 SSOT 规则 `a = (项目会话数) % 6`（L2296） | 派生（`DEC-06`） |
| `nx`、`ny` | 新增的持久化字段。新建会话按 SSOT 规则 `nx = 12 + (n × 9) % 60`、`ny = 18 + (n × 13) % 58`（L2296）；拖动后保存 | 派生（`DEC-05`） |

星座的 `x / y / w / h / a`：已有项目没有这份数据，新项目的落位 SSOT 没定义（C29）。

### 4.5 动效移植

| SSOT | 行号 | 去向 | 验证 |
|---|---|---|---|
| `springLinear` 与三组常量 | L1834–1851 | `motion/spring.ts`，逐字符移植 | 单测：与在 SSOT 页面里调用同一函数得到的字符串逐字节相等 |
| `shapePts`、`SH`、`SEQ`、`morphPath`、`morphFrame`、`morphMount` | L1853–1878 | `motion/morph.ts` | 单测：黄金路径值取自 SSOT 页面 |
| 预览环跟随 `prShowFor / prLoop / prMove / prHide` | L2060–2095 | `motion/previewRing.ts` | 定格帧对账 |
| 星尘与微漂的随机数 | L1991、L2886 | `motion/seededRandom.ts`：按节点 id 播种（H7） | 固定装置里两侧都归一化，不参与比对 |
| 19 个 `@keyframes` 与全部 transition | 切片内 | 原样 CSS | W2 |
| reduced-motion | L756、L1883 | CSS 原样 + `RM` 标志 | 任务 8.8 |

### 4.6 i18n

zh-CN 文案逐字取自 SSOT；W1 的骨架比较连“文本是否逐字一致”也管了。en 文案是派生物：新增的键在 `src/modules/i18n/locales/{en,zh-CN}/` 里成对出现，现有的 `translationCoverage.test.ts` 会检查覆盖率。英文更长的压力由 W5 的压力装置态兜住（Review Focus 2）。顺手修掉 `<html lang>` 写死的问题（`index.html:2`）：语言切换时同步 `document.documentElement.lang`。

### 4.7 层叠阶梯

直接采用 SSOT 的 z-index，取代现在的 50 / 70 / 100 / 9998 / 9999 / 10000：

节点拖动 20 → 轨道条 22 → 顶栏 30 → FAB 35 → `#l1` 40 → `#l0` 50 → `#dock` 70 → `#bubbleLayer` 80 → `.menu` 90 → `.fabmenu` 95 → `#searchview` 120 → `.dialog-layer` 150 → `.snackbar` 200 → `#scrLogin` 210。

---

## 5. 决策记录

### 5.1 决策（都给了默认值，可以推翻）

| 编号 | 问题 | 默认决策 | 依据 |
|---|---|---|---|
| DEC-01 | 新旧并存的方式 | 两个 HTML 入口；同一页面里不混排 | §3.3；避免全局规则互相污染 |
| DEC-02 | 字体 | 原样使用 SSOT 字体栈，不打包字体；移除 Encode Sans / Merriweather | `V-03`；L39–40 |
| DEC-03 | 暗色主题 | 移除暗色与跟随系统；原有的 `dark` 偏好迁移为 `spring` | L16、L1799；用户规定 |
| DEC-04 | URL 模型 | §4.3 的表；保留 `/session/:sessionId` 与 `?settings=` | `App.tsx:119-122`；通知点击依赖会话路由 |
| DEC-05 | 新项目的星座落位 | 固定装置用 SSOT 写死的矩形。真实数据：有保存的矩形就用；没有则按 C29 补稿（CP2 已批准）落位——total ≤ 3 时用 SSOT 手摆的三个槽位（`3,10,52,64`、`59,6,38,44`、`58,58,39,34`）原值；total ≥ 4 时全部项目进等分网格：cols = ceil(√total)，rows = ceil(total/cols)，格间距 3%，rawW = (94−(cols−1)×3)/cols、rawH = (88−(rows−1)×3)/rows，x = 3 + col×(rawW+3)、y = 6 + row×(rawH+3)（先算后取整到两位），a = index%6（实现见 `src/m3x/viewmodels.ts` `placeProject`） | L1894–1905 只有 3 个写死的矩形 |
| DEC-06 | accent 序号 | 新建会话 `a = (项目会话数) % 6`；已有会话按创建顺序补齐 | L2296；演示数据是全局连续序号对 6 取余（L1895–1905） |
| DEC-07 | 档位断点 | 600 / 1024，取自 SSOT 的可执行代码 | L2785。`_kit.md` §3 写的是 M3 口径 600 / 840，与 SSOT 代码不一致，以 SSOT 为准并列入 §5.3 |
| DEC-08 | 大于 1280 的窗口 | 流式铺满，不做 1280 居中限宽 | `--cw` 是稿架的设备宽度模拟（H2） |
| DEC-09 | “Bubble 演示”按钮 | 位置与样式保留，文案改为产品动作“缩为气泡”；⌘K 与节点菜单提供同一动作 | L1168 是 `_kit.md` §3 要求的演示入口；L1930 节点菜单已有“拖出为气泡” |
| DEC-10 | Project Stats | 按 SSOT D21 做成第一方表面，数据取自插件的服务端接口；插件宿主保留给其它插件 | `bundled-plugins/project-stats` 只有 `dist/`、自带调色板，无法与 SSOT 对账 |
| DEC-11 | Esc 语义 | 按 SSOT 的 Esc 链 | L2861–2877；X06 |
| DEC-12 | 视口 meta | 采用 SSOT 的 `width=device-width, initial-scale=1`，加上产品运行环境需要的 `viewport-fit=cover, interactive-widget=resizes-content`；去掉缩放锁定 | L5；`index.html:7`；缩放锁定妨碍 200% 缩放（Review Focus 5） |
| DEC-13 | Git 操作的确认 | 保留现有确认行为（fetch 现状就是无确认），弹窗外观用 `#dlgConfirm` | SSOT 的 fetch / pull / push 只是演示桩（L1888），没有表达“无确认”；C20 |
| DEC-14 | 新代码的样式写法 | 不写 Tailwind 类；`.oxlintrc.json` 里的 tailwind 规则对新目录是空操作，第 10 期随 Tailwind 一起删 | 原则 2 |
| DEC-15 | 执行方式 | 第 0–2 期单线程原生执行；第 3–10 期子代理驱动（并行施工 + 独立评审） | §7.1：前三期在定义接口，后七期每个表面都有硬接口和客观门禁 |

### 5.2 SSOT 修订协议

设计稿是唯一事实源，所以它只能通过受控的方式变：

1. 提出修订：在 `X1-412-DEVIATIONS.md` 里登记一行（类别“已批准的 SSOT 修订”），写清改什么、为什么。
2. 用户批准。
3. 修改 SSOT（或新增补稿件），并在**同一个提交**里运行 `npm run design:extract -- --accept-ssot`，更新钉住的 sha256 与生成物。
4. 对账测试不需要改——基准是现场生成的。新出现的差异要么是 App 该跟着改，要么补一条偏差登记。
5. 任何绕过第 2 步的 SSOT 改动，都会在 `npm run design:check` 处失败。

### 5.3 需要用户拍板的事项

下面这些在计划里都有默认值，但它们是用户或设计团队的决定，请在批准计划时一并确认：

| # | 事项 | 默认值 | 出处 |
|---|---|---|---|
| 1 | X 表 8 项移除 | 全部移除 | §1.7 |
| 2 | 档位断点 600 / 1024 还是 600 / 840 | 600 / 1024 | `DEC-07` |
| 3 | C 表 29 项回填的归宿与优先级 | 按 §7 分三批回填；建议归宿见 §1.7 | C01–C29 |
| 4 | `.hint-chip` 操作提示是否保留在产品里 | 保留 | §1.4 |
| 5 | SSOT 自身在 1280×818 下有 2 对节点相切 | 原样复刻，不自行修正 | `V-02` |
| 6 | 非 claude / zcode 的 Provider 图标走 SSOT 的回退 `i-chat` | 原样 | §4.4 |
| 7 | Esc 不再全局中止会话 | 按 SSOT | X06 |
| 8 | 对账查出的两个设计稿缺陷：① expanded / medium 下模型菜单被工具条裁掉、不可见；② compact 下模型菜单左侧 16px 伸出屏幕 | **已修订（CP2，2026-11-28 批准）**：① `.comp-tools` 改 `overflow-x:visible`（L409）；② 412 层加 compact 菜单左对齐规则。两侧实测：expanded 可见性 0/140 → 140/140；compact 菜单左缘 −6 → 111（内容左缘 63）。第 ③ 项"点 chip 开合"追认时核实发现原判断有误——SSOT 的通用 anchor 绑定本就覆盖 `#modelChip`，无需改脚本，详见登记表 PROP-003 | `V-28` |

---

## 6. Worktree 与隔离

依据是 §1.6 的隔离表。关键点只有一个：机器注册表里有一个 rank 3 的桌面版 host 实例，它认领时会 SIGTERM 共用注册表的低 rank 实例，所以 worktree 的 dev 实例必须有自己的注册表文件、状态目录和两个端口。

```
仓库根： /Users/separationofconcerns/Documents/DevAnyWhereApp/devanywhere-ui
worktree：<仓库根>/.worktrees/m3x-x1-412      （.gitignore:140 已忽略 .worktrees/）
分支：   feat/m3x-x1-412-ui，自 main@fd609cd
```

隔离变量**不写成 worktree 里的 `.env`**，而是放在仓库之外的环境脚本里，启动前 `source`：

```bash
# ~/.devanywhere-wt-m3x/env.sh
export SERVER_PORT=3012
export VITE_PORT=5174
export DEVANYWHERE_HOME=/Users/separationofconcerns/.devanywhere-wt-m3x
export DEVANYWHERE_INSTANCE_REGISTRY=/Users/separationofconcerns/.devanywhere-wt-m3x/instance-registry.json
export VITE_CONTEXT_WINDOW=160000
export CONTEXT_WINDOW=160000
export HUSKY=0        # npm install 的 prepare 脚本会改共享的 git 配置 core.hooksPath，见任务 0.2
```

```bash
source ~/.devanywhere-wt-m3x/env.sh && npm run dev
```

为什么不能用 `.env`（`V-20`）：服务端启动时无条件加载仓库根目录的 `.env`（`server/load-env.ts:23-33`），而 `server/shared/tests/config-home.test.ts` 与 `env-contract-bootstrap.test.ts` 会启动真实的子进程——它们靠“删除环境变量 + 临时 HOME”隔离，防不住仓库里的 `.env`。把隔离变量写进 worktree 的 `.env`，会让 3 个服务端测试假失败：默认路径被改；测试子进程读到了隔离注册表里正在运行的 dev 实例，以码 3 退出。导出的 shell 变量没有这个问题，测试会从子进程环境里把这些变量删掉。`load-env.ts:32` 只在变量未设置时才读 `.env`，Vite 同样认导出的变量，所以对 dev 实例两种方式等价。

前四个变量缺一不可：没有 `DEVANYWHERE_INSTANCE_REGISTRY` 会 defer 退出；没有 `DEVANYWHERE_HOME` 会共用 `auth.db`；两个端口不隔离会撞车。

两条边界要事先知道：

- **Provider 家目录是共享的。** 隔离后端照样读得到 `~/.claude` 等目录下的真实会话；从 worktree 实例发起真实对话，也会在真实 Provider 目录里留下会话。所以自动化测试一律用固定装置和模拟数据，不在 worktree 实例上跑真实的 agent 回合；需要真实回合的冒烟按任务 10.5 的清单手动做，并且只针对 worktree 自己这个目录。
- **3001 端口上有别的进程在监听**（`V-08`），不要用默认端口。

---

## 7. 分期与任务

### 7.1 总览

| 期 | 目标 | 依赖 | 检查点 |
|---|---|---|---|
| 0 | worktree、隔离、基线门禁 | — | 基线有失败就停 |
| 1 | 对账管线走通（在一个小表面上端到端证明 W1–W3、W5 可行） | 0 | — |
| 2 | 基座：动效引擎、主题、尺寸、基元、偏差登记、第一批补稿 | 1 | **CP2** 补稿确认 |
| 3 | 外壳：画布、星座与节点、缩放状态机、L1、L0 壳、键盘 | 2 | **CP3** 外壳肉眼验收 |
| 4 | Medium 轨道、Expanded 预览环、拖动重排 | 3 | — |
| 5 | Chat 面 | 3 | **CP4** |
| 6 | 工具面 | 3 | — |
| 7 | 设置与覆盖层、⌘K | 3 | — |
| 8 | 412 专项与 Bubbles、三档同权总扫 | 4–7 | **CP5** |
| 9 | 回填收尾 | 5–8 | **CP6** |
| 10 | 入口互换、删除旧代码、终验 | 9 | **CP7** 合并前 |

检查点 CP1 是用户批准这份计划连同 §5.3 的拍板事项；CP2–CP7 见上表。

第 5、6、7 期互不依赖，可以并行。每一期都以下面这套固定动作收尾：**写子计划 → 施工 → 全部门禁 → rebase `main` → 记录到 `X1-412-GATE-RECORD.md` → 检查点**。

跑门禁有一条纪律：**期间不要并行跑别的重活**。服务端测试里有时序敏感的用例，机器负载高时会假失败（`V-27`）；服务端全量要带看门狗跑，结束后再看结果。

执行方式（`DEC-15`）：第 0–2 期用**单线程原生执行**，因为这三期在定义接口（切片表、对账协议、视图模型），接口还在成形，多人并行会互相踩；第 3–10 期用**子代理驱动**，因为每个表面都有硬接口（DOM 契约）和客观门禁（对账），适合并行加独立评审。

### 7.2 第 0 期：worktree 与基线

**任务 0.1 建 worktree**

- [ ] 确认主工作区干净，再建 worktree：

```bash
cd /Users/separationofconcerns/Documents/DevAnyWhereApp/devanywhere-ui
git status --short                                   # 必须无输出
git worktree add .worktrees/m3x-x1-412 -b feat/m3x-x1-412-ui main
git worktree list                                    # 两行：主工作区 [main]，.worktrees/m3x-x1-412 [feat/m3x-x1-412-ui]
git check-ignore -v .worktrees/m3x-x1-412/package.json   # .gitignore:140:.worktrees/
```

注意：裸路径 `git check-ignore .worktrees` 查不出结果（尾斜杠模式对不存在的目录不匹配），要用目录里的文件路径当探针（`V-07`）。

**任务 0.2 依赖**

- [ ] 对齐 CI 的 Node 版本后安装：

```bash
cd .worktrees/m3x-x1-412
nvm use          # 读 .nvmrc → v22（本机默认是 v24.13.1，不要用它）
node -v          # v22.x
HUSKY=0 npm ci   # postinstall 会跑 scripts/fix-node-pty.js。HUSKY=0：husky 的 prepare 脚本会改共享的 git 配置 core.hooksPath（V-21）
```

worktree 没有 `node_modules`，必须自己装一份，不能软链主工作区的。

**任务 0.3 隔离环境**

- [ ] 确认两个端口空闲，按 §6 写好仓库之外的环境脚本，`source` 后启动并验证。**不要在 worktree 里放 `.env`**，原因见 §6：

```bash
lsof -nP -iTCP:3012 -sTCP:LISTEN; lsof -nP -iTCP:5174 -sTCP:LISTEN   # 都应无输出
cat > ~/.devanywhere-wt-m3x/env.sh <<'EOF'
export SERVER_PORT=3012
export VITE_PORT=5174
export DEVANYWHERE_HOME=/Users/separationofconcerns/.devanywhere-wt-m3x
export DEVANYWHERE_INSTANCE_REGISTRY=/Users/separationofconcerns/.devanywhere-wt-m3x/instance-registry.json
export VITE_CONTEXT_WINDOW=160000
export CONTEXT_WINDOW=160000
export HUSKY=0
EOF
source ~/.devanywhere-wt-m3x/env.sh && npm run dev
```

- [ ] 另开一个终端验证四件事：

```bash
curl -s http://127.0.0.1:3012/health                       # 返回带 instanceId 的 JSON
ls -la /Users/separationofconcerns/.devanywhere-wt-m3x/    # 出现 instance-registry.json
node -e 'const e=JSON.parse(require("fs").readFileSync(process.env.HOME+"/.devanywhere/instance-registry.json","utf8"));console.log(e.map(x=>x.supervisor+"/"+x.installMode+":"+x.port))'   # 只有桌面版的记录（host/component）；没有本 dev 实例（none/npm:3012）
sleep 60; lsof -nP -iTCP:3012 -sTCP:LISTEN                 # 60 秒后 dev 实例仍在
```

任何一条不符合就停下排查，不要带着共用的注册表继续。

第三条不能比文件哈希：桌面版每次重启都会重新认领，改写它自己的 pid、`claimedAt` 和 `instanceId`。判据是“没有本 dev 实例的条目，host 记录的身份字段（supervisor、installMode、configDir、port）完好”。（执行时实测：桌面版当时正处于 watchdog 重启循环，几分钟内重新认领了多次，而隔离的 dev 实例全程存活。）

**任务 0.4 基线门禁**

- [ ] 先确认 worktree 里没有 `.env`（`ls .env` 应报不存在，原因见 §6），再在改动任何代码之前跑一遍全部门禁并记录。四条分开跑、各自记退出码，这样一条失败不会遮住后面的结果：

```bash
ls .env                                    # 应报 No such file
npm run lint;       echo "lint exit=$?"
npm run typecheck;  echo "typecheck exit=$?"
npm test;           echo "test exit=$?"
npm run test:client; echo "test:client exit=$?"
```

本机环境相关的失败要与仓库本身的失败区分开。例如这台机器上有真实的 `~/.zcode` 运行时配置，会让 `zcode-runtime.test.js` 的一个用例失败（`V-20`）：先单独跑该文件确认，再对照托管 CI 上 `main` 的结论。

- [ ] 新建门禁记录 `design-proposals/m3x/X1-412-GATE-RECORD.md`，把通过 / 失败数写进第 0 期那一行（一期一行）：

```bash
printf '# X1-412 门禁记录\n\n| 期 | 日期 | commit | lint | typecheck | test | test:client | parity | geometry | reachability | 备注 |\n|---|---|---|---|---|---|---|---|---|---|---|\n| 0 | | fd609cd | | | | | — | — | — | 基线 |\n' > design-proposals/m3x/X1-412-GATE-RECORD.md
```

`main` 上本来就有的失败要先报告，由用户决定是先修还是登记为已知项。

**任务 0.5 把计划带进分支**

主工作区里这份计划和刚建的记录是未提交文件，worktree 看不到计划，要拷过去一起提交：

```bash
cd /Users/separationofconcerns/Documents/DevAnyWhereApp/devanywhere-ui
cp design-proposals/m3x/X1-412-REFACTOR-PLAN.md .worktrees/m3x-x1-412/design-proposals/m3x/
cd .worktrees/m3x-x1-412
git add design-proposals/m3x/X1-412-REFACTOR-PLAN.md design-proposals/m3x/X1-412-GATE-RECORD.md
git commit -m "docs(m3x): 纳入 X1-412 重构计划与门禁记录"
```

- [ ] **Commit**：即上一条。

### 7.3 第 1 期：对账管线

**任务 1.1 Playwright 与脚本入口**

**Files:** `package.json`、`playwright.config.ts`（新建）、`.gitignore`

- [ ] 安装：版本与依赖树里已有的 `playwright-core`（`1.65.1`，`V-05`）对齐，避免装两份浏览器驱动。`HUSKY=0` 的原因见任务 0.2。

```bash
HUSKY=0 npm install --save-dev @playwright/test@1.65.1
```

- [ ] `package.json` 的 `scripts` 加五条：

```json
"design:extract": "node scripts/design/extract.mjs",
"design:check": "node scripts/design/extract.mjs --check",
"parity": "playwright test --project=parity",
"geometry": "playwright test --project=geometry",
"reachability": "playwright test -c playwright.reachability.config.ts"
```

- [ ] 新建 `playwright.config.ts`：

```ts
import { defineConfig } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    // 本机用系统 Chrome：和用户屏幕上是同一个渲染引擎（V-03）。CI 用 Playwright 自带的 chromium。
    ...(process.env.CI ? {} : { channel: 'chrome' }),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'parity', testMatch: /design-parity\/.*\.spec\.ts$/ },
    { name: 'geometry', testMatch: /design-geometry\/.*\.spec\.ts$/ },
  ],
  webServer: {
    command: 'npm run client',           // 只起 Vite：固定装置不发网络请求
    url: `${BASE}/m3x.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
```

- [ ] `.gitignore` 加 `test-results/` 与 `/playwright-report/`。
- [ ] 可达性测试要连真实后端，用单独的配置 `playwright.reachability.config.ts`。本期的 `tests/reachability/` 目录还是空的，这条脚本要到任务 3.4 写入第一条测试后才有东西可跑：

```ts
// playwright.reachability.config.ts
import { defineConfig } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

export default defineConfig({
  testDir: './tests/reachability',
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `${BASE}/m3x.html`, ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: {
    command: 'npm run dev',              // 隔离后端 + Vite：先 source §6 的环境脚本，变量随进程环境继承
    url: `${BASE}/m3x.html`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
```

**任务 1.2 提取脚本**

**Files:** `scripts/design/extract.mjs`（新建）、`scripts/design/ssot-pin.json`（新建）、`tests/design-parity/extract.test.ts`（新建）、`vitest.config.ts:28`、`tsconfig.json:27`

- [ ] **Step 1：写失败的测试。** `vitest.config.ts` 的 `include` 加上 `'tests/**/*.test.ts'`；`tsconfig.json` 的 `include` 加上 `"tests"` 与两个 `"playwright*.config.ts"`（现在的 `npm run typecheck` 不覆盖它们）；然后：

```ts
// tests/design-parity/extract.test.ts
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const run = (args: string[]) => execFileSync('node', ['scripts/design/extract.mjs', ...args], { encoding: 'utf8' });
const GENERATED = 'src/m3x/generated/s01-tokens-base.css';

describe('design:check', () => {
  it('生成物与 SSOT 一致时通过', () => {
    expect(() => run(['--check'])).not.toThrow();
  });

  it('有人手改了生成物时失败', () => {
    const original = readFileSync(GENERATED, 'utf8');
    try {
      writeFileSync(GENERATED, original + '\n/* 手改 */\n');
      expect(() => run(['--check'])).toThrow();
    } finally {
      writeFileSync(GENERATED, original);
    }
  });
});
```

- [ ] **Step 2：跑 `npx vitest run tests/design-parity/extract.test.ts`，确认失败**（脚本不存在）。

- [ ] **Step 3：写脚本。** `ssot-pin.json` 先写入 `{"sha256":"5d253a052f6672097676c1705d185344a2231b6077e098cffbf4188b49ec821a"}`，然后：

```js
// scripts/design/extract.mjs
// 用法：node scripts/design/extract.mjs [--check] [--accept-ssot]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SSOT_REL = 'design-proposals/m3x/design-X1-refine-412.html';
const OUT = join(ROOT, 'src/m3x/generated');
const PIN = join(ROOT, 'scripts/design/ssot-pin.json');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

const source = readFileSync(join(ROOT, SSOT_REL), 'utf8');
const L = source.split('\n');
const lines = (a, b) => L.slice(a - 1, b).join('\n') + '\n';

// [文件, 行区间, 选项]。数组顺序就是级联顺序，不可调换（§3.2）。
const SLICES = [
  ['s01-tokens-base.css', [[18, 71], [73, 97]]],
  ['s02-canvas-l2.css', [[121, 203]]],
  ['s03-orbit.css', [[204, 231]]],
  ['s04-preview-ring.css', [[232, 242]]],    // L243/L244 是 </style><style>，不能切进来
  ['s05-levels.css', [[245, 283]]],
  ['s06-chat.css', [[284, 463]]],
  ['s07-terminal.css', [[464, 497]]],
  ['s08-files.css', [[498, 527]]],
  ['s09-git.css', [[528, 571]]],
  ['s10-board.css', [[572, 596]]],
  ['s11-stats.css', [[597, 611]]],
  ['s12-compact-dock.css', [[612, 621]]],
  ['s13-bubbles.css', [[622, 641]]],
  ['s14-search.css', [[642, 655]]],
  ['s15-dialogs.css', [[656, 719]]],
  ['s16-login.css', [[720, 736]]],
  ['s17-snackbar.css', [[737, 741]]],
  ['s18-reduced-motion.css', [[755, 756]]],
  ['s19-narrow-media.css', [[758, 758]], 'productOnly'],
  ['s20-compact-v1.css', [[759, 774]]],
  ['s21-x1r412.css', [[777, 998]]],        // <style id="x1r412"> 与 </style> 之间；把标签行切进去会让本层第一条规则的选择器被拼坏
];

// 稿架选择器（§1.4 的 H 表）。productOnly 切片里命中的规则被剔除。
const HARNESS = [/^#toolbar\b/, /^#stage\b/, /^#notesPanel\b/, /^\.tb-/, /^#sizebar\b/, /^#canvas$/];

const dropHarnessRules = (css) => css.replace(
  /(@media[^{]*\{)([\s\S]*)(\}\s*)$/,
  (_, head, body, tail) => head + [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => !HARNESS.some((re) => re.test(m[1].trim())))
    .map((m) => m[1].trim() + '{' + m[2] + '}')
    .join('') + tail,
);

const files = new Map();
for (const [name, ranges, opt] of SLICES) {
  let css = ranges.map(([a, b]) => lines(a, b)).join('\n');
  if (opt === 'productOnly') css = dropHarnessRules(css);
  files.set(name, css);
}
files.set('index.css', SLICES.map(([name]) => `@import "./${name}";`).join('\n') + '\n');
files.set('sprite.inner.html', lines(1004, 1075));       // <symbol> 集合，原样

// 演示数据：在沙箱里执行 SSOT 自己的数据字面量，产物不可能与 SSOT 不一致。
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(lines(1890, 1914) + '\n;globalThis.__demo = { ACC, PROV_IC, PROJECTS, TOOLS, TOOL_PANE };', sandbox);
files.set('demo-data.json', JSON.stringify(sandbox.__demo, null, 2) + '\n');

const manifest = {
  ssot: { path: SSOT_REL, sha256: sha256(source) },
  slices: SLICES.map(([name, ranges]) => ({ file: name, ranges, sha256: sha256(files.get(name)) })),
};
files.set('manifest.json', JSON.stringify(manifest, null, 2) + '\n');

const args = new Set(process.argv.slice(2));
if (manifest.ssot.sha256 !== JSON.parse(readFileSync(PIN, 'utf8')).sha256) {
  if (!args.has('--accept-ssot')) {
    console.error(`SSOT 的 sha256 已变为 ${manifest.ssot.sha256}。先走 §5.2 修订协议，再用 --accept-ssot。`);
    process.exit(1);
  }
  writeFileSync(PIN, JSON.stringify({ sha256: manifest.ssot.sha256 }) + '\n');
}

let stale = false;
for (const [name, content] of files) {
  const path = join(OUT, name);
  if (args.has('--check')) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== content) { console.error('过期：' + name); stale = true; }
  } else {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(path, content);
  }
}
process.exit(args.has('--check') && stale ? 1 : 0);
```

- [ ] **Step 4：** `npm run design:extract && npm run design:check`，然后 `npx vitest run tests/design-parity/extract.test.ts`，两条都过。
- [ ] **Step 4b：切片无损校验**（`tests/design-parity/slices.spec.ts`）。切片有没有丢规则、有没有把 `<style>` 标签行切进来，不由人眼保证——用浏览器自己的 CSSOM，把 SSOT 解析出的规则和生成切片解析出的规则逐条按序列化文本比对。写计划时空跑这个校验，抓出了两处区间错误（`V-18`）：

```ts
// tests/design-parity/slices.spec.ts
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';

const OUT = fileURLToPath(new URL('../../src/m3x/generated/', import.meta.url));
const SSOT_FILE = new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url).href;

// 自包含（V-16）：把样式表里的规则拍平成序列化文本，媒体规则按子规则展开。
// dropHarness = true 时剔除稿架规则（§1.4 的 H 表）与设备画框规则——那是刻意不移植的。
function collectRules({ dropHarness }: { dropHarness: boolean }): string[] {
  const HARNESS = /^#toolbar\b|^\.tb-|^#sizebar\b|^#stage\b|^#notesPanel\b|^\.np-|^body$|^#canvas$|^#canvas\[data-size="(medium|compact)"\]$/;
  const skip = (sel: string | undefined) => dropHarness && sel !== undefined && HARNESS.test(sel);
  const out: string[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSMediaRule) {
        for (const c of Array.from(r.cssRules)) if (!skip((c as CSSStyleRule).selectorText)) out.push(`@media ${r.conditionText} :: ${c.cssText}`);
        continue;
      }
      if (r instanceof CSSStyleRule) { if (!skip(r.selectorText)) out.push(r.cssText); continue; }
      out.push(r.cssText);
    }
  };
  for (const s of Array.from(document.styleSheets)) walk(s.cssRules);
  return out;
}

const tally = (rules: string[]) => { const m = new Map<string, number>(); for (const r of rules) m.set(r, (m.get(r) ?? 0) + 1); return m; };

test('切片无损：生成切片解析出的规则 = SSOT 的规则 − 稿架规则', async ({ browser }) => {
  const bundle = readdirSync(OUT).filter((f) => /^s\d\d-.*\.css$/.test(f)).sort()
    .map((f) => readFileSync(OUT + f, 'utf8')).join('\n');
  expect(bundle).not.toMatch(/<\/?style/);

  const design: Page = await browser.newPage();
  await design.goto(SSOT_FILE);
  const expected = await design.evaluate(collectRules, { dropHarness: true });

  const blank: Page = await browser.newPage();
  await blank.setContent(`<style>${bundle}</style>`);
  const actual = await blank.evaluate(collectRules, { dropHarness: false });

  const e = tally(expected), a = tally(actual);
  const diff = [...new Set([...e.keys(), ...a.keys()])].filter((r) => e.get(r) !== a.get(r));
  expect(diff, '与 SSOT 不一致的规则').toEqual([]);
});
```

  跑 `npx playwright test --project=parity tests/design-parity/slices.spec.ts`，通过。（写这份计划时的基线：SSOT 748 条，切片 746 条，差的 2 条是设备画框规则。）
- [ ] **Step 5：** 目检 `src/m3x/generated/s19-narrow-media.css`：应只剩 `.cv-top`、`#world`、`#orbit`、`#l1Body` 四条规则。
- [ ] **Step 6：Commit**：`feat(m3x): 提取 SSOT 切片、sprite 与演示数据，并加漂移检查`

**任务 1.3 新入口骨架**

**Files:** `m3x.html`（新建）、`src/m3x/main.tsx`、`src/m3x/App.tsx`、`src/m3x/shell/CanvasRoot.tsx`、`src/m3x/ui/Sprite.tsx`、`src/m3x/styles/o01-root.css`、`src/m3x/styles/o02-safe-area.css`（空）、`vite.config.js:65`

- [ ] `m3x.html`：

```html
<!doctype html>
<html lang="zh-CN" data-theme="spring">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <title>DevAnyWhere</title>
    <script>
      // 首帧前应用已保存的主题与语言，避免闪一下默认主题（偏好存储的本地镜像键见 userSettings.ts:40）
      try {
        var p = JSON.parse(localStorage.getItem('user-preferences') || '{}');
        if (['spring', 'sky', 'lime', 'lilac'].indexOf(p.theme) !== -1) document.documentElement.setAttribute('data-theme', p.theme);
        if (p.userLanguage) document.documentElement.lang = p.userLanguage;
      } catch (e) {}
    </script>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/m3x/main.tsx"></script>
  </body>
</html>
```

- [ ] `vite.config.js` 的 `rollupOptions` 加 `input: { index: 'index.html', m3x: 'm3x.html' }`（第 10 期互换后移除 `m3x`）。
- [ ] `src/m3x/styles/o01-root.css` 与 `o02-safe-area.css`（内容见 §3.2；后者只留一行注释“C25 回填后才写”）。
- [ ] `src/m3x/ui/Sprite.tsx`：

```tsx
import sprite from '@/m3x/generated/sprite.inner.html?raw';

// SSOT L1004–1075 的 <symbol> 集合，按原样字符串挂载（零转换，§4.2）
export function Sprite() {
  return (
    <svg style={{ display: 'none' }} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: '<defs>' + sprite + '</defs>' }} />
  );
}
```

- [ ] `src/m3x/shell/CanvasRoot.tsx`：

```tsx
import type { ReactNode } from 'react';
import { Sprite } from '@/m3x/ui/Sprite';

export type Size = 'compact' | 'medium' | 'expanded';
export type ZoomLevel = 0 | 1 | 2;

// 产品根。data-size / data-level 是 SSOT 全部档位与层级选择器的挂钩，不可改名。
export function CanvasRoot({ size, level, children }: { size: Size; level: ZoomLevel; children?: ReactNode }) {
  return (
    <>
      <Sprite />
      <div id="canvas" data-size={size} data-level={level}>{children}</div>
    </>
  );
}
```

- [ ] `src/m3x/App.tsx` 与 `src/m3x/main.tsx`：`main.tsx` 依次导入 `@/m3x/generated/index.css`、`@/m3x/styles/o01-root.css`、`@/m3x/styles/o02-safe-area.css`、`katex/dist/katex.min.css`、`@/modules/i18n`，然后把 `<M3xApp />` 挂到 `#app`（包在 `StrictMode` 里）。`M3xApp` 本期只渲染 `<CanvasRoot size="expanded" level={2} />`。
- [ ] 验证：`npm run dev` 后打开 `http://127.0.0.1:5174/m3x.html`，页面空白无报错；`http://127.0.0.1:5174/` 仍是原来的界面。`npm run typecheck && npm run lint`。
- [ ] **Commit**：`feat(m3x): 新增 m3x.html 入口与产品根`

**任务 1.4 固定装置路由**

**Files:** `src/m3x/fixture/DesignFixtureRoute.tsx`、`src/m3x/fixture/DesignFixturePage.tsx`、`src/m3x/App.tsx`

- [ ] `DesignFixtureRoute.tsx`：

```tsx
import { Suspense, lazy, type ReactNode } from 'react'

// 只在开发态存在。生产构建里 import.meta.env.DEV 是 false 字面量，这个三元表达式被折叠成 null，
// 未选中的分支整体消失，动态导入也就不会留下孤儿块。
// 不能写成 `const X = lazy(...)` 再在 if (DEV && …) 里用：变量没人用之后，那句 lazy(...) 调用会被当成
// 有副作用的表达式语句保留下来，DesignFixturePage-*.js 照样会被打出来（执行时实测，V-22）。
const DesignFixturePage = import.meta.env.DEV ? lazy(() => import('@/m3x/fixture/DesignFixturePage')) : null

// ?__design=1 时把真实外壳换成固定装置页（§3.3）。
export function DesignFixture({ children }: { children: ReactNode }) {
  if (import.meta.env.DEV && DesignFixturePage && new URLSearchParams(location.search).get('__design') === '1') {
    return <Suspense fallback={null}><DesignFixturePage /></Suspense>
  }
  return <>{children}</>
}
```

- [ ] `M3xApp` 把真实外壳包在 `<DesignFixture>` 里。
- [ ] `DesignFixturePage.tsx`。数据一律取自 `@/m3x/generated/demo-data.json`；URL 上 `state`、`size`、`theme` 之外的参数原样传给组件当 props。本期只渲染一个空的 `#l2`，任务 1.5 再往里加第一个表面：

```tsx
import { useEffect } from 'react'

import { CanvasRoot, type Size, type ZoomLevel } from '@/m3x/shell/CanvasRoot'

const SIZES: ReadonlyArray<Size> = ['compact', 'medium', 'expanded']
// 任务 2.3 起改为从 src/m3x/theme.ts 引入
const THEMES = ['spring', 'sky', 'lime', 'lilac'] as const

const oneOf = <T extends string>(v: string | null, all: ReadonlyArray<T>, fallback: T): T =>
  all.includes(v as T) ? (v as T) : fallback

// 固定装置页：把纯展示组件配上生成的演示数据渲染出来，不发任何网络请求（§3.3）。
// URL 上 state / size / theme 之外的参数原样传给组件当 props。
export default function DesignFixturePage() {
  const q = new URLSearchParams(location.search)
  const size = oneOf(q.get('size'), SIZES, 'expanded')
  // 主题也要校验：非法值回退，不能原样写进 data-theme
  const theme = oneOf(q.get('theme'), THEMES, 'spring')
  const state = q.get('state') ?? ''
  const level: ZoomLevel = state.startsWith('l1.') ? 1 : state.startsWith('l0.') ? 0 : 2

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    // 给测试用的标记，放在 <html> 上：对账只比 #canvas 子树，不碰 DOM 契约
    document.documentElement.setAttribute('data-design-fixture', '1')
  }, [theme])

  return (
    <CanvasRoot size={size} level={level}>
      <div id='l2' />
    </CanvasRoot>
  )
}
```
- [ ] 验证：`npm run build:client` 之后，`dist/assets/*.js` 里 `__design` 出现 0 次，**并且 `ls dist/assets | grep -i fixture` 无输出**（固定装置既不留字符串，也不留孤儿块；`V-22`）。开发态行为由 `tests/design-parity/fixture.spec.ts` 把守（`__design=1` 时按 URL 设定主题 / 档位 / 层级、非法值回退、不带参数时是真实外壳）。
- [ ] **Commit**：`feat(m3x): 新增仅开发态可见的设计固定装置路由`

**任务 1.5 第一个表面：L2 顶栏（D02）**

**Files:** `src/m3x/shell/CanvasTopBar.tsx`、`src/m3x/fixture/DesignFixturePage.tsx`

- [ ] JSX 逐元素复刻 SSOT L1107–1116：

```tsx
export function CanvasTopBar() {
  return (
    <div className="cv-top" data-full-bleed="">
      <div className="cv-brand">
        <div className="cv-logo"><svg className="ic"><use href="#i-logo" /></svg></div>
        <div style={{ minWidth: 0 }}>
          <div className="cv-name">空间画布</div>
          <div className="cv-sub">会话与工具都是画布上的节点</div>
        </div>
      </div>
      <span className="cv-spacer" />
      <span className="hint-chip" title="拖动节点重排 · 点击节点进入 · 双击星座聚焦">拖动节点重排 · 点击节点进入 · 双击星座聚焦</span>
      <button className="searchpill" id="btnSearch" title="⌘K 空间搜索">
        <svg className="ic s18"><use href="#i-search" /></svg><span>空间搜索</span><span className="kbd">⌘K</span>
      </button>
      <button className="icon-btn gearBtn" title="设置" aria-label="设置"><svg className="ic s20"><use href="#i-gear" /></svg></button>
    </div>
  );
}
```

`data-full-bleed=""` 不能写成 `="true"`：SSOT 里是无值的布尔属性，W1 会把属性值也比进去。

- [ ] 固定装置在 `state=l2.topbar` 时渲染顶栏：在 `DesignFixturePage` 里 import `CanvasTopBar`，把 `<div id="l2" />` 换成 `<div id="l2">{state === 'l2.topbar' && <CanvasTopBar />}</div>`。之后每个表面都在这里加一个分支。
- [x] **Commit**：执行时按 TDD 与任务 1.6 合为两步——先提交 harness + 自检（`4cd7545`），再让对账测试失败、移植顶栏、转绿后提交（`f8f87e9`），两步各自保持绿色。

**任务 1.6 对账 harness 与第一条对账测试**

**Files:** `tests/design-parity/{harness.ts,freeze.ts,skeleton.ts,states.ts,parity.spec.ts,selfcheck.spec.ts}`

- [ ] `states.ts`：

```ts
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';
import type { M3xTheme } from '../../src/m3x/theme';

export type Theme = M3xTheme;                      // 与 App 共用同一个类型（src/m3x/theme.ts）

export type ParityState = {
  id: string;
  sizes: ReadonlyArray<Size>;
  designSetup?: string;                    // 只在 SSOT 页面执行：调用它的状态驱动函数
  fixture?: Record<string, string>;        // 固定装置的初始参数
  interact?: string;                       // 两侧执行的同一串 DOM 操作
  root?: string;                           // 只比对的子树，缺省 '#canvas'
  exempt?: ReadonlyArray<string>;          // 偏差登记编号
  // W3（像素）在指定档位上明确挂起，并写明原因：只允许用于“比对根背后尚未移植的内容”
  // （顶栏是透明的，背后还没画的东西会透进裁剪区）。W1 / W2 在这些档位上照常判。
  w3Blocked?: Partial<Record<Size, string>>;
};

export const STATES: ParityState[] = [
  {
    id: 'l2.topbar', sizes: ['expanded', 'medium', 'compact'], root: '#l2 .cv-top',
    // 顶栏裁剪区的底部 4 行（y=56–59）被 412 专项层的星座图鉴顶边占据（--surf-low 底色）；
    // 图鉴随世界渲染移植（任务 3.2）与轨道条（任务 8.1）到位后解除挂起。
    w3Blocked: { compact: '顶栏背后是尚未移植的星座图鉴 / 轨道条（任务 3.2、8.1）' },
  },
  {
    // 模型 chip + 展开的模型 / 推理力度菜单（SSOT L1311–1322）。
    // 设计稿没有给 #modelChip 绑打开菜单的脚本，所以"展开"由两侧执行的同一段 interact 直接加 .open 来呈现——
    // .menu.open 的样式是设计稿自己定义的。
    id: 'l0.chat.menu-model', sizes: ['expanded', 'medium', 'compact'], root: '.comp-tools .anchor:has(#modelChip)',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#modelMenu').classList.add('open'); document.querySelector('#modelChip').setAttribute('aria-expanded', 'true');",
    w3Blocked: {
      // 固定装置的工具条里目前只有这一个 chip，它落在行首（设计稿里它前面还有斜杠 / 附件 / Token / 权限四个 chip，靠右）；
      // medium 档下向上展开的 240px 菜单因此伸出屏幕左缘，两侧裁剪区宽度不同。整条工具条随第 5 期的 composer 进来后解除。
      medium: '工具条的其余 chip 尚未移植（任务 5.7），模型 chip 落在行首，菜单伸出屏幕左缘',
    },
  },
  {
    // 删除确认对话框（SSOT L1671–1678）。只比 .dlg：遮罩是半透明的，它背后是尚未移植的画布内容。
    id: 'ov.confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgConfirm .dlg',
    designSetup: "openDlg('#dlgConfirm');",
  },
];
```

- [ ] `freeze.ts`、`skeleton.ts`：内容就是 §3.4 第 3、4 步里的 `freeze` 与 `skeleton` 两个函数，原样落盘。
- [ ] `harness.ts`：

```ts
// tests/design-parity/harness.ts
import { expect, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import { freeze } from './freeze';
import { skeleton } from './skeleton';
import type { ParityState, Theme } from './states';
import type { Size } from '../../src/m3x/shell/CanvasRoot';

export const SSOT_URL = new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url).href;
export const THEMES: ReadonlyArray<Theme> = ['spring', 'sky', 'lime', 'lilac'];
export const DESIGN_VIEWPORT = {                                    // V-02
  expanded: { width: 1308, height: 900 },
  medium: { width: 788, height: 900 },
  compact: { width: 520, height: 915 },
} as const;
const INNER_WIDTH = { expanded: 1280, medium: 760, compact: 394 } as const;

// CI 的字体与 macOS 不同，依赖字体度量的布局属性在 CI 里不比（§3.4）
export const LAYOUT_METRIC_PROPS: ReadonlyArray<string> = process.env.CI
  ? ['width', 'height', 'top', 'right', 'bottom', 'left', 'line-height', 'transform-origin']
  : [];

// 固定种子：两侧用同一个线性同余序列替换 Math.random
const SEED = `(() => { let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();`;

/** 画布内容框在页面坐标里的位置：设计稿一侧要扣掉稿架的舞台与外框，App 一侧就是整个视口。 */
export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * 两侧之一：页面、内容区尺寸、画布内容框，以及"只截这个根自己画出来的像素"的截图。
 * root 为 '#canvas' 时截整个内容区（不隔离）：两侧都是不透明的整幅。
 */
export type Side = { page: Page; inner: { width: number; height: number }; bounds: Bounds; shot: (root: string) => Promise<Buffer> };

/**
 * 隔离截图前的准备。自包含（Playwright 按源码注入页面执行）。
 *
 * 只看某个组件的状态（root 不是整个 #canvas）必须隔离了再比（V-28）：
 * - 根以外的元素一律不可见（保留布局），根的祖先不再画背景 / 边框 / 阴影 / 伪元素——
 *   截图里只剩根本身与它的后代画出来的像素。背后的内容（设计稿里有转录、星座，固定装置里可能还没有）不计入；
 * - 圆角之外、阴影落处透出来的是背景，不隔离的话这些像素永远对不上。
 * - 裁剪区 = 根及其全部可见后代的并集矩形（绝对定位的菜单不在根的布局盒里），再收进画布内容框：
 *   伸到屏幕外的部分两侧一致地裁掉。
 * 配合 page.screenshot({ clip, omitBackground: true })：没画东西的地方是透明像素。
 */
export function isolateRoot({ selector, bounds }: { selector: string; bounds: Bounds }): Bounds {
  const root = document.querySelector(selector)!;
  const keep = new Set<Element>([root, ...root.querySelectorAll('*')]);
  const ancestors: Element[] = [];
  for (let el: Element | null = root.parentElement; el; el = el.parentElement) ancestors.push(el);

  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (!keep.has(el)) el.setAttribute('data-parity-hidden', '');
  }
  for (const el of ancestors) el.setAttribute('data-parity-ancestor', '');

  const style = document.createElement('style');
  style.id = 'parity-isolate';
  style.textContent = [
    'html,body{background:transparent!important}',
    '[data-parity-hidden]{visibility:hidden!important}',
    '[data-parity-ancestor]{background:transparent!important;background-image:none!important;border-color:transparent!important;box-shadow:none!important;outline:0!important;filter:none!important;backdrop-filter:none!important}',
    '[data-parity-ancestor]::before,[data-parity-ancestor]::after{visibility:hidden!important}',
  ].join('\n');
  document.head.appendChild(style);

  const boxes = [root, ...root.querySelectorAll('*')]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0);
  if (boxes.length === 0) throw new Error(`比对根 ${selector} 没有任何可见的盒子`);
  const left = Math.max(bounds.x, Math.min(...boxes.map((r) => r.left)));
  const top = Math.max(bounds.y, Math.min(...boxes.map((r) => r.top)));
  const right = Math.min(bounds.x + bounds.width, Math.max(...boxes.map((r) => r.right)));
  const bottom = Math.min(bounds.y + bounds.height, Math.max(...boxes.map((r) => r.bottom)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

const shootRoot = async (page: Page, root: string, bounds: Bounds) => {
  const clip = await page.evaluate(isolateRoot, { selector: root, bounds });
  return page.screenshot({ clip, omitBackground: true });
};
async function seededPage(browser: Browser, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.addInitScript(SEED);
  return ctx.newPage();
}

/** 只打开 SSOT，供“黄金值现算”的测试使用（任务 2.1、2.2）。 */
export async function openDesignPage(browser: Browser): Promise<Page> {
  const page = await seededPage(browser, DESIGN_VIEWPORT.expanded);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  return page;
}

export async function openDesign(browser: Browser, size: Size, theme: Theme, state: ParityState): Promise<Side> {
  const page = await seededPage(browser, DESIGN_VIEWPORT[size]);
  await page.goto(SSOT_URL);
  await page.waitForFunction(() => document.querySelectorAll('#world .node').length > 0);
  await page.evaluate(({ theme, size, setup, interact }) => {
    const w = window as any;
    w.userPicked = true;                 // 关掉稿架的自动选档（L2783）
    w.setTheme(theme);
    w.setSize(size);
    if (setup) (0, eval)(setup);         // 状态驱动：调用 SSOT 的全局函数
    if (interact) (0, eval)(interact);
  }, { theme, size, setup: state.designSetup, interact: state.interact });
  await page.evaluate(freeze);
  const inner = await page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('#canvas')!;
    c.style.borderRadius = '0px';        // 稿架属性（H2）：设备画框的圆角
    return { width: c.clientWidth, height: c.clientHeight };
  });
  expect(inner.width, 'SSOT 内容区宽度漂移，复核 V-02').toBe(INNER_WIDTH[size]);
  // 截图裁到内容框：不含 412 档的 9px 外框
  const clip = await page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('#canvas')!;
    const r = c.getBoundingClientRect();
    const s = getComputedStyle(c);
    return { x: r.left + parseFloat(s.borderLeftWidth), y: r.top + parseFloat(s.borderTopWidth),
             width: c.clientWidth, height: c.clientHeight };
  });
  return { page, inner, bounds: clip, shot: (root: string) => root === '#canvas' ? page.screenshot({ clip }) : shootRoot(page, root, clip) };
}

export async function openApp(browser: Browser, design: Side, size: Size, theme: Theme, state: ParityState): Promise<Side> {
  const page = await seededPage(browser, design.inner);        // 视口 = SSOT 的内容区尺寸
  const q = new URLSearchParams({ __design: '1', state: state.id, size, theme, ...state.fixture });
  await page.goto(`/m3x.html?${q}`);
  await page.waitForSelector('#canvas');                          // 产品根一定在：固定装置页已挂载
  const root = state.root ?? '#canvas';
  if ((await page.locator(root).count()) === 0) {
    // 快速失败：表面还没移植时不至于空等到测试超时
    throw new Error(`固定装置里找不到比对根 ${root} —— 表面还没移植到 App（state=${state.id}）`);
  }
  if (state.interact) await page.evaluate(state.interact);
  await page.evaluate(freeze);
  const bounds = { x: 0, y: 0, width: design.inner.width, height: design.inner.height };
  return { page, inner: design.inner, bounds, shot: (root: string) => root === '#canvas' ? page.screenshot() : shootRoot(page, root, bounds) };
}

export const skeletonOf = (page: Page, root: string) => page.evaluate(skeleton, root);

/**
 * W2：每个元素一条指纹。Playwright 按源码把函数注入页面，所以它必须自包含，属性表写死在函数体内、顺序固定。
 * 不要改成遍历 getComputedStyle 的全部属性：实测要 8–36 秒，而且自定义属性的枚举顺序在两次加载之间不稳定（V-15）。
 */
export function styleFingerprints({ root, skip }: { root: string; skip: ReadonlyArray<string> }): Array<{ el: string; hash: string }> {
  const props = ['display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'box-sizing', 'width', 'height',
    'min-width', 'min-height', 'max-width', 'max-height', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-top-style', 'border-top-color',
    'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius', 'background-color', 'background-image', 'background-size',
    'color', 'opacity', 'box-shadow', 'filter', 'backdrop-filter', 'font-family', 'font-size', 'font-weight', 'font-style',
    'line-height', 'letter-spacing', 'text-align', 'text-decoration-line', 'text-overflow', 'text-shadow', 'white-space',
    'word-break', 'overflow-x', 'overflow-y', 'scroll-behavior', 'overscroll-behavior', 'flex-direction', 'flex-grow',
    'flex-shrink', 'flex-basis', 'flex-wrap', 'align-items', 'align-self', 'justify-content', 'justify-self', 'gap', 'order',
    'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'aspect-ratio', 'transform', 'transform-origin',
    'clip-path', 'mix-blend-mode', 'isolation', 'transition-property', 'transition-duration', 'transition-timing-function',
    'transition-delay', 'animation-name', 'animation-duration', 'animation-timing-function', 'animation-delay',
    'animation-iteration-count', 'animation-fill-mode', 'animation-play-state', 'cursor', 'pointer-events', 'visibility',
    'user-select', 'resize', 'appearance', 'caret-color', 'accent-color', 'outline-style', 'outline-width', 'outline-color',
    'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'list-style-type', 'vertical-align', 'direction',
    'writing-mode'];
  // SSOT 用到的自定义属性（L18–40）。--na / --ca 逐元素赋值，其余在 :root 与主题块里。
  const custom = ['--na', '--ca', '--a1', '--a2', '--a3', '--a4', '--a5', '--a6', '--bg', '--surface', '--surf-low',
    '--surf-cont', '--surf-high', '--surf-highest', '--on-surface', '--on-surface-var', '--primary', '--on-primary',
    '--prim-cont', '--on-prim-cont', '--secondary', '--tertiary', '--outline', '--outline-var', '--error', '--warn',
    '--inverse', '--sh-xs', '--sh-m', '--sh-l', '--sh-xl', '--sh-full', '--sp-fast-d', '--sp-def-d', '--sp-slow-d',
    '--ef-fast-d', '--ef-def-d', '--ef-slow-d'];
  const pseudoProps = ['content', 'display', 'position', 'width', 'height', 'background-color', 'border-top-width', 'border-radius'];
  const fnv = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
  const skipped = new Set(skip);
  return [...document.querySelector(root)!.querySelectorAll('*')].map((el) => {
    const cs = getComputedStyle(el);
    const parts: string[] = [];
    for (const p of props) if (!skipped.has(p)) parts.push(p + ':' + cs.getPropertyValue(p));
    for (const v of custom) parts.push(v + ':' + cs.getPropertyValue(v));
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      parts.push(pseudo + '|' + pseudoProps.map((p) => ps.getPropertyValue(p)).join(','));
    }
    return { el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), hash: fnv(parts.join(';')) };
  });
}

/** W2 失败时的定位工具：把第 index 个元素的全部计算属性拉出来。属性名先排序——枚举顺序不稳定（V-15）。 */
export function fullStyleDump({ root, index }: { root: string; index: number }): Record<string, string> {
  const el = document.querySelector(root)!.querySelectorAll('*')[index];
  const cs = getComputedStyle(el);
  const out: Record<string, string> = {};
  for (const p of Array.from(cs).sort()) out[p] = cs.getPropertyValue(p);
  return out;
}

export function firstDiff(a: ReadonlyArray<string>, b: ReadonlyArray<string>): string | null {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return `元素 #${i}\n  SSOT: ${a[i] ?? '<无>'}\n  App:  ${b[i] ?? '<无>'}`;
  }
  return null;
}

/**
 * W3：差异像素占"实际画了东西的像素"的比例。
 * 隔离截图里两侧都没画的像素是透明的（alpha 0），不计入分母；
 * 一侧画了另一侧没画（alpha 相差大于 8）算差异；两侧都画了就比较颜色（任一通道差值大于 8）。
 * 整幅截图处处不透明，等价于"差异像素占全部像素的比例"。
 */
export async function pixelDiffRatio(a: Buffer, b: Buffer): Promise<number> {
  const load = (x: Buffer) => sharp(x).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ra, rb] = await Promise.all([load(a), load(b)]);
  if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) return 1;
  let painted = 0;
  let diff = 0;
  for (let i = 0; i < ra.data.length; i += 4) {
    const alphaA = ra.data[i + 3];
    const alphaB = rb.data[i + 3];
    if (alphaA === 0 && alphaB === 0) continue;
    painted++;
    if (Math.abs(alphaA - alphaB) > 8) { diff++; continue; }
    if (alphaA < 32) continue;                       // 太透明的边缘像素，颜色没有比较意义
    if (Math.abs(ra.data[i] - rb.data[i]) > 8 || Math.abs(ra.data[i + 1] - rb.data[i + 1]) > 8
      || Math.abs(ra.data[i + 2] - rb.data[i + 2]) > 8) diff++;
  }
  return painted === 0 ? 0 : diff / painted;
}
```

- [ ] `parity.spec.ts`：

```ts
// tests/design-parity/parity.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { THEMES, LAYOUT_METRIC_PROPS, firstDiff, fullStyleDump, openApp, openDesign, pixelDiffRatio, skeletonOf, styleFingerprints } from './harness';
import { STATES } from './states';
import { auditGeometry } from '../design-geometry/audit';

const W3_GATE = 0.001; // 差异像素占比 ≤ 0.1%（计划 §2 的 W3）
// W5 的"卡片"选择器：这些元素两两之间不该有矩形相交
const CARDS = ['.node', '.big-node', '.toolcard', '.msg-user', '.msg-ai', '.gh-card', '.chg', '.stat-card', '.bubble'];

for (const state of STATES) {
  for (const size of state.sizes) {
    for (const theme of THEMES) {
      test(`${state.id} @ ${size} / ${theme}`, async ({ browser }) => {
        const root = state.root ?? '#canvas';
        const design = await openDesign(browser, size, theme, state);
        const app = await openApp(browser, design, size, theme, state);

        // W1 结构
        expect(firstDiff(await skeletonOf(design.page, root), await skeletonOf(app.page, root))).toBeNull();

        // W2 样式
        const fingerprints = (page: Page) => page.evaluate(styleFingerprints, { root, skip: LAYOUT_METRIC_PROPS });
        const [d, a] = await Promise.all([fingerprints(design.page), fingerprints(app.page)]);
        const i = d.findIndex((x, k) => x.hash !== a[k]?.hash);
        if (i !== -1) {
          const dump = (page: Page) => page.evaluate(fullStyleDump, { root, index: i });
          const [dd, aa] = await Promise.all([dump(design.page), dump(app.page)]);
          const names = [...new Set([...Object.keys(dd), ...Object.keys(aa)])].filter((p) => dd[p] !== aa[p]);
          throw new Error(`W2 样式：${d[i].el} 有 ${names.length} 个属性不同：${names.join(', ')}`);
        }

        // W5 几何：固定装置态与 SSOT 对账——两侧的审计报告必须相等（SSOT 自身的相切两侧都有，见 V-02）
        const geometry = { root, compact: size === 'compact', cards: CARDS };
        expect(await app.page.evaluate(auditGeometry, geometry), 'W5 几何').toEqual(await design.page.evaluate(auditGeometry, geometry));

        // W3 像素：截到比对根为止；实测占比记进注解，方便盯住它趋近于 0
        const [designShot, appShot] = await Promise.all([design.shot(root), app.shot(root)]);
        const ratio = await pixelDiffRatio(designShot, appShot);
        const measured = `${(ratio * 100).toFixed(3)}%`;
        const blocked = state.w3Blocked?.[size];
        if (blocked) {
          // 明确挂起（只允许用于"比对根背后尚未移植的内容"）：仍然截图、仍然量，只是不下结论。
          test.info().annotations.push({ type: 'fixme', description: `W3 未判：${blocked}（实测差异 ${measured}）` });
          console.log(`[W3 未判] ${state.id} @ ${size} / ${theme}：${blocked}；实测差异 ${measured}`);
        } else {
          test.info().annotations.push({ type: 'w3', description: `diff ${measured}` });
          if (ratio > W3_GATE) {
            await test.info().attach('design', { body: designShot, contentType: 'image/png' });
            await test.info().attach('app', { body: appShot, contentType: 'image/png' });
          }
          expect(ratio, `W3 像素：差异占比 ${measured} 超过 ${(W3_GATE * 100).toFixed(1)}%`).toBeLessThanOrEqual(W3_GATE);
        }
      });
    }
  }
}
```

- [ ] `selfcheck.spec.ts`——对账的自检。**基准自己必须是确定的**：SSOT 加载两次，按同样协议比，三项必须全等。以后任何人对定格协议或指纹算法的改动，都先过这一条：

```ts
// tests/design-parity/selfcheck.spec.ts
import { test, expect, type Page } from '@playwright/test';
import { firstDiff, openDesign, pixelDiffRatio, skeletonOf, styleFingerprints } from './harness';
import { STATES } from './states';

test('基准是确定的：SSOT 加载两次，骨架、样式指纹、像素全部一致', async ({ browser }) => {
  const state = STATES[0];
  const root = '#l2 .cv-top';
  const a = await openDesign(browser, 'expanded', 'spring', state);
  const b = await openDesign(browser, 'expanded', 'spring', state);

  expect(firstDiff(await skeletonOf(a.page, root), await skeletonOf(b.page, root))).toBeNull();

  const fp = (page: Page) => page.evaluate(styleFingerprints, { root, skip: [] });
  expect(await fp(a.page)).toEqual(await fp(b.page));

  expect(await pixelDiffRatio(await a.shot('#canvas'), await b.shot('#canvas'))).toBe(0);
});
```
- [x] 跑 `npm run parity`。**这一步是整份计划的技术支点**：如果顶栏这个 15 个元素的小表面都做不到三判据全绿，先停下来修管线或修计划，不要往下施工。执行结果（`V-23`）：expanded / medium 两档 × 四主题，W1、W2、W3 全部一致；compact 档 W1、W2 一致，W3 按 `w3Blocked` 挂起。转绿之前被这条测试逼出来的改动有三处——定格协议摘掉 `.theming`、截图裁到比对根、spring 令牌提前移植（任务 2.1）。
- [x] **Commit**：`test(m3x): 设计对账 harness 与自检（设计稿与自身比对）`（`4cd7545`）、`test(m3x): 首个对账状态 l2.topbar 通过——移植 L2 画布顶栏`（`f8f87e9`）

**任务 1.7 几何审计函数**

**Files:** `tests/design-geometry/audit.ts`、`tests/design-geometry/audit.spec.ts`

- [ ] `audit.ts`。它会被 Playwright 按源码序列化后注入页面，所以不能引用模块作用域里的任何东西：

```ts
// tests/design-geometry/audit.ts
export type GeometryArgs = { root: string; compact: boolean; cards: ReadonlyArray<string> };
export type GeometryReport = { overlaps: string[][]; hOverflow: string[]; smallText: string[]; tinyTargets: string[] };

export function auditGeometry({ root, compact, cards }: GeometryArgs): GeometryReport {
  const scope = document.querySelector(root)!;
  const rect = (el: Element) => el.getBoundingClientRect();
  const visible = (el: Element) => {
    const r = rect(el);
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  };
  const name = (el: Element) => el.tagName.toLowerCase() + '.' + [...(el as HTMLElement).classList].join('.');
  const els = [...scope.querySelectorAll('*')].filter(visible);

  const overlaps: string[][] = [];
  const cardEls = els.filter((el) => cards.some((c) => el.matches(c)));
  for (let i = 0; i < cardEls.length; i++) for (let j = i + 1; j < cardEls.length; j++) {
    const a = rect(cardEls[i]);
    const b = rect(cardEls[j]);
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 0 && h > 0 && w * h > 4 && !cardEls[i].contains(cardEls[j]) && !cardEls[j].contains(cardEls[i])) {
      overlaps.push([name(cardEls[i]), name(cardEls[j]), String(Math.round(w * h))]);
    }
  }

  const hOverflow = els.filter((el) => {
    const s = getComputedStyle(el);
    return !/(auto|scroll)/.test(s.overflowX) && el.scrollWidth - el.clientWidth > 1;
  }).map(name);

  const smallText = els.filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12
  ).map(name);

  const tinyTargets = compact ? els.filter((el) =>
    el.matches('button, a, input, select, textarea, [role="button"], [tabindex]') && (rect(el).width < 44 || rect(el).height < 44)
  ).map(name) : [];

  return { overlaps, hOverflow, smallText, tinyTargets };
}
```

- [ ] 接进 `parity.spec.ts` 的 W3 之前：

```ts
const g = { root, compact: size === 'compact', cards: ['.node', '.big-node', '.toolcard', '.msg-user', '.msg-ai', '.gh-card', '.chg', '.stat-card', '.bubble'] };
expect(await app.page.evaluate(auditGeometry, g), 'W5 几何').toEqual(await design.page.evaluate(auditGeometry, g));
```
- [ ] `audit.spec.ts`：对 `l2.topbar` 人为制造问题，确认审计函数真的会报警。执行时四类发现各制造了一次（`V-24`）：给 `.cv-name` 加 2000px 字距 → `hOverflow` 含 `div.cv-name`；把 `.cv-logo` 绝对定位到 `.cv-name` 上 → `overlaps` 非空；`.cv-name` 字号 10px → `smallText` 含 `div.cv-name`；compact 档把 `.gearBtn` 压到 20×20 → `tinyTargets` 含 `button.icon-btn.gearBtn`，非 compact 档不查。撤掉注入的样式后报告回到全空。
- [x] **Commit**：`test(m3x): 几何审计函数并入对账，四类发现各有报警测试`。结果：`audit.spec.ts` 5 / 5；`l2.topbar` 的 12 个用例在加上 W5 之后仍全部通过（两侧审计报告相等）。

```ts
// 接进 parity.spec.ts 的 W3 之前（W5：固定装置态与 SSOT 对账，两侧审计报告必须相等）
const geometry = { root, compact: size === 'compact', cards: CARDS };
expect(await app.page.evaluate(auditGeometry, geometry), 'W5 几何').toEqual(await design.page.evaluate(auditGeometry, geometry));
```

**任务 1.8 CI 接入**

**Files:** `.github/workflows/ci.yml`

- [x] 现有 `gate` 作业在 `npm test` 后加一步 `- run: npm run test:client`。
- [x] 新增作业（比计划初稿多了最后两步：构建之后断言生产包里没有固定装置的块与字符串，把 `V-22` 变成常驻门禁）：

```yaml
  # 设计对账：App 与 design-X1-refine-412.html 逐状态比对 DOM 骨架、样式指纹、像素与几何。
  # 两侧在同机同浏览器渲染，结论与平台无关；CI 没有 .env，所以显式给 VITE_PORT。
  design-parity:
    runs-on: ubuntu-latest
    env:
      CI: '1'
      VITE_PORT: '5174'
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      # 生成物必须与设计稿一致，且设计稿的 sha256 必须与钉住的一致（计划的 SSOT 修订协议）
      - run: npm run design:check
      - run: npm run parity
      - run: npm run geometry
      # 固定装置只存在于开发态：生产包里既不留字符串，也不留孤儿块
      - run: npm run build:client
      - name: production bundle must not contain the design fixture
        run: |
          test -z "$(ls dist/assets | grep -i fixture)" || { echo "fixture chunk leaked into dist/assets"; ls dist/assets | grep -i fixture; exit 1; }
          test -z "$(grep -l -E '__design|DesignFixturePage|data-design-fixture' dist/assets/*.js)" || { echo "fixture strings leaked into dist/assets"; grep -l -E '__design|DesignFixturePage|data-design-fixture' dist/assets/*.js; exit 1; }
```

CI 里没有 `.env`，所以显式给 `VITE_PORT`。W2 在 CI 里排除 `LAYOUT_METRIC_PROPS`（§3.4）。
- [x] CI 作业要推分支之后才会在 GitHub 上跑。**推不推由用户决定**（用户约定未经要求不 push）。未推送时只能在本机做部分演练（执行记录 `V-25`）：YAML 解析、引用的脚本齐全、`design:check`、构建、产物断言、以及不带 `CI=1` 的 `parity` / `geometry`（用系统 Chrome）。完全等价的 `CI=1` 演练没有做——它要求停掉正在运行的 dev 实例并额外下载一份 chromium；Linux 上用自带 chromium 的那一次真实运行，要等推送之后才有。结果记入 `X1-412-GATE-RECORD.md`。
- [x] **Commit**：`ci: 客户端测试与设计对账进 CI，并断言生产包不含固定装置`

### 7.4 第 2 期：基座

**任务 2.1 spring 引擎**（已于任务 1.6 期间提前完成，提交 `2347c31`——第一条对账状态缺它无法转绿：设计稿启动时把预计算的 `--sp-*` 写进 `:root`，App 没有，`transition-timing-function` 就对不上）

**Files:** `src/m3x/motion/spring.ts`、`tests/design-parity/motion.spec.ts`

- [ ] **Step 1：写失败的测试。** 在 Playwright 里打开 SSOT，`page.evaluate` 调用它的 `springLinear`，与 `import` 进来的移植版逐字节比较：

```ts
// tests/design-parity/motion.spec.ts —— W4 动效一致（第一步）：springLinear 与设计稿逐字节一致，且 App 的根元素真的装上了这些令牌
import { test, expect, type Page } from '@playwright/test';
import { openDesignPage, SSOT_URL } from './harness';
import { springLinear } from '../../src/m3x/motion/spring';

const CASES: Array<[number, number, number]> = [[1600, 0.8, 240], [650, 0.82, 520], [320, 0.88, 700], [1400, 1, 300]];
// SSOT L1845–1850 写到 :root 上的六个令牌
const ROOT_TOKENS = ['--sp-fast', '--sp-fast-d', '--sp-def', '--sp-def-d', '--sp-slow', '--sp-slow-d',
  '--ef-fast', '--ef-fast-d', '--ef-def', '--ef-def-d', '--ef-slow', '--ef-slow-d'];

const rootTokens = (page: Page) => page.evaluate((names: string[]) => {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(names.map((name) => [name, cs.getPropertyValue(name).trim()]));
}, ROOT_TOKENS);

for (const [k, zeta, dur] of CASES) {
  test(`springLinear(${k}, ${zeta}, ${dur}) 与 SSOT 逐字节一致`, async ({ browser }) => {
    const page = await openDesignPage(browser);
    const expected = await page.evaluate(([k, z, d]) => (window as any).springLinear(k, z, d), [k, zeta, dur]);
    expect(springLinear(k, zeta, dur)).toBe(expected);
  });
}

test('App 的根元素装上了与 SSOT 相同的 spring / effects 令牌', async ({ page, browser }) => {
  const design = await openDesignPage(browser);
  const expected = await rootTokens(design);

  await page.goto('/m3x.html');
  await page.waitForSelector('#app > #canvas');
  expect(await rootTokens(page)).toEqual(expected);
});
```

- [ ] **Step 2：** 确认失败（模块不存在）。
- [ ] **Step 3：** 把 L1835–1851 逐字符移植成 `export function springLinear(k: number, zeta: number, dur: number): string`，并导出启动时写入 `--sp-*` / `--ef-*` 变量的 `installSpringTokens(root: CSSStyleDeclaration)`。
- [ ] **Step 4：** 测试通过。
- [ ] **Step 5：Commit**：`feat(m3x): 移植 springLinear 动效令牌`

**任务 2.2 形变 loader**（已完成，见本节末的执行记录）

**Files:** `src/m3x/motion/morph.ts`、`tests/design-parity/morph.test.ts`

- [x] `morph.ts` 移植 `shapePts`、`SH`、`SEQ`、`morphPath`（L1853–1864）。设计稿里是 **5 种**形状（circle、squircle、softburst、cookie9、flower6），不是计划初稿写的 6 种。
- [x] 测试：把设计稿那段源码按标记（`function shapePts(` 到 `function morphFrame(` 之前）从 HTML 里原样取出，放进 `node:vm` 执行，再与移植版比较——SEQ 一致；5 种形状各 36 点逐点一致；相邻形状 `t ∈ {0, 0.25, 0.5, 0.75, 1}` 的路径逐字节一致。共 31 条，跑在 vitest 里（26 毫秒）。
- 为什么不用“设计稿页面现算黄金值”（`V-26`）：那是让设计稿的函数在 Chrome 的 V8 里算、移植版在 Node 的 V8 里算。两个引擎版本不同，`Math.cos` 的末位会差 1 ulp（实测 `4.799182234681607` 对 `…606`），跨引擎比较会把引擎差异误报成移植错误。`springLinear` 那组之所以没露出来，是因为它输出前先 `toFixed(4)` 取了整。
- `morphFrame` / `morphMount` 是 rAF 循环，放进组件，由对账的定格帧覆盖（任务 5.6）。
- [x] **Commit**：`feat(m3x): 移植形变 loading indicator 的几何算法`

同任务 2.1 的节奏：`src/m3x/motion/morph.ts` 移植 `shapePts`、`SH`、`SEQ`、`morphPath`（L1853–1864）；测试用同样的“SSOT 页面现算黄金值”手法，对 `SH` 的 6 种形状各取 36 点、对相邻形状取 `t ∈ {0, 0.25, 0.5, 0.75, 1}` 比较路径字符串。`morphFrame` / `morphMount` 是 rAF 循环，放进组件，由对账的定格帧覆盖（任务 5.6）。Commit：`feat(m3x): 移植形变 loading indicator 的几何算法`。

**任务 2.3 主题引擎**（已完成，见下）

**Files:** `src/m3x/theme.ts`、`src/m3x/context/M3xThemeContext.ts`（上下文与 `useM3xTheme`）、`src/m3x/context/M3xThemeProvider.tsx`（组件）、`src/m3x/main.tsx`、`tests/design-parity/states.ts`、`src/shared/userSettings.ts`、`src/m3x/tests/M3xThemeContext.test.tsx`、`tests/design-parity/theme.spec.ts`

- [x] 类型落在 `src/m3x/theme.ts`：`M3xTheme`、`THEMES`、`normalizeTheme`、`applyThemeToDocument`；`tests/design-parity/states.ts` 的 `Theme` 改为它的别名，固定装置页的 `THEMES` 也从它引入（原来两处各写了一份字面量）。
- [x] `setTheme` 照 L2759–2766：写 `<html data-theme>`；**换主题时** body 加 `.theming`、420ms 后移除。首帧不播过渡——这条有专门的断言，执行时它抓到过一个真实缺陷（用 state 做“首次不播”标记会在挂载后再触发一次过渡，改成只在 effect 里读写的 ref）。
- [x] 持久化走现有的偏好存储（`writeUserPreference('theme', t)`）。读取时迁移旧值：`light` / `dark` / `system` 一律变成 `spring`（`DEC-03`）。两条边界：只有“旧值被迁移”才回写存储；从未设置过时**不写**——不是用户在本设备上做的选择，不该覆盖别的设备。
- [x] `UserPreferences['theme']` 的类型从 `'light' | 'dark'` 扩为也含四套新主题（旧壳留下的值与新壳写入的值并存到第 10 期）。
- [x] 测试：`M3xThemeContext.test.tsx`（vitest，假定时器）六条——归一化、合法值采用且不回写、旧值迁移并回写、从未设置不写、`setTheme` 的 `.theming` 420ms、别处写入的偏好会跟上；`theme.spec.ts`（真实入口）五条——四套主题下首帧即 `data-theme` 且根令牌 `--primary` 与 SSOT 相同、旧的 `dark` 被迁移并写回。计划初稿写的是“三档 × 四主题”，但主题与档位无关，档位维度由对账矩阵覆盖，这里不重复。
- [x] **Commit**：`feat(m3x): 四主题引擎与旧偏好迁移`

**任务 2.4 尺寸引擎**（已完成，见下）

**Files:** `src/m3x/shell/useWindowSize.ts`、`src/m3x/App.tsx`、`tests/design-parity/size.spec.ts`

- [x] 按 L2785 建 `useSyncExternalStore`（`useWindowSize`），真实外壳用它把 `data-size` 写到 `#canvas`。三条媒体查询逐条照搬，先命中者胜。SSOT 的 `userPicked`（手动切档）是稿架行为，不移植；固定装置页的档位来自 URL，不走这个 hook。
- [x] 测试在真实浏览器里做（`matchMedia` 不用 mock）：八个宽度含全部边界值——390、599、**600** → compact；601、760、1023 → medium；1024、1440 → expanded；外加一条“窗口跨过断点时实时换档，不用刷新”。
- **一处修正**：计划初稿的期望写的是“600 → medium”，与设计稿的可执行代码不符。L2785 是 `(max-width:600px)` → compact，600 整属于 compact；全局约束 G-Size 写的也是“compact ≤600px”。M3 的文字口径是 Compact < 600，相差这 1 像素——按 `DEC-07` 以设计稿代码为准，测试与实现都按 600 → compact。
- [x] **Commit**：`feat(m3x): 三档窗口档位引擎`

**任务 2.5 字阶、图标、按钮与菜单基元（D14）**（已完成，见下）

**Files:** `src/m3x/ui/{cx.ts,Icon.tsx,Btn.tsx,Menu.tsx,StatusChip.tsx}`、`src/m3x/chat/ModelMenuAnchor.tsx`、`src/m3x/overlays/ConfirmDialog.tsx`、`src/m3x/fixture/{states.tsx,DesignFixturePage.tsx}`、`tests/design-parity/states.ts`、`tests/design-parity/harness.ts`

- [x] `Icon`：`<Icon id="i-search" size={18} />` → `<svg class="ic s18"><use href="#i-search"/></svg>`，与 SSOT 里的写法逐属性一致。
- [x] `Btn`：变体 `.btn-filled / .btn-tonal / .btn-outlined / .btn-text / .btn-err`，尺寸 `.sm`（L376–386）。按压 shape morph 全在切片的 `.btn:active` 里，组件不加逻辑。
- [x] `Menu` 一族：`Anchor`（`position:relative` 的定位容器）、`Menu`（`.menu`，`up` / `right` / `open`）、`MenuItem`（`.mi`、`.sel`、`.danger`、`.mi-sub`）、`MenuLabel`、`MenuSeparator`（L446–463）。勾选图标 `.ck` 是**可选**的 `checkable`：模型、推理力度、权限模式这类可勾选的菜单才有，动作菜单（打开节点、重命名…）的 DOM 里没有它。`StatusChip`：`.statuschip.ok / .off / .warn`。
- [x] 两个实例，用来把基元拉进对账：`ModelMenuAnchor`（composer 上的模型 chip + 模型 / 推理力度菜单，L1311–1322，纯展示）与 `ConfirmDialog`（`#dlgConfirm`，L1671–1678）。固定装置的每个状态拆到 `src/m3x/fixture/states.tsx`。
- [x] 对账状态扩到 `l0.chat.menu-model` 与 `ov.confirm`，三档 × 四主题各 12 个用例。结果：`ov.confirm` 12 / 12；`l0.chat.menu-model` 的 W1、W2、W5 在三档下全部一致，W3 在 expanded 与 compact 通过、在 medium 按原因挂起（见下）。
- **这条对账逼出来的 harness 改进（`V-28`、`V-29`）**：
  - *截图裁剪取并集矩形*：菜单是绝对定位在 chip 上方的，不在 chip 所在元素的布局盒里，只按根的矩形裁会把菜单裁掉。
  - *隔离截图*：只看某个组件的状态，把根以外的元素设为不可见、祖先的背景设为透明，用透明底截图，只比较两侧实际画了东西的像素。不这样做的话，圆角之外、阴影落处透出来的都是背后的内容（设计稿里有转录和星座，固定装置里还没有），永远对不上——确认对话框在隔离前差 0.59%，隔离后 0。
  - *`l0.chat.menu-model` 在 medium 的 W3 挂起*：设计稿的工具条里模型 chip 前面还有四个 chip，所以它靠右；固定装置里目前只有这一个 chip，落在行首，向上展开的 240px 菜单伸出了屏幕左缘，两侧裁剪区宽度不同（239 对 169）。整条工具条随第 5 期的 composer（任务 5.7）进来后解除。
- [x] **Commit**：`feat(m3x): 按钮、菜单与图标基元（D14），并以模型菜单与确认对话框两个状态对账`

**这条对账还查出了设计稿的两个缺陷**（已按 §5.3 第 8 项在 CP2 批准并回写 SSOT；当时的第三项"没有给 #modelChip 绑触发脚本"在 CP2 执行期核实为误判——SSOT 的通用 anchor 绑定（L2569–2576）本就覆盖它，点 chip 即开合，无需改脚本，详见登记表 PROP-003）：

- **expanded / medium 下模型菜单不可见。** 给 `#modelMenu` 加上 `.open` 之后它是 `display:block`、矩形 240×345 也在，但可见性取样 0 / 140——被 `.comp-tools{overflow-x:auto}`（L409）整块裁掉了（菜单向上展开，完全在工具条的盒子之外）。设计稿里没人发现，是因为这个展开态从没被真正打开过。
- **compact 下模型菜单左缘伸出内容区。** 412 专项层把工具条改成了 `overflow:visible`（L953），菜单可见（取样 98 / 140），但右对齐 + 最小宽 240 使它的左边缘伸出内容区约 60px（实测 menuLeft −6，内容左缘 63）。

**任务 2.6 偏差登记表建档**（已完成，见下）

**Files:** `design-proposals/m3x/X1-412-DEVIATIONS.md`（新建）、`tests/design-parity/deviations.ts`、`tests/design-parity/deviations.test.ts`、`tests/design-parity/parity.spec.ts`

- [x] 按 §3.8 建表。首批 **12 条已批准**（DEV-001～012）：稿架替身 10 条（H1～H7 与 `DEC-08`）、平台必需 1 条（视口 meta，`DEC-12`）、SSOT 修订 1 条（“缩为气泡”的文案，`DEC-09`）；另有**待用户决定**一节（PROP-001～003：模型菜单的两个缺陷、菜单的触发方式），这一节的条目不能用于豁免。
- [x] 对账测试只接受登记表里**已批准**的编号：`parity.spec.ts` 在模块加载时读表并校验每个状态的 `exempt`，引用了没登记的编号或还在“待…”里的编号，整个文件都跑不起来。`deviations.test.ts` 六条（已批准可豁免、未登记被拒、待批准被拒、表能读出、编号不重复、“待…”读成未批准）；另用两处变异实测过：`DEV-404` 与 `PROP-001` 都被拒且报错指明原因。
- **一处更正**：我一度把“给模型菜单加触发脚本”记成 CP1 已批准，但计划里并没有这一条——那是执行中的裁定。已改到“待用户决定”（PROP-003），请你在 CP2 追认。
- [x] **Commit**：`docs(m3x): 偏差登记表，并由对账测试强制`

**任务 2.7 第一批回填补稿 → 检查点 CP2**

回填分三批。第一批是“不实现就没法正常用产品”的 8 项，必须先补；第二批随第 5–7 期的各表面一起补（C03–C09、C11–C17、C19、C20、C22、C23、C26、C27）；第三批是安全区（C25），随第 8 期。

对每一项：用 SSOT 的切片和基元做一张静态补稿件 `design-proposals/m3x/design-X1-412-sup-<编号>.html`，只画这一个状态。补稿件确认之前，对应的任务不开工；如果它卡住了某一期的验收，先用最接近的 SSOT 基元做临时实现，并在偏差登记表里登记为“回填前临时实现”，确认后替换。

| 编号 | 补什么 |
|---|---|
| C24 | 空态：0 个项目的 L2、0 会话的 L1、未选中会话的 L0、空的转录 |
| C01 | CLI 会话面的工具节点与 L0 pane、顶栏控件 |
| C02 | 空会话的模型 / Provider 选择器 |
| C10 | AskUserQuestion 与 MCP 问卷面板 |
| C21 | 首账户初始化 |
| C28 | 新建项目向导 |
| C18 | 会话管理（归档、星标、最近、搜索、恢复）的入口与画面 |
| C29 | 新项目的星座落位 |

- [x] 补稿件经 `npm run design:extract -- --accept-ssot` 纳入切片表与基准。（执行记录 2026-11-28）
- [x] **CP2：用户逐项确认或打回。**（2026-11-28 全部批准：8 项补稿 17 状态 + PROP-001～003；无打回项。）
- [x] **Commit**：`design(m3x): 第一批阻塞项回填补稿`（`678f1ad`）+ CP2 落地提交（见门禁记录第 2 期行）

**任务 2.7 执行记录**（与计划原文的三处偏差，都已在 CP2 上向用户说明并获认可）：

1. **八项一张稿，不是八张。** 计划原文写"每项一张 `design-X1-412-sup-<编号>.html`，只画一个状态"；实际做成一张自包含页 `design-X1-412-sup-01.html`，`#canvas[data-sup="…"]` 切 17 个状态。理由：这批状态共用同一套基座 DOM（同一画布/星座/L0），拆八张会产生八份会漂移的转录。§7.5 各期表里的"补稿件状态"对账时经 `ParityState.designUrl` 打开它。
2. **补稿件本身是事实源，不回灌 SSOT。** 计划原文"确认后按计划 §5.2 并入 design-X1-refine-412.html"——但补稿件的底是 SSOT **渲染后**的 DOM 快照，回灌会与 SSOT 自己的渲染脚本重复。§5.2 本就写明"修改 SSOT（**或新增补稿件**）"，走的是后一条通道：SSOT 保持不动，补稿件经 extract 纳入基准（`s22-sup.css`，按 `<style id="sup">` 标记定位切片；稿架规则混入即失败），sha256 与 SSOT 一起钉进 `ssot-pin.json`。无损校验（slices.spec）扩展为"SSOT 规则 + 补稿 sup 段规则 − 稿架规则"。
3. **补稿件先查出一个自身缺陷再入库。** C24 的"项目无会话"状态只写了 CSS 没写标记（`.sup-empty-sess` 无对应元素），该状态原本渲染为空白；已补空态卡片并隐藏矛盾的数量筛选条。17 状态逐一经真实浏览器键验（特征元素可见、层级路由正确、三档切换正常、零控制台错误）后才提交。

PROP-001/002 的 SSOT 修订与 PROP-003 的核实结论见 §5.3 第 8 项与登记表。对账管线为补稿件新增的能力：`harness.ts` 的 `designUrl` + 全局 `openSup(id)` 驱动；`sup-states.spec.ts` 把 17 个状态锁住（状态清单与锁定清单不一致即报警）。

**任务 2.8 第 2 期收尾**

- [ ] `npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity && npm run geometry`。
- [ ] `git fetch origin && git rebase main`，重跑上面的命令。
- [ ] 结果记入 `X1-412-GATE-RECORD.md`。

### 7.5 第 3–10 期：范围、来源与完成判据

从第 3 期起，每期开工前先把下表展开成子计划（§7.13），再施工。下表锁定的是每期的**范围**（做到哪儿为止）、**来源**（DOM 和逻辑以哪里为准）和**判据**（怎样算完），子计划只能在其内细化，不能改这三样。

**第 3 期：外壳**（N01、N04、N12）——施工完成（2026-11-29；CP3 裁定已落地并于 2026-11-30 终验，见门禁记录 CP3 节与终验节：6 个压力档 fixme 随 PROP-004/005 修订解除（geometry 24/24）、首帧钉改相对口径后转正、test:client 982 例首次干净全绿；parity 仅余 W4 zoomHide 墙钟定时器漏洞的 2 例（已在本机实证，修复方案随 CP4 裁定）。CP3 肉眼验收 half 仍待用户）

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 3.1 视图模型与映射 | `viewmodels.ts`：`ConstellationVM`、`NodeVM`、`ToolVM`，字段同 L1893–1913 | `Project`、`ProjectSession`（`types.ts:188-227`）、`attentionSessionIds` | — | §4.4 每条映射规则一个单测；演示数据经映射后与 `demo-data.json` 逐字段相等；accent 与坐标走现有偏好存储（`writeUserPreference`，服务端同步），不改数据库；新项目的落位规则（`DEC-05`，按 C29 补稿件）有单测 |
| 3.2 世界渲染 | `World.tsx`、`Constellation.tsx`、`Node.tsx`；DOM 以 `renderWorld()`（L1976–2008）和 `nodeHTML()`（L1919–1934）为准 | `useProjectsState` 提供项目与会话 | `l2.world` | W1–W3、W5 通过 |
| 3.3 星尘 | `Stars.tsx`、`motion/seededRandom.ts`；算法同 L2882–2891 | — | （含在 `l2.world`） | 重渲染不跳变的单测；reduced-motion 下不渲染 |
| 3.4 节点菜单、FAB Menu、新建会话 | `bindNode`（L1935–1963）、`bindFab`（L2280–2293）、新建规则（`newSessionNode` L2294–2310） | 重命名与删除的保存逻辑从 `useSidebarController.ts` 抽成纯函数复用 | `l2.node-menu`、`l2.fab-menu` | 对账通过；可达性测试 N01 |
| 3.5 缩放状态机、trail 与 URL | 逐函数移植 L2147–2256 | `useProjectsState` 的选中项目 / 会话 | `l1.project`、L0 壳 | 对账通过；§4.3 五种 URL 各一条路由测试；浏览器后退逐层退出；W4 定格帧：L2→L1、L1→L0 及其逆过程，用 `document.getAnimations()` 把过渡暂停在 t = 0 / 180 / 360 / 540 / 720ms 五帧，两侧像素一致 |
| 3.6 L1 项目星座 | DOM 以 `renderL1()`（L2175–2205）为准 | — | `l1.project` | 对账通过 |
| 3.7 L0 壳、dock 与键盘 | `setPane`（L2258–2262）；`#dock` 五钮与 `updateDock`（L2263–2277）、dock FAB Menu（L1542–1547）；键盘与 Esc 链（L2855–2878）；六个 pane 先放空容器 | — | compact 下的 `l0` 壳 | 纯键盘路径测试：画布 → 项目 → 会话 → Esc 逐层退出；⌘K、Ctrl+Shift+`、Ctrl+Shift+F；dock 高亮随层级与面板变化 |
| 3.8 压力装置态 | `fixture/stress.ts`：单项目 50 / 200 会话、超长标题、英文、emoji | — | （无 SSOT 对照） | 三档下 W5 四类发现为 0；200 会话时 L2 首帧 < 100ms |
| 3.9 空态 | 按 C24 补稿件 | — | 补稿件状态 | 对账通过；可达性：0 项目时能走到“新建项目” |
| 3.10 收尾 | 子计划、门禁、rebase、记录、**CP3** | | | |

**第 4 期：轨道与预览**（N02、N03）——施工完成（2026-11-30；4.1/4.2/4.3 于 `09e6fdf` / `78fee4b` / `9c69490`，收尾见门禁记录第 4 期行。2026-11-30 双代理独立审计：4.1–4.3 通过、接线登记表 6/6 实证、无 P0；CP4 裁定③的 C30 App 侧接线为审计唯一 P1，随收尾在本集成树补做）

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 4.1 Medium 轨道视图 | `renderOrbit`（L2098–2127）、`orbitDetail`（L2128–2140）、轨道拖动（L2141–2146） | — | `l2.orbit-detail` | 对账通过 |
| 4.2 Expanded 预览环 | L2059–2095 | — | `l2.preview-ring` | 对账通过；W4 定格帧：悬停后 0 / 100 / 250ms 三帧像素一致 |
| 4.3 拖动重排与长按 | `onNodeDown`（L2010–2038）、`armLongPress`（L2040–2057）；松手后把 `nx, ny` 存回偏好 | — | 拖动中与回弹各 1 帧 | px ↔ % 换算单测；仅 expanded 可拖、仅 compact 长按 |
| 4.4 收尾 | 门禁、rebase、记录 | | | |

**第 5 期：Chat**（R01–R05；与第 6、7 期可并行）——**对账侧完成、产品接线未完成**（2026-12-06 核对）：5.1–5.10 的对账状态全部通过；真实会话里还缺——权限横幅与问答 / elicitation 面板（5.4）、工具卡（5.3）、思考指示器（5.6）、排队 / 转向 / 定时 / 附件（5.5）、空转录与断线提示（5.9）、第二批补稿 12 项与 C02 选择器（5.10 / 5.2）。归「Chat 产品接线批」，见 GATE-RECORD「预裁落地」节与 `X1-412-HANDOFF.md`

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 5.1 Markdown 管线 | `.md` 的 DOM 以 SSOT 转录（L1184–1250）为准 | `StreamingMarkdown`、`Markdown` 原样复用；语法高亮主题从 SSOT 代码块令牌派生，替换注入的 `cc-syntax-theme`（`Markdown.tsx:215-222`） | （含在 `l0.chat`） | 对账通过；`streamingMarkdown*.test.ts` 等既有测试不动且全绿 |
| 5.2 转录行 | `msg-user`（复制、编辑并重发、fork）、`msg-ai`、加载更早（L1175–1252）；空会话时渲染 C02 的模型 / Provider 选择器（按补稿件） | `MessageComponent` 的逻辑分支、`useChatSessionState` 的滚动与分页 | `l0.chat`、`.hover-actions`、`.copied`、C02 补稿件状态 | 对账通过 |
| 5.3 工具卡 | `.toolcard` 全家族、diff、Checklist + wavy、分组、`.plan-card`（L306–360） | `toolConfigs.ts` 的每种 `input.type` 映射到一种变体；`ToolRenderer`、`ToolGroupContainer` | `l0.chat.tool-open` | 对账通过；`toolConfigs` 里每个已注册工具都有变体（单测遍历注册表） |
| 5.4 权限横幅与交互式面板 | `.permcard`（L361–374、L1258–1270）；C10 面板按补稿件 | `PermissionRequestsBanner`、`AskUserQuestionPanel`、`McpElicitationPanel` 的逻辑 | `l0.chat.perm` | 对账通过；`permissionPromptReplay` 等既有测试全绿 |
| 5.5 排队、转向、定时、附件 | `.qcard`、`.steer-card`、`.att-row`、`#schedMenu` | `useChatComposerState.ts:1189-1322`、`useScheduledMessages`、`useDropzone` | `.queue`、`.steer`、`.attach`、`.menu-sched` | 对账通过；`composerQueuedFollowUps`、`composerSteering` 既有测试全绿 |
| 5.6 思考指示器 | 形变 loader + 计时 + 停止（L387–394、L2472–2479） | 替换 `ActivityIndicator` | `l0.chat.thinking` | 对账通过；W4 定格帧 |
| 5.7 Composer | `inputcard`、`comp-tools`、chips、split button、三个菜单（L1275–1335） | `useChatComposerState.ts:1453-1508` 的全部键盘规则原样保留 | `.menu-slash`、`.menu-model`、`.menu-perm` | 对账通过；Tab 循环权限模式、Ctrl/Cmd+Enter、Shift+Enter、输入法守卫各一条测试；en 语言下 composer 工具条在 394 宽无溢出（W5） |
| 5.8 消息动作与 `/cost` | `msg-actions`、`copy-seg`、`#dlgCost` | `MessageCopyControl`、`showCostModal` | `ov.cost` | 对账通过 |
| 5.9 异常与瞬态 | WS 断线（C15）、会话 404、工具出错、加载中、空转录（C24）；500+ 条消息的转录 | `WorkspaceConnectionStatus`、`useSessionStore` 的 `status = 'error'` | C15 补稿件状态；其余为压力装置态 | 断线时不出现在任何一档下互相遮挡；长转录滚动不掉帧（`transcriptStreamingRerenders` 既有测试全绿） |
| 5.10 第二批补稿（Chat 部分）并施工 | C03–C09、C11–C16 | — | 各补稿件状态 | 每项对账通过 |
| 5.11 收尾 | 门禁、rebase、记录、**CP4** | | | |

**第 6 期：工具面**（R06–R09；与第 5、7 期可并行）——**6.1 / 6.3 / 6.4 / 6.5 / 6.6 / 6.7 完成，6.2 与 6.8 未完成**（2026-12-06 核对）：终端、文件、Git 已接真实数据；CLI 会话面（6.2）只做到固定装置、产品未挂载（入口按方案 B）；第二批补稿 C19 / C20 / C26 / C27（6.8）草案已批准、未施工；看板 Issue 详情与三个表面的反馈未接产品

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 6.1 Terminal v2 | 标签条、状态点、picker、搜索条、空态（L464–497、L2587–2650）；重开环形倒计时（`startRing` L2627–2640） | `TerminalPanel`、`useShellRuntime`、`useTerminalSearch`；xterm 主题从 `.tmbody` 令牌派生 | `l0.term`、`.term.search`、`.term.reopen`、`.term.empty` | 对账通过；`terminalPanel.test.tsx` 全绿；`shellTerminalTheme.test.ts` 改为断言新主题 |
| 6.2 CLI 会话面 | 按 C01 补稿件 | `Shell.tsx`、`ShellHeader.tsx`、`StandaloneShell.tsx` | 补稿件状态 | 对账通过；断开 / 重启 / 绕过开关（仅 claude）可达 |
| 6.3 Files 与编辑器 | 树 + 编辑器布局、`.ed-back` 返回流（L498–527、L1344–1390、`data-files`） | `FileTree`、`EditorSidebar`；CodeMirror 主题从 `.ed-code` 令牌（L521–523）派生 | `l0.files` | 对账通过；compact 下 树 → 文件 → 返回 路径测试 |
| 6.4 Git 四视图 | connected button group、更改、提交框、AI 提交、历史、分支、worktree（L528–571、L2652–2684） | `useGitPanelController`；`generateCommitMessage`（`:612-638`）首次接上 UI | `l0.git.*` 四个视图、`.git.commit` | 对账通过；C20 弹窗按补稿件 |
| 6.5 GitHub 看板 | `ghRender`（L2688–2723）、Load 的 wavy、Issue 对话框 | `GithubBoardPanel`、`useGithubIssuesColumns` | `l0.board`、`.board.loading`、`ov.issue` | 对账通过；`githubBoardPanel.test.tsx` 全绿 |
| 6.6 Stats 与插件节点 | D21；`.tool-node.dashed` 泛化给其它插件（C26） | 插件的服务端 `/stats` 接口（`DEC-10`）；`PluginTabContent` | `l0.stats` | 对账通过 |
| 6.7 大数据量 | 30+ 变更、200+ 提交、2000+ 节点的文件树 | — | 压力装置态 | W5 为 0；`RECENT_COMMITS_LIMIT = 50` 等既有上限行为不变 |
| 6.8 收尾 | 第二批补稿（工具面部分：C19、C20、C26、C27）、门禁、rebase、记录 | | | |

**第 7 期：设置与覆盖层**（R10、R11、N06、N11；与第 5、6 期可并行）——**7.1–7.7 完成，7.8 后半与 7.9 未完成**（2026-12-06 核对）：⌘K 四模式（7.8 后半）未做；C17 / C22 / C23（7.9）草案已批准、未施工；设置里若干动作、worktree 对话框、项目重命名仍是占位

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 7.1 对话框体系 | `.dialog-layer`、`.dlg`、`.dlg-scrim`、`.dlg-actions`（L656–665） | `Dialog.tsx:125-157` 的焦点陷阱、Esc、滚动锁 | `ov.confirm`、`ov.worktree` | 对账通过；Tab 焦点不出对话框 |
| 7.2 设置 8 个分区 | `.set-nav`、`.set-main`、`.set-sec`、`.set-row`、主题卡、`.switch`、`.tfield`、`.m3-select`、`.pillbar`、`.seg2`（L667–719）；DOM L1562–1668；行为 L2724–2756 | `useSettingsController` 与各 tab 原样接上 | `ov.settings.*` 八个 | 对账通过；§1.6 指出的三份分区清单不一致与 `VALID_TABS` 过期一并修正，各有单测 |
| 7.3 确认、worktree、Issue、`/cost` 对话框 | `#dlgConfirm`、`#dlgWorktree`、`#dlgIssue`、`#dlgCost` | `SidebarModals` 的删除逻辑、`NewWorktreeModal`、`GithubIssueDetailModal` | 各自状态 | 对账通过 |
| 7.4 登录与首账户初始化 | `#scrLogin`（L720–736）；初始化按 C21 补稿件 | `AuthContext`、`LoginForm`、`SetupForm` | `ov.login`、补稿件状态 | 对账通过；开启“需要登录”后流程可达 |
| 7.5 统一反馈 | `.snackbar`（L737–741、L1884） | 替换 `FileTree.tsx:38-53` 的 toast 与 4 处原生 `window.confirm` | `ov.snackbar` | 对账通过；`grep -rn "window.confirm" src` 为 0 |
| 7.6 新建项目向导 | 按 C28 补稿件 | `ProjectCreationWizard.tsx` | 补稿件状态 | 对账通过 |
| 7.7 ⌘K 空间搜索 | `buildPalette`、`paletteFilter`、`togglePalette`（L2791–2845） | 现有面板的数据源（操作、设置直达、Git、会话、文件、提交、分支） | `ov.palette` | 对账通过；回车直达、子串过滤 |
| 7.8 会话管理的归宿 | 按 C18 补稿件 | `useSidebarController` 的归档、恢复、星标、搜索逻辑 | 补稿件状态 | 对账通过；每项能力一条可达性测试 |
| 7.9 收尾 | 第二批补稿（设置与覆盖层部分：C17、C22、C23）、门禁、rebase、记录 | | | |

**第 8 期：412 专项与 Bubbles**（N05、N06 的交互部分）——未开工；开工参数见 GATE-RECORD「预裁落地」节与 `X1-412-HANDOFF.md`（8.5 按触控两档验收并撤 allowlist、兼做对话框自动聚焦；8.8 含对比度验收线）

s21 切片从第 1 期起就整体移植了，所以 412 的**样式**随各表面出现而自动到位；本期补的是 412 独有的**行为**，以及把三档放到同一标准下总扫一遍。

| 任务 | 范围与 SSOT 行号 | 代码来源 | 对账状态 | 完成判据 |
|---|---|---|---|---|
| 8.1 星座轨道条 | `buildRail`、`spy`（L2913–2953） | — | `l2.rail-scrolled` | 对账通过；滚动联动高亮与点击跳转测试；解除 `l2.topbar` 在 compact 的 W3 挂起（删掉 `states.ts` 里的 `w3Blocked`，实测差异应从 6.7% 降到门槛以内） |
| 8.2 全屏设置 | 分区药丸点击后滚到可见（L2964–2970） | — | compact 下的 `ov.settings.*` | 对账通过 |
| 8.3 composer 两行与 trail 省略 | 核对 s21 的条件选择器（如 `.anchor:has(#modelChip)`）在新 DOM 下成立 | — | compact 下的 `l0.chat.*` | 对账通过 |
| 8.4 Bubbles | `waveRingPath`、`makeBubble`、拖动、磁吸、`enterBubbles`、`exitBubbles`、`killBubble`（L2323–2418） | — | `bubble.mode` | 对账通过；拖到顶部边缘关闭、两气泡靠近成组的行为测试 |
| 8.5 触控目标 | 触控与无障碍补丁（L2972–2985） | — | 压力装置态 | 视口 360 / 394 / 430 三档下 `tinyTargets` 为 0（两档口径：默认 44×44，SSOT 画成 40px 的次级控件族 40×40；工具面行族补到 ≥ 40px——CP5 议程⑬，2026-12-06 预裁） |
| 8.6 安全区 | 按 C25 补稿件写 `o02-safe-area.css` | — | （env 为 0 时不影响对账） | 模拟 insets（注入 CSS 变量）时顶栏与 dock 不被遮挡 |
| 8.7 三档同权总扫 | 矩阵全部状态在 compact 下重跑 | — | 全部 | 412 不再是事后补丁：任何状态在 compact 下与 expanded 同标准通过 |
| 8.8 减弱动效、缩放、朝向 | L756、L1883 | — | — | reduced-motion 下动画与过渡时长为 0.01ms；200% 缩放下无横向溢出；横竖屏切换不丢状态；承载文字的原语在四个主题里对比度 ≥ 4.5:1（CP5 议程⑭，2026-12-06 预裁） |
| 8.9 收尾 | 第三批补稿（C25）、门禁、rebase、记录、**CP5** | | | |

**第 9 期：回填收尾**

- [ ] 逐项核对 C 表 29 项：要么已按补稿件施工并通过对账，要么在偏差登记表里有用户签字的“不 做 / 延后”。
- [ ] 功能对账表 N、R、X 各行全部有可达性测试（§8）。
- [ ] 门禁、rebase、记录、**CP6**。

**第 10 期：切换与清理**

| 任务 | 做什么 | 完成判据 |
|---|---|---|
| 10.1 入口互换 | `index.html` 的内容换成 `m3x.html` 的；删除 `m3x.html` 与 `vite.config.js` 里的临时 input | `/` 是新界面；`npm run build` 的 `dist/` 里没有 `m3x.html` |
| 10.2 删除旧代码 | `src/modules/**` 的旧展示组件、`src/shared/ui/*`、`src/index.css`、Tailwind、`ThemeContext`、`DarkModeToggle`；同步删除或改写它们的测试 | §8 的残留检查全部为 0；`npm run test:client` 全绿 |
| 10.3 外壳文件 | `public/manifest.json` 的 `theme_color` / `background_color` 对齐 spring 令牌；`<html lang>` 随语言切换；README 写明浏览器下限（`color-mix()`、`:has()`、`linear()`、`dvh`） | 构建产物检查 |
| 10.4 文档 | 更新 `docs/` 与 `README.md` 里描述 UI 的段落 | 无过期描述 |
| 10.5 真实后端冒烟（手动） | 在 worktree 实例上按清单走一遍：新建项目（指向 worktree 目录）→ 新建会话并发一条消息 → 权限横幅出现并批准 → 工具卡展开 → 排队与转向 → 终端新建 / 关闭 / 重开 → Git 提交 → 看板加载 → 设置每个分区保存 → 窄窗口下重复以上 → ⌘K | 清单逐项打勾 |
| 10.6 终验 | 全部门禁 + 最终对账报告 | §8 全部勾选，**CP7** |
| 10.7 合并 | rebase `main`；经用户同意后再推送、开 PR | CI 两个作业绿 |

### 7.6 子计划规则

第 3–10 期每期开工前写一份子计划，存到 `design-proposals/m3x/plans/X1-412-phase-<n>.md`，规则：

1. 把 §7.5 对应期的表逐任务展开：Files、Steps（写失败测试 → 跑一遍确认失败 → 最小实现 → 通过 → commit）、Interfaces（Consumes / Produces）。
2. 每个新状态给出 `designSetup`、`fixture`、`interact` 三段脚本的具体内容。
3. 用 writing-plans 的自审清单过一遍：范围覆盖、占位符扫描、类型一致性、Review Focus。
4. 经用户确认后执行。子计划不得改 §7.5 锁定的范围、来源、判据；要改，先改本计划。

### 7.7 并行施工规则

第 5、6、7 期并行时：

- 每个表面只在自己的目录下写文件（`src/m3x/chat/`、`src/m3x/tools/`、`src/m3x/settings/`、`src/m3x/overlays/`）。
- 共享文件只有四个，**只允许追加**：`tests/design-parity/states.ts`（追加状态）、`src/m3x/viewmodels.ts`（追加类型）、两份 i18n 语言包（追加键）、`X1-412-DEVIATIONS.md`（追加行）。
- 每个表面独立通过自己的对账状态后才算完；合并到集成分支后由集成者跑一次全量。

### 7.8 规模

不给日历估算——它取决于执行方式和补稿评审的节奏。相对规模：第 1、2、4、8、10 期中等；第 3、6、7 期大；第 5 期最大（chat 模块是全仓最大的模块，非测试代码 20,454 行）；第 9 期取决于回填量。

---

## 8. 验收清单

全部勾选才算完成。

**判据**

- [ ] `npm run design:check` 通过；`ssot-pin.json` 的 sha256 与 SSOT 一致
- [ ] `npm run parity` 全绿：§3.5 矩阵的全部状态 × 适用档位 × 四主题，W1、W2、W3 无未登记差异
- [ ] `npm run geometry` 全绿：固定装置态与 SSOT 对账一致；压力装置态四类发现为 0
- [ ] W4：`springLinear`、形变 loader 的黄金值测试全绿；层级缩放与预览环的定格帧全绿
- [ ] W6：`audit.mjs` 对 `/`、`/session/<id>`、`/project/<id>`、`/project/<id>/git` 在 1280、760、394 与默认的 1440、390 下 must-fix = 0
- [ ] `npm run reachability` 全绿：功能对账表 N、R 各行至少一条测试；另有一条守卫测试从本计划 §1.7 读出全部编号，断言没有漏网的行
- [ ] X 表 8 项各有“已不可达”的断言
- [ ] `npm run lint`、`npm run typecheck`、`npm test`、`npm run test:client`、`npm run build` 全绿

**残留检查**（每条命令输出为 0）

```bash
grep -rl "dark:" src --include='*.tsx' --include='*.ts' | grep -v '\.test\.' | wc -l
grep -rn "\.dark\b" src | wc -l
grep -rn "@tailwind" src | wc -l
grep -rn "fonts.googleapis.com" index.html | wc -l
grep -rn "user-scalable=no" index.html | wc -l
grep -rn "window.confirm" src | wc -l
ls src/modules/sidebar 2>/dev/null | wc -l
```

**治理**

- [ ] 偏差登记表没有未批准的行
- [ ] `src/m3x/styles/` 下只有 `o01-root.css` 与 `o02-safe-area.css`
- [ ] CP1–CP7 全部有确认记录
- [ ] `X1-412-GATE-RECORD.md` 每期一节，无空缺

---

## 9. 风险与应对

| # | 风险 | 应对 |
|---|---|---|
| 1 | **对账管线本身有误报或漏报**（归一化规则写得不对，把真差异放过，或把噪声报成差异）。写计划时已经踩到一次：指纹算法依赖属性枚举顺序，1924 个元素全部假阳性（`V-15`） | 第 1 期先在 15 个元素的小表面上走通；`selfcheck.spec.ts` 让 SSOT 和自己比，基准不确定就报警；故意制造差异验证它会报警（任务 1.7）；豁免只能来自登记表 |
| 2 | **29 项回填拖慢进度** | 分三批；阻塞型先补（任务 2.7）；补稿确认是检查点，不阻塞其它期并行 |
| 3 | **真实数据与演示数据形态差很多**（超长标题、几百个会话） | 压力装置态 + 几何审计归零线（任务 3.8、5.9、6.7）；新增会话的落位规则直接取自 SSOT（L2296） |
| 4 | **旧测试与新 DOM 冲突**（断言 class 名、断言 `.dark`、断言 xterm 十六进制） | 每删一个旧组件，同一次提交里处理它的测试；行为层测试尽量原样保留 |
| 5 | **长寿命分支与 `main` 漂移** | 每期收尾 rebase 并全量重跑门禁；新旧两个入口并存，任何一期停下时分支上的产品仍可用 |
| 6 | **Provider 家目录共享** | 自动化一律用固定装置；真实回合只在任务 10.5 手动做，且只针对 worktree 目录 |
| 7 | **浏览器下限抬高**：`color-mix()` 用了 66 处、`:has()` 4 处，加上 `linear()` 与 `dvh` | 这是 SSOT 的既定选择；第 10 期把最低版本写进 README，不在代码里做降级 |
| 8 | **Stats 插件只有 `dist/`** | `DEC-10`：做第一方表面，数据走插件服务端接口 |
| 9 | **范围蔓延**（顺手修既有 bug） | 只修 §1.6 点名的三处清单不一致和 `<html lang>`；其余另开 issue |
| 10 | **Esc 语义变化让老用户不适应** | 已列入 §5.3 第 7 项请用户拍板；指示器上的停止按钮始终可见 |
| 11 | **worktree 里的 `.env` 污染基线与测试**（执行期踩到：3 个服务端测试假失败，`V-20`） | 隔离变量放仓库外的环境脚本（§6）；基线门禁在 worktree 没有 `.env` 的状态下跑（任务 0.4） |
| 12 | **`npm install` 改动共享的 git 配置**（husky 的 prepare 脚本写 `core.hooksPath`，`V-21`） | worktree 内的 npm install 一律带 `HUSKY=0`（任务 0.2、1.1） |
| 13 | **既有的偶发挂起拖住 `npm test`**：`project-clone.routes.test.ts` 的最后一个用例在全量并行下偶尔不退出，整个测试运行器会一直等（`V-20`） | 跑门禁时加看门狗：超过 4 分钟未结束，就结束卡住的子进程并把它记为失败。是否修这个测试由用户决定，不在本计划范围内擅自改 |
| 14 | **服务端套件在本机既有的一批环境与偶发问题**（`V-27`）：zcode-runtime 的 1 个确定性失败与 1 个全量下偶发的失败；两个时序敏感的用例在机器负载高时假失败 | 服务端全量在无并行负载时带看门狗跑；干净的预期是 1126 过 / 2 败 / 1 跳过，两个失败都在 `zcode-runtime.test.js`。出现这份名单之外的失败才需要排查 |

回滚：所有改动都在 `feat/m3x-x1-412-ui` 上，`main` 直到 10.7 才动。任何一期结束时分支都处于门禁全绿的状态，可以停在那里。入口互换（10.1）是单独一个提交，可以单独 revert。

---

## 附录 A：实测证据

V-01～V-18 的探针脚本写在 `/tmp/m3x-probe/` 下，属一次性证据，系统会清理临时目录（执行任务 0.3 时已不在）。结论以本表记录为准。

| 编号 | 内容 | 命令 / 方法 | 结果 |
|---|---|---|---|
| V-01 | 探针脚本 | `/tmp/m3x-probe/probe2.mjs`：`playwright-core@1.65.1` + 系统 Chrome，`Math.random` 固定种子，等 900ms 后测量并截 `#canvas` | 页面错误 0 |
| V-02 | 三档画布尺寸与几何 | 同上 | 见 §1.5 表 |
| V-03 | 实际渲染字体 | CDP `CSS.getPlatformFontsForNode` | 中文 `PingFang SC`，西文 `.SF NS` |
| V-04 | 动画可控性 | `document.getAnimations()` | expanded 初始态 47 条 `CSSAnimation`，全部可暂停并置 `currentTime`；`--sp-fast` 运行时为 406 字符的 `linear(…)` |
| V-05 | `playwright-core` 来源 | `npm ls playwright-core` | `react-scan@0.5.7 → react-doctor@0.9.23 → playwright-core@1.65.1`（传递依赖） |
| V-06 | SSOT 标识 | `shasum -a 256`、`wc -l` | `5d253a05…821a`；2987 行 |
| V-07 | `.worktrees/` 忽略 | `git check-ignore -v .worktrees/probe/x` | `.gitignore:140:.worktrees/` |
| V-08 | 机器注册表与端口 | 读 `~/.devanywhere/instance-registry.json`；`lsof -nP -iTCP -sTCP:LISTEN` | 1 条记录，`supervisor: "host"`，`installMode: "component"`；`127.0.0.1:3001` 有 node 进程 |
| V-09 | 代码规模 | `find src -name '*.test.ts' -o -name '*.test.tsx' \| wc -l`；非测试行数；`grep -rlE "dark:[a-z]"` | 122；61,570；93 个文件 |
| V-10 | `.env` 不存在 | `ls -la .env .env.*` | 只有 `.env.example` |
| V-11 | C 表关键词 | `grep -c` 逐关键词 | 见 §1.7 C 表 |
| V-12 | 子代理结论抽查 | 直接读源码核对 `instanceRegistry.ts:131-135,267-277`、`load-env.ts:23-33`、`WorkspaceTabs.tsx:33-41`、`SettingsSidebar.tsx:20-27`、`App.tsx:119-122`、`types.ts:121,188-227`、`ci.yml:18-23`、`TerminalPanel.tsx:275-281`、`useProjectsState.ts:326` | 全部属实；纠正 1 处：子代理称 `.nvmrc` 为空，实测 3 字节，内容 `v22` |
| V-13 | SSOT 的层叠与安全区 | `grep -o 'z-index:-?[0-9]+'`；`grep -c 'safe-area-inset'` | 阶梯见 §4.7；安全区 0 命中 |
| V-14 | 对账原语的确定性与耗时 | `/tmp/m3x-probe/probe5.mjs`、`probe6.mjs`：SSOT 页面按 §3.4 的定格协议加载两次再互比 | 骨架 1924 个元素 0 差异；精选属性指纹（24.4 万次读取，页内约 1 秒）0 差异；像素差 0（另一次运行差 72 px，占 0.007%，是噪声底）；单侧采样约 2 秒；1924 个元素里 212 个参与渲染 |
| V-15 | “遍历全部计算属性”的两个坑 | `/tmp/m3x-probe/probe4.mjs`、`probe7.mjs` | 539 个属性 × 1924 个元素耗时 8–36 秒；`Array.from(getComputedStyle(el))` 枚举出自定义属性且顺序两次加载不同（`--surf-low` 与 `--surface` 换位），造成 1924 个元素全部假阳性，属性值本身 0 差异 |
| V-16 | Playwright 注入函数的硬约束 | 探针运行报错 | 引用模块作用域常量报 `ReferenceError`；多个参数报 `Too many arguments` |
| V-17 | `audit.mjs` 的宽度参数 | 读 `audit.mjs:490-491` | 逗号分隔，如 `1280,760,394` |
| V-18 | 提取脚本空跑 + 切片无损校验 | 把任务 1.2 的 `extract.mjs` 原样放进 `/tmp/m3x-probe/dry/`（`design-proposals` 软链到仓库，输出到临时目录，不往仓库写）；再用浏览器 CSSOM 把“SSOT 自身解析出的产品规则”与“生成切片解析出的规则”逐条按序列化文本比对（`/tmp/m3x-probe/probe8.mjs`） | 脚本行为符合预期：运行退出 0；`--check` 退出 0；手改一个切片后报“过期”退出 1；sha 不匹配时拒绝运行退出 1；`--accept-ssot` 更新钉子。演示数据 3 项目 / 9 会话 / 5 工具；sprite 72 个 `<symbol>`。无损校验：SSOT 的 748 条产品规则中，切片解析出 746 条，缺的 2 条正是刻意排除的设备画框规则（`#canvas[data-size="medium"]`、`#canvas[data-size="compact"]`，L119–120）；无多余规则；任何切片里都没有 `<style>` 标签文本。校验过程抓到并修正了计划里两处同类错误：s21 与 s04 的行区间原先都把 `<style>` 标签行切了进去 |
| V-19 | 隔离的执行期实测（任务 0.3） | 在 worktree 里启动 dev 实例后逐项验证 | health 返回 `installMode: npm` 的实例；隔离注册表里只有 `none/npm:3012`；机器注册表里只有 `host/component:19527`，没有 dev 实例的条目；dev 实例在桌面版 host watchdog 7 次重启期间持续存活。附带发现：桌面版自 05:22 启动起处于 watchdog 重启循环（`host.log`），engine 组件 0.9.26 与回退的 0.9.25 均启动失败——与本仓库无关，但机器注册表因此会不断被桌面版自己改写 |
| V-20 | 基线门禁（任务 0.4） | 在 worktree 内、Node v22.22.0、不带隔离变量，四条门禁分开跑 | lint 0 错误 / 162 警告（847 个文件）；typecheck 通过；客户端 122 个文件 / 803 个用例全过；服务端 1129 个用例。第一次全量运行时 worktree 里还有 `.env`，报 4 个失败，其中 3 个是 `.env` 造成的假失败；去掉 `.env` 重跑后为 1126 过 / 2 败 / 1 跳过。剩下的 2 个是既有问题：`zcode-runtime.test.js` 的 `builtinConfigEnv` 断言（本机有真实的 `~/.zcode/v2/runtime/…/zcode-builtin.json`，单跑 5/6）；`project-clone.routes.test.ts` 的最后一个用例在全量并行下偶发挂起（2 次全量运行中 1 次，单跑 4/4 通过）。托管 CI 上 `main@1ce619d` 为 success |
| V-21 | `npm ci` 对共享 git 配置的副作用（任务 0.2） | 安装前后各读一次 `git config core.hooksPath` | 由未设置变为 `.husky/_`（husky 的 prepare 脚本所写）。已恢复为未设置；此后 worktree 内的安装一律带 `HUSKY=0` |
| V-22 | 固定装置能否被摇出生产包（任务 1.4） | 三种写法各构建一次，检查 `dist/assets` | 计划原写法（`const X = lazy(…)` + `if (DEV && …)`）：`__design` 字符串消失，但 `DesignFixturePage-*.js` 孤儿块仍在——变量无人使用后，`lazy(…)` 调用被当成有副作用的表达式语句保留；把条件直接写进 `if` 同样留块；`import.meta.env.DEV ? lazy(…) : null`：孤儿块与字符串全部消失 |
| V-23 | 第一次真实对账（任务 1.5、1.6、2.1） | `npm run parity`：`l2.topbar` 三档 × 四主题；逐像素定位差异 | 顶栏移植后：W1 结构立即一致；W2 报出两类差异——设计稿被冻在 `.theming` 过渡态（全部元素 `transition-*` 不同），以及 App 缺运行时写入 `:root` 的 `--sp-*` / `--ef-*`；修正后 W2 一致。W3 整幅比较差 48.6%（设计稿里有尚未移植的星座、节点），裁到比对根后 expanded 差 15 / 71,680 像素（0.021%，是顶栏背后的三小簇星点）、medium 0.045%、compact 6.7%（底部 4 行被星座图鉴顶边占据，按 `w3Blocked` 挂起）。最终 12 / 12 通过，整个 parity 项目 25 / 25 |
| V-24 | 几何审计函数的报警能力（任务 1.7） | `npm run geometry`：在干净的设计稿顶栏上逐类注入问题再撤掉 | 四类发现都能抓到（溢出、重叠、小字、compact 档的小触控目标），撤掉后报告全空；`l2.topbar` 接上 W5 后 12 / 12 仍通过 |
| V-25 | CI 工作流的本地演练（任务 1.8） | `ruby -ryaml` 解析 `ci.yml`；核对脚本齐全；逐条演练 `design-parity` 作业里能在本机跑的步骤 | YAML 合法，两个作业（`gate`、`design-parity`）；8 个被引用的 npm 脚本都存在；`design:check` 退出 0；`build:client` 退出 0；“无固定装置块”“无固定装置字符串”两条断言通过。未演练：Linux + 自带 chromium + `CI=1` 的真实运行（需推送后在 GitHub 上看） |
| V-26 | W4 黄金值必须同引擎比较（任务 2.2） | `shapePts` 先用“设计稿页面现算”的方式比（Chrome 对 Node），再改成把设计稿源码放进 `node:vm` 比 | 跨引擎：5 种形状全部因末位 1 ulp 不等（如 `4.799182234681607` 对 `4.799182234681606`）；同引擎：31 / 31 逐位相等 |
| V-27 | 服务端套件在本机的既有状况（第 1 期门禁，服务端代码零改动） | 全量带看门狗跑两次（一次有并行负载、一次干净），再对可疑文件单独重跑 | ① `zcode-runtime.test.js` 的“argv contract”用例确定性失败（本机真实的 `~/.zcode` 配置，单跑 6 / 6 次）；② 同文件“Select a model”用例只在全量下偶发（干净的一次里失败，单独运行 6 / 6 次通过）；③ `instance-registry-bootstrap` 与 `signal-shutdown` 在我并行跑 Playwright 时假失败，无负载重跑 10 / 10；④ `project-clone.routes` 偶发挂起，看门狗在第 241 秒结束了它。干净的一次：1126 过 / 2 败 / 1 跳过 |
| V-28 | 对账查出的设计稿缺陷：模型菜单（任务 2.5） | 给设计稿的 `#modelMenu` 加 `.open` 后，在三档下量它的矩形、取 `elementFromPoint` 命中、在矩形网格上取样可见性 | expanded / medium：`display:block`、240×345，但 `.comp-tools` 是 `overflow:auto`，可见取样 0 / 140，菜单中心的命中元素是转录里的一行；compact：`overflow:visible`，可见 98 / 140，矩形左边缘 x = −16（394 的内容宽度） |
| V-29 | 组件状态的隔离截图（任务 2.5） | 同一状态下，整幅裁剪与隔离截图各比一次 | `ov.confirm`：只按 `.dlg` 的矩形裁、不隔离 → 差 0.59%（四角圆角之外透出背后的画布）；隔离后 → 0，12 / 12 通过。`l0.chat.menu-model`：compact 隔离后 4 / 4 通过；medium 两侧裁剪区 239×384 对 169×384（菜单伸出屏幕左缘）→ 按原因挂起 |
| V-30 | parity 的实际耗时（任务 2.5 之后） | `npm run parity -- --workers=4` | 63 个用例 3.7 分钟（4 个 worker）；平均每个用例约 14 秒 |

## 附录 B：相关文件

| 文件 | 作用 |
|---|---|
| `design-proposals/m3x/design-X1-refine-412.html` | SSOT |
| `design-proposals/m3x/_kit.md` | 设计稿的共享约定（令牌、spring 引擎、功能清单、质量门槛） |
| `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` | 本计划 |
| `design-proposals/m3x/X1-412-DEVIATIONS.md` | 偏差登记表（任务 2.6 建） |
| `design-proposals/m3x/X1-412-GATE-RECORD.md` | 门禁记录（任务 0.5 建） |
| `design-proposals/m3x/design-X1-412-sup-<编号>.html` | 回填补稿件（任务 2.7 起） |
| `design-proposals/m3x/plans/X1-412-phase-<n>.md` | 各期子计划（第 3 期起） |
