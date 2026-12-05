import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useRemoteAccess } from '@/modules/p2pnet-settings/useRemoteAccess'
import { useCredentialsSettings } from '@/modules/settings/hooks/useCredentialsSettings'
import { useDesktopNotifications } from '@/modules/settings/hooks/useDesktopNotifications'
import { useGitSettings } from '@/modules/settings/hooks/useGitSettings'
import { useSettingsController } from '@/modules/settings/hooks/useSettingsController'
import { useWebPush } from '@/modules/settings/hooks/useWebPush'
import { api, readApiJson } from '@/shared/api'
import { APP_VERSION } from '@/shared/constants'
import { ThemeProvider } from '@/shared/context/ThemeContext'
import { playChatCompletionSound } from '@/shared/utils'
import { useM3xTheme } from '@/m3x/context/M3xThemeContext'
import { DialogLayer } from '@/m3x/overlays/DialogLayer'
import type { M3xTheme } from '@/m3x/theme'
import { cx } from '@/m3x/ui/cx'
import type { LLMProvider, SettingsMainTab } from '@/shared/types'

import { MAIN_TAB_TO_SECTION, SECTION_TITLES, SECTION_TO_MAIN_TAB, type SettingsSectionId } from './sections'
import { useSavesFlash } from './savesFlash'
import { SettingsNav } from './SettingsNav'
import { AboutPane, AgentsPane, ApiPane, AppearPane, GitPane, NotifPane, RemotePane, SecurityPane } from './panes'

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
              accountLine="登录为 user@example.dev · 订阅 Pro"
              accountAuthed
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

function SettingsDialogProduct({ open, initialTab, onClose, onRequestDeleteCredential }: {
  open: boolean
  initialTab?: SettingsMainTab
  onClose: () => void
  onRequestDeleteCredential?: (credentialId: string) => void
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
  // 退订/订阅真实动作，顺带同步 channels.webPush 与旧壳同款）。
  const prefs = ctrl.notificationPreferences
  const { isSubscribed: isPushSubscribed, subscribe: pushSubscribe, unsubscribe: pushUnsubscribe } = useWebPush()
  useDesktopNotifications(prefs.channels.desktop)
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
  // 登录屏行为（旧壳 reload）留任务 4/5 接线；错误呈现 SSOT 未画，静默回滚（登记任务报告）。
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
    } catch {
      setAuthRequired(previous ?? false)
    } finally {
      setAuthSaving(false)
    }
  }

  // agents：provPills 绑 providerAuthStatus（dot-ok = authenticated）；provSub 四子页签是本层 UI 态
  // （SSOT L2740–2743 的切换语义）。账户子页签的管理/登录/模型来源与权限/MCP/Skills 子页签的动作属
  // 任务 9 的 C22 系列（按钮先按 SSOT 字面渲染，data-demo 保留）。
  const [activeProv, setActiveProv] = useState<LLMProvider>('claude')
  const [agentSub, setAgentSub] = useState<'account' | 'perm' | 'mcp' | 'skills'>('account')
  const claudeStatus = ctrl.providerAuthStatus.claude

  const savesShow = useSavesFlash(ctrl.saveStatus)

  return (
    <DialogLayer id="dlgSettingsLayer" open={open} variant="wide" ariaLabel="设置" onClose={onClose}>
      <SettingsNav activeSec={sec} onChange={onSecChange} />
      <div className="set-main">
        <SetHead sec={sec} savesShow={savesShow} />
        <SetBody sec={sec} switched={switched} panes={{
          agents: (
            <AgentsPane
              pills={PROVIDER_PILLS.map((p) => ({ ...p, authed: ctrl.providerAuthStatus[p.prov]?.authenticated === true }))}
              activeProv={activeProv}
              onProvChange={(prov) => setActiveProv(prov as LLMProvider)}
              sub={agentSub}
              onSubChange={setAgentSub}
              accountLine={claudeStatus?.authenticated ? `登录为 ${claudeStatus.email ?? '…'}` : '未登录'}
              accountAuthed={claudeStatus?.authenticated === true}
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
              onRequestDelete={(id) => onRequestDeleteCredential?.(id)}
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
            />
          ),
          remote: (
            <RemotePane
              accountSub={accountSub}
              pairSub={pairSub}
              netSub={netSub}
              onLogout={() => void remote.logout()}
              onShowQr={() => void remote.issuePairTicket()}
              onRestartEngine={() => void remote.restartEngine()}
            />
          ),
          security: <SecurityPane authRequired={authRequired} isSaving={authSaving} onToggle={(next) => void toggleAuthRequired(next)} />,
          about: <AboutPane version={APP_VERSION} />,
        }} />
      </div>
    </DialogLayer>
  )
}

export function SettingsDialog({ open, initialTab, onClose, onRequestDeleteCredential, demo }: SettingsDialogProps) {
  if (demo) {
    // 对账路径：不跑任何真实 hooks（固定装置不发网络请求）；open 透传（API 语义与产品路径一致
    // ——评审 P3-②：open=false 不渲染，固定装置恒传 true 不受影响）；关闭通道与产品同一容器语义。
    return <SettingsDialogDemo open={open} section={demo.section} theme={demo.theme} onClose={onClose} />
  }
  // 产品路径：useSettingsController 内部消费旧壳 ThemeContext（isDarkMode/toggleDarkMode 仅透传），
  // 新壳不挂旧 ThemeProvider——此处包一层被动挂载的 ThemeProvider（只读既有偏好、不写偏好库；它会
  // 按偏好给 <html> 加/摘 .dark 类、改状态栏 / theme-color 两个 meta，可见面为零——理由见 App.tsx 的
  // 供给说明；真正落库的 setThemeMode/toggleDarkMode 在 m3x 无调用方）。
  return (
    <ThemeProvider>
      <SettingsDialogProduct open={open} initialTab={initialTab} onClose={onClose} onRequestDeleteCredential={onRequestDeleteCredential} />
    </ThemeProvider>
  )
}
