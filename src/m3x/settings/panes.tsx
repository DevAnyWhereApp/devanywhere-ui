import type { P2pNetDevice } from '@/shared/types'
import type { M3xTheme } from '@/m3x/theme'
import { cx } from '@/m3x/ui/cx'

// 第 7 期任务 2：设置八分区的展示层（SSOT L1583–1671 逐元素转录，行词汇 =
// .set-row/.switch/.m3-select/.tfield/.pillbar/.seg2/.theme-cards/.set-sec）。
// 纯展示：一切可变文本/取值都是 props——产品路径由 SettingsDialog 绑旧 hooks，
// 固定装置（对账）路径由 SettingsDialog 的 demo 分支喂 SSOT 字面量同值演示数据。
// 静态文本逐字取自 SSOT（第 3 期裁定①：i18n 键位第 9 期回填）。
// SSOT 里 data-demo 占位按钮的处置逐行登记在车道报告（本批换真实动作的：Web Push
// 退订/订阅、提示音测试、remote 三钮、security 开关；9b-乙（2026-12-11）换真实动作的：
// agents 登录钮 / 允许规则查看 / 模型来源管理（只读揭示）/ defPermMode select / MCP 添加 /
// Skills 拖入行 / api 令牌添加；账户「管理」钮无逻辑层出口，保持 data-demo 占位（BLOCKED 申报）。
// 各新 prop 全部可选：demo 路径不传 = 渲染与 9b-甲 逐字节一致（fixture 对账零变化的硬判据）。
// 产品的补稿元素不带 .sup 系列类（c15 chip ③ 类名归一先例）：可见性由「真实数据在场才渲染」
// 承载，data-sup 与可见性各走各的通道（supState.ts 头注设置面段）。

type ProviderPill = { prov: string; label: string; icon?: string; authed: boolean }

/** SSOT 的 .switch 行内控件（L2746–2752 的语义在持有者侧）。dataPref = C17 三键的偏好键
 *  标记（sup-01 草案的 data-pref 同名——键即 writeUserPreference 的旧 QuickSettings 键）。 */
const Switch = ({ on, label, id, dataPref, onChange }: {
  on: boolean
  label: string
  id?: string
  dataPref?: string
  onChange?: (next: boolean) => void
}) => (
  <button
    className={cx('switch', on && 'on')}
    id={id}
    role="switch"
    aria-checked={on}
    aria-label={label}
    data-pref={dataPref}
    onClick={() => onChange?.(!on)}
  >
    <span className="thumb" />
  </button>
)

// ---------------- agents（SSOT L1583–1621：provPills + provSub 四子页签） ----------------

export function AgentsPane({ pills, activeProv, onProvChange, sub, onSubChange, accountLine, accountAuthed, defPermMode, onDefPermModeChange, onLogin, onViewRules, permRules, onManageSources, modelSources, onAddMcp, onAddSkill }: {
  pills: ProviderPill[]
  activeProv: string
  onProvChange: (prov: string) => void
  sub: 'account' | 'perm' | 'mcp' | 'skills'
  onSubChange: (sub: 'account' | 'perm' | 'mcp' | 'skills') => void
  /** 账户行的 rs（产品 = 登录态 + 邮箱；对账 = SSOT 字面量「登录为 user@example.dev · 订阅 Pro」）。 */
  accountLine: string
  accountAuthed: boolean
  /** —— 以下全部 9b-乙 可选接线（demo 路径不传 = SSOT 静态原样）—— */
  /** 默认权限模式的受控值（产品 = permissionMode-last-<provider> 既有键的读写，会话新建时
   *  useChatProviderState 回读同键；demo 不传 = SSOT 静态非受控 select 原样）。 */
  defPermMode?: string
  onDefPermModeChange?: (value: string) => void
  /** 登录钮：打开 Provider 登录内层对话框（c22-provider-login）。缺省 = data-demo 占位。 */
  onLogin?: () => void
  /** 允许规则「查看」：点击后揭示的真是存储规则（claudePermissions）。undefined = 未揭示。 */
  permRules?: { allowed: string[]; disallowed: string[] }
  onViewRules?: () => void
  /** 模型来源「管理」：点击后揭示的注册表只读列表（api.modelSources.list）。undefined = 未揭示。 */
  modelSources?: Array<{ name: string; family: string; endpoint: string }>
  onManageSources?: () => void
  /** MCP「添加」钮：打开 MCP 表单内层对话框（c22-mcp-form）。缺省 = data-demo 占位。 */
  onAddMcp?: () => void
  /** Skills 拖入行点击：打开 Skills 添加内层对话框（c22-skills，Q7 取 A 底层段维持）。 */
  onAddSkill?: () => void
}) {
  return (
    <>
      <div className="pillbar" id="provPills">
        {pills.map((p) => (
          <button key={p.prov} className={cx('ppill', p.prov === activeProv && 'on')} data-prov={p.prov} onClick={() => onProvChange(p.prov)}>
            {p.icon && <svg className="ic s16"><use href={`#${p.icon}`} /></svg>}{p.label}
            {p.authed && <span className="dot-ok" title="已认证" />}
          </button>
        ))}
      </div>
      <div className="subtabs" id="provSub">
        {(['account', 'perm', 'mcp', 'skills'] as const).map((s) => (
          <button key={s} className={cx(s === sub && 'on')} data-sub={s} onClick={() => onSubChange(s)}>
            {{ account: '账户', perm: '权限', mcp: 'MCP', skills: 'Skills' }[s]}
          </button>
        ))}
      </div>
      <div data-subpane="account" style={sub === 'account' ? undefined : { display: 'none' }}>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span><span className="rt"><span className="rn">Claude</span><span className="rs">{accountLine}</span></span>{accountAuthed
          ? <span className="statuschip ok">已认证</span>
          : <span className="statuschip">未登录</span>}<button className="btn btn-text sm" data-demo="">管理</button></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-terminal" /></svg></span><span className="rt"><span className="rn">登录 / 重新登录</span><span className="rs">打开内嵌终端运行 claude /login（ProviderLoginModal）</span></span>{onLogin
          ? <button className="btn btn-tonal sm" onClick={onLogin}>登录</button>
          : <button className="btn btn-tonal sm" data-demo="">登录</button>}</div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-bolt" /></svg></span><span className="rt"><span className="rn">来源注入可用</span><span className="rs">检测到宿主注入的凭据，可免登录使用</span></span><span className="statuschip ok">可用</span></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-shield-alert" /></svg></span><span className="rt"><span className="rn">订阅被 API key 覆盖</span><span className="rs">检测到 ANTHROPIC_API_KEY，订阅额度将被绕过</span></span><span className="statuschip warn">注意</span></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-token" /></svg></span><span className="rt"><span className="rn">模型来源（Model Sources）</span><span className="rs">Anthropic / OpenAI 兼容端点 · 自定义模型管理</span></span>{onManageSources
          ? <button className="btn btn-text sm" onClick={onManageSources}>管理</button>
          : <button className="btn btn-text sm" data-demo="">管理</button>}</div>
        {modelSources !== undefined && (
          <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }} data-testid="model-sources-list">
            {modelSources.length === 0
              ? '—'
              : modelSources.map((s) => (
                <div className="set-row" key={`${s.family}:${s.name}`}><span className="rt"><span className="rn">{s.name}</span><span className="rs">{s.family} · {s.endpoint}</span></span></div>
              ))}
          </div>
        )}
      </div>
      <div data-subpane="perm" style={sub === 'perm' ? undefined : { display: 'none' }}>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-shield" /></svg></span><span className="rt"><span className="rn">默认权限模式</span><span className="rs">按 Provider 能力下发：Claude 5 项 · Kimi 含 yolo</span></span>
          {defPermMode !== undefined
            ? <select className="m3-select" name="defPermMode" aria-label="默认权限模式" value={defPermMode} onChange={(e) => onDefPermModeChange?.(e.target.value)}><option>default</option><option>auto</option><option>acceptEdits</option><option>plan</option><option>bypassPermissions</option></select>
            : <select className="m3-select" name="defPermMode" aria-label="默认权限模式"><option>default</option><option>auto</option><option>acceptEdits</option><option>plan</option><option>bypassPermissions</option></select>}</div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-checklist" /></svg></span><span className="rt"><span className="rn">允许规则</span><span className="rs">Bash(npm run *) · Edit(src/**) 等；会话内「允许并记住」会写入此处</span></span>{onViewRules
          ? <button className="btn btn-text sm" onClick={onViewRules}>查看</button>
          : <button className="btn btn-text sm" data-demo="">查看</button>}</div>
        {permRules !== undefined && (
          <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }} data-testid="perm-rules-list">
            {permRules.allowed.length === 0 && permRules.disallowed.length === 0
              ? '—'
              : [...permRules.allowed, ...permRules.disallowed].map((rule) => (
                <div className="set-row" key={rule}><span className="rt"><span className="rs">{rule}</span></span></div>
              ))}
          </div>
        )}
      </div>
      <div data-subpane="mcp" style={sub === 'mcp' ? undefined : { display: 'none' }}>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-github" /></svg></span><span className="rt"><span className="rn">github-mcp</span><span className="rs">已连接 · 12 个工具 · scope: user</span></span><button className="switch on" role="switch" aria-checked="true" aria-label="启用 github-mcp"><span className="thumb" /></button></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-folder" /></svg></span><span className="rt"><span className="rn">filesystem-mcp</span><span className="rs">未启用 · scope: project</span></span><button className="switch" role="switch" aria-checked="false" aria-label="启用 filesystem-mcp"><span className="thumb" /></button></div>
        {onAddMcp
          ? <button className="btn btn-tonal sm" style={{ marginTop: 6 }} onClick={onAddMcp}><svg className="ic s16"><use href="#i-add" /></svg>添加 MCP 服务器</button>
          : <button className="btn btn-tonal sm" style={{ marginTop: 6 }} data-demo=""><svg className="ic s16"><use href="#i-add" /></svg>添加 MCP 服务器</button>}
        <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }}>表单 / JSON 导入 · user / local / project 多 scope</div>
      </div>
      <div data-subpane="skills" style={sub === 'skills' ? undefined : { display: 'none' }}>
        <div className="set-row" style={{ border: '1.5px dashed var(--outline)', background: 'transparent', justifyContent: 'center', padding: 22, cursor: onAddSkill ? 'pointer' : undefined }} onClick={onAddSkill}><span className="rt" style={{ textAlign: 'center' }}><span className="rn">拖入 SKILL.md 或文件夹安装</span><span className="rs">≤ 30MB · 安装位置可选 · scope 徽标</span></span></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-bolt" /></svg></span><span className="rt"><span className="rn">commit-message-generator</span><span className="rs">按 diff 生成 Conventional Commits</span></span><button className="switch on" role="switch" aria-checked="true" aria-label="启用 commit-message-generator"><span className="thumb" /></button></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-bolt" /></svg></span><span className="rt"><span className="rn">pr-reviewer</span><span className="rs">PR 评审清单</span></span><button className="switch" role="switch" aria-checked="false" aria-label="启用 pr-reviewer"><span className="thumb" /></button></div>
      </div>
    </>
  )
}

// ---------------- appear（SSOT L1622–1638：主题卡 / 语言 / 项目排序 / 编辑器四行） ----------------

const THEME_DOTS: Record<M3xTheme, string> = {
  spring: '#a7e79c',
  sky: '#8fd0f5',
  lime: '#5ce668',
  lilac: '#a9b4f5',
}

const THEME_NAMES: Record<M3xTheme, string> = {
  spring: '春绿 Spring',
  sky: '天蓝 Sky',
  lime: '青柠 Lime',
  lilac: '紫丁香 Lilac',
}

export function AppearPane({ theme, onThemePick, language, onLanguageChange, sort, onSortChange, editor, onEditorToggle, onFontSizeChange, quickSettings, onQuickSettingToggle }: {
  theme: M3xTheme
  onThemePick: (theme: M3xTheme) => void
  language: string
  onLanguageChange: (lang: string) => void
  sort: 'name' | 'date'
  onSortChange: (sort: 'name' | 'date') => void
  editor: { wordWrap: boolean; showMinimap: boolean; lineNumbers: boolean; fontSizeLabel: string }
  onEditorToggle: (key: 'wordWrap' | 'showMinimap' | 'lineNumbers', value: boolean) => void
  /** select 的 value/回调都以 SSOT 字面（12px/14px/16px/18px）往来；产品侧换算成存储值。 */
  onFontSizeChange: (fontSizeLabel: string) => void
  /** —— 以下 9b-乙 可选接线（demo 路径不传 = SSOT 静态原样）—— */
  /** C17 快速设置三键的真值（QuickSettings 旧键 showRawParameters/showThinking/sendByCtrlEnter，
   *  值落 writeUserPreference 同键；sup-01 c17 段同位追加段）。缺省不渲染该段。 */
  quickSettings?: { showRawParameters: boolean; showThinking: boolean; sendByCtrlEnter: boolean }
  onQuickSettingToggle?: (key: 'showRawParameters' | 'showThinking' | 'sendByCtrlEnter', value: boolean) => void
}) {
  const zhOn = language.startsWith('zh')
  return (
    <>
      <div className="set-sec">主题 · 四套浅色（无暗色）</div>
      <div className="theme-cards">
        {(['spring', 'sky', 'lime', 'lilac'] as const).map((t) => (
          <button key={t} className={cx('theme-card', t === theme && 'on')} data-theme-pick={t} onClick={() => onThemePick(t)}>
            <span className={`tc-prev prev-${t}`}><span className="b b1" /><span className="b b2" /></span>
            <span className="tc-name"><span className="tb-dot" style={{ background: THEME_DOTS[t] }} />{THEME_NAMES[t]}</span>
          </button>
        ))}
      </div>
      <div className="set-sec">语言 · 项目实际支持 2 种</div>
      <div className="seg2" data-seg="">
        <button className={cx(zhOn && 'on')} onClick={() => onLanguageChange('zh-CN')}>简体中文</button>
        <button className={cx(!zhOn && 'on')} onClick={() => onLanguageChange('en')}>English</button>
      </div>
      <div className="set-sec">项目排序</div>
      <div className="seg2" data-seg="">
        <button className={cx(sort === 'name' && 'on')} onClick={() => onSortChange('name')}>按字母</button>
        <button className={cx(sort === 'date' && 'on')} onClick={() => onSortChange('date')}>最近活动</button>
      </div>
      <div className="set-sec">编辑器</div>
      <div className="set-row"><span className="rt"><span className="rn">自动换行</span></span><Switch on={editor.wordWrap} label="自动换行" onChange={(v) => onEditorToggle('wordWrap', v)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">缩略图（minimap）</span></span><Switch on={editor.showMinimap} label="minimap" onChange={(v) => onEditorToggle('showMinimap', v)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">显示行号</span></span><Switch on={editor.lineNumbers} label="行号" onChange={(v) => onEditorToggle('lineNumbers', v)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">字号</span></span>
        <select className="m3-select" name="edFontSize" aria-label="编辑器字号" value={editor.fontSizeLabel} onChange={(e) => onFontSizeChange(e.target.value)}>
          <option>12px</option><option>14px</option><option>16px</option><option>18px</option>
        </select></div>
      {/* C17 · 外观分区追加的「快速设置」三行（sup-01 c17 段同位；产品不带 .sup 类——可见性
          由「设置面挂载该段」承载，data-sup 的 c17 登记只作对账契约）。Q1 独立 set-sec 段 /
          Q2 描述全文 / Q3 无图标 = 批准原文；值落 writeUserPreference 同旧 QuickSettings 键。 */}
      {quickSettings && (
        <div>
          <div className="set-sec">快速设置 · 会话内面板同款（C17）</div>
          <div className="set-row"><span className="rt"><span className="rn">显示原始参数</span></span><Switch on={quickSettings.showRawParameters} label="显示原始参数" dataPref="showRawParameters" onChange={(v) => onQuickSettingToggle?.('showRawParameters', v)} /></div>
          <div className="set-row"><span className="rt"><span className="rn">显示思考过程</span></span><Switch on={quickSettings.showThinking} label="显示思考过程" dataPref="showThinking" onChange={(v) => onQuickSettingToggle?.('showThinking', v)} /></div>
          <div className="set-row"><span className="rt"><span className="rn">使用 Ctrl+Enter 发送</span><span className="rs">启用后，按 Ctrl+Enter 发送消息，而不是仅按 Enter。这对于使用输入法的用户可以避免意外发送。</span></span><Switch on={quickSettings.sendByCtrlEnter} label="使用 Ctrl+Enter 发送" dataPref="sendByCtrlEnter" onChange={(v) => onQuickSettingToggle?.('sendByCtrlEnter', v)} /></div>
        </div>
      )}
    </>
  )
}

// ---------------- git（SSOT L1640–1643：user.name / user.email 两行 + 自动保存提示） ----------------

export function GitPane({ name, email, onNameChange, onEmailChange }: {
  name: string
  email: string
  onNameChange: (name: string) => void
  onEmailChange: (email: string) => void
}) {
  return (
    <>
      <div className="set-row"><span className="rt"><span className="rn">user.name</span></span><input className="tfield" style={{ maxWidth: 240 }} value={name} name="gitUserName" aria-label="git user.name" onChange={(e) => onNameChange(e.target.value)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">user.email</span></span><input className="tfield" style={{ maxWidth: 240 }} value={email} name="gitUserEmail" aria-label="git user.email" onChange={(e) => onEmailChange(e.target.value)} /></div>
      <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }}>改动即自动保存（应用级 git 配置）</div>
    </>
  )
}

// ---------------- api（SSOT L1645–1648：令牌列表 + 添加；删除 → 任务 5 的 requestConfirm） ----------------

export function ApiPane({ tokens, onRequestDelete, onAddClick, showAddForm, newToken, onNewTokenChange, onAddSubmit, onAddCancel }: {
  tokens: Array<{ id: string; title: string; sub: string }>
  onRequestDelete: (id: string) => void
  /** —— 以下 9b-乙 可选接线（demo 路径不传 = SSOT 静态原样）—— */
  /** 「添加 GitHub 令牌」钮：展开添加表单（useCredentialsSettings 既有链）。缺省 = data-demo 占位。 */
  onAddClick?: () => void
  /** 添加表单（showNewGithubForm 为真时渲染；三个 tfield + 添加/取消）。 */
  showAddForm?: boolean
  newToken?: { name: string; token: string; description: string }
  onNewTokenChange?: (key: 'name' | 'token' | 'description', value: string) => void
  onAddSubmit?: () => void
  onAddCancel?: () => void
}) {
  return (
    <>
      {tokens.map((t) => (
        <div className="set-row" key={t.id}><span className="ic-l"><svg className="ic"><use href="#i-key" /></svg></span><span className="rt"><span className="rn">{t.title}</span><span className="rs">{t.sub}</span></span><button className="icon-btn small" data-demo="" title="删除令牌" aria-label="删除令牌" onClick={() => onRequestDelete(t.id)}><svg className="ic s16"><use href="#i-delete" /></svg></button></div>
      ))}
      {onAddClick
        ? <button className="btn btn-tonal sm" style={{ marginTop: 6 }} onClick={onAddClick}><svg className="ic s16"><use href="#i-add" /></svg>添加 GitHub 令牌</button>
        : <button className="btn btn-tonal sm" style={{ marginTop: 6 }} data-demo=""><svg className="ic s16"><use href="#i-add" /></svg>添加 GitHub 令牌</button>}
      {showAddForm && newToken && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, padding: '10px 12px', border: '1px solid var(--outline)', borderRadius: 10 }} data-testid="api-add-form">
          <input className="tfield" name="newTokenName" aria-label="令牌名称" placeholder="名称（如 PAT）" value={newToken.name} onChange={(e) => onNewTokenChange?.('name', e.target.value)} />
          <input className="tfield" name="newTokenValue" aria-label="令牌值" placeholder="ghp_…" type="password" value={newToken.token} onChange={(e) => onNewTokenChange?.('token', e.target.value)} />
          <input className="tfield" name="newTokenDescription" aria-label="令牌描述" placeholder="描述（如 repo · workflow）" value={newToken.description} onChange={(e) => onNewTokenChange?.('description', e.target.value)} />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-text sm" onClick={onAddCancel}>取消</button>
            <button className="btn btn-filled sm" onClick={onAddSubmit} disabled={!newToken.name.trim() || !newToken.token.trim()}>添加</button>
          </div>
        </div>
      )}
      <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }}>令牌仅存服务端（auth.db），永不进入浏览器</div>
    </>
  )
}

// ---------------- notif（SSOT L1650–1657：通道 + 提示音 + 事件类型） ----------------

export function NotifPane({ desktopOn, onDesktopToggle, pushSubscribed, onPushToggle, soundOn, onSoundToggle, onSoundTest, events, onEventToggle, desktopConnected }: {
  desktopOn: boolean
  onDesktopToggle: (next: boolean) => void
  pushSubscribed: boolean
  onPushToggle: () => void
  soundOn: boolean
  onSoundToggle: (next: boolean) => void
  onSoundTest: () => void
  events: { actionRequired: boolean; stop: boolean; error: boolean }
  onEventToggle: (key: 'actionRequired' | 'stop' | 'error', next: boolean) => void
  /** —— 9b-乙 可选接线（demo 路径不传 = SSOT 静态原样）—— */
  /** Q9 通知徽标：桌面通知 socket 通道的真实连接态（useDesktopNotifications 的 connected）。
   *  产品不带 .sup 系列类（c15 ③ 类名归一）——徽标随真实通道状态在场，data-sup 的 c23 登记
   *  只作对账契约（sup-01 的徽标附在 c23 状态：Q9 批准原文）。 */
  desktopConnected?: boolean
}) {
  return (
    <>
      <div className="set-row"><span className="rt"><span className="rn">桌面应用通知</span><span className="rs">经 socket 通道推送</span></span>{desktopConnected && <span className="statuschip ok" title="useDesktopNotifications connected">已连接</span>}<Switch on={desktopOn} label="桌面通知" onChange={onDesktopToggle} /></div>
      <div className="set-row"><span className="rt"><span className="rn">Web Push</span></span>{pushSubscribed && <span className="statuschip ok">已订阅</span>}<button className="btn btn-text sm" data-demo="" onClick={onPushToggle}>{pushSubscribed ? '退订' : '订阅'}</button></div>
      <div className="set-row"><span className="rt"><span className="rn">完成提示音</span></span><Switch on={soundOn} label="提示音" onChange={onSoundToggle} /><button className="btn btn-text sm" data-demo="" onClick={onSoundTest}>测试</button></div>
      <div className="set-sec">事件类型</div>
      <div className="set-row"><span className="rt"><span className="rn">需要我处理</span></span><Switch on={events.actionRequired} label="需要我处理" onChange={(v) => onEventToggle('actionRequired', v)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">运行已停止</span></span><Switch on={events.stop} label="运行已停止" onChange={(v) => onEventToggle('stop', v)} /></div>
      <div className="set-row"><span className="rt"><span className="rn">运行失败</span></span><Switch on={events.error} label="运行失败" onChange={(v) => onEventToggle('error', v)} /></div>
    </>
  )
}

// ---------------- remote（SSOT L1659–1662：账号 / 配对手机 / 网络面板，RemoteAccessTab 数据） ----------------

export function RemotePane({ accountSub, pairSub, netSub, onLogout, onShowQr, onRestartEngine, devices, selfDeviceId, confirmingDeviceId, onConfirmPress, onDeviceUnbind, onDeviceCancel }: {
  accountSub: string
  pairSub: string
  netSub: string
  onLogout: () => void
  onShowQr: () => void
  /** Q10（批准原文）：「重启引擎」两步确认不画新 UI——设置侧先走既有确认原语 requestConfirm
   *  再调真动作；本组件只渲染「重启引擎」钮。 */
  onRestartEngine: () => void
  /** —— 以下 9b-乙 可选接线（demo 路径不传 = SSOT 静态原样）—— */
  /** C23 设备段：远程分区 DevicesCard 真值（useRemoteAccess 的设备列表真实数据；行内两步确认
   *  = RemoteAccessTab DevicesCard 语义）。产品行不带 .sup 系列类（c15 ③ 类名归一）——确认中态
   *  由 confirmingDeviceId 驱动条件渲染，data-sup 的 c23 登记只作对账契约。设备列表为空不渲染。 */
  devices?: P2pNetDevice[]
  selfDeviceId?: string | null
  confirmingDeviceId?: string | null
  onConfirmPress?: (deviceId: string) => void
  onDeviceUnbind?: (deviceId: string) => void
  onDeviceCancel?: () => void
}) {
  const roleLabel = (role: string) => (role === 'phone' ? '手机' : '电脑')
  return (
    <>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span><span className="rt"><span className="rn">账号</span><span className="rs">{accountSub}</span></span><button className="btn btn-text sm" data-demo="" onClick={onLogout}>退出</button></div>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-qr" /></svg></span><span className="rt"><span className="rn">配对手机</span><span className="rs">{pairSub}</span></span><button className="btn btn-tonal sm" data-demo="" onClick={onShowQr}><svg className="ic s16"><use href="#i-qr" /></svg>显示二维码</button></div>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-network" /></svg></span><span className="rt"><span className="rn">网络面板</span><span className="rs">{netSub}</span></span><button className="btn btn-text sm" data-demo="" onClick={onRestartEngine}>重启引擎</button></div>
      {devices && devices.length > 0 && (
        <div>
          <div className="set-sec">设备</div>
          {devices.map((d) => {
            const isSelf = d.deviceId === selfDeviceId
            const confirming = d.deviceId === confirmingDeviceId
            return (
              <div className="set-row" key={d.deviceId} data-dev={d.deviceId}>
                <span className="ic-l"><svg className="ic"><use href={roleLabel(d.role) === '手机' ? '#i-phone' : '#i-desktop'} /></svg></span>
                <span className="rt"><span className="rn">{d.hostname || d.deviceId.slice(0, 8)}{isSelf && <span className="statuschip off" style={{ marginLeft: 8 }}>本机</span>}</span><span className="rs">{roleLabel(d.role)} · {d.online ? '在线' : '离线'}</span></span>
                {confirming
                  ? <span style={{ display: 'flex', gap: 6, flex: 'none' }}><button className="btn btn-err sm" disabled={confirmingDeviceId === null} onClick={() => onDeviceUnbind?.(d.deviceId)}>确认解绑</button><button className="btn btn-text sm" onClick={onDeviceCancel}>取消</button></span>
                  : <button className="icon-btn small" title={isSelf ? '本机不能在这里解绑' : '解绑设备'} aria-label={`解绑 ${d.hostname || d.deviceId.slice(0, 8)}`} disabled={isSelf} onClick={() => onConfirmPress?.(d.deviceId)}><svg className="ic s16"><use href="#i-delete" /></svg></button>}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

// ---------------- security（SSOT L1664–1666：authSwitch 一行；api 同 SecuritySettingsTab） ----------------

export function SecurityPane({ authRequired, isSaving, onToggle }: {
  authRequired: boolean | null
  isSaving: boolean
  onToggle: (next: boolean) => void
}) {
  return (
    <div className="set-row"><span className="rt"><span className="rn">需要登录（auth_required）</span><span className="rs">开启后显示登录屏；默认关闭 = 免登录信任模型（仅本机回环）</span></span><Switch on={authRequired === true} label="需要登录" id="authSwitch" onChange={isSaving || authRequired === null ? undefined : onToggle} /></div>
  )
}

// ---------------- about（SSOT L1667–1670：logo + 版本行 + License） ----------------

export function AboutPane({ version }: { version: string }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '8px 0 16px' }}>
        <div className="cv-logo" style={{ width: 52, height: 52, borderRadius: 18 }}><svg className="ic" style={{ width: 26, height: 26 }}><use href="#i-logo" /></svg></div>
        <div><div className="t-title">DevAnyWhere</div><div className="t-body-s" style={{ color: 'var(--on-surface-var)' }}>v{version} · 编码智能体桌面与 Web 工作台</div></div>
      </div>
      <div className="set-row"><span className="rt"><span className="rn">License</span><span className="rs">UNLICENSED · 私有发布（GitHub Packages）</span></span></div>
    </>
  )
}
