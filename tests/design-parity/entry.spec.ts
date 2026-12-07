/// <reference types="node" />
// tests/design-parity/entry.spec.ts —— 新入口的冒烟测试：m3x.html 渲染产品根、令牌与 sprite 来自 SSOT、旧入口不受影响
import { test, expect, type Page } from '@playwright/test';

// CP5 议程②【12-06 预裁】：本文件两例的 page.goto 在新起的 Vite 进程上耗时 25.5s（首次转换
// 整个模块图；globalSetup 预热后通常远小于此）——显式超时只放宽墙钟，断言一字不动。
test.setTimeout(90_000);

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

  // sprite：SSOT 的 72 个 <symbol>（L1009–1080，CP3 修订后行号）+ 补稿件增量 3 个（DEV-013 通道：
  // extract 的追加-only sprite 增量进产品 sprite，登记表 DEV-014 同源）——i-archive（任务 8）与
  // i-rows / i-table（8b-1 C19 视图三键，d1f5660 提取追加）= 75。
  // 本断言曾在第 8 期漏更新（CP3 收尾复跑时暴露并修正）；8b-1 的 +2 又因 entry 长期被布置依赖
  // （隔离后端缺席）挡在此断言之前而未暴露，2026-12-07 C20 首步全量 parity 带后端跑时暴露并修正。
  await expect(page.locator('svg[aria-hidden="true"] symbol')).toHaveCount(75);
  await expect(page.locator('symbol#i-logo')).toHaveCount(1);

  expect(errors).toEqual([]);
});

test('旧入口 / 不受影响：仍是原来的应用', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#root')).toHaveCount(1);
  await expect(page.locator('#app > #canvas')).toHaveCount(0);
});
