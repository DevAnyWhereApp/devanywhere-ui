import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import { CanvasTopBar } from '@/m3x/shell/CanvasTopBar'
import { ModelMenuAnchor } from '@/m3x/chat/ModelMenuAnchor'
import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { Stars } from '@/m3x/shell/Stars'
import { World } from '@/m3x/shell/World'
import { DELETE_CONFIRM_PROPS, useCanvasActions } from '@/m3x/shell/useCanvasActions'
import { makeStressWorld, type StressKind } from '@/m3x/fixture/stress'
import { useFixtureConstellations } from '@/m3x/fixture/fixtureConstellations'
import { nextNodePlacement, toConstellationVM, type CanvasLayout, type NodeVM } from '@/m3x/viewmodels'
import demo from '@/m3x/generated/demo-data.json'
import type { LLMProvider, Project } from '@/shared/types'

// 每个对账状态在固定装置里长什么样。演示数据取自 SSOT 对应的标记，不是真实数据。

// SSOT L1311–1322：composer 工具条上的模型 chip + 菜单。
// 只渲染这个状态需要的结构：.anchor 的计算样式在 compact 档依赖 .composer / .comp-tools 这两条祖先规则
// （x1r412 的两行工具条），其余工具条内容随第 5 期的 ChatComposer 一起进来。
export const ModelMenuState = () => (
  <div id="l0" className="show">
    <div className="l0-panes">
      <section className="l0pane on" id="pane-chat">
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
      </section>
    </div>
  </div>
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
