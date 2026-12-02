/// <reference types="node" />
// tests/reachability/chat.spec.ts —— Chat 面可达性（任务 5.9 = §7.5 任务 5.9 的 Step 7）。
// 同 shell.spec 的纪律：连真实隔离后端，不依赖「实例干净」——本 spec 需要的会话由测试经现有
// API 自建（名字/initialMessage 带唯一前缀），afterAll 只删除自己创建的；404 用例用的是「确定
// 不存在的 id」，不碰实例数据。
// 口径申报（报告「5.9」节）：新壳产品树的真实消息接线（useChatSessionState → ChatPane）不在
// 任务 9 的 Files/简报清单内（App.tsx 的登记注释把它记在任务 5.9 名下、接线落点待控制者裁定），
// 所以「发一条消息 → 行出现」在本 spec 以数据通道 + L0 壳可达的可行口径钉住，行渲染断言待接线
// 批次补；Esc 层序 / 404 卡 / dock 高亮按子计划 Step 7 原文钉。
// C02/C04 走 compact 视口：浮动 dock 仅 compact 可见（切片 s12/s21，产品 useWindowSize 驱动档位）。
import { expect, test, type Page } from '@playwright/test';

// 本文件 4 例的墙钟预算 120s（默认 30s）：gotoWarm 的重试 + 隔离后端查找回路（评审 I2 replay）
// 在负载窗口下需要富余；thinking-frames/fixtureGate 预算先例同款——只放宽墙钟，断言一字不动。
test.setTimeout(120_000);

const COMPACT = { width: 390, height: 844 }; // 手机档（CanvasRoot compact 断点），dock 可见

// 实例当前的项目清单（页内 fetch：与产品同一 origin、同一鉴权态；隔离实例 authRequired=false）
const instanceFirstProject = async (page: Page): Promise<{ projectId: string; fullPath: string } | null> =>
  page.evaluate(async () => {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error(`GET /api/projects → ${res.status}`);
    const projects = (await res.json()) as Array<{ projectId: string; fullPath?: string }>;
    const first = projects[0];
    return first ? { projectId: first.projectId, fullPath: first.fullPath ?? '/' } : null;
  });

// 冷服务器首编译可超 goto 的 30s 默认（负载风暴下更甚；两轮实测首测超时、其余全过）——
// goto 重试 + 放宽单次预算，只放宽墙钟不改断言。
const gotoWarm = async (page: Page, url: string, attempts = 3): Promise<void> => {
  for (let i = 0; ; i++) {
    try {
      await page.goto(url, { timeout: 60_000 });
      return;
    } catch (e) {
      if (i >= attempts - 1) throw e;
      await page.waitForTimeout(3000);
    }
  }
};

const RUN = `reach-chat-${Date.now()}`;
const createdSessionIds: string[] = [];

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 只删自己创建的（补充说明 §1.5：结束时不留测试数据）；force=true 硬删，不留归档残余
  for (const sessionId of createdSessionIds) {
    await request.delete(`/api/providers/sessions/${sessionId}?force=true`, { failOnStatusCode: false });
  }
});

/** 自建会话（唯一前缀 initialMessage；createAppSession 把它写进会话名——服务端当前唯一可用的
    「发消息」通道，真实 provider 收发随产品接线批次，见文件头口径申报）。 */
const createSession = async (page: Page, projectPath: string, label: string): Promise<string> => {
  const create = await page.request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath, initialMessage: `${RUN} ${label}` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const { data } = (await create.json()) as { data: { sessionId: string } };
  createdSessionIds.push(data.sessionId);
  return data.sessionId;
};

test('C01 真实会话可达：API 建会话 → 深链开 L0 → 数据通道 200、无异常', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');
  const project = await instanceFirstProject(page);
  test.skip(
    !project,
    '隔离实例当前 0 项目——没有可挂会话的项目路径，按补充说明 §1.5 跳过（c24-l2 语义已由 parity 对账）',
  );

  const sessionId = await createSession(page, project!.fullPath, '冒烟');

  // 深链打开真实会话：数据层查找回来后引擎按 instant 重放进 L0（评审 I2 的 fallback replay）
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#l0')).toHaveClass(/show/);
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  await expect(page.locator('#pane-chat #chatScroll')).toBeAttached();
  // 数据通道：该会话的持久化消息接口可达（行渲染随产品接线，见文件头申报）
  const history = await page.request.get(`/api/providers/sessions/${sessionId}/messages`);
  expect(history.status(), 'GET /messages 应 200').toBe(200);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C02 Esc 层序：L0 静息 Esc 回画布（⑨ 的 l1 不带 show 分支）；trail 到 L1 后 Esc 回画布（⑩）', async ({ page }) => {
  // 层序分支与静息态的对应（openNode/openTool 都让 #l1 走 flythrough 退出，静息 L0 无 .show）：
  // ⑨ 的「#l1 带着 .show → backToL1」子分支是 720ms 过渡窗口内的瞬态，E2E 不钉（keyboard.test ⑨
  // 用例在链级钉死）；这里钉静息可达的两条：L0 静息 Esc → 画布（⑨ else = toCanvas）、
  // trail 点击到 L1 后 Esc → 画布（⑩）。dock 仅 compact 可见（切片 s12/s21）。
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize(COMPACT);
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');
  const project = await instanceFirstProject(page);
  test.skip(!project, '隔离实例 0 项目：openTool 无项目可解析（引擎 L415 的兜底为空即 no-op），按 §1.5 跳过');

  await page.locator('#dock [data-dock="term"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 10_000 });
  await expect(page.locator('#pane-term')).toHaveClass(/on/);
  await page.waitForTimeout(1500); // 等 flythrough 的 zoomHide 定时器收尾（静息态：#l1 无 .show）
  await page.keyboard.press('Escape'); // ⑨：#l1 不带 show → toCanvas（deep-link 直落同分支）
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '2', { timeout: 5_000 });

  // ⑩：回到 term-L0，点 L0 trail=1（trailTo1，退场动画回 L1），再 Esc 回画布
  await page.locator('#dock [data-dock="term"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 10_000 });
  await expect(page.locator('#l0 [data-trail="1"]')).toBeVisible();
  await page.locator('#l0 [data-trail="1"]').click();
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '1', { timeout: 5_000 });
  await page.keyboard.press('Escape'); // ⑩：层级 1 回画布
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '2', { timeout: 5_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C03 404 卡：深链不存在的会话 → data-sup=c24-chat 成立、sup-empty-chat 卡在 #pane-chat 渲染', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');
  test.skip(
    (await instanceFirstProject(page)) === null,
    '隔离实例 0 项目：404 语义依赖「有项目但会话不存在」，跳过（c24-chat 机制已由 parity 对账）',
  );

  // 确定不存在的 id（不碰实例数据）：supStateFor 的 c24-chat 成立条件 = VM 查不到（含加载窗口）
  await gotoWarm(page, '/m3x.html/session/does-not-exist-c24-chat');
  await page.waitForSelector('#canvas');
  // 引擎对未知会话维持 L2 是 nav.test 钉死的既定口径——卡此刻在（隐藏的）#l0 渲染树里，
  // 与 data-sup 同生同灭（PROP-007）；可见性的引擎放行见报告「四、404 口径申报」。
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-chat', { timeout: 15_000 });
  await expect(page.locator('#pane-chat .sup-empty-chat')).toBeAttached();
  await expect(page.locator('#pane-chat .sup-empty-chat .e-t')).toHaveText('找不到这个会话');
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C04 dock 高亮：L0 chat 无钮亮；dock 点 term → pane 切换 + term 钮亮（updateDock 随 pane）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize(COMPACT);
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');
  const project = await instanceFirstProject(page);
  test.skip(!project, '隔离实例 0 项目：L0 不可达，跳过');

  const sessionId = await createSession(page, project!.fullPath, 'dock 高亮');
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  // chat 面没有对应 dock 钮（SSOT updateDock：pane=chat 时无匹配钮全灭）
  await expect(page.locator('#dock .dock-btn.on')).toHaveCount(0);
  // 点 term：openTool + setPane（SSOT L2273-2279）→ pane 切换 + term 钮亮
  await page.locator('#dock [data-dock="term"]').click();
  await expect(page.locator('#pane-term')).toHaveClass(/on/, { timeout: 5_000 });
  await expect(page.locator('#dock .dock-btn.on')).toHaveCount(1);
  await expect(page.locator('#dock [data-dock="term"]')).toHaveClass(/on/);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
