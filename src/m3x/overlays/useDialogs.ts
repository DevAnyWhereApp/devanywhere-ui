import { useCallback, useState } from 'react'

import type { SettingsMainTab } from '@/shared/types'

// 第 7 期任务 1：顶层对话框状态机（上位计划 §7.5 任务 7.1 的 Produces 接口）。
// 单个 hook 持有全部顶层对话框；Esc 链④（keyboard.ts onDialogClose）由此「关最上层开着的」，
// 全关落空时 App 再回退到画布删除确认链的取消（canvas.cancelDelete）。
// #dlgConfirm 不在其中——它仍由 useCanvasActions 的 pendingDelete 状态持有（修复轮 1 I1 的既定
// 口径），closeTopmost 落空即轮到它。

/** 顶层对话框的类（每个类对应一个 .dialog-layer 的 id：dlgSettingsLayer/dlgWizard/dlgWorktree/dlgIssue/dlgCost；
 * W1-e 小批② 追加补稿弹窗四类：dlgCmdHelp/dlgCmdStatus/dlgCmdModels/dlgModelLib——层壳本体由
 * 补稿组件自持（.dialog-layer.sup，可见性走 data-sup 切片规则），这里只持开态供 Esc ④ 关闭）。 */
export type DialogKind = 'settings' | 'wizard' | 'worktree' | 'issue' | 'cost'
  | 'cmdhelp' | 'cmdstatus' | 'cmdmodels' | 'modellib'

// SSOT DOM 顺序（#dlgSettingsLayer → #dlgWizard → #dlgWorktree → #dlgIssue → #dlgCost）：
// closeTopmost 按它关第一个开着的（wizard 在补稿件的 #dlgSettingsLayer 之后）。
// W1-e 小批②：补稿弹窗四类追加在链**末**——它们的层壳挂在 App 对话框家族最后（后挂在上），
// 且四类互斥（App 的命令结果 effect 同开一屏），彼此顺序无语义，仅保证「开着时 closeTopmost 认领」
// （弹窗底栏的「按 Esc 关闭弹窗」契约——Esc ④ 经本机关闭）。既有五类顺序与行为零变化。
const KIND_ORDER: readonly DialogKind[] = ['settings', 'wizard', 'worktree', 'issue', 'cost', 'cmdhelp', 'cmdstatus', 'cmdmodels', 'modellib']

// SSOT L1580：设置对话框的初始节是 agents（§1.6 三份清单修正的口径基准）。
const DEFAULT_SETTINGS_TAB: SettingsMainTab = 'agents'

export function useDialogs(): {
  isOpen: (k: DialogKind) => boolean
  /** openDialog('settings', {settingsTab}) 带的初值；不带参数重开时保持上一分区（SSOT 的
      openSettings 不动 nav 选中态）。settings/wizard 未落地时它只被状态机持有（任务 2 消费）。 */
  settingsTab: SettingsMainTab
  openDialog: (k: DialogKind, arg?: { settingsTab?: SettingsMainTab }) => void
  closeDialog: (k: DialogKind) => void
  /** 按 SSOT DOM 顺序（settings→wizard→worktree→issue→cost）关第一个开着的；全关返回 false。 */
  closeTopmost: () => boolean
} {
  const [open, setOpen] = useState<Partial<Record<DialogKind, true>>>({})
  const [settingsTab, setSettingsTab] = useState<SettingsMainTab>(DEFAULT_SETTINGS_TAB)

  const isOpen = useCallback(
    (k: DialogKind) => open[k] === true,
    [open],
  )

  const openDialog = useCallback((k: DialogKind, arg?: { settingsTab?: SettingsMainTab }) => {
    if (arg?.settingsTab) setSettingsTab(arg.settingsTab)
    setOpen((prev) => (prev[k] ? prev : { ...prev, [k]: true }))
  }, [])

  const closeDialog = useCallback((k: DialogKind) => {
    setOpen((prev) => {
      if (!prev[k]) return prev
      const next = { ...prev }
      delete next[k]
      return next
    })
  }, [])

  const closeTopmost = useCallback(() => {
    const top = KIND_ORDER.find((k) => open[k])
    if (!top) return false
    closeDialog(top)
    return true
  }, [open, closeDialog])

  return { isOpen, settingsTab, openDialog, closeDialog, closeTopmost }
}
