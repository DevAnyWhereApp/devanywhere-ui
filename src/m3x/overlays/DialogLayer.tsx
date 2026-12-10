import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'

import { cx } from '@/m3x/ui/cx'

// 第 7 期任务 1：通用对话框容器（上位计划 §7.5 表 7.1 的 .dialog-layer / .dlg-scrim / .dlg，
// DOM 对照 SSOT L1676-1681 的 #dlgConfirm/#dlgWorktree 写法）。
// 焦点陷阱 / Esc / 滚动锁三件套自 src/shared/ui/Dialog.tsx:101,110-163 原样移植
// （=上位计划圈定 125-157 + 关闭还焦 110-120；165-174 打开自动聚焦不在移植范围，见尾注；
// 同一条 FOCUSABLE_SELECTOR、capture 阶段 stopPropagation、Tab 首尾循环、body.style.overflow
// 还原、关闭还焦）——不做任何「改进」。
// task9pre（CP5 议程⑩）叠层修正：多层叠开（设置层之上弹 requestConfirm 的 #dlgConfirm）时，
// 各实例各自在 document capture 注册 keydown 且 stopPropagation() 不阻断同一 EventTarget
// 同阶段的后续监听——两层 handler 同一次 Esc 事件双双执行（一次 Esc 同关两层）；滚动锁按实例
// 「存 prev/还原 prev」，双层同批卸载最后还原的是顶层的 prev='hidden'，整页滚动永久卡死。
// 改法（只动行为层，DOM/像素零变化）：
// 1) 模块级 openStack：open=true 入栈、卸载/open=false 出栈。Esc 只由栈顶实例处理——栈顶
//    onClose() + stopPropagation()（维持「keyboard.ts 的 bubble 兜底不再收到」的通道约定）；
//    非栈顶实例对 Esc 不做任何事（不关、也不 stopPropagation）。栈顶判定在 handler 内查栈，
//    与监听器注册顺序无关（同批叠开/错峰开合、父组件换 onClose 引用重挂监听都成立）。
// 2) 引用计数滚动锁：首个实例打开时保存 body.style.overflow 现值并写 'hidden'，最后一个实例
//    关闭时还原保存值；中间层开合不触碰保存值（同批卸载任何清理顺序都对）。
// Esc 通道约定不变：本容器的 capture 先行并拦截（栈顶），keyboard.ts 的 bubble 兜底不再收到；
// 同一对话框只能关一次（dialogLayer.test 钉住）。关闭动作统一走 onClose（状态关闭，
// 第 3 期台账 L181 裁定：React 状态持有的层不许摘类）。
// open=false 不渲染（Dialog.tsx:176 同款）；DOM 契约（§4.2）：class 与 id 名与 SSOT 一字不改。
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

// —— 叠层栈 + 引用计数滚动锁（模块级：跨全部 DialogLayer 实例共享） ——
type StackToken = { readonly kind: 'dialog-layer' }
const openStack: StackToken[] = []
let scrollLockDepth = 0
let scrollLockSaved: string | null = null

const acquireScrollLock = () => {
  if (scrollLockDepth === 0) {
    scrollLockSaved = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  scrollLockDepth += 1
}

const releaseScrollLock = () => {
  scrollLockDepth -= 1
  if (scrollLockDepth === 0 && scrollLockSaved !== null) {
    document.body.style.overflow = scrollLockSaved
    scrollLockSaved = null
  }
}

export type DialogLayerProps = {
  /** .dialog-layer 的 id（dlgSettingsLayer/dlgConfirm/…，DOM 契约不改名）。 */
  id: string
  open: boolean
  /** .dlg | .dlg.wide（设置/向导用 wide；compact 变体类由切片按 #canvas[data-size] 自管）。 */
  variant?: 'default' | 'wide'
  /** .dlg 上的追加类（C20 施工批追加，缺省不传 = 既有调用点 DOM 零变化）：Git 确认弹窗的
   *  Git 变体 "sup sup-c20-git"（sup-01 C20 段的对账根/整合规则锚点）。 */
  dlgClassName?: string
  /** 缺省 dialog；删除确认用 alertdialog（SSOT 同款）。 */
  role?: 'dialog' | 'alertdialog'
  ariaLabel: string
  /** scrim 点击、[data-dlg-close]、Esc 统一走它（状态关闭）。 */
  onClose: () => void
  /** #dlgIssue 的内联宽 min(600px,100%) 等（SSOT 的内联 style 原样转录）。 */
  style?: CSSProperties
  children: ReactNode
}

export function DialogLayer({ id, open, variant, dlgClassName, role = 'dialog', ariaLabel, onClose, style, children }: DialogLayerProps) {
  const contentRef = useRef<HTMLDivElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  // 本实例在 openStack 里的身份凭据（实例生命周期内稳定；open 反复翻转按同一 token 进出栈）。
  const stackTokenRef = useRef<StackToken>({ kind: 'dialog-layer' })

  // Save the element that had focus before opening, restore on close（Dialog.tsx:110-120 原样；
  // 容器没有触发钮的概念，还原目标就是打开前的元素）。
  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement;
    } else if (previousFocusRef.current) {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  // 叠层栈 + 引用计数滚动锁（CP5 议程⑩）：只随 open 进出，不依赖 onClose——父组件换 onClose
  // 引用只重挂 Esc 监听（下一个 effect），不重入栈、不重存滚动锁原值。
  useEffect(() => {
    if (!open) return;
    const token = stackTokenRef.current;
    openStack.push(token);
    acquireScrollLock();
    return () => {
      const i = openStack.indexOf(token);
      if (i !== -1) openStack.splice(i, 1);
      releaseScrollLock();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // 栈感知（CP5 议程⑩）：Esc 只由栈顶处理——栈顶 onClose + stopPropagation（keyboard.ts
        // 的 bubble 兜底不再收到）；非栈顶不作为（不关、也不 stopPropagation）。
        if (openStack[openStack.length - 1] !== stackTokenRef.current) return;
        e.stopPropagation();
        onClose();
        return;
      }

      // Focus trap: Tab / Shift+Tab cycle within the dialog（Dialog.tsx:133-150 原样）
      if (e.key === 'Tab' && contentRef.current) {
        const focusable = Array.from(
          contentRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, onClose]);

  // 注：Dialog.tsx:165-174 的「打开时自动聚焦首个可聚焦元素」不在移植范围——上位计划 §7.5 表 7.1
  // 圈定的移植源是 125-157（焦点陷阱/Esc/滚动锁）+ 关闭还焦（110-120），计划 Review Focus 1 的
  // 逐项清单也没有它；且固定装置态下 rAF 的脚本聚焦会让 :focus-visible 外框进 ov.confirm/ov.worktree
  // 的 W3 截图（设计侧无焦点），砸既有 12 例硬门禁。SSOT 的对话框同样不抢焦点（openDlg 只摘类）。

  if (!open) return null;

  // 关闭通道：scrim（自带 data-dlg-close）与容器内任何 [data-dlg-close] 子元素统一走 onClose。
  const handleLayerClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest?.('[data-dlg-close]')) onClose()
  }

  return (
    <div className="dialog-layer open" id={id} onClick={handleLayerClick}>
      <div className="dlg-scrim" data-dlg-close="" />
      <div
        ref={contentRef}
        className={cx('dlg', variant === 'wide' && 'wide', dlgClassName)}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        style={style}
      >
        {children}
      </div>
    </div>
  )
}
