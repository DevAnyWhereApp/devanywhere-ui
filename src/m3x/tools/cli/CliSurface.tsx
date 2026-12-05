// src/m3x/tools/cli/CliSurface.tsx —— CLI 会话表面（X1-412 第 6 期任务 2，C01 补稿）。
// DOM = sup-01 L1773-1781 的 React 化：.cliwrap > .cli-bar（.statuschip.ok 已连接、.cli-name.mono、
// 断开/重启两钮、.cli-bypass + .switch.warn role=switch）+ .tmbody.cli-body。ID/class 名逐字符对照
// （DOM 契约 §4.2），组件零样式规则（样式全部来自生成的切片 s22-sup.css / s07-terminal.css / s15-dialogs.css）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 sup-01 L1773-1781 的 CLI 输出演示行字面量，不发网络请求、不启 xterm/WS；
//   .cli-name 可经 demo.name 覆写（缺省 = SSOT 字面量）。
// - 产品模式：接既有 CLI 会话逻辑（行为锚点 = 上位计划 §1.7 C01 行 + Shell.tsx:40 / ShellHeader.tsx:29）：
//   useShellRuntime 的 isConnected / connectToShell / disconnectFromShell / isClaudeThemeOutdated；
//   bypassPermissions 偏好按 Shell 同款读种子（getClaudeSettings().skipPermissions）本地翻转，整段
//   .cli-bypass 仅 provider === 'claude' 渲染（ShellHeader showBypassToggle 同款判定，session.__provider
//   优先、回退 readSelectedProvider）。断开 = disconnectFromShell({suppressAutoConnect:true})；
//   重启 = Shell 的两段式（isRestarting 摘链 → useShellRuntime 的 isRestarting 效果断开 → 落下后
//   connectToShell({forceRestart:true})——直连调用会被 useShellConnection 的「已连接/连接中即 return」
//   守卫吞掉，不可达）。绕过旗标只在启动期生效，连接中翻转后走同一重启路径（Shell 同款）。
import { useCallback, useEffect, useRef, useState } from 'react'

// getClaudeSettings 走叶子模块（utils/chatStorage），不走 '@/modules/chat' 桶文件——固定装置页经
// fixture/states.tsx 静态引入本表面，桶文件会把 ChatInterface 整棵子树拖进固定装置 chunk 的模块图
// （fixtureGate 的 resetModules 全图重求值当场爆）。行为锚点不变（Shell.tsx:10 同一个函数）。
import { getClaudeSettings } from '@/modules/chat/utils/chatStorage'
import { useShellRuntime } from '@/modules/shell/hooks/useShellRuntime'
import { ThemeProvider } from '@/shared/context/ThemeContext'
import { readSelectedProvider } from '@/shared/selectedProvider'
import type { Project, ProjectSession } from '@/shared/types'
import { Icon } from '@/m3x/ui/Icon'

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。name 缺省 = sup-01 L1775 的 .cli-name 字面量。 */
export type DemoCli = {
  name?: string
}

/** sup-01 L1775 的 .cli-name 字面量（provider · 会话名，与固定装置的演示会话同源）。 */
const DEMO_NAME = 'claude · 修复 Chat 流式 Markdown 抖动'

/** 重启档（Shell.tsx:17 SHELL_RESTART_DELAY_MS）：isRestarting 落下前等待真实断链的窗口。 */
const SHELL_RESTART_DELAY_MS = 200

export type CliSurfaceProps = {
  /** 产品模式的 CLI 会话（旧数据层 ProjectSession：provider / title 取法见下）。演示模式忽略。 */
  session?: ProjectSession | null
  /** 产品模式的 PTY 宿主项目（旧数据层 Project，init 的 projectPath 来源）；null 时 runtime 挂不上。 */
  project?: Project | null
  demo?: DemoCli
}

export function CliSurface(props: CliSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <CliDemoSurface demo={props.demo} />
  }
  // 产品路径的 CliProductSurface → useShellRuntime（useShellRuntime.ts:69）消费旧壳 ThemeContext 的
  // isDarkMode（xterm 兜底配色），不供给就抛「useTheme must be used within a ThemeProvider」、React
  // 卸载整棵树（白屏）——与 TerminalSurface / SettingsDialog 同款处置：产品路径包一层被动挂载的
  // ThemeProvider（只读既有偏好，不调 setThemeMode / toggleDarkMode；它会按偏好给 <html> 加/摘 .dark
  // 类、改两个 meta，可见面为零——理由见 App.tsx 的供给说明）。注意：本批审计时点产品树还没有挂载
  // 本表面（#pane-cli 是 ImmersiveLayer 的空容器，ProjectLayer 的 CLI 工具节点由 supCli 门控、App
  // 不传）——这层包装是防御性的：后续接线（产品入口出现）时不再复发同类白屏。
  return (
    <ThemeProvider>
      <CliProductSurface session={props.session ?? null} project={props.project ?? null} />
    </ThemeProvider>
  )
}

// ---------------- 演示模式：sup-01 字面量（不发请求、不启 xterm/WS） ----------------

function CliDemoSurface({ demo }: { demo: DemoCli }): JSX.Element {
  const name = demo.name ?? DEMO_NAME
  return (
    <div className="cliwrap">
      <div className="cli-bar">
        <span className="statuschip ok">已连接</span>
        <span className="cli-name mono">{name}</span>
        <span className="cv-spacer" />
        <button className="btn btn-outlined sm"><Icon id="i-close" size={16} />断开</button>
        <button className="btn btn-outlined sm"><Icon id="i-refresh" size={16} />重启</button>
        <span className="cli-bypass"><span className="cli-bl">绕过权限</span><button className="switch warn on" role="switch" aria-checked="true" aria-label="绕过权限"><span className="thumb" /></button></span>
      </div>
      <div className="tmbody cli-body" aria-label="命令行输出">
        <div className="tl"><span className="prompt">╭─</span> Claude Code <span className="dim">· devanywhere-ui</span> <span className="box">bypass permissions</span></div>
        <div className="tl">{' '}</div>
        <div className="tl"><span className="k">›</span> 把 settled / pending 分段缓存做掉，先看 ChatMessagesPane</div>
        <div className="tl">{'  '}<span className="m">●</span>{' Read\u00A0\u00A0'}<span className="dim">src/modules/chat/transcript/StreamingMarkdown.tsx</span></div>
        <div className="tl">{'  '}<span className="m">●</span>{' Grep\u00A0\u00A0'}<span className="dim">splitStreamingMarkdown（12 个文件）</span></div>
        <div className="tl">{'  '}<span className="b">Edit</span> <span className="dim">streamingMarkdown.ts</span> <span className="m">+34 −8</span></div>
        <div className="tl">{' '}</div>
        <div className="tl"><span className="k">›</span> <span className="tcursor" /></div>
      </div>
    </div>
  )
}

// ---------------- 产品模式：既有 CLI 会话逻辑（Shell.tsx 行为锚点移植） ----------------

/** statuschip 非「已连接」态沿用 Shell 的 zh 文案口径（SSOT 未画中间态——随 C27 类缺口登记 CP，
 *  不擅自加变体；产品文案先复用既有 zh 串，i18n 键第 9 期成对补）。 */
function statusChip(isConnected: boolean, isRestarting: boolean, connecting: boolean): { cls: string; text: string } {
  if (isConnected) return { cls: 'statuschip ok', text: '已连接' }
  if (isRestarting) return { cls: 'statuschip warn', text: '重启中...' }
  if (connecting) return { cls: 'statuschip', text: '初始化中...' }
  return { cls: 'statuschip off', text: '已断开' }
}

function CliProductSurface({ session, project }: { session: ProjectSession | null; project: Project | null }): JSX.Element {
  // 偏好种子（Shell.tsx:54 同款）：读 composer 的持久化权限设置；开关只改本壳的后续启动。
  const [bypassPermissions, setBypassPermissions] = useState(() => getClaudeSettings().skipPermissions);
  // 重启两段式（Shell.tsx:51 / :211-221 同款）：isRestarting 只负责摘链窗口，落下后由效果补连。
  const [isRestarting, setIsRestarting] = useState(false);
  const restartTimerRef = useRef<number | null>(null);
  const restartAfterInitRef = useRef(false);

  const {
    terminalContainerRef,
    isConnected,
    isInitialized,
    isConnecting,
    isClaudeThemeOutdated,
    connectToShell,
    disconnectFromShell,
  } = useShellRuntime({
    selectedProject: project,
    selectedSession: session,
    initialCommand: null,
    isPlainShell: false,
    bypassPermissions,
    minimal: false,
    // CLI 面打开即续上会话（旧 CLI 页签的 autoConnect 语义）。
    autoConnect: true,
    isRestarting,
  });

  const handleRestartShell = useCallback(() => {
    restartAfterInitRef.current = true;
    setIsRestarting(true);
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
    }
    restartTimerRef.current = window.setTimeout(() => {
      setIsRestarting(false);
      restartTimerRef.current = null;
    }, SHELL_RESTART_DELAY_MS);
  }, []);

  // 摘链窗口落下且链路已断 → 带启动旗标重连（Shell.tsx:227-242 同款）。
  useEffect(() => {
    if (!restartAfterInitRef.current || isRestarting || !isInitialized || isConnected || isConnecting) {
      return;
    }
    restartAfterInitRef.current = false;
    connectToShell({ forceRestart: true });
  }, [connectToShell, isConnected, isConnecting, isInitialized, isRestarting]);

  // 卸载清定时器（Shell.tsx:153-159 同款）。
  useEffect(() => {
    return () => {
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    };
  }, []);

  // 主题过期提示（isClaudeThemeOutdated）：SSOT 的 cli-bar 没画提示槽位——snackbar 本体随第 7 期
  // 7.5 并轨，这里按既定口径 console.info（文案 = 既有 themeRestartHint zh 串）。
  useEffect(() => {
    if (isClaudeThemeOutdated) console.info('重启以将新主题应用到 Claude Code');
  }, [isClaudeThemeOutdated]);

  // 断开（Shell.tsx handleDisconnectShell 同款）：清重启链 + 抑制自动重连。
  const handleDisconnectShell = useCallback(() => {
    restartAfterInitRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    setIsRestarting(false);
    disconnectFromShell({ suppressAutoConnect: true });
  }, [disconnectFromShell]);

  // 绕过开关（Shell.tsx handleToggleBypassPermissions 同款）：旗标只在启动期生效，连接中翻转后重启。
  const handleToggleBypassPermissions = useCallback(() => {
    setBypassPermissions((enabled) => !enabled);
    if (isConnected) {
      handleRestartShell();
    }
  }, [handleRestartShell, isConnected]);

  // provider / 会话名（Shell.tsx:214 与 viewmodels §4.4 同款取法）。
  const provider = session?.__provider || readSelectedProvider();
  const sessionName = session?.title ?? session?.name ?? '';
  const chip = statusChip(isConnected, isRestarting, isConnecting || !isInitialized);

  return (
    <div className="cliwrap">
      <div className="cli-bar">
        <span className={chip.cls}>{chip.text}</span>
        <span className="cli-name mono">{provider} · {sessionName}</span>
        <span className="cv-spacer" />
        <button className="btn btn-outlined sm" onClick={handleDisconnectShell}><Icon id="i-close" size={16} />断开</button>
        <button className="btn btn-outlined sm" onClick={handleRestartShell}><Icon id="i-refresh" size={16} />重启</button>
        {provider === 'claude' && (
          <span className="cli-bypass">
            <span className="cli-bl">绕过权限</span>
            <button
              className={bypassPermissions ? 'switch warn on' : 'switch warn'}
              role="switch"
              aria-checked={bypassPermissions}
              aria-label="绕过权限"
              onClick={handleToggleBypassPermissions}
            ><span className="thumb" /></button>
          </span>
        )}
      </div>
      <div className="tmbody cli-body" aria-label="命令行输出">
        <div ref={terminalContainerRef} style={{ position: 'absolute', inset: 0, outline: 'none' }} />
      </div>
    </div>
  );
}
