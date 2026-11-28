/// <reference types="node" />
// tests/design-geometry/audit.ts
export type GeometryArgs = { root: string; compact: boolean; cards: ReadonlyArray<string> };
export type GeometryReport = { overlaps: string[][]; hOverflow: string[]; smallText: string[]; tinyTargets: string[] };

export function auditGeometry({ root, compact, cards }: GeometryArgs): GeometryReport {
  const scope = document.querySelector(root)!;
  const rect = (el: Element) => el.getBoundingClientRect();
  const visible = (el: Element) => {
    const r = rect(el);
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  };
  const name = (el: Element) => el.tagName.toLowerCase() + '.' + [...(el as HTMLElement).classList].join('.');
  const els = [...scope.querySelectorAll('*')].filter(visible);

  const overlaps: string[][] = [];
  const cardEls = els.filter((el) => cards.some((c) => el.matches(c)));
  for (let i = 0; i < cardEls.length; i++) for (let j = i + 1; j < cardEls.length; j++) {
    const a = rect(cardEls[i]);
    const b = rect(cardEls[j]);
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 0 && h > 0 && w * h > 4 && !cardEls[i].contains(cardEls[j]) && !cardEls[j].contains(cardEls[i])) {
      overlaps.push([name(cardEls[i]), name(cardEls[j]), String(Math.round(w * h))]);
    }
  }

  // W5「横向溢出」的精确代理（补充说明 §1 逐字）：流内内容比元素自己的内边距盒更宽才算溢出。
  // 三道免疫：便宜的前置判断；滚动容器（内容比盒子宽是它的工作方式）；设计上的单行省略（文字没有出容器）。
  // 函数仍是「不引用模块作用域的纯函数」（Playwright 按源码注入页面执行）。
  const hOverflow = els.filter((el) => {
    if (el.scrollWidth - el.clientWidth <= 1) return false;                       // 便宜的前置判断，保持原样
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowX)) return false;                          // 滚动容器：内容比盒子宽是它的工作方式（原有）
    if (s.textOverflow === 'ellipsis' && s.whiteSpace === 'nowrap') return false; // 设计上的单行省略：文字没有出容器
    const box = rect(el);
    const left = box.left + el.clientLeft;                                        // 内边距盒
    const right = left + el.clientWidth;
    const beyond = (l: number, r: number) => r > right + 1 || l < left - 1;
    for (const node of el.childNodes) {
      if (node.nodeType === 3) {                                                   // 直接文本：按 Range 取每一行的矩形
        if (!node.nodeValue!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (beyond(r.left, r.right)) return true;
      } else if (node.nodeType === 1) {                                            // 子元素：只看参与本元素布局的
        const child = node as Element;
        const pos = getComputedStyle(child).position;
        if (pos === 'absolute' || pos === 'fixed') continue;                       // 外扩的装饰、绝对定位的卡片不计
        const r = rect(child);
        if (r.width > 0 && r.height > 0 && beyond(r.left, r.right)) return true;
      }
    }
    return false;
  }).map(name);

  const smallText = els.filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12
  ).map(name);

  const tinyTargets = compact ? els.filter((el) =>
    el.matches('button, a, input, select, textarea, [role="button"], [tabindex]') && (rect(el).width < 44 || rect(el).height < 44)
  ).map(name) : [];

  return { overlaps, hOverflow, smallText, tinyTargets };
}
