/// <reference types="node" />
// tests/design-geometry/audit.spec.ts —— 几何审计函数自己会不会报警：四类发现各人为制造一次，确认它抓得到；撤掉后报告回到干净
import { test, expect, type Page } from '@playwright/test';
import { openDesign } from '../design-parity/harness';
import { STATES } from '../design-parity/states';
import { auditGeometry, type GeometryArgs } from './audit';

const EMPTY = { overlaps: [], hOverflow: [], smallText: [], tinyTargets: [] };
const args = (compact = false): GeometryArgs => ({ root: '#l2 .cv-top', compact, cards: ['.cv-logo', '.cv-name', '.searchpill', '.gearBtn'] });

// 往页面里临时插一段样式，跑完撤掉
async function withStyle(page: Page, css: string, run: () => Promise<void>) {
  await page.evaluate((text: string) => {
    const style = document.createElement('style');
    style.id = 'audit-probe';
    style.textContent = text;
    document.head.appendChild(style);
  }, css);
  try {
    await run();
  } finally {
    await page.evaluate(() => document.getElementById('audit-probe')?.remove());
  }
}

test('干净的顶栏：四类发现都为空', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  expect(await design.page.evaluate(auditGeometry, args())).toEqual(EMPTY);
});

test('横向溢出会被抓到', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .cv-name{letter-spacing:2000px}', async () => {
    const report = await design.page.evaluate(auditGeometry, args());
    expect(report.hOverflow).toContain('div.cv-name');
  });
  expect(await design.page.evaluate(auditGeometry, args())).toEqual(EMPTY);
});

test('卡片重叠会被抓到', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .cv-logo{position:absolute;left:80px;top:20px}', async () => {
    const report = await design.page.evaluate(auditGeometry, args());
    expect(report.overlaps.length).toBeGreaterThan(0);
    expect(report.overlaps.map((pair) => pair.slice(0, 2).join(' ')).join(';')).toMatch(/cv-logo/);
  });
  expect(await design.page.evaluate(auditGeometry, args())).toEqual(EMPTY);
});

test('小于 12px 的文字会被抓到', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .cv-name{font-size:10px}', async () => {
    const report = await design.page.evaluate(auditGeometry, args());
    expect(report.smallText).toContain('div.cv-name');
  });
});

test('compact 档下小于 44×44 的触控目标会被抓到，其它档位不查', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .gearBtn{width:20px;height:20px;min-width:0;padding:0}', async () => {
    expect((await design.page.evaluate(auditGeometry, args(true))).tinyTargets).toContain('button.icon-btn.gearBtn');
    expect((await design.page.evaluate(auditGeometry, args(false))).tinyTargets).toEqual([]);
  });
});
