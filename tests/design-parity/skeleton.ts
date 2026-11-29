/// <reference types="node" />
// tests/design-parity/skeleton.ts
// visibleOnly（任务 8，补稿件状态用）：只遍历实际渲染出来的元素——自身或祖先 display:none、
// 或自身计算 visibility 为 hidden 的元素跳过（visibility 是继承属性，计算值已含祖先链与
// 显式覆盖；display 不继承，所以要向上走）。过滤必须两侧同一函数同一结果。
export function skeleton({ root, visibleOnly = false }: { root: string; visibleOnly?: boolean }): string[] {
  const isRendered = (el: Element): boolean => {
    if (!visibleOnly) return true;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    for (let e = el.parentElement; e; e = e.parentElement) {
      if (getComputedStyle(e).display === 'none') return false;
    }
    return true;
  };
  return [...document.querySelector(root)!.querySelectorAll<HTMLElement | SVGElement>('*')].filter(isRendered).map((el) => {
    const isSvg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    const style = Array.from(el.style).sort().map((p) => p + ':' + el.style.getPropertyValue(p)).join(';');
    const own = [...el.childNodes].filter((n) => n.nodeType === 3)
      .map((n) => n.nodeValue!.replace(/\s+/g, ' ')).join('').trim();
    const data = [...el.attributes].filter((a) => a.name.startsWith('data-'))
      .map((a) => a.name + '=' + a.value).sort().join(' ');
    return [(isSvg ? 'svg:' : '') + el.tagName.toLowerCase(), el.id,
            [...el.classList].sort().join(' '), data, own, style].join('|');
  });
}
