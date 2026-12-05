// src/m3x/shell/keyboard.ts —— 键盘快捷键与 Esc 链（SSOT L2857-2881 逐条移植；每条命中即 return，
// 十条顺序不可换）。判定一律用 DOM 查询 + data-level / data-bubble 属性（补充说明 §1.3），这样
// 第 5–8 期把那些层补进来时键盘链不用改——还没移植的层（searchview、dialog-layer、
// indicator、scrLogin）现在查不到就是「未命中」。
// ⌘K 面板（第 7 期）只到占位回调；终端三快捷键（Ctrl+Shift+` / Ctrl+Shift+F / Esc ⑤）自第 6 期
// 任务 1 起接真实行为（App 经终端命令总线落到 ToolPanes 的 TerminalSurface）。
export type KeyboardHandlers = {
  /** ⌘K / Ctrl+K（SSOT togglePalette）：⌘K 面板第 7 期，占位回调。 */
  onPalette: () => void
  /** Ctrl+Shift+`（SSOT L2862 openTool('term')+setPane('term')+newTmTab）：App 接真实三连。 */
  onTermNew: () => void
  /** Ctrl+Shift+F（仅 #pane-term.on 时，SSOT tmSearchShow）：App 接终端命令总线的 openSearch。 */
  onTermSearch: () => void
  /** Esc 链第⑤条：#tmSearch.show 的关闭动作。终端搜索条由 React 状态持有（TerminalSurface 的
   *  useTerminalSearch），必须经状态关闭——摘类会让 DOM 与状态失配（重渲染/重挂载即复活，
   *  再次触发时 vdom 不变而不落类）。检测仍用 DOM 查询（SSOT 的做法），动作委托本回调
   *  （第④条 onDialogClose 的任务 7 I1 先例）。 */
  onTermSearchClose: () => void
  /** Esc 链的气泡分支（SSOT exitBubbles(); toCanvas(true)）与层级 1 分支 / 层级 0 的无 l1 兜底。 */
  toCanvas: (opts?: { instant?: boolean }) => void
  /** Esc 链层级 0 且 #l1 带着时：等同点 [data-trail="1"]（useM3xNav.trailTo1，退场动画回 L1）。 */
  backToL1: () => void
  /** Esc 链第④条：.dialog-layer.open 的关闭动作。已由 React 状态持有的对话框（#dlgConfirm ←
   *  useCanvasActions 的 pendingDelete）必须经状态关闭——摘类会让 DOM 与状态失配（重挂载即复活、
   *  再次触发时 vdom 不变而不落类）。尚未移植的通用对话框层（第 7 期体系）届时接同一个回调。 */
  onDialogClose: () => void
  /** Esc 链第⑥条：#indicator 的停止动作（第 5 期任务 6 登记）。show class 已由 React 状态持有
   *  （Indicator 的 running）——有回调走回调（Esc 纪律：状态持有层走回调，摘类会失配复活）；
   *  回调缺省（未接线的壳）维持第 3 期的摘类行为，向后兼容。 */
  onIndicatorStop?: () => void
}

export function installKeyboard(handlers: KeyboardHandlers): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    // SSOT L2858：三个快捷键顺序判定、不互斥不短路；Esc 分支里才逐条 return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      handlers.onPalette()
    }
    if (e.ctrlKey && e.shiftKey && (e.key === '`' || e.code === 'Backquote')) {
      e.preventDefault()
      handlers.onTermNew()
    }
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') {
      if (document.getElementById('pane-term')?.classList.contains('on')) {
        e.preventDefault()
        handlers.onTermSearch()
      }
    }
    if (e.key !== 'Escape') return
    // —— Esc 链十条（SSOT L2866-2881），顺序不可换，每条命中即 return ——
    // ① .menu.open：关最后一个（模型菜单等第 5 期的 .menu 已经在用这个约定）
    const openMenus = document.querySelectorAll('.menu.open')
    if (openMenus.length) {
      openMenus[openMenus.length - 1].classList.remove('open')
      return
    }
    // ② .fabmenu.open：全关（画布 FAB 与 dock FAB 的菜单）
    const openFabmenus = document.querySelectorAll('.fabmenu.open')
    if (openFabmenus.length) {
      openFabmenus.forEach((m) => m.classList.remove('open'))
      return
    }
    // ③ #searchview.open（⌘K 空间搜索，第 7 期）
    const sv = document.getElementById('searchview')
    if (sv?.classList.contains('open')) {
      sv.classList.remove('open')
      return
    }
    // ④ .dialog-layer.open（对话框层）：检测仍用 DOM 查询（SSOT 的做法），动作委托给 onDialogClose——
    // #dlgConfirm 已由 React 状态持有（修复轮 1 I1），摘类会让 DOM 与状态失配；第 7 期的通用对话框层
    // 接入时走同一个回调。
    const dl = document.querySelector('.dialog-layer.open')
    if (dl) {
      handlers.onDialogClose()
      return
    }
    // ⑤ #tmSearch.show（终端内搜索，第 6 期）：搜索条由 React 状态持有（TerminalSurface 的
    // useTerminalSearch），动作经 onTermSearchClose 状态关闭（任务 7 I1 先例）；类不由键盘摘。
    const tms = document.getElementById('tmSearch')
    if (tms?.classList.contains('show')) {
      handlers.onTermSearchClose()
      return
    }
    // ⑥ #indicator.show（运行指示器，第 5 期任务 6）：有 onIndicatorStop 走状态回调（running 状态
    //    持有层落类，键盘不摘——onDialogClose 同款纪律）；无回调维持摘类（第 3 期行为，向后兼容）
    const indicator = document.getElementById('indicator')
    if (indicator?.classList.contains('show')) {
      if (handlers.onIndicatorStop) handlers.onIndicatorStop()
      else indicator.classList.remove('show')
      return
    }
    // ⑦ 气泡模式（SSOT bubbleMode()=data-bubble="1" → exitBubbles(); toCanvas(true)；exitBubbles 随任务 8）
    if (document.getElementById('canvas')?.getAttribute('data-bubble') === '1') {
      handlers.toCanvas({ instant: true })
      return
    }
    // ⑧ #scrLogin.open（登录屏，第 7 期；openScr('workspace') 随其移植）
    const scrLogin = document.getElementById('scrLogin')
    if (scrLogin?.classList.contains('open')) {
      scrLogin.classList.remove('open')
      return
    }
    // ⑨ 层级 0：#l1 带着就回 L1（等同点 [data-trail="1"]：退场动画），否则回画布（SSOT L2876-2879）
    if (document.getElementById('canvas')?.getAttribute('data-level') === '0') {
      if (document.getElementById('l1')?.classList.contains('show')) handlers.backToL1()
      else handlers.toCanvas({ instant: false })
      return
    }
    // ⑩ 层级 1：回画布（SSOT L2880）
    if (document.getElementById('canvas')?.getAttribute('data-level') === '1') {
      handlers.toCanvas({ instant: false })
    }
  }
  document.addEventListener('keydown', onKeyDown)
  return () => document.removeEventListener('keydown', onKeyDown)
}
