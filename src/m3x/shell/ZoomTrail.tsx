// src/m3x/shell/ZoomTrail.tsx —— L1 / L0 顶栏的 trail（面包屑）。DOM 逐元素复刻 SSOT 静态骨架：
// L1 顶栏 L1140–1150（.cv-top[data-full-bleed] > .trail …），L0 顶栏 L1161–1173（.cv-top.l0-top）。
// 样式全部来自生成的切片（s05-levels / s21-x1r412），这里不写任何样式。
// 面包屑里的项目名 / 节点名（#l1ProjName、#trailProj、#trailNode）由导航状态驱动（补充说明 §1.4），
// 经 trailOf(projects, route) 派生后作 prop 传入。
// trail 点击不做 props 绑定：useM3xNav 在 document 上委托监听 [data-trail]（SSOT L2253-2259 的 $$ 绑定同款），
// 按钮只负责携带 data-trail="2" / data-trail="1"。
// 「缩为气泡」按钮 = SSOT L1171 的 #bubbleDemoBtn（位置 / 样式 / id 不变），文案按已批准的 DEV-012
// 改为产品动作「缩为气泡」，title 不带「演示」二字（SSOT 原文案本就没有）；气泡行为本身随任务 8 进来。
import { Icon } from '@/m3x/ui/Icon'

export function L1TrailTop({ name }: { name: string }) {
  return (
    <div className="cv-top" data-full-bleed="">
      <div className="trail">
        <button className="trail-chip" data-trail="2" title="返回空间画布">
          <Icon id="i-layers" />画布
        </button>
        <Icon id="i-chev-r" className="trail-sep" />
        <span className="trail-cur" id="l1ProjName" title={name}>{name}</span>
        <span className="hint-chip" style={{ marginLeft: 8 }}>点击会话节点进入 · 工具节点常驻此星座</span>
      </div>
      <span className="cv-spacer" />
      <button className="icon-btn gearBtn" title="设置" aria-label="设置"><Icon id="i-gear" size={20} /></button>
    </div>
  )
}

export function L0TrailTop({ projName, nodeName, supCli }: { projName: string; nodeName: string; supCli?: boolean }) {
  return (
    <div className="cv-top l0-top" data-full-bleed="">
      <div className="trail">
        <button className="trail-chip" data-trail="2" title="返回空间画布">
          <Icon id="i-layers" />画布
        </button>
        <Icon id="i-chev-r" className="trail-sep" />
        <button className="trail-chip" data-trail="1" id="trailProj" title={projName}>{projName}</button>
        <Icon id="i-chev-r" className="trail-sep" />
        <span className="trail-cur" id="trailNode" title={nodeName}>{nodeName}</span>
        {/* C01 补稿（sup-01 L1514）：c01-cli 状态把 trail 末段换成 CLI。类串逐字符 = sup-01 原文；
            显示由 #canvas[data-sup="c01-cli"] #trailNodeCli 的切片规则放出（s22-sup.css），DOM 常在
            ——data-sup 缺席时 [data-sup] .sup 基线规则不生效，所以 React 侧一并按 supCli 门控。 */}
        {supCli && <span className="sup trail-cur" id="trailNodeCli" title="CLI">CLI</span>}
      </div>
      <span className="cv-spacer" />
      <button className="trail-chip" id="bubbleDemoBtn" title="把当前会话缩成可拖动气泡（Bubbles 多任务）">
        <Icon id="i-bubble" />缩为气泡
      </button>
      <button className="icon-btn gearBtn" title="设置" aria-label="设置"><Icon id="i-gear" size={20} /></button>
    </div>
  )
}
