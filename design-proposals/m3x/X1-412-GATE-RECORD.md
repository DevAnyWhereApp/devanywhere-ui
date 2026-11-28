# X1-412 门禁记录

每一期一行。数字都来自实际运行的输出，日志在执行工作区（`.superpowers/sdd/X1-412-REFACTOR-PLAN/`，不入库）。

| 期 | 日期 | commit | lint | typecheck | test | test:client | parity | geometry | reachability | 备注 |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 2026-11-28 | fd609cd | 0 错误 / 162 警告 | 通过 | 1126 过 / 2 败 / 1 跳过 | 122 文件 / 803 过 | — | — | — | 基线（Node v22.22.0，不带隔离变量）。2 败均为既有问题：① `zcode-runtime.test.js` 的 `builtinConfigEnv` 断言——本机有真实的 `~/.zcode` 运行时配置，环境相关；② `project-clone.routes.test.ts` 的最后一个用例在全量并行下偶发挂起（单跑 4/4 通过）。托管 CI 上 `main@1ce619d` 为绿。详见计划附录 A 的 V-20 |
| 1 | 2026-11-28 | fa6680c | 0 错误 / 162 警告 | 通过 | 1126 过 / 2 败 / 1 跳过 | 123 文件 / 805 过 | 25 / 25（compact 的 4 个用例 W3 按原因挂起） | 5 / 5 | — | 对账管线走通，首个表面（L2 画布顶栏）三判据全过。服务端 2 败均在 `zcode-runtime.test.js`（一个本机环境、一个全量下偶发），与基线一致；服务端代码零改动。本机服务端套件的既有状况见计划附录 A 的 V-27 |
| 2 | 2026-11-28 | dd824ca | 0 错误 / 162 警告 | 通过 | 1127 过 / 1 败 / 1 跳过 | 126 文件 / 848 过 | 81 / 81（menu-model 的 medium W3 按原因挂起） | 5 / 5 | — | CP2 落地：基座五引擎 + 基元 + 偏差登记 + 第一批补稿 17 状态纳为事实源（`s22-sup.css` 双钉基准、`designUrl`、sup-states 锁定 spec）。PROP-001/002 修订回写 SSOT 并实测（expanded 可见性 0/140→140/140；compact 菜单左缘 −6→111，内容左缘 63）；PROP-003 核实为误判（SSOT 通用 anchor 绑定本就覆盖 modelChip），登记表已更正。rebase main 无漂移后重跑。服务端 1 败同 V-20（本机环境），服务端代码零改动 |
