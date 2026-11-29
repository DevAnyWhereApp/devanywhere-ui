/// <reference types="node" />
// tests/design-parity/theme.spec.ts —— 主题引擎在真实入口上的行为：持久化的主题首帧生效、根令牌与 SSOT 一致、旧壳的偏好被迁移
import { test, expect, type Browser, type Page } from '@playwright/test';
import { THEMES, closeDesignContexts, openDesignPage, trackContext } from './harness';

const rootPrimary = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
const storedTheme = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('user-preferences') || '{}').theme ?? null);

// 手工 context 不回收会滞留在 worker 常驻浏览器里（2026-11-30 事故）。
test.afterEach(closeDesignContexts);

/** 带着一份已保存的主题偏好打开真实入口（不经固定装置）。 */
async function openWithStoredTheme(browser: Browser, stored: string | null): Promise<Page> {
  const ctx = trackContext(await browser.newContext({ baseURL: test.info().project.use.baseURL }));
  if (stored !== null) {
    await ctx.addInitScript((theme: string) => {
      if (!localStorage.getItem('user-preferences')) {
        localStorage.setItem('user-preferences', JSON.stringify({ theme }));
      }
    }, stored);
    // 任务 4 起 m3x 入口挂了 AuthProvider（WebSocketProvider 的硬依赖），旧 auth 栈挂载即按服务器
    // 事实 hydrate 偏好（userSettings.ts 的设计：服务器是事实源，localStorage 只是首帧镜像）。
    // 在测试上下文内拦截偏好读取，让服务器与「用户已保存的主题」一致（dark 是旧壳遗留值，
    // 服务器上是迁移后的 spring）——断言在 hydrate 前后都稳定；不改共享后端的真实状态。
    await ctx.route('**/api/user/preferences', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ success: true, preferences: { theme: stored === 'dark' ? 'spring' : stored } }),
      }));
  }
  const page = await ctx.newPage();
  await page.goto('/m3x.html');
  await page.waitForSelector('#app > #canvas');
  return page;
}

for (const theme of THEMES) {
  test(`已保存的主题 ${theme}：首帧即生效，根令牌与 SSOT 相同`, async ({ browser }) => {
    const design = await openDesignPage(browser);
    const expected = await design.evaluate((t: string) => {
      (window as any).setTheme(t);
      return getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
    }, theme);

    const page = await openWithStoredTheme(browser, theme);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme);
    expect(await rootPrimary(page)).toBe(expected);
  });
}

test('旧壳留下的 dark 偏好：迁移为 spring，并写回偏好存储', async ({ browser }) => {
  const page = await openWithStoredTheme(browser, 'dark');
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('spring');
  await expect.poll(() => storedTheme(page)).toBe('spring');
});
