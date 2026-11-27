# X1-412 门禁记录

每一期一行。数字都来自实际运行的输出，日志在执行工作区（`.superpowers/sdd/X1-412-REFACTOR-PLAN/`，不入库）。

| 期 | 日期 | commit | lint | typecheck | test | test:client | parity | geometry | reachability | 备注 |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 2026-11-28 | fd609cd | 0 错误 / 162 警告 | 通过 | 1126 过 / 2 败 / 1 跳过 | 122 文件 / 803 过 | — | — | — | 基线（Node v22.22.0，不带隔离变量）。2 败均为既有问题：① `zcode-runtime.test.js` 的 `builtinConfigEnv` 断言——本机有真实的 `~/.zcode` 运行时配置，环境相关；② `project-clone.routes.test.ts` 的最后一个用例在全量并行下偶发挂起（单跑 4/4 通过）。托管 CI 上 `main@1ce619d` 为绿。详见计划附录 A 的 V-20 |
