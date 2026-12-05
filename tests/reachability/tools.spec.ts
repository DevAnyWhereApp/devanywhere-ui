/// <reference types="node" />
// tests/reachability/tools.spec.ts —— 五个产品工具表面的可达性钉子（X1-412 集成修复批）。
// 背景：新壳把旧壳组件 / hooks 挂进产品树，缺旧壳 Context 时组件一渲染就抛
// 「… must be used within a …Provider」、React 卸载整棵树（白屏）。终端路径已由
// shell.spec 的 N04 钉住（496f278）；本 spec 按 X1-412 集成修复批的审计结论把其余四条
// 产品路径（files / git / board / stats）钉住：走到交互 → 目标 DOM 在、#app 仍有子元素
// （整树卸载后为 0）、pageerror 为空。files 额外钉住编辑器子路径（点文件行 →
// useCodeEditorDocument + CodeMirror 挂载）。CLI 面不在本 spec：产品树尚未挂载 CliSurface
// （#pane-cli 是 ImmersiveLayer 的空容器、ProjectLayer 的 CLI 工具节点由 supCli 门控且 App
// 不传）——审计口径见该批报告，防御性包装已在 CliSurface 产品分支落地。
// 数据纪律（shell.spec / chat.spec 同款）：不依赖「实例干净」——项目与会话由测试自建
// （夹具目录 + 项目 + 会话都带唯一前缀，afterAll 只删自己创建的）。files 树需要真实文件行，
// 自建一个只含一个 .ts 文件的夹具目录（WORKSPACES_ROOT 缺省 = home，server/shared/utils.ts:313
// 的 contain 规则放行；直接用实例既有项目的话树可能为空 / 超限，断言会不确定）。
// 真实 GitHub / Git 操作失败（非 git 目录的 status 400 等）不影响断言——只钉 pageerror 与
// DOM 在场，接口级失败是产品兜底路径（console.error / 「—」空态）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

// 本文件 4 例的墙钟预算 120s（chat.spec 同款）：gotoWarm 重试 + files 树要过多轮 dev
// StrictMode 挂载循环（前几轮 in-flight 请求被自己 abort，最后一轮 200）需要富余。
test.setTimeout(120_000);

const COMPACT = { width: 390, height: 844 }; // 手机档：浮动 dock 仅 compact 可见（切片 s12/s21）

const RUN = `reach-tools-${Date.now()}`;
const FIXTURE_FILE = 'math.ts';
// 夹具目录：唯一名字；WORKSPACES_ROOT 与服务端同一缺省（env 变量优先，缺省 home）。
const workspaceRoot = process.env.WORKSPACES_ROOT || os.homedir();
const fixtureDir = path.join(workspaceRoot, `${RUN}-fixture`);

let projectId: string | null = null;
let sessionId: string | null = null;

test.beforeAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 一个 .ts 文件的夹具目录（files 树有一行可点，编辑器子路径确定可达）。
  fs.mkdirSync(fixtureDir, { recursive: true });
  fs.writeFileSync(path.join(fixtureDir, FIXTURE_FILE), 'export const add = (a: number, b: number): number => a + b;\n');

  const created = await request.post('/api/projects/create-project', {
    data: { path: fixtureDir, customName: RUN },
  });
  if (created.status() === 200) {
    const body = (await created.json()) as { project?: { projectId?: string } };
    projectId = body.project?.projectId ?? null;
  } else if (created.status() === 409) {
    // 上一次运行异常退出留下的同路径项目：复用（afterAll 照样硬删），不 fresh create。
    const list = await request.get('/api/projects');
    const projects = (await list.json()) as Array<{ projectId: string; displayName: string; fullPath?: string }>;
    projectId = projects.find((p) => p.displayName === RUN && p.fullPath === fixtureDir)?.projectId ?? null;
  }
  expect(projectId, 'create-project 应产出 diag 项目（200 新建或 409 复用残留）').toBeTruthy();

  const create = await request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath: fixtureDir, initialMessage: `${RUN} 工具面可达性` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const body = (await create.json()) as { data?: { sessionId?: string } };
  sessionId = body.data?.sessionId ?? null;
  expect(sessionId, '会话创建应返回 sessionId').toBeTruthy();
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 只删自己创建的（补充说明 §1.5）：会话硬删、项目硬删（连带会话行）、夹具目录移除。
  if (sessionId) {
    await request.delete(`/api/providers/sessions/${sessionId}?force=true`, { failOnStatusCode: false });
  }
  if (projectId) {
    await request.delete(`/api/projects/${projectId}?force=true`, { failOnStatusCode: false });
  }
  fs.rmSync(fixtureDir, { recursive: true, force: true });
});

/** 深链进会话的 L0（chat.spec C01 同款门序：gotoWarm + data-level=0）。 */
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

/**
 * openTool 的项目竞态重试（N04 记录的同款）：项目列表没到之前 openTool 静默返回（引擎的
 * `if (!proj) return`）——点 dock 钮直到目标 pane 带 .on，而不是点一次就断言。
 */
const openToolViaDock = async (page: Page, key: string, paneId: string): Promise<void> => {
  await expect(async () => {
    await page.locator(`#dock [data-dock="${key}"]`).click();
    await expect(page.locator(`#${paneId}`)).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
};

/** 白屏钉：#app 仍有子元素（React 整树卸载后为 0）。 */
const expectTreeAlive = async (page: Page): Promise<void> => {
  const children = await page.evaluate(() => document.getElementById('app')?.childElementCount ?? -1);
  expect(children, '#app 应仍有子元素（整树未被卸载）').toBeGreaterThan(0);
};

test('T01 files 面可达：dock → 文件树渲染 → 点文件行 → 编辑器挂载，无白屏无异常', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openToolViaDock(page, 'files', 'pane-files');
  await expect(page.locator('#pane-files .fileswrap')).toBeAttached({ timeout: 15_000 });
  // 夹具只有一行：等它出现（dev StrictMode 的多轮挂载会把前几轮取数 abort，最后一轮 200）。
  const fileRow = page.locator('#pane-files .trow[data-file]').first();
  await expect(fileRow).toBeAttached({ timeout: 20_000 });
  await expect(fileRow).toContainText(FIXTURE_FILE);
  // 编辑器子路径：点行 → ProductEditorCode（useCodeEditorDocument + CodeMirror）挂载。
  await fileRow.click();
  await expect(page.locator('#pane-files .cm-editor')).toBeAttached({ timeout: 15_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('T02 git 面可达：dock → .gitwrap 渲染，无白屏无异常（非 git 目录的 status 失败走兜底）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openToolViaDock(page, 'git', 'pane-git');
  await expect(page.locator('#pane-git .gitwrap')).toBeAttached({ timeout: 15_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('T03 board 面可达：dock → .ghwrap 渲染，无白屏无异常', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openToolViaDock(page, 'board', 'pane-board');
  await expect(page.locator('#pane-board .ghwrap')).toBeAttached({ timeout: 15_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('T04 stats 面可达：L1 工具格 → .statswrap 渲染，无白屏无异常（rpc 失败走「—」空态）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  // dock 无 stats 钮（DockKey 只有 canvas/term/files/git/board）：走 L0 trail 回 L1 工具格（C02 同款）。
  await page.locator('#l0 [data-trail="1"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '1', { timeout: 10_000 });
  await expect(page.locator('#l1Tools')).toBeVisible({ timeout: 10_000 });
  // 同 N04 竞态：项目没到之前 openTool 静默返回，重试到 pane 带 .on。
  await expect(async () => {
    await page.locator('#l1Tools [data-tool="stats"]').click();
    await expect(page.locator('#pane-stats')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-stats .statswrap')).toBeAttached({ timeout: 15_000 });
  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
