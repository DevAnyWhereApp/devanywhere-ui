// src/m3x/shell/PreviewRing.tsx —— Expanded 预览环（SSOT prShowFor L2065-2083 / prLoop L2084-2089 /
// prMove L2090-2096 / prHideSoon L2097 / prHide L2098 / 绑定 L2100-2101 的 React 化；容器 = 静态
// 骨架 L1138：#l2 尾部 .cv-fab.anchor 之后，World 挂在 FabMenu 之后同一位置）。内容模板 =
// 状态驱动（OrbitView 详情面板同款：SSOT 的直接改写 innerHTML 在 React 里对应「状态驱动模板」，
// hide 后内容保留——SSOT 的 innerHTML 同样不清理，下次 show 重建）；.show 与 spring left/top 走
// DOM 直操（与 nav 的裁定同款，不进 React 状态）。档位守卫仅 expanded（L2066），compact 另有 s20
// 切片 display:none!important 兜底；样式全来自切片（s04），组件不写样式规则。
// 实现注记（等价 SSOT 归零语义，随任务报告申报）：show() 在 ring 不可见时一律重新初始化位置——
// SSOT 靠 prHide 把 prX/prY 归零达成，而导航引擎既有 prHide（第 3 期占位）只摘 .show；本组件补齐
// 同一语义，对 SSOT 全部既有流等价。
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from 'react'

import { findNodeVM } from '@/m3x/shell/useM3xNav'
import { Icon } from '@/m3x/ui/Icon'
import { StatusChip } from '@/m3x/ui/StatusChip'
import { acc, type ConstellationVM, type NodeVM } from '@/m3x/viewmodels'

/**
 * 预览环控制器（World 持 ref 组装内部闭环，不出 World）。消费者：Node 的 hover 层
 * （mouseenter → show / mouseleave → hideSoon，SSOT L1966-1967）与任务 4.3 的拖动 mm（hide）。
 */
export type PreviewRingController = {
  show(el: Element, nodeId: string): void // prShowFor（L2065-2083；el 参数 SSOT 未用，保留签名）
  hideSoon(): void                        // prHideSoon（L2097，220ms）
  hide(): void                            // prHide（L2098，立即摘 .show 并复位）
}

const HIDE_SOON_MS = 220 // SSOT L2097

type PreviewDetail = { node: NodeVM; proj: ConstellationVM }

// L2072 同款三态映射（ProjectLayer / OrbitView 同表）
const STATUSCHIP_TONE = { run: 'ok', attn: 'warn', idle: 'off' } as const
const STATUSCHIP_TEXT: Record<NodeVM['st'], string> = { run: '运行中', attn: '需注意', idle: '空闲' }

// SSOT L2153 的 size()：读 #canvas[data-size]（Node.tsx 的 isCompact 同款取法）
const isExpanded = (): boolean => document.getElementById('canvas')?.getAttribute('data-size') === 'expanded'

export type PreviewRingProps = {
  projects: ConstellationVM[]
  /** data-pr-open「进入节点」（L2073 的 openNode(n,p)）；产品与固定装置都接 nav.openNode。 */
  onOpenNode?: (sessionId: string, projectId: string) => void
  /** data-pr-proj「聚焦星座」（L2074 的 openProject(p)）；产品与固定装置都接 nav.openProject。 */
  onOpenProject?: (projectId: string) => void
}

// React 18 下函数组件经 forwardRef 实现 ref?: Ref<PreviewRingController>（Produces 签名），
// World 用 useImperativeHandle 的 handle 组装控制器。
export const PreviewRing = forwardRef<PreviewRingController, PreviewRingProps>(function PreviewRing(
  { projects, onOpenNode, onOpenProject },
  ref,
) {
  const [detail, setDetail] = useState<PreviewDetail | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  // SSOT L2064 的 prX/prY/prTX/prTY/prOn/prT + pr._raf：全在 ref，不进 React 状态
  // （与 nav 的 DOM 直操裁定同款；rAF 弹簧与 hideSoon 定时器都不能走重渲染）
  const springRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, on: false })
  const loopFlagRef = useRef(false)          // SSOT 的 pr._raf（循环存续标记）
  const rafIdRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null) // SSOT 的 prT
  const projectsRef = useRef(projects)
  const propsRef = useRef({ onOpenNode, onOpenProject })
  // oxlint react/refs 禁渲染期写 ref：最新值在 effect 里同步（监听器/按钮闭包只读）
  useEffect(() => {
    projectsRef.current = projects
    propsRef.current = { onOpenNode, onOpenProject }
  })

  // ---- 控制器实现（SSOT 逐函数移植；全部只触 ref 与 setState，经 fnsRef 供监听器/handle 读最新闭包） ----

  // prHide（L2098）：prOn=false、摘 .show、prX/prY 归零（prTX/prTY 不动，SSOT 原样）
  const hide = () => {
    const s = springRef.current
    s.on = false
    s.x = 0
    s.y = 0
    rootRef.current?.classList.remove('show')
  }

  // prHideSoon（L2097）：清旧定时器再排 220ms
  const hideSoon = () => {
    if (hideTimerRef.current !== null) clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null
      hide()
    }, HIDE_SOON_MS)
  }

  // prLoop（L2084-2089）：每帧 +=(prTX-prX)*0.18，直接写 style.left/top；循环只在 prOn 时续帧，
  // !prOn 时清 _raf 标记（SSOT pr._raf 同款语义，重复 show 不叠加第二条循环）
  const prLoop = () => {
    const s = springRef.current
    if (!s.on) {
      loopFlagRef.current = false
      return
    }
    s.x += (s.tx - s.x) * 0.18
    s.y += (s.ty - s.y) * 0.18
    const pr = rootRef.current
    if (pr) {
      pr.style.left = s.x + 'px'
      pr.style.top = s.y + 'px'
    }
    rafIdRef.current = requestAnimationFrame(prLoop)
  }

  const startLoop = () => {
    if (loopFlagRef.current) return
    loopFlagRef.current = true
    rafIdRef.current = requestAnimationFrame(prLoop)
  }

  // prShowFor（L2065-2083）：档位守卫 → nodeById 查找 → 内容（状态驱动模板）→ 不可见时重新初始化
  // 位置（实现注记见文件头）→ 首显定位 0.62/0.42 → 清 hideSoon 定时器 → prOn + .show + 起循环
  const show = (el: Element, nodeId: string) => {
    void el // SSOT 未用，保留签名
    if (!isExpanded()) return
    const hit = findNodeVM(projectsRef.current, nodeId)
    const pr = rootRef.current
    if (!hit || !pr) return
    setDetail({ node: hit.node, proj: hit.proj })
    const s = springRef.current
    if (!pr.classList.contains('show')) {
      s.x = 0
      s.y = 0
    }
    if (s.x === 0 && s.y === 0) {
      // SSOT L2078-2079：首显定位 = l2 尺寸的 0.62 / 0.42；l2 缺失时安全跳过（useM3xNav dom() 同款纪律）
      const r0 = document.getElementById('l2')?.getBoundingClientRect()
      if (r0) {
        s.x = s.tx = r0.width * 0.62
        s.y = s.ty = r0.height * 0.42
      }
    }
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    s.on = true
    pr.classList.add('show')
    startLoop()
  }

  const fnsRef = useRef({ show, hideSoon, hide })
  useEffect(() => {
    fnsRef.current = { show, hideSoon, hide }
  })

  useImperativeHandle(ref, () => ({
    show: (el, nodeId) => fnsRef.current.show(el, nodeId),
    hideSoon: () => fnsRef.current.hideSoon(),
    hide: () => fnsRef.current.hide(),
  }), [])

  // prMove（L2090-2096）绑 #l2 的 mousemove + pr 自身 mouseenter 清 hideSoon 定时器 / mouseleave
  // hideSoon（L2100-2101）。l2 缺失时安全跳过（useM3xNav 的 dom() 同款守卫）；监听器经 fnsRef
  // 闭包读最新实现，不随重渲染重挂。
  useEffect(() => {
    const pr = rootRef.current
    const l2 = document.getElementById('l2')
    if (!pr || !l2) return
    const onPrEnter = () => {
      if (hideTimerRef.current !== null) {
        clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      }
    }
    const onPrLeave = () => fnsRef.current.hideSoon()
    const onMove = (e: MouseEvent) => {
      const s = springRef.current
      if (!s.on) return
      const r = l2.getBoundingClientRect()
      s.tx = Math.min(r.width - 280, Math.max(8, e.clientX - r.left + 22))
      s.ty = Math.min(r.height - 190, Math.max(8, e.clientY - r.top + 18))
      if (s.x === 0 && s.y === 0) {
        s.x = s.tx
        s.y = s.ty
      }
    }
    pr.addEventListener('mouseenter', onPrEnter)
    pr.addEventListener('mouseleave', onPrLeave)
    l2.addEventListener('mousemove', onMove)
    return () => {
      pr.removeEventListener('mouseenter', onPrEnter)
      pr.removeEventListener('mouseleave', onPrLeave)
      l2.removeEventListener('mousemove', onMove)
    }
  }, [])

  // 卸载清理（React 化补充，SSOT 无卸载语义）：取消挂起的 rAF 与 hideSoon 定时器，防跨挂载泄漏
  useEffect(() => () => {
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current)
    if (hideTimerRef.current !== null) clearTimeout(hideTimerRef.current)
  }, [])

  return (
    // 容器契约（SSOT L1138）：id/aria-hidden 不变；.show 与 left/top 在 effect 里直操，React 不持有
    <div
      id="previewRing"
      aria-hidden="true"
      ref={rootRef}
      style={detail ? ({ '--na': acc(detail.node.accent) } as CSSProperties) : undefined}
    >
      {detail && (
        <>
          <div className="pr-head">
            <span className="pr-ava"><Icon id={detail.node.icon} size={18} /></span>
            <div className="pr-t" title={detail.node.title}>{detail.node.title}</div>
          </div>
          <div className="pr-meta">
            <span className="prov-chip">{detail.node.provider}</span>
            {/* L2071：这里是星座名 p.name，不是 msgs 条数（与 od-meta 不同，评审易混点） */}
            <span className="node-msgs">{detail.proj.name}</span>
            {detail.node.unread > 0 && (
              <span className="unread-badge" style={{ '--na': acc(detail.node.accent) } as CSSProperties}>{detail.node.unread}</span>
            )}
            <StatusChip tone={STATUSCHIP_TONE[detail.node.st]}>{STATUSCHIP_TEXT[detail.node.st]}</StatusChip>
          </div>
          <div className="pr-body">{detail.node.summary || ''}</div>
          <div className="pr-actions">
            {/* L2073-2074：两钮点击先 prHide 再 openNode(n,p) / openProject(p) */}
            <button
              className="btn btn-filled sm"
              data-pr-open=""
              onClick={() => { hide(); propsRef.current.onOpenNode?.(detail.node.id, detail.proj.id) }}
            >
              进入节点
            </button>
            <button
              className="btn btn-text sm"
              data-pr-proj=""
              onClick={() => { hide(); propsRef.current.onOpenProject?.(detail.proj.id) }}
            >
              聚焦星座
            </button>
          </div>
        </>
      )}
    </div>
  )
})
