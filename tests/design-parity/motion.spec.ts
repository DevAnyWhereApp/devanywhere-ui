/// <reference types="node" />
// tests/design-parity/motion.spec.ts —— W4 动效一致（第一步）：springLinear 与设计稿逐字节一致，且 App 的根元素真的装上了这些令牌
import { test, expect, type Page } from '@playwright/test';
import { closeDesignContexts, openDesignPage, SSOT_URL } from './harness';
import { springLinear } from '../../src/m3x/motion/spring';

// openDesignPage 的手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

const CASES: Array<[number, number, number]> = [[1600, 0.8, 240], [650, 0.82, 520], [320, 0.88, 700], [1400, 1, 300]];
// SSOT L1845–1850 写到 :root 上的六个令牌
const ROOT_TOKENS = ['--sp-fast', '--sp-fast-d', '--sp-def', '--sp-def-d', '--sp-slow', '--sp-slow-d',
  '--ef-fast', '--ef-fast-d', '--ef-def', '--ef-def-d', '--ef-slow', '--ef-slow-d'];

const rootTokens = (page: Page) => page.evaluate((names: string[]) => {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(names.map((name) => [name, cs.getPropertyValue(name).trim()]));
}, ROOT_TOKENS);

for (const [k, zeta, dur] of CASES) {
  test(`springLinear(${k}, ${zeta}, ${dur}) 与 SSOT 逐字节一致`, async ({ browser }) => {
    const page = await openDesignPage(browser);
    const expected = await page.evaluate(([k, z, d]) => (window as any).springLinear(k, z, d), [k, zeta, dur]);
    expect(springLinear(k, zeta, dur)).toBe(expected);
  });
}

test('App 的根元素装上了与 SSOT 相同的 spring / effects 令牌', async ({ page, browser }) => {
  const design = await openDesignPage(browser);
  const expected = await rootTokens(design);

  await page.goto('/m3x.html');
  await page.waitForSelector('#app > #canvas');
  expect(await rootTokens(page)).toEqual(expected);
});
