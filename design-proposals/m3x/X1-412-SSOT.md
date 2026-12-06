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
| 第 5 期 Chat | 对账完成；产品接线：5.1、W1-a（权限卡/问答/elicitation）、**W1-b（工具卡注册表）** 已接；其余大面积未接 | W1-b 并入（ca3357a：真实会话工具行经五变体注册表出卡，demo 路径逐字保留，jsdom 19 例全绿） |
| 第 6 期 工具面 | 6.1/6.3/6.4、8b-1（C19 编辑器能力）完成；6.2 CLI 面未挂产品、6.5 Issue 详情未接、C20 施工未开始 | 8b-2 起步：C20 Git 确认弹窗整合增量落 sup-01（fc5bdf0，Q7/Q8 按 12-06 预裁） |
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
- **dev 尖端的验证状态（接手方先看这条）**：已跑并全绿 = `npm run typecheck`（客户端 + 服务端）、
  `npm run lint`（0 错，166 警告为既有基线）、`npm run test:client --` supState / palette / sessionMgmt /
  chatRealSession / chatToolWiring 五文件 82 例。**未跑 = 全量门禁**（`test:client`、`test`、`parity`、
  `geometry`、`reachability`、`design:check`、`build`）——dev 尖端的全量基线尚未建立，是接手后的
  **第一件事**：跑一遍、把数字回填 GATE-RECORD「dev 承接与仓库清理」节，连同 L386 占位符一起清掉。

## 4. 剩余分期与任务（继承 HANDOFF §4 的 B 编号，不另立双源）

**R1 = B2 收尾 + 遗留回填**（三车道内容已全部并入 dev，此后单线施工、按批提交）：
- p5 Chat 接线剩余：**W1-c** 指示器与 comp-top 第二批（排队/转向/定时/附件）→ **W1-d** 瞬态空态
  小项（EmptyTranscript、C15 断线、404 snackbar、fork/编辑重发、C02 选择器、用量胶囊、斜杠菜单、
  /cost 真实三行）→ **W1-e** 第二批补稿 12 组件按四小批接进产品。
- p6 工具面剩余：C20 施工（设计稿增量已落）、C26/C27、**8b-4 产品缺口**（CLI 挂载方案 B、看板
  Issue 详情、snackbar、给 p7 导出 ⌘K 三分区数据源）、9 收尾。
- p7 剩余：**9b** C17/C22/C23 + 设置缺口；**9c** `#dlgWorktree` 并轨 + 项目重命名；10 收尾。
- 遗留：GATE-RECORD L386 占位符回填；W1-a 的 **BLOCKED（R-PERM-1）**——实测 CLI 按 config 放行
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
