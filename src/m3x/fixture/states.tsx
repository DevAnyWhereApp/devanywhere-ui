import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ModelMenuAnchor } from '@/m3x/chat/ModelMenuAnchor'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { CostDialog } from '@/m3x/overlays/CostDialog'
import { FeedbackHost, showSnackbar } from '@/m3x/overlays/feedback'
import { IssueDialog } from '@/m3x/overlays/IssueDialog'
import { LoginScreen } from '@/m3x/overlays/LoginScreen'
import { Palette, makePaletteProviders, type PaletteProviders } from '@/m3x/overlays/Palette'
import { WizardDialog } from '@/m3x/overlays/WizardDialog'
import { WorktreeDialog } from '@/m3x/overlays/WorktreeDialog'
import { SettingsDialog } from '@/m3x/settings/SettingsDialog'
import type { SettingsSectionId } from '@/m3x/settings/sections'
import type { M3xTheme } from '@/m3x/theme'
import { EmptySessionMissing, EmptyTranscript } from '@/m3x/shell/EmptyStates'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions } from '@/m3x/shell/useCanvasActions'
import { makeStressWorld, type StressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { nextNodePlacement, toConstellationVM, FIXED_TOOLS, type CanvasLayout, type NodeVM } from '@/m3x/viewmodels'
import demo from '@/m3x/generated/demo-data.json'
import type { LLMProvider, Project } from '@/shared/types'

// 每个对账状态在固定装置里长什么样。演示数据取自 SSOT 对应的标记，不是真实数据。

// SSOT L1311–1322：composer 工具条上的模型 chip + 菜单。
// 任务 7（补充说明 §1.4）：L0 的壳立起来之后，同一页面不能再有两份 #l0 / .l0-panes——这个状态
// 不再自带手写的 #l0，改为渲染在真实的壳里：ImmersiveLayer 的 #pane-chat（.on 由导航引擎驱动）
// 里放 composer 那一段。只渲染这个状态需要的内容：.anchor 的计算样式在 compact 档依赖
// .composer / .comp-tools 这两条祖先规则（x1r412 的两行工具条），其余工具条内容随第 5 期的
// ChatComposer 一起进来。层级 / trail / pane 显隐由固定装置页经导航引擎的 openNode(…, instant) 走出。
export const ModelMenuState = () => (
  <>
    <div className="chat-scroll" id="chatScroll" />
    <div className="composer" id="composer">
      <div className="comp-top" id="compTop" />
      <div className="inputcard">
        <div className="comp-tools">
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
        </div>
      </div>
    </div>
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

// SSOT L1702–1711：Issue 详情对话框（ov.issue，第 7 期任务 3）。#214 / Open / refactor / 两评论的
// SSOT 同值演示数据；正文换行 = 设计稿 <br> 的换行。
export const IssueState = () => (
  <IssueDialog
    open
    issue={{
      number: 214,
      title: '会话列表虚拟化',
      state: 'Open',
      label: 'refactor',
      body: '长会话（500+ 条消息）时列表滚动掉帧。方案：仅渲染视口 ±10 条，配合块级缓存。\n验收：长会话滚动稳定 60fps。',
      url: 'https://github.com/devanywhere/devanywhere/issues/214',
      comments: [
        { user: 'bai', body: '先用 IntersectionObserver 兜底，再看虚拟化收益。' },
        { user: 'lin', body: '回复：StreamingMarkdown 的 settled/pending 结构可以直接复用。' },
      ],
    }}
    onClose={() => {}}
  />
)

// SSOT L1715–1726：/cost 会话用量对话框（ov.cost，第 7 期任务 3）。五行 set-row 的 SSOT 同值演示数据
//（「12.4k 用量行」的触发 chip 在 C24DemoComposer 的 #tokenChip，对账根是 .dlg 本体）。
export const CostState = () => (
  <CostDialog
    open
    usage={{
      inputTokens: '8,214',
      outputTokens: '4,187',
      cacheHit: '61%',
      contextWindow: '160k（VITE_CONTEXT_WINDOW 默认）',
      totalCost: '$0.08',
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
export const C24EmptyChatPane = ({ onBackToCanvas }: { onBackToCanvas?: () => void }) => (
  <>
    <div className="chat-scroll" id="chatScroll">
      <EmptySessionMissing onBackToCanvas={onBackToCanvas} />
      <EmptyTranscript />
    </div>
    <C24DemoComposer />
  </>
)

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
