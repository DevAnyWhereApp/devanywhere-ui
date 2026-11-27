/// <reference types="node" />
// tests/design-parity/entry.spec.ts —— 新入口的冒烟测试：m3x.html 渲染产品根、令牌与 sprite 来自 SSOT、旧入口不受影响
import { test, expect, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error}`));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  return errors;
}

test('m3x.html 渲染产品根 #app > #canvas，并带上 SSOT 的令牌与 sprite', async ({ page }) => {
  const errors = collectErrors(page);

  const response = await page.goto('/m3x.html');
  expect(response?.status()).toBe(200);

  const root = page.locator('#app > #canvas');
  await expect(root).toHaveAttribute('data-size', 'expanded');
  await expect(root).toHaveAttribute('data-level', '2');

  // 令牌来自 SSOT 的 spring 主题（L20：--bg:#e0ead8；L22：--primary:#2e7d43）
  const tokens = await page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
    bodyBg: getComputedStyle(document.body).backgroundColor,
  }));
  expect(tokens).toEqual({ theme: 'spring', primary: '#2e7d43', bodyBg: 'rgb(224, 234, 216)' });

  // sprite：SSOT L1004–1075 的 72 个 <symbol>
  await expect(page.locator('svg[aria-hidden="true"] symbol')).toHaveCount(72);
  await expect(page.locator('symbol#i-logo')).toHaveCount(1);

  expect(errors).toEqual([]);
});

test('旧入口 / 不受影响：仍是原来的应用', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#root')).toHaveCount(1);
  await expect(page.locator('#app > #canvas')).toHaveCount(0);
});
