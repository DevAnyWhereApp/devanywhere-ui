import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ModelMenuAnchor } from '@/m3x/chat/ModelMenuAnchor'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { EmptySessionMissing, EmptyTranscript } from '@/m3x/shell/EmptyStates'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions } from '@/m3x/shell/useCanvasActions'
import { makeStressFiles, makeStressGit, makeStressWorld, type StressKind, type ToolFilesStressKind, type ToolGitStressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { ToolPanes } from '@/m3x/tools/ToolPanes'
import { PanePortal } from '@/m3x/tools/PanePortal'
import { CliSurface } from '@/m3x/tools/cli/CliSurface'
import type { DemoTerminal } from '@/m3x/tools/terminal/TerminalSurface'
import { DEMO_GIT } from '@/m3x/fixture/demoGit'
import { nextNodePlacement, toConstellationVM, type CanvasLayout, type NodeVM } from '@/m3x/viewmodels'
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
export const FilesState = () => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'files' }}
      pane="files"
      projects={projects}
      demoFiles={{}}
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

// ---------------- SSOT L1472-1497 GitHub 看板（第 6 期任务 5：l0.board / l0.board.loading / ov.issue） ----------------

// 与 FilesState/GitState 同款：演示星座的第一个项目走 ToolPanes 的 board 路由，层级/trail/pane 的
// .on 由 DesignFixturePage 的导航引擎走出（openTool('board', 第一个项目)，l0.* 同款纪律）。演示
// 数据 = BoardSurface 内置的 DEMO_BOARD 字面量（SSOT L2690-2691），不发网络请求；l0.board.loading
// 的 loadbar 直出态由 parity 的两侧同段 interact 呈现（states.ts 注释同源），ov.issue 的 #dlgIssue
// 开态由 issueOpen 直出（designSetup 的 openDlg('#dlgIssue') 同态，静态默认字段两侧同源）。
// 落位裁定（batch5 简报）：#dlgIssue 的最小对话框在 src/m3x/tools/board/IssueDialog.tsx（车道内，
// 不进 overlays/**——该目录归 p7；7.1/7.3 进来后由集成者并轨迁文件），ov.issue 由本批单注册。
export const BoardState = ({ issueOpen }: { issueOpen?: boolean }) => {
  const projects = useFixtureConstellations()
  return (
    <ToolPanes
      route={{ name: 'tool', projectId: projects[0]?.id ?? '', tool: 'board' }}
      pane="board"
      projects={projects}
      demoBoard={issueOpen ? { issueOpen: true } : {}}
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
