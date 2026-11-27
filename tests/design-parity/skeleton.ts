/// <reference types="node" />
// tests/design-parity/skeleton.ts
export function skeleton(root: string): string[] {
  return [...document.querySelector(root)!.querySelectorAll<HTMLElement | SVGElement>('*')].map((el) => {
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
