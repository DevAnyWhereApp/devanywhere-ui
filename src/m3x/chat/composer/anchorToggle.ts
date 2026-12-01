// src/m3x/chat/composer/anchorToggle.ts —— composer chips 菜单的 anchor 开合语义（任务 5.7）。
// SSOT design-X1-refine-412.html L2578–2593 的 anchor 通用绑定原样移植：
//   点 chip（.anchor 里带 aria-expanded 的按钮）→ 排它开合本锚点的 .menu（同排别的 .menu.open、
//   别锚的 aria-expanded 归 false）；点 .anchor 外 → 全部收起。.open 是 class-即-状态
//   （ui/Menu 的 .menu.open 约定），Esc ①（shell/keyboard）按同一约定做 DOM 检测摘类——
//   菜单开合不进 React 状态（Esc 纪律：classList 即状态的层维持 DOM 检测，状态持有层才走回调），
//   React 对未变化的 className 不做 DOM 写入，手工加的 .open 因此不会在重渲染时被冲掉
//   （PermCard 的 toggleOpen 同款先例）。
import type { MouseEvent } from 'react';

type AnchorButton = EventTarget & Element;

/** 找到按钮所在锚点里它直属的菜单（SSOT 的 wrap.querySelector(':scope > .menu') 同款）。 */
const menuOf = (btn: Element): Element | null =>
  btn.parentElement?.querySelector(':scope > .menu') ?? null;

/** chip 点击：排它开合本锚点菜单 + 同步 aria-expanded（SSOT L2582–2590 逐句）。
    用在 React onClick 上——stopPropagation 先行，document closer 不得双触发。 */
export const toggleAnchorMenu = (event: MouseEvent<AnchorButton>): void => {
  event.stopPropagation();
  const btn = event.currentTarget;
  const menu = menuOf(btn);
  if (!menu) return;
  const open = menu.classList.contains('open');
  document.querySelectorAll('.menu.open').forEach((other) => {
    if (other !== menu) other.classList.remove('open');
  });
  document.querySelectorAll('.anchor>button[aria-expanded]').forEach((other) => {
    if (other !== btn) other.setAttribute('aria-expanded', 'false');
  });
  menu.classList.toggle('open');
  btn.setAttribute('aria-expanded', String(!open));
};

/** 菜单项点击后的收尾：摘本菜单 .open（SSOT L2555–2556/L2554/L2574 同款：菜单项自关本菜单，
    不动 chip 的 aria——SSOT 逐句语义）。 */
export const closeAnchorMenu = (menu: Element | null): void => {
  menu?.classList.remove('open');
};

/** 点 .anchor 外的 document closer（SSOT L2591–2593）：全关 + aria 全归 false。
    Composer 在挂载期间装一个 document 监听（组件内部只此一处 DOM 级副作用）。 */
export const closeAllAnchorMenus = (event: Event): void => {
  if ((event.target as Element | null)?.closest?.('.anchor')) return;
  document.querySelectorAll('.menu.open').forEach((menu) => menu.classList.remove('open'));
  document.querySelectorAll('.anchor>button[aria-expanded]').forEach((btn) =>
    btn.setAttribute('aria-expanded', 'false'),
  );
};
