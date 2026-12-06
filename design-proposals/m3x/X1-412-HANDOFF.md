# X1-412 接手清单（2026-12-06）

> **【2026-12-07 起本文已被 `X1-412-SSOT.md` 取代】**——dev 分支承接全部成果、历史车道与分支
> 已清理，接手入口、剩余分期与清理台账以 SSOT 为准。本文保留为 12-06 时点的历史记录，§4 的
> B0–B6 编号继续有效（SSOT §4 沿用）。

> 接手的人先读这一份。截至 2026-12-06，X1-412 已经没有「等人裁」的事项：所有待裁项都按用户授权预裁落定（§3），剩下的是施工（§4）。§1 有一张必须先看的表——它说明新壳离「可以切换入口」还差什么。§7 是仍然只在用户手里的两件事。

## 1. 现在在哪

**分支与工作树**

- 集成分支 `feat/m3x-x1-412-ui`，集成树 `.worktrees/m3x-x1-412`。本清单入库前的基线是 `0568cbd`。**未推送**；远端 `origin/main` = `60781ce`。
- 三个车道工作树都停在已经并入集成分支的提交上，是干净的：p5 `feat/m3x-p5-batch10d` @ `1133814`、p6 `feat/m3x-authenvelope` @ `80560aa`、p7 `feat/m3x-dialogstack` @ `28219ec`。开工时从集成分支尖端切新分支，不要在这三个旧分支上接着提交。

**各期状态**（「完成」= 对账通过 + 产品里用真实数据可达，见规则五第 1 条）

| 期 | 状态 |
|---|---|
| 第 0–4 期 | 完成，CP1–CP4 通过 |
| 第 5 期 Chat | **对账完成，产品接线大面积未做**（下表） |
| 第 6 期 工具面 | 6.1 / 6.3 / 6.4 完成；6.2 CLI 会话面未挂进产品；6.5 看板的 Issue 详情未接；6.8 未施工 |
| 第 7 期 设置与覆盖层 | 7.1–7.7 主链路完成；7.8 后半（⌘K 四模式）与 7.9 未做；若干动作仍是占位 |
| 第 8 期 | 未开工，开工参数已定（§4 的 B3） |
| 第 9、10 期 | 未开工 |

**第 5–7 期在产品里的现状**（2026-12-06 只读核对；「只在固定装置」= 组件存在且对账通过，但真实用户到不了）

| 计划行 | 产品里的现状 | 缺什么（文件） |
|---|---|---|
| 5.1 Markdown 管线 | 已接 | — |
| 5.2 转录行 | 部分 | fork / 编辑重发的按钮可见但不做事（`ChatPane` 的 `onFork` / `onEditResend` 没有产品传者）；C02 空会话选择器不渲染（`SessionChatPane.tsx` 两处 `emptyPicker={false}`） |
| 5.3 工具卡 | **只在固定装置** | 真实会话的工具调用什么都不渲染：`MsgAi.tsx` 的卡只认 `demoCard`；正式的变体注册表 `chat/tools/ToolCard.tsx` 只被测试引用 |
| 5.4 权限横幅与问答面板 | **只在固定装置** | 权限待批、AskUserQuestion、MCP elicitation 出现时产品没有任何界面；`SessionChatPane` 不传 `compTop` |
| 5.5 排队、转向、定时、附件 | **只在固定装置** | 排队卡 / 转向卡 / 附件行 / 定时列表都不在产品；定时菜单点击、附件 chip 是空操作；拖放没接 |
| 5.6 思考指示器 | **只在固定装置** | `chat/Indicator.tsx` 没进产品树；`App.tsx` 里 Esc ⑥ 是占位回调 |
| 5.7 Composer | 部分 | 输入、键盘规则、模型 / 推理强度 / 权限模式是真数据；斜杠菜单是静态 12 项且只有 `/cost` 有执行链；用量胶囊显示演示值 `12.4k` |
| 5.8 消息动作与 `/cost` | 部分 | 复制可用；`/cost` 五行全是演示值（议程⑰ 已裁） |
| 5.9 异常与瞬态 | 部分 | 断线无提示（C15 未做）；空会话是一片空白（`EmptyTranscript` 只在固定装置）；冷深链 404 停在画布无提示（议程⑧已裁）；工具出错 / 加载中无呈现；分页已接 |
| 5.10 第二批补稿 C03–C16 | **只在固定装置** | `chat/supplements/` 的 12 个组件无一在产品路径；`supStateFor` 只算 c24 四值 |
| 6.1 Terminal v2 | 已接（真 PTY） | — |
| 6.2 CLI 会话面 | **只在固定装置** | `tools/cli/CliSurface.tsx` 只被固定装置引用；产品里 `#pane-cli` 是空 section |
| 6.3 Files 与编辑器 | 已接 | 编辑器脚标的行列号留空（随 C19） |
| 6.4 Git 四视图 | 已接（真控制器、真弹窗、AI 提交） | 反馈走 `console.info`；操作错误态无界面 |
| 6.5 GitHub 看板 | 部分 | 列表是真 issue；**点开 Issue 的正文与评论为空**（`BoardSurface.tsx` 只在演示模式挂样例） |
| 6.6 Stats 与插件节点 | 部分 | Stats 是真数据；C26 的插件节点泛化没有产品数据源；错误态未画（C27） |
| 7.1 对话框体系 | 已接 | 打开自动聚焦未移植（已裁：8.5 补回） |
| 7.2 设置 8 个分区 | 部分 | 多数分区真保存；agents 四钮 / 默认权限模式下拉 / API 令牌「添加」是无动作的演示桩；API 令牌「删除」的确认没传（`App.tsx`） |
| 7.3 四个对话框 | 部分 | 确认框真删链已接；`#dlgWorktree` 是占位数据且没有产品入口（Git 面仍走旧 `NewWorktreeModal`）；Issue / cost 见上 |
| 7.4 登录与初始化 | 已接 | — |
| 7.5 统一反馈 | 已接 | git / board / files 三个表面的产品模式仍走 `console.info`，没接 snackbar |
| 7.6 新建项目向导 | 已接 | — |
| 7.7 ⌘K | 部分 | Git / 文件 / 提交·分支三个分区没注册数据源，产品入口不渲染 |
| 7.8 会话管理 | 部分 | 归档 / 恢复 / 项目星标 / L1 筛选已接；⌘K 四模式没做（全树 `sv-modes` 零命中）；404 卡的「查看已归档」是空操作；项目重命名是占位 |

**门禁基线**（集成树，来源提交）

| 门禁 | 数字 | 来源 |
|---|---|---|
| test:client | 170 文件 / 1414 过 | `393edce` 合并窗口 |
| lint / typecheck / design:check | 0 错 166 警 / 过 / 过 | 同上 |
| geometry | 30 过 / 6 败 | `39ad18f`：5 败 = 议程⑮（等 R1），1 败 = `sessions200 @ expanded` 墙钟（等 B0） |
| entry | 2/2 | 同上 |
| reachability | 17 过 / 1 跳 | 同上全量曾 1 败（N06，单跑复判过）；B0 做卫生 |
| parity | 全量 1150 例；`ov.settings.*` 96 例红（DEV-021，等 B0） | 集成树未重跑全量；子集 72/72、60/60、39/39、143/143 |

## 2. 接手前必须知道的

1. **「施工」= 接到产品、用真实数据可达。** 对账通过只是其中一环。批次报告的完成声明分两栏：对账数字、产品可达性证据。这是规则五第 1 条，也是第 5 期漏掉第二批补稿的教训。
2. **纪律**：`X1-412-EXECUTION-RULES.md` 规则一–六（门禁分层、后台任务、批次瘦身、测试进程、预裁后的施工口径、环境与取证）。车道禁改 `src/modules/**`、`src/shared/**` 的逻辑与 `src/m3x/generated/**`；`.env` 不进工作树；不 push、不 rebase、不 stash、不 reset。
3. **环境**：先 `export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"`，再 source 计划 §6 的隔离环境脚本；跑门禁前 `npm run gate:precheck`；测试命令一律经 npm scripts（已内置包装器）；取证落 `.superpowers/sdd/X1-412-REFACTOR-PLAN/`，不放 /tmp。
4. **决议去哪查**：GATE-RECORD「预裁落地」节 + CP5 议程各项末尾的【12-06 预裁】。本清单 §3 只是索引。

## 3. 已决事项（不再需要请示）

| 事项 | 决议 | 原文 |
|---|---|---|
| W4 的 rAF 接管 | 不扩；确有证据才为单个循环扩 | CP5 议程① |
| parity 稳定性与墙钟 | 默认 `workers: 2` + 预热；重用例显式超时；全量分四片；`@180ms` 不自动重试 | 议程② |
| 设置主题卡圆点（DEV-021） | `o01-root.css` 替身通道补 SSOT L115 规则；不挂 exempt | 议程③ |
| 重开环容差 | 0.01px → 1px | 议程④ |
| 偏差追认 | DEV-016～020、022 批准；DEV-021 / 032 修法已定、落地前不可豁免 | 议程⑤、台账 |
| menu-model 前置条件 | 已写进记录 | 议程⑥ |
| W4 中途帧门槛 0.03 | 追认 | 议程⑦ |
| 冷深链 404 | 维持回画布，补一条 snackbar；空会话卡服务暖路径 | 议程⑧ |
| 对话框并轨、`SupStateId` 归一、遗留偶发 | 归档；遗留小任务已排期 | 议程⑨⑫⑯ |
| 触控目标 | 两档：默认 44px，SSOT 画成 40px 的次级控件 40px；工具面行族 8.5 补到 ≥ 40px；allowlist 随 8.5 撤 | 议程⑬ |
| 对比度 | (a) 两族色对走 SSOT 修订；(b) 8.8 令牌级处理，验收 ≥ 4.5:1 | 议程⑭ |
| 星座头两枚按钮（DEV-032） | 一次修订 C18 星座头段：命中区 44 / 已星标常显 / 光环贴回标签 | 议程⑮ |
| `/cost` 数据源 | 真数据 +「—」；缓存命中与费用合计随第 9 期扩命令 | 议程⑰ |
| 依赖方向 | 规则五第 3 条；第 9 期挪纯逻辑到 `src/shared/` | 议程⑱ |
| FAB 的 Tab 顺序 | SSOT 的 DOM 里前移到 `#world` 之前 + 直达快捷键；roving tabindex 进 backlog | 议程⑲ |
| 两份草案 | p6 Q1–Q13、p7 Q1–Q12 批准；例外 p6 Q13（产品模式不显示「数值为示意」） | GATE-RECORD 草案条目 |
| OOM 残留面 | 定点迁移（单行口径 40 行 / 16 个 `.test.tsx`），第 9 期做 | GATE-RECORD「未覆盖的残留面」行 |
| C15 断线提示 | 批准批 6 报告 §八 的草案；L0 顶栏一枚 `statuschip.warn`「已断线」 | 「预裁落地」节议程外事项表 |
| 对话框打开自动聚焦 | 8.5 补回，同批做栈感知的焦点陷阱 | 同上 |
| ⌘K 四模式与「0 活动 + N 归档」 | p7 批 8b 做完；仅有归档的项目走常态列表 | 同上 |
| CLI 入口 | 方案 B（L1 工具格进入，dock 五钮不变）；dock 合并方案不采用 | `plans/X1-412-phase-6.md` 任务 2 |
| C24「添加现有工作区」 | 并入向导第一步并预选，不拆 | `plans/X1-412-phase-7.md` |

## 4. 施工清单（按批次）

研发可以并发（三条车道各自在自己的工作树上做）；**门禁在本机串行**，每批 commit 后由控制者在合并窗口跑全量。

### B0 集成侧清障（最先做，一人）

1. **DEV-021**：`src/m3x/styles/o01-root.css` 补规则（议程③）→ 跑 `ov.settings` 96 例与所有出现 `tb-dot` 的状态 → 绿之后把台账 DEV-021 移入「已批准」，`deviations.test.ts` 的 pending 改成 `['DEV-032']`。
2. **parity 稳定性与分片**（议程②④⑦）：`playwright.config.ts` 默认 `workers: 2` + globalSetup 预热；`entry.spec` 与 geometry 的 `sessions200` 给显式超时；新建 `scripts/parity-shards.sh`；fixtureGate 的计时起点；`zoom-frames.spec.ts` 的 `[w4-ratio]` 日志改附件；`terminalPane.test.tsx` 容差 1px。然后四片各跑一轮——这是集成树第一次全量 parity 的绿基线，数字回填 GATE-RECORD。
3. **reachability 卫生**：C01 的清理（先停掉会话写入再删数据，并记录删除结果——批 7 的教训：硬删后被 provider 进程重写、磁盘扫描又把会话导回来）；N06 的 `restoreAuthDbSnapshot` 加 busy timeout，「快照非空但与预期不符」改为硬失败。
4. **小修**：`useM3xNav.openTool` 在项目列表到达前挂起、到达后重放一次（议程⑯登记的边角）；§6 里归集成侧的过时注释。
5. **完成判据**：全量 parity 1150 例除已知项外全绿；reachability 全量无败例；GATE-RECORD 回填。

### B1 修订批 R1：星座头（议程⑮）

sup-01 的 C18 星座头段按三个设计点修订 → `npm run design:extract -- --accept-ssot` → App → 归一口径 → 新增一个星座头的正向对账状态 → geometry。完成判据：geometry 的 5 个红例转绿且不开 allowlist；DEV-032 移入「已批准」，pending 改回 `[]`。

### B2 三条车道并行

**p5：Chat 产品接线批**（规则一：批内只跑任务级；每子批独立 commit + 报告 + 评审；按下面的顺序，阻断性优先）

| 子批 | 做什么 | 复用 | 完成判据 |
|---|---|---|---|
| W1-a 权限与问答 | `SessionChatPane` 传 `compTop`：待批权限 → 权限卡；AskUserQuestion / MCP elicitation → 问答面板；`supStateFor` 补 `c10-question` / `c10-elicitation` 的成立条件；Esc ⑥ 的层语义 | `src/m3x/chat/perm/**`（已对账）与逻辑层既有的待答状态 | reachability：权限请求出现、批准后会话继续；问答出现、回答后提交；elicitation 同 |
| W1-b 工具卡 | `MsgAi` 的卡改由变体注册表接管：工具调用按 `toolConfigs` 的 `input.type` 映射变体；diff / Checklist / plan / 分组 | `chat/tools/**`（已对账） | 真实会话里一条工具调用渲染出对应卡并可展开；`l0.chat.tool-open` 不回退 |
| W1-c 指示器与 comp-top 第二批 | `#indicator` 进产品树；排队卡 / 转向卡 / 定时列表 / 附件行进 `compTop`；定时菜单；附件 chip 与拖放 | `chat/Indicator.tsx`、`chat/queue/**`、`SplitSend`、`AttachChip`、`useDropzone` | reachability：运行中指示器出现并可停止；排队、转向各一条 |
| W1-d 瞬态、空态与小项 | `EmptyTranscript` 进产品；C15（按批准草案整合进 sup-01 后做）；工具出错 / 加载中；冷深链 404 的 snackbar；暖路径「会话消失后卡片可见」钉一条；fork / 编辑重发；C02 选择器（`emptyPicker` + 成立条件 + Provider 选择逻辑）；用量胶囊真实值；斜杠菜单接真实命令表；`/cost` 真实三行（议程⑰）；`supState.test` 补 override 透传用例 | `shell/EmptyStates.tsx`、`chat/ProviderPicker.tsx`、`CostDialog` | 每项一条 reachability 或单测 |
| W1-e 第二批补稿接进产品 | 12 个组件按呈现面分四小批挂进产品——转录行类 C05–C09、对话框类 C03 / C04、composer 类 C11 / C12 附件 / C14 / C16、Markdown 与媒体 C13 / C12；各状态的产品成立条件补进 `supStateFor`（或走 `wizardSup` 式的 override 通道） | `chat/supplements/**`（已对账）与子计划任务 10 列的逻辑锚点 | 每项一条 reachability；对应对账状态不回退 |

接线批只消费逻辑层的既有导出；缺出口时写 BLOCKED 交控制者（规则五第 6 条）。p5 的 10a 评审 P3-4（`CommandResultSup.tsx` 其它 provider 没有 sprite 图标）随 W1-e 的 C04 一并处理：补 symbol 或降级到首字母方块（`ProviderPicker` 的回退规则同款）。

**p6**

1. 8b-1 C19 编辑器能力（草案 Q1–Q6）→ `FilesSurface` 增强；顺带补编辑器脚标的行列号。
2. 8b-2 C20 Git 确认弹窗（Q7 / Q8）→ 五个弹窗换 `.dlg` 外观，构建时同构迁移。
3. 8b-3 C26 插件节点 + C27 Stats（Q9–Q12；产品模式不显示「数值为示意」）。
4. 8b-4 产品缺口：CLI 会话面挂载（方案 B：L1 工具格入口 → `#pane-cli`，断开 / 重启 / 绕过开关可达）；看板 Issue 详情接 `api.githubIssues.issue`，同批修 `repoOf` 的边界输入与批 1 评审的四项 P3（标题剥引号、状态 chip 反映真实状态、搜索大小写口径、`project` prop）；git / board / files 的反馈接统一 snackbar；给 p7 导出 ⌘K 三个分区（Git / 文件 / 提交·分支）的数据源。
5. 9 收尾：全门禁 + 接线登记终审。

**p7**

1. 8b ⌘K 四模式 + 三个 `c18-search-*` 对账状态；404 卡的「查看已归档」接到「已归档」模式；「0 活动 + N 归档」的项目走常态列表；归档项目失败出 snack；reachability R-C18-3 补 finally；⌘K 的三个分区注册 p6 导出的数据源（p6 未到就先占位，到了再接）。
2. 9b C17 / C22 / C23 施工（按批准的草案整合进 sup-01 → 重提取 → 组件绑定 → 对账 60 例）；同批接上设置的缺口：agents 四钮、默认权限模式下拉、API 令牌的添加与删除确认、security 开启后的登录屏行为；验证议程⑪的 P2-2（开「需要登录」后不自动 reload）并钉用例。
3. 9c `#dlgWorktree` 并轨（接 Git 面入口与真数据，替换 `GitSurface` 对旧 `NewWorktreeModal` 的使用）；项目重命名接真（`useCanvasActions` 的占位回调 → 项目重命名 API）。
4. 10 收尾：全门禁 + 接线登记终审（含 palette 演示值经 `generated/demo-data.json` 的钉子链核对）。

### B3 第 8 期（计划 §7.5 的 8.1–8.8）

8.5 的触控目标按两档验收并撤 allowlist，同批补回对话框打开自动聚焦、把 Tab 焦点陷阱改成栈感知（议程⑩的 P3-1 / P3-2 / P3-4 一并做）；8.8 含对比度验收线（议程⑭ (b)）。其余照计划。

### B4 修订批 R2：SSOT 回写（车道都收口后一次做完，只重钉一遍）

议程⑲ FAB 前移 + 直达快捷键；DEV-012 的「缩为气泡」文案；DEV-016（sup-02 补齐切片）；DEV-017 / DEV-019 的计划原文补注；DEV-020（终端空态叠重开条）；DEV-021 的非稿架规则（回写后删替身规则）；议程⑬的 L867 注释改两档与 hash 列省略；议程⑭ (a) 两族色对；sup-01 标题与工具条里的「待确认」字样。然后重钉、跑全量回归。

### B5 第 9 期

议程⑱③：反馈 store 与 xterm 主题派生挪到 `src/shared/`，加 lint 守卫；信封消费点全家审计；snackbar 统一收口；`/cost` 服务端补缓存命中与费用；旧壳 `Dialog.tsx` 的叠层缺陷（若届时仍在）；遗留测试定点迁移与 `customCommandConfirm` 的时序修正；功能对账表 N / R / X 逐行补 reachability——旧壳有而新设计没画的能力（例如会话级星标、独立搜索窗），在这一步要么给归宿、要么在台账里登记用户签字的「不做 / 延后」；CP6。

### B6 第 10 期

按计划 §7.5 的 10.1–10.7。入口切换前的 10.5 冒烟清单里，权限横幅、工具卡、排队与转向三项依赖 B2 的 p5 成果。

## 5. 已知但不阻塞（不要当新问题报）

- geometry 5 个红例：议程⑮，等 B1；不加 allowlist。
- `ov.settings.*` 96 例红：DEV-021，等 B0。
- `sessions200 @ expanded` 墙钟：等 B0 的显式超时。
- `@180ms` 中途帧间歇、`hover-ring @ 0ms` 偶发超时、`customCommandConfirm.test` 低频偶发：按「隔离复跑判定」记，处置路径见议程②与⑯。
- N06 在首启负载下 `database is locked`：等 B0 的卫生项；在那之前败了先清残留用户再单跑。
- 遗留测试仍用 `node:assert`：只有包装器与机器级看门狗兜底，第 9 期迁移。
- sky / lime 主题的按钮文字对比度：议程⑭，等 8.8。
- 过程性观察，不需要动作：C30 评审 P3-4（双开分发分支不可达，不补单测）；p5 批 6 评审 P3-1（`fixture/states.tsx` 换装背书链的注释引用不准，下次触及该注释时改）；p7 批 7 评审（后续批次报告附一两行 RED 数字）。

## 6. 过时注释（各批顺手改准，不单独立批）

**已经不属实**（说「随第 N 期接线」的事其实早接好了）：`App.tsx` L127 / L402 / L535 / L545；`ChatPane.tsx` L4–5 的前半句；`tools/ToolPanes.tsx` L6；`shell/ImmersiveLayer.tsx` L7；`shell/World.tsx` L36 / L91；`shell/FabMenu.tsx` L7；`shell/useM3xNav.ts` L197 / L202 / L211；`shell/EmptyStates.tsx` L7 的前半句；`queue/QueueCard.tsx` L7。其中 `App.tsx` L402 还把议程⑩（DialogLayer 叠层 Esc）写成「已知未修」，实际 2026-12-06 已修。

**属实、指向对应的批**：`App.tsx` L99–100（指示器 → W1-c）、L308 与 `useCanvasActions.ts` L169–172（项目重命名 → p7 9c）、L570（令牌删除确认 → p7 9b）、L592（worktree 占位 → p7 9c）；`SessionChatPane.tsx` L11–14、`ChatPane.tsx` L19–24、`ProviderPicker.tsx` L5、`QuestionPanel.tsx` L10、`shell/EmptyStates.tsx` L9（→ W1-a / W1-d）；`settings/panes.tsx` L9–11、`SettingsDialog.tsx` L273 / L280–282（→ p7 9b）；`overlays/Palette.tsx` L20 / L130（→ p7 8b）；`tools/git/GitSurface.tsx`、`tools/board/BoardSurface.tsx`、`tools/files/FilesSurface.tsx` 的 `onSnack` 预留（→ p6 8b-4）；`tools/cli/CliSurface.tsx` L56–58（→ p6 8b-4）；`shell/ConstRail.tsx` L3（chip 点击的 `scrollIntoView` → 8.1）；`viewmodels.ts` L230–231、`ProjectLayer.tsx` L6（工具副标题与分支状态的动态数据 → 对应产品接线批）。

## 7. 仍在用户手里的事

1. **远端备份**：集成分支从未推送——截至 `0568cbd` 有 229 个提交只在本地，没有任何远端分支包含它。推送要用户本人决定或授权，控制者不主动 push。
2. **建议本人过目的预裁**（都不阻塞开工；有异议就按第 3 条的方式推翻）：
   - 第 5 期的实际完成度：第二批补稿 12 项只做到组件与对账、其余多行只做了固定装置——这改变了对「第 5 期完成」的判断（§1）。
   - C15 断线提示：新增一枚可见的琥珀色胶囊「已断线」，位置在 L0 顶栏。
   - 触控目标取两档（44 / 40），不是一律 44。
   - 星座头修订的三个设计点（命中区 44、已星标常显、光环贴回标签）。
   - FAB 在 DOM 里前移到会话节点之前，并加一个直达快捷键。
   - p6 草案 Q13：产品模式把「数值为示意」换成真实来源说明。
   - 对话框打开自动聚焦补回。
   - 对比度：sky / lime 两主题的按钮配色会为了 ≥ 4.5:1 而调整，幅度以最小改动方案为准。
3. **推翻任一预裁**：在 GATE-RECORD 对应条目末尾追加「【用户推翻】……」，控制者据此同步台账与下游批次；未被推翻的条目不受影响。
