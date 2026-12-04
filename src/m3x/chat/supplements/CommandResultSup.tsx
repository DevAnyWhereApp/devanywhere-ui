// src/m3x/chat/supplements/CommandResultSup.tsx —— 补稿 C04 命令结果弹窗三屏（批 10a：批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 #dlgCmdHelp / #dlgCmdStatus / #dlgCmdModels 段，
// 2026-12-04 用户整体批准，已迁入 sup-01——DOM 契约与静态中文以 sup-01 迁入段为准，
// chatSupplements.test.tsx 的手抄常量同文钉死）。三个层壳 .dialog-layer.sup 常挂、零内部开合
// 状态：可见性由 #canvas[data-sup="c04-help|c04-status|c04-models"] 的切片规则放出（sup-01 同
// 机制）。逻辑锚点（数据形状，只读，禁改）：src/modules/chat/modals/CommandResultModal.tsx ——
// HelpContent（HelpCommandData.commands，锚点缺省回退 FALLBACK_COMMANDS 6 项，草案演示 8 项含
// project 的 /review；content/format 字段锚点未用，本组件同样不渲染——批准疑虑落定）、
// StatusContent（StatusCommandData：pid/packageName/version/uptime/provider/model/nodeVersion/
// platform/memoryUsage.rssMb；旧代码 4 列 MetricCard 的窄列折行问题按草案落定为 .set-row 2 列网格）、
// ModelsContent（ModelCommandData + providerModelCatalog + onSelectProviderModel：当前模型条 +
// showSearch = options > 6 + 2 列选卡 label/value/description/isCustom/当前选中态）。Q7（批准落定）：
// PROVIDER_LABELS 补齐 6 项（锚点 4 项）。Q2：无任何推理力度字段（锚点读而未渲染，留白不造 UI）。
// 组件零样式（样式全在 s22-sup 切片）；演示值 = 草案静态样例作缺省 props，产品接线传真实数据。
import type { LLMProvider } from '@/shared/types'

// Q7（批准落定）：补齐 zcode/kimi（锚点 PROVIDER_LABELS 只有 4 项）。
export const PROVIDER_LABELS: Record<LLMProvider, string> = {
  claude: 'Claude',
  cursor: 'Cursor',
  codex: 'Codex',
  opencode: 'OpenCode',
  zcode: 'ZCode',
  kimi: 'Kimi',
}

/** /help 命令卡（锚点 HelpCommandData.commands 的消费形状：name + namespace + description；
 * keywords = data-cmd 的可检索摘要——草案里它与展示文案 description 是两个字段，/review 两者措辞不同）。 */
export type HelpCommand = { name: string; namespace: string; description: string; keywords: string }

/** /status 数据（锚点 StatusCommandData 同形状，扁平化 memoryUsage.rssMb）。 */
export type StatusDatum = {
  pid: number
  packageName: string
  version: string
  uptime: string
  provider: LLMProvider
  model: string
  nodeVersion: string
  platform: string
  rssMb: number
}

/** /models 选卡（锚点 providerModelCatalog OPTIONS + isCustom/当前态；keywords = data-mkey 的可检索键）。 */
export type ProviderModelOptionSup = {
  value: string
  title: string
  description: string
  keywords: string
  custom?: boolean
}

// 草案静态样例：8 张命令卡（7 张 builtin + /review project）；namespace → 徽标映射 builtin=off / project=ok。
// keywords 照草案 data-cmd 第三段逐字（与 description 措辞可不同——锚点的检索键与展示文案本就两路）。
const DEMO_COMMANDS: ReadonlyArray<HelpCommand> = [
  { name: '/models', namespace: 'builtin', description: '浏览当前提供者可用的模型，或打开模型库管理自定义模型。', keywords: '浏览当前提供者可用的模型' },
  { name: '/cost', namespace: 'builtin', description: '查看当前会话的 Token 用量与费用明细。', keywords: '查看当前会话的 Token 用量' },
  { name: '/status', namespace: 'builtin', description: '查看运行时、版本、提供者和环境状态。', keywords: '查看运行时、版本、提供者和环境状态' },
  { name: '/memory', namespace: 'builtin', description: '打开项目的 CLAUDE.md 记忆文件。', keywords: '打开项目的 CLAUDE.md 记忆文件' },
  { name: '/config', namespace: 'builtin', description: '打开设置和配置。', keywords: '打开设置和配置' },
  { name: '/help', namespace: 'builtin', description: '显示命令文档和语法。', keywords: '显示命令文档和语法' },
  { name: '/compact', namespace: 'builtin', description: '压缩当前会话上下文，释放 Token 窗口。', keywords: '压缩当前会话上下文' },
  { name: '/review', namespace: 'project', description: '评审当前分支改动并给出风险检查清单。', keywords: '评审当前工作区变更' },
]
const NAMESPACE_CHIP: Record<string, string> = { builtin: 'off', project: 'ok' }

// 草案静态样例（锚点 StatusContent 的字段逐一对位）。
const DEMO_STATUS: StatusDatum = {
  pid: 48291,
  packageName: 'devanywhere',
  version: 'v3.49.0',
  uptime: '2h 18m',
  provider: 'claude',
  model: 'claude-sonnet-4-5',
  nodeVersion: 'v22.14.0',
  platform: 'darwin (arm64)',
  rssMb: 148,
}

// 草案静态样例：7 个可选模型（2 项自定义；当前选中 claude-sonnet-4-5；> 6 → 搜索框在场）。
const DEMO_MODELS: ReadonlyArray<ProviderModelOptionSup> = [
  { value: 'claude-sonnet-4-5', title: 'Claude Sonnet 4.5', description: '默认 · 编码与推理均衡', keywords: 'claude sonnet 4.5 claude-sonnet-4-5 默认 编码与推理均衡' },
  { value: 'claude-opus-4-1', title: 'Claude Opus 4.1', description: '深度复杂任务 · 推理最强', keywords: 'claude opus 4.1 claude-opus-4-1 深度复杂任务 推理最强' },
  { value: 'claude-haiku-4-5', title: 'Claude Haiku 4.5', description: '轻量快速 · 极低延迟', keywords: 'claude haiku 4.5 claude-haiku-4-5 轻量快速 极低延迟' },
  { value: 'claude-sonnet-4-6', title: 'Gateway Sonnet', description: '自定义网关模型', keywords: 'gateway sonnet claude-sonnet-4-6 自定义', custom: true },
  { value: 'claude-haiku-4-5-gw', title: 'Gateway Haiku', description: '自定义快速网关模型', keywords: 'gateway haiku claude-haiku-4-5-gw 自定义', custom: true },
  { value: 'claude-sonnet-4-20250514', title: 'Claude Sonnet 4', description: '上一代稳定版', keywords: 'claude sonnet 4 claude-sonnet-4-20250514 上一代稳定版' },
  { value: 'claude-3-7-sonnet-20250219', title: 'Claude 3.7 Sonnet', description: '兼容旧工作流', keywords: 'claude 3.7 sonnet claude-3-7-sonnet-20250219 兼容旧工作流' },
]

// /status 八行指标（锚点 StatusCommandData 字段 → .set-row 的 icon/标签/值形态）。
// kind：mono = 右列 .mono 文本；chip = 右列 statuschip（版本 ok+mono、提供者 prim=提供者标签）。
const STATUS_ROWS: ReadonlyArray<{ icon: string; label: string; kind: 'mono' | 'chip-ok-mono' | 'chip-prim' }> = [
  { icon: 'i-layers', label: '包名', kind: 'mono' },
  { icon: 'i-check-circle', label: '版本', kind: 'chip-ok-mono' },
  { icon: 'i-clock', label: '运行时长', kind: 'mono' },
  { icon: 'i-network', label: '提供者', kind: 'chip-prim' },
  { icon: 'i-sparkles', label: '模型', kind: 'mono' },
  { icon: 'i-terminal', label: 'Node.js', kind: 'mono' },
  { icon: 'i-desktop', label: '平台', kind: 'mono' },
  { icon: 'i-stats', label: '内存', kind: 'mono' },
]

const statusValue = (s: StatusDatum, label: string): string => {
  switch (label) {
    case '包名': return s.packageName
    case '版本': return s.version
    case '运行时长': return s.uptime
    case '提供者': return PROVIDER_LABELS[s.provider]
    case '模型': return s.model
    case 'Node.js': return s.nodeVersion
    case '平台': return s.platform
    default: return `${s.rssMb} MB RSS`
  }
}

type CommandResultSupProps = {
  /** /help 命令卡（锚点 HelpCommandData.commands）；缺省草案 8 项样例。 */
  commands?: ReadonlyArray<HelpCommand>
  /** /status 数据（锚点 StatusCommandData）；缺省草案样例（pid 48291 / v3.49.0 / 148 MB RSS）。 */
  status?: StatusDatum
  /** /models 的提供者（锚点 activeProvider；提供者标签经 PROVIDER_LABELS 派生）。 */
  activeProvider?: LLMProvider
  /** 当前模型（锚点 activeProviderModel；选中态 sel/aria-selected/ck/tag 由它派生）。 */
  activeModel?: string
  /** 可选模型（锚点 providerModelCatalog 的 OPTIONS 展平）；缺省草案 7 项样例；> 6 显示搜索框。 */
  models?: ReadonlyArray<ProviderModelOptionSup>
  onClose?: () => void
  onSelectModel?: (value: string) => void
  /** 「管理模型」→ 就地切入 C03 模型库（锚点 ModelsContent 的同款跳转语义）。 */
  onManageModels?: () => void
}

export function CommandResultSup({
  commands = DEMO_COMMANDS,
  status = DEMO_STATUS,
  activeProvider = 'claude',
  activeModel = 'claude-sonnet-4-5',
  models = DEMO_MODELS,
  onClose,
  onSelectModel,
  onManageModels,
}: CommandResultSupProps) {
  const providerLabel = PROVIDER_LABELS[activeProvider]
  return (
    <>
      {/* ===== /help（c04-help）：命令搜索 + 语法侧栏 ===== */}
      <div className="dialog-layer sup" id="dlgCmdHelp">
        <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
        <div className="dlg wide" role="dialog" aria-modal="true" aria-label="帮助与快捷键">
          <div className="set-main">
            <div className="set-head">
              <span className="dlg-ic"><svg className="ic"><use href="#i-slash" /></svg></span>
              <div className="dlg-head-text">
                <span className="dlg-eyebrow">命令中心</span>
                <h2>/help · 帮助与快捷键</h2>
                <div className="dlg-sub">无需离开聊天即可搜索内置命令、语法模式和命令用法。</div>
              </div>
              <button className="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭" onClick={onClose}><svg className="ic s20"><use href="#i-close" /></svg></button>
            </div>

            <div className="set-body">
              <div className="cmd-help-grid">
                <div className="cmd-help-main">
                  <div className="sup-search">
                    <svg className="ic"><use href="#i-search" /></svg>
                    <input className="tfield" id="helpSearch" placeholder="筛选命令…" aria-label="筛选命令" />
                  </div>

                  <div className="cmd-cards" id="helpCards">
                    {commands.map((c) => (
                      <div className="cmd-card" key={c.name} data-cmd={`${c.name} ${c.namespace} ${c.keywords}`}>
                        <div className="cmd-card-top"><code className="cmd-name">{c.name}</code><span className={`statuschip ${NAMESPACE_CHIP[c.namespace] ?? 'off'}`}>{c.namespace}</span></div>
                        <p className="cmd-desc">{c.description}</p>
                      </div>
                    ))}
                  </div>
                  <div className="cmd-empty" id="helpEmpty">没有匹配该筛选条件的命令。</div>
                </div>

                <aside className="cmd-aside" aria-label="命令语法与提示">
                  <div className="cmd-tip-card">
                    <div className="cmd-tip-t"><svg className="ic"><use href="#i-terminal" /></svg>语法</div>
                    <div><code>/command arg1 arg2</code></div>
                    <div><code>$ARGUMENTS</code> 传递全部参数。</div>
                    <div><code>$1</code>、<code>$2</code> 传递位置参数。</div>
                    <div><code>@file</code> 引入文件内容。</div>
                  </div>
                  <div className="cmd-tip-card prim">
                    <div className="cmd-tip-t"><svg className="ic"><use href="#i-sparkles" /></svg>快捷提示</div>
                    <p>在输入框键入 <code>/</code> 打开命令面板，然后用方向键和 <span className="kbd">Enter</span> 执行命令。</p>
                  </div>
                </aside>
              </div>
            </div>

            <div className="cmd-foot">
              <span className="cmd-foot-tip"><svg className="ic"><use href="#i-info" /></svg><span>按 Esc 关闭弹窗。</span></span>
              <button className="btn btn-filled sm" type="button" data-dlg-close="" onClick={onClose}>关闭</button>
            </div>
          </div>
        </div>
      </div>

      {/* ===== /status（c04-status）：运行时健康横幅 + 2 列指标网格 ===== */}
      <div className="dialog-layer sup" id="dlgCmdStatus">
        <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
        <div className="dlg wide cmd-dlg-auto" role="dialog" aria-modal="true" aria-label="系统状态">
          <div className="set-main">
            <div className="set-head">
              <span className="dlg-ic"><svg className="ic"><use href="#i-history" /></svg></span>
              <div className="dlg-head-text">
                <span className="dlg-eyebrow">运行时健康</span>
                <h2>/status · 系统状态</h2>
                <div className="dlg-sub">版本、提供者、运行时和环境详情，一屏掌握。</div>
              </div>
              <button className="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭" onClick={onClose}><svg className="ic s20"><use href="#i-close" /></svg></button>
            </div>

            <div className="set-body">
              <div className="cmd-health" role="status">
                <div className="cmd-health-l">
                  <span className="cmd-health-dot" aria-hidden="true"></span>
                  <div>
                    <div className="cmd-health-t">运行时在线</div>
                    {/* 单一模板串 = 单一文本节点：JSX 内嵌插值会把文本拆成多节点，节点边界的
                        排版累积会引入 1/64px 级宽差（W2 首差实证，2026-12-05）——凡字串中带插值
                        的静态文本一律整串求值（cmd-health-s / 当前模型条 rs 两处，其余皆字面量）。 */}
                    <div className="cmd-health-s">{`进程 #${status.pid} 响应正常`}</div>
                  </div>
                </div>
                <span className="statuschip ok">正常</span>
              </div>

              <div className="cmd-metrics">
                {STATUS_ROWS.map(({ icon, label, kind }) => (
                  <div className="set-row" key={label}>
                    <span className="ic-l"><svg className="ic"><use href={`#${icon}`} /></svg></span>
                    <span className="rt"><span className="rn">{label}</span></span>
                    {kind === 'chip-ok-mono'
                      ? <span className="statuschip ok mono">{statusValue(status, label)}</span>
                      : kind === 'chip-prim'
                        ? <span className="statuschip prim">{statusValue(status, label)}</span>
                        : <span className="mono">{statusValue(status, label)}</span>}
                  </div>
                ))}
              </div>
            </div>

            <div className="cmd-foot">
              <span className="cmd-foot-tip"><svg className="ic"><use href="#i-info" /></svg><span>按 Esc 关闭弹窗。</span></span>
              <button className="btn btn-filled sm" type="button" data-dlg-close="" onClick={onClose}>关闭</button>
            </div>
          </div>
        </div>
      </div>

      {/* ===== /models（c04-models）：当前模型条 + 搜索 + 2 列选卡 ===== */}
      <div className="dialog-layer sup" id="dlgCmdModels">
        <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
        <div className="dlg wide" role="dialog" aria-modal="true" aria-label="选择模型">
          <div className="set-main">
            <div className="set-head">
              <span className="dlg-ic"><svg className="ic"><use href="#i-sparkles" /></svg></span>
              <div className="dlg-head-text">
                <span className="dlg-eyebrow">模型选择</span>
                <h2>/models · 选择模型</h2>
                <div className="dlg-sub">选择此提供者应使用的模型。</div>
              </div>
              <button className="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭" onClick={onClose}><svg className="ic s20"><use href="#i-close" /></svg></button>
            </div>

            <div className="set-body cmd-models-body">
              <div className="set-row cmd-active-bar">
                <span className="ic-l"><svg className="ic"><use href={`#i-${activeProvider}`} /></svg></span>
                <span className="rt">
                  <span className="rs">{`当前模型 · ${providerLabel}`}</span>
                  <span className="rn mono" id="cmdActiveModel">{activeModel}</span>
                </span>
                <button className="btn btn-outlined sm" type="button" id="cmdManageModelsBtn" onClick={onManageModels}><svg className="ic s16"><use href="#i-add" /></svg>管理模型</button>
              </div>

              {/* showSearch（锚点 availableOptions.length > 6）：选项多于 6 个才出搜索框。 */}
              {models.length > 6 && (
                <div className="sup-search">
                  <svg className="ic"><use href="#i-search" /></svg>
                  <input className="tfield" id="modelSearch" placeholder={`搜索 ${providerLabel} 模型…`} aria-label={`搜索 ${providerLabel} 模型`} />
                </div>
              )}

              <div className="cmd-model-grid" id="cmdModelGrid" role="listbox" aria-label="可选模型列表">
                {models.map((o) => {
                  const current = o.value === activeModel
                  return (
                    <button
                      key={o.value}
                      className={`cmd-mopt${current ? ' sel' : ''}`}
                      type="button"
                      role="option"
                      aria-selected={current ? 'true' : 'false'}
                      data-mval={o.value}
                      data-mkey={o.keywords}
                      onClick={() => onSelectModel?.(o.value)}
                    >
                      <span className="cmd-mopt-top">
                        <span className="cmd-mopt-title" title={o.title}>{o.title}</span>
                        <span className="cmd-mopt-r">{current ? <svg className="ic ck"><use href="#i-check" /></svg> : o.custom ? <span className="statuschip ok">自定义</span> : null}</span>
                      </span>
                      <span className="cmd-mopt-id">{o.value}</span>
                      <span className="cmd-mopt-desc">{o.description}</span>
                      {current && <span className="cmd-mopt-tag">当前选中</span>}
                    </button>
                  )
                })}
              </div>
              <div className="cmd-empty" id="modelEmpty">没有匹配该搜索条件的模型。</div>

              <p className="cmd-hint" id="cmdModelHint">您的选择将保存在本次会话中，并作为新聊天的默认设置。</p>
            </div>

            <div className="cmd-foot">
              <span className="cmd-foot-tip"><svg className="ic"><use href="#i-info" /></svg><span>按 Esc 关闭弹窗。</span></span>
              <button className="btn btn-filled sm" type="button" data-dlg-close="" onClick={onClose}>关闭</button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
