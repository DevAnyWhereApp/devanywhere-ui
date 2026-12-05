import type { M3xTheme } from '@/m3x/theme'
import { cx } from '@/m3x/ui/cx'

// 第 7 期任务 2：设置八分区的展示层（SSOT L1583–1671 逐元素转录，行词汇 =
// .set-row/.switch/.m3-select/.tfield/.pillbar/.seg2/.theme-cards/.set-sec）。
// 纯展示：一切可变文本/取值都是 props——产品路径由 SettingsDialog 绑旧 hooks，
// 固定装置（对账）路径由 SettingsDialog 的 demo 分支喂 SSOT 字面量同值演示数据。
// 静态文本逐字取自 SSOT（第 3 期裁定①：i18n 键位第 9 期回填）。
// SSOT 里 data-demo 占位按钮的处置逐行登记在车道报告（本批换真实动作的：Web Push
// 退订/订阅、提示音测试、remote 三钮、security 开关；留给任务 9 的：agents 四钮、
// defPermMode select、api 添加/删除——删除先留回调 prop 给任务 5 的 requestConfirm）。

type ProviderPill = { prov: string; label: string; icon?: string; authed: boolean }

/** SSOT 的 .switch 行内控件（L2746–2752 的语义在持有者侧）。 */
const Switch = ({ on, label, id, onChange }: {
  on: boolean
  label: string
  id?: string
  onChange?: (next: boolean) => void
}) => (
  <button
    className={cx('switch', on && 'on')}
    id={id}
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange?.(!on)}
  >
    <span className="thumb" />
  </button>
)

// ---------------- agents（SSOT L1583–1621：provPills + provSub 四子页签） ----------------

export function AgentsPane({ pills, activeProv, onProvChange, sub, onSubChange, accountLine, accountAuthed }: {
  pills: ProviderPill[]
  activeProv: string
  onProvChange: (prov: string) => void
  sub: 'account' | 'perm' | 'mcp' | 'skills'
  onSubChange: (sub: 'account' | 'perm' | 'mcp' | 'skills') => void
  /** 账户行的 rs（产品 = 登录态 + 邮箱；对账 = SSOT 字面量「登录为 user@example.dev · 订阅 Pro」）。 */
  accountLine: string
  accountAuthed: boolean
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
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-terminal" /></svg></span><span className="rt"><span className="rn">登录 / 重新登录</span><span className="rs">打开内嵌终端运行 claude /login（ProviderLoginModal）</span></span><button className="btn btn-tonal sm" data-demo="">登录</button></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-bolt" /></svg></span><span className="rt"><span className="rn">来源注入可用</span><span className="rs">检测到宿主注入的凭据，可免登录使用</span></span><span className="statuschip ok">可用</span></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-shield-alert" /></svg></span><span className="rt"><span className="rn">订阅被 API key 覆盖</span><span className="rs">检测到 ANTHROPIC_API_KEY，订阅额度将被绕过</span></span><span className="statuschip warn">注意</span></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-token" /></svg></span><span className="rt"><span className="rn">模型来源（Model Sources）</span><span className="rs">Anthropic / OpenAI 兼容端点 · 自定义模型管理</span></span><button className="btn btn-text sm" data-demo="">管理</button></div>
      </div>
      <div data-subpane="perm" style={sub === 'perm' ? undefined : { display: 'none' }}>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-shield" /></svg></span><span className="rt"><span className="rn">默认权限模式</span><span className="rs">按 Provider 能力下发：Claude 5 项 · Kimi 含 yolo</span></span>
          <select className="m3-select" name="defPermMode" aria-label="默认权限模式"><option>default</option><option>auto</option><option>acceptEdits</option><option>plan</option><option>bypassPermissions</option></select></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-checklist" /></svg></span><span className="rt"><span className="rn">允许规则</span><span className="rs">Bash(npm run *) · Edit(src/**) 等；会话内「允许并记住」会写入此处</span></span><button className="btn btn-text sm" data-demo="">查看</button></div>
      </div>
      <div data-subpane="mcp" style={sub === 'mcp' ? undefined : { display: 'none' }}>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-github" /></svg></span><span className="rt"><span className="rn">github-mcp</span><span className="rs">已连接 · 12 个工具 · scope: user</span></span><button className="switch on" role="switch" aria-checked="true" aria-label="启用 github-mcp"><span className="thumb" /></button></div>
        <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-folder" /></svg></span><span className="rt"><span className="rn">filesystem-mcp</span><span className="rs">未启用 · scope: project</span></span><button className="switch" role="switch" aria-checked="false" aria-label="启用 filesystem-mcp"><span className="thumb" /></button></div>
        <button className="btn btn-tonal sm" style={{ marginTop: 6 }} data-demo=""><svg className="ic s16"><use href="#i-add" /></svg>添加 MCP 服务器</button>
        <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }}>表单 / JSON 导入 · user / local / project 多 scope</div>
      </div>
      <div data-subpane="skills" style={sub === 'skills' ? undefined : { display: 'none' }}>
        <div className="set-row" style={{ border: '1.5px dashed var(--outline)', background: 'transparent', justifyContent: 'center', padding: 22 }}><span className="rt" style={{ textAlign: 'center' }}><span className="rn">拖入 SKILL.md 或文件夹安装</span><span className="rs">≤ 30MB · 安装位置可选 · scope 徽标</span></span></div>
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

export function AppearPane({ theme, onThemePick, language, onLanguageChange, sort, onSortChange, editor, onEditorToggle, onFontSizeChange }: {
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

export function ApiPane({ tokens, onRequestDelete }: {
  tokens: Array<{ id: string; title: string; sub: string }>
  onRequestDelete: (id: string) => void
}) {
  return (
    <>
      {tokens.map((t) => (
        <div className="set-row" key={t.id}><span className="ic-l"><svg className="ic"><use href="#i-key" /></svg></span><span className="rt"><span className="rn">{t.title}</span><span className="rs">{t.sub}</span></span><button className="icon-btn small" data-demo="" title="删除令牌" aria-label="删除令牌" onClick={() => onRequestDelete(t.id)}><svg className="ic s16"><use href="#i-delete" /></svg></button></div>
      ))}
      <button className="btn btn-tonal sm" style={{ marginTop: 6 }} data-demo=""><svg className="ic s16"><use href="#i-add" /></svg>添加 GitHub 令牌</button>
      <div className="t-body-s" style={{ color: 'var(--on-surface-var)', marginTop: 6 }}>令牌仅存服务端（auth.db），永不进入浏览器</div>
    </>
  )
}

// ---------------- notif（SSOT L1650–1657：通道 + 提示音 + 事件类型） ----------------

export function NotifPane({ desktopOn, onDesktopToggle, pushSubscribed, onPushToggle, soundOn, onSoundToggle, onSoundTest, events, onEventToggle }: {
  desktopOn: boolean
  onDesktopToggle: (next: boolean) => void
  pushSubscribed: boolean
  onPushToggle: () => void
  soundOn: boolean
  onSoundToggle: (next: boolean) => void
  onSoundTest: () => void
  events: { actionRequired: boolean; stop: boolean; error: boolean }
  onEventToggle: (key: 'actionRequired' | 'stop' | 'error', next: boolean) => void
}) {
  return (
    <>
      <div className="set-row"><span className="rt"><span className="rn">桌面应用通知</span><span className="rs">经 socket 通道推送</span></span><Switch on={desktopOn} label="桌面通知" onChange={onDesktopToggle} /></div>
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

export function RemotePane({ accountSub, pairSub, netSub, onLogout, onShowQr, onRestartEngine }: {
  accountSub: string
  pairSub: string
  netSub: string
  onLogout: () => void
  onShowQr: () => void
  onRestartEngine: () => void
}) {
  return (
    <>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-person" /></svg></span><span className="rt"><span className="rn">账号</span><span className="rs">{accountSub}</span></span><button className="btn btn-text sm" data-demo="" onClick={onLogout}>退出</button></div>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-qr" /></svg></span><span className="rt"><span className="rn">配对手机</span><span className="rs">{pairSub}</span></span><button className="btn btn-tonal sm" data-demo="" onClick={onShowQr}><svg className="ic s16"><use href="#i-qr" /></svg>显示二维码</button></div>
      <div className="set-row"><span className="ic-l"><svg className="ic"><use href="#i-network" /></svg></span><span className="rt"><span className="rn">网络面板</span><span className="rs">{netSub}</span></span><button className="btn btn-text sm" data-demo="" onClick={onRestartEngine}>重启引擎</button></div>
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
