# 上游研究 Ⅱ：v1.37.4 增量裁决

> 研究日 2026-10-10 · 上游 [siteboon/claudecodeui](https://github.com/siteboon/claudecodeui) ·
> 本文是《上游研究》第二期。第一期（2026-09-17，PR #45，**已关闭未合并**）完成了分叉点定位
> （我们的 `init` ≈ 上游 `5e73a49`，2026-09-08）并确立了"逐条挑选、永不 merge"的方法论；
> 本文沿用该方法论，把范围推进到上游最新发布 **v1.37.4**。
> 所有因果与取舍表述按本仓纪律标注证据等级（【实测】/【推断】/【未验证】）。

## 工单与看板（本表的运行时）

本表是分析快照，会随巡检过期。2026-11-05 owner 裁决：GitHub 工单层与看板已清空移除（issue 层与 Project「上游吸收看板（claudecodeui）」不再作为工作项运行时），可执行的工作项以本表为准：

- **工单**：~~label `upstream-absorb` 的 issues~~ → 已清空移除；候选条目直接以本表为准
- **看板**：~~Project「上游吸收看板（claudecodeui）」~~ → 已移除（29 条目归档于 owner 侧 2026-11-05 归档）
- **节律**：~~Upstream Patrol workflow（双周兜底 + 上游发版即时）~~ → 自动巡检已移除；巡检改人工按需（安全类优先），方法沿用本表
- **执行闭环**：从本表领条目 → worktree 分支吸收 → PR 正文引用本表条目 → 合并

本表在每次巡检后按需更新（新增条目、修订裁决），并保留为该期的归档。

## 摘要

1. **范围**【实测】：`5e73a49..v1.37.4` 共 **52 个提交**；`upstream/main` 的 tip 就是 v1.37.4 的
   release 提交（`7c3049f`），**没有未发布增量**。v1.37.3→v1.37.4 间隔 31 天（上一期研究时上游 main
   停在 `7090a5d`）。
2. **第一期的 9 个提交已全部吸收**【实测：与我们的 PR 一一对应，见第二节】。
3. 剩余 **43 个新提交**的裁决：**P1 建议吸收 10 个 · P2 按需吸收 13 个 · P3 待定 13 个 · 抛弃 7 个**。
4. 两个结构性发现：
   - Claude「后台任务保持」机制**在分叉点之前就存在**：`v1.37.3` 与 `5e73a49` 的
     `claude-runtime.provider.js` 同含 `createHeldPromptStream`/`supersededInstances`/`startsBackgroundWork`，
     我们的 `init` 已把它带进来（此后该文件无人改动）。`208c715`/`b9d3d12` 只是 +61 行的增量增强。【实测：逐 ref 符号计数】
   - 上游 provider 源码是 **`.ts`**（如 `codex-runtime.provider.ts`），我们的导入树是 **`.js`**——
     provider 类提交**不能直接 cherry-pick**，必须手工适配。【实测：`git ls-tree` 三方比对】

## 一、方法

上游与我们有共同内容但**没有共同历史**（init 重导入），所以不存在 merge 分支这条路，
只能逐提交挑选。每个候选提交按四步裁决：

1. **冲突面**【实测】：对提交触碰的每个路径比对 blob——`main:<path>` vs `5e73a49:<path>`。
   相同 = 零冲突（我们的文件仍是分叉点版本，cherry-pick 可直接落）；不同 = 双方改过（需人工移植）；
   我们树里无此路径 = 多为上游新增文件（测试/新组件），随提交带入。
2. **是否已有等价物**：本仓经过 13 天高强度自建，部分上游新功能我们已有自己的实现（第四节标注）。
3. **定位契合度**：我们是"宿主托管的组件"，自有发布线（COS 组件通道）、7 语言
   （en/es/ja/zh-CN/th/vi/id）、import 时裁掉了 SaaS 控制面/插件脚手架/多语言 README 等。
4. **ROI = 用户可见价值 × 定位契合度 ÷（移植成本 × 冲突面 × 长期维护负担）**。

## 二、第一期 9 项的落地对照【实测：git log】

| 上游 commit | 内容 | 我们的落地 |
|---|---|---|
| `5ce8ed4` | codex 从 typed rollout 行恢复用户提问 | PR #46（`ee56d6f`） |
| `f362080` | ANSI 转义清理 + 四份私有实现收敛 | PR #47（`35f7b11`） |
| `4b98d2e` | 工作区图片路径渲染 | PR #48（`5861594`） |
| `d450ed8` | compaction 可读化为一行 | PR #49（`da10608`） |
| `b028e0d` + `7090a5d` | 项目头吸顶 + Running 可折叠 | PR #50（`6e3bd42`） |
| `544baff` | opencode 会话模型 id 带 provider 前缀 | PR #51（`1ffa177`） |
| `f05ba1f` | 推荐 GLM Usage 插件 | PR #52（`e5fee4d`） |
| `b8e572b` | 印尼语 | PR #53（`56df4d9`，按我们的语言集裁剪适配） |

## 三、P1：建议吸收（10 个，多数零冲突，可小批量移植）

| # | commit | 做什么 | 冲突面【实测】 | 改动量 | 为什么值得 |
|---|---|---|---|---|---|
| 1 | `bb81d0b` | 新会话的首条消息只投递到一个会话 | 零（useChatComposerState 自 init 未动） | +229 | 数据正确性：重复投递类缺陷 |
| 2 | `dc7cb6c` | token 刷新/切换语言不再重挂载整个应用 | 零（AuthContext 未动） | +294 | 应用级稳定性；落地后需与 `DVA_AUTO_LOGIN_TOKEN` 自动登录链路回归一次 |
| 3 | `fd424f3` | Safari 上确认 IME 候选的 Enter 不应发送消息 | 零 | +43 | 中文输入法用户核心体验；我们已有 `isComposing` 基础判定（继承自分叉点），此提交补 Safari 的 compositionend/229 路径 |
| 4 | `eef9791` | Tab 补全斜杠命令而不是执行它 | 零（useSlashCommands 未动） | +187 | 【实测】我们当前 Tab 与 Enter 同路，非 skill 命令会被直接执行——行为缺陷 |
| 5 | `3576232` | 折叠工具组跨流式 tick 记忆化 | 零（ChatMessagesPane/ToolGroupContainer/toolGrouping 未动） | +267 | 我们最重的渲染面（万行级转录 + 流式），perf 直接收益 |
| 6 | `6c8e8be` | 懒加载行在视口带边缘不再闪烁 | 零（LazyMessageRow + architecture docs 04/05 未动） | +140 | 实现与架构文档同步带走，文档不漂移 |
| 7 | `fce5c2e` | @ 文件列表每次打开都重新拉取 | 零（useFileMentions 未动） | +300 | 修陈旧列表：文件树变了下拉还是旧的 |
| 8 | `80dd5c2` | 后台工作运行期间，排队消息保持等待 | 零（scheduled-message-dispatcher 未动） | +59 | 服务端侧补齐与我们已有客户端排队卡的配合 |
| 9 | `a6d50c8` | codex 支持纯图片 prompt | **需适配**（上游 .ts / 我们 .js） | 46 行 | 我们重度使用截图/图片；顺带修我们 `buildCodexInputItems` 对空文本项不抑制的问题【实测】 |
| 10 | `272a108` | cursor 新登录不再误报 "Command timeout" | 双方改过（cursor-auth.provider.ts） | +197 | provider 正确性；改动集中，可手工移植 |

**执行建议**：#1–#8 全部落零冲突文件、互相独立，可按序 cherry-pick 到一条 `fix/upstream-v1.37.4-wave1`
分支一次性过门禁；#9–#10 需适配，单独一条分支。数据面改动按纪律补 `npm run e2e:machines`。

## 四、P2：值得吸收，按需求排期（13 个）

| commit | 做什么 | 成本/冲突面 | 备注 |
|---|---|---|---|
| `d392d9e` | Bash 命令行下方显示它改了什么（diff 行） | 1157 行；工具渲染文件全零冲突，新组件随提交带入 | 对重度 CLI 使用场景价值高，P2 首位 |
| `87c44f5` | 主题跟随系统外观 | 276 行；ThemeContext/AppearanceSettingsTab 零冲突 | 我们现状"初始跟随、手动切换后回不去"【实测】 |
| `05b6306` | code-editor 丢弃未保存修改前确认 | 967 行（大头 i18n）；electron/viewHost 双方改过 | 数据丢失防护 |
| `6828313` | shell 终端跟随明暗主题 | 1388 行；shell-websocket.service 双方改过 | 我们终端是硬编码深色【实测】 |
| `4cd470f` | 桌面最大化后视图保持窗口尺寸 | **仅 8 行**；electron 两文件双方改过但极小 | 我们的壳在本仓，直接适用 |
| `ed3f0bf` | opencode 隐藏子会话 | 78 行；sessions.db 双方改过 | 正确性 |
| `3cc73ed` | CLI 驱动的 turn 报告为 running | 288 行；sessions.service 双方改过 | 状态正确性 |
| `7704a90` | 侧栏显示会话标题而非提示词 | 450 行；同步器零冲突 | 移植前先核对我们的侧栏现状【未验证】 |
| `580be52` | @ 文件引用点击落到对应位置 | 632 行；Markdown.tsx 与我们 #48 双方改过 | 需要合并而非套用 |
| `d4dd34d` | 聊天连接断开有可见提示 | 479 行；多为新组件 + i18n | 接入我们 WebSocketContext 的重连机制 |
| `c6468e1` | API key 绕过订阅登录时给出告警 | 475 行；claude-auth 双方改过 | 防误配置 |
| `208c715` | 后台任务保持：按工具类型判定可保持 | +20 行 | 机制分叉点前已有（我们已继承），纯增量【实测】 |
| `b9d3d12` | 新 turn 接管前停掉上一 hold 的后台任务 | +41 行 +108 测试 | 同上 |

## 五、P3：待定/机会主义（13 个）

| commit | 内容 | 一句话裁决理由 |
|---|---|---|
| `de0908b` | LaTeX `\(…\)`/`\[…\]` 分隔符精修 | 我们自有 LaTeX 实现自 init 即在（katex 依赖【实测：`git log -S`】）；出现渲染问题时再看 |
| `f24fa19` | 结构化错误信封渲染 | **已有等价物**：`api.ts` 的 `ApiRequestError` + `AuthErrorAlert`【实测】 |
| `48c8ae4` | GPT-6 Sol / Luna 模型目录 | 103 行；模型目录时效性强，随取随用 |
| `dc94683` | 推荐 Agent Monitor 插件 | 15 行；与 #52 的 GLM 推荐同款，顺手可带 |
| `3ed3be5` | 设置弹窗 Esc/遮罩关闭 | 53 行；Settings.tsx 双方改过；低成本打磨 |
| `09892b5` | 双击标题重命名会话 | 808 行；我们已有侧栏菜单重命名【实测】，这只是另一入口 |
| `6c51fca` | 侧栏可拖拽调宽 | 668 行/32 文件；Sidebar 双方改过；UX 改进 |
| `7f4eba7` | 每条回复标注回答模型 | 446 行/23 文件；MessageComponent 等双方改过；价值好但移植面大 |
| `f34ac83` | 批量多选删除会话 | 1375 行；Sidebar 双方改过 |
| `a2ed7f3` | 源控面板对比任意分支 | 1593 行；与我们的 worktree 工作流契合，但成本大，宜单独立项 |
| `9212ee3` | 快速设置面板 Settings/Commands 标签页 + pin-to-dock | 1389 行；ChatInterface 双方改过 |
| `51fb575` | 自定义模型声明 reasoning-effort | 998 行 + DB 迁移（schema/migrations 零冲突）；provider-capabilities 双方改过 |
| `4567700` | Claude settings 权限规则只读视图 | 957 行；provider.routes 零冲突，新服务文件随之带入 |
| `d1b0933` | resume 将回放哪个分支的提示 | 263 行；claude-sessions 双方改过 |

## 六、明确抛弃（7 个）

| commit | 内容 | 抛弃理由 |
|---|---|---|
| `6b2fdd8` | pt-BR 语言包（~2400 行） | 语言集政策：en/es/ja/zh-CN/th/vi/id【定位】；每个新语言都是永久的 parity 维护面 |
| `7fb91f0` | 捷克语语言包（~2400 行） | 同上 |
| `6f579b5` | 希伯来语语言包（~2500 行，含 RTL） | 同上 |
| `5fd3de6` | 多语言 README | 导入时已裁剪 `docs/README.*`，与 #65 的卫生方向一致 |
| `557109a` | 巨型提交：87 文件 +9507（后台 agent 恢复/临时浏览/clone-token 脱敏） | 不整体吸收。其中 **clone-token 脱敏是安全面，值得单独摘出评估**；其余与我们的机制重叠 |
| `f24fa19` | 结构化错误信封 | 已有等价实现（见 P3 表） |
| `7c3049f` | release chore | 非移植对象 |

## 七、与第一期裁剪清单的对账

第一期 §三"import 时裁掉的 7 类"现状：桌面通知全链路——我们已用 PR #54 **自建**（`notifications` 模块 +
web-push + 桌面桥），不等上游；版本升级 UI——已被 COS 组件通道 + `version.json` 生命周期**取代**；
CLI 沙箱、SaaS 控制面、插件脚手架、工程外围、8 个多余语言包——**维持裁掉**。本次 43 个增量
未触及这些裁剪决策，无需翻案。

## 八、节律

上游约每 1–2 周一个 release，本次间隔 31 天积了 43 个。维持第一期的建议：**每两周巡一次**，
只看两样——`git log <上次研究 tag>..<upstream/main>` 的增量、分支列表。下次研究的基线 tag：**v1.37.4**。

## 附录：复现命令

```bash
git remote add upstream https://github.com/siteboon/claudecodeui.git
git fetch upstream main --tags

# 1) 范围与无未发布增量
git rev-parse upstream/main v1.37.4^{commit}        # 两行相同
git log --oneline --no-merges 5e73a49..v1.37.4 | wc -l   # 52

# 2) 某提交的冲突面（零冲突 = main 的 blob == 分叉点的 blob）
git show --name-only --format='' <sha> | while read f; do
  a=$(git rev-parse -q --verify main:"$f"); b=$(git rev-parse -q --verify 5e73a49:"$f")
  [ -z "$a" ] && echo "新增: $f"; [ -n "$a" ] && [ "$a" = "$b" ] && echo "零冲突: $f" || echo "双方改过: $f"
done

# 3) hold 机制的分叉点前存在性（附录第四节证据）
for ref in v1.37.3 5e73a49 main v1.37.4; do
  echo "$ref: $(git show $ref:server/modules/providers/list/claude/claude-runtime.provider.js | grep -c createHeldPromptStream)"
done
```
