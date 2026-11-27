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

  const hOverflow = els.filter((el) => {
    const s = getComputedStyle(el);
    return !/(auto|scroll)/.test(s.overflowX) && el.scrollWidth - el.clientWidth > 1;
  }).map(name);

  const smallText = els.filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12
  ).map(name);

  const tinyTargets = compact ? els.filter((el) =>
    el.matches('button, a, input, select, textarea, [role="button"], [tabindex]') && (rect(el).width < 44 || rect(el).height < 44)
  ).map(name) : [];

  return { overlaps, hOverflow, smallText, tinyTargets };
}
