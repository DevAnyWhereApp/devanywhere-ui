// src/m3x/overlays/feedback.tsx —— 第 7 期任务 4：统一反馈服务（上位计划 §7.5 任务 7.5）。
// 模块级 store 是新旧两壳共用的唯一反馈入口（取代 FileTree toast 与全部原生 confirm 弹窗；
// Review Focus 4 的两壳并存裁定：统一反馈服务放这里，store + <FeedbackHost/>，新旧两个入口各挂
// 一个 host，src/App.tsx 挂在旧壳根、m3x App 挂在 #canvas 内——替换不能让旧壳在迁移期（至第 10 期）
// 丢失确认）。
//
// SSOT 逐处对照：
// - .snackbar 样式 L738-742（切片 s17-snackbar.css，组件零样式）；DOM L1743：
//   <div class="snackbar" id="snackbar"><span id="snackText"></span><button id="snackClose">知道了</button></div>
// - snack() L1889：置文本 → 加 .show → clearTimeout 重置 → 2600ms 后摘 .show。只摘类、不清文本，
//   连击（重复调用）重置计时——这里逐条同款，退场后 #snackText 保留最后一条文案。
// - 确认对话框复用 ConfirmDialog（#dlgConfirm，ov.confirm 对账通过的那套结构）；Esc / scrim / 取消钮
//   都走 DialogLayer 的 onClose = resolve(false)（Esc=取消，接口原文），确认钮 resolve(true)。
//   确认请求串行排队：一次只开一个，先到先答（两个 requestConfirm 同时到达不互相顶掉）。
import { useSyncExternalStore } from 'react'

import { ConfirmDialog } from '@/m3x/overlays/ConfirmDialog'
import { cx } from '@/m3x/ui/cx'

// ---------------- snackbar store（模块级单例） ----------------

// 快照对象只在状态变化时整体替换（useSyncExternalStore 的 getSnapshot 要求稳定值）。
// shown=false 后 message 保留——SSOT 只摘 .show 不清 #snackText。
type SnackSnapshot = { message: string; shown: boolean }
let snackSnapshot: SnackSnapshot = { message: '', shown: false }
let snackTimer: number | null = null
const snackSubscribers = new Set<() => void>()

const emitSnack = () => {
  for (const listener of snackSubscribers) listener()
}

const hideSnack = () => {
  if (snackTimer !== null) {
    window.clearTimeout(snackTimer)
    snackTimer = null
  }
  if (!snackSnapshot.shown) return
  snackSnapshot = { message: snackSnapshot.message, shown: false }
  emitSnack()
}

const SNACK_AUTO_DISMISS_MS = 2600 // SSOT L1889：setTimeout(…, 2600)

// fast-refresh 的 only-export-components 提示在这是预期形态：子计划任务 4 的 Files 原文就是
// 「Create: src/m3x/overlays/feedback.tsx」单文件承载 store 三原语 + <FeedbackHost/>（服务与
// 呈现端不可拆），两条 export 前定向豁免（App.tsx 的 exhaustive-deps 豁免同一先例）。

/** 2600ms 自动消失；重复调用重置计时（SSOT snack() 同款）。新旧两壳唯一的 snackbar 入口。 */
// oxlint-disable-next-line react/only-export-components
export function showSnackbar(message: string): void {
  snackSnapshot = { message, shown: true }
  emitSnack()
  if (snackTimer !== null) window.clearTimeout(snackTimer)
  snackTimer = window.setTimeout(() => {
    snackTimer = null
    hideSnack()
  }, SNACK_AUTO_DISMISS_MS)
}

// ---------------- confirm store（模块级单例；串行队列） ----------------

export type ConfirmRequestOptions = {
  ariaLabel: string
  title: string
  body: string
  confirmLabel: string
  cancelLabel?: string // 缺省「取消」（接口原文）
}

type QueuedConfirm = ConfirmRequestOptions & { resolve: (confirmed: boolean) => void }

const confirmQueue: QueuedConfirm[] = []
const confirmSubscribers = new Set<() => void>()

const emitConfirm = () => {
  for (const listener of confirmSubscribers) listener()
}

// 确认钮不关容器（ConfirmDialog 既有语义：成败语义在持有者）——这里持有者是本 store，
// settle 即出队 + resolve + 通知重渲染；只允许队首被 settle 一次。
const settleConfirm = (request: QueuedConfirm, confirmed: boolean) => {
  if (confirmQueue[0] !== request) return
  confirmQueue.shift()
  emitConfirm()
  request.resolve(confirmed)
}

/**
 * 统一确认服务：Promise<boolean>，Esc / scrim / 取消钮 = false，确认钮 = true。
 * 一次只呈现一个（先到先答），后续请求排队等待。
 */
// oxlint-disable-next-line react/only-export-components
export function requestConfirm(opts: ConfirmRequestOptions): Promise<boolean> {
  return new Promise((resolve) => {
    confirmQueue.push({
      ariaLabel: opts.ariaLabel,
      title: opts.title,
      body: opts.body,
      confirmLabel: opts.confirmLabel,
      cancelLabel: opts.cancelLabel ?? '取消',
      resolve,
    })
    emitConfirm()
  })
}

const subscribeSnack = (listener: () => void) => {
  snackSubscribers.add(listener)
  return () => { snackSubscribers.delete(listener) }
}

const subscribeConfirm = (listener: () => void) => {
  confirmSubscribers.add(listener)
  return () => { confirmSubscribers.delete(listener) }
}

/**
 * 统一反馈的呈现端：#snackbar（SSOT L1743 逐字符）+ 排队中的确认对话框（#dlgConfirm）。
 * 新壳挂 #canvas 内、旧壳挂根各一次（Review Focus 4 两壳并存裁定）；store 是模块级单例，
 * 多挂一个 host 不会出两份状态，但按裁定各壳只挂一次。
 */
export function FeedbackHost(): JSX.Element {
  const snack = useSyncExternalStore(subscribeSnack, () => snackSnapshot)
  const confirm = useSyncExternalStore(subscribeConfirm, () => confirmQueue[0] ?? null)

  return (
    <>
      <div className={cx('snackbar', snack.shown && 'show')} id="snackbar">
        <span id="snackText">{snack.message}</span>
        <button id="snackClose" onClick={hideSnack}>知道了</button>
      </div>
      {/* 恒挂载 + open={confirm !== null}：DialogLayer 仅在 open: true → false 且保持挂载时
          执行关闭还焦（open=false 时 DialogLayer 自行返回 null，空闲 DOM 仍为零）。 */}
      <ConfirmDialog
        id="dlgConfirm"
        open={confirm !== null}
        ariaLabel={confirm?.ariaLabel ?? ''}
        titleId="confirmTitle"
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        cancelLabel={confirm?.cancelLabel ?? '取消'}
        confirmLabel={confirm?.confirmLabel ?? ''}
        onCancel={() => { if (confirm) settleConfirm(confirm, false) }}
        onConfirm={() => { if (confirm) settleConfirm(confirm, true) }}
      />
    </>
  )
}
