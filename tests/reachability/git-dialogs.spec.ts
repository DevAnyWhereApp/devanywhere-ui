/// <reference types="node" />
// tests/reachability/git-dialogs.spec.ts —— C20 Git 弹窗可达性钉子（C20 施工批 2026-12-10）。
// 五弹窗换 .dlg 外观（tools/git/dialogs.tsx + WorktreeDialog 复用）后的产品路径钉：beforeAll
// 自建真实 git 仓库（git init + 首提交，tools.spec 同款夹具纪律：唯一前缀、afterAll 只删自己
// 创建的）→ 深链进会话 L0 → dock 开 git 面 → 走到弹窗本体。
// 可见性断言一律 toBeVisible（SSOT §9.4：可见性类核验必须断言可见——C01 盲区先例；
// toContainText 对 display:none 也成立）。确认弹窗对账根 = #dlgConfirm .sup-c20-git（Git 变体），
// 新建分支 = #dlgNewBranch .dlg；data-sup 的 c20 两态随控制者跟进批（2026-12-10，App 端 git
// 透传接入后）断言：弹窗开 → #canvas[data-sup=c20-*]，收壳 → 属性摘除（useSupState 置 null 即
// removeAttribute）。
// 工作树弹窗 = #dlgWorktree（第 7 期 SSOT 直录容器，本批起由 GitSurface 复用）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { expect, test, type Page } from '@playwright/test';
import { retireSpec } from './support/fixtures';
import { recordProject, recordSession } from './support/ledger';

test.setTimeout(120_000);

const RUN = `reach-gitdlg-${Date.now()}`;
const SPEC = 'git-dialogs.spec.ts';
const workspaceRoot = process.env.WORKSPACES_ROOT || os.homedir();
const fixtureDir = path.join(workspaceRoot, `${RUN}-fixture`);

let projectId: string | null = null;
let sessionId: string | null = null;

test.beforeAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 真实 git 仓库（首提交在 main 上）：branches/status/worktrees 接口有真数据可回。
  fs.mkdirSync(fixtureDir, { recursive: true });
  const git = (args: string[]): void => {
    execFileSync('git', ['-C', fixtureDir, ...args], { stdio: 'pipe' });
  };
  git(['init', '-b', 'main']);
  fs.writeFileSync(path.join(fixtureDir, 'README.md'), `# ${RUN}\n`);
  git(['add', 'README.md']);
  git(['-c', 'user.email=reach@example.com', '-c', 'user.name=reach', 'commit', '-m', 'init']);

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
  expect(projectId, 'create-project 应产出项目（200 新建或 409 复用残留）').toBeTruthy();
  recordProject(projectId!, RUN, SPEC);

  const create = await request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath: fixtureDir, initialMessage: `${RUN} C20 弹窗可达性` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const body = (await create.json()) as { data?: { sessionId?: string } };
  sessionId = body.data?.sessionId ?? null;
  expect(sessionId, '会话创建应返回 sessionId').toBeTruthy();
  recordSession(sessionId!, `${RUN} C20 弹窗可达性`, SPEC);
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 只删自己创建的（补充说明 §1.5）：按出生账本对账——项目名下的会话硬删、项目硬删、夹具目录移除，
  // 每一步删后回查（tools.spec 同款，2026-12-10 reachability 卫生批）。
  test.setTimeout(120_000);
  await retireSpec(request, SPEC);
});

const COMPACT = { width: 390, height: 844 };

/** 深链进会话的 L0（tools.spec gotoSessionL0 同款：gotoWarm 重试 + data-level=0）。 */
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

/** openTool 的项目竞态重试（tools.spec 同款）。 */
const openToolViaDock = async (page: Page, key: string, paneId: string): Promise<void> => {
  await expect(async () => {
    await page.locator(`#dock [data-dock="${key}"]`).click();
    await expect(page.locator(`#${paneId}`)).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
};

test('T06 git 删除分支确认弹窗（C20）：branches 视图 → 删除钮 → #dlgConfirm .sup-c20-git 可见 → 取消收壳', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);
  await openToolViaDock(page, 'git', 'pane-git');
  await expect(page.locator('#pane-git .gitwrap')).toBeAttached({ timeout: 15_000 });
  // 等 controller 真项目就位（#branchTxt = 真实分支名）再交互：ToolPanes 以 projectId 为 GitSurface
  // 的 key，项目列表异步到达会重挂表面、视图状态回 changes——过早点击的视图切换会被重挂抹掉。
  await expect(page.locator('#branchTxt')).toHaveText('main', { timeout: 20_000 });

  // 切 branches 视图（#gviews 的 bgroup 四键）→ 等分支行渲染（controller 的 branches 回来）。
  await page.locator('#gviews [data-gview="branches"]').click();
  const row = page.locator('#gview-branches .chg').filter({ hasText: 'main' }).first();
  await expect(row, 'branches 视图应渲染当前分支 main 行').toBeVisible({ timeout: 15_000 });

  // 当前行（current → deletable）的删除钮 → 确认弹窗（Git 变体本体可见）。
  await row.locator('[data-gop="branchdel"]').click();
  const variant = page.locator('#dlgConfirm .sup-c20-git');
  await expect(variant, 'C20 Git 变体确认弹窗可见').toBeVisible();
  await expect(variant.locator('#confirmTitle')).toBeVisible();
  await expect(variant.locator('#confirmDelete')).toBeVisible();
  // data-sup 写入（控制者跟进批：App git 透传接入）——tool/git 路由 + GitSurface 上报 confirm。
  await expect(page.locator('#canvas'), 'data-sup 应写 c20-git-confirm').toHaveAttribute('data-sup', 'c20-git-confirm');

  // 取消（data-dlg-close → DialogLayer onClose → 状态关闭）→ 弹窗壳整体不在（open=false 不渲染），
  // data-sup 属性摘除（GitSurface 回执假值 → supStateFor null → removeAttribute）。
  await variant.locator('[data-dlg-close]').first().click();
  await expect(page.locator('#dlgConfirm')).toHaveCount(0);
  await expect(page.locator('#canvas'), '收壳后 data-sup 应摘除').not.toHaveAttribute('data-sup');
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('T07 git 新建分支弹窗（C20）+ #dlgWorktree：branchChip 菜单 → #dlgNewBranch 可见 → 创建真出口 → 新分支行；btnWtNew → #dlgWorktree 可见', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);
  await openToolViaDock(page, 'git', 'pane-git');
  await expect(page.locator('#pane-git .gitwrap')).toBeAttached({ timeout: 15_000 });
  // 同 T06：先等 controller 真项目就位（重挂竞态，见 T06 注）。
  await expect(page.locator('#branchTxt')).toHaveText('main', { timeout: 20_000 });

  // 先切到 branches 视图（缺省 changes；新建成功的行要在这个视图里可见——C01 盲区先例：
  // display:none 的容器里元素在 DOM 但不可见）。
  await page.locator('#gviews [data-gview="branches"]').click();
  await expect(
    page.locator('#gview-branches .chg').filter({ hasText: 'main' }).first(),
    'branches 视图应渲染当前分支 main 行',
  ).toBeVisible({ timeout: 15_000 });

  // branchChip → 分支菜单 → 「新建分支…」→ #dlgNewBranch 可见（tfield#nbName + 禁用的 #nbCreate）。
  await page.locator('#branchChip').click();
  await page.locator('#branchMenu [data-act="newbranch"]').click();
  const nb = page.locator('#dlgNewBranch');
  await expect(nb, '新建分支弹窗可见').toBeVisible();
  await expect(nb.locator('#nbName')).toBeVisible();
  await expect(nb.locator('#nbCreate')).toBeDisabled();
  // data-sup 写入（同 T06 注）：GitSurface 上报 newBranch。
  await expect(page.locator('#canvas'), 'data-sup 应写 c20-git-newbranch').toHaveAttribute('data-sup', 'c20-git-newbranch');

  // 填真实分支名 → 创建（createBranch 既有出口）→ 成功关壳 + 行出现在 branches 视图。
  await nb.locator('#nbName').fill(`feat/${RUN}`);
  await expect(nb.locator('#nbCreate')).toBeEnabled();
  await nb.locator('#nbCreate').click();
  await expect(page.locator('#dlgNewBranch')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('#canvas'), '创建成功收壳后 data-sup 应摘除').not.toHaveAttribute('data-sup');
  const newRow = page.locator('#gview-branches .chg').filter({ hasText: `feat/${RUN}` });
  await expect(newRow, '新分支行出现在 branches 视图（真实数据回流）').toBeVisible({ timeout: 20_000 });

  // #btnWtNew → #dlgWorktree（第 7 期容器的 Git 面入口本批接通）→ 可见 → 取消收壳。
  await page.locator('#gviews [data-gview="worktrees"]').click();
  await page.locator('#btnWtNew').click();
  const wt = page.locator('#dlgWorktree');
  await expect(wt, '新建 worktree 弹窗可见').toBeVisible();
  // 点取消钮（.dlg-actions 内的 data-dlg-close）而非 scrim：scrim 几何中心被居中的 .dlg 本体
  // 覆盖，Playwright 的命中判定会判 intercepted——对话框系统的关闭语义两通道等价（状态关闭）。
  await wt.locator('.dlg-actions [data-dlg-close]').click();
  await expect(page.locator('#dlgWorktree')).toHaveCount(0);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
