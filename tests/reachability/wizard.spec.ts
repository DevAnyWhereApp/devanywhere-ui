/// <reference types="node" />
// tests/reachability/wizard.spec.ts —— 第 7 期任务 6（= §7.5 任务 7.6）：
// 新建项目向导（C28）可达性验证：画布 FAB / compact dock FAB / 0 项目空态四处入口直达向导第一步，
// 以及步骤 1 → 步骤 2 → 返回 → Esc 关闭与 data-sup 切换。
import { expect, test, type Page } from '@playwright/test';

// 墙钟预算与本套件其它 spec 对齐（chat / tools / git-dialogs 同为 120s）。Playwright 默认 30s 对本文件的
// 十来步真实 UI 操作太贴身：2026-12-10 W1-d 全量跑整机负载高、整套慢约一倍，N11 走到 34.7s 撞默认墙钟
// 判败（同日隔离复跑 18.1s、基线全量 11.7s）。只放宽用例墙钟——断言与断言级超时一字不动
// （2026-12-10 reachability 卫生批，实测依据见该批报告）。
test.setTimeout(120_000);

const instanceProjects = async (page: Page): Promise<Array<{ projectId: string }>> =>
  page.evaluate(async () => {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error(`GET /api/projects → ${res.status}`);
    return res.json() as Promise<Array<{ projectId: string }>>;
  });

test('N11 新建项目向导可达：画布 FAB 与 compact dock FAB 直达向导并完成步骤切换与关闭', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');

  // 1) 画布 FAB → 新建项目 → 向导第一步（c28-wizard1）
  await page.locator('#cvFab').click();
  await expect(page.locator('#cvFabMenu')).toHaveClass(/open/);
  await page.locator('#cvFabMenu [data-fm="project"]').click();

  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard1');
  await expect(page.locator('#dlgWizard')).toHaveClass(/open/);
  await expect(page.locator('#dlgWizard .wz-1')).toBeVisible();
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(1)).toHaveAttribute('aria-checked', 'true');

  // 切换工作区类型 radiogroup → 填路径 → 下一步 → 步骤 2（c28-wizard2）→ 返回 → 取消关闭
  await page.locator('#dlgWizard .wz-type[role="radio"]').nth(0).click();
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(0)).toHaveAttribute('aria-checked', 'true');
  await page.locator('#dlgWizard input[aria-label="工作区路径"]').fill('/tmp/reachability-preview');
  await page.locator('#dlgWizard .wz-acts-1 .btn-filled').click();

  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard2');
  await expect(page.locator('#dlgWizard .wz-2')).toBeVisible();
  await expect(page.locator('#dlgWizard .wz-review .rs')).toContainText('/tmp/reachability-preview');

  await page.locator('#dlgWizard .wz-acts-2 .btn-text').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard1');
  await page.locator('#dlgWizard .wz-acts-1 [data-dlg-close]').click();
  await expect(page.locator('#dlgWizard')).toHaveCount(0);

  // 2) compact 档（390×844）dock FAB → 新建项目 → 向导第一步
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-size', 'compact');
  await page.locator('#dockFab').click();
  await expect(page.locator('#dockFabMenu')).toHaveClass(/open/);
  await page.locator('#dockFabMenu [data-fm="project"]').click();
  await expect(page.locator('#dlgWizard .wz-1')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);

  expect(errors, '向导交互流程不应有未捕获异常').toEqual([]);
});

test('N11b 0 项目空态 → 点「新建项目」走到向导第一步，点「添加现有工作区」预选现有工作区', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  const liveProjects = await instanceProjects(page);

  // 若隔离实例当前已有外部自动扫描项目（如 /），在当前页仅拦截 GET /api/projects 返回空数组以
  // 验证真实的 0 项目 EmptyCanvas → WizardDialog 首步流；若实例本身 0 项目则直连真实后端无拦截。
  if (liveProjects.length > 0) {
    await page.route('**/api/projects', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: '[]',
        });
        return;
      }
      await route.continue();
    });
    await page.reload();
    await page.waitForSelector('#canvas');
  }

  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-l2');
  await expect(page.locator('.sup-empty-canvas')).toBeVisible();

  // 主按钮「新建项目」→ 向导第一步（默认新建工作区）
  await page.locator('.sup-empty-canvas .btn-filled').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard1');
  await expect(page.locator('#dlgWizard')).toHaveClass(/open/);
  await expect(page.locator('#dlgWizard .wz-1')).toBeVisible();
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(1)).toHaveAttribute('aria-checked', 'true');

  // Esc 关闭后还原 c24-l2，空态画布依然可见
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-l2');
  await expect(page.locator('.sup-empty-canvas')).toBeVisible();

  // 次按钮「添加现有工作区」→ 同一向导预选「现有工作区」
  await page.locator('.sup-empty-canvas .btn-outlined').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard1');
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(0)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-l2');

  expect(errors, '0 项目空态进向导流程不应有未捕获异常').toEqual([]);
});
