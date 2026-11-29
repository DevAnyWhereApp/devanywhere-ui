/// <reference types="node" />
// tests/design-parity/size.spec.ts —— 尺寸引擎（SSOT L2785）：窗口宽度落到三档之一，写进 #canvas[data-size]，并随窗口变化实时更新
import { test, expect, type Page } from '@playwright/test';
import { closeDesignContexts, trackContext } from './harness';
import type { Size } from '../../src/m3x/shell/CanvasRoot';

// SSOT 的 matchMedia 表：(max-width:600px) compact、(max-width:1023px) medium、(min-width:1024px) expanded，先命中者胜。
// 所以 600 整属于 compact——M3 的文字口径是 Compact < 600，相差这 1 像素；以设计稿的可执行代码为准（计划 DEC-07）。
const CASES: Array<[width: number, expected: Size]> = [
  [390, 'compact'],
  [599, 'compact'],
  [600, 'compact'],
  [601, 'medium'],
  [760, 'medium'],
  [1023, 'medium'],
  [1024, 'expanded'],
  [1440, 'expanded'],
];

const canvasSize = (page: Page) => page.locator('#app > #canvas').getAttribute('data-size');

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

for (const [width, expected] of CASES) {
  test(`视口宽 ${width} → ${expected}`, async ({ browser }) => {
    const ctx = trackContext(await browser.newContext({ viewport: { width, height: 800 }, baseURL: test.info().project.use.baseURL }));
    const page = await ctx.newPage();
    await page.goto('/m3x.html');
    await page.waitForSelector('#app > #canvas');
    expect(await canvasSize(page)).toBe(expected);
  });
}

test('窗口变窄变宽时实时换档，不用刷新', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/m3x.html');
  await page.waitForSelector('#app > #canvas');
  expect(await canvasSize(page)).toBe('expanded');

  await page.setViewportSize({ width: 500, height: 800 });
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-size', 'compact');

  await page.setViewportSize({ width: 800, height: 800 });
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-size', 'medium');
});
