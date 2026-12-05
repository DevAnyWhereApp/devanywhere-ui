/// <reference types="node" />
// tests/reachability/shell.spec.ts —— 外壳可达性（任务 8 = §7.5 任务 3.9 判据）。第一份连真实
// （隔离）后端的测试：npm run reachability，先 source ~/.devanywhere-wt-m3x/env.sh 的四个隔离
// 变量；playwright.reachability.config.ts 复用已在运行的实例（不自己起 dev）。
// 规则（补充说明 §1.5）：不得依赖「实例是干净的」——测试需要的项目/会话由测试自己经现有 API
// 创建（名字带唯一前缀），结束时只删除自己创建的；本 spec 的四个用例都不需要造数据，唯一的
// 数据依赖是「0 项目」这一前提本身——它没法靠造数据达成（造了就不是 0 了），所以「0 项目时…」
// 的断言只在实例确实没有别的项目时运行，否则 test.skip 并把当时的实例状态写进跳过原因。
import { expect, test, type Page } from '@playwright/test';

// 实例当前的项目清单（页内 fetch：与产品同一 origin、同一鉴权态；隔离实例 authRequired=false）
const instanceProjects = async (page: Page): Promise<Array<{ projectId: string; displayName: string }>> =>
  page.evaluate(async () => {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error(`GET /api/projects → ${res.status}`);
    return res.json() as Promise<Array<{ projectId: string; displayName: string }>>;
  });

test('N01 外壳可达：/ 打开画布，FAB 可见，菜单三项在', async ({ page }) => {
  await page.goto('/m3x.html'); // 迁移期路由（补充说明 §1.2）：新壳挂在 /m3x.html 的 basename 下
  await page.waitForSelector('#canvas');
  const fab = page.locator('#cvFab');
  await expect(fab).toBeVisible();
  await fab.click();
  const menu = page.locator('#cvFabMenu');
  await expect(menu).toHaveClass(/open/);
  for (const fm of ['session', 'project', 'terminal']) {
    await expect(menu.locator(`[data-fm="${fm}"]`)).toBeVisible();
  }
  await page.keyboard.press('Escape'); // Esc 链第②条：.fabmenu.open 全关
  await expect(menu).not.toHaveClass(/open/);
});

test('N02 3.9 判据：0 项目时能走到「新建项目」这个动作', async ({ page }) => {
  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  const projects = await instanceProjects(page);
  test.skip(
    projects.length > 0,
    `隔离实例当前有 ${projects.length} 个既有项目（${projects.map((p) => p.displayName).join('、') || '无名'}）——` +
    '「0 项目」没法靠造数据达成（造了就不是 0），按补充说明 §1.5 跳过；0 项目语义已由 parity 的 c24-l2 状态对账',
  );
  // 0 项目 → c24-l2 成立：空态画布就是第一入口
  await expect(page.locator('.sup-empty-canvas')).toBeVisible();
  const newProject = page.locator('.sup-empty-canvas .btn-filled');
  await expect(newProject).toHaveText(/新建项目/);
  await newProject.click(); // 第 7 期任务 6（C28）：直达新建项目向导第一步
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c28-wizard1');
  await expect(page.locator('#dlgWizard')).toHaveClass(/open/);
  await expect(page.locator('#dlgWizard .wz-1')).toBeVisible();
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(1)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-l2');

  // 次按钮「添加现有工作区」→ 同一向导预选「现有工作区」
  await page.locator('.sup-empty-canvas .btn-outlined').click();
  await expect(page.locator('#dlgWizard .wz-type[role="radio"]').nth(0)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);

  // FAB 菜单的项目动作同样直达向导
  await page.locator('#cvFab').click();
  await expect(page.locator('#cvFabMenu [data-fm="project"]')).toBeVisible();
  await page.locator('#cvFabMenu [data-fm="project"]').click();
  await expect(page.locator('#dlgWizard .wz-1')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgWizard')).toHaveCount(0);
});

test('N03 键盘路径：Tab 到 FAB → Enter 开菜单 → Esc 关 → 画布层 Esc 不抛错', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  // 初始就在画布层（data-level=2）：Esc 链十条全部未命中——无处可退但不能抛错
  await page.keyboard.press('Escape');
  let focused = '';
  for (let i = 0; i < 60; i++) {
    focused = await page.evaluate(() => document.activeElement?.id ?? '');
    if (focused === 'cvFab') break;
    await page.keyboard.press('Tab');
  }
  expect(focused, 'Tab 应能到达画布 FAB').toBe('cvFab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#cvFabMenu')).toHaveClass(/open/);
  await page.keyboard.press('Escape'); // Esc 链第②条：关 FAB 菜单
  await expect(page.locator('#cvFabMenu')).not.toHaveClass(/open/);
  await page.keyboard.press('Escape'); // 菜单已关、还在画布层：再次 Esc 无处可退，不抛错
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// 画布 FAB 菜单的「终端」：useCanvasActions.onFabAction 的 terminal 分支 → App 注入的 openTerminal（deps 里的
// 可选成员——漏传不报类型错、只会静默无效；p7 车道并入集成分支时漏过一次，由本用例钉住这条产品接线）。
test('N04 画布 FAB → 菜单「终端」→ L0 终端面（任务 1 接线：openTool + setPane + 新建标签）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  // 工具路由要带项目：项目列表没到之前 openTool 静默返回（useM3xNav.openTool 的 `if (!proj) return`）。
  // 先等首屏的 0 项目空态退场再点——否则量到的是启动窗口的竞态，不是这条接线。
  const projects = await instanceProjects(page);
  test.skip(projects.length === 0, '隔离实例 0 项目：工具路由无处落，跳过');
  await expect(page.locator('#canvas')).not.toHaveAttribute('data-sup', 'c24-l2', { timeout: 15_000 });
  expect(await page.locator('#pane-term').getAttribute('class'), '前置：终端 pane 未开').not.toMatch(/\bon\b/);
  await page.locator('#cvFab').click();
  await expect(page.locator('#cvFabMenu [data-fm="terminal"]')).toBeVisible();
  await page.locator('#cvFabMenu [data-fm="terminal"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-term')).toHaveClass(/on/, { timeout: 15_000 });
  // 终端面首开要现载 xterm 那一段模块图（冷起的 Vite 上最慢），标签随表面挂载后才出现——裕度同 data-level。
  await expect(page.locator('#pane-term .tmtab')).toHaveCount(1, { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
