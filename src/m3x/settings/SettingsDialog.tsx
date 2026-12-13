import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMcpServers } from '@/modules/mcp/hooks/useMcpServers'
import { useProviderSkills } from '@/modules/skills/hooks/useProviderSkills'
import { useRemoteAccess } from '@/modules/p2pnet-settings/useRemoteAccess'
import { useCredentialsSettings } from '@/modules/settings/hooks/useCredentialsSettings'
import { useDesktopNotifications } from '@/modules/settings/hooks/useDesktopNotifications'
import { useGitSettings } from '@/modules/settings/hooks/useGitSettings'
import { useSettingsController } from '@/modules/settings/hooks/useSettingsController'
import { useWebPush } from '@/modules/settings/hooks/useWebPush'
import { api, readApiJson } from '@/shared/api'
import { APP_VERSION } from '@/shared/constants'
import { ThemeProvider } from '@/shared/context/ThemeContext'
import { UiPreferencesProvider, useSetUiPreference, useUiPreferences } from '@/shared/context/UiPreferencesContext'
import { playChatCompletionSound } from '@/shared/utils'
import { useM3xTheme } from '@/m3x/context/M3xThemeContext'
import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import { requestConfirm } from '@/m3x/overlays/feedback'
import type { M3xTheme } from '@/m3x/theme'
import { cx } from '@/m3x/ui/cx'
import type { SettingsSupTruth } from '@/m3x/shell/supState'
import type { LLMProvider, McpProject, Project, ProviderMcpServer, SettingsMainTab } from '@/shared/types'

import { McpFormDialog, ProviderLoginDialog, SkillsAddDialog } from './innerDialogs'
import { MAIN_TAB_TO_SECTION, SECTION_TITLES, SECTION_TO_MAIN_TAB, type SettingsSectionId } from './sections'
import { useSavesFlash } from './savesFlash'
import { SettingsNav } from './SettingsNav'
import { AboutPane, AgentsPane, ApiPane, AppearPane, GitPane, NotifPane, RemotePane, SecurityPane } from './panes'
import type { AgentsPaneProps, SettingsMcpRow, SettingsSkillRow } from './panes'

// 第 7 期任务 2：设置对话框（上位计划 §7.5 任务 7.2）——DOM 对照 SSOT L1567–1672 的
// #dlgSettingsLayer（.set-nav 八个 ni[data-sec] + .set-head/.set-body 八个 data-pane）。
// 逻辑绑旧 hooks（useSettingsController 与各 tab hooks 原样），展示层按 SSOT 行词汇重画。
// 容器 = 任务 1 的 DialogLayer variant="wide"（焦点陷阱/Esc/滚动锁在那里；关闭统一走 onClose
// ——scrim、[data-dlg-close]、Esc 三通道，产品入口不摘类）。
//
// 两条路径：
// - 产品路径（不传 demo）：SettingsDialogProduct 绑 useSettingsController / useGitSettings /
//   useCredentialsSettings / useWebPush / useDesktopNotifications / useRemoteAccess / m3x 主题
//   引擎 / i18n.language / security 的 api（同 SecuritySettingsTab）。
// - 对账路径（传 demo）：固定装置专用——喂 SSOT 字面量同值演示数据、不跑真实 hooks
//   （固定装置不发任何网络请求，计划 §3.3）；产品入口永不传 demo。
//
// 注：SSOT 的 openSettings 只开层不聚焦，本组件同样无「打开自动聚焦」；分区 id ↔
// SettingsMainTab 的映射与集合相等单测在 ./sections；.saves 的 flashSave 语义在 ./savesFlash。

export type SettingsDialogDemoData = {
  /** 初始分区（八个对账状态各开一节）；缺省 agents（SSOT L1580 静态初始态）。 */
  section?: SettingsSectionId
  /** 主题卡点亮哪个（对账状态由 URL 的 theme 决定，对应设计侧 setTheme 后的 .on）。 */
  theme?: M3xTheme
}

export type SettingsDialogProps = {
  open: boolean
  /** openDialog('settings', {settingsTab}) 带的初值；重开不带参数时保持上一分区（任务 1 疑虑②口径）。 */
  initialTab?: SettingsMainTab
  onClose: () => void
  /** 令牌删除的确认走任务 5 的 requestConfirm——服务到位前由 App 暂持此回调（未接线前按钮只派发不动作）。 */
  onRequestDeleteCredential?: (credentialId: string) => void
  /** 9b-乙：项目列表（旧数据层 useProjectsState 的 Project[]）→ MCP 表单与 Skills 的项目 scope
   *  选择器（McpProject/SkillsProject 同形映射；AgentCategoryContentSection 的直通口径）。 */
  projects?: Project[]
  /** 9b-乙：设置面五状态的真值上报（supStateFor 第 11 参的 App 侧通道；关闭/卸载上报 null）。
   *  interactive/git/wsOffline 同款单写者通道——等值守卫在 App 侧（对象身份不变不重渲染）。 */
  onSettingsSup?: (truth: SettingsSupTruth | null) => void
  /** 固定装置（对账）专用演示数据；产品不传。 */
  demo?: SettingsDialogDemoData
}

// provPills 的六个 Provider（SSOT L1585–1590 的 data-prov 顺序；claude/zcode 带图标）。
const PROVIDER_PILLS: Array<{ prov: LLMProvider; label: string; icon?: string }> = [
  { prov: 'claude', label: 'Claude', icon: 'i-claude' },
  { prov: 'codex', label: 'Codex' },
  { prov: 'cursor', label: 'Cursor' },
  { prov: 'opencode', label: 'OpenCode' },
  { prov: 'zcode', label: 'ZCode', icon: 'i-zcode' },
  { prov: 'kimi', label: 'Kimi' },
]

// 「来源注入可用」行的族映射（旧壳 AgentCategoryContentSection 的 SOURCE_FAMILIES_BY_AGENT 同值：
// claude 说 anthropic 面、codex/opencode 说 openai 面、kimi 两族都吃；cursor 是 login-only、zcode
// 的模型来源消费是登记在案的顺延跟进——两者无族，永不出该行）。
const PROVIDER_SOURCE_FAMILIES: Record<LLMProvider, readonly ('anthropic' | 'openai')[] | null> = {
  claude: ['anthropic'],
  cursor: null,
  codex: ['openai'],
  opencode: ['openai'],
  kimi: ['anthropic', 'openai'],
  zcode: null,
}

/** .set-head 的 SSOT 转录（L1581）：h2#setTitle + .saves#setSaves + data-dlg-close 关闭钮。 */
function SetHead({ sec, savesShow }: { sec: SettingsSectionId; savesShow: boolean }) {
  return (
    <div className="set-head">
      <h2 id="setTitle">{SECTION_TITLES[sec]}</h2>
      <span className={cx('saves', savesShow && 'show')} id="setSaves">设置已自动保存</span>
      <button className="icon-btn" data-dlg-close="" aria-label="关闭设置"><svg className="ic"><use href="#i-close" /></svg></button>
    </div>
  )
}

/**
 * 八个 data-pane 的显隐壳。内联样式对齐 SSOT 的静态与运行时两态（评审 P1-1）：
 * - 静态初始态（agents，未经点按）：活动节无 style、其余 style="display:none"（SSOT L1583–1670 同构）；
 * - 经切换激活（SSOT L2734 的 nav 点按处理器对全部 pane 无条件重写）：活动 pane 写内联
 *   display:block、其余写 display:none——非活动 pane 的隐藏没有切片 CSS 规则可用（.set-body
 *   只有滚动/内边距两条），inline display:none 是两侧共同的机制。
 * switched 由两条路径各自维护：demo 路径按 section 预置（designSetup 已点过 nav）+ 点按置位；
 * 产品路径在 nav 点按置位（深链直开不经点按，落在静态同构侧）。
 */
function SetBody({ sec, switched, panes }: { sec: SettingsSectionId; switched: boolean; panes: Record<SettingsSectionId, React.ReactNode> }) {
  return (
    <div className="set-body" id="setBody">
      {Object.entries(panes).map(([id, node]) => (
        <div
          key={id}
          data-pane={id}
          style={id === sec ? (switched ? { display: 'block' } : undefined) : { display: 'none' }}
        >{node}</div>
      ))}
    </div>
  )
}

// ---------------- 固定装置路径（demo 数据 = SSOT 字面量同值，逐字面量转录 L1583–1671） ----------------

// R-13②：设计稿 ov.settings.agents 的演示行字面（design-X1-refine-412.html L1611-1614 / 1616-1618
// 逐字）——设计稿逐字画了的演示行，fixture 必须播种复现（skeleton 比对含元素直接文本与 data-*；
// panes.tsx 不再持有演示字面，数据供给归本路径）。来源注入 / 订阅覆盖两枚状态章同理（L1597-1599）。
const DEMO_MCP_ROWS: SettingsMcpRow[] = [
  { key: 'demo-github-mcp', icon: 'i-github', name: 'github-mcp', sub: '已连接 · 12 个工具 · scope: user', switchOn: true, switchLabel: '启用 github-mcp' },
  { key: 'demo-filesystem-mcp', icon: 'i-folder', name: 'filesystem-mcp', sub: '未启用 · scope: project', switchOn: false, switchLabel: '启用 filesystem-mcp' },
]
const DEMO_SKILL_ROWS: SettingsSkillRow[] = [
  { key: 'demo-commit-message-generator', icon: 'i-bolt', name: 'commit-message-generator', sub: '按 diff 生成 Conventional Commits', switchOn: true, switchLabel: '启用 commit-message-generator' },
  { key: 'demo-pr-reviewer', icon: 'i-bolt', name: 'pr-reviewer', sub: 'PR 评审清单', switchOn: false, switchLabel: '启用 pr-reviewer' },
]

function SettingsDialogDemo({ open, section = 'agents', theme = 'spring', onClose }: SettingsDialogDemoData & { open: boolean; onClose: () => void }) {
  const [sec, setSec] = useState<SettingsSectionId>(section)
  // 「已切换」态（SetBody 的 SSOT L2734 语义）：demo.section 非 agents = 对账 designSetup 已点过
  // nav（states.ts Step 5 原文），预置为已切换；本会话内任何 nav 点按都置位（点按处理器无条件重写
  // style，含点当前节）。
  const [switched, setSwitched] = useState(section !== 'agents')
  const [prov, setProv] = useState<string>('claude')
  const [sub, setSub] = useState<'account' | 'perm' | 'mcp' | 'skills'>('account')

  return (
    <DialogLayer id="dlgSettingsLayer" open={open} variant="wide" ariaLabel="设置" onClose={onClose}>
      <SettingsNav activeSec={sec} onChange={(next) => { setSec(next); setSwitched(true) }} />
      <div className="set-main">
        <SetHead sec={sec} savesShow={false} />
        <SetBody sec={sec} switched={switched} panes={{
          agents: (
            <AgentsPane
              pills={PROVIDER_PILLS.map((p) => ({ ...p, authed: p.prov === 'claude' }))}
              activeProv={prov}
              onProvChange={setProv}
              sub={sub}
              onSubChange={setSub}
              accountTitle="Claude"
              accountLine="登录为 user@example.dev · 订阅 Pro"
              accountAuthed
              sourceInjected
              subscriptionOverrideVariable="ANTHROPIC_API_KEY"
              mcpRows={DEMO_MCP_ROWS}
              skillRows={DEMO_SKILL_ROWS}
            />
          ),
          appear: (
            <AppearPane
              theme={theme}
              onThemePick={() => {}}
              language="zh-CN"
              onLanguageChange={() => {}}
              sort="name"
              onSortChange={() => {}}
              editor={{ wordWrap: true, showMinimap: true, lineNumbers: true, fontSizeLabel: '14px' }}
              onEditorToggle={() => {}}
              onFontSizeChange={() => {}}
            />
          ),
          git: <GitPane name="DevAnyWhere" email="dev@devanywhere.cn" onNameChange={() => {}} onEmailChange={() => {}} />,
          api: (
            <ApiPane
              tokens={[{ id: 'demo-pat', title: 'PAT ·••• 6f2a', sub: 'repo · workflow · 2027-01-01 到期' }]}
              onRequestDelete={() => {}}
              demoMode
            />
          ),
          notif: (
            <NotifPane
              desktopOn
              onDesktopToggle={() => {}}
              pushSubscribed
              onPushToggle={() => {}}
              soundOn
              onSoundToggle={() => {}}
              onSoundTest={() => {}}
              events={{ actionRequired: true, stop: true, error: true }}
              onEventToggle={() => {}}
              demoMode
            />
          ),
          remote: (
            <RemotePane
              accountSub="已登录 · 档位 Pro"
              pairSub="扫码配对 · 当前已配对 2 台设备"
              netSub="引擎 v2.4.1 · 信令 relay 正常 · 数据面 P2P"
              onLogout={() => {}}
              onShowQr={() => {}}
              onRestartEngine={() => {}}
              demoMode
            />
          ),
          security: <SecurityPane authRequired={false} isSaving={false} onToggle={() => {}} />,
          about: <AboutPane version="3.49.0" />,
        }} />
      </div>
    </DialogLayer>
  )
}

// ---------------- 产品路径（逻辑绑旧 hooks，展示层同一套） ----------------

// R-13② 产品数据桥：agents 面的真列表与真动作（useMcpServers / useProviderSkills 既有出口）。
// 挂在设置层 DialogLayer 之内——层关 = 不渲染 = 不发请求（固定装置走 demo 分支，不经过本组件，
// 「固定装置不发网络请求」纪律不变）。内层表单/添加对话框各自持有 hook 实例（innerDialogs 的
// 既有形状），落库只失效并刷新共享的模块级缓存；本实例的刷新由挂载点的 key 承担（调用方以
// 两个内层开态拼 key，开/关沿重挂 = 走 hook 自身的挂载拉取，命中的是内层实例落库后的新缓存——
// useMcpServers 的 refreshServers 未在既有出口里，规则五⑥不自行加导出）。
function AgentsPaneLive({ mcpProjects, onEditMcpRequest, ...paneProps }: Omit<AgentsPaneProps, 'mcpRows' | 'skillRows' | 'mcpPending' | 'skillsPending' | 'onEditMcp' | 'onDeleteMcp'> & {
  mcpProjects: McpProject[]
  /** 「改」：行 → 打开 MCP 表单内层对话框（editingServer 随行对象上行，McpFormDialog 预填）。 */
  onEditMcpRequest: (server: ProviderMcpServer) => void
}) {
  const activeProv = paneProps.activeProv as LLMProvider
  const mcp = useMcpServers({ selectedProvider: activeProv, currentProjects: mcpProjects })
  const skills = useProviderSkills({ selectedProvider: activeProv, currentProjects: mcpProjects })

  // 行映射（真值，规则五②）：
  // - MCP 行副文案 = transport · scope[: 项目名]（设计稿的「scope: …」措辞 + 旧壳 McpServers
  //   的 transport 徽标语义）；「已连接 · N 个工具」无逻辑层出口，不撒谎。devanywhere-* 托管行
  //   旧壳只读（isManagedServer 同谓词），不供改删。
  // - Skills 行 = command（旧壳卡片主标识）· description · scope。
  // - 启用开关：两族均无逻辑层出口，产品行不渲染（BLOCKED 申报随报告，不留假行为）。
  const serverKey = (server: ProviderMcpServer) =>
    `${server.scope}:${server.workspacePath || 'global'}:${server.name}`
  const mcpRows: SettingsMcpRow[] = mcp.servers.map((server) => {
    const managed = server.name.startsWith('devanywhere-')
    return {
      key: serverKey(server),
      name: server.name,
      sub: `${server.transport || 'stdio'} · scope: ${server.scope}${server.projectDisplayName ? ` · ${server.projectDisplayName}` : ''}`,
      editable: !managed,
      deletable: !managed,
    }
  })
  const skillRows: SettingsSkillRow[] = skills.skills.map((skill) => ({
    key: `${skill.command}:${skill.sourcePath}:${skill.projectPath || 'global'}`,
    name: skill.command || skill.name,
    sub: `${skill.description || skill.name || '—'} · scope: ${skill.scope}`,
  }))

  return (
    <AgentsPane
      {...paneProps}
      mcpRows={mcpRows}
      mcpPending={mcp.isLoading || mcp.isLoadingProjectScopes}
      onEditMcp={(key) => {
        const server = mcp.servers.find((candidate) => serverKey(candidate) === key)
        if (server) onEditMcpRequest(server)
      }}
      onDeleteMcp={(key) => {
        const server = mcp.servers.find((candidate) => serverKey(candidate) === key)
        // deleteServer 内置 requestConfirm 统一确认原语（拒绝则不删）。
        if (server) void mcp.deleteServer(server)
      }}
      skillRows={skillRows}
      skillsPending={skills.isLoading || skills.isLoadingProjectScopes}
    />
  )
}

function SettingsDialogProduct({ open, initialTab, onClose, onRequestDeleteCredential, projects, onSettingsSup }: {
  open: boolean
  initialTab?: SettingsMainTab
  onClose: () => void
  onRequestDeleteCredential?: (credentialId: string) => void
  projects?: Project[]
  onSettingsSup?: (truth: SettingsSupTruth | null) => void
}) {
  // 重开保持上一分区（SSOT 的 openSettings 不动 nav 选中态；任务 1 疑虑②口径）：控制器在每次
  // isOpen→true 时会把 activeTab 归一回 initialTab，所以把「上一分区」回喂给它——打开期间持续
  // 追踪 activeTab，外部带 tab 打开（openDialog 带 settingsTab）时 seed 跟随 prop 变化。
  // 两条转移都用渲染期受守卫的 setState（React 官方「adjusting state when a prop changes」模式，
  // 不经 effect——App.tsx l1Sticky 同款，规避 set-state-in-effect 的 React Compiler 提示）。
  const wantedInitial = initialTab ?? 'agents'
  const [seedTab, setSeedTab] = useState<SettingsMainTab>(wantedInitial)
  const [trackedInitial, setTrackedInitial] = useState<SettingsMainTab>(wantedInitial)
  const [trackedActive, setTrackedActive] = useState<SettingsMainTab | null>(null)
  const ctrl = useSettingsController({ isOpen: open, initialTab: seedTab })
  if (wantedInitial !== trackedInitial) {
    // ① 外部意图（openDialog('settings', {settingsTab}) 带初值）：seed 跟随 prop。
    setTrackedInitial(wantedInitial)
    setSeedTab(wantedInitial)
  }
  if (open && ctrl.activeTab !== trackedActive) {
    // ② 打开期间的 nav 切换：seed 记住「上一分区」，重开时控制器把它归一回 activeTab。
    setTrackedActive(ctrl.activeTab)
    setSeedTab(ctrl.activeTab)
  }

  const sec = MAIN_TAB_TO_SECTION[ctrl.activeTab]
  // nav 点按 = SSOT L2734 的点按语义（SetBody 的活动 pane 随之写内联 display:block）。深链直开
  // （initialTab 非 agents）不经点按，落在静态同构侧（活动 pane 无 style）——SSOT 无此态，视觉等价。
  const [switched, setSwitched] = useState(false)
  const onSecChange = (next: SettingsSectionId) => {
    setSwitched(true)
    ctrl.setActiveTab(SECTION_TO_MAIN_TAB[next])
  }

  // 外观：主题卡 → m3x 主题引擎的 setTheme（SSOT setTheme L2764–2768 的语义 = 写 <html data-theme>，
  // m3x 由 M3xThemeProvider 持久化到偏好存储）；语言 seg2 绑 i18n.language；排序/编辑器绑控制器。
  const { theme, setTheme } = useM3xTheme()
  const { i18n } = useTranslation()
  // C17 快速设置三键：UiPreferencesContext 的既有读写链（QuickSettingsPanelView 同款——读
  // useUiPreferences、写 useSetUiPreference；Provider 在 SettingsDialog 出口的产品分支被动挂载，
  // ThemeProvider 同款先例：m3x 产品树不挂旧壳的 Provider 树，各表面在产品分支自包）。
  const uiPreferences = useUiPreferences()
  const setUiPreference = useSetUiPreference()

  // git：useGitSettings 原样；SSOT 行提示「改动即自动保存」→ 输入变化防抖落盘（旧壳是显式保存钮，
  // m3x 无保存钮，按 SSOT 语义自动保存——首载快照之前的值不回写）。
  const { gitName, gitEmail, isLoading: gitLoading, saveGitConfig, setGitName, setGitEmail } = useGitSettings()
  const gitLoadedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!open) return
    if (gitLoading) {
      gitLoadedRef.current = null
      return
    }
    const snapshot = `${gitName}\n${gitEmail}`
    if (gitLoadedRef.current === null) {
      gitLoadedRef.current = snapshot
      return
    }
    if (snapshot === gitLoadedRef.current) return
    const timer = window.setTimeout(() => {
      gitLoadedRef.current = snapshot
      void saveGitConfig()
    }, 800)
    return () => window.clearTimeout(timer)
  }, [open, gitName, gitEmail, gitLoading, saveGitConfig])

  // api：useCredentialsSettings 原样供列表；删除确认将走任务 5 的 requestConfirm（本批先留回调），
  // 所以旧壳里带原生 confirm 弹窗的 deleteGithubCredential 不在 m3x 调用（任务 7.5 起该 hook
  // 已改调统一确认服务 requestConfirm，两壳共用）。
  const credentials = useCredentialsSettings({ confirmDeleteGithubCredentialText: '确定删除该 GitHub 令牌？' })

  // notif：偏好绑控制器（auto-save 落盘），Web Push / 桌面通道绑旧 hooks（同旧壳 Settings 的接线；
  // 退订/订阅真实动作，顺带同步 channels.webPush 与旧壳同款）。desktopConnected = 桌面通知
  // socket 通道的真实连接态（Q9 徽标的数据源，NotifPane 新 prop）。
  const prefs = ctrl.notificationPreferences
  const { isSubscribed: isPushSubscribed, subscribe: pushSubscribe, unsubscribe: pushUnsubscribe } = useWebPush()
  const { connected: desktopConnected } = useDesktopNotifications(prefs.channels.desktop)
  const toggleWebPush = async () => {
    if (isPushSubscribed) {
      await pushUnsubscribe()
      ctrl.setNotificationPreferences({ ...prefs, channels: { ...prefs.channels, webPush: false } })
    } else {
      await pushSubscribe()
      ctrl.setNotificationPreferences({ ...prefs, channels: { ...prefs.channels, webPush: true } })
    }
  }
  const setEvent = (key: 'actionRequired' | 'stop' | 'error', value: boolean) =>
    ctrl.setNotificationPreferences({ ...prefs, events: { ...prefs.events, [key]: value } })
  const setChannel = (key: 'desktop' | 'sound', value: boolean) =>
    ctrl.setNotificationPreferences({ ...prefs, channels: { ...prefs.channels, [key]: value } })

  // remote：RemoteAccessTab 的数据源 useRemoteAccess 原样（自挂载即 load）。非就绪态的行文案 SSOT
  // 未画，本批以中性占位（登记任务报告）；两步确认语义随任务 9 的 C23。
  const remote = useRemoteAccess()
  const remoteReady = remote.state.phase === 'ready'
  const accountSub = remote.state.loggedOut
    ? '未登录'
    : remote.state.account
      ? `已登录 · 档位 ${remote.state.account.plan ?? '—'}`
      : remote.state.phase === 'loading' ? '连接引擎中…' : '引擎不可用'
  const pairSub = remoteReady ? `扫码配对 · 当前已配对 ${remote.state.devices.length} 台设备` : '扫码配对'
  const netSub = remoteReady && remote.state.status
    ? `引擎 v${remote.state.status.version ?? '—'} · 信令 relay 正常 · 数据面 P2P`
    : remote.state.phase === 'loading' ? '连接引擎中…' : '引擎不可用'

  // security：SecuritySettingsTab 的同一 api（读 authRequired + 乐观翻转 + 失败回滚）。开启后的
  // 登录屏行为（P2-2 备案，CP5 议程⑪ 跟进排期原文「由 p7 任务 9b 的实现者落地时验证并钉用例」）：
  // 与旧壳 SecuritySettingsTab.handleToggle 同款——成功开启（auth_required=true）后整页重探测一次
  // （window.location.reload），否则本壳 AuthGate 持旧 user 不重探，后续 API 全线 401 = 死路；
  // 旧壳注释原文「让 needsSetup 把『仅有系统用户』算对（落 SetupForm 建号而非 LoginForm 死路，
  // 预演实测）」。关闭不 reload（门槛翻转只在开启方向）。错误呈现 SSOT 未画，静默回滚（登记任务报告）。
  const [authRequired, setAuthRequired] = useState<boolean | null>(null)
  const [authSaving, setAuthSaving] = useState(false)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    api.settings.security()
      .then((response) => readApiJson<{ success: boolean; authRequired: boolean }>(response))
      .then((payload) => {
        if (!cancelled) setAuthRequired(payload.authRequired)
      })
      .catch(() => {
        if (!cancelled) setAuthRequired(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])
  const toggleAuthRequired = async (next: boolean) => {
    const previous = authRequired
    setAuthRequired(next)
    setAuthSaving(true)
    try {
      const response = await api.settings.updateSecurity(next)
      const payload = await readApiJson<{ success: boolean; authRequired: boolean }>(response)
      setAuthRequired(payload.authRequired)
      if (payload.authRequired) {
        window.location.reload()
        return
      }
    } catch {
      setAuthRequired(previous ?? false)
    } finally {
      setAuthSaving(false)
    }
  }

  // agents：provPills 绑 providerAuthStatus（dot-ok = authenticated）；provSub 四子页签是本层 UI 态
  // （SSOT L2740–2743 的切换语义）。动作接线（9b-乙，全部消费 src/modules/** 既有出口）：
  // 登录钮 → ctrl.openLoginForProvider（useSettingsController 既有链，ProviderLoginModal 同参）；
  // 允许规则「查看」→ 揭示 ctrl.claudePermissions 的真实存储规则；模型来源「管理」→ api.modelSources.list
  // 既有只读出口的揭示（写路径无出口，登记任务报告）；「管理」（账户行）无逻辑层出口，保持 data-demo
  // 占位（BLOCKED 申报，规则五⑥不自行改逻辑层）；MCP「添加」/ Skills 拖入行 → 两个内层对话框
  // （innerDialogs.tsx，裁定 6 经 DialogLayer 承载进 #canvas）。R-13②（2026-12-12）：MCP/Skills
  // 真列表与行级改删、两枚真值状态章、账户行标题随胶囊——见 AgentsPaneLive 与上方 sourceInjected 块。
  const [activeProv, setActiveProv] = useState<LLMProvider>('claude')
  const [agentSub, setAgentSub] = useState<'account' | 'perm' | 'mcp' | 'skills'>('account')
  // R-13②（审计 K3 附带项）：账户行标题与登录态跟随 provider 胶囊（原写死「Claude」、固定取 claude）。
  const activeStatus = ctrl.providerAuthStatus[activeProv]
  const activeProvLabel = PROVIDER_PILLS.find((p) => p.prov === activeProv)?.label ?? activeProv
  const [viewRules, setViewRules] = useState(false)
  const [modelSources, setModelSources] = useState<Array<{ name: string; family: string; endpoint: string }> | undefined>(undefined)

  // 来源注入可用（R-13② 假状态章①接真）：旧壳 AgentCategoryContentSection / AccountContent 同一
  // 语义——api.modelSources.list 只读出口的注册表「族可用」（claude=anthropic、codex/opencode=openai、
  // kimi=两族；cursor/zcode 无映射，永不出该行）∧ 原生未认证（已登录时该行不出现）。读失败保持
  // 全 false——不撒谎可用。
  const [familyAvailability, setFamilyAvailability] = useState<{ anthropic: boolean; openai: boolean }>({ anthropic: false, openai: false })
  useEffect(() => {
    if (!open) return
    let cancelled = false
    api.modelSources.list()
      .then((response) => readApiJson<{ data: { sources: Array<{ anthropicBaseUrl: string | null; openaiBaseUrl: string | null }> } }>(response))
      .then((envelope) => {
        if (cancelled) return
        setFamilyAvailability({
          anthropic: envelope.data.sources.some((source) => source.anthropicBaseUrl !== null),
          openai: envelope.data.sources.some((source) => source.openaiBaseUrl !== null),
        })
      })
      .catch(() => {
        if (!cancelled) setFamilyAvailability({ anthropic: false, openai: false })
      })
    return () => {
      cancelled = true
    }
  }, [open])
  const activeFamilies = PROVIDER_SOURCE_FAMILIES[activeProv]
  const sourceInjected = activeFamilies !== null
    && activeFamilies.some((family) => familyAvailability[family])
    && activeStatus?.loading !== true
    && activeStatus?.authenticated !== true

  // 默认权限模式（设置缺口②）：SSOT 的 defPermMode select 落在「按 Provider 能力下发」的既有
  // 产品键 permissionMode-last-<provider>（useChatProviderState.ts:419 在新建会话时回读同键、按
  // provider 能力校验后作缺省模式——写进该键 = 真实的「默认权限模式」）。切换 activeProv 时重读
  // （渲染期受守卫的 setState——React 官方「adjusting state when a prop changes」模式，不经
  // effect——App.tsx l1Sticky 同款，规避 set-state-in-effect 的 React Compiler 提示）。
  const [defPermMode, setDefPermMode] = useState(() => localStorage.getItem('permissionMode-last-claude') ?? 'default')
  const [defPermProv, setDefPermProv] = useState<LLMProvider>('claude')
  if (activeProv !== defPermProv) {
    setDefPermProv(activeProv)
    setDefPermMode(localStorage.getItem(`permissionMode-last-${activeProv}`) ?? 'default')
  }
  const changeDefPermMode = (value: string) => {
    setDefPermMode(value)
    localStorage.setItem(`permissionMode-last-${activeProv}`, value)
  }

  // C22 两个内层对话框的开态（open 态在设置面持有；真值经下方 onSettingsSup 上报）。kimi 的 MCP
  // 写路径（McpServers.supportsServerWrites 同款）与 opencode/kimi 的 skills facet（旧壳
  // AgentCategoryContentSection 同一谓词）不存在，入口按同一谓词关掉——行词汇维持 SSOT 原样。
  // R-13②：editingMcpServer = agents 面真实行的「改」目标（行对象上行 → McpFormDialog 预填；
  // 「添加」恒为 null）。内层关闭时一并复位（下方 open 沿复位块）。
  const [mcpFormOpen, setMcpFormOpen] = useState(false)
  const [skillsOpen, setSkillsOpen] = useState(false)
  const [editingMcpServer, setEditingMcpServer] = useState<ProviderMcpServer | null>(null)
  const mcpProjectsList = useMemo<Array<{ projectId: string; displayName?: string; fullPath?: string; path?: string }>>(
    () => (projects ?? []).map((p) => ({ projectId: p.projectId, displayName: p.displayName, fullPath: p.fullPath, path: p.path })),
    [projects],
  )

  // C23 设备段（DevicesCard 真值）：确认中态在本层持有（RemoteAccessTab DevicesCard 同语义——
  // 垃圾桶 → 确认解绑/取消；取消即回退）。真值 deviceConfirming = confirmingDeviceId !== null。
  const [confirmingDeviceId, setConfirmingDeviceId] = useState<string | null>(null)
  const restartEngineWithConfirm = async () => {
    // Q10（批准原文）：「重启引擎」两步确认不画新 UI、用既有确认原语——requestConfirm
    // （统一反馈，useCredentialsSettings.deleteGithubCredential 同一原语）；拒绝则不动引擎。
    if (!(await requestConfirm({
      ariaLabel: '确认重启引擎',
      title: '重启引擎',
      body: '引擎将退出并由托管器拉回，进行中的连接会短暂中断。确认重启？',
      confirmLabel: '重启',
    }))) {
      return
    }
    await remote.restartEngine()
  }

  // 设置面五状态的真值上报（supStateFor 第 11 参，App 透传 useSupState）：sec/sub 用稿面 id，
  // 内层对话框开态与设备确认态如实并入；关闭时上报 null（data-sup 回到底层路由态）。等值守卫在
  // App 侧（reportSettingsSup 逐字段比较保身份）。关闭同时复位三个内层开态与设备确认态：内层
  // 对话框是设置层的兄弟节点（同一 fragment），设置层关闭时不会连带卸载，不复位会在重开时残留。
  // 三个开态的复位在渲染期做（open 沿检测——React「props 变化时调整状态」口径；跟进批
  // 2026-12-12：effect 内 setState 触发 react(set-state-in-effect)，渲染期同语义且更早落定）。
  // ctrl 成员先取局部名（exhaustive-deps 的登记手法——W1-e② App 命令 effect 同款），effect 内
  // 不再触 ctrl 本体。
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (!open) {
      setMcpFormOpen(false)
      setSkillsOpen(false)
      setEditingMcpServer(null)
      setConfirmingDeviceId(null)
    }
  }
  const activeTab = ctrl.activeTab
  const showLoginModal = ctrl.showLoginModal
  const setShowLoginModal = ctrl.setShowLoginModal
  useEffect(() => {
    if (!open) {
      setShowLoginModal(false)
      onSettingsSup?.(null)
      return
    }
    onSettingsSup?.({
      open: true,
      sec: MAIN_TAB_TO_SECTION[activeTab],
      sub: agentSub,
      providerLogin: showLoginModal,
      mcpForm: mcpFormOpen,
      skills: skillsOpen,
      deviceConfirming: confirmingDeviceId !== null,
    })
  }, [open, activeTab, agentSub, showLoginModal, mcpFormOpen, skillsOpen, confirmingDeviceId, setShowLoginModal, onSettingsSup])

  const savesShow = useSavesFlash(ctrl.saveStatus)

  return (
    <>
      <DialogLayer id="dlgSettingsLayer" open={open} variant="wide" ariaLabel="设置" onClose={onClose}>
      <SettingsNav activeSec={sec} onChange={onSecChange} />
      <div className="set-main">
        <SetHead sec={sec} savesShow={savesShow} />
        <SetBody sec={sec} switched={switched} panes={{
          agents: (
            <AgentsPaneLive
              key={`${mcpFormOpen ? 'f' : '-'}${skillsOpen ? 's' : '-'}`}
              pills={PROVIDER_PILLS.map((p) => ({ ...p, authed: ctrl.providerAuthStatus[p.prov]?.authenticated === true }))}
              activeProv={activeProv}
              onProvChange={(prov) => setActiveProv(prov as LLMProvider)}
              sub={agentSub}
              onSubChange={setAgentSub}
              accountTitle={activeProvLabel}
              accountLine={activeStatus?.authenticated ? `登录为 ${activeStatus.email ?? '…'}` : '未登录'}
              accountAuthed={activeStatus?.authenticated === true}
              sourceInjected={sourceInjected}
              subscriptionOverrideVariable={activeStatus?.subscriptionOverride?.variable}
              defPermMode={defPermMode}
              onDefPermModeChange={changeDefPermMode}
              onLogin={() => ctrl.openLoginForProvider(activeProv)}
              onViewRules={() => setViewRules((v) => !v)}
              permRules={viewRules
                ? { allowed: ctrl.claudePermissions.allowedTools, disallowed: ctrl.claudePermissions.disallowedTools }
                : undefined}
              onManageSources={() => {
                // 模型来源「管理」：api.modelSources.list 既有只读出口的揭示（真实注册表数据，
                // apiKey 不出服务端；写路径无既有出口——BLOCKED 申报只读口径）。取失败落空列表。
                void (async () => {
                  try {
                    const envelope = await readApiJson<{ data: { sources: Array<{ id: number; label: string; anthropicBaseUrl: string | null; openaiBaseUrl: string | null }> } }>(await api.modelSources.list())
                    setModelSources(envelope.data.sources.flatMap((s) => [
                      ...(s.anthropicBaseUrl ? [{ name: s.label, family: 'anthropic', endpoint: s.anthropicBaseUrl }] : []),
                      ...(s.openaiBaseUrl ? [{ name: s.label, family: 'openai', endpoint: s.openaiBaseUrl }] : []),
                    ]))
                  } catch {
                    setModelSources([])
                  }
                })()
              }}
              modelSources={modelSources}
              onAddMcp={activeProv !== 'kimi' ? () => { setEditingMcpServer(null); setMcpFormOpen(true) } : undefined}
              onAddSkill={activeProv !== 'opencode' && activeProv !== 'kimi' ? () => setSkillsOpen(true) : undefined}
              mcpProjects={mcpProjectsList}
              onEditMcpRequest={(server) => {
                setEditingMcpServer(server)
                setMcpFormOpen(true)
              }}
            />
          ),
          appear: (
            <AppearPane
              theme={theme}
              onThemePick={setTheme}
              language={i18n.language || 'en'}
              onLanguageChange={(lang) => void i18n.changeLanguage(lang)}
              sort={ctrl.projectSortOrder}
              onSortChange={ctrl.setProjectSortOrder}
              editor={{
                wordWrap: ctrl.codeEditorSettings.wordWrap,
                showMinimap: ctrl.codeEditorSettings.showMinimap,
                lineNumbers: ctrl.codeEditorSettings.lineNumbers,
                fontSizeLabel: `${ctrl.codeEditorSettings.fontSize}px`,
              }}
              onEditorToggle={(key, value) => ctrl.updateCodeEditorSetting(key, value)}
              onFontSizeChange={(label) => ctrl.updateCodeEditorSetting('fontSize', label.replace(/px$/, ''))}
              // C17 快速设置三键真值（QuickSettings 旧键，UiPreferencesProvider 的既有读写链）。
              quickSettings={{
                showRawParameters: uiPreferences.showRawParameters,
                showThinking: uiPreferences.showThinking,
                sendByCtrlEnter: uiPreferences.sendByCtrlEnter,
              }}
              onQuickSettingToggle={(key, value) => setUiPreference(key, value)}
            />
          ),
          git: (
            <GitPane
              name={gitName}
              email={gitEmail}
              onNameChange={setGitName}
              onEmailChange={setGitEmail}
            />
          ),
          api: (
            <ApiPane
              tokens={credentials.githubCredentials.map((c) => ({ id: c.id, title: c.credential_name, sub: c.description || c.created_at }))}
              // 删除走既有确认原语（useCredentialsSettings.deleteGithubCredential 内置 requestConfirm，
              // 任务 7.5 起）；显式回调 prop 优先（既有测试通道不变），产品（App 不传）落真删除。
              onRequestDelete={(id) => {
                if (onRequestDeleteCredential) onRequestDeleteCredential(id)
                else void credentials.deleteGithubCredential(id)
              }}
              onAddClick={() => credentials.setShowNewGithubForm(true)}
              showAddForm={credentials.showNewGithubForm}
              newToken={{ name: credentials.newGithubName, token: credentials.newGithubToken, description: credentials.newGithubDescription }}
              onNewTokenChange={(key, value) => {
                if (key === 'name') credentials.setNewGithubName(value)
                else if (key === 'token') credentials.setNewGithubToken(value)
                else credentials.setNewGithubDescription(value)
              }}
              onAddSubmit={() => void credentials.createGithubCredential()}
              onAddCancel={credentials.cancelNewGithubForm}
            />
          ),
          notif: (
            <NotifPane
              desktopOn={prefs.channels.desktop}
              onDesktopToggle={(value) => setChannel('desktop', value)}
              pushSubscribed={isPushSubscribed}
              onPushToggle={() => void toggleWebPush()}
              soundOn={prefs.channels.sound}
              onSoundToggle={(value) => setChannel('sound', value)}
              onSoundTest={() => void playChatCompletionSound({ force: true })}
              events={prefs.events}
              onEventToggle={setEvent}
              // Q9 通知徽标：桌面通知 socket 通道的真实连接态（useDesktopNotifications connected）。
              desktopConnected={desktopConnected}
            />
          ),
          remote: (
            <RemotePane
              accountSub={accountSub}
              pairSub={pairSub}
              netSub={netSub}
              onLogout={() => void remote.logout()}
              onShowQr={() => void remote.issuePairTicket()}
              onRestartEngine={() => void restartEngineWithConfirm()}
              // C23 设备段：useRemoteAccess 的设备列表真实数据（DevicesCard 同语义的行内两步确认）。
              devices={remoteReady ? remote.state.devices : undefined}
              selfDeviceId={remote.state.selfDeviceId}
              confirmingDeviceId={confirmingDeviceId}
              onConfirmPress={(deviceId) => setConfirmingDeviceId(deviceId)}
              onDeviceUnbind={(deviceId) => {
                setConfirmingDeviceId(null)
                void remote.unbindDevice(deviceId)
              }}
              onDeviceCancel={() => setConfirmingDeviceId(null)}
            />
          ),
          security: <SecurityPane authRequired={authRequired} isSaving={authSaving} onToggle={(next) => void toggleAuthRequired(next)} />,
          about: <AboutPane version={APP_VERSION} />,
        }} />
      </div>
    </DialogLayer>
    {/* C22 三个内层对话框（裁定 6：经 DialogLayer 承载进 #canvas；叠层 Esc 栈顶先关 = Q8 取 a；
        开态真值经上方 onSettingsSup 上报，data-sup 的 c22-* 登记只作对账契约）。 */}
    <ProviderLoginDialog
      open={ctrl.showLoginModal}
      provider={ctrl.loginProvider || 'claude'}
      onComplete={ctrl.handleLoginComplete}
      onClose={() => ctrl.setShowLoginModal(false)}
    />
    <McpFormDialog open={mcpFormOpen} provider={activeProv} projects={mcpProjectsList} editingServer={editingMcpServer} onClose={() => setMcpFormOpen(false)} />
    <SkillsAddDialog open={skillsOpen} provider={activeProv} projects={mcpProjectsList} onClose={() => setSkillsOpen(false)} />
    </>
  )
}

export function SettingsDialog({ open, initialTab, onClose, onRequestDeleteCredential, projects, onSettingsSup, demo }: SettingsDialogProps) {
  if (demo) {
    // 对账路径：不跑任何真实 hooks（固定装置不发网络请求）；open 透传（API 语义与产品路径一致
    // ——评审 P3-②：open=false 不渲染，固定装置恒传 true 不受影响）；关闭通道与产品同一容器语义。
    return <SettingsDialogDemo open={open} section={demo.section} theme={demo.theme} onClose={onClose} />
  }
  // 产品路径：useSettingsController 内部消费旧壳 ThemeContext（isDarkMode/toggleDarkMode 仅透传），
  // 新壳不挂旧 ThemeProvider——此处包一层被动挂载的 ThemeProvider（只读既有偏好、不写偏好库；它会
  // 按偏好给 <html> 加/摘 .dark 类、改状态栏 / theme-color 两个 meta，可见面为零——理由见 App.tsx 的
  // 供给说明；真正落库的 setThemeMode/toggleDarkMode 在 m3x 无调用方）。
  // UiPreferencesProvider 同款被动挂载（9b-乙）：C17 三键读 useUiPreferences / 写 useSetUiPreference
  // （QuickSettingsPanelView 同一链；挂载本身只读既有偏好，写入经 writeUserPreference 落 auth.db——
  // 与旧壳 QuickSettings 同一持久化通道）。
  return (
    <ThemeProvider>
      <UiPreferencesProvider>
        <SettingsDialogProduct
          open={open}
          initialTab={initialTab}
          onClose={onClose}
          onRequestDeleteCredential={onRequestDeleteCredential}
          projects={projects}
          onSettingsSup={onSettingsSup}
        />
      </UiPreferencesProvider>
    </ThemeProvider>
  )
}
