/// <reference types="node" />
// tests/reachability/tools.spec.ts —— 五个产品工具表面的可达性钉子（X1-412 集成修复批）。
// 背景：新壳把旧壳组件 / hooks 挂进产品树，缺旧壳 Context 时组件一渲染就抛
// 「… must be used within a …Provider」、React 卸载整棵树（白屏）。终端路径已由
// shell.spec 的 N04 钉住（496f278）；本 spec 按 X1-412 集成修复批的审计结论把其余四条
// 产品路径（files / git / board / stats）钉住：走到交互 → 目标 DOM 在、#app 仍有子元素
// （整树卸载后为 0）、pageerror 为空。files 额外钉住编辑器子路径（点文件行 →
// useCodeEditorDocument + CodeMirror 挂载）。
// 8b-4a 追加（2026-12-12）：U01 = c26-plugin-node 产品钉（L1 工具格渲染真实插件虚线节点——
// 隔离实例的 bundled 种子插件 project-stats 经 PluginsProvider→usePlugins 既有出口进 tools，
// Q9「产品显示真实插件」）+ U02 = c27-stats-source 产品钉（Stats 面数据来源横幅随
// data-sup=c27-stats-source 可见、副标题为真实来源说明——Q12/Q13；加载/兜底语义沿 T04 面）。
// 两钉原号 T06/T07（并入时的实现提交与 8b-4a 评审报告用旧号）——git-dialogs.spec.ts 的
// T06/T07（L99/L131，C20 行在先占用）不动，本文件改 U01/U02 归位（9b-乙 S 族裁定先例：
// 编号族与文件对齐、不跨文件绞号）。
// 8b-4b 追加（2026-12-12）：U03 = CLI 挂载方案 B 的产品钉（12-10 拍板第 2 条裁定原文：CLI 只从
// L1 工具格与 ⌘K 进入、dock 五钮不变；施工口径①②）——L1 sup CLI 节点可见 → openTool('cli')
// 落 #pane-cli → 产品面先列本项目的真实会话（不自动选会话：cli-bar 不在、选中前零连接）→
// 点选进会话态（cli-bar + 真实 provider 名）→ 断开 / 重启 / 绕过开关可达。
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
import { retireSpec } from './support/fixtures';
import { recordProject, recordSession } from './support/ledger';

// 本文件 8 例（T01–T05 + U01–U03）的墙钟预算 120s（chat.spec 同款）：gotoWarm 重试 + files 树
// 要过多轮 dev StrictMode 挂载循环（前几轮 in-flight 请求被自己 abort，最后一轮 200）需要富余。
test.setTimeout(120_000);

const COMPACT = { width: 390, height: 844 }; // 手机档：浮动 dock 仅 compact 可见（切片 s12/s21）

const RUN = `reach-tools-${Date.now()}`;
const SPEC = 'tools.spec.ts';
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
  recordProject(projectId!, RUN, SPEC);

  const create = await request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath: fixtureDir, initialMessage: `${RUN} 工具面可达性` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const body = (await create.json()) as { data?: { sessionId?: string } };
  sessionId = body.data?.sessionId ?? null;
  expect(sessionId, '会话创建应返回 sessionId').toBeTruthy();
  recordSession(sessionId!, `${RUN} 工具面可达性`, SPEC);
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 只删自己创建的（补充说明 §1.5）：按出生账本对账——项目名下的会话硬删、项目硬删、夹具目录移除，
  // 每一步删后回查（原写法 failOnStatusCode:false，删失败了没人知道；2026-12-10 reachability 卫生批）。
  test.setTimeout(120_000);
  await retireSpec(request, SPEC);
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

// C19 编辑器能力（8b-1）的产品可达钉子（规则五第 1 条完成声明的第二栏）：工具行常驻（s22
// 「C19 · 产品通道」块——data-files-view 由 FilesSurface 常写、产品 #canvas 无 data-sup）、
// 视图三键接 useFileTreeViewMode 真切换、搜索按真实树过滤（filteredFiles 语义：行整行消失 +
// .empty 空态）、右键菜单出 SSOT .menu/.mi 族、脚标第三段随光标（HANDOFF §1 6.3 残项）。
// 视口沿用 COMPACT：compact 交换档点文件行进编辑器（data-files="editor"），脚标可见可断言。
test('T05 files C19 可达：工具行/视图三键/搜索/右键菜单随真实数据工作，脚标行列号随光标', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await openToolViaDock(page, 'files', 'pane-files');
  await expect(page.locator('#pane-files .fileswrap')).toBeAttached({ timeout: 15_000 });
  const fileRow = page.locator('#pane-files .trow[data-file]').first();
  await expect(fileRow).toBeAttached({ timeout: 20_000 });
  await expect(fileRow).toContainText(FIXTURE_FILE);

  // 工具行常驻：5 动作钮 + 3 视图键（上传入口是原生 [hidden] 的 file input，不在可见钮里）。
  const tools = page.locator('#pane-files .sup-fbar-tools');
  await expect(tools).toBeVisible({ timeout: 10_000 });
  await expect(tools.locator('.icon-btn.small')).toHaveCount(8);
  await expect(tools.locator('.vm-btn')).toHaveCount(3);

  // 视图三键真切换：canvas 属性随键（useFileTreeViewMode + localStorage 持久）；detailed 列头可见。
  await tools.locator('.vm-btn[data-vm="simple"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-files-view', 'simple');
  await tools.locator('.vm-btn[data-vm="detailed"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-files-view', 'detailed');
  await expect(page.locator('#pane-files .sup-ft-head')).toBeVisible();

  // 搜索随真实树工作：无命中出空态、行整行消失；命中恢复（真实文件行 = 夹具唯一文件）。
  const search = page.locator('#pane-files #ftSearch');
  await search.fill('zzz');
  await expect(page.locator('#pane-files .sup-ft-none')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#pane-files .trow[data-file]')).toHaveCount(0);
  await search.fill(FIXTURE_FILE.replace(/\.ts$/, ''));
  await expect(page.locator('#pane-files .trow[data-file]')).toHaveCount(1);

  // 右键菜单：文件行 → 文件变体 4 项（删除项 .danger）；Esc 关闭（锚点三通道同款）。
  const row = page.locator('#pane-files .trow[data-file]').first();
  await row.click({ button: 'right' });
  const menu = page.locator('#pane-files #ftMenu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.mi')).toHaveCount(4);
  await expect(menu.locator('.mi.danger')).toHaveCount(1);
  await expect(menu.locator('.menu-sep')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // 编辑器与脚标：点行进交换档编辑器（真实文档 hook + CodeMirror）；脚标第三段随光标移动。
  await row.click();
  await expect(page.locator('#pane-files .cm-editor')).toBeAttached({ timeout: 15_000 });
  const footPos = page.locator('#pane-files .ed-foot span').nth(2);
  await expect(footPos, '脚标第三段 = 真实光标（Ln/Col）').toHaveText(/Ln \d+，Col \d+/);
  const before = await footPos.textContent();
  await page.locator('#pane-files .cm-content').click();
  await page.keyboard.press('End');
  await expect(footPos, '光标移到行尾 → 行列号变化').not.toHaveText(before!);

  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// c26-plugin-node 的产品钉（8b-4a，规则五第 1 条完成声明第二栏）：L1 工具格渲染**真实插件**
// 虚线节点（Q9 批准「泛化示例只进演示，产品显示真实插件」）。真数据源 = 隔离实例的 bundled
// 种子插件 project-stats（plugin-seed.service 服务端启动即种；PluginsProvider → usePlugins
// 既有出口 → toPluginToolVM 泛化形状 → ProjectLayer tools，渲染零改动）。断言可见
// （toBeVisible——C01 盲区先例）+ data-sup=c26-plugin-node 如实登记（节点族可见性不依赖
// data-sup——渲染不带 .sup 类，属性与可见性各走各的通道，supState.ts 头注「c26/c27」段）。
test('U01 c26-plugin-node 可达：L1 工具格渲染真实插件虚线节点（bundled project-stats），data-sup 如实登记', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  // dock 无 stats 钮：走 L0 trail 回 L1（T04 同款）；项目没到的竞态由 toPass 重试兜住。
  await page.locator('#l0 [data-trail="1"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '1', { timeout: 10_000 });
  await expect(page.locator('#l1Tools')).toBeVisible({ timeout: 10_000 });

  // 真实插件节点：bundled 种子 project-stats（隔离实例服务端启动即种）。插件表经
  // api.plugins.list 异步到达，等它出现；可见断言（非 toBeAttached）。
  const pluginNode = page.locator('#l1Tools [data-tool="plugin:project-stats"]');
  await expect(pluginNode).toBeVisible({ timeout: 20_000 });
  await expect(pluginNode, 'c26 泛化形状 = .tool-node.dashed（渲染零改动）').toHaveClass(/dashed/);
  await expect(pluginNode, '节点展示真实插件名').toContainText('Project Stats');

  // data-sup 如实登记（项目路由 + pluginNode 真值 → c26-plugin-node；c24-l1 不成立——本项目
  // 有会话）。
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c26-plugin-node', { timeout: 10_000 });

  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// c27-stats-source 的产品钉（8b-4a）：Stats 面数据来源横幅随 data-sup 可见（Q12 neutral 变体）+
// 副标题为真实来源说明（Q13：产品不显示「数值为示意」）+ 真实项目路径进横幅文案。加载/兜底
// 语义随面在（rpc 成败两态横幅都在——横幅说明兜底语义本身）。
test('U02 c27-stats-source 可达：Stats 面数据来源横幅可见（真实路径进文案），副标题为真实来源', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  await page.locator('#l0 [data-trail="1"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '1', { timeout: 10_000 });
  // 同 N04/T04 竞态：项目没到之前 openTool 静默返回，重试到 pane 带 .on。
  await expect(async () => {
    await page.locator('#l1Tools [data-tool="stats"]').click();
    await expect(page.locator('#pane-stats')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('#pane-stats .statswrap')).toBeAttached({ timeout: 15_000 });

  // data-sup=c27-stats-source（tool/stats 路由 + pane 前台 + StatsSurface 挂载回执 statsSource）
  // → 横幅按切片规则可见（.sup-src-banner 的显示规则键在 data-sup）。
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c27-stats-source', { timeout: 10_000 });
  const banner = page.locator('#pane-stats .sup-src-banner');
  await expect(banner).toBeVisible({ timeout: 10_000 });
  // 真实来源说明：rpc 通道与真实项目路径（fixtureDir = 本 spec 自建夹具目录 = product 的 fullPath）。
  await expect(banner, '真实项目路径进来源说明').toContainText(`path=${fixtureDir}`);
  await expect(banner).toContainText('GET /api/plugins/project-stats/rpc/stats');

  // Q13：副标题是真实来源说明，演示文案「数值为示意」不进产品。
  const subtitle = page.locator('#pane-stats .statswrap .t-body-s');
  await expect(subtitle).toContainText(`rpc /stats · ${fixtureDir}`);
  await expect(subtitle, '产品模式不显示「数值为示意」').not.toContainText('数值为示意');

  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// U03 = CLI 挂载方案 B 的产品钉（8b-4b，裁定 2 原文三件套）：L1 工具格 CLI 节点进 #pane-cli、
// 真实会话列表渲染、断开/重启/绕过开关可达。施工口径① = 面开先列本项目的真实会话（不替用户
// 自动选会话：cli-bar 不在 = 未进入会话态、无 PTY 连接），点选才进会话态；口径② = 中间态不新画
// （断开后的「已断开」是 Shell 的既有真实态文案）。会话 = beforeAll 自建的真实会话（claude，
// resume 由服务端 spawn——无输入不产生回合，断开按钮收尾）。
test('U03 CLI 面可达：L1 CLI 节点 → #pane-cli 真实会话列表 → 点选进会话态，断开/重启/绕过开关可达', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoSessionL0(page);

  // trail 回 L1（T04/U01 同款）；项目没到的竞态由 toPass 重试兜住。
  await page.locator('#l0 [data-trail="1"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '1', { timeout: 10_000 });
  await expect(page.locator('#l1Tools')).toBeVisible({ timeout: 10_000 });

  // L1 工具格的 sup CLI 节点（App 传 supCli——挂载方案 B 的 L1 入口半边；可见断言）。
  const cliNode = page.locator('#l1Tools [data-tool="cli"]');
  await expect(cliNode).toBeVisible({ timeout: 20_000 });
  await expect(cliNode).toContainText('CLI');

  // 点节点 → openTool('cli') → TOOL_PANE.cli 门户 → #pane-cli.on + 项目级会话列表
  // （真实数据 = beforeAll 自建的唯一会话；裁定①：不自动选会话——cli-bar 不在）。
  await expect(async () => {
    await cliNode.click();
    await expect(page.locator('#pane-cli')).toHaveClass(/on/, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  const listRows = page.locator('#pane-cli [data-clisess]');
  await expect(listRows.first()).toBeVisible({ timeout: 15_000 });
  await expect(listRows, '本项目真实会话列表 = beforeAll 自建的唯一会话').toHaveCount(1);
  await expect(page.locator('#pane-cli .cli-bar'), '不替用户自动选会话（会话态状态条不在）').toHaveCount(0);

  // 点选唯一会话 → 会话态：cli-bar 在、provider 名真实（claude）。
  await listRows.first().click();
  const bar = page.locator('#pane-cli .cli-bar');
  await expect(bar).toBeVisible({ timeout: 15_000 });
  await expect(bar, '会话名的 provider 段 = 真实 provider').toContainText('claude · ');

  // 断开可达：点断开 → 真实态「已断开」（口径②：不新画中间态，Shell 既有 zh 文案）。
  await bar.locator('button', { hasText: '断开' }).click();
  await expect(bar.locator('.statuschip')).toContainText('已断开', { timeout: 10_000 });

  // 重启钮与绕过开关可达（可见 + 可交互）：绕过翻转 aria-checked（断开态下只翻偏好旗标）。
  const restartBtn = bar.locator('button', { hasText: '重启' });
  await expect(restartBtn).toBeVisible();
  const bypass = bar.locator('[role="switch"]');
  await expect(bypass).toBeVisible();
  const before = await bypass.getAttribute('aria-checked');
  await bypass.click();
  await expect(bypass).not.toHaveAttribute('aria-checked', before!);

  await expectTreeAlive(page);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
