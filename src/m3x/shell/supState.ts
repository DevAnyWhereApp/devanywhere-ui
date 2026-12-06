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
//   c24-transcript ⟺ 当前会话存在且消息数为 0 且 pane 为 chat。
//   c01-cli        ⟺ 产品侧本阶段没有自然成立条件——CLI 面的入口接线不在第 6 期（上位计划接线表
//                     「tool 路由 TOOL_PANE | 不改；CLI 不走 URL」，归宿「—」），状态仅由固定装置经
//                     override 声明（c24-chat 同款，sup-01 SUPS L2395：level 0、pane-cli）。属性名
//                     沿用补稿件的叫法（登记表 PROP-007）。
// 四个条件按路由互斥（canvas / project / session 各判各的），「同一时刻只会有一个补稿件状态成立」
// 由构造保证；若未来出现两个都成立的情形，以层级更深的为准并在报告里说明（§1.1）。
//
// c02-picker（第 5 期任务 5.2 登记进 SupStateId）的产品成立条件是「空会话还没有模型」——依赖
// provider/model 选择状态，随选择器逻辑接线时补进 supStateFor；第 5 期它只在固定装置经
// override 生效（DesignFixturePage 按 URL 声明的状态名设置，c24-chat 同款）。
//
// c10-question / c10-elicitation（第 5 期任务 5.4 登记进 SupStateId）的产品成立条件是「会话里
// 挂着 AskUserQuestion / MCP elicitation 的待答请求」——依赖会话运行状态，随任务 9 的接线补进
// supStateFor；第 5 期与 c02-picker 同款，只在固定装置经 override 生效。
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
// c18-search-recent / c18-search-content / c18-search-archived（任务 8b，批 8b 派单简报第 2 条）：
// ⌘K 四模式的三个模式态。产品的成立条件 =「⌘K 面板开且处于对应模式」（派单简报：经 Palette
// 开态——按 c28/c18 族先例走 override 通道；c28 两值的单写者纪律同款，App 把 paletteOpen+mode
// 折成 override 传入，本文件的 supStateFor 不需要知道 ⌘K 的存在）。固定装置按 URL 声明的状态名
// override（DesignFixturePage，c18-l1 同款）。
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
  | 'c18-search-recent'
  | 'c18-search-content'
  | 'c18-search-archived'

export const supStateFor = (
  projects: ReadonlyArray<ConstellationVM>,
  route: M3xRoute,
  pane: string,
  /** 本项目的归档会话数（任务 8b 预裁口径：空态卡只在活动与归档都为 0 时出现——仅有归档的项目
   *  走常态列表，c24-l1 不成立、s22-sup 的「c24-l1 隐筛选条」规则也就不放行）。缺省恒 0，既有
   *  调用点（固定装置 / 单测）行为不变；App 传归档列表按项目计数。 */
  archivedSessionsCount: (projectId: string) => number = () => 0,
): SupStateId | null => {
  if (route.name === 'canvas') {
    return projects.length === 0 ? 'c24-l2' : null
  }
  if (route.name === 'project') {
    const proj = projects.find((p) => p.id === route.projectId)
    return proj && proj.sessions.length === 0 && archivedSessionsCount(proj.id) === 0 ? 'c24-l1' : null
  }
  if (route.name === 'session') {
    const hit = findNodeVM(projects as ConstellationVM[], route.sessionId)
    if (!hit) return 'c24-chat'
    return hit.node.msgs === 0 && pane === 'chat' ? 'c24-transcript' : null
  }
  return null // tool 路由：没有补稿件空态
}

/**
 * 把当前成立的补稿件状态如实写到 #canvas[data-sup]。override 仅固定装置用：c24-chat 的演示
 * 星座必须带会话（trail 名字与设计一致），成立条件算不出来，状态由 URL 的 state 声明强制。
 * 属性直写 DOM（与引擎的 data-level 同款手法）：CanvasRoot 不声明这个 prop，React 不会回写。
 */
export const useSupState = ({ projects, route, pane, override, archivedSessionsCount }: {
  projects: ReadonlyArray<ConstellationVM>
  route: M3xRoute
  pane: string
  override?: SupStateId
  /** supStateFor 的第四参透传（任务 8b：仅有归档的项目不出 c24-l1——见 supStateFor 注）。 */
  archivedSessionsCount?: (projectId: string) => number
}): void => {
  useEffect(() => {
    const canvas = document.getElementById('canvas')
    if (!canvas) return
    const id = override ?? supStateFor(projects, route, pane, archivedSessionsCount)
    if (id) canvas.setAttribute('data-sup', id)
    else canvas.removeAttribute('data-sup')
  }, [projects, route, pane, override, archivedSessionsCount])
}
