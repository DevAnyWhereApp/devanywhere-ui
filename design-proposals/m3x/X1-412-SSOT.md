# X1-412 SSOT——接手唯一入口（2026-12-07 起）

> 本文取代 `X1-412-HANDOFF.md` 成为唯一接手入口（12-07 成果收敛与仓库清理后由控制者立）。
> 历史文档全部保留为台账/工件：`X1-412-HANDOFF.md`（12-06 接手清单）、`X1-412-REFACTOR-PLAN.md`
>（总控计划与验收）、`X1-412-EXECUTION-RULES.md`（硬规则）、`X1-412-GATE-RECORD.md`（门禁台账，只追加）、
> `X1-412-DEVIATIONS.md`（偏差表）、`plans/X1-412-phase-{3..8}.md`（各期子计划）。
> 内容冲突时以本文为准；推翻本文任何裁定 = 在 GATE-RECORD 对应条目末尾追加「【用户推翻】……」。

## 1. 目标与验收（不变）

- **目标**（REFACTOR-PLAN §Goal，L5）：把 DevAnyWhere 整个 Web UI 重构为与 `design-X1-refine-412.html`
  逐 DOM、逐计算样式、逐像素一致的 Spatial Canvas 界面，且不丢失任何既有功能。
- **「完成」**（规则五①）= 对账通过 **且** 产品里用真实数据可达。只做到「组件 + 对账」不算完成。
- **总验收** = REFACTOR-PLAN §8 验收清单（L2143–2175）：parity 全绿（全部状态×档位×四主题、
  无未登记差异）、geometry 全绿、reachability 功能对账表逐行有测试、X 表 8 项不可达断言、
  lint/typecheck/test/build 全绿、残留 grep 7 条为 0、治理四条。

## 2. 唯一现状：dev 分支

- **2026-12-07 起，全部开发收敛到 `dev` 一条线**；基点 `60781ce`（= main = origin/main = v3.49.1）。
- dev 谱系：`60781ce` →（快进 241 个集成提交）→ `7c52648` → `951a12c`（p7-8b ⌘K 四模式并入）→
  `3219adb`（p5 W1-b 工具卡接线并入）→ `b65358b`（p6 8b-2 C20 设计稿增量并入）→
  `a3826e1`（双参用例跟进）→ `b6ca240`（.superpowers 忽略）→（B 的 W1-b / W1-c / W1-d 与 C20 施工各批）
  → `fb59239`（12-10 reachability 卫生批并入）→ `1076b94`（12-10 施工记录，起推远端）→
  `5d846d8`（CI 纪律补记）→ `7f9865b`（C20 评审跟进批：P1 两扩展弹窗契约 + P2 busy/Enter）→
  `14b9d1e`（C20 行收口台账 + DEV-041）→ `924cbf7`（W1-d2 并入：C15 断线 chip + 评审跟进）→
  `c691419`（P-1 并入：权限模式生效 + R-PERM-1 解封）→ `870c664`（P-2 并入：用量真值 + 删除
  闭环 + 墓碑表）→ `5eeb132`（P-2 跟进：C12 用例注释更新为修复史，断言零改动）→
  `7a54dca`（9b-甲 并入：C17/C22 三态/C23 五状态设计稿整合 + 首步登记，钉 551e2dd1→9569b956）→
  `56169d0`（W1-e 小批① 并入：转录行类五组件 + supStateFor 第 10 参 transcript + reachability
  C19–C23）→ `03f17b0`（上节台账）→ `f1e0b93`（9b-乙 并入：设置面五状态产品接线 + 设置缺口
  四项接真 + supStateFor 第 11 参 settings + 跟进批 c991ca7）→ `19f7273`（W1-e 小批② 并入：
  对话框类两组件 + dialogs 参按规则七⑥顺延第 12 参 + keyboard 链④ gate 扩 .sup + 跟进批
  28c3952）→ `a622ad3`（合并窗口三败例处置：N06 随 P2-2 裁定行为更新钉法 + C24–C27 斜杠
  列表装载门）→ `7c56916`（9b-乙并入与 W1-e 小批②行收口台账 + CI 回填，2026-12-11）→
  `9034d74`（接手对账与台账勘误：CI 48685989078 回填 + 日期勘误 + 裁定 24 修订跨提交计数 +
  c06-streaming 归 9 期 + parity 签名族扩容）→ `b54a9c0`（8b-3 并入：C26/C27 设计稿整合 +
  登记四件套 + 重提取重钉）→ `04bbe5f`（W1-e 小批③ 并入：composer 类三组件 + 第 7 参扩三位
  + bare 机制 + C28–C31 钉；头注并集 + 评审 P2-1 顺手更正）→ `0f0812c`（窗口跟进：C29 期望
  收口）→ `11158c1`（窗口跟进：C17 钉法重设计双程真实时间）→ `8541889`（8b-3 行收口台账）→
  `ba0a757`（12-12 收尾拍板：中断全量定性 + CI 回填/签名族重定基线 + R-1…R-21 落账）→
  `771519a`/`e9296d2`（R-1/R-2 小批：九分片 + detached-gate 落地）→ `9988b23`（8b-4a 并入：
  Q13 + c26/c27 产品成立 + supState 第 13 参 tools）→ `c8107fe`（跟进批：T06/T07→U01/U02）→
  `aece7d8`（窗口跟进：R-C18-2 确定性回归收口 = c26 基线副作用，o03 同族放出规则 + DEV-042）→
  `f97c198`（8b-4a 行收口台账 + 8b-4b 两车道现场同步）→ `f353657`（12-12 接手与 R1b 台账：
  补充指令核验生效 + R1b 全量 1368 = 1367 过 + entry 布置依赖复跑 2/2 = 等价全绿）→
  `3af9bdf`（8b-4b① CLI 挂载方案 B 并入：U03 23.3s + 点名 parity 95/95；DEV-043 登记）→
  `0d7a496`（8b-4b② 看板 Issue 详情 + snackbar 四面 + ⌘K Git 分区并入：143/143 + B02/B03 过、
  B01 额度红预登记形态；含跟进批 `e87005f`——gitPane snackbar 两测试修 + checkout 行钮反馈缺口
  产品补齐）→ `3c5cce6`（8b-4b 行收口台账：DEV-043 + 两车道门禁/合并/行窗口 parity 239 落账）→
  `c879986`（C12 确定性回归收口：会话快照过期全零 tokenUsage 不覆写 WS 真值——mergeSlotTokenBudget
  守卫 + 受控探针四轮取证，GATE-RECORD「C12 确定性回归定性」节）→ `a4d02c3`（8b-4b 行窗口正式
  闭合：CI 48987631314 双绿回填 + ②跟进小批派单登记）→ `30e223a`/`e69ca67`（R-13① 工具格副标题
  接真并入：ToolSubTruth/withToolSubs 真值派生「—」兜底 + fixture 播种；评审 APPROVED；
  残留移交控制者）→ `2c10063`（8b-4b②跟进小批并入：⌘K 文件/提交·分支分区真实数据 + P3-6 +
  Git history 直达 + 新钉 B04；评审 APPROVED_WITH_FOLLOWUPS 零 P0/P1/P2）→ `c6d05d0`
  （R-13② 设置面演示字面全清接真并入：两行假 MCP/两行假技能 props 双路径 + 两枚真值状态章 +
  accountTitle 随胶囊；评审 APPROVED_WITH_FOLLOWUPS 零 P0/P1/P2）→ `5a01543`（三车道残留收口：
  ⌘K 工具行 + OrbitView tooltip 接 ToolSubTruth 真值 + App 过时注释更正；控制者直核）→
  `ee4ae38`（行窗口布置修复：斜杠装载门 v2 等 nbadge 计数 + R-C18-3 断言窗 5s→15s；
  GATE-RECORD「12-14 接手与三车道并后收口」节）。
- 原三条车道 worktree 与全部历史分支已清理（§7 台账）；`main` 此后只作发布线，不接功能提交。
- **2026-12-10 起 dev 已推送远端**（`a17f5fe` 起；仓库为公开）。此后由控制者在合并窗口后推送 dev
  以触发 CI（EXECUTION-RULES 规则七第 8 条）。

## 3. 成果总账（12-07 核对；「完成」口径见 §1）

| 期 | 状态 | 12-07 增量 |
|---|---|---|
| 第 0–4 期 | 完成，CP1–CP4 通过 | — |
| 第 5 期 Chat | 对账完成；产品接线：5.1、W1-a（权限卡/问答/elicitation）、**W1-b（工具卡注册表）**、**W1-c 整行（指示器/排队/转向 `5f8ab3f` + 定时/附件 `67d86a9`+`340cdb0`）**、**W1-d 整行（瞬态/空态/小项 `f9e120e`+`2363a8d`+`4422715`+跟进 `6a7366a`：用量胶囊真实值+/cost 三行/斜杠真实命令表/fork/编辑重发/C02 选择器/EmptyTranscript 卡/404 snackbar/工具失败卡）**、**W1-d2（C15 断线 chip，`924cbf7`）** 已接；**W1-e 小批①（转录行类五组件）已接（`56169d0`，12-11）**：C19–C23 钉子全量实跑全过；**小批②（对话框类两组件）已接（`19f7273`，12-12）**：C24–C27 + keyboard 链④ gate 扩 .sup（跟进批 28c3952）；③（composer 类，12-12 派单 lane/w1e-3）④ 待接 | 12-09/10：W1-b 核验完成并修复 c24-transcript 恒成立 P1（`689b218`/`71197be`）；W1-c1 评审 APPROVED + 合并窗口全绿（1462/36/26过2跳）；W1-c2 评审 APPROVED + supStateFor 第 7 参 composer + 裁决跟进（withQCard opt-out，对账零变化）+ 合并窗口全绿（1477/36/29过1跳）；W1-d 评审 APPROVED_WITH_FOLLOWUPS（P1-a fork 取证更正见台账）+ 合并窗口全绿（1496/36/32过2跳2败均环境性复跑过）；W1-d2 评审 CHANGES_REQUESTED→P1 收口 + en 键路径 A（`8210f7b`）+ 窗口 65/65、reachability 37/2/0（GATE-RECORD「W1-d2 行收口」节）；12-11：W1-e① 续跑收口（评审 AWF 零 P0/P1、窗口 42过/1跳/1败C17→定向复跑过、自扰披露见台账） |
| 第 6 期 工具面 | 6.1/6.3/6.4、8b-1（C19 编辑器能力）完成；**C20 整批完成**（施工 `faf14c4`+`91e65b3` + 控制者跟进 `50e3ae8`/评审跟进 `7f9865b`；独立评审 APPROVED_WITH_FOLLOWUPS 零 P0；合并窗口全绿；DEV-041 登记）；**6.2 CLI 挂载方案 B 已接（`3af9bdf`，U03 23.3s）**、**6.5 Issue 详情已接（`0d7a496`，B01–B03 + `32a61f7`/`2c10063` 补 B04 与 ⌘K 文件/提交分区）** | 8b-2 起步（fc5bdf0 设计稿增量）→ **首步收口（2aae6c4：稿架三件 + c20 两态登记 + 重提取重钉）** → **行收口（2026-12-10：评审 + 跟进批 + 窗口 89/89 + reachability 35 过 2 跳 1 已知红；GATE-RECORD「C20 行收口」节）** |
| 第 7 期 设置 | 7.1–7.7、**8b（⌘K 四模式）** 完成；**9b-乙 设置缺口四项已接真（`f1e0b93`，12-12：agents 登录/允许规则查看/模型来源只读揭示 + defPermMode 落 permissionMode-last 键 + api 令牌含 requestConfirm + security 开启 reload 同旧壳）；agents 账户「管理」钮 BLOCKED 归 R3**；7.9 与项目重命名占位未做（9c） | 8b 并入（b0cee10：.sv-modes 胶囊三模式接真实数据源，c18-search-* 三态正向对账 DEV-033）；12-11/12：9b-甲 并入 + 9b-乙 行收口（评审 AWF 零 P0 + S 族终裁 + S02 remote 补验；GATE-RECORD「9b-乙并入与 W1-e 小批②行收口」节） |
| 第 8 期 | 未开工；子计划 `plans/X1-412-phase-8.md` 已备（四批拓扑） | — |
| 第 9、10 期 | 未开工 | — |

- B0（集成侧清障）与 B1（修订批 R1 星座头）已于 12-06 施工完毕；**GATE-RECORD L386 的
  `B0B1-GATES-PLACEHOLDER` 全量门禁数字回填仍空**——归入 R1。
- `X1-412-DEVIATIONS.md` pending 仅剩 **DEV-040**（sup-01 稿架底版滞后，待第 9 期施工落地，
  落地前不得用于豁免）。
- 合并裁决记录：p7-8b 与集成树四处冲突按「两边全保」组合——`supStateFor` 第 4 参归一为 W1-a 的
  `interactive`（p7 归档计数让位第 5 参，用例 a3826e1 跟进）、`useSupState` 用 p7 搬家后的调用并参
  （override 扩为 `wizardSup ?? paletteSup`）、App/fixture 条件链并链。验证：tsc + oxlint 0 错，
  supState/palette/sessionMgmt/chatRealSession 四文件 72 例全绿（并入 W1-b 之前的数字）。
- **dev 尖端的验证状态（接手方先看这条；12-07 C20 首步后更新）**：全量基线已建立——
  A 的六门禁基线已回填 GATE-RECORD「dev 承接与仓库清理」第 8 条（f904a9a，L386 占位符同批关闭）；
  C20 首步（2aae6c4）后的全量 parity 四片 = **1263 过 / 1 败 / 1264 例，且唯一败例（entry sprite
  计数 8b-1 遗留漂移）已修并定向复跑 entry 2/2，等价全绿**——数字与归因见 GATE-RECORD
  「C20 首步」节。typecheck / lint / design:check / geometry 36/36 / reachability 22 过 2 跳均绿。
**仍红/仍欠（12-10 傍晚更新）**：服务端默认并发判定**已关闭**——「须隔离」口径 + 17 败归因
（GATE-RECORD「服务端测试默认并发挂死判定」节；隔离下干净基线归第 9 期测试整理）；W1-b 工具卡
真实会话核验**已完成**，并顺手修掉核验取出的产品级 P1——c24-transcript 因 VM messageCount
三处硬编码 0 而在任何有消息的会话上恒成立、转录被永久隐藏（`689b218`/`71197be`）；W1-d 整行
**已完成**（评审 APPROVED_WITH_FOLLOWUPS，P1-a fork 取证更正+假阳性项注销见 GATE-RECORD
「W1-d」节）；**C20 行已收口（2026-12-10：评审 APPROVED_WITH_FOLLOWUPS 零 P0 + 跟进批
`7f9865b` + 窗口 89/89 + reachability 35 过 2 跳 1 已知红 + DEV-041；GATE-RECORD「C20 行收口」节）**；
VM 真 messageCount 修复、
**会话删除传播（暖路径 c24-chat 卡可见性的缺失环节，W1-d BLOCKED 申报）**归第 9 期旧壳窗口；
全量 reachability 的偶发**已解**（12-10 卫生批 `fb59239`：主因是脏起点；dev 尖端全量 36 过 / 2 跳 /
0 败，跑后零残留）；**C12 已知红随 P-2 解除**（`870c664` 修复；12-11 窗口全量单败、定向复跑
通过，环境性留档——GATE-RECORD「P-2 行收口」节）。
- **12-10 傍晚的增量（`fb59239`）**：dev 已推远端，CI 的 `gate` 与 `geometry` 连续两轮绿；reachability
  卫生批并入；「兄弟代理」的来源已更正（GATE-RECORD「12-10 施工记录」第三节）。全量 parity 自 C20
  首步之后没有再跑——最近一次完整数字仍是上面的 1263 / 1 等价全绿，归 C20 行的合并窗口。

## 4. 剩余分期与任务（继承 HANDOFF §4 的 B 编号，不另立双源）

**R1 = B2 收尾 + 遗留回填**（三车道内容已全部并入 dev）。

**12-10 起的施工队列**（裁定原文见 GATE-RECORD「12-10 控制者拍板与施工方式调整」节）：
- **串行队列 S**（动设计稿 / 生成物 / 钉值，同一时刻只有一个车道）：~~C20 收口~~（**2026-12-10
  完成**，GATE-RECORD「C20 行收口」节）→ ~~W1-d2（C15）~~（**2026-12-10 完成**：`924cbf7` 并入，
  窗口 65/65 + reachability 37/2/0 + 三查全空；GATE-RECORD「W1-d2 行收口」节）
  → 9b（C17 / C22 / C23 整合进 sup-01，简报里「组件已对账在库」与事实不符；**已拆 9b-甲/乙，
  两批均已并入、9b 行 2026-12-12 收口**：甲 = 设计稿整合与首步登记，12-11 评审 APPROVED、并入
  `7a54dca`；乙 = 五状态产品接线 + 设置缺口 + P2-2，12-12 评审 APPROVED_WITH_FOLLOWUPS、跟进批
  `c991ca7`、并入 `f1e0b93`；行窗口点名 parity 345/345 实含 `ov\.settings` 全族 96 = P3-3 履行 +
  全量 reachability 46过/1跳/3败→三败例定向复验全过（GATE-RECORD「9b-乙并入与 W1-e 小批②行
  收口」节）；BLOCKED（agents 账户「管理」钮）控制者裁定归 R3 补稿修订）
   → **8b-3（C26 / C27 整合）——已并入 `b54a9c0`（2026-12-11 深夜，行窗口随 W1-e③ 共用、
  全绿；GATE-RECORD「8b-3 并入与 W1-e 小批③行收口」节）；S 段基线全量 parity 于 12-11 23:12
  随前手会话中断（A 片停在第 248 例、无汇总行）——**按「没跑过」处理**，改在 8b-4a 并入后于
  dev 尖端脱离会话重跑（R-2/R-3；中断定性 = 静机 69/69 + 26/26 全过，GATE-RECORD「12-12
  收尾拍板」节）** → S 队列当前为空；R3 回写批改插第 8 期批 3 与批 4 之间（收尾拍板更正一，
  全量 parity 只剩三次：R1b、8.7 总扫、10.6 终验）。每完成一段重提取跑一次全量 parity。
- **并行队列 P**（只做产品接线与服务器小批，不动设计稿；12-10 傍晚调整顺序）：~~P-1 权限模式生效~~
  （**2026-12-10 完成**：`c691419` 并入，R-PERM-1 解封首跑通过、条件跳过只剩 N02；spike 三问备好
  自动化受限档；GATE-RECORD「P-1 行收口」节）→ ~~**P-2 用量真值 + 删除闭环**~~（**2026-12-11 完成**：`870c664` 并入 + 跟进 `5eeb132`；
  评审 APPROVED 零 P0/P1/P2；C12 解除——全量单败定向复跑过、环境性留档；墓碑表有真实删除
  留痕；GATE-RECORD「P-2 行收口」节）→ ~~**8b-4a**~~（**2026-12-12 并入收口**：`9988b23` +
  跟进批 `c8107fe` U01/U02 + 行窗口过 + 窗口内 R-C18-2 确定性回归收口 `aece7d8`〔c26 基线
  副作用 → o03 同族放出规则 + DEV-042，设计侧归一归 R3〕；自扰披露第四例随行记档；GATE-RECORD
  「8b-4a 并入与行收口」节）→ ~~**8b-4b 拆两并行车道**~~（**2026-12-12 并入**：① CLI 挂载
  方案 B `3af9bdf`〔U03 23.3s + 点名 parity 95/95；BLOCKED 裁定 = as-is，DEV-043 登记、
  设计侧归 R3 与 DEV-042 同桌〕；② Issue 详情 + snackbar 四面 + ⌘K Git 分区 `0d7a496`
  〔143/143 + B02/B03 过；B01 两败 = GitHub 匿名额度本机 IP 耗尽，lane 报告 §7 预登记形态，
  reset 后行窗口全量复验〕；含跟进批 `e87005f`——rerender bail-out / install 抹 mock 两测试修
  + checkout 行钮反馈缺口产品补齐；R1b 标记 = 1368 等价全绿〔GATE-RECORD「12-12 接手与
  R1b」节〕）→ **8b-4b② 跟进小批**（⌘K files/commits provider 注册 = App.tsx 调
  useFileTreeData/useGitPanelController；P3-6 project prop = ToolPanes 一行 + BoardSurface 回读
  ——两项都卡①独占文件，①②已并入，控制者直核收口）→ **8b-4b 行窗口**（2026-12-12：点名
  parity 九族并集 239 过 + 全量 reachability 58过/1跳/C12 败→R-4 静机两轮定性=确定性回归→
  行内守卫修复 `c879986` + C12 定向复验两轮过 + sup-states 59/59 = **等价全绿**；三查全空；
  GATE-RECORD「C12 确定性回归定性」节；推送 + CI 待回填）→ **②跟进小批（lane/8b4b3）已并入
  `2c10063` 收口**（⌘K files/commits + P3-6 + Git history 直达 + B04；评审 APPROVED_WITH_
  FOLLOWUPS 零 P0/P1/P2）→ **演示数据清批两小批已并入收口**（R-13① = `30e223a`/`e69ca67`
  工具格副标题〔残留 ⌘K 工具行/OrbitView tooltip/App 注释由控制者残留批 `5a01543` 收口〕；
  R-13② = `db9c60e`/`c6d05d0` 设置面〔评审 APPROVED_WITH_FOLLOWUPS 零 P0/P1/P2〕）→
  **文件树四动作**（R-14，简报 `2026-12-14-r14-brief.md` 已立，行窗口闭后派单）→
  **自定义时间表单**（R-15）→ **插件页签容器**（R-16，不推回写批）→ W1-e④（**范围更正 =
  仅转录媒体两态**；Markdown 扩展 C13 另立小批排④后——收尾拍板更正二）→ 自动化受限档 v1
  （R-6，做法由 P-1 的 spike 给出）→ 9c 剩余（项目重命名）。
  **W1-e 四小批**的前置是 C20（**已满足**）与 W1-d2 收口（**已满足**）。**小批① 已收口（12-11：
  续跑完成 `56169d0`，C19–C23，行窗口过）**；**小批②（对话框类）已收口（12-12：评审
  CHANGES_REQUESTED 零 P0、P1 Esc 契约由跟进批 `28c3952` 收口——keyboard 链④ gate 扩
  `.dialog-layer.sup` + C24–C27 路由钉；并入 `19f7273`，行窗口过；C24–C27）**；**小批③
  （composer 类 3 组件）已并入 `04bbe5f`（2026-12-11 深夜，行窗口与 8b-3 共用全绿：点名
  parity 156/156 + C28–C31 全量首跑全过；两窗口跟进批 `0f0812c`/`11158c1`——C29 期望收口 +
  C17 钉法重设计；GATE-RECORD「8b-3 并入与 W1-e 小批③行收口」节）**；**④ 排队**
  （c12-transcript-media / c12-lightbox 转录媒体侧，简报 `2026-12-11-w1e-b4-brief.md` 已立，
  C32 起顺延，随时可派；**范围更正（12-12）= ④ 只含媒体两态，Markdown 扩展 C13 另立小批
  排④后**）。settings-sup.spec 用独立 **S 族前缀**（S01/S02，12-12 控制者终裁——
  编号撞族归一）。8b-4a（lane/8b4 `7a1ca85`，Q13 + C26/C27 产品成立）评审已 APPROVED
  零 P0/P1/P2（`2026-12-11-8b4a-review.md`；台账「独立评审未派」旧文由「12-12 收尾拍板」节
  更正）——**T06/T07 撞族预裁改 U01/U02** 随并入跟进批。裁定原文见 GATE-RECORD「12-10 施工
  记录」第四节。

R1 各批明细：
- p5 Chat 接线剩余：~~W1-c 前半~~（**W1-c1 完成 `5f8ab3f`**）→ ~~W1-c2~~（**完成 `67d86a9`+`340cdb0`**，
  W1-c 整行关闭）→ ~~W1-d~~（**整行完成 `f9e120e`+`2363a8d`+`4422715`+跟进 `6a7366a`**，评审
  APPROVED_WITH_FOLLOWUPS；W1-d2 = C15 断线 chip 独立小批未接——需整合进 sup-01 重提取重钉，
  **与 C20 施工串行**，简报原文见 12-10-w1d-brief.md C15 节与 GATE-RECORD「议程外补登记」C15 行；
  暖路径「会话消失后卡片可见」可见性半边 BLOCKED——删除传播归第 9 期，见台账）→ **W1-e**
  第二批补稿 12 组件按四小批接进产品。
- p6 工具面剩余：C20 施工（设计稿增量与登记四件套已落＝**首步收口 `2aae6c4`**；施工 = ConfirmActionModal /
  NewBranchModal 等五弹窗换 `.dlg` 外观 + 构建时同构迁移；**行动项：评审 P2-1——`#dlgConfirm` 底版
  的 confirmTitle/confirmDelete 双份 id 须真摘或改壳内作用域选择器，否则接线会绑到被藏的底版**）、
  C26/C27、**8b-4 产品缺口**（CLI 挂载方案 B、看板 Issue 详情、snackbar、给 p7 导出 ⌘K 三分区数据源）、
  9 收尾。
- p7 剩余：**9b** C17/C22/C23 + 设置缺口；**9c** `#dlgWorktree` 并轨 + 项目重命名；10 收尾。
- 遗留：~~GATE-RECORD L386 占位符回填~~（已完成，f904a9a）；~~W1-b 工具卡真实会话核验~~
  （已完成 2026-12-09——取出并修复 c24-transcript 恒成立 P1，`689b218`/`71197be`，见 GATE-RECORD
  「W1-b 工具卡核验」节）；**旧壳窗口新增一项：VM session messageCount 三处硬编码 0 的真值修复**
  （`useProjectsState.ts:616` / `projects-with-sessions-fetch.service.ts:125` /
  `session-upsert-broadcast.service.ts:50`——m3x 侧已由第 6 参真值接线绕开，数据层真值归第 9 期）；
  W1-a 的 **BLOCKED（R-PERM-1）**——**12-10 已裁定专项授权**（并行队列 P 的权限模式小批；
  目标、边界与回退条件见 GATE-RECORD「12-10 控制者拍板」第 1 条）。

**R2 = B3 第 8 期**：四批拓扑照 phase-8 执行（批 1 = 8.1 轨道条 ∥ 8.4 Bubbles ∥ 8.2+8.3 ∥
8.8 对比度 ∥ 8.6 草案；批 2 = 8.5 触控两档+对话框无障碍；批 3 = 8.6 C25 整合；批 4 = 8.7 + 8.9 串行殿后）。

**R3 = B4 修订批 R2（SSOT 回写，只重钉一遍）+ B5 第 9 期**（`src/shared/` 迁移+lint 守卫、信封
消费点审计、/cost 扩、109 个 node:assert 遗留测试定点迁移、功能对账表逐行 reachability、CP6）。

**R4 = B6 第 10 期**（入口互换/删旧代码 10.1–10.7；10.5 冒烟依赖 R1 的 p5 成果）。

每期收口 = §8 验收清单 + GATE-RECORD 一节（CP 闸门照旧）。

## 5. 硬规则指针（派单与施工前必读 EXECUTION-RULES 全文）

- 门禁分层（规则一 + 规则七）：实现代理批内只跑任务级 vitest/grep parity/lint/typecheck/本批 spec；
  合并窗口按「行」开，控制者跑点名 parity 的并集 + 全量 reachability；`test:client` / `geometry` /
  `design:check` / 构建泄漏检查由 CI 的 `gate` 与 `geometry` 两个阻断作业承担（推 dev 触发）。
- 全量 parity：`workers: 2`、分片脚本 `scripts/parity-shards.sh`（**R-1 已落地 = 九片**
  `771519a`：A1–A4 / B / C1–C3 / D，单片 ≤200 上限按 `--list` 实数勘正执行——c30 并入 A4、
  l0 拆三；`check` 模式做例数 + 并集逐例相等机器校验，见 GATE-RECORD「R-1/R-2 落地小批」节）、
  Playwright 墙钟 5400s、`@180ms` 不自动重试；只在建基线、CP 闸门与最终验收、串行队列一段重提取
  完成之后跑，连续多个重提取只跑一次。R1 的 W1-d2、9b、8b-3 段的全量已于 12-11 随会话中断——
  按「没跑过」处理，R1b 改在 8b-4a 并入后脱离会话跑（R-2/R-3）；此后全量 parity 只剩三次：
  R1b、第 8 期 8.7 总扫（覆盖回写批重钉）、10.6 终验（收尾拍板更正一）。**任何预计超过 30 分钟
  的门禁一律经 `scripts/detached-gate.mjs` 脱离会话起跑（R-2 已落地），运行期间冻结根 checkout。**
- 并行分工（规则七）：一个控制者 + 同时最多两个实现代理，短命 worktree 按目录分工；串行队列 S 与
  并行队列 P 见 §4。
- 测试进程：一律经 `scripts/guarded-test.mjs` 包装器；组件测试禁 `node:assert`（oxlint 强制）；
  挂死一次禁原样重跑（退出码 86 = 挂死）。
- 环境：Node 走 `~/.nvm/versions/node/v22.22.0`；reachability 跑前 `npm run gate:precheck`、
  `channel: 'chrome'`。
- **reachability 起的是真 agent**：服务端 spawn 的 CLI 带用户的全套工具与 MCP；卫生批的提示词约束与
  空 cwd 是约束、不是隔离（GATE-RECORD「12-10 施工记录」第三节）。全量只在合并窗口由控制者跑并
  全程有人盯；跑前记时间戳、跑后三查（§9.1）。C12 在 P-2 并入前是已知红。
- 接线边界（规则五⑥）：只消费 `src/modules/**` 既有导出，缺出口写 BLOCKED 交控制者。
- git：不 rebase、不 stash、不 reset；conventional 中文 message；车道分支不 push，控制者在合并
  窗口后推送 dev（规则七第 8 条）。

## 6. 证据产物路径

- **唯一执行工作区**：仓库根 `.superpowers/sdd/X1-412-REFACTOR-PLAN/`（不入库，已被根 .gitignore
  的 `.superpowers/` 规则忽略）。12-07 已把原三个车道 worktree 的取证产物归拢进来：
  `lane5/`（49 项）、`lane6/`（25 项，含 `X1-412-REFACTOR-PLAN/2026-12-06-b2-gates/`）、
  `lane7/`（39 项）。新取证直接落此目录，不再按 worktree 分放。
- `/tmp` 引用一律视为死链（GATE-RECORD L432 先例）；实验脚本走包装器。

## 7. 清理台账（2026-12-07；删除即不可逆，内容去向以 dev 可达性兜底）

**移除的 worktree（5）**：`.worktrees/m3x-p5-chat`、`.worktrees/m3x-p6-tools`、
`.worktrees/m3x-p7-settings`、`.worktrees/m3x-x1-412`、`.worktrees/m3x-x1-412/.worktrees/m3x-ctrl-fixes`（嵌套，先内后外）。

**删除的分支（13）→ 内容去向**：

| 分支 | 最终提交 | 去向 |
|---|---|---|
| feat/m3x-x1-412-ui（集成分支） | 7c52648 | dev 快进直达 |
| feat/m3x-ctrl-serverfixes | 7c52648 | 同上（空车道，与集成同点） |
| feat/m3x-p7-8b | b0cee10 | dev 合并提交 951a12c |
| feat/m3x-p5-wiring | ca3357a（W1-b） | dev 合并提交 3219adb |
| feat/m3x-p6-surface8b | fc5bdf0（8b-2 起步） | dev 合并提交 b65358b |
| feat/m3x-p5-chat | f57d1c8 | 7c52648 祖先 |
| feat/m3x-p5-batch10d | 1133814 | 7c52648 祖先（393edce 并入） |
| feat/m3x-p6-tools | 628b3fd | 7c52648 祖先（ff59129 并入） |
| feat/m3x-p7-settings | 035a95a | 7c52648 祖先（a5e268b 并入） |
| feat/m3x-authenvelope | 80560aa | 7c52648 祖先（554bfa8 并入） |
| feat/m3x-dialogstack | 28219ec | 7c52648 祖先（309f3fa 并入） |
| feat/m3x-closure | a8ac476 | 与集成树 0818985 同内容（树差仅为集成侧后续演进），已收编 |
| backup/x1-412-ui-pre-integration-20261205 | 7f…（7c52648 祖先） | 集成后原备份使命完成 |

保留引用：`main`、`origin/main`、tag `v3.49.1`（三点同指 60781ce）+ `dev`。
git reflog 对被删分支尖端另有 90 天兜底。

## 8. 仍在用户手里的事

1. **推翻任何预裁/裁定**：GATE-RECORD 对应条目末尾追加「【用户推翻】……」（HANDOFF §7 口径继续有效）。
2. **CP7 的 10.7**：第 10 期做到 10.6（§8 全部勾选、门禁全绿）即停——推送、开 PR、合并到 main 与发布
   须用户同意（12-10 裁定第 3 条）。CP6 的【控制者暂缓】项在此之前一次性呈用户过目。
3. （已关闭）dev 推送：2026-12-10 已推送，见 §2。

## 9. 接手程序（2026-12-09 立；来源 = 首次 dev 接手的指令三段并库，含当日实战修订）

以后谁接手，只需要读本文（§1–§5 是现状与规则，本节是**程序**）。接手者与被接手者互为备份，
每一步进展都要落库（提交 + GATE-RECORD + §3/§4 状态表），不能只留在会话里。

### 9.1 环境（任何命令之前）

- 本机默认 node 是 v24，不能用。每个 shell 先执行
  `export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"`。所有 npm 命令（install / ci /
  rebuild 也算）都必须在 v22 下跑：better-sqlite3 按 Node ABI 编译，v24 下动过 npm 服务端测试会
  整片 ERR_DLOPEN_FAILED（12-07 实测 261 败）。复发修复：v22 下 `npm rebuild better-sqlite3`。
- 跑任何会起服务端的命令（reachability、npm run test、npm run dev）之前先
  `source ~/.devanywhere-wt-m3x/env.sh`——本机有活着的桌面版（19527），不做会被挤掉。
- **布置冲突警示（12-09 实测）**：reachability 的 webServer 是 `npm run dev`（concurrently 起
  后端+Vite，`--kill-others`）——**不要预先手起隔离后端再跑 reachability**（3012 被占 →
  server:dev 绑定失败 → Vite 被连带杀 → ERR_CONNECTION_REFUSED）；让它自管全套。需要预起后端的
  只有 parity 定向复跑（entry 类）与手写 Playwright 库脚本。
- 重活一件一件跑。Playwright 类门禁自带 gate:precheck，被拒绝就等，不要绕过。
- git：不 rebase、不 stash、不 reset；车道分支不 push，控制者在合并窗口后推送 dev（规则七）。
- **reachability 的守卫与三查（12-10 起）**：`playwright.reachability.config.ts` 在缺 `DEVANYWHERE_HOME`、
  或它指向 `~/.devanywhere` 时直接判红——红在加载配置那一刻，不会起服务端。跑前记一个时间戳文件，
  跑后三查：`git status --porcelain` 为空、`~/reach-chat-fixture` 与 `~/reach-perm-fixture` 为空、
  `find ~/.claude/projects -type d -name memory -newer <时间戳文件>` 为空。任何一项不对就停并取证。
- **推送 dev 的配方**（控制者在合并窗口后执行；不改全局配置、不切换活跃账号、不输出令牌；推之前
  `git ls-files | grep -i -E '\.env|credential'` 自查一遍已跟踪的敏感文件）：
  `TOK="$(gh auth token --user EnduraBlitz)" && GH_TOKEN="$TOK" git -c credential.helper= -c 'credential.helper=!f() { echo username=EnduraBlitz; echo "password=$GH_TOKEN"; }; f' push origin dev`
  推完等 CI 的 `gate` 与 `geometry` 两个作业绿。手动触发 CI 同样要借发布身份；它与推送触发共用
  一个并发组，推完立刻手动触发会取消推送那一轮。`geometry` 可能因 macOS arm64 runner 容量不足被
  平台取消（排队 15 分钟、零步骤）——这不是回归，处置见 GATE-RECORD「12-10 施工记录」第 24、25 条。

### 9.2 接手现场（第一步）

1. `git status --porcelain` 与 `git log --oneline <上一次接手基点>..HEAD`：有提交逐条读说明；
   有未提交改动先读 diff 判断是半成品还是完成品——不丢（不 reset/checkout 覆盖/stash），
   看不懂原样保留并记进 GATE-RECORD。**完成品直接提交**（写明判定依据）。
2. 台账对账：前手若跑完门禁未落库，逐项核数字于日志（执行工作区）后照录进 GATE-RECORD
   「dev 承接与仓库清理」模式（台账只追加，不改别人写的条目），清掉对应占位符。这是接手第一个提交。
3. 后台残留：`ps` 确认没有前手的 runner/服务还在跑。日志仍在增长就等；十分钟以上不增长且确认
   属本仓库的，按记录的 pgid 结束进程组。只结束确认过的 pid，禁按名字 pkill。
4. **来路不明的文件或改动（12-10 更正）**：本机没有并发在线的兄弟代理——12-09 判定的「兄弟代理」
   实为 reachability 测试放出的失控回合（GATE-RECORD「12-10 施工记录」第三节）。发现不认识的
   未跟踪文件或在途改动：不删不动，先查 `grep -l '"entrypoint":"sdk' ~/.claude/projects/*/*.jsonl`
   里的 `lastPrompt` 与工具调用再归因；未经评审的产物不作为完成声明的证据。**共享文件 `git add`
   前重查 `git status`**：认出「我没改过的 hunk」就先停下来归因；扫入了要在提交信息里逐条申报。

### 9.3 已知红的核验程序

接手指令/台账里列出的「已知红」每条都要按其成因文档走**定向核验**并回填台账（全部核完才算接手
完成）：布置依赖类（如 entry.spec 要隔离后端）→ 布置后定向复跑；成因未定类（如服务端默认并发）
→ 按指令设计的数据点组取证并写判定节；核验被新问题阻断（12-09 的 c24-transcript P1）→ 新问题
按正常批走修复 + 评审 + 台账，核验随后补完。「仍然红才算新问题」——核验前它不算回归。

### 9.4 证据标准与硬约束（每批通用）

- 每批完成声明分两栏：「对账数字」「产品可达性证据」；每个数字都能在日志里找到出处
  （日志落执行工作区，`/tmp` 引用视为死链——macOS 重启清空）。
- 「已接」的证据只有两种：现有产品路径的 reachability 钉子通过，或真实会话人工走通并记下步骤。
  jsdom 测试不算；跳过的用例不算通过，逐条写明原因。**可见性类核验必须断言可见**
  （toBeVisible/包围盒），toContainText 类文本断言对 display:none 也成立——C01 盲区先例。
- 不造假绿：不放宽阈值、不加 allowlist、不用 `--test-force-exit`；挂死（退出码 86）后禁止原样
  重跑，先定位。单败按「-t/--grep 隔离复跑，过则记环境性并留档」处置。
- 测试只走 `npm run test:client` / `test:guard`（经包装器）；组件测试禁 node:assert。
- 接线只消费 `src/modules/**` 既有导出，缺出口写 BLOCKED 上报（控制者裁决走旧壳窗口还是专项
  授权）；产品界面不显示假数据，拿不到显示「—」。
- 已落定的预裁不推翻，有异议列给用户；需要用户拍板的（范围取舍、预裁异议、BLOCKED 归属）停下来问。
- 共享文件（states.ts / supState.ts / App.tsx / DesignFixturePage.tsx / 补稿件）diff 出现删除行
  必须逐行申报（规则五④）。
