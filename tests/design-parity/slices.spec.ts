/// <reference types="node" />
// tests/design-parity/slices.spec.ts
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { closeDesignContexts, trackPage } from './harness';

const OUT = fileURLToPath(new URL('../../src/m3x/generated/', import.meta.url));
const SSOT_FILE = new URL('../../design-proposals/m3x/design-X1-refine-412.html', import.meta.url).href;
const SUP01_FILE = new URL('../../design-proposals/m3x/design-X1-412-sup-01.html', import.meta.url).href;
const SUP02_FILE = new URL('../../design-proposals/m3x/design-X1-412-sup-02.html', import.meta.url).href;

// 手工 page 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

// 自包含（V-16）：把样式表里的规则拍平成序列化文本，媒体规则按子规则展开。
// dropHarness = true 时剔除稿架规则（§1.4 的 H 表）与设备画框规则——那是刻意不移植的。
// onlySheetId：只收某个 <style id> 的规则（补稿件里除了 sup 段还有 SSOT 的转录，
// 转录不是事实源——SSOT 本身才是——所以对账只看 sup 段）。
function collectRules({ dropHarness, onlySheetId }: { dropHarness: boolean; onlySheetId?: string }): string[] {
  const HARNESS = /^#toolbar\b|^\.tb-|^#sizebar\b|^#stage\b|^#notesPanel\b|^\.np-|^body$|^#canvas$|^#canvas\[data-size="(medium|compact)"\]$/;
  const skip = (sel: string | undefined) => dropHarness && sel !== undefined && HARNESS.test(sel);
  const out: string[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSMediaRule) {
        for (const c of Array.from(r.cssRules)) if (!skip((c as CSSStyleRule).selectorText)) out.push(`@media ${r.conditionText} :: ${c.cssText}`);
        continue;
      }
      if (r instanceof CSSStyleRule) { if (!skip(r.selectorText)) out.push(r.cssText); continue; }
      out.push(r.cssText);
    }
  };
  for (const s of Array.from(document.styleSheets)) {
    if (onlySheetId && (s.ownerNode as Element)?.id !== onlySheetId) continue;
    walk(s.cssRules);
  }
  return out;
}

const tally = (rules: string[]) => { const m = new Map<string, number>(); for (const r of rules) m.set(r, (m.get(r) ?? 0) + 1); return m; };

test('切片无损：生成切片解析出的规则 = SSOT 的规则 + sup-01 sup 段 + sup-02 sup 段 − 稿架规则', async ({ browser }) => {
  const bundle = readdirSync(OUT).filter((f) => /^s\d\d-.*\.css$/.test(f)).sort()
    .map((f) => readFileSync(OUT + f, 'utf8')).join('\n');
  expect(bundle).not.toMatch(/<\/?style/);

  const design: Page = await trackPage(browser);
  await design.goto(SSOT_FILE);
  const expected = await design.evaluate(collectRules, { dropHarness: true });

  // 补稿件（CP2 批准）：它的 <style id="sup"> 段切为 s22，是这 17 个状态的事实源；其余段是 SSOT 的转录，不计入。
  const sup: Page = await trackPage(browser);
  await sup.goto(SUP01_FILE);
  const supRules = await sup.evaluate(collectRules, { dropHarness: true, onlySheetId: 'sup' });
  // 补稿02（CP4 批准）：C30 会话重命名，sup 段切为 s23。本段零新增 CSS（只有注释），CSSOM 不产生规则，
  // 这里照 onlySheetId 先例照样收段——注释行哪天换成真规则，本测试自动跟上。
  const sup2: Page = await trackPage(browser);
  await sup2.goto(SUP02_FILE);
  const sup2Rules = await sup2.evaluate(collectRules, { dropHarness: true, onlySheetId: 'sup' });
  const expectedAll = [...expected, ...supRules, ...sup2Rules];

  const blank: Page = await trackPage(browser);
  await blank.setContent(`<style>${bundle}</style>`);
  const actual = await blank.evaluate(collectRules, { dropHarness: false });

  const e = tally(expectedAll), a = tally(actual);
  const diff = [...new Set([...e.keys(), ...a.keys()])].filter((r) => e.get(r) !== a.get(r));
  expect(diff, '与设计事实源不一致的规则').toEqual([]);
});
