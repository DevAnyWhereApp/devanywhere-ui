/// <reference types="node" />
// tests/reachability/board-snack-palette.spec.ts —— 8b-4b②（看板 Issue 详情 + snackbar 四面 +
// ⌘K Git 分区）与 8b-4b③ 跟进小批（lane/8b4b3：⌘K 文件 / 提交·分支两分区真实数据）的产品可达性
// 钉子。B 族（tools.spec 的 U01/U02 已被 8b-4a 占用、U03 起归 8b-4b① CLI 车道——本文件另立 B 族
// 避免撞号，族与文件对齐口径同 9b-乙 S 族先例）：
// - B01 看板 Issue 详情可达：产品看板 Load 真实 GitHub 公开仓（microsoft/TypeScript，服务端
//   既有只读代理 /api/github-issues，无令牌走匿名限额）→ 两列真卡片 → 点卡 → #dlgIssue 开且
//   详情真值到达（正文非「—」——api.githubIssues.issue 的既有出口合并）→ 可见性级断言
//   （toBeVisible + 包围盒，C01 盲区先例）；状态 chip 反映真实状态（P3-4）。
// - B02 snackbar 可见性：#ghRepo 填非法格式 → Load → 统一反馈呈现（#snackbar.show +
//   #snackText 真文案，可见性级 = toBeVisible + 包围盒——console 不可见的盲区先例）。
// - B03 ⌘K Git 分区真实可达：⌘K 开产品 palette → Git 分区三条快捷动作在场（8b-4b② 注册）→
//   点「从远程获取」→ openTool('git') 真派发（#pane-git.on + .gitwrap 渲染）。
// - B04 ⌘K 文件 / 提交·分支两分区真实数据可达（8b-4b③，lane/8b4b3）：夹具项目带真实文件与
//   git 仓（beforeAll 本地 git init + 一次真实提交）→ ⌘K → 文件分区有真实路径行 → 点行 →
//   files pane 开；提交·分支分区有真实 commit / 当前分支行 → 点提交行 → git pane 开且 history
//   视图在位（nav 的一次性 history hint → GitSurface desiredView——SSOT L2818 的
//   switchGitView('history') 语义）。可见性级断言（toBeVisible / 包围盒，C01 盲区先例）。
// 数据纪律（tools.spec 同款）：项目/会话由测试自建（唯一前缀 + 出生账本），afterAll 硬删自建件。
// 已知外部依赖（登记车道报告）：B01 走 GitHub 匿名限额（60 req/h/IP，本用例 3 个请求——列表两页
// + 详情一发）；限额打满时列错误走产品兜底（snackbar），用例会红——非产品缺陷，隔离复跑处置。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';
import { retireSpec } from './support/fixtures';
import { recordProject, recordSession } from './support/ledger';

const COMPACT = { width: 390, height: 844 }; // 手机档：浮动 dock 仅 compact 可见（tools.spec 同款）

const RUN = `reach-board-snack-${Date.now()}`;
const SPEC = 'board-snack-palette.spec.ts';
// B04 的 git 夹具：真实文件 + 真实提交（文件分区行与提交·分支分区行都吃真数据——规则五②）。
const B04_COMMIT_MESSAGE = 'reach-b04: palette files/git snapshot fixture';
const B04_BRANCH = 'main';
const workspaceRoot = process.env.WORKSPACES_ROOT || os.homedir();
const fixtureDir = path.join(workspaceRoot, `${RUN}-fixture`);

/** 本地 git 夹具（B04）：README + src 文件落盘 → git init（-b main）→ 一次真实提交。
 *  -c 显式 user：隔离环境的 DEVANYWHERE_HOME 不带全局 git 身份。 */
const seedB04GitFixture = (): void => {
  fs.writeFileSync(path.join(fixtureDir, 'README.md'), `# ${RUN}\n\nB04 文件分区的真实路径行夹具。\n`);
  fs.mkdirSync(path.join(fixtureDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(fixtureDir, 'src', 'reach-b04.ts'), 'export const reachB04 = true\n');
  const git = (args: string[]): void => {
    execFileSync('git', args, { cwd: fixtureDir, stdio: 'ignore' });
  };
  git(['init', '-b', B04_BRANCH]);
  git(['-c', 'user.name=reach-b04', '-c', 'user.email=reach-b04@fixture.invalid', 'add', '.']);
  git(['-c', 'user.name=reach-b04', '-c', 'user.email=reach-b04@fixture.invalid', 'commit', '-m', B04_COMMIT_MESSAGE]);
};

let projectId: string | null = null;
let sessionId: string | null = null;

test.beforeAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  fs.mkdirSync(fixtureDir, { recursive: true });
  seedB04GitFixture();

  const created = await request.post('/api/projects/create-project', {
    data: { path: fixtureDir, customName: RUN },
  });
  if (created.status() === 200) {
    const body = (await created.json()) as { project?: { projectId?: string } };
    projectId = body.project?.projectId ?? null;
  } else if (created.status() === 409) {
    const list = await request.get('/api/projects');
    const projects = (await list.json()) as Array<{ projectId: string; displayName: string; fullPath?: string }>;
    projectId = projects.find((p) => p.displayName === RUN && p.fullPath === fixtureDir)?.projectId ?? null;
  }
  expect(projectId, 'create-project 应产出夹具项目（200 新建或 409 复用残留）').toBeTruthy();
  recordProject(projectId!, RUN, SPEC);

  const create = await request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath: fixtureDir, initialMessage: `${RUN} 看板反馈可达性` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const body = (await create.json()) as { data?: { sessionId?: string } };
  sessionId = body.data?.sessionId ?? null;
  expect(sessionId, '会话创建应返回 sessionId').toBeTruthy();
  recordSession(sessionId!, `${RUN} 看板反馈可达性`, SPEC);
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 只删自己创建的（出生账本对账；卫生批口径）。
  test.setTimeout(120_000);
  await retireSpec(request, SPEC);
});

/** 深链进会话的 L0（tools.spec gotoSessionL0 同款门序）。 */
const gotoSessionL0 = async (page: Page): Promise<void> => {
  await page.setViewportSize(COMPACT);
  for (let i = 0; ; i++) {
    try {
      await page.goto(`/m3x.html/session/${sessionId}`, { timeout: 60_000 });
      break;
    } catch (e) {
      if (i >= 2) throw e;
      await page.waitForTimeout(3000);
    }
  }
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
};

/** 白屏钉：#app 仍有子元素（tools.spec 同款）。 */
const expectTreeAlive = async (page: Page): Promise<void> => {
  const children = await page.evaluate(() => document.getElementById('app')?.childElementCount ?? -1);
  expect(children, '#app 应仍有子元素（整树未被卸载）').toBeGreaterThan(0);
};

/** 进 board 面并等 .ghwrap（openTool 的项目竞态重试——N04 同款）。 */
const openBoardPane = async (page: Page): Promise<void> => {
  await expect(async () => {
    await page.locator('#dock [data-dock="board"]').click();
    await expect(page.locator('#pane-board')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-board .ghwrap')).toBeAttached({ timeout: 15_000 });
};

// B01：看板 Issue 详情真实可达（产品路径 = #ghRepo 输入 → Load → 真卡片 → 点卡 → 真值合并）。
test('B01 看板 Issue 详情可达：真实仓 Load → 两列真卡片 → 点卡 → #dlgIssue 详情真值（正文非「—」）可见', async ({ page }) => {
  test.setTimeout(180_000); // GitHub 匿名限额的网络余量（列表两页 + 详情一发）
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openBoardPane(page);

  // 真实公开仓：stable、恒有 open issues（列表 + 详情都有真值）。
  await page.locator('#pane-board #ghRepo').fill('microsoft/TypeScript');
  await page.locator('#pane-board #ghLoad').click();
  // 两列真卡片到达（服务端代理 GitHub；perPage=30）。
  const firstCard = page.locator('#pane-board #openList .gh-card').first();
  await expect(firstCard).toBeAttached({ timeout: 60_000 });
  await expect(page.locator('#pane-board #closedList .gh-card').first()).toBeAttached({ timeout: 15_000 });
  // 计数单一文本节点（真实数字在场 = 产品显示真实数据）。
  await expect(page.locator('#pane-board #cntOpen')).toContainText('·');
  await expectTreeAlive(page);

  // 点卡 → #dlgIssue 开（卡面真值即时回填）→ 详情真值到达：正文换出「—」。
  await firstCard.click();
  const dlg = page.locator('#dlgIssue');
  await expect(dlg).toBeVisible({ timeout: 10_000 });
  const dlgBox = await dlg.boundingBox();
  expect(dlgBox, '对话框有非零包围盒（C01 盲区先例：可见性级断言）').not.toBeNull();
  expect(dlgBox!.width).toBeGreaterThan(0);
  // 详情真值合并：正文区从「—」变为真实正文（api.githubIssues.issue 既有出口的合并路径）。
  const body = dlg.locator('.dlg-body');
  await expect(body).not.toHaveText('—', { timeout: 30_000 });
  const bodyText = (await body.textContent()) ?? '';
  expect(bodyText.trim().length, '正文为真实拉取内容').toBeGreaterThan(0);
  // 评论段是真实计数（「评论 · —」= 不可得；真值到达后必为数字）。
  await expect(dlg.locator('.set-sec')).not.toContainText('评论 · —', { timeout: 15_000 });
  // 状态 chip 反映真实状态（Open/Closed 文案 + ok/off 修饰类随 state）。
  const chip = dlg.locator('#dlgIssueState');
  const chipText = (await chip.textContent()) ?? '';
  expect(['Open', 'Closed']).toContain(chipText);
  const chipClass = await chip.getAttribute('class');
  expect(chipClass === 'statuschip ok' || chipClass === 'statuschip off', '修饰类随真实状态').toBe(true);
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// B02：统一反馈可见性（snackbar 面的可见性级断言——console.info 不可见的盲区先例）。
test('B02 snackbar 可见：#ghRepo 非法格式 → Load → #snackbar.show + 真文案（toBeVisible + 包围盒）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openBoardPane(page);
  await page.locator('#pane-board #ghRepo').fill('no-slash');
  await page.locator('#pane-board #ghLoad').click();

  const snack = page.locator('#snackbar');
  await expect(snack).toHaveClass(/show/, { timeout: 10_000 });
  await expect(snack).toBeVisible();
  const box = await snack.boundingBox();
  expect(box, '反馈条有非零包围盒（可见性级，C01 盲区先例）').not.toBeNull();
  expect(box!.height).toBeGreaterThan(0);
  await expect(page.locator('#snackText')).toContainText('仓库需要「owner/repo」形式');
  // Load 未派发（格式不符直接不动——snackbar 是用户可见的那一半反馈）。
  await expect(page.locator('#pane-board .gh-loadbar')).not.toHaveClass(/show/, { timeout: 3_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// B03：⌘K Git 分区真实可达（8b-4b② 注册的分区本体 = SSOT L2810-2813 三条快捷动作）。
test('B03 ⌘K Git 分区可达：⌘K 开产品 palette → Git 分区三条在场 → 点「从远程获取」→ Git 面真开', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  // ⌘K 开面板（keyboard.ts：metaKey/ctrlKey + k 同款；Playwright 用 Control+k 跨平台等价）。
  await page.keyboard.press('Control+k');
  await expect(page.locator('#searchview')).toHaveClass(/open/, { timeout: 10_000 });
  const gitSec = page.locator('#svBody .sv-sec', { hasText: 'Git' }).first();
  await expect(gitSec).toBeVisible({ timeout: 10_000 });
  const fetchItem = page.locator('#svBody .sv-item', { hasText: '从远程获取' }).first();
  await expect(fetchItem).toBeVisible();
  // 三条快捷动作与 SSOT L2810-2813 同文案。
  await expect(page.locator('#svBody .sv-item', { hasText: '拉取' })).toBeVisible();
  await expect(page.locator('#svBody .sv-item', { hasText: '推送' })).toBeVisible();

  // 点「从远程获取」→ paletteGo（先关面板）→ go() = openTool('git') 真派发 → Git 面开。
  await fetchItem.click();
  await expect(page.locator('#searchview')).not.toHaveClass(/open/, { timeout: 5_000 });
  await expect(async () => {
    await expect(page.locator('#pane-git')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-git .gitwrap')).toBeAttached({ timeout: 15_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// B04：⌘K 文件 / 提交·分支两分区真实数据可达（8b-4b③，lane/8b4b3）。会话路由的上下文项目 =
// 夹具项目（真实文件 + 真实 git 提交）；paletteOpen 门控取数在面板打开时才发。
test('B04 ⌘K 文件/提交·分支分区真实数据可达：真实路径行 → files pane；真实提交行 → git pane 且 history 视图在位', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  // ⌘K 开面板 → 文件分区标题 + 真实路径行（夹具落盘的 README.md / src/reach-b04.ts）。
  await page.keyboard.press('Control+k');
  await expect(page.locator('#searchview')).toHaveClass(/open/, { timeout: 10_000 });
  const filesSec = page.locator('#svBody .sv-sec', { hasText: '文件' }).first();
  await expect(filesSec).toBeVisible({ timeout: 15_000 });
  const readmeRow = page.locator('#svBody .sv-item', { hasText: 'README.md' }).first();
  await expect(readmeRow, '文件分区有真实路径行（门控取数在打开时发出）').toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#svBody .sv-item', { hasText: 'reach-b04.ts' })).toBeVisible();

  // 点文件行 → paletteGo（先关面板）→ openTool('files', 项目) 真派发 → files pane 开且树里有真文件。
  await readmeRow.click();
  await expect(page.locator('#searchview')).not.toHaveClass(/open/, { timeout: 5_000 });
  await expect(async () => {
    await expect(page.locator('#pane-files')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-files'), 'files 面板挂载（项目文件树真数据可达）').toContainText('README.md', { timeout: 20_000 });

  // 重开 ⌘K → 提交 · 分支分区：真实提交行（i-commit + 短 hash + 首行文案）与当前分支行（main/当前）。
  await page.keyboard.press('Control+k');
  await expect(page.locator('#searchview')).toHaveClass(/open/, { timeout: 10_000 });
  const commitsSec = page.locator('#svBody .sv-sec', { hasText: '提交 · 分支' }).first();
  await expect(commitsSec).toBeVisible({ timeout: 15_000 });
  const commitRow = page.locator('#svBody .sv-item:has(svg.ic use[href="#i-commit"])').first();
  await expect(commitRow, '提交·分支分区有真实提交行').toBeVisible({ timeout: 20_000 });
  await expect(commitRow).toContainText(B04_COMMIT_MESSAGE);
  // 分支行定位避开「工具节点」区同图标（FIXED_TOOLS 的 Git 行也是 i-branch）：按分支名 + 「当前」
  // sub 收敛；且仅当前分支一行（〔仅当前分支〕——非当前分支不造假 sub）。
  const branchRows = page.locator('#svBody .sv-item:has(svg.ic use[href="#i-branch"])', { hasText: B04_BRANCH });
  await expect(branchRows, '当前分支行（remote-status 的 branch 真值）').toHaveCount(1);
  await expect(branchRows).toContainText('当前');

  // 点提交行 → openTool('git', 项目, { gitView: 'history' }) → git pane 开且 history 视图在位
  // （bgroup 的 history 键 .on + #gview-history 可见 + 真实提交行渲染——nav 的一次性 hint 消费）。
  await commitRow.click();
  await expect(page.locator('#searchview')).not.toHaveClass(/open/, { timeout: 5_000 });
  await expect(async () => {
    await expect(page.locator('#pane-git')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-git .gitwrap')).toBeAttached({ timeout: 15_000 });
  const historyBtn = page.locator('#pane-git #gviews [data-gview="history"]');
  await expect(historyBtn).toHaveClass(/on/, { timeout: 15_000 });
  const historyView = page.locator('#pane-git #gview-history');
  await expect(historyView).toBeVisible();
  const historyBox = await historyView.boundingBox();
  expect(historyBox, 'history 视图有非零包围盒（可见性级，C01 盲区先例）').not.toBeNull();
  expect(historyBox!.height).toBeGreaterThan(0);
  await expect(historyView, 'history 视图渲染真实提交（GitSurface 自持 controller 的真值）').toContainText(B04_COMMIT_MESSAGE, { timeout: 20_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
