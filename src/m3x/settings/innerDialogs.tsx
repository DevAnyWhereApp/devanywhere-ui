import { useState } from 'react'

import ProviderLoginModal from '@/modules/provider-auth/ProviderLoginModal'
import { useMcpServers } from '@/modules/mcp/hooks/useMcpServers'
import McpServerFormModal from '@/modules/mcp/McpServerFormModal'
import ProviderSkills from '@/modules/skills/ProviderSkills'
import type { LLMProvider, McpProject, ProviderMcpServer, SkillsProject } from '@/shared/types'
import { DialogLayer } from '@/m3x/overlays/DialogLayer'

// 9b-乙（2026-12-11）：C22 三个内层对话框的产品通道（批准草案 design-X1-412-sup-01-draft-c17-c23.html，
// GATE-RECORD p7 任务 9a 行【12-06 预裁】Q4–Q8）。裁定 6（GATE-RECORD「12-10 控制者拍板」）：
// 旧组件挂页面最外层、补稿要求在 #canvas 内 → 新壳内经 DialogLayer 承载，沿用「Issue 详情并到
// overlays 版」先例，旧组件本身不改（入口切换时退役）。三个对话框都由 DialogLayer 挂进 #canvas
// （设置对话框的 App 挂载点在 CanvasRoot 内）：叠层 Esc（栈顶先关 = Q8 取 a，CP5 议程⑩机制）、
// 焦点陷阱与滚动锁都由 DialogLayer 承担；内层的可见性由 React open 态渲染（c20 两态同款口径——
// 「弹窗本体可见性不依赖 data-sup」），data-sup 的 c22-* 登记只作对账契约（supStateFor 第 11 参）。
// 产品的内层 DOM 不带 .sup 系列类（c15 chip ③ 类名归一先例）。
// 逻辑出口全部为 src/modules/** 既有导出（规则五⑥，零逻辑层改动；唯一授权例外 = McpServerFormModal
// 的 container prop，裁定 6 预授权的「挂载容器」出口）：
//   ProviderLoginDialog → ProviderLoginModal（Q5 批准原文：产品接真交互终端，同其 StandaloneShell；
//     命令随 Provider 变化 = 组件内 getProviderCommand 既有逻辑）；
//   McpFormDialog       → useMcpServers.submitForm（既有增改出口）+ McpServerFormModal（container
//     prop 指进 DialogLayer 的宿主节点——组件本体 createPortal(document.body) 会逃出 #canvas）；
//   SkillsAddDialog     → ProviderSkills（既有添加链：useProviderSkills.addSkills；Q7 取 A——
//     底层 Skills 子页签维持 sup-01 既有段，本对话框承载完整既有组件）。
// 三个对话框挂载点在开合之间保持挂载（DialogLayer 的关闭还焦靠 open true→false 的 effect；
// IssueDialog 同款口径）；open=false 时 DialogLayer 与内层宿主都不渲染任何 DOM。

/** C22-a：Provider 登录内层对话框（#dlgProviderLogin）。Host ProviderLoginModal 不改本体——
 *  它自带标题/关闭钮与 StandaloneShell 交互终端，DialogLayer 提供 #canvas 承载与 Esc/焦点/
 *  滚动锁三件套（其遮罩在 .dlg 之上照常工作：fixed 相对包含块解析，与旧壳同构）。 */
export function ProviderLoginDialog({ open, provider, onComplete, onClose }: {
  open: boolean
  provider: LLMProvider
  onComplete?: (exitCode: number) => void
  onClose: () => void
}) {
  return (
    <DialogLayer id="dlgProviderLogin" open={open} variant="wide" ariaLabel="Provider 登录" onClose={onClose}>
      {/* key 随 provider 重挂（旧壳 Settings.tsx 同款）：换 Provider 重跑登录命令。 */}
      {open && <ProviderLoginModal key={provider} isOpen provider={provider} onComplete={onComplete} onClose={onClose} />}
    </DialogLayer>
  )
}

/** C22-b：MCP 表单内层对话框（#dlgMcpForm）。宿主节点经 render 期回调 ref 建立（首次 commit
 *  前节点不存在，portal 目标晚一拍挂上）；McpServerFormModal 的表单逻辑（useMcpServerForm）
 *  与提交链（useMcpServers.submitForm = 既有增改出口）原样。R-13②：editingServer 可选上行
 *  （agents 面真实行的「改」；缺省 null = 添加——既有调用点零变化）。 */
export function McpFormDialog({ open, provider, projects, editingServer = null, onClose }: {
  open: boolean
  provider: LLMProvider
  projects: McpProject[]
  editingServer?: ProviderMcpServer | null
  onClose: () => void
}) {
  return (
    <DialogLayer id="dlgMcpForm" open={open} variant="wide" ariaLabel={editingServer ? '编辑 MCP 服务器' : '添加 MCP 服务器'} onClose={onClose}>
      {open && <McpFormInner key={editingServer ? `${editingServer.scope}:${editingServer.workspacePath || 'global'}:${editingServer.name}` : 'add'} provider={provider} projects={projects} editingServer={editingServer} onClose={onClose} />}
    </DialogLayer>
  )
}

function McpFormInner({ provider, projects, editingServer, onClose }: {
  provider: LLMProvider
  projects: McpProject[]
  editingServer: ProviderMcpServer | null
  onClose: () => void
}) {
  // 既有增改出口（useMcpServers）：submitForm 落库 + 缓存失效 + 刷新；kimi 的写路径被服务端
  // facet 拒绝（McpServers.supportsServerWrites 同款只读口径），入口在 SettingsDialogProduct
  // 已按同一谓词关掉。
  const mcp = useMcpServers({ selectedProvider: provider, currentProjects: projects })
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  return (
    <>
      {/* display:contents 的宿主节点：McpServerFormModal 经 container prop portal 到这里
          （裁定 6 预授权的「挂载容器」prop）——DOM 落在 #canvas 内的 .dlg 之下，不逃 document.body。 */}
      <div
        ref={(node) => {
          setHost((previous) => (previous === node ? previous : node))
        }}
        style={{ display: 'contents' }}
      />
      {host && (
        <McpServerFormModal
          provider={provider}
          mode="provider"
          editingServer={editingServer}
          currentProjects={projects}
          container={host}
          onClose={onClose}
          onSubmit={async (formData, editing) => {
            await mcp.submitForm(formData, editing)
            onClose()
          }}
        />
      )}
    </>
  )
}

const SKILL_PROVIDER_NAMES: Record<LLMProvider, string> = {
  claude: 'Claude',
  codex: 'Codex',
  cursor: 'Cursor',
  opencode: 'OpenCode',
  kimi: 'Kimi',
  zcode: 'ZCode',
}

/** C22-c：Skills 添加内层对话框（#dlgSkills）。Host ProviderSkills 不改本体——上传/安装链
 *  （useProviderSkills.addSkills，≤30MB/500 文件守卫在组件内）原样；Q7 取 A：底层 Skills
 *  子页签维持 sup-01 既有段，添加入口 = 拖入行点击。opencode/kimi 无 skills facet（旧壳
 *  AgentCategoryContentSection 同一谓词），入口不开放。 */
export function SkillsAddDialog({ open, provider, projects, onClose }: {
  open: boolean
  provider: LLMProvider
  projects: SkillsProject[]
  onClose: () => void
}) {
  return (
    <DialogLayer id="dlgSkills" open={open} variant="wide" ariaLabel={`添加 ${SKILL_PROVIDER_NAMES[provider]} 技能`} onClose={onClose}>
      {open && (
        <div style={{ padding: 16, overflow: 'auto' }}>
          <div className="set-head">
            <h2>添加 {SKILL_PROVIDER_NAMES[provider]} 技能</h2>
            <button className="icon-btn" data-dlg-close="" aria-label="关闭添加技能对话框"><svg className="ic"><use href="#i-close" /></svg></button>
          </div>
          <ProviderSkills selectedProvider={provider} currentProjects={projects} />
        </div>
      )}
    </DialogLayer>
  )
}
