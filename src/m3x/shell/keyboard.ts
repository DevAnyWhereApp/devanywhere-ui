// src/m3x/shell/keyboard.ts —— 键盘快捷键与 Esc 链（SSOT L2857-2881 逐条移植；每条命中即 return，
// 十条顺序不可换）。判定一律用 DOM 查询 + data-level / data-bubble 属性（补充说明 §1.3），这样
// 第 5–8 期把那些层补进来时键盘链不用改。已接线的层——动作一律经回调交状态持有方，键盘链不摘类：
// ⌘K 面板（第 7 期任务 7：onPalette → App 的 togglePalette / Esc ③ → onPaletteClose）、
// 对话框（第 7 期任务 1：onDialogClose → 先 useDialogs.closeTopmost（settings→wizard→worktree→
// issue→cost；/cost 的开态已并入状态机——收口批 CP5 议程⑨），落空再按集成树的自持状态
// 对话框收尾 #dlgRename（renameOpen）→ #dlgConfirm（cancelDelete）；
// 打开的 DialogLayer 自身在 capture 阶段拦 Esc 并 stopPropagation，本条只在没被拦住时到达）、
// 登录屏（第 7 期任务 5 / 裁定④：onScrLoginEsc——真实鉴权门不可 Esc 退出，产品侧 no-op）、
// 终端内搜索（第 6 期任务 1：Esc ⑤ → onTermSearchClose）、运行指示器（第 5 期任务 6：
// Esc ⑥ → onIndicatorStop，回调缺省的壳维持第 3 期的摘类行为，向后兼容）。
// 终端三快捷键（Ctrl+Shift+` / Ctrl+Shift+F / Esc ⑤）自第 6 期任务 1 起接真实行为
// （App 经终端命令总线落到 ToolPanes 的 TerminalSurface）。
export type KeyboardHandlers = {
  /** ⌘K / Ctrl+K（SSOT togglePalette）：第 7 期起接 App 的 togglePalette()（无参翻转，open 状态在 App）。 */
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
  /** Esc 链第③条：#searchview.open 的关闭动作（语义不变：检测仍 DOM 查询、动作经回调）。
   *  第 7 期起 = App 的 togglePalette(false)——⌘K 面板的 open 状态由 React 持有，键盘链不摘类
   *  （同第④条的教训：摘类会让 DOM 与状态失配，重挂载即复活、再次触发时 vdom 不变而不落类）。 */
  onPaletteClose: () => void
  /** Esc 链第④条：.dialog-layer.open / .dialog-layer.sup 的关闭动作（语义不变：检测仍 DOM 查询、
   *  动作经回调；.sup 壳 = W1-e 小批②的补稿弹窗层，常挂形态无 .open，见链④分支注）。
   *  第 7 期起 = 先 useDialogs.closeTopmost()（顶层对话框状态机按 SSOT DOM 顺序关最上层），
   *  全关落空再回退 #dlgConfirm 的状态关闭（canvas.cancelDelete）。已由 React 状态持有的对话框
   *  必须经状态关闭——摘类会让 DOM 与状态失配（重挂载即复活、再次触发时 vdom 不变而不落类）。
   *  注意：打开的容器（DialogLayer）自己已在 capture 阶段拦 Esc 并 stopPropagation，本条通常
   *  只在容器没接住时到达（如 Enter 合成、被移除的层），兜底语义保留。 */
  onDialogClose: () => void
  /** Esc 链第⑥条：#indicator 的停止动作（第 5 期任务 6 登记）。show class 已由 React 状态持有
   *  （Indicator 的 running）——有回调走回调（Esc 纪律：状态持有层走回调，摘类会失配复活）；
   *  回调缺省（未接线的壳）维持第 3 期的摘类行为，向后兼容。 */
  onIndicatorStop?: () => void
  /** Esc 链第⑧条：#scrLogin.open 时的回调（第 7 期任务 5 / 裁定④：真实鉴权门不可 Esc 退出，
   *  产品实现为 no-op；SSOT 的 openScr('workspace') 仅是演示稿架语义。链结构不变，命中即 return）。 */
  onScrLoginEsc: () => void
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
    // ③ #searchview.open（⌘K 空间搜索，第 7 期）：检测保留 DOM 查询（SSOT 的做法），动作委托给
    // onPaletteClose——第 7 期 ⌘K 面板（Palette）已接同一回调：open 状态在 App（paletteOpen），
    // 由 React 状态持有，摘类会让 DOM 与状态失配（Esc ④ 同教训）。
    const sv = document.getElementById('searchview')
    if (sv?.classList.contains('open')) {
      handlers.onPaletteClose()
      return
    }
    // ④ .dialog-layer.open / .dialog-layer.sup（对话框层）：检测仍用 DOM 查询（SSOT 的做法），
    // 动作委托给 onDialogClose——第 7 期对话框体系（DialogLayer + useDialogs）已接同一回调：
    // 先关顶层对话框状态机里最上层的，全关落空再关 #dlgConfirm（React 状态持有，修复轮 1 I1，
    // 摘类会让 DOM 与状态失配）。W1-e 小批②跟进批（2026-12-12）扩入 .sup 壳：补稿弹窗层壳是
    // 常挂形态（无 .open、可见性走 data-sup 放出规则），产品只在开态挂载（数据在场才挂载），
    // 检测按「壳在场」语义成立；关闭动作仍归 closeTopmost 状态机（KIND_ORDER 链末四类），
    // 键盘不摘类。此前只查 .open 时补稿壳漏检，Esc 落到层级分支把用户踢回画布（评审 P1）。
    const dl = document.querySelector('.dialog-layer.open, .dialog-layer.sup')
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
    // ⑧ #scrLogin.open（登录屏，第 7 期任务 5 / 裁定④：真实鉴权门不可 Esc 退出，交回调处理、不摘类；
    // 产品侧传 no-op；链结构不变，命中即 return 不落到层级分支 ⑨/⑩）。
    const scrLogin = document.getElementById('scrLogin')
    if (scrLogin?.classList.contains('open')) {
      handlers.onScrLoginEsc()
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
