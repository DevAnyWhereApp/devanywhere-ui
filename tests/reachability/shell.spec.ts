/// <reference types="node" />
// tests/reachability/shell.spec.ts —— 外壳可达性（任务 8 = §7.5 任务 3.9 判据）。第一份连真实
// （隔离）后端的测试：npm run reachability，先 source ~/.devanywhere-wt-m3x/env.sh 的四个隔离
// 变量；playwright.reachability.config.ts 复用已在运行的实例（不自己起 dev）。
// 规则（补充说明 §1.5）：不得依赖「实例是干净的」——测试需要的项目/会话由测试自己经现有 API
// 创建（名字带唯一前缀），结束时只删除自己创建的；本 spec 的四个用例都不需要造数据，唯一的
// 数据依赖是「0 项目」这一前提本身——它没法靠造数据达成（造了就不是 0 了），所以「0 项目时…」
// 的断言只在实例确实没有别的项目时运行，否则 test.skip 并把当时的实例状态写进跳过原因。
import { expect, test, type Page } from '@playwright/test';

// 墙钟预算与本套件其它 spec 对齐（chat / tools / git-dialogs 同为 120s）。Playwright 默认 30s 太贴身：
// 2026-12-10 W1-d 全量跑整机负载高、整套慢约一倍，N04 走到 21.0s（默认墙钟的 70%）、同批 wizard.spec
// 的 N11 直接撞穿。只放宽用例墙钟——断言与断言级超时一字不动（2026-12-10 reachability 卫生批）。
test.setTimeout(120_000);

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

// Tab 停靠点 = DOM 顺序里可见、未禁用的可聚焦元素（隐藏面板里的按钮不算）。[href] 只认 HTML 链接：
// 图标里的 SVG <use href="#…"> 也带 href 但不可聚焦，算进去会把「前一个停靠点」错指到一个 <use> 上。
const FOCUSABLE =
  'a[href],area[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

test('N03 键盘路径：Tab 到 FAB → Enter 开菜单 → Esc 关 → 画布层 Esc 不抛错', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  // 等首屏数据落定再量（有项目时 0 项目空态 data-sup=c24-l2 退场；0 项目实例等满后照常继续）：会话节点
  // 各自是一个 Tab 停靠点（SSOT L1990 的 tabindex=0），FAB 在 DOM 里排在全部节点之后（SSOT L1130）——
  // 隔离实例 202 个节点时 FAB 前面有数千个停靠点，节点没渲染时只有个位数。此前「从页首按 60 次 Tab」
  // 的写法只有在跑赢数据加载时才通过（12-05 全量里败、单跑过），量到的是竞态而不是键盘路径。
  await page
    .waitForFunction(() => document.querySelector('#canvas')?.getAttribute('data-sup') !== 'c24-l2', undefined, { timeout: 15_000 })
    .catch(() => {});
  // 初始就在画布层（data-level=2）：Esc 链十条全部未命中——无处可退但不能抛错
  await page.keyboard.press('Escape');
  // 不从页首逐个 Tab 穿过全部节点（次数随实例数据量变）：把焦点放到 Tab 顺序里 FAB 的前一个停靠点上，
  // 按一次 Tab 必须落到 FAB——钉的是「FAB 在 Tab 顺序里、紧随画布内容之后、能被键盘激活」。
  const order = await page.evaluateHandle((sel) => {
    const isStop = (el: Element): boolean => {
      if (el.closest('[hidden], [inert]')) return false;
      return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const stops = [...document.querySelectorAll(sel)].filter(isStop);
    const index = stops.findIndex((el) => el.id === 'cvFab');
    return { index, previous: index > 0 ? (stops[index - 1] as HTMLElement) : null };
  }, FOCUSABLE);
  const index = await (await order.getProperty('index')).jsonValue();
  expect(index, '#cvFab 应是可见的可聚焦元素（在 Tab 顺序里）').toBeGreaterThanOrEqual(0);
  const previous = (await order.getProperty('previous')).asElement();
  if (previous) await previous.focus();
  else await page.evaluate(() => ((document.activeElement as HTMLElement | null)?.blur()));
  await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() => document.activeElement?.id ?? ''),
    `从前一个停靠点按一次 Tab 应落到画布 FAB（FAB 前有 ${index} 个停靠点）`,
  ).toBe('cvFab');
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
