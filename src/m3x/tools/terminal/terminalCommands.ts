// src/m3x/tools/terminal/terminalCommands.ts —— 终端命令总线（任务 1 接线）。
// App 层的键盘回调（Ctrl+Shift+` / Ctrl+Shift+F / Esc ⑤）与 FAB terminal 分支不能直接摸到
// portal 里 TerminalSurface 的组件状态，经这条模块级总线转发；SSOT 里 TM 是页面全局，
// newTmTab 在 pane 未开时也生效——对应的时序语义是「没有监听者就排队，表面挂载即消费」
// （openTool 先换路由，React 提交挂载晚于快捷键处理函数返回，排队的 newTab 不能丢）。
export type TerminalCommands = {
  newTab: () => void;
  openSearch: () => void;
  closeSearch: () => void;
};

let live: TerminalCommands | null = null;
let pendingNewTabs = 0;

/** App 层（键盘 / FAB）唯一入口。 */
export const terminalCommands = {
  newTab(): void {
    if (live) {
      live.newTab();
    } else {
      pendingNewTabs += 1;
    }
  },
  openSearch(): void {
    live?.openSearch();
  },
  closeSearch(): void {
    live?.closeSearch();
  },
};

/** TerminalSurface 产品模式挂载时注册自己；卸载时传 null。 */
export function attachTerminalCommands(next: TerminalCommands | null): void {
  live = next;
}

/** 挂载时取走排队的 newTab 数（取完清零；仅供表面挂载路径与测试复位用）。 */
export function takePendingTerminalNewTabs(): number {
  const n = pendingNewTabs;
  pendingNewTabs = 0;
  return n;
}
