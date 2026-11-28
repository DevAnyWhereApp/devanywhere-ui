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
  // .cv-name 在 SSOT L135 默认 ellipsis+nowrap（设计上的单行省略，新判据免疫：文字没有出容器）。
  // 注记偏离（待控制者确认，见任务 3 报告）：补充说明表格称本用例注入 letter-spacing 后「仍然通过」，
  // 实测会被免疫分支豁免——这里加 text-overflow:clip 覆盖，让元素回到「直接文本过宽」分支，用例语义不变。
  await withStyle(design.page, '#l2 .cv-top .cv-name{letter-spacing:2000px;text-overflow:clip}', async () => {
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

// —— hOverflow 精确判据（补充说明 §1）的每条分支：报警 / 免疫各备一例。先写免疫用例（旧判据下必红）。 ——

test('外扩的装饰（绝对定位伪元素画到盒子外）不算溢出', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(
    design.page,
    "#l2 .cv-top .cv-logo{position:relative} #l2 .cv-top .cv-logo::after{content:'';position:absolute;inset:-5px;border:1px solid red}",
    async () => {
      const swMinusCw = await design.page.evaluate(() => {
        const el = document.querySelector('#l2 .cv-top .cv-logo')!;
        return el.scrollWidth - el.clientWidth;
      });
      expect(swMinusCw, '探针有效：装饰环确实把 scrollWidth 撑出了内边距盒').toBeGreaterThan(1);
      expect(await design.page.evaluate(auditGeometry, args())).toEqual(EMPTY);
    },
  );
});

test('设计上的单行省略（ellipsis+nowrap）不算溢出', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .cv-name{max-width:40px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}', async () => {
    const swMinusCw = await design.page.evaluate(() => {
      const el = document.querySelector('#l2 .cv-top .cv-name')!;
      return el.scrollWidth - el.clientWidth;
    });
    expect(swMinusCw, '探针有效：省略号裁剪前内容确实比盒子宽').toBeGreaterThan(1);
    expect(await design.page.evaluate(auditGeometry, args())).toEqual(EMPTY);
  });
});

test('流内子元素过宽算溢出', async ({ browser }) => {
  const design = await openDesign(browser, 'expanded', 'spring', STATES[0]);
  await withStyle(design.page, '#l2 .cv-top .cv-logo svg{display:block;min-width:2000px}', async () => {
    const report = await design.page.evaluate(auditGeometry, args());
    expect(report.hOverflow).toContain('div.cv-logo');
  });
});
