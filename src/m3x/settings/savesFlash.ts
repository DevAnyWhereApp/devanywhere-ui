import { useEffect, useState } from 'react'

// 第 7 期任务 2：.saves 的 show 映射（flashSave L2745 语义）——saveStatus 点亮 .show，1600ms 后
// 退场；连击重置计时；saveStatus 清空（控制器 2s 清理或出错复位）即熄灭。独立成模块
// （组件文件只留组件——fast-refresh 纪律）。
// 状态转移用渲染期受守卫的 setState（React 官方「adjusting state when a prop changes」模式，
// 不经 effect——App.tsx l1Sticky 同款，规避 set-state-in-effect 的 React Compiler 提示）；
// 控制器每次保存先 setSaveStatus(null)（saveSettings 首行）再置回值，「再次保存重新点亮」
// 走的就是 null→值 这个转移。1600ms 的退场计时器回调里摘灯（异步回调不受渲染期禁令约束）。
export function useSavesFlash(saveStatus: 'success' | 'error' | null): boolean {
  const [show, setShow] = useState(false)
  const [tracked, setTracked] = useState<'success' | 'error' | null>(saveStatus)
  if (saveStatus !== tracked) {
    setTracked(saveStatus)
    setShow(saveStatus !== null)
  }
  useEffect(() => {
    if (saveStatus === null) return
    const timer = window.setTimeout(() => setShow(false), 1600)
    return () => window.clearTimeout(timer)
  }, [saveStatus])
  return show
}
