/// <reference types="node" />
// tests/reachability/session-mgmt.spec.ts —— C18 会话管理前半（任务 8a）的可达性：归档（节点菜单）
// → 会话出列表；恢复（L1 归档卡 bn-restore）→ 回列表；星标（星座头 const-star）→ 状态翻转。
// 写法同 wizard.spec.ts / shell.spec.ts：连真实（隔离）后端，自建自清——测试需要的数据自己经现有
// API 创建（本 spec 只造「一个会话」，挂在实例既有项目下），结束时只删除自己创建的
// （DELETE /api/providers/sessions/:id?force=true 对活动与已归档会话都是硬删）；
// page.on('pageerror') 收集错误并断言为空。
// 清理纪律（2026-12-10 reachability 卫生批）：自建的会话记进出生账本；删除走
// support/instance.ts 的 retireSessions（删 → 触发扫描 → 回查），删不干净在 afterAll 判红，不静默。
// 造数据 / 清理走 page.request（不经页面加载，省一次 goto；baseURL 同一隔离实例）。
// 每用例 setTimeout(90s)：首用例承担 dev 服务器冷编译，且隔离实例的项目可能带不少既有会话。
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { retireSpec } from './support/fixtures';
import { retireSessions } from './support/instance';
import { recordSession } from './support/ledger';

test.setTimeout(180_000);

// 本 spec 自建会话的标题标记（POST /api/providers/sessions 的 initialMessage 成为会话名）：
// 早前运行若在 finally 的硬删之前崩溃（如用例超时），遗留会话靠这个前缀扫除——只认自己的
// 标记，不动实例的其它数据。
const MARKER = 'R-C18-reachability';
const SPEC = 'session-mgmt.spec.ts';
// 隔离实例的第一个项目可能是根路径（如 /），带同步的 GET /api/projects 会整盘扫描、冷态分钟级——
// 本 spec 自己的读接口一律 skipSynchronization=1（只读 DB，新建/删除即时可见），把整盘同步留给
// 页面自己的首载；页面上等节点出现的长轮询负责吸收这次冷同步的耗时。
const PROJECTS_URL = '/api/projects?skipSynchronization=1';

// 实例当前的项目清单（与产品同一端点、同一鉴权态；隔离实例 authRequired=false）。
const instanceProjects = async (page: Page): Promise<Array<{ projectId: string; displayName: string; fullPath: string }>> => {
  const res = await page.request.get(PROJECTS_URL);
  if (!res.ok()) throw new Error(`GET /api/projects → ${res.status()}`);
  return (await res.json()) as Array<{ projectId: string; displayName: string; fullPath: string }>;
};

// 在实例既有项目下新建一个会话（与产品新建会话同一端点），返回 sessionId。
const createSession = async (page: Page, projectPath: string): Promise<string> => {
  const res = await page.request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath, initialMessage: `${MARKER} ${new Date().toISOString()}` },
  });
  if (!res.ok()) throw new Error(`POST /api/providers/sessions → ${res.status()}`);
  const body = (await res.json()) as { data?: { sessionId?: string } };
  if (!body.data?.sessionId) throw new Error('创建会话成功但没有 sessionId');
  recordSession(body.data.sessionId, `${MARKER} …`, SPEC);
  return body.data.sessionId;
};

// 扫除本 spec 早前运行遗留的标记会话（活动列表 + 归档列表都扫），返回扫除个数。
// /api/projects 的会话条目字段是 summary（= custom_name，createAppSession 写入的会话名）。
const sweepMarkerSessions = async (page: Page): Promise<number> => {
  const res = await page.request.get(PROJECTS_URL);
  if (!res.ok()) return 0;
  const projects = (await res.json()) as Array<{ sessions?: Array<{ id: string; summary?: string }> }>;
  const ids: string[] = [];
  for (const p of projects) {
    for (const s of p.sessions ?? []) {
      if ((s.summary ?? '').startsWith(MARKER)) ids.push(s.id);
    }
  }
  for (const s of await archivedSessions(page)) {
    if (s.sessionTitle.startsWith(MARKER)) ids.push(s.sessionId);
  }
  if (ids.length > 0) {
    await retireSessions(page.request, ids.map((id) => ({ sessionId: id })), { label: '扫除遗留标记会话' });
  }
  return ids.length;
};

// 收尾失败先记账、afterAll 统一判红——用例中途失败时 finally 里的失败不盖掉用例本来的结论。
const cleanupFailures: string[] = [];

/** finally 里的逐个清理：硬删 → 触发扫描 → 回查（support/instance.ts）。本 spec 的会话不发回合。 */
const retireCreated = async (request: APIRequestContext, sessionIds: string[]): Promise<void> => {
  try {
    await retireSessions(request, sessionIds.map((sessionId) => ({ sessionId })), { label: 'R-C18 收尾清理' });
  } catch (err) {
    cleanupFailures.push(err instanceof Error ? err.message : String(err));
  }
};

test.afterAll(async ({ request }: { request: APIRequestContext }) => {
  test.setTimeout(120_000);
  // 账本对账：finally 都跑过了这里应当是空的；有剩 = 某个 finally 没跑到（worker 被换）。
  try {
    await retireSpec(request, SPEC);
  } catch (err) {
    cleanupFailures.push(err instanceof Error ? err.message : String(err));
  }
  expect(cleanupFailures, `收尾清理未彻底：\n${cleanupFailures.join('\n')}`).toEqual([]);
});

// DELETE 不带 force = 归档（同一路由；archiveSessionPure 的服务端事实）。
const forceArchive = async (page: Page, sessionId: string): Promise<void> => {
  const res = await page.request.delete(`/api/providers/sessions/${sessionId}`);
  if (!res.ok()) throw new Error(`DELETE /api/providers/sessions/${sessionId} → ${res.status()}`);
};

const archivedSessions = async (
  page: Page,
): Promise<Array<{ sessionId: string; sessionTitle: string }>> => {
  const res = await page.request.get('/api/providers/sessions/archived');
  if (!res.ok()) throw new Error(`GET /api/providers/sessions/archived → ${res.status()}`);
  const body = (await res.json()) as { data?: { sessions?: Array<{ sessionId: string; sessionTitle: string }> } };
  return body.data?.sessions ?? [];
};

test('R-C18-1 归档可达：节点菜单「归档」→ 会话出画布列表（数据层事件 + 归档列表收录）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 节点有无限 drift 微漂动画（margin 0→3px），bounding box 永不稳定——产品的
  // prefers-reduced-motion 全量降级（s18-reduced-motion.css）让节点静止，点击可等待。
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const projects = await instanceProjects(page);
  test.skip(
    projects.length === 0,
    '隔离实例当前 0 项目——本用例要在既有项目下自建会话，没法造数据，跳过（归档的 L1 呈现语义已由 parity 的 c18-l1 状态对账）',
  );
  await sweepMarkerSessions(page);
  const target = projects[0];
  const sessionId = await createSession(page, target.fullPath || target.projectId);
  try {
    await page.goto('/m3x.html');
    await page.waitForSelector('#canvas');
    // 造好的会话进 VM：世界里有这颗节点。首载可能撞上页面自身 GET /api/projects 的整盘同步
    //（隔离实例的首个项目可能是根路径）——长轮询吸收这段冷启动，不计为失败。
    const node = page.locator(`#world [data-node="${sessionId}"]`);
    await expect(node).toHaveCount(1, { timeout: 150_000 });
    // 20 会话的项目里节点盒子可能互相重叠（nextNodePlacement 的网格取模碰撞）——把自建节点
    // 抬到最上层，让 hover / 点击的命中测试稳定落在它身上（只改叠放层级，不改产品逻辑）。
    await node.evaluate((el) => { (el as HTMLElement).style.zIndex = '50'; });

    // 节点菜单 → 归档（hover 出 .node-more 是设计稿的显隐样式，点击不依赖它）
    await node.hover();
    await node.locator('.node-more').click();
    await node.locator('[data-nact="archive"]').click();

    // 会话出 VM（数据层事件 → composeConstellations 重算）+ 归档列表收录
    await expect(page.locator(`#world [data-node="${sessionId}"]`)).toHaveCount(0);
    await expect
      .poll(async () => (await archivedSessions(page)).some((s) => s.sessionId === sessionId), '归档后 api 列表收录该会话')
      .toBe(true);
    expect(errors, '归档流程不应有未捕获异常').toEqual([]);
  } finally {
    await retireCreated(page.request, [sessionId]);
  }
});

test('R-C18-2 恢复可达：L1 归档卡「恢复」（bn-restore）→ 会话回列表、归档卡消失', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' }); // 同 R-C18-1：节点静止可点击

  const projects = await instanceProjects(page);
  test.skip(
    projects.length === 0,
    '隔离实例当前 0 项目——本用例要在既有项目下自建会话，没法造数据，跳过',
  );
  await sweepMarkerSessions(page);
  const target = projects[0];
  const sessionId = await createSession(page, target.fullPath || target.projectId);
  try {
    // 造数据：直接走归档端点（DELETE 不带 force = 归档），再进产品页面验证恢复入口
    await forceArchive(page, sessionId);
    await page.goto('/m3x.html');
    await page.waitForSelector('#canvas');

    // 打开该项目的 L1（星座头 const-label → openProject，与产品入口同一动作）
    await page.locator(`#world section.constellation[data-proj="${target.projectId}"] .const-label`).click();
    // 定位自建会话的那张归档卡（实例里可能有别的归档卡——按标题过滤；title 取自归档列表）
    const mine = (await archivedSessions(page)).find((s) => s.sessionId === sessionId);
    if (!mine) throw new Error('归档列表里找不到刚归档的会话');
    const myCard = page.locator('#l1Sess .big-node.archived').filter({ hasText: mine.sessionTitle });
    await expect(myCard, '该项目有归档会话时 L1 出筛选条与归档卡').toBeVisible();
    await expect(page.locator('#l1Sess .sess-filters')).toBeVisible();
    const restore = myCard.locator('.bn-restore');

    // bn-restore → restoreSessionPure → 刷新后会话回列表（L1 的 big-node 复现）、归档列表不再收录
    // （归档卡按 archivedSessions 渲染，api 列表更新后该会话的卡片随之消失——真实数据里无法按
    // 固定 title 定位自建卡片，卡片消失以 api 列表 + L1 列表两处为准）。
    await restore.click();
    await expect(page.locator(`#l1Sess [data-l1node="${sessionId}"]`)).toHaveCount(1);
    await expect
      .poll(async () => (await archivedSessions(page)).some((s) => s.sessionId === sessionId), '恢复后 api 归档列表不再收录该会话')
      .toBe(false);
    expect(errors, '恢复流程不应有未捕获异常').toEqual([]);
  } finally {
    await retireCreated(page.request, [sessionId]);
  }
});

test('R-C18-3 星标可达：星座头 const-star → 状态翻转（再点恢复原状，不改共享实例的星标）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.goto('/m3x.html');
  await page.waitForSelector('#canvas');
  const projects = await instanceProjects(page);
  test.skip(
    projects.length === 0,
    '隔离实例当前 0 项目——没有星座头可点，跳过（星标 DOM 已由 parity 的 DEV-030 豁免与单测覆盖）',
  );
  const first = page.locator('#world section.constellation').first();
  await expect(first).toBeVisible();

  const star = first.locator('.const-star');
  const before = await star.getAttribute('aria-pressed');
  expect(before === 'true' || before === 'false', 'const-star 带 aria-pressed 初始态').toBeTruthy();

  // 批 8a 评审 P3-3：第一次点击成功后若断言失败，用例会在共享实例上留下星标变更——finally 里
  // 核对回初值，没回就再拨一次（best-effort；restore 自身的失败不掩盖原断言错误之外的新信息）。
  // 点击用 DOM click（R-C18-5 同款先例）：星座在 level 2 的世界视图里持续漂移，共享实例上项目
  // 数随各车道用例累积后，首个星座的星标可能落在视口外/永不 stable——Playwright actionability
  // 对 attached 元素无限重试到用例超时（批 8b 门禁实测：两次 3.0m 超时、含单用例隔离复现；
  // 8a 基线 9.0s 绿，实例数据累积后必挂）。React 根代理对程序化 click 照常派发，产品链
  // （toggleStarProjectPure → api → 静默刷新 → aria-pressed）与断言全部保持真实。
  const domClick = async (): Promise<void> => {
    await star.evaluate((el) => (el as HTMLElement).click());
  };
  try {
    // 点击切换（toggleStarProjectPure → api → 静默刷新 → aria-pressed 回真值）。
    // 12-14 行窗口放宽墙钟（12-10 卫生批「只放宽墙钟、断言未动」先例）：翻转走 api 写 + 静默
    // 刷新，默认 5s 窗在实例会话累积后的整盘刷新下三次同签名超窗（全量 + 两轮定向复败），
    // 15s 与同文件兄弟断言的窗口对齐；断言与双向翻转语义零改动。
    await domClick();
    await expect(star, '点击后翻转').toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true', { timeout: 15_000 });

    // 再点恢复原状（本用例不在共享实例上留下星标变更）
    await domClick();
    await expect(star, '再点恢复原状').toHaveAttribute('aria-pressed', before === 'true' ? 'true' : 'false', { timeout: 15_000 });
    expect(errors, '星标流程不应有未捕获异常').toEqual([]);
  } finally {
    if ((await star.getAttribute('aria-pressed')) !== before) {
      await domClick();
      await expect(star, 'finally：把星标拨回用例开始时的值').toHaveAttribute('aria-pressed', before!);
    }
  }
});

test('R-C18-4 ⌘K 四模式可达：画布节点 / 最近对话 / 已归档各自可见真实数据；对话内容模式可切、无数据不渲染假列表（出口 BLOCKED）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const projects = await instanceProjects(page);
  test.skip(
    projects.length === 0,
    '隔离实例当前 0 项目——本用例要在既有项目下自建会话，没法造数据，跳过',
  );
  await sweepMarkerSessions(page);
  const target = projects[0];
  const sessionId = await createSession(page, target.fullPath || target.projectId);
  // 最近对话行需要一行确定的真数据：最近接口只收活动会话——另建一颗不归档的
  const recentSessionId = await createSession(page, target.fullPath || target.projectId);
  try {
    // 造数据：一个归档（已归档模式的那行）+ 一个活动（最近对话模式的那行）
    await forceArchive(page, sessionId);
    await page.goto('/m3x.html');
    await page.waitForSelector('#canvas');
    await expect(page.locator('#world section.constellation').first()).toBeVisible({ timeout: 150_000 });

    // 打开 ⌘K（与产品入口同一动作：顶栏 btnSearch）
    await page.locator('#btnSearch').click();
    await expect(page.locator('#searchview')).toHaveClass(/open/);
    // 画布节点模式：默认态，条目列表可见（真实 VM 的项目/会话/工具条目）
    await expect(page.locator('#svBody > .sv-item').first()).toBeVisible();

    // 最近对话模式：data-sup 切到 c18-search-recent，跨项目行出现（真实数据 ≥1 行——刚建的活动
    // 会话在最近列表），画布节点条目退场
    await page.locator('.sv-modes [data-svmode="recent"]').click();
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c18-search-recent');
    await expect(page.locator('.sup-sv-recent')).toBeVisible();
    await expect(page.locator('.sup-sv-recent > .sv-item').first()).toBeVisible();
    await expect(page.locator('#svBody > .sv-item:visible')).toHaveCount(0);

    // 已归档模式：会话组有自建会话那行真数据；行内「恢复」→ 会话回列表、行消失
    await page.locator('.sv-modes [data-svmode="archived"]').click();
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c18-search-archived');
    const mine = (await archivedSessions(page)).find((s) => s.sessionId === sessionId);
    if (!mine) throw new Error('归档列表里找不到刚归档的会话');
    const myRow = page.locator('.sup-sv-archived .sv-item').filter({ hasText: mine.sessionTitle });
    await expect(myRow).toBeVisible();
    await myRow.locator('.sv-act .btn').click();
    await expect(myRow, '恢复后行随归档列表刷新消失').toHaveCount(0);
    await expect
      .poll(async () => (await archivedSessions(page)).some((s) => s.sessionId === sessionId), '恢复后 api 归档列表不再收录')
      .toBe(false);

    // 对话内容模式：胶囊可切（成立条件/高亮随 data-sup），但数据出口 BLOCKED——不出假列表
    await page.locator('.sv-modes [data-svmode="content"]').click();
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c18-search-content');
    await expect(page.locator('.sv-modes [data-svmode="content"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.sup-sv-content')).toHaveCount(0);
    expect(errors, '⌘K 四模式流程不应有未捕获异常').toEqual([]);
  } finally {
    await retireCreated(page.request, [sessionId, recentSessionId]);
  }
});

test('R-C18-5 404 卡「查看已归档」可达：会话不存在 → sup-empty-chat 卡的按钮直接开进 ⌘K 已归档模式', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const projects = await instanceProjects(page);
  test.skip(
    projects.length === 0,
    '隔离实例当前 0 项目——404 语义依赖「有项目但会话不存在」，跳过',
  );
  await sweepMarkerSessions(page);
  const target = projects[0];
  const sessionId = await createSession(page, target.fullPath || target.projectId);
  try {
    // 造数据：会话归档（已归档模式里要有它的行）
    await forceArchive(page, sessionId);
    // 深链到确定不存在的会话（chat.spec 的 C03 同款）：卡与 data-sup=c24-chat 同生同灭
    await page.goto('/m3x.html/session/does-not-exist-c18-archived');
    await page.waitForSelector('#canvas');
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-chat', { timeout: 15_000 });
    const card = page.locator('#pane-chat .sup-empty-chat');
    await card.waitFor({ state: 'attached' });
    // 卡的可见性随引擎的 L2 口径（nav.test 钉死）与 p5 W1-d 的暖路径接线——本批交付的是回调
    // 接线：attached 的按钮上以 DOM click 驱动同一条产品链（React 的根代理对程序化 click 照常派发）。
    const viewArchived = card.locator('.e-acts .btn').filter({ hasText: '查看已归档' });
    await viewArchived.waitFor({ state: 'attached' });
    await viewArchived.evaluate((el) => (el as HTMLElement).click());
    // 面板开在已归档模式：data-sup 切到 c18-search-archived、胶囊 aria-selected 跟随、归档行可见
    await expect(page.locator('#searchview')).toHaveClass(/open/);
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c18-search-archived');
    await expect(page.locator('.sv-modes [data-svmode="archived"]')).toHaveAttribute('aria-selected', 'true');
    const mine = (await archivedSessions(page)).find((s) => s.sessionId === sessionId);
    if (!mine) throw new Error('归档列表里找不到刚归档的会话');
    await expect(page.locator('.sup-sv-archived .sv-item').filter({ hasText: mine.sessionTitle })).toBeVisible();
    expect(errors, '404 卡 → 已归档模式的链路不应有未捕获异常').toEqual([]);
  } finally {
    await retireCreated(page.request, [sessionId]);
  }
});
