// src/m3x/shell/ProjectLayer.tsx —— L1 项目星座的内容（#l1Body）：会话列 #l1Sess + 工具格 #l1Tools。
// DOM 逐元素等于 SSOT renderL1（L2178-2208）套进静态骨架 L1151-1157：
//   #l1Body > .sess-col#l1Sess（标题行「会话节点 · N」+ 每会话一个 button.big-node）
//          + div > .l1-col-t「工具节点 · 本项目」+ .tool-grid#l1Tools（每工具一个 button.tool-node）。
// 数据来自任务 1 的视图模型（ConstellationVM / ToolVM）；副标题自 R-13①（2026-12-12）按真值重排
// （files/git/board 三段后缀接真、拿不到「—」，见下方 R-13① 段）；事件层是 renderL1 的 click 绑定
// （L2194-2196 big-node → openNode、L2205-2207 tool-node → openTool）的 React 化。
//
// C18 任务 8a（sup-01 c18-l1，CP2 批准的补稿）：项目有归档会话时，#l1Sess 顶部多
// .sess-filters 四胶囊（全部 / 运行中 / 需注意 / 已归档，带 .cnt 计数，role=tablist——DOM 与
// 静态中文逐字取 sup-01 L1476-1481），归档会话以 .big-node.archived 渲染（虚线卡 + bn-restore
// 「恢复」，sup-01 L1482-1487）。渲染规则：项目没有归档会话时不渲染筛选条与归档卡——演示数据
// 因此不触发 l1.project 的结构差。胶囊过滤是组件内状态（默认「全部」；已归档视图只显示归档卡）。
//
// R-13①（2026-12-12）：工具格副标题接真——files/git/board 三段后缀由 ToolSubTruth 派生
// （withToolSubs，格式与 sup-01 设计稿句式一致），真值缺位显示「—」（规则五②）。真值来源：
// 传了 toolSubTruth（固定装置播种 sup-01 设计稿字面还原的数据；对账零取数）就直接用，否则
// useToolSubTruth 按项目自取真实出口（api.git.status / api.git.remoteStatus /
// loadGithubBoardConfig + api.githubIssues.list，全既有导出）。term/stats 与 CLI 插件节点
// 的副标题不在此机制内。DOM 结构零改动（skeleton 口径不变）——只有 .tn-s 的文本随真值变。
import { useMemo, useState, type CSSProperties } from 'react'

import { EmptySessions } from '@/m3x/shell/EmptyStates'
import { useToolSubTruth } from '@/m3x/shell/useToolSubTruth'
import { Icon } from '@/m3x/ui/Icon'
import { StatusChip } from '@/m3x/ui/StatusChip'
import { acc, withToolSubs, type AccentIndex, type ConstellationVM, type ToolSubTruth, type ToolVM } from '@/m3x/viewmodels'

/** 归档会话卡的数据形状（sup-01 c18-l1 的两张卡）。msgs 产品侧无数据源时可缺省（不渲染计数）。 */
export type ArchivedSessionCardVM = {
  id: string
  title: string
  provider: string
  icon: string
  msgs?: number
  accent: AccentIndex
}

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
  /** C18 任务 8a：本项目的归档会话（产品入口由 App 从 api.getArchivedSessions 按项目过滤）。
      非空时渲染 sess-filters 四胶囊与归档卡；缺省 / 空数组 = 无归档（不渲染，渲染规则见文件头）。 */
  archivedSessions?: ReadonlyArray<ArchivedSessionCardVM>
  /** C18 任务 8a：bn-restore → restoreSessionPure（App 接 api.restoreSession + 刷新）。 */
  onRestoreSession?: (sessionId: string) => void
  /** R-13①：副标题真值播种（固定装置 / 对账 = sup-01 设计稿字面还原的数据，零取数）。
      缺省 = 产品模式——useToolSubTruth 按项目自取真实出口，拿不到的段显示「—」。 */
  toolSubTruth?: ToolSubTruth
}

export type SessionFilter = 'all' | 'run' | 'attn' | 'archived'

// L2189：三态 statuschip——run → ok 运行中、attn → warn 需注意、其余 → off 空闲
const STATUSCHIP_TONE = { run: 'ok', attn: 'warn', idle: 'off' } as const
const STATUSCHIP_TEXT: Record<ConstellationVM['sessions'][number]['st'], string> = {
  run: '运行中',
  attn: '需注意',
  idle: '空闲',
}

// sess-filters 四胶囊（sup-01 L1477-1480 逐字：文案与 dot-ok 位置）。计数渲染时按数据算。
const FILTERS: ReadonlyArray<{ key: SessionFilter; label: string; dotOk?: boolean }> = [
  { key: 'all', label: '全部' },
  { key: 'run', label: '运行中', dotOk: true },
  { key: 'attn', label: '需注意' },
  { key: 'archived', label: '已归档' },
]

export function ProjectLayer({ project, tools, onOpenNode, onOpenTool, onNewSession, supCli, archivedSessions, onRestoreSession, toolSubTruth }: ProjectLayerProps) {
  const archived = archivedSessions ?? []
  const [filter, setFilter] = useState<SessionFilter>('all')
  // R-13①：副标题真值——播种态（固定装置）零取数直用 seed；产品态按项目自取（useToolSubTruth）。
  const subTruth = useToolSubTruth(project.id, toolSubTruth)
  const subTools = useMemo(() => withToolSubs(tools, subTruth), [tools, subTruth])
  // 过滤：全部 → 全部活动会话；运行中 / 需注意 → 按状态；已归档 → 活动卡不显示（归档卡只在此视图出现）
  const visibleSessions = filter === 'all' ? project.sessions
    : filter === 'run' ? project.sessions.filter((n) => n.st === 'run')
    : filter === 'attn' ? project.sessions.filter((n) => n.st === 'attn')
    : []
  const showArchived = archived.length > 0 && (filter === 'all' || filter === 'archived')
  const counts: Record<SessionFilter, number> = {
    all: project.sessions.length,
    run: project.sessions.filter((n) => n.st === 'run').length,
    attn: project.sessions.filter((n) => n.st === 'attn').length,
    archived: archived.length,
  }

  return (
    <div id="l1Body">
      <div className="sess-col" id="l1Sess">
        {/* C18 筛选条（sup-01 L1476-1481 逐字）：role=tablist + 四胶囊（全部 on 默认；运行中带 dot-ok）。
            .cnt 计数按数据；点击切过滤（组件内状态，aria-selected / .on 跟随）。仅在有归档会话时渲染。
            可见性备注（2026-12-12 窗口跟进批）：本元素带 .sup、设计侧只在 c18-l1 放出；产品里 8b-4a 的
            c26 在项目路由持画布级 data-sup 会触发 [data-sup] .sup 基线把本条与归档卡一并藏掉
            （R-C18-2 三连败实证）——产品侧经 o03 放出规则同放（o03-sup-coexist.css，同族外观、
            DEV-042 登记；bare 化与设计侧归一归 R3 回写批：skeleton 类列表比对要求两侧 .sup 同在）。 */}
        {archived.length > 0 && (
          <div className="sess-filters sup" role="tablist" aria-label="会话筛选">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                className={filter === f.key ? 'ppill on' : 'ppill'}
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
              >
                {f.dotOk && <span className="dot-ok" />}
                {f.label} <span className="cnt">{counts[f.key]}</span>
              </button>
            ))}
          </div>
        )}
        <div className="l1-col-t">会话节点 · {visibleSessions.length}</div>
        {visibleSessions.map((n) => (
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
        {/* C18 归档卡（sup-01 L1482-1487 逐字）：.big-node.archived 的 div（非 button，无 data-l1node /
            ring / bn-open / od-body），bn-t 不带 title 属性；bn-restore（btn btn-outlined sm）→
            onRestoreSession。跟在全部活动会话之后。可见性备注同上（o03 放出规则 + DEV-042，
            c26 持有期间由产品侧同放；R-C18-2 三连败实证的即此卡）。 */}
        {showArchived && archived.map((a) => (
          <div
            key={a.id}
            className="big-node archived sup"
            style={{ '--na': acc(a.accent) } as CSSProperties}
            title={a.title}
          >
            <span className="bn-head">
              <span className="bn-ava"><Icon id={a.icon} size={20} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="bn-t">{a.title}</span>
                <span className="bn-sub" style={{ marginTop: '4px' }}>
                  <span className="prov-chip">{a.provider}</span>
                  {a.msgs !== undefined && <span className="node-msgs">{a.msgs} 条</span>}
                  <span className="statuschip off">已归档</span>
                </span>
              </span>
              <button className="btn btn-outlined sm bn-restore" onClick={() => onRestoreSession?.(a.id)}>
                <Icon id="i-archive" size={16} />恢复
              </button>
            </span>
          </div>
        ))}
        {/* C24 空态（sup-01 L1488-1496）：#l1Sess 的末位。显示与否由
            #canvas[data-sup="c24-l1"] 的切片规则决定（supState.ts）；0 会话时它就是全部内容。
            任务 8b 预裁口径：空态卡只在活动与归档都为 0 时出现——仅有归档的项目走常态列表
            （筛选条 + 归档卡，按 c18-l1 的画法；c24-l1 的成立条件带归档计数，见 supStateFor）。 */}
        {project.sessions.length === 0 && archived.length === 0 && <EmptySessions onNewSession={onNewSession} />}
      </div>
      <div>
        <div className="l1-col-t">工具节点 · 本项目</div>
        <div className="tool-grid" id="l1Tools">
          {subTools.map((t) => (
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
              --na:var(--a3) + 逐字文案。显示由 #canvas[data-sup="c01-cli"]（与 c26 同款放出规则）
              #l1Tools .tool-node.sup 的切片规则放出（s22-sup.css）；data-sup 缺席时 [data-sup] .sup
              基线规则不生效，所以 React 侧一并按 supCli 门控（缺省不渲染，l1 的既有对账不受影响；
              产品入口由 App 传 supCli——8b-4b 起常挂）。点击仍走 onOpenTool——'cli' 自 8b-4b 起在
              TOOL_PANE（挂载方案 B 裁定 2：L1 工具格与 ⌘K 进入），引擎 openTool('cli') 落 #pane-cli。 */}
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
