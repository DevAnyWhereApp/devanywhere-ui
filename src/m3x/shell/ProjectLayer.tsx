// src/m3x/shell/ProjectLayer.tsx —— L1 项目星座的内容（#l1Body）：会话列 #l1Sess + 工具格 #l1Tools。
// DOM 逐元素等于 SSOT renderL1（L2178-2208）套进静态骨架 L1151-1157：
//   #l1Body > .sess-col#l1Sess（标题行「会话节点 · N」+ 每会话一个 button.big-node）
//          + div > .l1-col-t「工具节点 · 本项目」+ .tool-grid#l1Tools（每工具一个 button.tool-node）。
// 数据来自任务 1 的视图模型（ConstellationVM / ToolVM，工具用 FIXED_TOOLS——SSOT L1910-1916
// 的固定副标题，真实的分支状态 / 改动数在后续期接入）；事件层是 renderL1 的 click 绑定
// （L2194-2196 big-node → openNode、L2205-2207 tool-node → openTool）的 React 化。
// 与 SSOT 的不同（补充说明裁定）：archived 变体本期不做——视图模型没有「已归档」字段，
// 没有字段的钩子是空转，随第 7 期任务 7.8（C18 归档/恢复）一起加字段与样式。
import type { CSSProperties } from 'react'

import { EmptySessions } from '@/m3x/shell/EmptyStates'
import { Icon } from '@/m3x/ui/Icon'
import { StatusChip } from '@/m3x/ui/StatusChip'
import { acc, type ConstellationVM, type ToolVM } from '@/m3x/viewmodels'

export type ProjectLayerProps = {
  project: ConstellationVM
  tools: ReadonlyArray<ToolVM>
  /** SSOT L2194-2196：click → openNode(hit.n, hit.p)；产品入口接 nav.openNode。 */
  onOpenNode: (sessionId: string) => void
  /** SSOT L2205-2207：click → openTool(data-tool, state.proj)；产品入口接 nav.openTool。 */
  onOpenTool: (toolId: string) => void
  /** C24 空态（任务 8）：0 会话时「新建会话」接任务 5 的新建会话流程（sup-01 L1488-1496）。 */
  onNewSession?: () => void
  /** C01 补稿（c01-cli）成立时由宿主传入：#l1Tools 末位追加 sup CLI 工具节点（sup-01 L1501）。 */
  supCli?: boolean
}

// L2189：三态 statuschip——run → ok 运行中、attn → warn 需注意、其余 → off 空闲
const STATUSCHIP_TONE = { run: 'ok', attn: 'warn', idle: 'off' } as const
const STATUSCHIP_TEXT: Record<ConstellationVM['sessions'][number]['st'], string> = {
  run: '运行中',
  attn: '需注意',
  idle: '空闲',
}

export function ProjectLayer({ project, tools, onOpenNode, onOpenTool, onNewSession, supCli }: ProjectLayerProps) {
  return (
    <div id="l1Body">
      <div className="sess-col" id="l1Sess">
        <div className="l1-col-t">会话节点 · {project.sessions.length}</div>
        {project.sessions.map((n) => (
          <button
            key={n.id}
            className={`big-node ${n.st}`}
            data-l1node={n.id}
            style={{ '--na': acc(n.accent) } as CSSProperties}
            title={n.title}
            onClick={() => onOpenNode(n.id)}
          >
            <span className="ring" />
            <span className="bn-head">
              <span className="bn-ava"><Icon id={n.icon} size={20} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="bn-t" title={n.title}>{n.title}</span>
                <span className="bn-sub" style={{ marginTop: '4px' }}>
                  <span className="prov-chip">{n.provider}</span>
                  <span className="node-msgs">{n.msgs} 条</span>
                  {n.unread > 0 && <span className="unread-badge">{n.unread}</span>}
                  <StatusChip tone={STATUSCHIP_TONE[n.st]}>{STATUSCHIP_TEXT[n.st]}</StatusChip>
                </span>
              </span>
              <span className="bn-open"><Icon id="i-maximize" size={14} />zoom 进入</span>
            </span>
            <span className="od-body">{n.summary || ''}</span>
          </button>
        ))}
        {/* C24 空态（sup-01 L1488-1496）：0 会话时 #l1Sess 的末位。显示与否由
            #canvas[data-sup="c24-l1"] 的切片规则决定（supState.ts）；0 会话时它就是全部内容。 */}
        {project.sessions.length === 0 && <EmptySessions onNewSession={onNewSession} />}
      </div>
      <div>
        <div className="l1-col-t">工具节点 · 本项目</div>
        <div className="tool-grid" id="l1Tools">
          {tools.map((t) => (
            <button
              key={t.id}
              className={t.dashed ? 'tool-node dashed' : 'tool-node'}
              data-tool={t.id}
              style={{ '--na': acc(t.accent) } as CSSProperties}
              title={t.name}
              onClick={() => onOpenTool(t.id)}
            >
              <span className="ring" />
              <span className="tn-ic"><Icon id={t.icon} /></span>
              <span className="tn-t">{t.name}</span>
              <span className="tn-s">{t.sub}</span>
            </button>
          ))}
          {/* C01 补稿（sup-01 L1501 原文，逐字符）：CLI 工具节点——#l1Tools 末位，.sup 门控类 +
              --na:var(--a3) + 逐字文案。显示由 #canvas[data-sup="c01-cli"] #l1Tools .tool-node.sup
              的切片规则放出（s22-sup.css）；data-sup 缺席时 [data-sup] .sup 基线规则不生效，所以
              React 侧一并按 supCli 门控（缺省不渲染，l1 的既有对账不受影响）。点击仍走 onOpenTool
              ——'cli' 不在 TOOL_PANE，引擎 openTool 对它是 no-op（裁定②：CLI 不走五工具 URL 表）。 */}
          {supCli && (
            <button
              className="tool-node sup"
              data-tool="cli"
              style={{ '--na': 'var(--a3)' } as CSSProperties}
              title="CLI"
              onClick={() => onOpenTool('cli')}
            >
              <span className="ring" />
              <span className="tn-ic"><Icon id="i-terminal" /></span>
              <span className="tn-t">CLI</span>
              <span className="tn-s">agent 命令行 · 会话名 · 绕过开关</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
