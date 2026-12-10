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
  `a3826e1`（双参用例跟进）→ `b6ca240`（.superpowers 忽略）。
- 原三条车道 worktree 与全部历史分支已清理（§7 台账）；`main` 此后只作发布线，不接功能提交。
- dev 目前只在本地——是否推送远端做备份，仍在用户手里（§8）。

## 3. 成果总账（12-07 核对；「完成」口径见 §1）

| 期 | 状态 | 12-07 增量 |
|---|---|---|
| 第 0–4 期 | 完成，CP1–CP4 通过 | — |
| 第 5 期 Chat | 对账完成；产品接线：5.1、W1-a（权限卡/问答/elicitation）、**W1-b（工具卡注册表）**、**W1-c 整行（指示器/排队/转向 `5f8ab3f` + 定时/附件 `67d86a9`+`340cdb0`）**、**W1-d 整行（瞬态/空态/小项 `f9e120e`+`2363a8d`+`4422715`+跟进 `6a7366a`：用量胶囊真实值+/cost 三行/斜杠真实命令表/fork/编辑重发/C02 选择器/EmptyTranscript 卡/404 snackbar/工具失败卡）** 已接；W1-e 未接；W1-d2（C15 断线 chip，需 sup-01 重提取与 C20 施工串行）未接 | 12-09/10：W1-b 核验完成并修复 c24-transcript 恒成立 P1（`689b218`/`71197be`）；W1-c1 评审 APPROVED + 合并窗口全绿（1462/36/26过2跳）；W1-c2 评审 APPROVED + supStateFor 第 7 参 composer + 裁决跟进（withQCard opt-out，对账零变化）+ 合并窗口全绿（1477/36/29过1跳）；W1-d 评审 APPROVED_WITH_FOLLOWUPS（P1-a fork 取证更正见台账）+ 合并窗口全绿（1496/36/32过2跳2败均环境性复跑过） |
| 第 6 期 工具面 | 6.1/6.3/6.4、8b-1（C19 编辑器能力）完成；6.2 CLI 面未挂产品、6.5 Issue 详情未接、**C20 首步（登记）完成、施工未开始** | 8b-2 起步（fc5bdf0 设计稿增量）→ **首步收口（2aae6c4：稿架三件 + c20 两态登记 + 重提取重钉；design:check / extract.test / slices.spec 三红转绿；评审 P2-1「底版 id 让位」归施工批）** |
| 第 7 期 设置 | 7.1–7.7、**8b（⌘K 四模式）** 完成；7.9 与若干动作占位未做 | 8b 并入（b0cee10：.sv-modes 胶囊三模式接真实数据源，c18-search-* 三态正向对账 DEV-033） |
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
**仍红/仍欠（12-10 W1-d 收口后更新）**：服务端默认并发判定**已关闭**——「须隔离」口径 + 17 败归因
（GATE-RECORD「服务端测试默认并发挂死判定」节；隔离下干净基线归第 9 期测试整理）；W1-b 工具卡
真实会话核验**已完成**，并顺手修掉核验取出的产品级 P1——c24-transcript 因 VM messageCount
三处硬编码 0 而在任何有消息的会话上恒成立、转录被永久隐藏（`689b218`/`71197be`）；W1-d 整行
**已完成**（评审 APPROVED_WITH_FOLLOWUPS，P1-a fork 取证更正+假阳性项注销见 GATE-RECORD
「W1-d」节）；C20 施工（五弹窗 .dlg 迁移 + 评审 P2-1 行动项）未开工；VM 真 messageCount 修复、
**会话删除传播（暖路径 c24-chat 卡可见性的缺失环节，W1-d BLOCKED 申报）**归第 9 期旧壳窗口；
全量 reachability 的 C12/N11 在整套负载下时序敏感（画布残留节点累积放大），隔离复跑均过——
instance 卫生（跑前清残留节点）归测试整理批考虑。

## 4. 剩余分期与任务（继承 HANDOFF §4 的 B 编号，不另立双源）

**R1 = B2 收尾 + 遗留回填**（三车道内容已全部并入 dev，此后单线施工、按批提交）：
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
  W1-a 的 **BLOCKED（R-PERM-1）**——实测 CLI 按 config 放行
  仍不可解封，随 8b-4 或第 9 期旧壳窗口裁决（规则五⑥）。

**R2 = B3 第 8 期**：四批拓扑照 phase-8 执行（批 1 = 8.1 轨道条 ∥ 8.4 Bubbles ∥ 8.2+8.3 ∥
8.8 对比度 ∥ 8.6 草案；批 2 = 8.5 触控两档+对话框无障碍；批 3 = 8.6 C25 整合；批 4 = 8.7 + 8.9 串行殿后）。

**R3 = B4 修订批 R2（SSOT 回写，只重钉一遍）+ B5 第 9 期**（`src/shared/` 迁移+lint 守卫、信封
消费点审计、/cost 扩、109 个 node:assert 遗留测试定点迁移、功能对账表逐行 reachability、CP6）。

**R4 = B6 第 10 期**（入口互换/删旧代码 10.1–10.7；10.5 冒烟依赖 R1 的 p5 成果）。

每期收口 = §8 验收清单 + GATE-RECORD 一节（CP 闸门照旧）。

## 5. 硬规则指针（派单与施工前必读 EXECUTION-RULES 全文）

- 门禁分层（规则一）：实现代理批内只跑任务级 vitest/grep parity/lint/typecheck/本批 spec；
  全量 test:client/parity/geometry/design:check 由控制者合并窗口**串行**跑并回填 GATE-RECORD。
- parity 口径：`workers: 2`、四片分片（`scripts/parity-shards.sh`，A524/B180/C388/D58）、
  Playwright 墙钟 5400s、`@180ms` 不自动重试。
- 测试进程：一律经 `scripts/guarded-test.mjs` 包装器；组件测试禁 `node:assert`（oxlint 强制）；
  挂死一次禁原样重跑（退出码 86 = 挂死）。
- 环境：Node 走 `~/.nvm/versions/node/v22.22.0`；reachability 跑前 `npm run gate:precheck`、
  `channel: 'chrome'`。
- 接线边界（规则五⑥）：只消费 `src/modules/**` 既有导出，缺出口写 BLOCKED 交控制者。
- git：不 push、不 rebase、不 stash、不 reset；conventional 中文 message；未经用户要求不 push。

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

1. **dev 是否推送远端备份**：约 250 个提交（含全部 X1-412 成果）截至 12-07 只存在于本机；
   遵「未经要求不 push」约定未推。建议尽早 `git push -u origin dev`。
2. 推翻任何预裁/裁定：GATE-RECORD 对应条目末尾追加「【用户推翻】……」（HANDOFF §7 口径继续有效）。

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
- git：不 push、不 rebase、不 stash、不 reset。

### 9.2 接手现场（第一步）

1. `git status --porcelain` 与 `git log --oneline <上一次接手基点>..HEAD`：有提交逐条读说明；
   有未提交改动先读 diff 判断是半成品还是完成品——不丢（不 reset/checkout 覆盖/stash），
   看不懂原样保留并记进 GATE-RECORD。**完成品直接提交**（写明判定依据）。
2. 台账对账：前手若跑完门禁未落库，逐项核数字于日志（执行工作区）后照录进 GATE-RECORD
   「dev 承接与仓库清理」模式（台账只追加，不改别人写的条目），清掉对应占位符。这是接手第一个提交。
3. 后台残留：`ps` 确认没有前手的 runner/服务还在跑。日志仍在增长就等；十分钟以上不增长且确认
   属本仓库的，按记录的 pgid 结束进程组。只结束确认过的 pid，禁按名字 pkill。
4. **并发同事检查（12-09 新增）**：接手期间可能有兄弟代理并发在途（本机互为备份轮班制）。
   发现来路不明的未跟踪文件/修改先查证（mtime + 内容头注），不删不动；判定后善用其产物
   交叉印证。**共享文件 `git add` 前重查 `git status`**：add 整个文件会把同事的同文件在途编辑
   连带扫入你的提交——扫入了就在提交信息逐条申报（先例：689b218 的【来源申报】）。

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
