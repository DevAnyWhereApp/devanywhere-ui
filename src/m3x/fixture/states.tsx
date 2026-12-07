import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ChatPane } from '@/m3x/chat/ChatPane'
import { Indicator } from '@/m3x/chat/Indicator'
import { PermCard } from '@/m3x/chat/perm/PermCard'
import { QuestionPanel } from '@/m3x/chat/perm/QuestionPanel'
import { ElicitationPanel } from '@/m3x/chat/perm/ElicitationPanel'
import { AttachRow } from '@/m3x/chat/queue/AttachRow'
import { QueueCard } from '@/m3x/chat/queue/QueueCard'
import { SCHEDULE_CHOICES } from '@/m3x/chat/queue/schedule'
import { SteerCard } from '@/m3x/chat/queue/SteerCard'
import { CHAT_DEMO_MESSAGES } from '@/m3x/fixture/chatDemo'
import { DEMO_ISSUE } from '@/m3x/tools/board/boardModel'
import { SubagentSup } from '@/m3x/chat/supplements/SubagentSup'
import { ReasoningSup } from '@/m3x/chat/supplements/ReasoningSup'
import { MemoryCitationsSup } from '@/m3x/chat/supplements/MemoryCitationsSup'
import { CompactionSup } from '@/m3x/chat/supplements/CompactionSup'
import { TaskNotificationSup } from '@/m3x/chat/supplements/TaskNotificationSup'
import { ScheduledListSup } from '@/m3x/chat/supplements/ScheduledListSup'
// 批 10d：C12 附件与媒体 + C13 Markdown 扩展 + C14 文件提及与输入历史 + C16 加载更早（四族八件）。
import { ComposerAttachmentsSup, TranscriptMediaSup } from '@/m3x/chat/supplements/MessageMediaSup'
import { MarkdownExtensionSup } from '@/m3x/chat/supplements/MarkdownExtensionSup'
import { HistoryBadgeSup, HistoryMenuSup, MentionMenuSup, MentionMirrorSup } from '@/m3x/chat/supplements/InputAssistSup'
import { LoadAllOverlaySup, LoadAllTranscriptSup, ScrollBottomSup } from '@/m3x/chat/supplements/LoadAllMessagesSup'
import { Composer } from '@/m3x/chat/composer/Composer'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { ModelMenuAnchor } from '@/m3x/chat/ModelMenuAnchor'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { RenameDialog } from '@/m3x/overlays/RenameDialog'
import { FeedbackHost, showSnackbar } from '@/m3x/overlays/feedback'
import { IssueDialog } from '@/m3x/overlays/IssueDialog'
import { LoginScreen } from '@/m3x/overlays/LoginScreen'
import { Palette, makePaletteProviders, type PaletteMode, type PaletteModeData, type PaletteProviders } from '@/m3x/overlays/Palette'
import { WizardDialog } from '@/m3x/overlays/WizardDialog'
import { WorktreeDialog } from '@/m3x/overlays/WorktreeDialog'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
import type { SettingsSectionId } from '@/m3x/settings/sections'
import type { M3xTheme } from '@/m3x/theme'
import { EmptySessionMissing, EmptyTranscript } from '@/m3x/shell/EmptyStates'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions } from '@/m3x/shell/useCanvasActions'
import { makeStressFiles, makeStressGit, makeStressTranscript, makeStressWorld, type StressKind, type StressTranscriptKind, type ToolFilesStressKind, type ToolGitStressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import type { FilesSupVariant } from '@/m3x/tools/files/FilesSurface'
import { PanePortal } from '@/m3x/tools/PanePortal'
import { CliSurface } from '@/m3x/tools/cli/CliSurface'
import type { DemoTerminal } from '@/m3x/tools/terminal/TerminalSurface'
import { DEMO_GIT } from '@/m3x/fixture/demoGit'
import { nextNodePlacement, toConstellationVM, FIXED_TOOLS, type CanvasLayout, type NodeVM } from '@/m3x/viewmodels'
import demo from '@/m3x/generated/demo-data.json'
import type { LLMProvider, Project } from '@/shared/types'

// 每个对账状态在固定装置里长什么样。演示数据取自 SSOT 对应的标记，不是真实数据。

// SSOT L1311–1322：composer 工具条上的模型 chip + 菜单。
// 任务 7（补充说明 §1.4）：L0 的壳立起来之后，同一页面不能再有两份 #l0 / .l0-panes——这个状态
// 不再自带手写的 #l0，改为渲染在真实的壳里：ImmersiveLayer 的 #pane-chat（.on 由导航引擎驱动）
// 里放 composer 那一段。层级 / trail / pane 显隐由固定装置页经导航引擎的 openNode(…, instant) 走出。
// 任务 5.7：挂整条真实工具条（ChatDemoComposer）——l0.chat.menu-model 的 medium W3 解除判据是
// 「真实 comp-tools 两侧同构」（states.ts 该状态注释），只有模型 chip 一个的脚手架两侧横向位置
// 必不一致；比对根是 .comp-tools .anchor:has(#modelChip)，comp-top 的演示孩子在两侧同样隐藏，
// 不入比对根也不入像素。
export const ModelMenuState = () => (
  <>
    <div className="chat-scroll" id="chatScroll" />
    <ChatDemoComposer />
  </>
)

// SSOT L1671–1678：删除会话节点的确认对话框
export const ConfirmState = () => (
  <ConfirmDialog
    id="dlgConfirm"
    open
    ariaLabel="删除确认"
    titleId="confirmTitle"
    title="永久删除此会话节点？"
    body="会话及其历史将从画布移除，此操作不可撤销。"
    cancelLabel="取消"
    confirmLabel="永久删除"
    confirmId="confirmDelete"
  />
)

// SSOT L1685–1698：新建 worktree 对话框（ov.worktree）。任务 1 曾以 SSOT 直录的静态标记占位对账；
// 任务 3 起换 WorktreeDialog 真组件（喂 SSOT 同值演示 props：分支 feat/expressive-ui、基于 main、
// 候选两支——目标文件夹 rulechip 是真 sanitizeBranchForFolder 的产出，逐字符等于设计稿字面量）。
export const WorktreeState = () => (
  <WorktreeDialog
    open
    branch="feat/expressive-ui"
    base="main"
    branches={['main', 'feat/terminal-v2']}
    repositoryRoot="/repos/devanywhere"
    onClose={() => {}}
    onCreate={async () => false}
  />
)
// SSOT L1715–1726：/cost 对话框（任务 5.8，ov.cost 对账状态）。开态由 React 状态持有
// （ConfirmState 同款：直接挂 open，不手写 class 冒充）；五行值用 CostDialog 的缺省演示值
// （SSOT 逐字）。设计侧由 designSetup 的 openDlg('#dlgCost') 呈现同态。
export const CostState = () => <CostDialog open />

// SSOT L1702–1711：Issue 详情对话框（ov.issue，第 7 期任务 3）。#214 / Open / refactor / 两评论的
// SSOT 同值演示数据；正文换行 = 设计稿 <br> 的换行。字段与正文/评论取 tools/board/boardModel 的
// DEMO_ISSUE 同源（收口批 CP5 议程⑨：不抄第三份）；url 是对账稿的 GitHub 字面（number=214 供
// 外链与 key；numText = 静态稿 '#214'）。
export const IssueState = () => (
  <IssueDialog
    open
    issue={{
      number: 214,
      numText: DEMO_ISSUE.numText,
      title: DEMO_ISSUE.title,
      state: DEMO_ISSUE.state,
      label: DEMO_ISSUE.label,
      body: DEMO_ISSUE.body,
      url: 'https://github.com/devanywhere/devanywhere/issues/214',
      comments: DEMO_ISSUE.comments.map((c) => ({ ...c })),
    }}
    onClose={() => {}}
  />
)

// ---------------- SSOT L2 画布（顶栏 + 星尘 + 世界，SSOT L1107-1116 / L2885-2896） ----------------

// demo JSON 是 SSOT 字面量形状；真实输入是 Project/ProjectSession，这里做同构翻译（同 viewmodels.test）
type DemoSession = {
  id: string
  t: string
  prov: string
  st: 'run' | 'idle' | 'attn'
  unread: number
  msgs: number
  a: number
  nx: number
  ny: number
  sub: string
}
type DemoProject = {
  id: string
  name: string
  a: number
  x: number
  y: number
  w: number
  h: number
  sessions: DemoSession[]
}

const PROJECTS = demo.PROJECTS as DemoProject[]

const asAccent = (n: number) => (n % 6) as 0 | 1 | 2 | 3 | 4 | 5

const demoProject = (p: DemoProject): Project => ({
  projectId: p.id,
  displayName: p.name,
  fullPath: `/demo/${p.id}`,
  sessions: p.sessions.map((s) => ({
    id: s.id,
    title: s.t,
    summary: s.sub,
    provider: s.prov as LLMProvider,
    messageCount: s.msgs,
    unread: s.unread, // N12：客户端派生计数，挂在 ProjectSession 的 index signature 上
  })),
})

// demo 的 x/y/w/h 与 nx/ny/a 是手摆的持久化布局（任何公式都推不出，见 viewmodels.test），
// 走「已有项目取持久化」这条路径进 toConstellationVM。
const demoLayout: CanvasLayout = { nodes: {}, projects: {} }
for (const p of PROJECTS) {
  demoLayout.projects[p.id] = { x: p.x, y: p.y, w: p.w, h: p.h, a: asAccent(p.a) }
  for (const s of p.sessions) demoLayout.nodes[s.id] = { nx: s.nx, ny: s.ny, a: asAccent(s.a) }
}

// SSOT 的初始化顺序（Review Focus 1）：脚本加载 → 星尘 IIFE（34 星 × [left, top, delay, duration]
// 各取一次 Math.random）→ init() → renderWorld()（每节点 [duration, delay] 各取一次）。
// 这里的 JSX 组合保证同一顺序：<Stars/> 先渲染（136 次取数），<World/> 后渲染（每节点 2 次）；
// 两侧都由 harness 注入同一 SEED 的 Math.random，消费序列一致则值一致（freeze 再把装饰值归一化）。
// VM 映射本身是纯的（不取随机数）。
export const WorldState = () => {
  const constellations = useMemo(
    () =>
      PROJECTS.map((p, i) => {
        const running = new Set(p.sessions.filter((s) => s.st === 'run').map((s) => s.id))
        const attention = new Set(p.sessions.filter((s) => s.st === 'attn').map((s) => s.id))
        return toConstellationVM(demoProject(p), i, {
          isRunning: (id) => running.has(id),
          attention,
          layout: demoLayout,
          total: PROJECTS.length, // 调用方必须传 total（评审确认的 toConstellationVM 签名扩充）
        })
      }),
    [],
  )
  return (
    <>
      {/* 顶栏占住 #l2 的文档流：SSOT 里 #world 从顶栏之下开始（.cv-top flex:none 在流内，
          expanded 档 #world 的盒子因此不同）。根隔离后顶栏像素不计入对账。 */}
      <CanvasTopBar />
      <Stars />
      <World constellations={constellations} level={2} />
    </>
  )
}

// ---------------- C18 星座头正向对账态（c18-consthead，R1 修订批 / CP5 议程⑮） ----------------

// 不动上面的 WorldState（同上注）：本组件与它同款组合（顶栏占流 + 星尘 + 世界，同一段 map、
// 同一消费顺序），差别只有一处——喂 starredProjectIds={'dui'}（sup-01 c18-consthead 设计侧的
// 首个星座 data-proj="dui" 带 data-starred，产品侧经 World 的 starred prop 驱动 data-starred /
// aria-pressed，星座头正向对账 = states.ts 的 c18-consthead 状态，批 8a 评审 P3-1 落地）。
export const ConstHeadState = () => {
  const constellations = useMemo(
    () =>
      PROJECTS.map((p, i) => {
        const running = new Set(p.sessions.filter((s) => s.st === 'run').map((s) => s.id))
        const attention = new Set(p.sessions.filter((s) => s.st === 'attn').map((s) => s.id))
        return toConstellationVM(demoProject(p), i, {
          isRunning: (id) => running.has(id),
          attention,
          layout: demoLayout,
          total: PROJECTS.length,
        })
      }),
    [],
  )
  return (
    <>
      <CanvasTopBar />
      <Stars />
      <World constellations={constellations} level={2} starredProjectIds={new Set([PROJECTS[0].id])} />
    </>
  )
}

// ---------------- SSOT L2 压力装置态（l2.stress，§7.5 任务 3.8）：世界 = makeStressWorld(kind) ----------------

// 不动上面的 WorldState：它是对账状态 l2.world 的载体，随机数消费顺序被单测钉死；共享文件只追加。
// 组合与 WorldState 相同（顶栏占流 + 星尘 + 世界），星座来自压力数据工厂（useMemo 固定引用）。
// 首帧测量（只存在于固定装置，不进产品）：起点 t0 不在渲染期取——固定装置页是懒加载的独立
// chunk，模块开始求值就是挂载流程的起点（DesignFixturePage 模块作用域的 T0，经 prop 传入），
// 渲染开销因此计入窗口；useLayoutEffect 里先强制一次布局（读 #world 的 offsetHeight）再记 t1，
// 把 t1 - t0 写到 window.__m3xStressFirstFrame——量的是「渲染 + 样式 + 布局」，不含页面加载。
// 开发态入口有 StrictMode：挂载效应跑两趟，结果只写一次（首次布局效应），第二趟直接跳过，
// 不把重挂开销算进首帧。全局声明用匿名收窄 casts，不污染 src/ 的全局类型。
export const StressState = ({ kind, t0 }: { kind: StressKind; t0: number }) => {
  const constellations = useMemo(() => makeStressWorld(kind), [kind])
  useLayoutEffect(() => {
    const w = window as unknown as { __m3xStressFirstFrame?: number }
    if (w.__m3xStressFirstFrame !== undefined) return
    void (document.querySelector('#world') as HTMLElement | null)?.offsetHeight // 强制一次布局：渲染 + 样式 + 布局都算进 t1
    w.__m3xStressFirstFrame = performance.now() - t0
  }, [t0])
  return (
    <>
      <CanvasTopBar />
      <Stars />
      <World constellations={constellations} level={2} />
    </>
  )
}

// ---------------- SSOT L2 FAB 菜单（l2.fab-menu，§7.5 任务 3.4） ----------------

// 固定装置不连真实数据（任务 5 补充说明裁定 7）：新建会话只改本组件自己的内存副本——
// useCanvasActions 的数据层依赖全部传假实现（不发任何网络请求）；落位/标题/settle 与产品
// 走同一 hook（SSOT L2294-2312 的产品化），删除确认对话框同样接在演示副本上。
export const FabMenuState = () => {
  const base = useFixtureConstellations()
  const [constellations, setConstellations] = useState(base)
  const layoutRef = useRef<CanvasLayout>({ nodes: {}, projects: {} })

  const canvas = useCanvasActions({
    constellations,
    route: { name: 'canvas' },
    projects: PROJECTS.map(demoProject),
    api: { deleteSession: async () => new Response('{}', { status: 200 }) },
    createSession: async () => ({ ok: true, sessionId: `demo-new-${layoutSeq++}` }),
    registerSession: ({ sessionId, summary, project }) => {
      setConstellations((prev) => prev.map((c) => {
        if (c.id !== project.projectId) return c
        // 落位读布局副本里刚写进的坐标（useCanvasActions 先 saveLayout 再 registerSession）；
        // SSOT L2300 是 push（追加在尾），与旧数据层的 upsert 前插互不相干——这里是演示副本。
        const pos = layoutRef.current.nodes[sessionId] ?? nextNodePlacement(c.sessions.length)
        const node: NodeVM = {
          id: sessionId,
          title: summary ?? '',
          provider: 'claude',
          icon: 'i-claude',
          st: 'idle',
          unread: 0,
          msgs: 0,
          accent: pos.a,
          nx: pos.nx,
          ny: pos.ny,
          summary: '',
        }
        return { ...c, sessions: [...c.sessions, node] }
      }))
    },
    onSessionDeleted: (sessionId) => {
      setConstellations((prev) => prev.map((c) => ({ ...c, sessions: c.sessions.filter((s) => s.id !== sessionId) })))
    },
    // 任务 7.5（统一反馈）：固定装置没有 FeedbackHost 常驻（ov.snackbar 状态自挂），演示新建
    // 会话的 notify 落到 no-op（SSOT L2312 的 snack 在固定装置里不呈现，与「不连真实数据」同口径）。
    notify: () => {},
    loadLayout: () => layoutRef.current,
    saveLayout: (next) => { layoutRef.current = next },
  })

  return (
    <>
      <CanvasTopBar />
      <Stars />
      <World
        constellations={constellations}
        level={2}
        onRenameRequest={canvas.onRenameRequest}
        onNodeMenuAction={canvas.onNodeMenuAction}
        onBubbleRequest={canvas.onBubbleRequest}
        onFabAction={canvas.onFabAction}
      />
      <ConfirmDialog
        id="dlgConfirm"
        open={canvas.confirmOpen}
        {...DELETE_CONFIRM_PROPS}
        onCancel={canvas.cancelDelete}
        onConfirm={() => void canvas.confirmDelete()}
      />
    </>
  )
}

// 演示副本的会话 id 序号（模块级内存计数，SSOT L2296 的 var newSeq=1 同款；仅固定装置用）。
let layoutSeq = 1

// ---------------- 设置 8 分区（ov.settings.*，第 7 期任务 2） ----------------

// SettingsDialog 的对账路径（demo 数据 = SSOT 字面量同值，逐字转录 SSOT L1567–1672；固定装置不发
// 网络请求）。产品入口由 App 挂真路径（旧 hooks），对账八状态各以 demo.section 开一节；theme 来自
// 固定装置 URL（设计侧 harness 先 setTheme 再 openSettings，主题卡的 .on 两侧同源）。data-demo
// 占位按钮的处置逐行登记见 SettingsDialog/panes 源注与车道报告。
export const SettingsState = ({ section, theme }: { section: SettingsSectionId; theme: M3xTheme }) => (
  <SettingsDialog open demo={{ section, theme }} onClose={() => {}} />
)

// ---------------- 补稿件 C24 四空态（任务 8，补充说明 §1.2/§1.3） ----------------

// sup-01 L1677-1757 的 composer 静态标记逐字移植（只存在于固定装置）：c24-chat / c24-transcript
// 的整画布比对里，设计侧 #pane-chat 的 composer（inputcard：textarea + 发送钮 + 斜杠/附件/Token/
// 模型/权限 chip）是「看得见」的内容，App 侧必须有一份同形 DOM 才能过四类判据。composer 的产品化
// 随第 5 期的 ChatComposer 进来，产品入口不渲染这一段。模型 chip 用 ModelMenuAnchor（menu-model
// 状态已对账过它的 DOM）；隐藏的菜单（schedMenu/slashMenu/permMenu）逐字保留——visibleOnly 的
// W1/W2 口径下它们不参与比对，但保留让固定装置与补稿件的 DOM 尽量一致。
export const C24DemoComposer = () => (
  <div className="composer" id="composer">
    <div className="comp-top" id="compTop">
      <div className="steer-slot" id="steerArea" />
      <div className="qcard" id="qcard">
        <svg className="ic s18" style={{ color: 'var(--on-surface-var)' }}><use href="#i-clock" /></svg>
        <span className="qc-t"><span className="qc-msg" id="qMsg">排队中 · 修复 Chat 流式 Markdown 抖动（续）</span></span>
        <button className="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg className="ic s16"><use href="#i-bolt" /></svg></button>
      </div>
      <div className="permcard" id="permPending" style={{ display: 'none' }}>
        <div className="perm-head">
          <span className="perm-ic"><svg className="ic"><use href="#i-shield-alert" /></svg></span>
          <span style={{ flex: 1, minWidth: 0 }}><span className="perm-t">Bash 命令请求权限</span><span className="perm-d">npm run bench -- --save <span className="rulechip">规则：Bash(npm run *)</span></span></span>
          <button className="perm-x" data-perm-toggle="" aria-expanded="false">查看工具输入<svg className="ic s16"><use href="#i-down" /></svg></button>
        </div>
        <div className="perm-input" id="permInput">{'{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}'}</div>
        <div className="perm-actions">
          <button className="btn btn-text" data-perm="deny">Deny</button>
          <button className="btn btn-outlined sm" data-perm="once">Allow once</button>
          <button className="btn btn-filled sm" data-perm="remember">Allow &amp; remember</button>
        </div>
      </div>
      <div className="att-row" id="attRow" style={{ display: 'none' }}>
        <span className="chip x">src/fixture/stream.json<button className="cx" aria-label="移除附件"><svg className="ic s14"><use href="#i-close" /></svg></button></span>
      </div>
    </div>
    <div className="inputcard">
      <textarea id="ta" name="chatInput" placeholder="继续这个会话…（空输入点发送 = 演示回合）" aria-label="消息输入" />
      <div className="comp-tools">
        <div className="splitbtn">
          <button className="sb-main" id="sendBtn" aria-label="发送（空输入触发演示回合）"><svg className="ic"><use href="#i-send" /></svg></button>
          <div className="anchor" style={{ display: 'flex' }}>
            <button className="sb-arrow" id="sbArrow" aria-expanded="false" aria-label="定时发送"><svg className="ic"><use href="#i-down" /></svg></button>
            <div className="menu up right" id="schedMenu" style={{ minWidth: '190px' }}>
              <div className="menu-label">定时发送</div>
              <button className="mi" data-sched="10 秒后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">10 秒后</span></button>
              <button className="mi" data-sched="30 秒后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">30 秒后</span></button>
              <button className="mi" data-sched="1 分钟后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">1 分钟后</span></button>
              <button className="mi" data-sched="自定义时间"><svg className="ic"><use href="#i-edit" /></svg><span className="mi-t">自定义时间…</span></button>
            </div>
          </div>
        </div>
        <div className="anchor">
          <button className="tchip" id="btnSlash" aria-expanded="false" aria-label="斜杠命令"><svg className="ic"><use href="#i-slash" /></svg><span className="nbadge">12</span></button>
          <div className="menu up" id="slashMenu">
            <div className="menu-label">斜杠命令 · 12</div>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/compact<span className="mi-sub">压缩上下文</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/model<span className="mi-sub">切换模型</span></span></button>
            <button className="mi" data-cost=""><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/cost<span className="mi-sub">本会话用量与费用</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/status<span className="mi-sub">连接与版本</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/help<span className="mi-sub">全部命令</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/init<span className="mi-sub">初始化项目记忆</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/review<span className="mi-sub">评审当前变更</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/memory<span className="mi-sub">项目记忆</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/mcp<span className="mi-sub">MCP 服务器</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/agents<span className="mi-sub">子智能体</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/hooks<span className="mi-sub">生命周期钩子</span></span></button>
            <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/pr-comments<span className="mi-sub">拉取 PR 评论</span></span></button>
          </div>
        </div>
        <button className="tchip" id="btnAttach" aria-label="添加附件"><svg className="ic"><use href="#i-clip" /></svg></button>
        <button className="tchip" id="tokenChip" title="已用量 12.4k · 点击打开 /cost"><svg className="ic"><use href="#i-token" /></svg><span>12.4k</span></button>
        <ModelMenuAnchor
          providerLabel="Claude"
          providerIcon="i-claude"
          models={[
            { id: 'sonnet-4-5', label: 'claude-sonnet-4-5' },
            { id: 'opus-4-1', label: 'claude-opus-4-1' },
            { id: 'haiku-4-5', label: 'claude-haiku-4-5' },
          ]}
          selectedModel="sonnet-4-5"
          efforts={[
            { id: 'medium', label: 'medium' },
            { id: 'high', label: 'high' },
          ]}
          selectedEffort="medium"
        />
        <div className="anchor">
          <button className="tchip" id="permChip" aria-expanded="false" title="权限模式（按 Provider 下发）"><svg className="ic s16"><use href="#i-shield" /></svg><span id="permChipTxt">default</span><svg className="ic s14"><use href="#i-down" /></svg></button>
          <div className="menu up right" id="permMenu">
            <div className="menu-label">权限模式 · Claude 5 项</div>
            <button className="mi sel" data-mode="default"><span className="mi-t">default<svg className="ic ck"><use href="#i-check" /></svg></span></button>
            <button className="mi" data-mode="acceptEdits"><span className="mi-t">acceptEdits<svg className="ic ck"><use href="#i-check" /></svg></span></button>
            <button className="mi" data-mode="plan"><span className="mi-t">plan<svg className="ic ck"><use href="#i-check" /></svg></span></button>
            <button className="mi" data-mode="bypassPermissions"><span className="mi-t">bypassPermissions<svg className="ic ck"><use href="#i-check" /></svg></span></button>
          </div>
        </div>
        <span className="gap" />
      </div>
    </div>
  </div>
)

// c24-chat / c24-transcript 的 #pane-chat 内容（补充说明 §1.2：转录区本身属于第 5 期，这里只放
// 两个空态组件本身；chat-scroll 容器与 composer 是设计侧「看得见」的对账载体）。两个空态块按
// sup-01 的 DOM 顺序并存，显示哪一块由 #canvas[data-sup] 的切片规则决定（c24-chat →
// sup-empty-chat；c24-transcript → sup-empty-transcript）。
// 任务 5.9 的「fixture 换真实组件」（子计划 Files：states.ts 的 c24-chat/c24-transcript 条目）：
// composer 段由 sup-01 静态移植（C24DemoComposer）换成真实 Composer（ChatDemoComposer，任务 5.7
// 起的同一换法——c02-picker 先例，chatComposer.test ① 已对两者 DOM 逐字同构）；sup-01 源文件
// 与切片 CSS 不动，归一集（DEV-012 文案 / #l0 origin / .comp-tools 基线）经 states.ts 的
// interact 复核后维持（复核结论见 lane5-report-batch6.md）。
export const C24EmptyChatPane = ({ onBackToCanvas }: { onBackToCanvas?: () => void }) => (
  <>
    <div className="chat-scroll" id="chatScroll">
      <EmptySessionMissing onBackToCanvas={onBackToCanvas} />
      <EmptyTranscript />
    </div>
    <ChatDemoComposer />
  </>
)

// ---------------- SSOT L1181–1253 的转录演示（l0.chat* / c02-picker，§7.5 任务 5.2） ----------------

// 不动上面的 C24EmptyChatPane / ModelMenuState（共享文件只追加）：本状态经导航引擎走到
// 「openNode(…, instant) 之后」的稳定态，ImmersiveLayer 的 #pane-chat（.on 由导航引擎驱动）里挂
// 真实 ChatPane。数据 = chatDemo（与 SSOT 演示转录逐字对应，经真实渲染路径出 SSOT 的 DOM，
// 不等的残留登记 interact 归一）；composer 插槽任务 5.7 起挂真实 Composer（ChatDemoComposer，
// 子计划任务 7 Modify：sup-01 的静态移植占位换真身——c02-picker 的 App 侧同换，DOM 与
// C24DemoComposer 逐字同构，chatComposer.test ①已对账）。c02-picker（empty）渲染 C02 选择器
// 入口 + 空转录——data-sup 由固定装置页按 URL 声明的状态名 override（c24-chat 同款，PROP-007
// 机制），#transcript 由 s22-sup.css 的状态规则隐藏（两侧同机制）。
export const ChatState = ({ empty }: { empty?: boolean }) => (
  <ChatPane
    messages={empty ? [] : CHAT_DEMO_MESSAGES}
    hasMore={!empty}
    composer={<ChatDemoComposer />}
  />
)

// ---------------- 任务 4（§7.5 5.4）：权限卡与 C10 两面板（l0.chat.perm / c10-*） ----------------

// l0.chat.perm：comp-top 呈现 #permPending——SSOT designSetup「openNode(…); showPerm();」
// （showPerm = L2505：display:block + pop class）之后的稳定态。App 侧无 interact（子计划 Step 5
// 片段原文），permcard 由 PermCard 组件（src/m3x/chat/perm/PermCard.tsx，props: visible + pop）
// 直接挂出；演示内容逐字取自 SSOT L1263–1273 的静态标记。comp-top 其余孩子（空 steer-slot、
// 无 .show 的 qcard、隐藏 attRow）照 C24DemoComposer 同款逐字保留——W1 骨架对 .comp-top 全子树
// （含隐藏元素与内联样式）逐元素比对；inputcard 不在比对根（root = '.comp-top'）内，省略。
const PERM_DEMO = {
  title: 'Bash 命令请求权限',
  description: 'npm run bench -- --save',
  rule: '规则：Bash(npm run *)',
  input: '{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}',
} as const

const PermDemoComposer = () => (
  <div className="composer" id="composer">
    <div className="comp-top" id="compTop">
      <div className="steer-slot" id="steerArea" />
      <div className="qcard" id="qcard">
        <svg className="ic s18" style={{ color: 'var(--on-surface-var)' }}><use href="#i-clock" /></svg>
        <span className="qc-t"><span className="qc-msg" id="qMsg">排队中 · 修复 Chat 流式 Markdown 抖动（续）</span></span>
        <button className="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg className="ic s16"><use href="#i-bolt" /></svg></button>
      </div>
      <PermCard {...PERM_DEMO} visible pop onDecide={(decision) => console.info('[fixture] perm decision:', decision)} />
      <div className="att-row" id="attRow" style={{ display: 'none' }}>
        <span className="chip x">src/fixture/stream.json<button className="cx" aria-label="移除附件"><svg className="ic s14"><use href="#i-close" /></svg></button></span>
      </div>
    </div>
  </div>
)

export const ChatPermState = () => (
  <ChatPane messages={CHAT_DEMO_MESSAGES} hasMore composer={<PermDemoComposer />} />
)

// c10-question / c10-elicitation（补稿 CP2 批准）：qpanel 两面板顶替 composer 的位置
// （s22-sup 的 data-sup 规则：面板 display:block、composer display:none）。两个 .sup 常挂、
// 由状态规则决定谁可见（sup-01 静态标记同款——面板本体在 #pane-chat 里、composer 之前，
// 演示转录照常可见）；data-sup 由固定装置页按 URL 声明的状态名 override（c02-picker 同款）。
// 面板演示数据逐字取自 sup-01 L1636–1681：第一题选项 1 预选（qp-opt.sel）、elicitation 常显
// 演示错误行；第二题（补稿静态不可见）给占位内容供逐题推进语义。
const QUESTION_DEMO_OPTIONS = [
  { label: '浏览器录屏逐帧对比', description: '最直观 · 需要手动录 2 分钟' },
  { label: 'Performance 面板采样', description: '量化帧间隔 · 可以自动化' },
  { label: '两种都做' },
] as const

const ELICITATION_DEMO_FIELDS = [
  { key: 'org', label: '组织', kind: 'text', initial: 'devanywhere' },
  { key: 'repo', label: '仓库', kind: 'text', initial: 'devanywhere-ui' },
  { key: 'scope', label: '访问范围', kind: 'choice', choices: ['只读', '读写'], initial: 0 },
  { key: 'issueWrite', label: '同时启用 issue 写入', kind: 'boolean', initial: false, ariaLabel: 'issue 写入' },
] as const

// panel prop 不需要：两个 .sup 常挂，可见性由 data-sup 的切片规则决定（sup-01 同机制）。
export const ChatPanelState = () => (
  <ChatPane
    messages={CHAT_DEMO_MESSAGES}
    hasMore
    composer={
      <>
        <QuestionPanel
          questions={[
            { question: '验证抖动修复，你想用哪种方式？', options: [...QUESTION_DEMO_OPTIONS] },
            { question: '结果怎么归档？', options: [{ label: '写入周报' }, { label: '只留在会话里' }] },
          ]}
          initialSelections={{ 0: ['浏览器录屏逐帧对比'] }}
          onDecide={(decision) => console.info('[fixture] question decision:', decision)}
        />
        <ElicitationPanel
          title="github-mcp 请求输入"
          tag="MCP"
          message="连接仓库前，需要你确认组织与访问范围。"
          fields={[...ELICITATION_DEMO_FIELDS]}
          error="组织名只能包含字母、数字与连字符"
          hint="由 MCP 服务器发起 · 令牌不会显示在页面里"
          onDecide={(decision) => console.info('[fixture] elicitation decision:', decision)}
        />
        <C24DemoComposer />
      </>
    }
  />
)

// ---------------- 批 10b：C05 子代理面板 + C06 推理行（c05-subagent(-open) / c06-reasoning(-streaming)） ----------------

// 转录内补稿（批准草案 C05/C06 段，sup-01 迁入段同机制）：Sup 组件常挂在真实 .chat-inner
// #transcript 里（设计侧迁入段同位——切片规则只按 #canvas[data-sup] 放出状态本体，
// 与 DOM 位置无关，但同位让 W2 的继承样式两侧同链）。不动 ChatPanelState / ChatState（共享文件
// 只追加）：本态不走 ChatPane——七个转录状态（c05-/c06-/c07-/c08-/c09-，批 10c 追加四个组件）
// 里设计侧的默认转录由 #transcriptDefault 隐藏规则整层收起（sup-01 迁入段注释），比对根 =
// #transcript 只剩状态本体，App 侧同理：#transcriptDefault 空占位（同一规则收起，隐藏后两侧
// 可见集都是「状态本体」），不重演 chatDemo 转录。批 10c 追加的四个 .sup 在 c05-/c06- 态由
// [data-sup] .sup 规则隐藏，visibleOnly 跳过隐藏子树——对 c05-/c06- 既有对账零影响
// （受影响状态全枚举见 lane5-report-batch10c.md「集成措施」节）。
// composer 挂 C24DemoComposer 保持 L0 语境（比对根外，c10 同款）。
export const ChatSupplementsState = () => (
  <>
    <div className="chat-scroll" id="chatScroll">
      <div className="chat-inner" id="transcript">
        {/* 默认后台转录占位（sup-01 集成措施同名的隐藏载体；转录态被切片规则整层收起，
            visibleOnly 对账两侧都跳过它）。 */}
        <div className="tx-default" id="transcriptDefault" />
        <SubagentSup />
        <ReasoningSup />
        {/* 批 10c：C07 记忆引用 + C08 压缩行 + C09 任务通知（sup-01 迁入段同位，同上隐藏机制）。 */}
        <MemoryCitationsSup />
        <CompactionSup />
        <TaskNotificationSup />
      </div>
    </div>
    <C24DemoComposer />
  </>
)

// ---------------- 补稿件 sup-02 C30 会话重命名（c30-rename，CP4 批准 2026-11-30） ----------------

// sup-02 L544-555 的 #dlgRename 开态直出（组件本体 = RenameDialog.tsx，对账过 DOM 逐属性）。
// 预填值取 CP4 确认的那份演示标题（= 演示节点 dui-1 的 article title 口径：title（项目名），
// 与 demo-data.json PROJECTS[0] 同值）；保存/取消不接数据层（固定装置不连真实数据，裁定 7，
// 对账是静态比、动作不点），真实保存链在产品入口 useCanvasActions.confirmRename。
export const RenameState = () => (
  <RenameDialog
    open
    title="修复 Chat 流式 Markdown 抖动（devanywhere-ui）"
  />
)
// ---------------- 批 10c：C11 定时发送列表（c11-scheduled(-with-qcard)） ----------------

// composer 上方补稿（批准草案 C11 段，sup-01 迁入段同机制）：ScheduledListSup 的两个 .sched-list
// 与 sup 化 #qcard 常挂在真实 .comp-top 里，孩子序照 sup-01 迁入段逐位（steer-slot → sup-c11-only →
// sup-c11-with-q → qcard → permcard → attRow——QueueDemoComposer/PermDemoComposer 的
// 「隐藏孩子进比对根必须逐字在场」先例；本态 visibleOnly 下隐藏孩子跳过，保留只为两侧 DOM 同构）。
// 与转录态不同：C11 保留默认转录作上下文（批准草案注释），不走 ChatSupplementsState 的空壳——
// 走真实 ChatPane + chatDemo（l0.chat.queue 同款；比对根是 .comp-top，转录两侧同为语境背景不入根）。
// inputcard 只留 splitbtn 段（QueueDemoComposer 同款：inputcard 不在比对根内）。
export const ChatScheduledState = () => (
  <ChatPane messages={CHAT_DEMO_MESSAGES} hasMore composer={<ScheduledDemoComposer />} />
)

const ScheduledDemoComposer = () => (
  <div className="composer" id="composer">
    <div className="comp-top" id="compTop">
      <div className="steer-slot" id="steerArea" />
      <ScheduledListSup />
      <PermCard
        visible={false}
        title="Bash 命令请求权限"
        description="npm run bench -- --save"
        rule="规则：Bash(npm run *)"
        input='{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}'
      />
      <AttachRow attachments={[...QUEUE_DEMO_ATTACHMENTS]} onRemove={() => {}} />
    </div>
    <div className="inputcard">
      <div className="comp-tools">
        <div className="splitbtn">
          <button className="sb-main" id="sendBtn" aria-label="发送（空输入触发演示回合）"><svg className="ic"><use href="#i-send" /></svg></button>
          <div className="anchor" style={{ display: 'flex' }}>
            <button className="sb-arrow" id="sbArrow" aria-expanded="false" aria-label="定时发送"><svg className="ic"><use href="#i-down" /></svg></button>
          </div>
        </div>
      </div>
    </div>
  </div>
)

// ---------------- 批 10d：C12 附件与媒体 + C13 Markdown 扩展 + C14 文件提及与输入历史 + C16 加载更早（c12-/c13-/c14-/c16-） ----------------

// 补稿四族的统一演示载体（ChatSupplementsState/ChatScheduledState 先例：共享文件只追加）。
// 十一个状态（c12-transcript-media / c12-composer-attachments / c12-lightbox / c13-md-{mermaid,katex,table} /
// c14-{file-mention,input-history} / c16-{scroll-bottom,load-all,load-all-done}）共用同一壳：
// chat-scroll 里先挂 C16 双 sticky 浮层（#transcript 之前，迁入段同位）、#transcript 里
// transcriptDefault 空占位（隐藏载体，c12 媒体/c13 三态/c16 三态由切片规则整层收起——可见侧只剩
// 状态本体）+ 转录补稿四件同挂；composer 照 sup-01 迁入段孩子序（浮钮 → comp-top（steer-slot +
// 待发附件托盘）→ .c14-input-anchor（两弹层 + inputcard(#ta + 镜面 + 徽标 + comp-tools)）——
// c14-input-anchor 是 sup-01 集成措施容器（包裹既有 inputcard，position:relative;width:100%，
// 全部既有状态零几何影响）；inputcard/comp-tools 照 sup-01 L2494-2555 属性逐字（placeholder 无
// 演示后缀——c16 三态与 c12-lightbox 的比对根含可见 #ta，W3 像素以 sup-01 为准）。
// 转录语境说明：c12-composer-attachments 与 c14 两态在批准草案里保留默认转录作上下文（不在
// #transcriptDefault 隐藏规则内），但它们的比对根是 .comp-top / #composer（states.ts 批 10d 段
// 注释）——转录两侧同为根外语境不入比对，App 侧空占位即可（c11 同款论证）。
// c12-lightbox 的灯箱本体是 #canvas 层元素，由 DesignFixturePage 在壳外单独挂 ImageLightboxSup
// （ModelLibrarySup/CommandResultSup 同款），不进本组件。
export const ChatBatch10dState = () => (
  <>
    <div className="chat-scroll" id="chatScroll">
      <LoadAllOverlaySup />
      <div className="chat-inner" id="transcript">
        <div className="tx-default" id="transcriptDefault" />
        <TranscriptMediaSup />
        <MarkdownExtensionSup />
        <LoadAllTranscriptSup />
      </div>
    </div>
    <Batch10dDemoComposer />
  </>
)

// 批 10d 四族共用的演示 composer（C24DemoComposer/ScheduledDemoComposer 先例）：
// comp-tools 照 sup-01 迁入段 L2496-2554 属性逐字——textarea placeholder / sendBtn aria /
// tokenChip、modelChip、permChip title 五处照 sup-01 原文（评审跟进 P2-1 修正：placeholder
// 按 sup-01 L3195 原文写，自带演示后缀「（空输入点发送 = 演示回合）」；初版误写批准草案的
// 无后缀形态。placeholder 不进 W1/W2 判据，唯 W3 可见——对齐 sup-01 后，比对根含 #ta 的
// 状态（c14 ×2 / c16 ×3 / c12-lightbox）该区域像素差归零）；aria/title 为不可见属性，一并照
// sup-01 使两侧 DOM 同构。四个弹出菜单（sched/slash/model/perm）是 .menu（默认 display:none），
// visibleOnly 跳过，保留为与 sup-01 同构的静息 DOM。
const Batch10dDemoComposer = () => (
  <div className="composer" id="composer">
    <ScrollBottomSup />
    <div className="comp-top" id="compTop">
      <div className="steer-slot" id="steerArea" />
      <ComposerAttachmentsSup />
    </div>
    <div className="c14-input-anchor">
      <MentionMenuSup />
      <HistoryMenuSup />
      <div className="inputcard">
        <textarea id="ta" name="chatInput" placeholder="继续这个会话…（空输入点发送 = 演示回合）" aria-label="消息输入" />
        <MentionMirrorSup />
        <HistoryBadgeSup />
        <div className="comp-tools">
          <div className="splitbtn">
            <button className="sb-main" id="sendBtn" aria-label="发送"><svg className="ic"><use href="#i-send" /></svg></button>
            <div className="anchor" style={{ display: 'flex' }}>
              <button className="sb-arrow" id="sbArrow" aria-expanded="false" aria-label="定时发送"><svg className="ic"><use href="#i-down" /></svg></button>
              <div className="menu up right" id="schedMenu" style={{ minWidth: '190px' }}>
                <div className="menu-label">定时发送</div>
                <button className="mi" data-sched="10 秒后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">10 秒后</span></button>
                <button className="mi" data-sched="30 秒后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">30 秒后</span></button>
                <button className="mi" data-sched="1 分钟后发送"><svg className="ic"><use href="#i-clock" /></svg><span className="mi-t">1 分钟后</span></button>
                <button className="mi" data-sched="自定义时间"><svg className="ic"><use href="#i-edit" /></svg><span className="mi-t">自定义时间…</span></button>
              </div>
            </div>
          </div>
          <div className="anchor">
            <button className="tchip" id="btnSlash" aria-expanded="false" aria-label="斜杠命令"><svg className="ic"><use href="#i-slash" /></svg><span className="nbadge">12</span></button>
            <div className="menu up" id="slashMenu">
              <div className="menu-label">斜杠命令 · 12</div>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/compact<span className="mi-sub">压缩上下文</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/model<span className="mi-sub">切换模型</span></span></button>
              <button className="mi" data-cost=""><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/cost<span className="mi-sub">本会话用量与费用</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/status<span className="mi-sub">连接与版本</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/help<span className="mi-sub">全部命令</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/init<span className="mi-sub">初始化项目记忆</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/review<span className="mi-sub">评审当前变更</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/memory<span className="mi-sub">项目记忆</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/mcp<span className="mi-sub">MCP 服务器</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/agents<span className="mi-sub">子智能体</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/hooks<span className="mi-sub">生命周期钩子</span></span></button>
              <button className="mi"><svg className="ic"><use href="#i-slash" /></svg><span className="mi-t">/pr-comments<span className="mi-sub">拉取 PR 评论</span></span></button>
            </div>
          </div>
          <button className="tchip" id="btnAttach" aria-label="添加附件"><svg className="ic"><use href="#i-clip" /></svg></button>
          <button className="tchip" id="tokenChip" title="已用量 12.4k"><svg className="ic"><use href="#i-token" /></svg><span>12.4k</span></button>
          <ModelMenuAnchor
            providerLabel="Claude"
            providerIcon="i-claude"
            models={[
              { id: 'sonnet-4-5', label: 'claude-sonnet-4-5' },
              { id: 'opus-4-1', label: 'claude-opus-4-1' },
              { id: 'haiku-4-5', label: 'claude-haiku-4-5' },
            ]}
            selectedModel="sonnet-4-5"
            efforts={[
              { id: 'medium', label: 'medium' },
              { id: 'high', label: 'high' },
            ]}
            selectedEffort="medium"
          />
          <div className="anchor">
            <button className="tchip" id="permChip" aria-expanded="false" title="权限模式"><svg className="ic s16"><use href="#i-shield" /></svg><span id="permChipTxt">default</span><svg className="ic s14"><use href="#i-down" /></svg></button>
            <div className="menu up right" id="permMenu">
              <div className="menu-label">权限模式 · Claude 5 项</div>
              <button className="mi sel" data-mode="default"><span className="mi-t">default<svg className="ic ck"><use href="#i-check" /></svg></span></button>
              <button className="mi" data-mode="acceptEdits"><span className="mi-t">acceptEdits<svg className="ic ck"><use href="#i-check" /></svg></span></button>
              <button className="mi" data-mode="plan"><span className="mi-t">plan<svg className="ic ck"><use href="#i-check" /></svg></span></button>
              <button className="mi" data-mode="bypassPermissions"><span className="mi-t">bypassPermissions<svg className="ic ck"><use href="#i-check" /></svg></span></button>
            </div>
          </div>
          <span className="gap" />
        </div>
      </div>
    </div>
  </div>
)

// ---------------- 任务 5（§7.5 5.5）：排队/转向/附件/定时（l0.chat.queue/steer/attach/menu-sched） ----------------

// 四态共用的演示 composer（PermDemoComposer 先例：共享文件只追加，不动 C24DemoComposer）：
// comp-top 孩子顺序照 SSOT comp-top L1260–1277 逐字（steerArea → qcard → permcard → attRow）——
// l0.chat.queue/steer/attach 的比对根是 .comp-top，隐藏孩子（无 .show 的 qcard、display:none 的
// permcard/attRow）进 W1 骨架必须逐字在场。qcard/attRow 由新组件挂（QueueCard / AttachRow 静息态）；
// steerArea 的转向卡由本地 state 经 QueueCard 的 onSteer 回调渲染（SSOT L2540 handler 的 App 侧
// 等价：无定时器——设计侧 handler 的 1.5s/3.4s 定时器被 harness freeze 清掉，两侧停在注入瞬间的
// '发送中…' 稳定态）。inputcard 的 splitbtn 段照 SSOT L1283–1293 逐字（menu-sched 的比对根
// .anchor:has(#sbArrow) 需要它；.anchor 的计算样式在 compact 档依赖 .composer/.comp-tools 祖先
// 规则——ModelMenuState 同款注释）；菜单项由 SCHEDULE_CHOICES 数据渲染（data-sched 四档语义）。
const QUEUE_DEMO_MESSAGE = '排队中 · 修复 Chat 流式 Markdown 抖动（续）'
const QUEUE_DEMO_ATTACHMENTS = ['src/fixture/stream.json'] as const

const QueueDemoComposer = () => {
  const [steerText, setSteerText] = useState<string | null>(null)
  return (
    <div className="composer" id="composer">
      <div className="comp-top" id="compTop">
        <div className="steer-slot" id="steerArea">{steerText !== null && <SteerCard text={steerText} />}</div>
        <QueueCard message={QUEUE_DEMO_MESSAGE} onSteer={() => setSteerText('发送中…')} />
        <PermCard
          visible={false}
          title="Bash 命令请求权限"
          description="npm run bench -- --save"
          rule="规则：Bash(npm run *)"
          input='{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}'
        />
        <AttachRow attachments={[...QUEUE_DEMO_ATTACHMENTS]} onRemove={() => {}} />
      </div>
      <div className="inputcard">
        <div className="comp-tools">
          <div className="splitbtn">
            <button className="sb-main" id="sendBtn" aria-label="发送（空输入触发演示回合）"><svg className="ic"><use href="#i-send" /></svg></button>
            <div className="anchor" style={{ display: 'flex' }}>
              <button className="sb-arrow" id="sbArrow" aria-expanded="false" aria-label="定时发送"><svg className="ic"><use href="#i-down" /></svg></button>
              <div className="menu up right" id="schedMenu" style={{ minWidth: '190px' }}>
                <div className="menu-label">定时发送</div>
                {SCHEDULE_CHOICES.map(({ sched, label, icon }) => (
                  <button key={sched} className="mi" data-sched={sched}><svg className="ic"><use href={`#${icon}`} /></svg><span className="mi-t">{label}</span></button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const ChatQueueState = () => (
  <ChatPane messages={CHAT_DEMO_MESSAGES} hasMore composer={<QueueDemoComposer />} />
)

// ---------------- 任务 6（§7.5 5.6）：思考指示器（l0.chat.thinking） ----------------

// 对账态 = indStart 之后的「钉帧演示态」：Indicator running（.show）、morph 关（钉在 morphMount
// 的静态菱形——rAF 循环不可被 getAnimations 定格，parity 与 thinking-frames 两侧同串地把 path
// 钉在同一相位，见 thinking-frames.spec.ts）、受控 seconds=0（不开表）。shimmer 是 CSS 无限动画，
// 由两侧的 freeze / freezeAt 定格同一 currentTime。DOM 位置照 SSOT L1255–1258：#pane-chat 里
// chat-scroll 之后、composer 之前（composer 插槽里先 Indicator 再 C24DemoComposer）。
export const ChatThinkingState = () => (
  <ChatPane
    messages={CHAT_DEMO_MESSAGES}
    hasMore
    composer={
      <>
        <Indicator running label="正在思考…" seconds={0} morph={false} onStop={() => {}} />
        <C24DemoComposer />
      </>
    }
  />
)

// ---------------- 任务 5.7（§7.5 5.7）：真实 Composer 的演示态（ChatState / ModelMenuState 载体） ----------------

// 演示 props 全走 Composer 的缺省词表（SSOT 静态标记逐字——chatComposer.test ① 已与 L1259–1340
// 手抄对账）；comp-top 插槽由任务 5.4/5.5 的真实组件挂（PermDemoComposer/QueueDemoComposer 同款
// 数据：PERM_DEMO / QUEUE_DEMO_MESSAGE / QUEUE_DEMO_ATTACHMENTS——真实渲染路径，组件产出 SSOT DOM）。
// 无任何演示专用样式；菜单开合是组件内的 .menu.open 约定（parity interact 两侧同段直接加 .open）。
export const ChatDemoComposer = () => (
  <Composer
    compTop={
      <>
        <div className="steer-slot" id="steerArea" />
        <QueueCard message={QUEUE_DEMO_MESSAGE} />
        <PermCard {...PERM_DEMO} />
        <AttachRow attachments={[...QUEUE_DEMO_ATTACHMENTS]} onRemove={() => {}} />
      </>
    }
  />
)

// ---------------- 任务 5.9（§7.5 5.9）：压力转录装置（l0.chat-stress，固定装置专用） ----------------

// 三档（msgs500 / longWords / bigDiff）共用一个固定装置组件，数据来自 makeStressTranscript
// （确定性工厂：同一 kind 逐字节一致）；composer 槽不挂（冒烟判据只量 #chatScroll 的转录区），
// ChatPane 缺省的空 composer 条保住 #pane-chat 的结构。不入 parity/geometry 登记——子计划
// Step 1 的判据是「渲染冒烟 + 滚动到底/回顶各一次不抛错」（chatStress.test.tsx 钉）。
export const ChatStressTranscriptState = ({ kind }: { kind: StressTranscriptKind }) => (
  <ChatPane messages={makeStressTranscript(kind)} hasMore />
)

// ---------------- SSOT L2592-2653 Terminal v2（第 6 期任务 1：l0.term 四状态） ----------------

// 与 WorldState 同源的演示星座（fixtureConstellations）；层级/trail/pane 的 .on 由 DesignFixturePage
// 的导航引擎走出（openTool('term', 第一个项目)，l0.* 同款纪律），本组件只按变体声明演示态并经
// ToolPanes/PanePortal 挂进 #pane-term。reopen 定格 offset=0、不启 rAF——parity 的 interact 在两侧
// 执行同一段（offset=0、文案「重新打开 zsh（8s）」），App 侧同值为 no-op（states.ts 注释同源）。
export const TerminalState = ({ variant }: { variant?: 'search' | 'reopen' | 'empty' }) => {
  const projects = useFixtureConstellations()
  const demo: DemoTerminal = variant === 'empty' ? { empty: true }
    : variant === 'reopen' ? { reopen: { name: 'zsh', offset: 0, secs: 8 } }
      : variant === 'search' ? { searchOpen: true }
        : {}
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'terminal' }}
      pane="term"
      projects={projects}
      demoTerminal={demo}
    />
  )
}

// ---------------- C01 补稿（第 6 期任务 2：c01-cli 状态） ----------------

// CLI 会话面（sup-01 L1767-1781）：c01-cli 状态的 #pane-cli 内容。data-sup 属性由固定装置页的
// useSupState override（URL 声明状态名，c24-chat 同款）设置、#pane-cli.on 由 nav.setPane('cli')
// 写出（DesignFixturePage 的驱动分支），本组件只把演示表面经 PanePortal 挂进容器。
// 演示模式渲染 sup-01 L1773-1781 的字面量（.cli-name 的「claude · 修复 Chat 流式 Markdown 抖动」
// 与固定装置演示星座的首会话同名同源）。
export const CliState = () => (
  <PanePortal paneId="pane-cli">
    <CliSurface demo={{}} />
  </PanePortal>
)

// ---------------- SSOT L1349-1393 Files 与编辑器（第 6 期任务 3：l0.files 状态） ----------------

// 与 TerminalState 同款：演示星座（fixtureConstellations）的第一个项目走 ToolPanes 的 files 路由，
// 层级/trail/pane 的 .on 由 DesignFixturePage 的导航引擎走出（openTool('files', 第一个项目)，
// l0.* 同款纪律）。演示模式渲染 SSOT L1350-1393 的同一棵树字面量（.fbar「devanywhere-ui」、
// StreamingMarkdown.tsx 行 .sel、编辑器隐藏），不发网络请求；交互路径由 filesPane.test 钉住。
// C19（8b-1）：sup 变体把演示面切到 sup-01 C19 整合段的三状态字面量（工具行 / 搜索行 / 右键
// 菜单 + .ft-name/.ft-meta 包裹），data-sup 由固定装置页的 useSupState override 设置——与
// l0.files 的 SSOT 字面量（无 C19 增量）分开走。
export const FilesState = ({ sup }: { sup?: FilesSupVariant }) => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'files' }}
      pane="files"
      projects={projects}
      demoFiles={sup ? { sup } : {}}
    />
  )
}

// ---------------- SSOT L1398-1467 Git 四视图（第 6 期任务 4：l0.git 五状态） ----------------

// 演示数据常量 DEMO_GIT（SSOT L1430-1456 字面量，与 GitSurface 的 DemoGit 同构）在
// fixture/demoGit.ts——states.tsx 按 fast-refresh 口径只导组件（fixture/stress.ts 先例），
// GitState 与 gitPane.test 从那里取同一份常量做逐字段比对。
export const GitState = ({ variant }: { variant?: 'history' | 'branches' | 'worktrees' }) => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'git' }}
      pane="git"
      projects={projects}
      demoGit={{ ...DEMO_GIT, view: variant ?? 'changes' }}
    />
  )
}

// ---------------- C20 Git 确认弹窗两态（工具面 8b-2；sup-01 L3835-3864 逐字） ----------------

// C20（8b-2 → 整合批首步登记 2026-12-07）：c20-git-confirm / c20-git-newbranch 的 App 侧载体。
// 与 GitState 同款：branches 视图经 ToolPanes/PanePortal 挂进 #pane-git（动作来源上下文，设计侧
// 由放出规则切换，App 侧直接以 variant 走出同态）；data-sup 由 DesignFixturePage 的 useSupState
// override 按 URL 状态名如实写，弹窗层的显隐与两壳切换由切片放出规则承担（两侧同机制，CSS 一字
// 不改，快照 DOM 无 data-closed）。弹窗 DOM = sup-01 逐字（含 #dlgConfirm 外壳同位复用的底版 +
// Git 变体两块——底版由整合规则藏起、对账根取 .sup-c20-git 本体；C20 施工迁移前无真组件，
// 10a 补稿先例：组件先行只进固定装置，产品通道随施工批换真组件）。
export const GitConfirmC20State = () => (
  <>
    <GitState variant="branches" />
    <div className="dialog-layer" id="dlgConfirm">
      <div className="dlg-scrim" data-dlg-close=""></div>
      <div className="dlg" role="alertdialog" aria-modal="true" aria-label="删除确认">
        <h3 id="confirmTitle">永久删除此会话节点？</h3>
        <div className="dlg-body">会话及其历史将从画布移除，此操作不可撤销。</div>
        <div className="dlg-actions"><button className="btn btn-text" data-dlg-close="">取消</button><button className="btn btn-err" id="confirmDelete">永久删除</button></div>
      </div>
      <div className="dlg sup sup-c20-git" role="alertdialog" aria-modal="true" aria-label="删除分支">
        <h3 id="confirmTitle">删除分支</h3>
        <div className="dlg-body">删除分支「feat/terminal-v2」？普通删除仅在分支已完全合并时才会成功。此操作无法撤销。</div>
        <div className="dlg-actions"><button className="btn btn-text" data-dlg-close="">取消</button><button className="btn btn-err" id="confirmDelete"><svg className="ic s16"><use href="#i-delete"></use></svg>删除</button></div>
      </div>
    </div>
  </>
)

export const GitNewBranchC20State = () => (
  <>
    <GitState variant="branches" />
    <div className="dialog-layer" id="dlgNewBranch">
      <div className="dlg-scrim" data-dlg-close=""></div>
      <div className="dlg" role="dialog" aria-modal="true" aria-label="创建新分支">
        <h3>创建新分支</h3>
        <div className="dlg-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
          <label className="t-label-s" style={{ color: 'var(--on-surface-var)' }} htmlFor="nbName">分支名称</label>
          <input className="tfield" id="nbName" defaultValue="" placeholder="feature/new-feature" aria-label="分支名称" />
          <div style={{ fontSize: '12px', color: 'var(--on-surface-var)' }}>这将从当前分支（feat/terminal-v2）创建一个新分支 · Enter 创建 · Esc 取消</div>
        </div>
        <div className="dlg-actions"><button className="btn btn-text" data-dlg-close="">取消</button><button className="btn btn-filled" id="nbCreate" disabled><svg className="ic s16"><use href="#i-add"></use></svg>创建分支</button></div>
      </div>
    </div>
  </>
)

// ---------------- SSOT L1472-1497 GitHub 看板（第 6 期任务 5：l0.board / l0.board.loading / ov.issue） ----------------

// 与 FilesState/GitState 同款：演示星座的第一个项目走 ToolPanes 的 board 路由，层级/trail/pane 的
// .on 由 DesignFixturePage 的导航引擎走出（openTool('board', 第一个项目)，l0.* 同款纪律）。演示
// 数据 = BoardSurface 内置的 DEMO_BOARD 字面量（SSOT L2690-2691），不发网络请求；l0.board.loading
// 的 loadbar 直出态由 parity 的两侧同段 interact 呈现（states.ts 注释同源）。
// 集成并轨事实（收口批 CP5 议程⑨，2026-12-05 落地）：ov.issue 归 p7 的 overlays/IssueDialog.tsx +
// IssueState 装置（上方）；产品 #dlgIssue 由 BoardSurface 的 BoardShell 经 createPortal 挂 #canvas
// 渲染 overlays 版。BoardState 只服务 l0.board / l0.board.loading，无 props（issueOpen 装置通道随
// tools/board/IssueDialog.tsx 的并轨删除一并退役）。
export const BoardState = () => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'board' }}
      pane="board"
      projects={projects}
      demoBoard={{}}
    />
  )
}

// ---------------- SSOT L1502-1523 Project Stats（第 6 期任务 6：l0.stats，DEC-10） ----------------

// 与 FilesState/BoardState 同款：演示星座的第一个项目走 ToolPanes 的 stats 路由，层级/trail/pane
// 的 .on 由 DesignFixturePage 的导航引擎走出（openTool('stats', 第一个项目)，l0.* 同款纪律）。演示
// 模式渲染 SSOT 示意值字面量（DEC-10 mock 策略：对账不发网络请求——真实取数走 rpc /stats，只存在
// 于产品模式，由 statsPane.test 钉住）。
export const StatsState = () => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'stats' }}
      pane="stats"
      projects={projects}
      demoStats={{}}
    />
  )
}

// ---------------- 工具面压力档（第 6 期任务 7：l0.stress-git / l0.stress-files） ----------------

// 与 GitState/FilesState 同款：演示星座的第一个项目走 ToolPanes 的 git/files 路由，层级/trail/
// pane 的 .on 由 DesignFixturePage 的导航引擎走出（openTool('git'|'files', 第一个项目)，l0.* 同款
// 纪律）。演示数据 = fixture/stress.ts 的工具面工厂（makeStressGit / makeStressFiles，固定装置
// 专用、不入产品）：commits200 在工厂内已按控制器 RECENT_COMMITS_LIMIT=50 的口径、于喂表面之前
// 截断（注释钉在工厂里；表面层不截断、不虚拟化，Review Focus 5）。这个状态没有 SSOT 一侧，只进
// geometry 的 W5 审计（stress.spec.ts 的 l0.stress 用例），不进 parity。工厂是纯函数但产出大
// （2000 节点的树），useMemo 固定引用——导航过渡引起的重渲染不重复建树。
export const ToolStressState = (props: { tool: 'git'; kind: ToolGitStressKind } | { tool: 'files'; kind: ToolFilesStressKind }): JSX.Element => {
  const projects = useFixtureConstellations()
  const projectId = projects[0]?.id ?? ''
  const demoGit = useMemo(() => (props.tool === 'git' ? makeStressGit(props.kind) : undefined), [props.tool, props.kind])
  const demoFiles = useMemo(() => (props.tool === 'files' ? { ...makeStressFiles(props.kind) } : undefined), [props.tool, props.kind])
  if (props.tool === 'git') {
    return (
      <ToolPanes route={{ name: 'tool', projectId, tool: 'git' }} pane="git" projects={projects} demoGit={demoGit} />
    )
  }
  return (
    <ToolPanes route={{ name: 'tool', projectId, tool: 'files' }} pane="files" projects={projects} demoFiles={demoFiles} />
  )
}

// SSOT L1743/L1889：统一反馈 snackbar（ov.snackbar，第 7 期任务 4）。App 侧的呈现 = 真实的
// FeedbackHost + 真实的 showSnackbar（不手写 class 冒充——与 l1.project「走引擎」同一纪律）：
// 文案取 ov.snackbar 的 designSetup 同值「已新建「新会话 · 第 1 号」」（useCanvasActions 新建
// 会话成功 snack 的字面量）。.show 加上后 2600ms 自动退场的计时由 parity freeze 统一清掉。
export const SnackbarState = () => {
  useLayoutEffect(() => {
    showSnackbar('已新建「新会话 · 第 1 号」')
  }, [])
  return <FeedbackHost />
}

// SSOT L1731–1741：登录屏（ov.login，第 7 期任务 5）。版本号喂 SSOT 字面量 '3.49.0'。
export const LoginState = () => <LoginScreen open mode="login" version="3.49.0" />

// 补稿 sup-01 L2210–2220：C21 首账户初始化（c21-setup，第 7 期任务 5）。#canvas[data-sup="c21-setup"]
// 由 DesignFixturePage 同步写入，驱动 s22-sup.css 放出 .login-card.sup；版本号喂补稿字面量 '3.49.0'。
export const SetupState = () => <LoginScreen open mode="setup" version="3.49.0" />

// 补稿 sup-01 L2223–2252：C28 新建项目向导两态（c28-wizard1 / c28-wizard2，第 7 期任务 6）。
// demo 喂补稿字面量同值且禁止发任何网络请求；#canvas[data-sup] 由 WizardDialog 按步骤写入。
export const WizardStep1State = () => (
  <WizardDialog
    open
    onClose={() => {}}
    demo={{
      step: 1,
      workspaceType: 'new',
      workspacePath: '~/Documents/DevAnyWhereApp/devanywhere-ui',
      githubUrl: '',
      tokenMode: 'none',
    }}
  />
)

export const WizardStep2State = () => (
  <WizardDialog
    open
    onClose={() => {}}
    demo={{
      step: 2,
      workspaceType: 'new',
      workspacePath: '~/Documents/DevAnyWhereApp/devanywhere-ui',
      githubUrl: 'https://github.com/username/repository',
      tokenMode: 'none',
    }}
  />
)

// ---------------- C18 会话管理（c18-l1 / c18-node-menu，第 7 期任务 8a；补稿 sup-01） ----------------
// 两个对账状态不走本文件：c18-node-menu 复用 WorldState（同 l2.node-menu 的演示世界），c18-l1
// 的归档卡演示数据（C18_DEMO_ARCHIVED）在唯一消费点 DesignFixturePage.tsx（only-export-components
// 禁组件文件导出非常量组件，同 T0 的先例）；data-sup 由 DesignFixturePage 经 useSupState override
// 写入（s22-sup.css 的 `.sess-filters.sup` / `.big-node.sup` 显隐规则），产品成立条件随后续施工补进。

// ---------------- ⌘K 空间搜索（ov.palette，第 7 期任务 7） ----------------

// SSOT buildPalette L2796–2820 的固定装置态：providers 喂全部分区演示数据。星座 / 会话 / 工具走与
// 产品入口同一 makePaletteProviders（数据源 = useFixtureConstellations 的 SSOT PROJECTS 同值演示 +
// FIXED_TOOLS 的 SSOT TOOLS 同值），演示数据的名称 / sub 因此与 SSOT 逐字同值；Git / 文件 / 提交 ·
// 分支（SSOT L2810–2820 字面量逐值）产品入口在第 6 期面板落地前不注册（跨任务接线登记表行），
// 固定装置按计划喂演示数据做对账。固定装置静态对账（parity 不点击），go 一律 no-op（其余对账态
// onClose={() => {}} 同款口径）。open 直接挂载 = App 侧 togglePalette(true) 之后的稳定态
// （清空输入 + 空过滤 → 条目全带 display:flex + #svInput 聚焦，与设计侧 designSetup 同行为）。
export const PaletteState = () => {
  const constellations = useFixtureConstellations()
  const noop = useMemo(() => () => {}, [])
  const providers = useMemo<PaletteProviders>(
    () => ({
      ...makePaletteProviders({
        constellations,
        tools: FIXED_TOOLS,
        currentSession: () => null,
        newSessionNode: noop,
        fabTerminal: noop,
        openSettings: noop,
        cycleTheme: noop,
        onBubble: noop,
        notify: noop,
        openProject: noop,
        openNode: noop,
        openTool: noop,
      }),
      git: () => [
        { icon: 'i-fetch', label: '从远程获取', sub: 'fetch', go: noop },
        { icon: 'i-pull', label: '拉取', sub: 'pull', go: noop },
        { icon: 'i-push', label: '推送', sub: 'push', go: noop },
      ],
      files: () => [
        { icon: 'i-file', label: 'src/modules/terminal/TerminalPanel.tsx', sub: '打开', go: noop },
        { icon: 'i-file', label: 'src/modules/github-board/GithubBoardPanel.tsx', sub: '打开', go: noop },
      ],
      commits: () => [
        { icon: 'i-commit', label: 'a3f21c7 fix: 流式渲染抖动', sub: 'commit', go: noop },
        { icon: 'i-branch', label: 'main', sub: '当前', go: noop },
        { icon: 'i-branch', label: 'feat/terminal-v2', sub: '↑2↓1', go: noop },
      ],
    }),
    [constellations, noop],
  )
  return (
    <Palette
      open
      providers={providers}
      sources={{ projects: constellations, tools: FIXED_TOOLS }}
      onToggle={() => {}}
    />
  )
}

// ---------------- ⌘K 四模式（c18-search-*，第 7 期任务 8b；补稿 sup-01 L3546-3574） ----------------

// 三个模式块的演示数据 = sup-01 标记逐字（行文案 / 计数 / 高亮段照抄 L3552-3574）。模块内常量
// 不导出（states.tsx 的 only-export-components 约束，C18_DEMO_ARCHIVED 同款口径）。
const SV_MODE_DEMO: Record<'recent' | 'content' | 'archived', PaletteModeData> = {
  recent: {
    recent: {
      items: [
        { sessionId: 'demo-recent-1', icon: 'i-claude', label: '修复 Chat 流式 Markdown 抖动', sub: 'devanywhere-ui · 2 分钟前', go: () => {} },
        { sessionId: 'demo-recent-2', icon: 'i-zcode', label: '重构 Quick Settings 抽屉', sub: 'devanywhere-ui · 1 小时前', go: () => {} },
        { sessionId: 'demo-recent-3', icon: 'i-claude', label: 'NAT 穿透：ICE 候选超时', sub: 'PeerToPeer-net · 3 小时前', go: () => {} },
        { sessionId: 'demo-recent-4', icon: 'i-zcode', label: '关卡循环设计文档重写', sub: 'DemoDocs 文档 · 昨天', go: () => {} },
        { sessionId: 'demo-recent-5', icon: 'i-claude', label: '升级 Vite 到 7.0', sub: 'devanywhere-ui · 昨天', go: () => {} },
      ],
      hasMore: true,
    },
  },
  content: {
    content: {
      matched: 7,
      scanned: 3,
      elapsed: '0.4 秒',
      groups: [
        {
          sec: '修复 Chat 流式 Markdown 抖动 · devanywhere-ui',
          hits: [
            {
              parts: [
                { text: '…composer 里' },
                { text: '流式渲染', hl: true },
                { text: ' Markdown 时整块高度抖动，先把 settled / pending 分段缓存做掉…' },
              ],
              sub: '第 1 条 · 你',
              go: () => {},
            },
            {
              parts: [
                { text: '…根因是每个 delta 都触发了整块重排；' },
                { text: '流式渲染', hl: true },
                { text: '期间应该只追加最后一个块…' },
              ],
              sub: '第 6 条 · Claude',
              go: () => {},
            },
          ],
        },
        {
          sec: '升级 Vite 到 7.0 · devanywhere-ui',
          hits: [
            {
              parts: [
                { text: '…' },
                { text: '流式渲染', hl: true },
                { text: '的测试在 Vite 7 下需要换一种 mock…' },
              ],
              sub: '第 3 条 · Claude',
              go: () => {},
            },
          ],
        },
      ],
    },
  },
  archived: {
    archived: {
      sessions: [
        { id: 'demo-arch-s1', icon: 'i-claude', label: '调研：流式渲染的帧预算', sub: 'devanywhere-ui', onRestore: () => {} },
        { id: 'demo-arch-s2', icon: 'i-zcode', label: '整理 CI 的缓存策略', sub: 'devanywhere-ui', onRestore: () => {} },
      ],
      projects: [
        { id: 'demo-arch-p1', icon: 'i-folder', label: 'DemoDocs 文档', sub: '2 个会话', onRestore: () => {} },
      ],
    },
  },
}

// 三个 c18-search-* 状态的 App 侧载体：open + 对应模式（= designSetup openSup('c18-search-*')
// 的 sv.open + data-sup 稳定态）；providers 与 ov.palette 同源（画布节点列表在模式态被切片规则
// 隐藏，但 DOM 在场——设计侧同构）。对账静态比，go / onRestore 一律 no-op。
export const PaletteSearchState = ({ variant }: { variant: Exclude<PaletteMode, 'nodes'> }) => {
  const constellations = useFixtureConstellations()
  const noop = useMemo(() => () => {}, [])
  const providers = useMemo<PaletteProviders>(
    () =>
      makePaletteProviders({
        constellations,
        tools: FIXED_TOOLS,
        currentSession: () => null,
        newSessionNode: noop,
        fabTerminal: noop,
        openSettings: noop,
        cycleTheme: noop,
        onBubble: noop,
        notify: noop,
        openProject: noop,
        openNode: noop,
        openTool: noop,
      }),
    [constellations, noop],
  )
  // 挂载后摘掉输入框焦点（批 8b parity 36 例 W2 的根因修复）：Palette 的「open 翻转聚焦」是
  // SSOT L2845 togglePalette 的语义，ov.palette 两侧都聚焦、必须保留；c18-search-* 的设计侧
  // openSup 不聚焦（sup-01 驱动脚本只放行切片规则）——sup-01 L74 的全局 :focus-visible 规则
  // （outline + outline-offset + border-radius:6px）会给带焦点的 #svInput 加增益，W2 就分叉了。
  // 固定装置如实呈现「胶囊点击后」的无焦点状态（产品经胶囊切模式后焦点在按钮上，同样不落在
  // 输入框）。摘焦在父组件的 effect 里做（React 父 effect 晚于子 effect——晚于 Palette 的聚焦）。
  useEffect(() => {
    const input = document.getElementById('svInput')
    if (input && document.activeElement === input) input.blur()
  }, [])
  return (
    <Palette
      open
      mode={variant}
      modeData={SV_MODE_DEMO[variant]}
      providers={providers}
      sources={{ projects: constellations, tools: FIXED_TOOLS }}
      onToggle={() => {}}
    />
  )
}
