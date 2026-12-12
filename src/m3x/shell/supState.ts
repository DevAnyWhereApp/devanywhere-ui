// src/m3x/shell/supState.ts —— 补稿件状态属性 data-sup（任务 8，补充说明 §1.1 裁定 1）。
// 补稿件的切片（s22-sup.css）以 #canvas[data-sup="<状态 id>"] 为作用域放出各状态的元素
// （如 L21 / L28 / L33），App 在「某个补稿件定义的状态成立」时如实设置这个属性、不成立时摘掉；
// CSS 一字不改，对账两侧用同一机制。登记表 PROP-007：属性名沿用补稿件的叫法（CP3 裁定维持现名，不改名）。
//
// 成立条件（补充说明 §1.1，逐条）：
//   c24-l2         ⟺ 项目数为 0 且在画布层（路由 canvas）；
//   c24-l1         ⟺ 当前项目（路由 project 指向的星座）会话数为 0；
//   c24-chat       ⟺ /session/:id 指向的会话不存在或已归档——已归档条目不在 VM 列表里，
//                     所以「VM 查不到」同时覆盖两种情形（C18 的归档字段随第 7 期进来后仍成立）；
//   c24-transcript ⟺ 当前会话存在且消息数为 0 且 pane 为 chat（挂着 c10 待答时让位，见下）。
//                     「消息数为 0」的产品真值 = 会话转录的消息数组（WiredSessionChat 上报、经 App
//                     透传的 sessionHasMessages 第 6 参，2026-12-09 W1-b 取证接线）——VM 的 msgs
//                     恒 0 不能作真值，见下段。
//   c01-cli        ⟺ 产品侧本阶段没有自然成立条件——CLI 面的入口接线不在第 6 期（上位计划接线表
//                     「tool 路由 TOOL_PANE | 不改；CLI 不走 URL」，归宿「—」），状态仅由固定装置经
//                     override 声明（c24-chat 同款，sup-01 SUPS L2395：level 0、pane-cli）。属性名
//                     沿用补稿件的叫法（登记表 PROP-007）。
// 四个条件按路由互斥（canvas / project / session 各判各的），「同一时刻只会有一个补稿件状态成立」
// 由构造保证；若未来出现两个都成立的情形，以层级更深的为准并在报告里说明（§1.1）。
//
// c02-picker（第 5 期任务 5.2 登记进 SupStateId）的产品成立条件登记时写的是「空会话还没有模型」
// ——W1-d 施工（2026-12-10）落地为「空会话且当前 provider 的模型目录已加载（providerModelsLoading
// 落定）而 OPTIONS 为空」：providerModels 有 FALLBACK_DEFAULT_MODEL 兜底，模型字面为空不可达
// （useChatProviderState.ts:150-160 实测），目录空才是产品的真实「还没有模型」态（模型菜单无项、
// 发送无目标）；loading 门关掉目录异步到达前的瞬态窗（否则每个新会话都会闪 c02、与既有
// c24-transcript 钉争窗）。恢复路径 = 选择器里切 provider / 选模型（旧壳
// ProviderSelectionEmptyState 的 handleModelSelect 分支语义：setProvider + writeSelectedProvider
// + selectProviderModel）。真值经 onComposerSup 的 picker 位上报（composer 真值通道同族，W1-c2）。
//
// c10-question / c10-elicitation（第 5 期任务 5.4 登记进 SupStateId）的产品成立条件是「会话里
// 挂着 AskUserQuestion / MCP elicitation 的待答请求」——真值由 SessionChatPane 从逻辑层的
// pendingPermissionRequests 派生并经 App 透传（Chat 产品接线批 W1-a 落地，2026-12-06）：两者同时
// 在挂时 question 先成立，与面板的串行应答顺序一致；pane 非 chat 时不成立（面板本体在
// #pane-chat）。固定装置的 c10 演示仍走 override（演示星座没有真实待答，c24-chat 同款先例）。
// 与 c24-transcript 的先后（W1-a 续跑更正）：待答判定在前——待答在场时 c10 必须成立。初稿把
// c24-transcript 放在前并假设「待答出现时转录必有消息（msgs≥1）」，实跑证伪：星座 msgs 的服务端
// 源（projects-with-sessions-fetch / ws session upsert）当前硬编码 messageCount=0，产品里 msgs
// 恒 0，先判 c24-transcript 会把 c10 永久遮死（R-PERM-2 取证，见 lane5-report-w1a BLOCKED）。
// 待答信号比消息计数更具体也更可靠，互斥假设不成立时按更具体的状态赢。
// 2026-12-09 W1-b 取证补记：msgs 恒 0 的伤害不止互斥——c24-transcript 在任何有消息的真实会话上
// 永久成立，#transcript 被 s22-sup.css L32 永久隐藏（发消息进得了 DOM、出不了显示；证据链见
// GATE-RECORD「W1-b 工具卡核验」节）。真值改由 WiredSessionChat 从 useChatSessionState 的转录
// 消息数组派生、经 App 透传（supStateFor 第 6 参 sessionHasMessages）；VM 侧真 messageCount 的
// 修复归旧壳窗口（三处硬编码：useProjectsState.ts:616 / projects-with-sessions-fetch.service.ts:125 /
// session-upsert-broadcast.service.ts:50，接线批不改逻辑层）。
//
// c03-modellib / c03-modellib-custom-only / c04-help / c04-status / c04-models（批 10a 登记进
// SupStateId，批准草案 C03/C04 段 2026-12-04 整体批准）的产品成立条件是「模型库 / 命令结果弹窗
// 被打开」——依赖命令面板与 /models 的接线，随后续施工补进 supStateFor；本期与 c02-picker 同款，
// 只在固定装置经 override 生效（对话框层壳常挂，可见性由 #canvas[data-sup] 的切片规则决定）。
//
// c05-subagent / c05-subagent-open / c06-reasoning / c06-reasoning-streaming（批 10b 登记进
// SupStateId，批准草案 C05/C06 段 2026-12-04 整体批准）的产品成立条件是「转录里挂着子代理
// 面板 / 推理（思考）行的对应形态」——依赖会话转录与 SubagentPanel / Reasoning 的接线，随后续
// 施工补进 supStateFor；本期与 c03-/c04- 同款，只在固定装置经 override 生效（两 .sup 常挂于
// #transcript，可见性由 #canvas[data-sup] 的切片规则决定）。
//
// c07-memory-citations / c08-compaction / c08-compaction-summary / c09-task-notification /
// c11-scheduled / c11-scheduled-with-qcard（批 10c 登记进 SupStateId，批准草案 C07/C08/C09/C11
// 段用户整体批准）的产品成立条件是「转录里挂着记忆引用 / 压缩分隔行 / 任务通知行的对应形态，
// 或 composer 上方挂着定时发送列表（含与排队卡的共存态）」——依赖会话转录与 MemoryCitations /
// MessageComponent / ScheduledMessageList 的接线，随后续施工补进 supStateFor；本期与
// c03-/c04-/c05-/c06- 同款，只在固定装置经 override 生效（补稿元素常挂于 #transcript /
// #compTop，可见性由 #canvas[data-sup] 的切片规则决定）。
//
// c12-transcript-media / c12-composer-attachments / c12-lightbox / c13-md-mermaid / c13-md-katex /
// c13-md-table / c14-file-mention / c14-input-history / c16-scroll-bottom / c16-load-all /
// c16-load-all-done（批 10d 登记进 SupStateId，批准草案 C12/C13/C14/C16 段用户整体批准）的产品
// 成立条件是「转录里挂着图片/文件附件或 Markdown 扩展（mermaid/katex/表格）的对应形态、composer
// 挂着待发附件 / @ 文件提及 / 输入历史弹层、或长对话翻阅浮层/浮钮的对应形态」——依赖会话转录与
// MessageComponent / Markdown 扩展 / ComposerAttachment / useFileMentions / useInputHistory /
// LoadAllMessagesOverlay 的接线，随后续施工补进 supStateFor；本期与 c03-/c04-/c05-/c06-/c07-
// 同款，只在固定装置经 override 生效（补稿元素常挂于 #transcript / .comp-top / .composer /
// #canvas 层，可见性由 #canvas[data-sup] 的切片规则决定）。
//
// 以上各段写的「随后续施工补进 supStateFor」自 2026-12-06 起统一归「Chat 产品接线批」承接（CP5 议程外
// 事项，见 X1-412-HANDOFF.md §4）：各状态的成立条件随该批补进本文件的 supStateFor。
//
// 产品成立条件已随施工补进（Chat 产品接线批 W1-c2，2026-12-10）——c11-scheduled /
// c11-scheduled-with-qcard / c12-composer-attachments 三态（c10 两值与 c24-transcript 先行补进）：
//   c11-scheduled                ⟺ composer 上方挂着定时发送列表（useScheduledMessages 的
//                                  pending/failed 卡非空，SessionChatPane 上报）；
//   c11-scheduled-with-qcard     ⟺ 上列 + 排队卡在场（W1-c1 的 queuedDraft 派生）共存；
//   c12-composer-attachments     ⟺ composer 挂着待发附件（useChatComposerState 的 attachedFiles
//                                  非空）。产品侧附件的呈现本体是 AttachRow（#attRow，l0.chat.attach
//                                  的内联 display 契约），可见性不吃 data-sup——c11 赢时 chips 照常
//                                  可见；sup 化托盘（.sup-c12-att）仍是固定装置的对账载体。
// 三值经 SessionChatPane 的 onComposerSup 单写者上报、App 的 useSupState 第 7 参透传
// （interactive/sessionHasMessages 同款通道），优先序 c10 → c11-withq → c11 → c12 → c24-transcript
// （更具体的可操作态赢——c10 待答先例）。定时列表（.sched-list）等 .sup 元素在 data-sup 未设时
// 没有隐藏规则兜底，产品只在列表非空时挂载 ScheduledListSup，与 data-sup 的成立同窗。
//
// 与导航引擎的关系：引擎对「会话不存在」的深链维持 L2（修复轮 3 N2 的既定口径，nav.test.tsx
// 钉死；数据层「查找完成且为空」的信号不存在且禁止改旧数据层）——所以产品里 c24-chat 目前只在
// 属性上成立（L2 的 #l0 隐藏，空态看不见）。可见呈现已在 CP5 议程⑧预裁（2026-12-06）：冷深链维持回画布
// 并出一条 snackbar，空会话卡服务暖路径——见 GATE-RECORD「预裁落地」节。固定装置的
// c24-chat 演示经 override 走 URL 声明的状态名（报告「裁定」一节）。
import { useEffect } from 'react'

import { findNodeVM, type M3xRoute } from '@/m3x/shell/useM3xNav'
import type { ConstellationVM } from '@/m3x/viewmodels'

// c28 两值（批 6 评审 P2-1）：向导两态的 data-sup override 也走同一单写者通道（App.tsx /
// DesignFixturePage.tsx 的 wizardSup），进类型后调用点不再需要 as 断言。
// c18 两值（任务 8a，批 7 步骤 0 方式：追加，不动既有成员）：只对账用的演示状态——c18-l1
// （L1 筛选与归档卡）与 c18-node-menu（第一个节点的菜单放出归档项）在产品里的成立条件
// 随后续施工补进（同其它车道「只在固定装置经 override 生效」的口径）。
// c18-consthead（R1 修订批，CP5 议程⑮）：星座头正向对账态。产品的成立条件 = 画布上有已
// 星标的项目（数据在 App 的 starredProjectIds，不在 VM 里，supStateFor 的签名取不到）——
// 且常显行为本身由 s22-sup.css 的无条件规则 `.const-star[data-starred]{opacity:1}` 承载，
// 产品路径不依赖 data-sup；本值与 c18-l1 / c18-node-menu 同口径，作为固定装置 override 的
// 对账把手（批 8a 评审 P3-1 的「星座头新元素无正向 parity 对账」由此钉住）。
//
// c19-editor-views / c19-editor-search / c19-editor-menu（8b-1 登记进 SupStateId，批准草案
// C19 段 2026-12-06 预裁 Q1–Q6 整合）：编辑器能力的三个对账态。产品不需要 data-sup——能力
// 常驻（工具行 / 搜索行 / 列头由 s22-sup.css 的「C19 · 产品通道」块按 #canvas[data-files-view]
// 放出，属性由 FilesSurface 直写，data-files 同款手法），与 c18-consthead 的「产品路径不依赖
// data-sup」同口径；本组三值只作固定装置 override 的对账把手。
//
// c18-search-recent / c18-search-content / c18-search-archived（任务 8b，批 8b 派单简报第 2 条）：
// ⌘K 四模式的三个模式态。产品的成立条件 =「⌘K 面板开且处于对应模式」（派单简报：经 Palette
// 开态——按 c28/c18 族先例走 override 通道；c28 两值的单写者纪律同款，App 把 paletteOpen+mode
// 折成 override 传入，本文件的 supStateFor 不需要知道 ⌘K 的存在）。固定装置按 URL 声明的状态名
// override（DesignFixturePage，c18-l1 同款）。
//
// c20-git-confirm / c20-git-newbranch（工具面 8b-2，批准草案 C20 段 12-06 预裁 Q7/Q8；首步登记
// 2026-12-07）：Git 面确认弹窗与新建分支的两个对账态。产品成立条件随 C20 施工批补进（2026-12-10）：
//   c20-git-confirm  ⟺ Git 面确认弹窗开（一稿代表全部确认弹窗；现产品通道只有 branchdel 请求，
//                      其余确认类型走同一外壳）；
//   c20-git-newbranch ⟺ Git 面新建分支弹窗开。
// 即「Git 面弹窗开且为对应变体」——路由限定 tool/git 且 pane 为 git（SUPS 表 {level:0,pane:'pane-git'}；
// keep-alive 下 GitSurface 切走 pane 后仍挂着，弹窗开而面不在前台不算成立）。真值来源 = GitSurface
// 内派生 + W1-b interactive 同款单写者通道上报（GitSurface.onGitSup → ToolPanes 透传 → App 接入
// useSupState 第 8 参 git）：发射端（GitSurface/ToolPanes）随施工批落地，App 端透传随控制者
// 跟进批接入（2026-12-10：M3xWorkspace 的 gitSup 状态 + ToolPanes onGitSup + useSupState 第 8 参
// 三件齐）。弹窗本体可见性不依赖 data-sup（对话框层壳由 DialogLayer 开态渲染，c03/c04 族
// 同款口径），成立条件先行落位只为 supStateFor 的契约完整（c01-cli 反例：无自然成立条件）。
//
// c15-offline（W1-d2 整合批 2026-12-10，批准草案 = 批 6 报告 §八 / GATE-RECORD「议程外补登记」
// C15 行）：L0 顶栏的 WS 断线 chip。成立条件 = useWebSocket().connectionStatus === 'disconnected'
// （@/shared/context/WebSocketContext 既有导出，旧壳语义先例 WorkspaceConnectionStatus——只读
// 消费，逻辑层禁改）；真值经 App 消费通道折成 wsOffline 布尔（第 9 参，追加不重排）。
//
// 【c15 优先链裁决（data-sup 单值与会话态并存冲突）】断线可以与任意会话态（c10 待答 /
// c11 定时列表 / c24-transcript / c02-picker 等）同时成立，而 data-sup 是单值属性——谁让位？
// 裁决：data-sup 归会话态，c15 在 supStateFor 优先链**末位**让位；chip 的**产品可见性不依赖
// data-sup**，由 App 的连接状态单写者通道直接门控 React 挂载（c03/c04 族「壳常挂、可见性不依赖
// data-sup」口径 + c11 先例「产品只在条件真时挂载」的同族变体）。理由：
// (1) 断线是 shell 级、跨会话态的连接事实（旧壳 WorkspaceConnectionStatus 在每个页签常驻同语义），
//     而 data-sup 若被 c15 占走，`[data-sup] .sup` 基线会把 c10/c24 等状态的 .sup 元素整层藏掉
//     （c15 的放出规则只放 #wsChip）——会话态被遮死，比 chip 暂不可见严重；
// (2) 反向（c15 顶到链首）同样不成立：空转录（c24-transcript）与 c02-picker 恰是断线反馈最需要的
//     场景（打字无任何反馈），让位会让成立条件最需要的样子不可达——所以 chip 可见性与 data-sup
//     解耦，两边都不牺牲；
// (3) 链末让位的语义：data-sup="c15-offline" 只在「断线且无任何会话态」时如实落属性（对账机制
//     与登记表 PROP-007 完整性），chip 本体在一切断线窗口可见——属性与可见性各走各的通道，
//     c24-chat「属性成立、呈现不可见」先例的反向对照。
// 路由限定：c15 分支只放在 session/tool 两条 L0 路由的尾段（canvas/project 分支先行返回）——
// chip 的可见载体是 L0 顶栏（#l0 整层隐藏时属性无呈现），L2/L1 路由不占 data-sup。
// 产品侧 chip 不带 .sup 类（c01-cli ③ 同款类名归一）：`[data-sup] .sup` 基线在会话态持有
// data-sup 时会把带 .sup 的 chip 藏掉，违背 (2)——DOM 契约（id/role/status 文案/title）与
// sup-01 逐字一致，仅少一个对账侧经 interact 摘除的 .sup token（states.ts c15 注释⑤）。
//
// c17-appearance / c22-provider-login / c22-mcp-form / c22-skills / c23-remote-confirm（设置面
// 五状态，9b-甲首步登记 2026-12-11；批准草案 design-X1-412-sup-01-draft-c17-c23.html，
// GATE-RECORD p7 任务 9a 行【12-06 预裁】Q1–Q12 批准）：设置对话框上的五个对账态（C17 外观
// 快速设置 / C22 Provider 登录、MCP 表单、Skills 添加 / C23 远程设备两步确认）。
// 产品成立条件已随施工补进（9b-乙 2026-12-11，第 11 参 settings，追加不重排）：设置对话框开着
// 并落到对应分区/子页签（C22 再加内层对话框开；C23 再加设备行处于行内两步确认态）——真值由
// SettingsDialog 从自身状态派生并经 App 透传（interactive/git/wsOffline 同款单写者通道——
// activeTab / agentSub / 三个内层对话框开态 / 设备确认态都是设置面组件内状态，签名取不到）：
//   c17-appearance     ⟺ 设置开 且 活动分区 = appear；
//   c22-provider-login ⟺ 设置开 且 agents 分区 且 Provider 登录内层对话框开（sub 不参与——
//                        登录终端可从任意子页签发起；跟进批措辞更正 = 谓词逐字对齐）；
//   c22-mcp-form       ⟺ 设置开 且 agents/mcp 且 MCP 表单内层对话框开；
//   c22-skills         ⟺ 设置开 且 agents/skills 且 Skills 添加内层对话框开；
//   c23-remote-confirm ⟺ 设置开 且 remote 分区 且有设备行处于确认中态（垃圾桶 → 确认解绑/取消）。
// 优先链位次：设置分支在 supStateFor **最前**（对话框层在最上——c28 向导经 override 同语义：
// App 级对话框开时压过底层路由态）；五值内部按「更上层赢」——内层对话框开时压过所在分区态，
// c17 只认 appear 分区、c23 只认 remote 分区 + 确认态在场。设置开而无对应组合（如 git/api/notif/
// security/about 分区、或 agents 各子页签无内层）→ 如实落 null 让位底层路由态（ov.settings.*
// 八态不是 SupStateId，不经本通道）。SUPS 表口径：均 level 0 + pane-chat 衬底（sec/sub 由
// sup-01 openSup 驱动落点分区/子页签）。产品可见性不依赖 data-sup（c15 裁决 / W1-e 行族同款）：
// 设置面各元素由 React 状态与真实数据渲染，内层对话框由 DialogLayer 开态渲染（c20 两态同款
// 口径），data-sup 是对账契约的如实登记。
// c05-subagent / c05-subagent-open / c06-reasoning / c06-reasoning-streaming / c07-memory-citations /
// c08-compaction / c08-compaction-summary / c09-task-notification（W1-e 小批① 2026-12-10，转录行类
// 补稿进产品）的产品成立条件是「转录里挂着对应行形态」——真值由 SessionChatPane 从转录消息数组
// （历史行 + 活跃流同一数组）派生并经 App 透传（第 10 参 transcript，interactive 既有单写者通道）：
//   c05-subagent              ⟺ 转录里挂着子代理容器行（isSubagentContainer，useChatMessages 的既有派生）；
//   c06-reasoning             ⟺ 转录里挂着思考行（isThinking）；
//   c07-memory-citations      ⟺ 助手行带记忆引用（memoryCitations 非空）；
//   c08-compaction            ⟺ 转录里挂着压缩分隔行（compact，useChatMessages 归并后的行）；
//   c09-task-notification     ⟺ 转录里挂着任务通知行（isTaskNotification）。
// c05-subagent-open / c08-compaction-summary / c06-reasoning-streaming 是交互/瞬态形态，产品不作
// supStateFor 条件，只作固定装置 override 的对账把手（c19-editor-* 三值同款口径）：open 两态是
// 卡片 .open / <details open> 的展开交互（class-即-状态纪律下 React 状态里不存在，DOM 观察回写
// 属 forbidden patterns，展开后的内容本体就在 c05-subagent / c08-compaction 成立时的行族里）；
// c06 的另两形态在现管线不可产生：流式思考需要思考增量的产品流通道（服务端只把
// content_block_delta 的 delta.text 转发为 stream_delta——claude-sessions.provider L787，
// 思考增量 delta.thinking 不转发、思考行以整行 kind:'thinking' 到达）；回答前置伴随推理
// （锚点 showThinking && message.reasoning 的路径 B）的 ChatMessage.reasoning 字段在转换层
// normalizedToChatMessages 不携带（逻辑层只读，字段缺口随本批报告申报）。两形态的对账载体
// 在固定装置 override，待通道建立再补成立条件与产品行。
// 优先链位次：c10/c11/c12 等可操作态在前（更具体的可操作态赢——c10 先例），五个转录行态按
// 编号序随后，c24-transcript/picker 在后（行在场 ⇒ 转录非空，互斥由构造保证）。
// data-sup 对这些行在产品里的可见性**无作用**：行族渲染不带 .sup 类（c15 chip 的类名归一先例），
// 可见性由「数据在场才渲染」承载（c11 先例的行族变体），属性与可见性各走各的通道（c15 裁决(3)
// 的同款解耦）——data-sup 是单值属性，而多种行形态可在同一转录里并存，若行带 .sup 类，任一
// 状态持有 data-sup 都会把其余形态整层藏掉（[data-sup] .sup 基线）。
//
// c03-modellib / c03-modellib-custom-only / c04-help / c04-status / c04-models（W1-e 小批②
// 2026-12-11，对话框类补稿进产品）的产品成立条件是「补稿弹窗开着且为对应屏」——真值由 App 从
// 命令结果弹窗链派生并经 dialogs 参透传（原第 11 位；9b-乙 settings 并入后按规则七⑥逐成员
// 并集顺延为第 12 参，2026-12-12）（interactive/sessionHasMessages/composer/git/
// wsOffline/transcript 同款单写者通道；App 端在弹窗层常挂 ModelLibrarySup / CommandResultSup
// 的开态即本真值，挂载点照固定装置 DOM 层级 = #canvas 直接子级）：
//   c04-help / c04-status / c04-models ⟺ 命令结果弹窗开着且为对应屏（help/status/models）——
//                     入口 = 会话里 /help /status /models 命令执行链（useChatComposerState 的
//                     commandModalPayload，服务端 api.commands.execute 真结果），三形态按命令
//                     结果真值分支（SessionChatPane 上报、App 折成 open 枚举）；
//   c03-modellib      ⟺ 模型库弹窗开着且当前 provider 的目录不是「仅我的模型」形态；
//   c03-modellib-custom-only ⟺ 模型库弹窗开着且目录 CUSTOM_MODELS_ONLY 开且有自定义模型
//                     （锚点 builtInModelsHidden 同一谓词——内置隐藏提示放出，「仅我的模型」
//                     分支真值来自真实模型目录，多 provider 各自成立）。
// 优先链位次：弹窗态在会话路由链**最前**（c24-chat 的 404 检查之后）——弹窗是模态层（.dialog-layer
// 遮罩盖过转录与 composer），开着时其余会话态全部让位（「更具体的可操作态赢」的 c10 先例同向，
// 模态可操作态是最具体的一级）；不 gate pane——弹窗层壳在 #canvas 层、盖住全部 pane（c20 的
// pane-git 限定不适用：c20 的载体在 pane 内，弹窗的载体在 pane 上）。
// 与 c24-chat 的先后：404 检查在前——会话不存在时弹窗数据链已断（App 在真值回执 null 时关闭
// 弹窗），c24-chat 照常成立。
//
// c26-plugin-node / c27-stats-source（工具面 8b-3 登记先行 2026-12-12；批准草案
// design-X1-412-sup-01-draft-c19-c27.html 的 c26/c27 段——GATE-RECORD「预裁落地」决议一览：
// 两份草案 p6（Q1–Q13）批准，按起草者建议的取舍；C26 = Q9 泛化示例节点 + Q10 {level:1}，
// C27 = Q11 单状态 + Q12 neutral 变体 + Q13 副标题对账侧保留原文、产品模式不显示归 8b-4）：
//   c26-plugin-node  ⟺ L1 工具格第二个虚线插件节点「Docs」（plugin:docs）——C26 插件页签
//                      通用容器（TOOL_META 泛化条目 + PluginTabContent 宿主接线）；
//   c27-stats-source ⟺ Stats 面数据来源横幅 + 加载/兜底语义（statsApi rpc /stats 的产品
//                      呈现接线，StatsSurface 现行为里已有的三件事补进 SSOT）。
// supStateFor 本批零改动（9b-甲首步 / C20 首步 2aae6c4 同款，经 fde533e 实核的先例口径）：
// 产品成立条件归 8b-4 产品接线批，本批两值只作固定装置 override 的对账把手（登记先行的
// 最小形——c20 的 git 第 8 参就是施工批才加的）。
// c16-scroll-bottom / c16-load-all / c16-load-all-done（W1-e 小批③ 2026-12-12，composer 类补稿
// 进产品）的产品成立条件是「长对话翻阅浮层/浮钮的对应形态在挂」——真值由 SessionChatPane 从
// useChatSessionState 的滚动与浮层派生并经 App 透传（第 7 参 composer 的追加成员
// scrollBottom/loadAll/loadAllDone，追加不重排——同源同窗的单写者通道，不加新参的选择依据见
// lane5-report-w1e-b3 §supStateFor）：
//   c16-scroll-bottom ⟺ isUserScrolledUp && 转录非空（ChatInterface.tsx:486-498 锚语义——浮钮）；
//   c16-load-all      ⟺ showLoadAllOverlay||isLoadingAllMessages 且非完成窗（顶部 sticky 胶囊，
//                      浮钮同屏——切片 c16-load-all 两枚都放）；
//   c16-load-all-done ⟺ loadAllJustFinished（完成态胶囊；2500ms 自动淡出定时器在 hook 内既有，
//                      「完成态自动淡出归产品承接」即此）。transcriptEmpty 门为防御双保险（picker
//                      位先例）。优先链位次：c10 之后、c11/c12 之前——设计侧 c16 态本身收起
//                      comp-top 的 .sup 托盘（states.ts c16 fixture 同构），且附件 chips 可见性是
//                      AttachRow 内联 display、排队卡呈现走 .show，均不吃 data-sup（c16 持有属性
//                      时照常可见，零损失）。
// c14-file-mention / c14-input-history（同批）：**产品不作 supStateFor 条件**——状态切片的
// `#canvas[data-sup="c14-*"] #ta{display:none}` 与实时输入互斥（focus 随 display:none 丢失，
// 打字/键盘回溯即断），且镜面组件（MentionMirrorSup）是静态演示句式、不可投影真实输入（规则
// 五②不显示假数据）。产品的 assist 窗（@ 提及菜单 / 历史弹层与徽标）以「数据在场才挂载」承载
// （c11 先例），可见性经 .menu.open（[data-sup] .sup 基线只在 data-sup 在场时生效）；本组两值
// 仅作固定装置 override 的对账把手（c06-reasoning-streaming / c01-cli「产品侧没有自然成立条件」
// 先例）。产品三实例带 bare 位（c15 类名归一先例）摘根类 .sup token——`[data-sup] .sup` 基线
// 对产品实例不生效，他态持有 data-sup 的窗口（空会话 c24-transcript / 附件 c12-composer-attachments
// / c16 三态、c06-reasoning 等真实会话行）assist 弹层照常可见（本句原为 bare 改口前的旧口径
// 「基线藏起」，评审 P2-1 随合并解冲突更正）；键盘选择链的锚点行为全在逻辑层 handleKeyDown。
// 申报事项见 lane5-report-w1e-b3。
//
// c26-plugin-node / c27-stats-source 的产品成立条件已随施工补进（8b-4a 2026-12-12，c20 的
// git 第 8 参施工批先例：第 13 参 tools，追加不重排）——真值经 ToolsSupTruth 透传：
//   c26-plugin-node  ⟺ 项目路由且 L1 工具格挂着真实插件虚线节点（≥1 个 enabled 插件，App 从
//                      PluginsContext 的既有出口 usePlugins().plugins 派生，经 toPluginToolVM
//                      产节点喂 ProjectLayer 的 tools——批准草案 data-note「键名 plugin:* 前缀
//                      即泛化机制，渲染零改动」）。优先链位次：c24-l1（空项目态）在前——空态卡
//                      的可见性吃 data-sup（切片规则放出），插件节点族不依赖（见下），
//                      c24-l1 更具体且更需要属性；c26 在其后。
//   c27-stats-source ⟺ tool/stats 路由且 pane 在前台且 Stats 面数据来源横幅在场（SUPS 表
//                      {level:0,pane:'pane-stats'}；keep-alive 下 StatsSurface 切走 pane 后
//                      仍挂着，横幅在而面不在前台不算成立——c20 的 pane 限定同款）。真值 =
//                      StatsSurface 产品面挂载即回执 statsSource:true、卸载回执假值
//                      （GitSurface.onGitSup 同款单写者通道发射端）。
// 产品可见性与 data-sup 的关系（c15 裁决 / W1-e 行族同款口径）：c26 的插件节点渲染不带 .sup
// 类（真实数据在场才渲染——c11 先例的行族变体），可见性不依赖 data-sup；c27 的横幅走切片
// 规则（.sup-src-banner 的显示规则键在 data-sup="c27-stats-source"），class 不带 .sup（产品
// 元素类名归一，c15 chip 先例）——属性与可见性各走各的通道，data-sup 是如实登记的对账契约。
export type SupStateId =
  | 'c24-l2'
  | 'c24-l1'
  | 'c24-chat'
  | 'c24-transcript'
  | 'c02-picker'
  | 'c10-question'
  | 'c10-elicitation'
  | 'c03-modellib'
  | 'c03-modellib-custom-only'
  | 'c04-help'
  | 'c04-status'
  | 'c04-models'
  | 'c05-subagent'
  | 'c05-subagent-open'
  | 'c06-reasoning'
  | 'c06-reasoning-streaming'
  | 'c07-memory-citations'
  | 'c08-compaction'
  | 'c08-compaction-summary'
  | 'c09-task-notification'
  | 'c11-scheduled'
  | 'c11-scheduled-with-qcard'
  | 'c12-transcript-media'
  | 'c12-composer-attachments'
  | 'c12-lightbox'
  | 'c13-md-mermaid'
  | 'c13-md-katex'
  | 'c13-md-table'
  | 'c14-file-mention'
  | 'c14-input-history'
  | 'c16-scroll-bottom'
  | 'c16-load-all'
  | 'c16-load-all-done'
  | 'c01-cli'
  | 'c28-wizard1'
  | 'c28-wizard2'
  | 'c18-l1'
  | 'c18-node-menu'
  | 'c18-consthead'
  | 'c19-editor-views'
  | 'c19-editor-search'
  | 'c19-editor-menu'
  | 'c18-search-recent'
  | 'c18-search-content'
  | 'c18-search-archived'
  | 'c20-git-confirm'
  | 'c20-git-newbranch'
  | 'c15-offline'
  | 'c17-appearance'
  | 'c22-provider-login'
  | 'c22-mcp-form'
  | 'c22-skills'
  | 'c23-remote-confirm'
  | 'c26-plugin-node'
  | 'c27-stats-source'

/** c10 两值的会话运行时真值（W1-a）：SessionChatPane 从逻辑层 pendingPermissionRequests 派生的
 * 「会话里挂着待答请求」布尔对，经 App 的 useSupState 透传给 supStateFor（supStateFor 的
 * projects/route/pane 取不到 hook 内状态，故走参数——c18-consthead 的「签名取不到」同口径）。 */
export type InteractivePending = { question: boolean; elicitation: boolean }

/** c11/c12 三态的 composer 运行时真值（W1-c2）：SessionChatPane 从逻辑层既有出口派生的
 * 「定时列表在挂 / 排队卡在挂 / 待发附件在挂」布尔三元组，经 App 的 useSupState 透传给
 * supStateFor（interactive/sessionHasMessages 同款单写者通道——hook 内状态签名取不到）。
 * queued 单独成立不出 c11 态（排队卡有自己的 .show 呈现，W1-c1），只与 scheduled 共存时进
 * c11-scheduled-with-qcard。
 * picker 位（W1-d 2026-12-10，追加不重排）：c02-picker 的选择器真值——「空会话且模型目录
 * 已加载而当前 provider 的 OPTIONS 为空」（头注 c02 段的谓词与 loading 门）。缺省 undefined
 * 不成立（固定装置 / 既有单测零变化）。
 * scrollBottom/loadAll/loadAllDone 三位（W1-e 小批③ 2026-12-12，追加不重排）：c16 三态的
 * 滚动浮层真值（头注「W1-e 小批③」段）。与 c11/c12 同源同窗（SessionChatPane 的同一上报
 * effect），故并入本通道而不另立第 13 参——通道语义自本批起为「SessionChatPane 会话运行时
 * 真值」（composer 区真值 + 滚动浮层真值），头注已申报。 */
export type ComposerSupTruth = {
  scheduled: boolean
  queued: boolean
  attachments: boolean
  picker?: boolean
  /** c16 三位（W1-e 小批③ 2026-12-12，追加不重排）：滚动到底浮钮在挂 / 「加载全部」浮层窗在挂 /
   * 已加载完成窗在挂（loadAllJustFinished——2500ms 自动淡出定时器在 hook 内）。缺省 undefined
   * 三态不成立（固定装置 / 既有单测零变化）。 */
  scrollBottom?: boolean
  loadAll?: boolean
  loadAllDone?: boolean
}

/** c20 两态的 Git 面运行时真值（C20 施工批 2026-12-10）：GitSurface 从自身弹窗开态派生的
 * 「确认弹窗在挂 / 新建分支弹窗在挂」布尔对，经 ToolPanes 的 onGitSup 透传、App 的 useSupState
 * 第 8 参喂给 supStateFor（interactive/sessionHasMessages/composer 同款单写者通道——hook 内状态
 * 签名取不到）。缺省 undefined 两态不成立（固定装置 / 既有单测零变化）。 */
export type GitSupTruth = { confirm: boolean; newBranch: boolean }

/** 五个转录行态的会话运行时真值（W1-e 小批① 2026-12-10）：SessionChatPane 从转录消息数组
 * （历史行 + 活跃流同一数组）派生的「行形态在场」布尔组，经 App 的 useSupState 第 10 参透传给
 * supStateFor（interactive/sessionHasMessages/composer/git/wsOffline 同款单写者通道——消息数组
 * 在 hook 内，签名取不到）。c05-subagent-open / c08-compaction-summary / c06-reasoning-streaming
 * 是交互/瞬态形态，不在真值里（头注「W1-e 小批①」段）。缺省 undefined 五态不成立
 * （固定装置 / 既有单测零变化）。 */
export type TranscriptSupTruth = {
  subagent: boolean
  reasoning: boolean
  memoryCitations: boolean
  compaction: boolean
  taskNotification: boolean
}

/** TranscriptSupTruth 的全假值（卸载/条件消失的回执常数——App 与 SessionChatPane 共用同一形状）。 */
export const EMPTY_TRANSCRIPT_SUP: TranscriptSupTruth = {
  subagent: false,
  reasoning: false,
  memoryCitations: false,
  compaction: false,
  taskNotification: false,
}

/** 设置面五状态的运行时真值（9b-乙 2026-12-11）：SettingsDialog 从自身状态派生的「设置开着 +
 * 活动分区/子页签 + 三个内层对话框开态 + 设备行确认态」，经 App 的 useSupState 第 11 参透传给
 * supStateFor（interactive/git/wsOffline/transcript 同款单写者通道——设置面的 activeTab /
 * agentSub / 内层对话框开态 / 设备确认态都是组件内状态，签名取不到）。sec/sub 用 settings/sections.ts
 * 的稿面 id（data-sec / data-sub），与 SUPS 表的落点口径一致。全部字段可选，缺省（undefined /
 * open 缺省 false）五态不成立——固定装置与既有单测零变化。 */
export type SettingsSupTruth = {
  /** 设置对话框开着（dialogs.isOpen('settings')）。false / undefined = 五态全部不成立。 */
  open?: boolean
  /** 活动分区（.set-nav 的 data-sec 稿面 id；sections.ts SETTINGS_SECTION_IDS 同词汇）。 */
  sec?: 'agents' | 'appear' | 'git' | 'api' | 'notif' | 'remote' | 'security' | 'about'
  /** agents 分区的活动子页签（provSub 的 data-sub）。 */
  sub?: 'account' | 'perm' | 'mcp' | 'skills'
  /** Provider 登录内层对话框开（#dlgProviderLogin，DialogLayer 开态）。 */
  providerLogin?: boolean
  /** MCP 表单内层对话框开（#dlgMcpForm）。 */
  mcpForm?: boolean
  /** Skills 添加内层对话框开（#dlgSkills）。 */
  skills?: boolean
  /** remote 分区有设备行处于行内两步确认态（垃圾桶 → 确认解绑/取消）。 */
  deviceConfirming?: boolean
}

/** c03/c04 五态的弹窗真值（W1-e 小批② 2026-12-11；经 useSupState 第 12 参透传——9b-乙
 * settings 并入后按规则七⑥逐成员并集顺延，2026-12-12）：App 从命令结果弹窗链派生的「哪个补稿
 * 弹窗开着」枚举 + 模型库的 custom-only 分支真值（interactive/sessionHasMessages/composer/git/
 * wsOffline/transcript/settings 同款单写者通道——弹窗开态在 App 的 useDialogs 里，supStateFor
 * 的签名取不到）。open 四值互斥由构造保证（弹窗层一次只开一屏：命令结果三屏互斥、模型库由
 * 「管理模型」就地切换——App 的命令结果 effect 同款）。缺省 undefined 五态不成立（固定装置 /
 * 既有单测零变化）。 */
export type DialogSupTruth = {
  /** 开着的补稿弹窗（单值互斥）：help/status/models = 命令结果三屏；modellib = 模型库。 */
  open?: 'help' | 'status' | 'models' | 'modellib'
  /** c03 的 custom-only 分支真值（仅 open='modellib' 时消费）：当前 provider 的目录
   *  CUSTOM_MODELS_ONLY 开且有自定义模型（锚点 builtInModelsHidden 同一谓词）→
   *  c03-modellib-custom-only；否则 c03-modellib。 */
  customOnly?: boolean
}

/** c26/c27 两态的工具面运行时真值（8b-4a 2026-12-12，追加不重排）：L1 工具格真实插件节点的
 *  在场布尔（App 从 PluginsContext 既有出口 usePlugins().plugins 派生——插件表在 Context 里，
 *  supStateFor 签名取不到）+ Stats 面数据来源横幅的在挂布尔（StatsSurface 从自身挂载态派生并
 *  经 ToolPanes 的 onStatsSup 透传——interactive/git/transcript 同款单写者通道）。缺省
 *  undefined 两态不成立（固定装置 / 既有单测零变化）。 */
export type ToolsSupTruth = {
  /** L1 工具格挂着真实插件虚线节点（≥1 个 enabled 插件，经 toPluginToolVM 产节点）。 */
  pluginNode?: boolean
  /** Stats 面数据来源横幅在场（StatsSurface 产品面挂载即 true、卸载回执 false）。 */
  statsSource?: boolean
}

export const supStateFor = (
  projects: ReadonlyArray<ConstellationVM>,
  route: M3xRoute,
  pane: string,
  interactive?: Partial<InteractivePending>,
  /** 本项目的归档会话数（任务 8b 预裁口径：空态卡只在活动与归档都为 0 时出现——仅有归档的项目
   *  走常态列表，c24-l1 不成立、s22-sup 的「c24-l1 隐筛选条」规则也就不放行）。缺省恒 0，既有
   *  调用点（固定装置 / 单测）行为不变；App 传归档列表按项目计数。 */
  archivedSessionsCount: (projectId: string) => number = () => 0,
  /** 会话转录是否有消息（W1-b 取证 2026-12-09 的真值接线，见 session 分支注）：WiredSessionChat
   *  上报、App 透传；缺省 undefined 维持 VM msgs 旧口径（固定装置 / 既有单测不变）。 */
  sessionHasMessages?: boolean,
  /** c11/c12 三态的 composer 真值（W1-c2，追加不重排）：定时列表 / 排队卡 / 待发附件的在挂
   *  布尔对，SessionChatPane 上报、App 透传（头注「产品成立条件已随施工补进」段）。缺省
   *  undefined 三态不成立（固定装置 / 既有单测不变）。 */
  composer?: Partial<ComposerSupTruth>,
  /** c20 两态的 Git 面真值（C20 施工批 2026-12-10，追加不重排）：Git 面确认弹窗 / 新建分支
   *  弹窗的在挂布尔对，GitSurface 派生并经 ToolPanes 透传、App 已接入 useSupState（头注「c20
   *  两态」段）。缺省 undefined 两态不成立（固定装置 / 既有单测不变）。 */
  git?: Partial<GitSupTruth>,
  /** c15-offline 的 shell 级连接真值（W1-d2 2026-12-10，追加不重排）：App 从
   *  useWebSocket().connectionStatus 派生的「chat WebSocket 断线」布尔（==='disconnected'；
   *  connecting/connected 不成立——首帧握手与主动重连不显示断线，旧壳
   *  WorkspaceConnectionStatus 同读语义）。经 App 的 useSupState 第 9 参透传（interactive
   *  既有单写者通道同款——hook 内状态签名取不到）。缺省 undefined 不成立（固定装置 /
   *  既有单测零变化）。优先链位次与裁决见头注「c15 优先链裁决」段：链末让位，data-sup
   *  归会话态。 */
  wsOffline?: boolean,
  /** 五个转录行态的会话真值（W1-e 小批① 2026-12-10，追加不重排）：转录里挂着子代理容器 /
   * 思考-推理 / 记忆引用 / 压缩分隔 / 任务通知行的在场布尔组，SessionChatPane 从转录消息数组
   * 派生并经 App 透传（头注「W1-e 小批①」段）。缺省 undefined 五态不成立（固定装置 /
   * 既有单测零变化）。优先链位次：c10/c11/c12 可操作态在前，五态按编号序随后（c05 → c06 →
   * c07 → c08 → c09），再后才是 c02-picker / c24-transcript。 */
  transcript?: Partial<TranscriptSupTruth>,
  /** 设置面五状态的真值（9b-乙 2026-12-11，追加不重排）：设置对话框开态 + 活动分区/子页签 +
   * 内层对话框开态 + 设备确认态，SettingsDialog 派生并经 App 透传（头注「c17-appearance /
   * c22-* / c23-remote-confirm」段）。缺省 undefined 五态不成立（固定装置 / 既有单测零变化）。
   * 优先链位次：设置分支在最前——对话框层在最上，App 级对话框开时压过底层路由态（c28 向导
   * override 同语义）；设置开而无对应组合时如实落到后续分支（底层路由态照常成立）。 */
  settings?: Partial<SettingsSupTruth>,
  /** c03/c04 五态的弹窗真值（W1-e 小批② 2026-12-11；原第 11 参——9b-乙 settings 并入后按
   * 规则七⑥逐成员并集顺延为第 12 参 2026-12-12）：开着的补稿弹窗枚举 + 模型库 custom-only
   * 分支真值，App 从 useDialogs 的补稿类与命令结果链派生并透传（头注「W1-e 小批②」段）。
   * 缺省 undefined 五态不成立（固定装置 / 既有单测零变化）。优先链位次：会话路由链最前
   * （c24-chat 的 404 检查之后）——模态弹窗是最具体的可操作态，开着时其余会话态全部让位。 */
  dialogs?: Partial<DialogSupTruth>,
  /** c26/c27 两态的工具面真值（8b-4a 2026-12-12，追加不重排——c20 的 git 第 8 参施工批先例）：
   * L1 工具格真实插件节点的在场布尔（App 从 usePlugins 派生）+ Stats 面数据来源横幅的在挂布尔
   * （StatsSurface 上报、ToolPanes 透传）。缺省 undefined 两态不成立（固定装置 / 既有单测零
   * 变化）。优先链位次：c26 在 c24-l1 之后（空项目态更需要属性——空态卡可见性吃 data-sup，
   * 插件节点族不依赖）；c27 在 c20 之后（tool 路由按各自 tool/pane 限定，互不重叠）。 */
  tools?: Partial<ToolsSupTruth>,
): SupStateId | null => {
  // 设置面五状态（9b-乙）：分支在最前（头注优先链位次段）。内层对话框开 = 所在子页签之上的
  // 更上层（先判）；c17 只认 appear 分区、c23 只认 remote 分区 + 确认态在场（SUPS 表落点逐字）。
  if (settings?.open) {
    if (settings.sec === 'agents' && settings.providerLogin) return 'c22-provider-login'
    if (settings.sec === 'agents' && settings.sub === 'mcp' && settings.mcpForm) return 'c22-mcp-form'
    if (settings.sec === 'agents' && settings.sub === 'skills' && settings.skills) return 'c22-skills'
    if (settings.sec === 'remote' && settings.deviceConfirming) return 'c23-remote-confirm'
    if (settings.sec === 'appear') return 'c17-appearance'
  }
  if (route.name === 'canvas') {
    return projects.length === 0 ? 'c24-l2' : null
  }
  if (route.name === 'project') {
    const proj = projects.find((p) => p.id === route.projectId)
    // c26-plugin-node（8b-4a）让位 c24-l1：空项目态的空态卡可见性吃 data-sup（切片规则放出），
    // 插件节点族不依赖（渲染不带 .sup 类，头注「c26/c27」段）——更具体且更需要属性的在先。
    if (proj && proj.sessions.length === 0 && archivedSessionsCount(proj.id) === 0) return 'c24-l1'
    if (tools?.pluginNode) return 'c26-plugin-node'
    return null
  }
  if (route.name === 'session') {
    const hit = findNodeVM(projects as ConstellationVM[], route.sessionId)
    if (!hit) return 'c24-chat'
    // c03/c04 五态（W1-e 小批② 2026-12-11，追加不重排）：补稿弹窗开着时如实落对应状态——
    // 模态层盖过转录与 composer，其余会话态全部让位（头注「W1-e 小批②」段）。不 gate pane：
    // 弹窗层壳在 #canvas 层、盖住全部 pane（c20 的 pane 限定不适用——载体位置不同）。c03 的
    // 两分支按 customOnly 真值取（锚点 builtInModelsHidden 同一谓词）。
    if (dialogs?.open === 'help') return 'c04-help'
    if (dialogs?.open === 'status') return 'c04-status'
    if (dialogs?.open === 'models') return 'c04-models'
    if (dialogs?.open === 'modellib') return dialogs.customOnly ? 'c03-modellib-custom-only' : 'c03-modellib'
    // c10 两值（W1-a；续跑更正先后）：待答判定在前——待答在场时 c10 必须成立。初稿把
    // c24-transcript 放在前并假设「待答出现时转录必有消息」，实跑证伪：msgs 的服务端源硬编码
    // messageCount=0，产品里 msgs 恒 0，先判 c24-transcript 会把 c10 永久遮死（R-PERM-2 取证，
    // BLOCKED 申报）。同挂时 question 先成立（面板串行应答），pane 非 chat 时两值都不成立。
    if (pane === 'chat') {
      if (interactive?.question) return 'c10-question'
      if (interactive?.elicitation) return 'c10-elicitation'
      // c16 三态（W1-e 小批③ 2026-12-12，追加不重排）：长对话翻阅浮层/浮钮——浮钮 ⟺ 用户上翻
      // 且转录非空（ChatInterface.tsx:486-498 锚语义）；胶囊待触发/加载中 ⟺ 浮层窗；完成态 ⟺
      // loadAllJustFinished（hook 自带 2500ms 淡出，属性与胶囊撤除同窗）。transcriptEmpty 门为
      // 防御同源双保险（picker 位先例：产品只在非空转录上报三位——条件与空态卡互斥由构造保证）。
      // 优先链位次：c10 之后、c11/c12 之前——设计侧 c16 态本身收起 comp-top 的 .sup 托盘（states.ts
      // c16 fixture 同构），且附件 chips 的可见性是 AttachRow 内联 display 不吃 data-sup（c16 持有
      // 属性时 chips 照常可见，零损失）；排队卡的呈现走 .show（W1-c1）同不吃 data-sup。同窗共存
      // 时 done > load-all > scroll-bottom：完成窗胶囊独放（浮钮不放出，切片规则如此），浮层窗里
      // 浮钮与胶囊同屏（切片 c16-load-all 两枚都放——states.ts「同屏共存」注释）。
      const transcriptEmpty = sessionHasMessages === undefined ? hit.node.msgs === 0 : !sessionHasMessages
      if (composer?.loadAllDone && !transcriptEmpty) return 'c16-load-all-done'
      if (composer?.loadAll && !transcriptEmpty) return 'c16-load-all'
      if (composer?.scrollBottom && !transcriptEmpty) return 'c16-scroll-bottom'
      // c11/c12 三态（W1-c2 2026-12-10，先于 c24-transcript）：定时列表与待发附件是比空转录
      // 更具体的可操作态（c10 待答同款「更具体赢」口径——c24-transcript 的空态卡让位，否则
      // 列表被 c24 的切片规则遮死不可达）。c11-scheduled-with-qcard = 定时列表与排队卡共存
      // （queued 单独在场不成立，排队卡的呈现走 W1-c1 的 .show，不占 data-sup）；
      // c12-composer-attachments = 待发附件在挂（chips 本体的可见性是 AttachRow 内联 display，
      // l0.chat.attach 契约——c11 赢时 chips 照常可见，见头注「已随施工补进」段）。
      if (composer?.scheduled) return composer.queued ? 'c11-scheduled-with-qcard' : 'c11-scheduled'
      if (composer?.attachments) return 'c12-composer-attachments'
      // 五个转录行态（W1-e 小批① 2026-12-10，追加不重排）：转录行形态在场时如实落属性——
      // 行族的产品可见性不依赖 data-sup（行渲染不带 .sup 类，头注「W1-e 小批①」段）。五态可
      // 并存，data-sup 单值按编号序取最前。链位在 c12 之后：可操作态（待答/定时/附件）赢过
      // 描述性行态（c10 先例同向）。
      if (transcript?.subagent) return 'c05-subagent'
      if (transcript?.reasoning) return 'c06-reasoning'
      if (transcript?.memoryCitations) return 'c07-memory-citations'
      if (transcript?.compaction) return 'c08-compaction'
      if (transcript?.taskNotification) return 'c09-task-notification'
      // c24-transcript 的真值（W1-b 取证 2026-12-09）：VM 的 msgs 恒 0（三处硬编码
      // messageCount=0，见头注 R-PERM-2 补记），不能作产品真值——恒 0 曾让本状态在任何有消息的
      // 真实会话上永久成立、#transcript 被切片规则（s22-sup.css L32）永久隐藏。真值 =
      // WiredSessionChat 从 useChatSessionState 的转录消息数组派生、经 App 透传（第 6 参，
      // W1-a interactive 同款单写者通道）；缺省 undefined 维持旧口径（固定装置/既有单测不变）。
      // （计算已上移到 c16 三态分支前——transcriptEmpty 门同源复用，见上。）
      // c02-picker（W1-d 2026-12-10，先于 c24-transcript 且以空转录为前提）：比空态卡更具体的
      // 可恢复态——空会话且模型目录已加载而当前 provider 无可用模型（真实「还没有模型」；头注
      // c02 段的谓词与 loading 门）。c02 赢时 s22-sup 放出 .sup-picker（模型选择器）；transcriptEmpty
      // 门把误报位挡下（产品只在空会话上报 picker 位，防御同源双保险）。
      if (composer?.picker && transcriptEmpty) return 'c02-picker'
      if (transcriptEmpty) return 'c24-transcript'
    }
    // c15-offline（W1-d2 2026-12-10，链末让位——头注「c15 优先链裁决」段）：上面各会话态都不
    // 成立且断线时，data-sup 如实落 c15（chip 的产品可见性由 App 的 React 挂载承载，与本属性
    // 解耦）。pane 非 chat 时同样落到这里（转录本体无补稿态）。
    return wsOffline ? 'c15-offline' : null
  }
  // c20 两态（C20 施工批 2026-12-10）：Git 面弹窗开且为对应变体——tool/git 路由 + pane 在前台
  // （SUPS 表 {level:0,pane:'pane-git'}；keep-alive 下 GitSurface 切走 pane 仍挂着，弹窗开而面
  // 不在前台不算成立）。同挂时 confirm 先成立（GitSurface 的弹窗互斥——遮罩层挡住另一入口——
  // 防御性排序，与「更具体可操作态赢」的 c10/c11 先例同向）。
  if (route.name === 'tool' && route.tool === 'git' && pane === 'git') {
    if (git?.confirm) return 'c20-git-confirm'
    if (git?.newBranch) return 'c20-git-newbranch'
  }
  // c27-stats-source（8b-4a 2026-12-12）：Stats 面数据来源横幅在场——tool/stats 路由 + pane 在
  // 前台（SUPS 表 {level:0,pane:'pane-stats'}；keep-alive 下 StatsSurface 切走 pane 后仍挂着，
  // 横幅在而面不在前台不算成立——c20 的 pane 限定同款）。横幅本体的可见性走切片规则
  // （.sup-src-banner 的显示规则键在 data-sup，class 不带 .sup——头注「c26/c27」段）。
  if (route.name === 'tool' && route.tool === 'stats' && pane === 'stats') {
    if (tools?.statsSource) return 'c27-stats-source'
  }
  // c15-offline（W1-d2 2026-12-10）：优先链末位——断线且没有任何会话态/tool 态认领 data-sup 时
  // 如实落属性（头注「c15 优先链裁决」段：data-sup 归会话态，chip 的产品可见性由 App 的 React
  // 挂载承载、不依赖本属性）。只占 L0 可见路由（session/tool）——canvas/project 分支已先行返回，
  // chip 载体 #l0 在 L2/L1 整层隐藏，属性无呈现也就不占位。
  if (wsOffline) return 'c15-offline'
  return null // tool 路由其余情形：没有补稿件空态
}

/**
 * 把当前成立的补稿件状态如实写到 #canvas[data-sup]。override 仅固定装置用：c24-chat 的演示
 * 星座必须带会话（trail 名字与设计一致），成立条件算不出来，状态由 URL 的 state 声明强制。
 * 属性直写 DOM（与引擎的 data-level 同款手法）：CanvasRoot 不声明这个 prop，React 不会回写。
 */
export const useSupState = ({ projects, route, pane, override, interactive, archivedSessionsCount, sessionHasMessages, composer, git, wsOffline, transcript, settings, dialogs, tools }: {
  projects: ReadonlyArray<ConstellationVM>
  route: M3xRoute
  pane: string
  override?: SupStateId
  /** c10 两值的会话运行时真值（W1-a；SessionChatPane 上报，App 透传）。 */
  interactive?: Partial<InteractivePending>
  /** supStateFor 的第五参透传（任务 8b：仅有归档的项目不出 c24-l1——见 supStateFor 注）。 */
  archivedSessionsCount?: (projectId: string) => number
  /** supStateFor 的第六参透传（W1-b 取证：c24-transcript 的会话真值——见 supStateFor 注）。 */
  sessionHasMessages?: boolean
  /** supStateFor 的第七参透传（W1-c2：c11/c12 三态的 composer 真值——见 supStateFor 注）。 */
  composer?: Partial<ComposerSupTruth>
  /** supStateFor 的第八参透传（C20 施工批：c20 两态的 Git 面真值——见 supStateFor 注）。 */
  git?: Partial<GitSupTruth>
  /** supStateFor 的第九参透传（W1-d2：c15-offline 的连接真值——见 supStateFor 注）。 */
  wsOffline?: boolean
  /** supStateFor 的第十参透传（W1-e 小批①：五个转录行态的真值——见 supStateFor 注）。 */
  transcript?: Partial<TranscriptSupTruth>
  /** supStateFor 的第十一参透传（9b-乙：设置面五状态的真值——见 supStateFor 注）。 */
  settings?: Partial<SettingsSupTruth>
  /** supStateFor 的第十二参透传（W1-e 小批②：c03/c04 五态的弹窗真值——原第 11 位，9b-乙
   *  settings 并入后按规则七⑥逐成员并集顺延，2026-12-12——见 supStateFor 注）。 */
  dialogs?: Partial<DialogSupTruth>
  /** supStateFor 的第十三参透传（8b-4a：c26/c27 两态的工具面真值——见 supStateFor 注）。 */
  tools?: Partial<ToolsSupTruth>
}): void => {
  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!canvas) return
    const id = override ?? supStateFor(projects, route, pane, interactive, archivedSessionsCount, sessionHasMessages, composer, git, wsOffline, transcript, settings, dialogs, tools)
    if (id) canvas.setAttribute('data-sup', id)
    else canvas.removeAttribute('data-sup')
  }, [projects, route, pane, override, interactive, archivedSessionsCount, sessionHasMessages, composer, git, wsOffline, transcript, settings, dialogs, tools])
}
