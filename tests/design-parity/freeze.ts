/// <reference types="node" />
// tests/design-parity/freeze.ts
export async function freeze(): Promise<void> {
  // window.setTimeout：显式取浏览器版（返回 number），避免 DOM 与 Node 类型并存时解析成 Node 的 Timeout
  for (let i = window.setTimeout(() => {}, 0); i > 0; i--) clearTimeout(i);
  for (let i = requestAnimationFrame(() => {}); i > 0; i--) cancelAnimationFrame(i);
  for (const a of document.getAnimations()) {
    try {
      if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      else { a.pause(); a.currentTime = 0; }
    } catch {}
  }
  // 终结瞬态：setTheme() 给 body 加的 .theming 过渡类本该在 420ms 后由定时器移除，
  // 而上面刚清掉了所有定时器——不手动摘掉，设计稿一侧就会被定格在过渡态里（V-23）。
  document.body.classList.remove('theming');
  // 归一化装饰性随机参数（H7）：节点的微漂、星尘的位置与闪烁节奏，两侧拉平，不参与比对
  document.querySelectorAll<HTMLElement>('#world .node').forEach((el, i) => {
    el.style.animationDuration = '9s';
    el.style.animationDelay = -i + 's';
  });
  document.querySelectorAll<HTMLElement>('#l2 .star').forEach((el, i) => {
    el.style.left = (i * 37) % 100 + '%';
    el.style.top = (i * 53) % 100 + '%';
    el.style.animationDelay = '0s';
    el.style.animationDuration = '6s';
  });
  await document.fonts.ready;
}
