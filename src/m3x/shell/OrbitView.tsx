// src/m3x/shell/OrbitView.tsx —— Medium 档轨道视图（SSOT renderOrbit L2103-2132 / orbitDetail
// L2133-2145 / 轨道拖动 IIFE L2146-2150 的 React 化，套进静态骨架 L1123-1129）。
// #orbit 只在 medium 显示（s03 切片 `#canvas[data-size="medium"] #orbit{display:flex}`，同时
// #world 让位隐藏）；容器 id（#orbit/#orbitTrack/#orbitRow/#orbitDetail）与空态文案从 World
// 迁入本组件，DOM 契约不变。详情面板是组件内部 state（真实 click 驱动，l1.project「走引擎」
// 同一纪律）；工具行读 FIXED_TOOLS（SSOT renderOrbit 读全局 TOOLS 字面量，App 等价物）。
// 静态中文逐字取自 SSOT（zh-CN 硬编码为常设裁定，i18n 第 9 期）；样式全来自切片，组件不写规则。
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { Icon } from '@/m3x/ui/Icon'
import { StatusChip } from '@/m3x/ui/StatusChip'
import { useToolSubTruth } from '@/m3x/shell/useToolSubTruth'
import { FIXED_TOOLS, acc, withToolSubs, type ConstellationVM, type NodeVM, type ToolSubTruth } from '@/m3x/viewmodels'

export type OrbitViewProps = {
  constellations: ConstellationVM[]
  /** od-open（L2143 的 openNode(n,p)）；产品入口接 nav.openNode。 */
  onOpenNode?: (sessionId: string, projectId: string) => void
  /** orb-tool click（L2130 的 openTool(id, PROJECTS[0])；产品的项目来源 = 本行所属星座——
   *  设计稿的 PROJECTS[0] 是单演示项目时代的写法，多项目语义下同行同项目）。 */
  onOpenTool?: (toolId: string, projectId: string) => void
  /** R-13① 残留收口（三车道并后小项 2026-12-14）：orb-tool title 的播种真值（按项目 id；
   *  固定装置 / 单测喂设计稿字面还原的数据——title 含 t.sub 字面，renderOrbit L2118 逐字节）。
   *  缺省 = 产品态，OrbitToolsRow 每项目走 useToolSubTruth 真值，缺位后缀「—」。
   *  title 属性不进 parity 骨架签名（skeleton.ts 只比 data-*），播种只服务单测的字节级模板契约。 */
  toolSubTruthByProject?: Record<string, ToolSubTruth>
}

type OrbitDetail = { node: NodeVM; proj: ConstellationVM }

// L2140：三态 statuschip——run → ok 运行中、attn → warn 需注意、其余 → off 空闲（ProjectLayer 同款）
const STATUSCHIP_TONE = { run: 'ok', attn: 'warn', idle: 'off' } as const
const STATUSCHIP_TEXT: Record<NodeVM['st'], string> = {
  run: '运行中',
  attn: '需注意',
  idle: '空闲',
}

// R-13① 残留收口（三车道并后小项 2026-12-14）：orb-tool 的 title 原直读 FIXED_TOOLS 的 SSOT
// 演示字面（「· 6 个改动文件」等假数据进产品）——改走与 ProjectLayer L1 工具格同一真值通道：
// 播种态（固定装置 / 单测）零取数、输出与设计稿字面逐字节；产品态每项目自取真值
// （useToolSubTruth），缺位后缀「—」（规则五②）。withToolSubs 只重排 files/git/board 三段后缀，
// term/stats 中性描述保持原样——与 L1 工具格同一口径。
function OrbitToolsRow({ projectId, seed, onOpenTool }: {
  projectId: string
  seed?: ToolSubTruth
  onOpenTool?: (toolId: string, projectId: string) => void
}) {
  const truth = useToolSubTruth(projectId, seed)
  const tools = useMemo(() => withToolSubs(FIXED_TOOLS, truth), [truth])
  return (
    <div className="orb-tools">
      {tools.map((t) => (
        <button
          key={t.id}
          className="orb-tool"
          data-orbtool={t.id}
          style={{ '--na': acc(t.accent) } as CSSProperties}
          title={`${t.name} · ${t.sub}`}
          onClick={() => onOpenTool?.(t.id, projectId)}
        >
          <Icon id={t.icon} size={20} />
        </button>
      ))}
    </div>
  )
}

export function OrbitView({ constellations, onOpenNode, onOpenTool, toolSubTruthByProject }: OrbitViewProps) {
  // 详情 = 内部 state（SSOT orbitDetail 的直接改写 innerHTML 在 React 里对应「状态驱动的模板」；
  // 每次点击都造新对象 → useLayoutEffect 的依赖必变，panein 每次切换都重启，与 SSOT 一致）
  const [detail, setDetail] = useState<OrbitDetail | null>(null)
  const detailRef = useRef<HTMLDivElement | null>(null)

  // panein 动画重启（L2144 三连：'none' → offsetHeight → panein）：ref 直操不进 React 状态
  // （与 nav 的 classList 裁定同款）；每次切 detail 都重启，无 RM 分支——SSOT 原样。
  // 对账/定格里该过渡由 harness 的 freeze()（getAnimations().finish()）推到终态，勿自建等待。
  useLayoutEffect(() => {
    const el = detailRef.current
    if (!el || !detail) return
    el.style.animation = 'none'
    void el.offsetHeight
    el.style.animation = 'panein 300ms cubic-bezier(0,0,0,1) both'
  }, [detail])

  // 轨道拖动（L2146-2150 的 IIFE）：#orbitTrack pointerdown 记起点 + 加 .dragging，
  // document pointermove 反向滚、pointerup 摘类；元素缺失安全跳过（useM3xNav 的 dom() 同款守卫）。
  useEffect(() => {
    const track = document.getElementById('orbitTrack')
    if (!track) return
    let down = false
    let sx = 0
    let sl = 0
    const onDown = (e: PointerEvent) => {
      down = true
      sx = e.clientX
      sl = track.scrollLeft
      track.classList.add('dragging')
    }
    const onMove = (e: PointerEvent) => {
      if (down) track.scrollLeft = sl - (e.clientX - sx)
    }
    const onUp = () => {
      down = false
      track.classList.remove('dragging')
    }
    track.addEventListener('pointerdown', onDown)
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    return () => {
      track.removeEventListener('pointerdown', onDown)
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
    }
  }, [])

  return (
    <div id="orbit">
      <div className="orbit-track" id="orbitTrack">
        <div className="orbit-line" />
        <div className="orbit-row" id="orbitRow">
          {/* renderOrbit（L2103-2132）：每项目一行 .orbit-proj（label + 会话节点 + 工具五件） */}
          {constellations.map((p) => (
            <div className="orbit-proj" key={p.id}>
              <span className="orbit-proj-label" title={p.name}>{p.name}</span>
              {p.sessions.map((n) => (
                <button
                  key={n.id}
                  className={`orb-node ${n.st}${n.st === 'run' ? ' lg' : ''}`}
                  data-orb={n.id}
                  style={{ '--na': acc(n.accent) } as CSSProperties}
                  title={n.title}
                  onClick={() => setDetail({ node: n, proj: p })}
                >
                  <span className="ring" />
                  <span className="node-ava"><Icon id={n.icon} size={16} /></span>
                  <span className="node-t" title={n.title}>{n.title}</span>
                  <span className="node-meta">
                    <span className="prov-chip">{n.provider}</span>
                    {n.unread > 0 && <span className="unread-badge">{n.unread}</span>}
                  </span>
                </button>
              ))}
              <OrbitToolsRow
                projectId={p.id}
                seed={toolSubTruthByProject?.[p.id]}
                onOpenTool={onOpenTool}
              />
            </div>
          ))}
        </div>
      </div>
      {/* orbitDetail（L2133-2145）：detail===null 时带 .empty + 空态文案逐字；detail 态移除
          .empty、容器 --na 取节点 accent。0 行时工具按钮不存在，constellations[0] 不会越界。 */}
      {detail ? (
        <div
          className="orbit-detail"
          id="orbitDetail"
          ref={detailRef}
          style={{ '--na': acc(detail.node.accent) } as CSSProperties}
        >
          <div className="od-head">
            <span className="od-ava"><Icon id={detail.node.icon} size={18} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="od-t" title={detail.node.title}>{detail.node.title}</span>
              <span className="od-meta" style={{ display: 'flex', marginTop: '2px' }}>
                <span className="prov-chip">{detail.node.provider}</span>
                <span className="node-msgs">{detail.proj.name} · {detail.node.msgs} 条</span>
                <StatusChip tone={STATUSCHIP_TONE[detail.node.st]}>{STATUSCHIP_TEXT[detail.node.st]}</StatusChip>
              </span>
            </span>
            <button
              className="btn btn-filled sm"
              data-od-open=""
              onClick={() => onOpenNode?.(detail.node.id, detail.proj.id)}
            >
              <Icon id="i-maximize" size={16} />zoom 进入
            </button>
          </div>
          <div className="od-body">{detail.node.summary || ''}</div>
        </div>
      ) : (
        <div className="orbit-detail empty" id="orbitDetail">轨道视图 = 空间画布的一维投影 · 点上方节点在此展开预览</div>
      )}
    </div>
  )
}
