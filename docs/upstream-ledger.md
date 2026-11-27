# 上游增量处置台账（release-PR 粒度）

> 立账 2026-11-05（owner 裁决）。上游增量管理采用 **release-PR 粒度两级漏斗**，取代早期逐 commit 模式：
>
> - **决策层**：逐 [release log](https://github.com/siteboon/claudecodeui/releases) 逐 PR 裁决——吸收 / 跳过 / 已覆盖 / 无关，每条带证据级；结论记本表。
> - **执行层**：仅入围项做 commit 级移植（worktree 分支 + PR，落地前冲突面重验，数据面/接收端补三机证据）。
>
> 基线：fork 点 = 上游 **v1.37.3**（release commit `5e73a49`，2026-09-08；本仓 init `4b4618aa` 为其内容重导入，无共同 git 历史——永不 merge，只能逐条移植）。本表覆盖 **v1.37.4 → v1.37.8**（release commit `2053f3d`，2026-11-07；基线已随 2026-11-09 巡检推进）。
> 方法论、分叉点定位与复现命令：`docs/upstream-study.md`（期Ⅰ/期Ⅱ 为历史期归档）。证据分级沿用本仓纪律。

## 裁决标记

**[已吸收]**（落地 PR 号）· **[已覆盖]**（本仓树已有等价实现，附对拍证据）· **[提前吸收]**（上游 open PR 未合并即落地——**对账义务**：上游以变更形态合并时须 diff+reconcile，凭证在各 commit body 的 merge-base 记录）· **[⏸挂起]**（有证据的跳过多吸，待单独立项）· **[R]** 跳过/拒绝（带理由）· **[P3]** 暂存，随巡检复评

> **waves 已全量落地（2026-11-05/07）**：wave2 #164（9 项）· wave3 #167（5 项：clone-token 脱敏安全修复等）· wave4 #168（7 项：排队合流等）· **wave6 #174（10 项：v1.37.5/v1.37.7 released 收尾，含 3 文件 5 块与 #172 的冲突调和）** · **wave7 #176（10 项：open PR 提前吸收，见「提前吸收」节）**· **wave8 #188（TaskMaster 自带化：数据面原生化 + 门槛解除）** · **wave9 #191（Browser Use 激活：运行时自举四缺口修复 + D15 上传工具；owner 并行会话）** · **wave10 #195（v1.37.8 收尾 5 项 + D17 证据化跳过）** · **wave11 #194（parse-prd 点亮：AI 面自家 provider 化；本会话）** · **wave12 #202（D17 转向：服务端半边移植 + fork 原生 Steer 入口；owner 并行会话）** · **wave13 #206（GitHub Issues 看板 Phase 1 只读版：零依赖原生模块——两列看板/搜索过滤排序/详情评论模态/per-project localStorage/env token；本会话，二次 wave12 撞号顺延为 13）**。v1.37.4→tip 共 **68 项已吸收、2 项已覆盖**（wave8 自带化另计），验证全绿（typecheck 0、server/vitest 全量、三机 e2e，原文在各 PR 真机证据节）。**wave 编号冲突说明（2026-11-09）**：owner 双会话并行推进致 wave9/10 撞号（owner 并行会话 Browser Use / v1.37.8 收尾 vs 本会话 parse-prd 顺延 **wave11**）；此后新波次从 wave12 起编，台账为唯一落账面。
> 遗留【未验证】：#1483 bashEditDiff 与 #1725 elicitation 真实端到端效果（需已认证机器手动验证后回填）；#1428 浅色 xterm 三机目视对比；#1394 `~/.claude/sessions` 三机无 CLI 会话时无可见差异；#1583 挂起的 background-work 链单独立项。

---

## v1.37.3 —— 分叉点，零增量

init 即 v1.37.3 内容（`5e73a49`），无可处置 PR【实测：两条独立证据——本仓继承 tag 止于 v1.37.3、study 期Ⅰ定位】。

## v1.37.4（2026-10-09，52 commits ≈ 50 PR）

逐 commit 裁决在 study 期Ⅱ §三-§六（P1 10 / P2 13 / P3 13 / 抛 7），本表为 PR 级状态总账：

| 上游 PR | 内容 | 裁决 | 落地 / 理由 |
|---|---|---|---|
| #1312 #1166 | sidebar 吸顶 / Running 折叠 | [已吸收] | 第一期 PR #50 |
| #1333 | opencode 会话模型 id 前缀 | [已吸收] | #51 |
| #1323 | GLM Usage 插件推荐 | [已吸收] | #52 |
| #1328 | 印尼语 | [已吸收] | #53（按语言集裁剪适配） |
| #1307 | 工作区图片路径渲染 | [已吸收] | #48 |
| #1295 | compaction 一行可读 | [已吸收] | #49 |
| #1303 | provider stderr ANSI 清理 | [已吸收] | #47 |
| #1277 | codex typed rollout 恢复 | [已吸收] | #46 |
| #1420 | 新会话首消息单投递 | [已吸收] | wave1 PR #68（2026-10-12） |
| #1408 | token 刷新/切语言不重挂载 | [已吸收] | #68 |
| #1332 | Safari IME Enter 不误发 | [已吸收] | #68 |
| #1380 | Tab 补全不执行 | [已吸收] | #68 |
| #1386 | 折叠工具组跨 tick 记忆化 | [已吸收] | #68 |
| #1421 | 懒加载行带缘防闪烁 | [已吸收] | #68 |
| #1411 | @ 文件列表重拉 | [已吸收] | #68 |
| #1434 | 排队消息等待后台 | [已吸收] | #68 |
| #1346 | codex 纯图片 prompt | [已吸收] | #164（P1 未竟；46 行 .ts→.js 适配） |
| #1494 | cursor 登录误报 timeout | [已吸收] | #164（P1 未竟；手移植 + clearAgentCommandCache 测试适配） |
| #1393 | 主题跟随系统外观 | [已吸收] | #164（修实测缺陷；locale 清单分叉适配） |
| #1405 | 桌面最大化视图保持 | [已吸收] | #164（8 行） |
| #1344 | opencode 藏子会话 | [已吸收] | #164（78 行；补 seed schema parent_id hunk） |
| #1483 | Bash diff 行显示 | [已吸收] | #167（1157 行；4 工具渲染文件逐字节零冲突；i18n 7/14 locale，th/vi 自译） |
| #1256 | @ 引用落点 | [已吸收] | #167（632 行；实测推翻预警：Markdown.tsx 与上游前像逐字节一致，9/12 文件直落） |
| #1485 | 聊天断连提示 | [已吸收] | #167（479 行；三态 connectionStatus 接入本仓 3 秒重连循环） |
| #1394 | CLI 驱动 turn 报 running | [已吸收] | #168（288 行；liveness 服务原样 + listRunningSessions 按我方形状扩展） |
| #1258 | 侧栏显示会话标题非 prompt | [已吸收] | #168（450 行；【已覆盖】验证不成立——同步器与上游前像逐字节相同，旧 bug 仍在） |
| #1409 | 编辑器丢弃未保存前确认 | [已吸收] | #168（967 行；code-editor 六件直套 + viewHost/Settings 锚点适配） |
| #1428 | shell 跟随明暗主题 | [已吸收] | #168（1388 行；主题文件落 getConfigDir()；DVA codex 定制保留） |
| #1375 | API key 绕过订阅告警 | [已吸收] | #168（475 行；保留 resolveClaudeRuntime；i18n 7 语） |
| #1395 | 后台任务新 turn 接管前停止 | [已吸收] | #68（后台保持增量，机制分叉点已继承） |
| #1291 | 后台任务按工具类型保持 | [已吸收] | #68（同上） |
| #1425 | 结构化错误信封渲染 | [R7] | 已有等价物 `ApiRequestError`+`AuthErrorAlert`【实测】 |
| #1374 | 双击标题重命名会话 | [P3] | 808 行；已有侧栏菜单重命名（owner 2026-11-05：维持暂存） |
| #1189 | 侧栏拖拽调宽 | [P3] | 668 行/32 文件（owner 2026-11-05：维持暂存） |
| #1391 | 回复标注回答模型 | [P3] | 446 行/23 文件，价值好但移植面大（owner 2026-11-05：维持暂存） |
| #1404 | 批量多选删会话 | [P3] | 1375 行（owner 2026-11-05：维持暂存） |
| #1369 | 源控对比任意分支 | [P3] | 1593 行；与 worktree 工作流契合，宜单独立项（owner 2026-11-05：维持暂存） |
| #1371 | 快速设置面板改版 | [P3] | 1389 行（owner 2026-11-05：维持暂存） |
| #1418 | 自定义模型 reasoning-effort | [P3] | 998 行 + DB 迁移（owner 2026-11-05：维持暂存） |
| #1492 | Claude 权限规则只读视图 | [P3] | 957 行（owner 2026-11-05：维持暂存） |
| #1378 | resume 分支提示 | [P3] | 263 行 |
| #1385 | LaTeX `\(…\)` 精修 | [P3] | 自有 LaTeX 实现 init 即在（katex） |
| #1435 | GPT-6 Sol/Luna 模型目录 | [P3] | 时效性强，随取随用 |
| #1474 | Agent Monitor 插件推荐 | [R3] | 插件脚手架已裁 |
| #1164 | Esc/遮罩关设置 | [P3] | 53 行打磨 |
| #1518 #1384 #1509 | pt-BR / 捷克 / 希伯来语 | [R1] | 语言集政策（en/es/ja/zh-CN/th/vi/id），永久 parity 负担（owner 2026-11-05：确认放弃） |
| #1468 | 多语言 README | [R2] | 导入时已裁 docs/README.*（owner 2026-11-05：确认放弃） |
| #1347 | 巨型提交（后台恢复/临时浏览/clone-token 脱敏） | [R8]（D5 部分已吸收 #167） | 整体不吸（机制重叠）；**clone-token 脱敏 #167 落地：实测本仓更糟——裸 token 走 GET query 落日志 + clone URL 三通道内嵌，三层修复（env-only 凭据 helper/凭据 URL 400 拒收/POST+GET 拆分）已落** |
| 5e73a49 | electron build bug fix | [R9] | 即分叉点本身，已在树内 |
| 7c3049f | release chore | [R9] | 非移植对象 |

## v1.37.5（2026-10-17，12 PR）

| 上游 PR | 内容 | 裁决 | 落地 / 理由 |
|---|---|---|---|
| #1549 | auth 缓存响应重放认证头 | [已吸收] | PR #157（2026-11-05） |
| #1596 | CLI 记录的 API 请求不当消息 | [已吸收] | #164 |
| #1581 | 多行 slash 参数保 $ARGUMENTS | [已吸收] | #168（零漂移直套） |
| #1583 | 排队消息入列 UI | **[⏸挂起]** | 2026-11-05 wave4 实跑跳过多吸【实测证据链】：依赖上游 background-work 机制链（9ccdeb8f composer/util/SessionActivity 消费），我方类型仅 3 字段、服务端仅内部布尔门——补全链条远超 2x 红线；**建议单独立项（含 backgroundTasks 家族与 #84/#85 的设计一并）** |
| #1557 | context window 按 SDK 上报 | [已吸收] | #174（claude-runtime .ts→.js 适配 + extractTokenBudget 内部调用补窗） |
| #1530 | codex 引用 fork 继承历史 | [已吸收] | #174（clean apply） |
| #1504 | pasted text 显示原文 | [已吸收] | #174（clean apply） |
| #1578 | opencode 发现已连 provider 模型 | [已吸收] | #174（与 #172 模型来源语义调和，见下） |
| #1443 | opencode task 子代理显示 | [已吸收] | #174（SubagentInfo.status 扩 stopped 双侧类型 + 面板样式对齐上游） |
| #1561 | provider 只列自定义模型 | [已吸收] | #174（29 文件大件；5 locale 手术式 +7；agent.routes 语义重构 6 处） |
| #1562 | 插件 clone 失败原因 | [R3] | 插件脚手架已裁 |
| #1577 | 移除失效 Claude Watch 插件 | [R3] | 同上 |

## v1.37.6（2026-10-27，14 PR）

| 上游 PR | 内容 | 裁决 | 落地 / 理由 |
|---|---|---|---|
| #1638 | sessions watcher ignore 失配 | [已吸收] | PR #157 |
| #1643 | 坏 JSONL 行不截断 + fd 泄漏 | [已吸收] | PR #157 |
| #1622 | file-tree 读任意文件（放宽） | [R5] | **安全类但方向相反**：本树读端点全部 `resolvePathInsideProject` 更严【实测 dossier】 |
| #1634 | turn 期间全量排队 | [已吸收] | #168（+2093/35 文件；实测上游 80dd5c29 实为纯服务端 2 文件，我方 composer 排队为快照内联实现，queueMessage 按语义落内联分支） |
| #1613 | 定时消息 banner 即时撤下 | [已吸收] | #170（9/13 文件逐字节零冲突；服务端广播 scheduled_messages_changed 帧 + composer 订阅重读，时序单测钉死） |
| #1653 | 中文 git 命名空间 | [已覆盖] | 【实测对拍】本仓 7 语言 git 词表早已 100%（en 188 = zh-CN 188/188）；交付 translationCoverage 守卫测试 |
| #1624 | 西语补全 | [已覆盖] | 【实测对拍】es 8 namespace 全量已覆盖；缺口仅 remoteAccess.*（本仓自有键，显式容忍入账） |
| #1657 | 已结束任务 chip 清理 | [P3] | |
| #1629 | load more sessions 每次拉取 | [P3] | |
| #1631 | composer 权限模式命名 | [P3] | |
| #1609 | CLI 版本显示与更新 | [P3] | |
| #1648 | sidebar 记住展开 | [P3] | |
| #1647 | SDK 会话保 Artifact 工具 | [P3] | 依赖 SDK runtime |
| #1600 + #1674 | claude runtime TS 迁移 + build fix | [R4] | 本树 provider 维持 .js（10 月裁定） |

## v1.37.7（2026-10-31，6 PR）

| 上游 PR | 内容 | 裁决 | 落地 / 理由 |
|---|---|---|---|
| #1602 | 屏上键盘 Enter 保持换行 | [已吸收] | #164（移动北极星直击；hook + 4 例测试） |
| #1571 | browser-use 面板点击/输入 | [已吸收] | #174（实测干净移植非重建；i18n 七键六语补译） |
| #1597 | 移动端会话 fork 入口 | [已吸收] | #174 |
| #1693 | sidebar 双击重命名 | [已吸收] | #174（isSelecting 守卫按本仓形状省略） |
| #1683 | composer 按钮单行 | [已吸收] | #174（WorkflowPanel hunk 本仓无此文件不适用） |
| #1677 | SDK 会话标注 "claudecodeui" | [R6] | 品牌注入属 C4/C6 契约面，吸收必须改文案 |

## v1.37.8 主体（原"未发布 tip"：v1.37.7 → `c6d6668d`，8 commits）——已随 v1.37.8 发布（2026-11-07），原 2026-11-05 裁决全部维持【实测逐条扫描】

| 提交 / PR | 内容 | 裁决 | 理由 |
|---|---|---|---|
| c6d6668d / #1725 | chat 显示 MCP elicitation 请求 | [已吸收] | #167（探定可移植：SDK 0.3.165 onElicitation 齐备；.js 手工移植 + queryClaudeSDK 注入钩子；ajv-formats 按宪法进 devDependencies） |
| 1ee69d08 / #1739 | codex GPT-6.1 模型目录 | [P3] | 时效性，随取随用 |
| 1e580f1e / #1719 | file-tree Copy Path 剪贴板回退 | [已吸收] | #195（+161/−7；file-tree 14✓ 新增 5） |
| 0b581d4c / #1714 | notifications webhook 通道 | **[R11]** | owner 授权代理裁决（2026-11-05）：与本仓自建通知链路（#54 web-push + 桌面桥）功能重叠（同解"运行事件触达用户"），webhook 面向外部自动化非产品目标场景，且引入出站 URL 配置面（SSRF 审查成本）；不吸后果=用户不可自配 webhook，可接受 |
| 7c1a631f / #1718 | ccx 插件 docs | [R3] | 插件已裁 |
| 0bd1b79b / #1722 | opencode 分页读史 | [已吸收] | #195（+923/−141；opencode 全家族 56✓；**行为分歧注记**：outline 不含上游 isStoppedTurnError 过滤——属未移植的 #1698 SDK runtime 家族，维持本 fork"错误一律显示"现状，待 owner 对 #1698 家族裁决） |
| b28a767c / #1724 | opencode 慢主机模型发现 | [已吸收] | #195（+361/−49；opencode-models 13✓ 新增 5） |
| 7288d194 / #1738 | codex CLI/SDK 升 0.166.0 | [R10] | 引擎版本是版本地图独立决策（现锁 0.153.4），不随 UI 批次走 |

## v1.37.8 新增量（`c6d6668d` → `2053f3d`，6 commits，2026-11-07 发布）【实测逐条扫描】

| 提交 / PR | 内容 | 裁决 | 理由 |
|---|---|---|---|
| 58a28e04 / #1711 | Unicode 文件链接解码 | **[已吸收] #176（提前吸收）+ 对账完成** | 【实测】上游正式合并版与我们提前吸收版 **99/99 新增行逐字节一致、0 漂移**——对账义务解除 |
| 2c49a4a1 / #1704 | browser_upload_file MCP 工具（+125/4 文件） | **[已吸收] #191**（owner 并行会话 wave9） | 与已吸收 #1571 同模块互补；小件 |
| ca95ec4c / #1759 | 二进制查看器下载原文件（+260/7 文件） | [已吸收] | #195（code-editor 31✓ 新增 3 + file-tree 9✓） |
| 624da21b / #1760 | 转向：消息注入运行中 turn 的下一个工具调用（+1552/26 文件） | [已吸收] | #202（wave12 两段：服务端半边移植 + fork 原生 QueuedMessageCard「转向」入口；wave10 探针 12/13 复证） |
| dcc0bfbc / #1673 | 每 provider 独立会话的 side questions（+11186/76 文件） | **[D18] 超大件，单独立项** | |
| b994762e / #1758 | 会话菜单分离 Archive 与 Delete（+223/−112/32 文件） | [已吸收] | #195（sidebar 32✓ 新增 3） |
| 2053f3d7 | release chore | [R9] | 非移植对象 |

---

## 自带化落地（wave8 #188，2026-11-09）

TaskMaster 集成脱离外部 task-master-ai CLI（实测否决整包自带：闭包 1.4GB/431 包/原生冲突/引擎违反），转为**数据面原生化 + AI 面挂起**：

| 能力 | 原依赖 | 现状 |
|---|---|---|
| init 脚手架 | `npx task-master init` | **原生化**（`taskmaster-data.service.ts` 脚手架 .taskmaster/，幂等） |
| tasks.json 增删改 | `npx task-master-ai add-task/update-task` | **原生化**（0.43.1 schema 直写；**新增项目级互斥锁**——补历史并发缺口） |
| set-status | `npx task-master-ai set-status` | **原生化** |
| parse-prd AI 生成 | `npx task-master-ai parse-prd --research` | **[已点亮] #194（wave11）**：claude CLI 非交互 print 模式（prompt 走 stdin / deny-list / 10 分钟硬超时），三段容错 + 0.43.1 schema 校验 + 互斥锁落盘；真实 CLI 集成冒烟 200/48.1s/3 任务依赖 DAG |
| MCP 探测 | — | 保留（读取即探测） |
| UI 门槛 | 「CLI 未装」硬门槛 | **解除**：Settings Tasks 状态卡（内置即用+可选 MCP 折叠指引）/ SetupModal 一键原生 init / NextTaskBanner 引导直通原生 init；i18n 七语言（新增 tasks namespace） |

**真机证据**：dev-win 全过（claude+codex 双认证）；dev-linux/dev-mac 失败【实测】为 NO-9 实例采纳守卫按设计让位（19527 端口被既有实例占——共享机纪律不动现场），原始日志在 PR #188 正文；**linux/mac 原生数据面真机补证待 19527 让位后重跑**。

---

## 提前吸收（open PR 池，2026-11-07 wave7 #176）

上游 open PR（未合并、无 release 背书）经四问过筛（北极星/缺陷/成本/上游合并前景）提前落地，**每项带对账义务**：上游以变更形态合并时 diff+reconcile。凭证 = 各 commit body 的 merge-base 记录。（对账义务已随 2026-11-09 脱钩终止——上游 #1704/#1673 等若被合并，不再触发对账。）

| 上游 PR | 内容 | 要点 |
|---|---|---|
| #1487 | 非 secure origin 守卫（SW/randomUUID） | 与 loopback 裁决（#161）配套：LAN http 用户的补丁 |
| #1708 | Bash allow 规则不放行链式命令 | 安全缺陷；落本仓 JS provider，**遗留：runtime provider TS 化义务** |
| #1711 | 文件链接 Unicode 路径解码 | 中文路径直击；Markdown 25/25 测试 |
| #1721 | 非 Latin 上传文件名保留 | 中文上传直击；品牌 fixture 适配 |
| #1476 | 移动端全屏 TUI 指滑（xterm touch） | 移动 shell 北极星；**真机触摸手感待实测** |
| #1477 | 移动键栏顶置 iOS 键盘 | 同上；inline/floating 双布局 |
| #1478 | 键栏 CTRL/ALT 作用屏上输入 | 叠放 #1477；补六语言（本仓 coverage 门禁高于上游） |
| #1502 | 重连 PTY 按新尺寸 resize | 蜂窝重连正确性；与 wave4 #1428 共存 |
| #1616 | VAPID 主体校验 + push 失败可见 | 【实测】本仓默认主体是真实域名非上游病灶——移植机制非修 bug |
| #1555 | 侧栏改名写回 transcript | 与 D10 custom-title 优先级咬合（sync 自动拾取） |

池内其余 open PR 未吸收：维持四问口径随巡检复评（插件族/上游基建/大件架构族不选；#1551 会话搜索等大件单独立项候选）。

---

## D 系裁决全记录（2026-11-05 owner 全量裁定，2026-11-07 全部落地）

| 编号 | 上游 PR | 结果 |
|---|---|---|
| D1 | #1483 Bash diff 行 | [已吸收] #167 |
| D2 | #1634 全量排队 | [已吸收] #168 |
| D3 | #1256 @ 引用落点 | [已吸收] #167 |
| D4 | #1485 断连提示 | [已吸收] #167 |
| D5 | clone-token 脱敏 | [已吸收] #167（安全修复，实测本仓面更广） |
| D6 | #1725 MCP elicitation | [已吸收] #167（代理受权：探定后移植） |
| D7 | #1714 webhook | [R11] 拒绝（代理受权裁决：功能重叠+安全审查面） |
| D8 | #1613 banner 即撤 | [已吸收] #170（wave5 补执行；wave4 编排遗漏已记录于台账） |
| D9 | #1394 CLI turn running | [已吸收] #168 |
| D10 | #1258 侧栏标题 | [已吸收] #168（已覆盖验证不成立） |
| D11 | #1409 编辑器确认 | [已吸收] #168 |
| D12 | #1428 shell 主题 | [已吸收] #168 |
| D13 | #1375 key 告警 | [已吸收] #168 |
| D14 | #1581 slash 参数 | [已吸收] #168 |
| D15 | #1704 browser_upload_file MCP 工具（v1.37.8） | [已吸收] #191（wave9） |
| D16 | #1759 二进制查看器下载原文件（v1.37.8） | [已吸收] #195（wave10；你们的 v2 批次队列已排——先行完成） |
| D17 | #1760 转向注入运行中 turn（v1.37.8） | [已吸收] | #202（owner 2026-11-09 批准两段走；wave12 实现——服务端半边 + fork 原生 QueuedMessageCard「转向」入口，18+10 专项测试 + 三机回归；真实 turn 交互待 owner 手机验收） |
| D18 | #1673 side questions（v1.37.8，+11186 超大件） | 单独立项 |

## 产品身份裁决（2026-11-09 owner 拍板，存档）

- **原 Shell tab 更名 Agent CLI（短标 CLI）**：该 tab 实为 agent CLI TUI 视口（buildShellCommand 全文实证：PTY 跑 claude/codex/opencode 交互本体；判据=用户按键的第一个读者是 agent TUI）。内部 id 'shell'/模块名/WS 路径不变，表现层改名（tabs.shell→tabs.cli ×7 语言）。
- **Web Terminal 插件裁决：形态②引擎复用**（不 vendor 插件仓库）：v1=交互式 plain 会话（引擎加交互分支+plain 键空间）+ shell picker（移植插件 MIT 探测逻辑）+ 单会话 Terminal tab；v2=多标签/undo close/回滚搜索。插件仓库归档不再集成。
- **v2 批次队列**：Terminal v2 + D16（#1759）+ Project Stats 自带试点（D15 已由 #191 完成）。
- 四功能框架定式：Chat（Agent 对话）· CLI（Agent 终端）两个 Agent 面 + Files/Git/（未来的 Terminal）直接工具。

## 拒绝理由汇总（R 系，已定案）

R1 语言集政策外语言包（pt-BR/捷克/希伯来/zh-TW，owner 确认）· R2 多语言 README（owner 确认）· R3 插件族（脚手架已裁）· R4 TS 迁移（provider 维持 .js）· R5 #1622 读权限放宽（方向相反，本树更严）· R6 上游品牌标注（C4/C6 契约面）· R7 已有等价物 · R8 巨型提交整体吸收（D5 部分除外，已吸 #167）· R9 分叉点/release chore · R10 引擎版本升级（独立决策）· R11 webhook 通知（功能重叠+SSRF 审查面，owner 授权代理裁决 2026-11-05）

## 挂起项（⏸，待单独立项）

- **#1583 排队入列 UI**：需 background-work 机制链（backgroundTasks util / SessionActivity 消费 / processingSessions）——建议与上游 #84/#85 后台保持家族一并设计立项（wave4 证据链在 PR #168 正文）。
- ~~parse-prd AI 面自家化~~ → **[已点亮] #194（wave11，2026-11-09）**：claude CLI 非交互 print 模式；真实 CLI 集成冒烟 200/48.1s/3 任务依赖 DAG（PR #194 正文附全量证据）。

## flaky 队列（NO-4 执法，编号跟踪）

- **chat-edit-send**：wave3 期已入册（原 #158，issue 层清空后本条即队列位）；wave7 满载再现，standalone 绿。
- **opencode-sessions 满载 flaky**（wave7 新增）：3 次满载各挂 1 个不同用例、standalone 绿、【实测】main 基线同红（894/896）——预存在满载并行 flaky，非 wave7 引入；修复方向=满载资源隔离或超时放宽，重跑绿不结案。
- **streamingMarkdown nested-fences 5s 超时**（wave10 新增）：全套跑挂 1 用例、单文件独立复跑两连绿（18/18×2）——队列内环境 flake，与 wave10 五项零交集；修复方向=超时与队列负载解耦。
- **signal-shutdown「SIGTERM names itself」满载 flake**（wave12 新增）：#202 verify 全套挂 1 例（CI 负载），standalone 独立复跑两连绿——与 #197 已修的 runner 确定性变体同族不同形（负载型）；修复方向=该测试的负载隔离，重跑绿不结案。

## 节律

**已终止（2026-11-09 owner 裁决：与 upstream 彻底脱钩）**——remote 已删、97 个继承 v1.x tag 已清、跟踪/巡检/提前吸收对账义务全部终止。本表自此为**历史归档**：v1.37.3（分叉点）→ v1.37.8（`2053f3d`）处置率 100%、零悬挂；基线终点 = v1.37.8。如未来重新跟踪上游，须作为新立项经 owner 批准后一次性恢复引用（`git remote add upstream https://github.com/siteboon/claudecodeui.git && git fetch upstream --tags`）。
