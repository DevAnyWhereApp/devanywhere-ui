/// <reference types="node" />
// tests/design-parity/fixture.spec.ts —— 固定装置路由：__design=1 时渲染固定装置页，否则是真实外壳
import { test, expect } from '@playwright/test';

const FIXTURE = '/m3x.html?__design=1';

test('__design=1 时按 URL 参数设定主题、档位与层级', async ({ page }) => {
  await page.goto(`${FIXTURE}&state=l2.topbar&size=compact&theme=lilac`);

  await expect(page.locator('html')).toHaveAttribute('data-design-fixture', '1');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'lilac');
  // 主题令牌真的换掉了：lilac 的 --primary 是 #6d5bd0（SSOT L63）
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim())).toBe('#6d5bd0');

  const canvas = page.locator('#app > #canvas');
  await expect(canvas).toHaveAttribute('data-size', 'compact');
  await expect(canvas).toHaveAttribute('data-level', '2');
  await expect(page.locator('#app > #canvas > #l2')).toHaveCount(1);
});

test('层级由状态 ID 的前缀推出：l1 → 1，l0 → 0', async ({ page }) => {
  await page.goto(`${FIXTURE}&state=l1.project`);
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-level', '1');

  await page.goto(`${FIXTURE}&state=l0.chat.perm`);
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-level', '0');
});

test('非法的档位与主题回退到 expanded / spring', async ({ page }) => {
  await page.goto(`${FIXTURE}&state=l2.topbar&size=tablet&theme=dark`);
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-size', 'expanded');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'spring');
});

test('不带 __design 时是真实外壳，不是固定装置', async ({ page }) => {
  await page.goto('/m3x.html');
  await expect(page.locator('#app > #canvas')).toHaveAttribute('data-size', 'expanded');
  await expect(page.locator('html')).not.toHaveAttribute('data-design-fixture', '1');
});
