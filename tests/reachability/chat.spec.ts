/// <reference types="node" />
// tests/reachability/chat.spec.ts —— Chat 面可达性（任务 5.9 = §7.5 任务 5.9 的 Step 7）。
// 同 shell.spec 的纪律：连真实隔离后端，不依赖「实例干净」——本 spec 需要的会话由测试经现有
// API 自建，404 用例用的是「确定不存在的 id」，不碰实例数据。
// 数据纪律（2026-12-10 reachability 卫生批重做，依据见 support/instance.ts 头注）：
// - 会话一律挂在本 spec 自己的空夹具项目上（support/fixtures.ts），不再挂「实例的第一个项目」——
//   真实回合是服务端 spawn 的 claude CLI，cwd 就是项目路径，而这里的第一个项目是 `/`。
// - 发给模型的文本带「只回复不动手」约束（REPLY_ONLY）：不带约束的标签会被当成任务，在用例结束后
//   继续自主运行数分钟。约束语不改变任何断言（断言都按「包含这段文本」定位行）。
// - 用例一结束就停掉它发的回合（afterEach）；收尾按出生账本对账（停写 → 删 → 扫描回查）。
// 口径申报（批 7 升级，批 6 评审 P2-1 补批）：新壳产品树的真实会话收发接线已随批 7 落地
// （App.tsx → SessionChatPane 消费既有 useChatSessionState / useChatComposerState /
// useChatRealtimeHandlers，src/modules/chat/** 零改动），C01 判据由「数据通道 200 替代断言」
// 升级为子计划任务 9 Step 7 原文「自建会话 → 发一条消息 → 行出现」（#ta 输入 → #sendBtn 提交
// → #pane-chat #transcript .msg-user 行出现 + #ta 清空 + /messages 数据通道 200）；Esc 层序 /
// 404 卡 / dock 高亮继续按子计划 Step 7 原文钉。
// C02/C04 走 compact 视口：浮动 dock 仅 compact 可见（切片 s12/s21，产品 useWindowSize 驱动档位）。
// C05（集成收口批）：/cost 对话框的产品接线钉子——tokenChip → #dlgCost（useDialogs 'cost' 类 +
// DialogLayer 基座）→ Esc 关；默认视口（C01 同款）。
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createFixtureProject,
  createTrackedSession,
  REPLY_ONLY,
  retireSpec,
  stopTurns,
  THEN_STOP,
  type FixtureProject,
} from './support/fixtures';
import { providerSessionIdOf, runningSessionIds } from './support/instance';
import { recordSession } from './support/ledger';

// 本文件的墙钟预算 120s（默认 30s；C09 自放宽到 180s 等供应商转向链）：gotoWarm 的重试 + 隔离后端查找回路（评审 I2 replay）
// 在负载窗口下需要富余；thinking-frames/fixtureGate 预算先例同款——只放宽墙钟，断言一字不动。
test.setTimeout(120_000);

const COMPACT = { width: 390, height: 844 }; // 手机档（CanvasRoot compact 断点），dock 可见

const SPEC = 'chat.spec.ts';

// 本 spec 的夹具项目（beforeAll 建；真实回合的 cwd 就是它——一个空目录）。
let fixture: FixtureProject;

// 这一轮发过回合、需要在用例收尾停掉的会话（app 会话 id）。
const liveTurns: string[] = [];
const turnStarted = (sessionId: string): void => {
  if (!liveTurns.includes(sessionId)) liveTurns.push(sessionId);
};

test.beforeAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(60_000);
  fixture = await createFixtureProject(request, 'chat', SPEC);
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

// 本轮标签 = 本文件内所有用例共享的唯一前缀（会话 initialMessage 与发送文本都带它，便于
// 事后按标签定位与清理）。默认取墙钟时间戳；REACH_RUN 允许「复跑/取证复现」钉住同一个标签，
// 使 Playwright 输出与实例里残留的会话行能对上号（2026-12-09 转录可见性取证）。
const RUN = process.env.REACH_RUN ?? `reach-chat-${Date.now()}`;

// 收尾失败先记账、afterAll 统一判红——用例中途失败时 afterEach 的失败不盖掉用例本来的结论。
const cleanupFailures: string[] = [];

// 用例级收尾：这一轮发过回合的会话立刻停掉，不等 afterAll——否则回合在后面的用例里继续跑：
// 抢供应商配额与 CPU，并把已删的转录写回来（下一次磁盘扫描重新收录成残留节点）。
test.afterEach(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(180_000);
  if (liveTurns.length === 0) return;
  cleanupFailures.push(...(await stopTurns(request, liveTurns, SPEC)));
  liveTurns.length = 0;
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  // 每会话停写 + 删除 + 回查，多会话叠加超出 hook 默认 30s——hook 内的 setTimeout 只改本 hook
  test.setTimeout(240_000);
  // 本批（W1-c2）经 API 自建的定时消息：正常流程测试内已走产品取消（cancelled），这里只兜
  // 测试中途失败留下的 pending 行（DELETE = 取消标记——服务端同语义），防 +1h 后对已删会话派发。
  // 已取消的行再 DELETE 会 409「already been sent or cancelled」（实测）——行已终态，按兜底
  // 语义不视为失败。
  for (const scheduledId of createdScheduledIds) {
    const del = await request.delete(`/api/scheduled-messages/${scheduledId}`, { failOnStatusCode: false });
    if (!del.ok() && del.status() !== 400 && del.status() !== 409) {
      cleanupFailures.push(`DELETE /api/scheduled-messages/${scheduledId} → ${del.status()}`);
    }
  }
  // 只抹自己创建的（补充说明 §1.5）：按出生账本对账——worker 在用例失败后会换新进程重启，模块里的
  // 数组会清零，账本不会（2026-12-10 取证：一次失败的全量跑因此漏了 4 个会话）。
  await retireSpec(request, SPEC);
  expect(cleanupFailures, `收尾清理未彻底：\n${cleanupFailures.join('\n')}`).toEqual([]);
});

/** 自建会话并记账（挂在本 spec 的夹具项目上；initialMessage 只是会话名——POST 只建行、不起回合，
    真实消息发送经产品 Composer 的 #ta + #sendBtn 走既有会话链）。 */
const createSession = async (page: Page, label: string): Promise<string> =>
  createTrackedSession(page.request, fixture.fullPath, `${RUN} ${label}`, SPEC);

test('C01 真实会话收发：API 建会话 → 深链开 L0 → 发一条消息 → 行出现、无异常', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '冒烟');

  // 深链打开真实会话：数据层查找回来后引擎按 instant 重放进 L0（评审 I2 的 fallback replay）
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#l0')).toHaveClass(/show/);
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  await expect(page.locator('#pane-chat #chatScroll')).toBeAttached();

  // 真实会话发一条消息（批 7 接线）：#ta 受控输入 → 点 #sendBtn → 既有 handleSubmit 发
  // chat.send + 本地回显行经同一条渲染管线（ChatPane → Transcript → MsgUser）落入 #transcript
  const ta = page.locator('#pane-chat #ta');
  const sendBtn = page.locator('#pane-chat #sendBtn');
  await expect(ta).toBeVisible({ timeout: 15_000 });
  await expect(sendBtn).toBeVisible();
  const sentText = `${RUN} 真实会话收发冒烟${REPLY_ONLY}`;
  await ta.fill(sentText);
  await sendBtn.click();
  turnStarted(sessionId);

  await expect(page.locator('#pane-chat #transcript .msg-user')).toContainText(sentText, {
    timeout: 15_000,
  });
  await expect(ta).toHaveValue('');

  // 数据通道：该会话的持久化消息接口可达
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

  const sessionId = await createSession(page, 'dock 高亮');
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

test('C05 /cost 产品接线：tokenChip 点开 #dlgCost（.dialog-layer.open · aria-label=会话用量）→ Esc 关', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 默认视口（C01 同款）：composer 的 #tokenChip 在桌面档同样可见
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'cost 接线');
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);

  // tokenChip（SessionChatPane onShowCost → dialogs.openDialog('cost')）→ #dlgCost 开
  const tokenChip = page.locator('#tokenChip');
  await expect(tokenChip).toBeVisible({ timeout: 15_000 });
  await tokenChip.click();
  await expect(page.locator('#dlgCost')).toHaveClass(/dialog-layer open/, { timeout: 5_000 });
  await expect(page.locator('#dlgCost .dlg')).toHaveAttribute('aria-label', '会话用量');
  await expect(page.locator('#dlgCost h3')).toHaveText('/cost · 本会话用量');

  // Esc：DialogLayer 的 document capture 先拦（stopPropagation）→ closeDialog('cost') → 卸载
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgCost')).toHaveCount(0);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// ---------------- W1-c1（Chat 产品接线批 2026-12-10）：指示器 / 排队卡 / 转向卡 ----------------
// 三条既有会话语义进产品树后的可达性钉子（HANDOFF W1-c 判据原文：运行中指示器出现并可停止；
// 排队、转向各一条）。忙碌窗口 = initialMessage 自建的回合（服务端真实跑）——指示器未亮（首轮
// 已收束）时从产品再发一条起自己的回合（handleSubmit 同步 markSessionProcessing，指示器即亮）。

/** 深链打开自建会话并等 L0 chat 面与 composer 就位（C01/C06 同款前置）。 */
const openSessionPane = async (page: Page, sessionId: string) => {
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  await expect(page.locator('#pane-chat #ta')).toBeVisible({ timeout: 15_000 });
};

/** 忙碌保障：#indicator 未亮就从产品发一条起回合；亮了（产品已发过）就直接用现有的忙碌窗口。
    回合内容给「只回复、不用工具」的收束型指令——供应商回合长度不可控，测试只借它的忙碌窗口。
    返回时的不变量 = processingSessions 里有本会话（#indicator.show 可见）。 */
const ensureBusyTurn = async (page: Page, sessionId: string, runLabel: string) => {
  turnStarted(sessionId); // 进了这个函数，会话上就有（或即将有）一个在飞的回合
  const indicator = page.locator('#pane-chat #indicator');
  if (!(await indicator.evaluate((el) => el.classList.contains('show')))) {
    const ta = page.locator('#pane-chat #ta');
    await ta.fill(`${runLabel} 起回合${REPLY_ONLY}`);
    await page.locator('#pane-chat #sendBtn').click();
  }
  await expect(indicator).toHaveClass(/show/, { timeout: 15_000 });
  await expect(indicator).toBeVisible();
};

test('C07 运行指示器（W1-c1）：忙碌会话出 #indicator.show 且可见；Esc ⑥（onIndicatorStop → #indStop → chat.abort）可停', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '指示器接线');
  await openSessionPane(page, sessionId);

  // 运行中指示器出现：#indicator 带 .show 且可见（切片 .indicator.show{display:flex}；
  // §9.4 可见性断言口径——class 断言之外的 toBeVisible 钉显示半边）。
  await ensureBusyTurn(page, sessionId, RUN);
  const indicator = page.locator('#pane-chat #indicator');
  await expect(page.locator('#pane-chat #indTime')).toContainText(/s$/);

  // 可停（Esc ⑥ 整链）：#indicator.show → keyboard 的 onIndicatorStop（App）→ #indStop 点击 →
  // 组件 onStop → 既有 handleAbortSession（chat.abort）→ 服务端收束 → idle → .show 摘除。
  await page.keyboard.press('Escape');
  await expect(indicator).toBeHidden({ timeout: 45_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C08 排队卡（W1-c1）：忙碌会话发第二条消息 → #qcard.show 在 compTop 可见，文案 = 排队中 · +草稿（SSOT L2533）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '排队卡接线');
  await openSessionPane(page, sessionId);
  await ensureBusyTurn(page, sessionId, RUN);

  // 忙碌窗口里再发一条：既有排队分支（useChatComposerState.isLoading）→ queuedDraft → 排队卡亮。
  const queuedText = `${RUN} 排队卡接线${REPLY_ONLY}`;
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(queuedText);
  await page.locator('#pane-chat #sendBtn').click();

  const qcard = page.locator('#pane-chat #qcard');
  await expect(qcard).toBeVisible({ timeout: 15_000 });
  await expect(qcard).toHaveClass(/show/);
  await expect(page.locator('#pane-chat #qMsg')).toContainText(`排队中 · ${queuedText}`);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C09 转向卡（W1-c1）：排队卡 #qSteer → chat.steer → .steer-card 出现且回执（读达文案/卡撤）到达，转向消息落转录（转向后会话继续）', async ({ page }) => {
  test.setTimeout(180_000); // 转向链等 agent 读达（供应商节奏），只放宽墙钟不改断言
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '转向卡接线');
  await openSessionPane(page, sessionId);
  await ensureBusyTurn(page, sessionId, RUN);

  // 忙碌窗口里排队一条，再经 qSteer 派发进运行回合（既有 steerQueuedDraft → chat.steer 帧）。
  const steeredText = `${RUN} 转向卡接线${REPLY_ONLY}`;
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(steeredText);
  await page.locator('#pane-chat #sendBtn').click();
  const qcard = page.locator('#pane-chat #qcard');
  await expect(qcard).toBeVisible({ timeout: 15_000 });
  await page.locator('#pane-chat #qSteer').click();

  // 转向卡出现（#steerArea 注入；标签 STEERING · 转向中 逐字），排队卡撤（消息离队）。
  // 注入瞬态「发送中…」的文案断言在 jsdom 半边钉（chatQueueWiring ③）——真实后端的 accepted
  // 回执快于本断言的到达（首轮实测 5s 窗口内已翻读达文案），这里只钉稳定标签。
  const steerCard = page.locator('#pane-chat #steerArea .steer-card');
  await expect(steerCard).toBeVisible({ timeout: 15_000 });
  await expect(steerCard).toContainText('STEERING · 转向中');
  await expect(qcard).toHaveCount(0);

  // 既有回执链：accepted（chat_steer_accepted）→ 读达文案；agent 读到（live echo，delivered）→
  // 卡撤。回执到达的判据 = 两者其一在 45s 内成立（供应商节奏决定先后，不钉顺序）。
  await expect
    .poll(async () => {
      if ((await steerCard.count()) === 0) return 'delivered';
      const text = await steerCard.first().textContent();
      return text?.includes('· 将在下一个工具调用边界读取') ? 'accepted' : 'sending';
    }, { timeout: 45_000 })
    .not.toBe('sending');

  // 转向后会话继续（判据口径）：转向消息落转录（.msg-user 行可见——agent 把它收进本轮对话），
  // 消息不再回到排队（STEER_UNAVAILABLE 的 refused 路径会重出排队卡——不得出现）。
  // 回合的最终收束不在此钉：供应商回合长度无上界（次轮实测 steer 后回合继续 >2m，转录行与
  // 回执链均已到达），收束半边由 C07 的 abort 链（Esc → chat.abort → idle 灭）钉住。
  await expect(page.locator('#pane-chat #transcript .msg-user').filter({ hasText: steeredText }).first()).toBeVisible({ timeout: 90_000 });
  await expect(qcard).toHaveCount(0);

  // 收尾 courtesy：回合仍在跑就经产品停掉（Esc ⑥ 同一停止链），加速 afterAll 的写入稳定等待。
  const indicator = page.locator('#pane-chat #indicator');
  if (await indicator.isVisible()) {
    await page.keyboard.press('Escape');
    await expect(indicator).toBeHidden({ timeout: 45_000 });
  }
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C06 真实会话转录可见性（W1-b 取证 2026-12-09）：空会话出 c24-transcript → 首条消息后 data-sup 摘除、.msg-user 可见', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '转录可见性');
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);

  // 前半：空会话 → c24-transcript 成立（空态卡暖路径，s22-sup L32 隐藏默认转录）。
  // VM 到达前短暂 c24-chat（同属隐藏默认转录的两态），故钉 c24-* 前缀而非具体值。
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', /^c24-/, { timeout: 15_000 });

  // 后半（取证修复的行为钉）：首条消息发出后 —— WiredSessionChat 上报 sessionHasMessages →
  // supStateFor 摘 c24-transcript → 转录行可见。本地回显行即时出现，不等供应商回复。
  const ta = page.locator('#pane-chat #ta');
  const sendBtn = page.locator('#pane-chat #sendBtn');
  await expect(ta).toBeVisible();
  await ta.fill(`${RUN} 转录可见性冒烟${REPLY_ONLY}`);
  await sendBtn.click();
  turnStarted(sessionId);
  await expect(page.locator('#canvas')).not.toHaveAttribute('data-sup', 'c24-transcript', { timeout: 15_000 });
  await expect(page.locator('#pane-chat #transcript .msg-user').first()).toBeVisible({ timeout: 15_000 });
  await expect(ta).toHaveValue('');
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// ---------------- W1-c2（Chat 产品接线批 2026-12-10）：定时列表 / 附件行 ----------------
// HANDOFF W1-c 后半判据：定时列表出现并可取消一条；附件拖入出现 chip。定时消息经现有 API
// 自建（scheduledFor = +1h，测试内必不触发派发；取消即 cancelled——服务端标记语义，无派发残留）。
// 取消后回执等价物 = 列表撤 + data-sup 摘除（supStateFor 第 7 参的同一单写者通道，C06 同款口径）。

/** 本批经 API 自建的定时消息 id（afterAll 兜底标记 cancelled——正常流程测试内已取消，这里只
    兜测试中途失败留下的 pending 行，防 +1h 后对已删会话派发）。 */
const createdScheduledIds: string[] = [];

test('C10 定时列表（W1-c2）：API 建定时消息 → compTop 的 .sched-card 可见（data-sup=c11-scheduled）；产品卡上取消 → 列表撤、data-sup 回落 c24-transcript', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '定时列表接线');

  // API 自建定时消息（+1h——测试窗口内必不派发；cancel 语义 = 标记 cancelled，无派发残留）。
  const scheduledContent = `${RUN} 定时列表接线（测试内取消）`;
  const scheduledFor = new Date(Date.now() + 3_600_000).toISOString();
  const createScheduled = await page.request.post('/api/scheduled-messages', {
    data: { sessionId, content: scheduledContent, scheduledFor },
  });
  expect(createScheduled.status(), 'POST /api/scheduled-messages 应 201').toBe(201);
  const { data: scheduledRow } = (await createScheduled.json()) as { data: { id: string } };
  createdScheduledIds.push(scheduledRow.id);

  // 打开会话：useScheduledMessages 挂载即读（真实列表）→ ScheduledListSup 进 compTop。
  await openSessionPane(page, sessionId);

  // 列表出现（§9.4 可见性断言口径）+ 成立条件进 data-sup（c11 优先于 c24-transcript——
  // initialMessage 的行不经产品发送不进转录窗口，此时转录为空、c24-transcript 本可成立，
  // c11 以更具体赢：supStateFor 第 7 参 scheduled 位的产品证明，C06 的空会话语义同款）。
  const schedCard = page.locator('#pane-chat #compTop .sched-card', { hasText: scheduledContent }).first();
  await expect(schedCard).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c11-scheduled', { timeout: 15_000 });
  await expect(schedCard).toContainText('将于');

  // 产品取消（卡上 data-sched-dismiss → 既有 cancel 出口 DELETE /api/scheduled-messages/:id →
  // 重读真实列表）→ 卡撤、列表撤、data-sup 回落到 c24-transcript（本会话转录为空——
  // initialMessage 的行不经产品发送不进转录窗口，C06 同款语义；c11 摘除后空转录态照常成立，
  // 正是 supStateFor 优先序 c11 > c24-transcript 的另一面）。
  await schedCard.locator('[data-sched-dismiss]').click();
  await expect(schedCard).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('#pane-chat #compTop .sched-list')).toHaveCount(0);
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-transcript', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C11 附件拖入 chip（W1-c2）：DataTransfer 拖到 #ta → 逻辑层 useDropzone → #attRow 亮 chip 可见（data-sup=c12-composer-attachments）；cx 移除 → 撤', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '附件拖入接线');
  await openSessionPane(page, sessionId);

  // 拖入（真实 Chromium DataTransfer：dragenter/over/drop 三连到 #ta——getRootProps 经
  // Composer textareaProps 展开的拖放域）。
  const fileName = `w1c2-attach-${Date.now()}.json`;
  await page.evaluate((name) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['reachability'], name, { type: 'application/json' }));
    const ta = document.querySelector('#pane-chat #ta') as HTMLTextAreaElement;
    for (const type of ['dragenter', 'dragover', 'drop']) {
      ta.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt }));
    }
  }, fileName);

  // chip 出现（#attRow 内联 display:flex——SSOT L2552 的落法；可见性 toBeVisible 钉显示半边）
  // + 成立条件进 data-sup（supStateFor 第 7 参的 attachments 位）。
  const chip = page.locator('#pane-chat #attRow .chip.x', { hasText: fileName });
  await expect(page.locator('#pane-chat #attRow')).toBeVisible({ timeout: 15_000 });
  await expect(chip).toBeVisible();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c12-composer-attachments', { timeout: 15_000 });

  // 移除（cx 带 aria-label「移除附件」→ setAttachedFiles filter 语义）→ chip 撤、行收、
  // data-sup 回落到 c24-transcript（空转录会话的空态卡，C06 同款——c12 摘除即回落）。
  await chip.locator('.cx').click();
  await expect(chip).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('#pane-chat #attRow')).toBeHidden();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-transcript', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// ---------------- W1-d 一批（Chat 产品接线批 2026-12-10）：用量胶囊 / /cost 真实数据 / 斜杠菜单真实命令表 ----------------
// 议程⑰ 预裁①的产品可达性半边（jsdom 半边在 chatCostWiring.test.tsx）：真实回合后 tokenBudget
// 帧落真值 → 胶囊 K/M 格式化（TokenUsageSummary 同语义）；/cost 执行链（服务端按 context
// tokenUsage 换算）→ CostDialog 三行真值，缓存命中与费用合计恒「—」（扩服务端归第 9 期）；
// 斜杠菜单数据源 = api.commands.list 的真实表（SSOT 演示 12 项只在固定装置缺省）。

test('C12 /cost 真实数据（W1-d）：真实回合后 tokenChip 真实读数（非「—」）→ 点开 #dlgCost 输入/输出行真值、缓存命中/费用合计「—」→ Esc 关', async ({ page }) => {
  test.setTimeout(180_000); // 等真实回合收束（供应商节奏），只放宽墙钟不改断言——C09 同款
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'cost 真值');
  await openSessionPane(page, sessionId);

  // 真值回合必须由产品发出：POST /api/providers/sessions 只建行、不起回合（initialMessage 只是会话名，
  // sessions.service.ts createAppSession），用量只能来自产品这一发——token_budget 帧经本页的 ws 实时送达。
  // 修复史：claude runtime 曾对全零的 assistant 用量也置 assistantBudgetSent、回合结束不回落 result
  // 真账（2026-12-10 卫生批取证的产品侧缺陷，即已知红 C12）——P-2 已修（b5284cf，870c664 并入：
  // 全零帧不发不置位，result 真值回落发布）。若本用例仍红 = result 帧本身丢失的诚实红（无数据不
  // 造假，规则五②），不是时序竞态。
  const indicator = page.locator('#pane-chat #indicator');
  if (await indicator.evaluate((el) => el.classList.contains('show'))) {
    await expect(indicator).not.toHaveClass(/show/, { timeout: 150_000 });
  }
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(`${RUN} cost 真值${REPLY_ONLY}`);
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);
  await expect(indicator).toHaveClass(/show/, { timeout: 15_000 });
  await expect(indicator).not.toHaveClass(/show/, { timeout: 150_000 });

  // 胶囊真实读数（TokenUsageSummary 同语义 K/M 格式化；「—」只属于无数据的会话）。
  const tokenChip = page.locator('#pane-chat #tokenChip');
  await expect(tokenChip).toBeVisible();
  await expect(tokenChip).not.toHaveText('—', { timeout: 30_000 });

  // 点开 → #dlgCost 开（C05 同款开语义）→ 五行 DOM 定长、值换真：输入/输出行非「—」也非
  // SSOT 演示值 8,214/4,187；缓存命中与费用合计恒「—」（议程⑰：服务端 /cost 不产出这两项）。
  await tokenChip.click();
  await expect(page.locator('#dlgCost')).toHaveClass(/dialog-layer open/, { timeout: 5_000 });
  const rows = page.locator('#dlgCost .dlg-body .set-row');
  await expect(rows).toHaveCount(5);
  const rowValue = (label: string) => rows.filter({ hasText: label }).locator('b.mono');
  await expect(rowValue('输入 tokens')).not.toHaveText('—', { timeout: 5_000 });
  await expect(rowValue('输入 tokens')).not.toHaveText('8,214');
  await expect(rowValue('输出 tokens')).not.toHaveText('—');
  await expect(rowValue('输出 tokens')).not.toHaveText('4,187');
  await expect(rowValue('缓存命中')).toHaveText('—');
  await expect(rowValue('费用合计')).toHaveText('—');

  // Esc：DialogLayer 三通道（C05 同款）。
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgCost')).toHaveCount(0);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C13 斜杠菜单真实命令表（W1-d）：#btnSlash 菜单 = 服务端真实表（nbadge 与菜单项一致、/cost 带 data-cost、无演示词表项）→ 菜单点 /cost 开 #dlgCost', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '斜杠真实表');
  await openSessionPane(page, sessionId);

  // 真实命令表到达（useSlashCommands.fetchCommands 异步——nbadge 与菜单同源，等它出非零再
  // 点开 #btnSlash；菜单项在 DOM 但 .menu 未开时被切片 CSS 隐藏）。
  const btnSlash = page.locator('#pane-chat #btnSlash');
  await expect(btnSlash).toBeVisible({ timeout: 15_000 });
  await expect(btnSlash.locator('.nbadge')).toHaveText(/[1-9]/, { timeout: 15_000 });
  await btnSlash.click();
  const menu = page.locator('#pane-chat #slashMenu');
  await expect(menu).toBeVisible({ timeout: 15_000 });
  const badgeText = (await btnSlash.locator('.nbadge').textContent())?.trim();
  const itemCount = await menu.locator('.mi').count();
  expect(Number(badgeText), 'nbadge = 菜单项数（同一张真实命令表）').toBe(itemCount);
  expect(itemCount, '真实表非空').toBeGreaterThan(0);

  // 词表是真实的：/cost 项带 data-cost 语义键；SSOT 演示词表的发明项 /pr-comments 不在。
  // 【申报·归 R3】真实表在本隔离实例 ≈700 项（内置 6 + 本机 skills/customs），SSOT 的
  // .menu.up（bottom: calc(100%+8px)、无 max-height/overflow——设计只假设 12 项演示词表）
  // 向上溢出视口（几何探针实测 menu h=19798px、/cost 项 y≈-19000），项级 toBeVisible/click
  // 对溢出表不成立。接线层 DOM 逐字不改切片 CSS——菜单的溢出策略（max-height/滚动/分页）
  // 归 R3 SSOT 回写批裁决（与议程⑳㉑「逐字 vs 真实数据」同族）；本钉改用 DOM 断言 + DOM
  // 点击走真实执行链。
  const costItem = menu.locator('.mi[data-cost]');
  await expect(costItem).toHaveCount(1);
  await expect(costItem).toContainText('/cost');
  await expect(menu.locator('.mi', { hasText: '/pr-comments' })).toHaveCount(0);

  // 菜单点 /cost（DOM click——真实表溢出视口时 hit-testing 不可达，见上方申报；点击链本身
  // 走 SlashMenu 的真实 onClick → openCost 双通道）→ 开 #dlgCost + showCostModal 执行链
  // （C05 的 tokenChip 入口之外的第二开入口）→ Esc 关。
  await costItem.evaluate((element) => (element as HTMLElement).click());
  await expect(page.locator('#dlgCost')).toHaveClass(/dialog-layer open/, { timeout: 5_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#dlgCost')).toHaveCount(0);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// ---------------- W1-d 二批（Chat 产品接线批 2026-12-10）：fork / 编辑并重发 / C02 选择器 ----------------

test('C14 fork 与编辑并重发（W1-d）：用户行 fork → api.forkSession → 导航到 fork 出的新会话；resend → 输入回填 → 提交走编辑重发', async ({ page }) => {
  test.setTimeout(180_000); // initialMessage 回合 + fork 服务端语义，只放宽墙钟不改断言
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'fork 接线');
  await openSessionPane(page, sessionId);

  // 锚行必须由产品发出（确定性）：initialMessage 的行不经产品发送不进转录窗口（C10/C06 的
  // 既知语义）。先自发自收一条（C12 同款）并等回合收束；随后重载拿「带 transcriptAnchorId 的
  // 历史行」——本地回显行无锚（服务端回合写完后 reconcile 回填前的窗口），fork/resend 的
  // 接线层语义在无锚时是静默早退（旧壳 MessageComponent L132 的按钮 gate 同源），可操作性
  // 只对带锚行成立。
  const indicator = page.locator('#pane-chat #indicator');
  const ta = page.locator('#pane-chat #ta');
  const anchorText = `${RUN} fork 锚行${REPLY_ONLY}`;
  await ta.fill(anchorText);
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);
  await expect(indicator).toHaveClass(/show/, { timeout: 15_000 });
  await expect(indicator).not.toHaveClass(/show/, { timeout: 150_000 });
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#pane-chat #ta')).toBeVisible({ timeout: 15_000 });

  // 用户行 + hover 显形的 u-actions（s06-chat.css：opacity:0 → .msg-user:hover 才 1）。
  const userRow = page.locator('#pane-chat #transcript .msg-user', { hasText: anchorText }).first();
  await expect(userRow).toBeVisible({ timeout: 15_000 });
  await userRow.hover();
  const forkBtn = userRow.locator('[data-uact="fork"]');
  await expect(forkBtn).toBeVisible();

  // fork → api.forkSession → onNavigateSession（App 的 refresh+openNode 有界重试）→ 路由切到
  // fork 出的新会话。等待用「与原会话不同的 id」判据——waitForURL 的正则对当前 URL 立即满足
  // （首轮失败的根因：断言没等导航，forkedId 恒等于原 id）。
  await forkBtn.click();
  await page.waitForFunction(
    (original) => {
      const match = window.location.pathname.match(/\/session\/([0-9a-f-]{36})/);
      return match !== null && match[1] !== original;
    },
    sessionId,
    { timeout: 30_000 },
  );
  const forkedId = page.url().split('/session/')[1]?.split(/[?#]/)[0] ?? '';
  expect(forkedId, '路由已切到 fork 出的新会话 id').toBeTruthy();
  expect(forkedId).not.toBe(sessionId);
  recordSession(forkedId, `${RUN} fork 接线 (fork)`, SPEC);
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });

  // 编辑并重发（回到原会话深链）：resend 回填原文 → 改写 → 发送 → 本地回显行即时上屏。
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#pane-chat #ta')).toBeVisible({ timeout: 15_000 });
  const resendRow = page.locator('#pane-chat #transcript .msg-user', { hasText: anchorText }).first();
  await expect(resendRow).toBeVisible({ timeout: 15_000 });
  await resendRow.hover();
  await resendRow.locator('[data-uact="resend"]').click();
  await expect(ta).not.toHaveValue('', { timeout: 15_000 });
  const edited = `${RUN} 编辑重发冒烟（应答已改写）${REPLY_ONLY}`;
  await ta.fill(edited);
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);
  await expect(page.locator('#pane-chat #transcript .msg-user', { hasText: edited }).first()).toBeVisible({
    timeout: 15_000,
  });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C15 C02 选择器（W1-d）：空转录会话 + 模型目录不可达 → .sup-picker 可见（data-sup=c02-picker）；目录恢复后选择器撤、回落 c24-transcript', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 先拦模型目录端点（真 abort——providerModelsLoading 落定后 catalog 仍空 = c02 的真实谓词
  // 「目录已加载而当前 provider 无可用模型」；loading 门保证目录未到时不闪选择器）。
  await page.route(/\/api\/providers\/.+\/models/, (route) => route.abort());

  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'c02 选择器');
  await openSessionPane(page, sessionId);

  // 选择器可见（§9.4 可见性断言口径）+ 成立条件进 data-sup（c02 优先于 c24-transcript——
  // 空转录会话的可恢复态赢）。
  const picker = page.locator('#pane-chat #chatScroll .sup-picker');
  await expect(picker).toBeVisible({ timeout: 15_000 });
  await expect(picker.locator('.pk-models .mi')).toHaveCount(0); // 目录空 = 行如实空
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c02-picker', { timeout: 15_000 });

  // 解除拦截 + 重载：claude 目录到达（OPTIONS 非空）→ 谓词翻假 → 选择器撤、data-sup 回落
  // c24-transcript（空转录会话的空态卡，C06 同款语义）。
  await page.unroute(/\/api\/providers\/.+\/models/);
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await expect(page.locator('#pane-chat #ta')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#pane-chat #chatScroll .sup-picker')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c24-transcript', { timeout: 15_000 });
  // 空转录卡本体（W1-d）：c24-transcript 成立 → sup-empty-transcript 卡可见（s22 L1047 放出
  // 规则；W1-d 挂载前产品里这张卡不存在——空转录一片空白）。
  await expect(page.locator('#pane-chat #chatScroll .sup-empty-transcript')).toBeVisible({ timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C16 工具失败卡（W1-d 查漏）：真实会话里一条会失败的 Bash → .toolcard.tc-bad 可见（isError → 注册表 bad 形态，jsdom 半边 chatToolWiring 已钉）', async ({ page }) => {
  test.setTimeout(180_000); // 真实回合（供应商节奏），只放宽墙钟不改断言
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '工具失败卡');
  await openSessionPane(page, sessionId);

  // 让 agent 真跑一条必败的 Bash（明确指令：只跑这条、不要修复）——tool_result isError=true
  // → 注册表 deriveStatus 'error' → ToolCard tc-bad 形态。
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(
    `${RUN} 请使用 Bash 工具原样运行这条命令：ls /definitely-nonexistent-w1d-${Date.now()} 。不要尝试修复、不要运行其它命令、不要解释，直接给结果。${THEN_STOP}`,
  );
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);

  // 回合运行中先见 run 形态（工具在飞），收束后翻 bad。
  const badCard = page.locator('#pane-chat #transcript .toolcard.tc-bad').first();
  await expect(badCard).toBeVisible({ timeout: 150_000 });
  await expect(badCard.locator('.tc-badge.bad')).toBeVisible();
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C17 冷深链 404 snackbar（议程⑧ 预裁①，W1-d）：不存在的会话深链 → 回画布（引擎既定口径）+ 统一反馈「找不到这个会话」', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // snackbar 2.6s 自动退场（feedback.tsx 的 SNACK_AUTO_DISMISS_MS，走 window.setTimeout）。原写法在
  // 「可见」与「点知道了」之间隔着一条 data-level 断言——整套负载下这一步一慢，退场计时器先到，
  // #snackClose 永远不可见，click 空等到用例墙钟（2026-12-10 基线全量：C17 2.0m 超时败；隔离复跑
  // 8–10s 过）。W1-d2 起改用 page.clock.pauseAt 冻结；但该原语对本路由已确定性不可用：假时钟相对
  // 页面 Date.now() 存在数百 ms 的不可消除领先，pauseAt 的目标数学必撞「Cannot fast-forward to
  // the past」（W1-e①/12-12 窗口偶发两次后，本窗口静机复跑确定性触发；node 侧 Date.now()+200 与
  // 页面侧 pageNow+100 两种目标同败实证）。本窗口改**双程真实时间设计**，无冻结、无目标数学：
  // 程一「露头立点」= 手动关闭通道（可见 → 文本 → 立即点「知道了」→ 立关；可见→点击裕量 ≫2600ms）；
  // 程二「再进冷深链」= 自动退场通道（1.5s 仍在场 = 下限，非立即退场；4s 内必退场 = 上限，
  // SNACK_AUTO_DISMISS_MS=2600）。精确 2600ms 的语义钉在 feedback.test（jsdom store）；两程
  // 裕量 ≥800ms，serial worker 下步骤延迟为数百 ms 级。
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  // 程一：冷深链指向不存在的会话：引擎维持 L2（回画布，nav.test N2 钉死口径）+ snackbar 一条
  // （.snackbar.show + #snackText 逐字）；露头立点「知道了」立关（snackbar 三通道之一——
  // feedback.test 的 store 语义在真实页面上的端到端）。
  await gotoWarm(page, `/m3x.html/session/00000000-0000-4000-8000-000000000000`);
  const snack = page.locator('#snackbar.show');
  await expect(snack).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#snackText')).toHaveText('找不到这个会话');
  await page.locator('#snackClose').click();
  await expect(snack).toHaveCount(0);

  // 程二：自动退场通道。1.5s 仍在场（退场不早于 1.5s）→ 4s 内必退场（上限 = 2600ms 自动退场）。
  await gotoWarm(page, `/m3x.html/session/00000000-0000-4000-8000-000000000000`);
  await expect(snack).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1_500);
  await expect(snack, '1.5s 后仍在场（自动退场不早于 1.5s）').toBeVisible();
  await expect(snack, '4s 内必退场（SNACK_AUTO_DISMISS_MS=2600）').toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '2', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// —— C18（W1-d2 2026-12-10）：WS 断线 chip 的真实成立钉子。规格 = GATE-RECORD「议程外补登记」
//    C15 行：connectionStatus === 'disconnected'（@/shared/context/WebSocketContext 既有导出）时
//    L0 顶栏 .cv-spacer 之后的 #wsChip 放出；三档可见且无遮挡（评审 4(b)）；恢复连接后 chip 消失。
//    手段 = page.routeWebSocket 拦截产品页自己的 /ws 连接（禁 mock 产品代码）：拦截期一律拒绝
//    （首连失败即 disconnected，3s 重连定时器再连再拒——断线窗稳定），放行开关翻转后的下一次
//    重连连上真服务端 → connected → React 摘 chip。产品数据走 HTTP，断线窗内深链进 L0 不受阻。
test('C18 WS 断线 chip（W1-d2）：拦截 /ws 断开 → #wsChip 三档可见无遮挡；放行重连 → chip 消失', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 拦截先于首载：拦截期不接受任何 /ws 连接（ws.close() = 对页面侧模拟服务端断开）。
  let pass = false;
  await page.routeWebSocket(/\/ws$/, (ws) => {
    if (pass) ws.connectToServer();
    else ws.close();
  });

  const sessionId = await createSession(page, '断线chip');
  await openSessionPane(page, sessionId);

  // 断线窗：chip 挂载且可见（W1-d2 消费通道——App 层 connectionStatus → wsOffline prop）。
  const chip = page.locator('.cv-top.l0-top #wsChip');
  await expect(chip).toHaveText('已断线');
  await expect(chip).toHaveAttribute('title', '连接已断开，正在尝试重连');
  await expect(chip).toHaveAttribute('role', 'status');

  // 三档可见 + 无遮挡（评审 4(b)：chip 矩形与顶栏既有元素——trail / 气泡钮 / 设置钮——不相交；
  // compact 档 trail 折叠后仍有余量，正是批 6 §八草案的让位论证）。isOverlay 用整数区间判交。
  const sizes: Array<{ width: number; height: number; label: string }> = [
    { width: 1280, height: 800, label: 'expanded' },
    { width: 1024, height: 800, label: 'medium' },
    { width: 390, height: 844, label: 'compact' },
  ];
  for (const { width, height, label } of sizes) {
    await page.setViewportSize({ width, height });
    await expect(chip, `${label} 档 chip 可见`).toBeVisible({ timeout: 15_000 });
    const occluded = await page.evaluate(() => {
      const chip = document.getElementById('wsChip');
      if (!chip) return 'chip 不在 DOM';
      const cr = chip.getBoundingClientRect();
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom };
      };
      const hits = (o: ReturnType<typeof box>) =>
        o !== null && cr.left < o.r && cr.right > o.l && cr.top < o.b && cr.bottom > o.t;
      const top = chip.closest('.cv-top');
      const overlaps = ['.trail', '#bubbleDemoBtn', '.gearBtn']
        .map((s) => box(top?.querySelector(s) ?? null))
        .filter((o) => hits(o));
      // 顶栏裁剪检查：chip 必须完整落在顶栏条内（不被行高挤出）
      const topBox = top?.getBoundingClientRect();
      const clipped = topBox ? cr.top < topBox.top - 0.5 || cr.bottom > topBox.bottom + 0.5 : true;
      return overlaps.length > 0 ? `与 ${overlaps.length} 个顶栏元素相交` : clipped ? '被顶栏裁剪' : null;
    });
    expect(occluded, `${label} 档 chip 无遮挡`).toBeNull();
  }

  // 放行重连（3s 重连定时器的下一次尝试连上真服务端）→ connected → React 摘 chip。
  pass = true;
  await expect(chip, '恢复连接后 chip 消失').toHaveCount(0, { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// —— W1-e 小批①（转录行类补稿进产品 2026-12-10；接手续跑 2026-12-11 连续化）：C19–C23 ——
// 手段 = CLI 格式 JSONL 行注入（「真实数据」的数据源半边）：先经产品发一条 REPLY_ONLY 回合
// （转录文件与 providerSessionId 就位、回合收束），再把 claude CLI 的真实行形状（assistant
// content 块 / user tool_result+toolUseResult / system compact_boundary / isCompactSummary 摘要
// 行 / task-notification XML）追加进本会话**自己的**转录文件（~/.claude/projects/<encoded>/
// <providerSessionId>.jsonl——真实回合本来就在写的位置），重开 pane → /messages 现读文件 →
// 服务端 claude-sessions.provider 实解析 → useChatMessages 实转换 → 行族渲染 + data-sup 同窗
// （与 C10/C11 同哲学的「真数据源 → 产品出形态」，机制不同——C10 走 REST API 造数，此处是向本
// 会话自己的 rollout 文件追加真实行（CLI 本职写入位）：产品树零 mock，注入的是数据源本体不是替身；
// 会话挂本 spec 夹具项目、按出生账本收尾，与真实回合同账）。子代理侧车（subagents/agent-*.jsonl
// + .meta.json）同样落在本会话自己的目录里。
// 编号（续跑代理 2026-12-11 按派单裁定连续化）：C19=c05-subagent、C20=c06-reasoning、
// C21=c07-memory-citations、C22=c08-compaction、C23=c09-task-notification——五组件每组件一条，
// 无空号（C21 不再空缺；dev 上 C 族既有最大号 C18，顺延即 C19 起）。
// C21（c07-memory-citations）= codex 真实数据钉子（2026-12-11 实跑绿，35.0s）：memoryCitations
// 只由 codex provider 解析（readCodexMemoryCitations，codex-sessions.provider L390 的
// <oai-mem-citation> 块；claude provider 无此解析）。前手 12-10 曾按 `codex login status` →
// 「Not logged in」判 BLOCKED——续跑复核证伪：**CLI 字串不是服务端的判据**，服务端 codex auth
// 解析读 ~/.codex/auth.json（tokens / OPENAI_API_KEY）与 config.toml 第三方 bearer
// （codex-auth.provider checkCredentials 回退链），本机在该判据下 authenticated=true，
// 真实 codex 回合可跑。C21 用例先探产品自身 auth 出口（GET /api/providers/codex/auth/status），
// authenticated !== true 的机器上条件跳过（跳过不是通过，SSOT §9.4；R-PERM-1「判别探针先探后跑」
// 同款手法）——探针假阴性的教训（以服务端判据为准、勿信 CLI 字串）记入本批报告。

/** 找本会话自己的转录文件（按 providerSessionId 的文件名搜 ~/.claude/projects——编码目录名
    不猜，递归只读）。 */
const w1eTranscriptPath = async (page: Page, sessionId: string): Promise<{ transcriptPath: string; providerSessionId: string }> => {
  const providerSessionId = await providerSessionIdOf(page.request, sessionId);
  if (!providerSessionId) throw new Error('providerSessionId 未指派——回合没有跑过？');
  const stack = [path.join(os.homedir(), '.claude', 'projects')];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === `${providerSessionId}.jsonl`) return { transcriptPath: full, providerSessionId };
    }
  }
  throw new Error(`转录文件未找到：${providerSessionId}.jsonl（~/.claude/projects 递归只读搜索）`);
};

const w1eAppendRows = (transcriptPath: string, providerSessionId: string, rows: Array<object>): void => {
  const lines = rows.map((row) => JSON.stringify({ ...row, sessionId: providerSessionId }));
  fs.appendFileSync(transcriptPath, `\n${lines.join('\n')}\n`);
};

/** 找 codex rollout 文件（~/.codex/sessions 递归只读，按 `-<threadId>.jsonl` 后缀——与
    服务端 findFileWithSuffix(depth 3) 同口径；日期目录段不猜）。仅 C21（codex 分支）使用。 */
const w1eFindCodexRollout = (threadId: string): string => {
  const suffix = `-${threadId}.jsonl`;
  const stack = [path.join(os.homedir(), '.codex', 'sessions')];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name.endsWith(suffix)) return full;
    }
  }
  throw new Error(`codex rollout 未找到：*${suffix}（~/.codex/sessions 递归只读搜索）`);
};

/** 种子回合：经产品发一条 REPLY_ONLY 回合并等它收束（转录文件 + providerSessionId 就位、
    CLI 不再并发写——注入行不与真实回合竞争文件尾）。 */
const w1eSeedTurn = async (page: Page, sessionId: string, label: string): Promise<void> => {
  await openSessionPane(page, sessionId);
  turnStarted(sessionId);
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(`${RUN} ${label}${REPLY_ONLY}`);
  await page.locator('#pane-chat #sendBtn').click();
  await expect(page.locator('#pane-chat #transcript .msg-ai').first()).toBeVisible({ timeout: 120_000 });
  for (let i = 0; i < 60; i++) {
    const running = await runningSessionIds(page.request);
    if (!running.has(sessionId)) return;
    await page.waitForTimeout(2_000);
  }
  throw new Error('种子回合 120s 未收束（/running 仍含本会话）');
};

test('C19 子代理面板（W1-e 小批①）：CLI 转录注入 Task 工具行 + 子代理侧车 → .tc-subagent 卡可见、data-sup=c05-subagent；展开出时间线（thinking 旁白 + 注册表工具卡 + 旁白）', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '子代理行注入');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  const w1eNow = new Date().toISOString();

  // 主转录：Task 工具行（assistant tool_use）+ 带.toolUseResult.agentId 的工具结果行
  //（真实 CLI 形状——subagent 元数据由服务端从这两行 + 侧车文件组装，claude-sessions
  // provider L519-585 的字段语义）。
  w1eAppendRows(transcriptPath, providerSessionId, [
    {
      type: 'assistant', uuid: 'w1e-c05-a1', timestamp: w1eNow, parentUuid: null,
      message: { role: 'assistant', model: 'claude-sonnet-4-5', content: [{ type: 'tool_use', id: 'toolu_w1e1', name: 'Task', input: { description: '检查 diff 行号映射', prompt: '把 calculateDiff 的行号语义梳理出来' } }] },
    },
    {
      type: 'user', uuid: 'w1e-c05-u1', timestamp: w1eNow, parentUuid: 'w1e-c05-a1',
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_w1e1', content: '梳理完成：calculateDiff 在空新行边界上与行号一致' }] },
      toolUseResult: { agentId: 'w1e-a1' },
    },
  ]);
  // 子代理侧车（当前布局：<转录目录>/<psid>/subagents/agent-<agentId>.jsonl + .meta.json）：
  // 时间线三形状（thinking 旁白 / 工具条目 / text 旁白）各一行真实形状。
  const subagentDir = path.join(path.dirname(transcriptPath), providerSessionId, 'subagents');
  fs.mkdirSync(subagentDir, { recursive: true });
  const subagentRows = [
    { type: 'assistant', uuid: 'w1e-s1', timestamp: w1eNow, sessionId: providerSessionId, message: { role: 'assistant', model: 'claude-sonnet-4-5', content: [{ type: 'thinking', thinking: '先读 calculateDiff 的边界条件。' }, { type: 'tool_use', id: 'sa-t1', name: 'Grep', input: { pattern: 'StreamingMarkdown' } }] } },
    { type: 'user', uuid: 'w1e-s2', timestamp: w1eNow, sessionId: providerSessionId, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'sa-t1', content: 'StreamingMarkdown.tsx:42' }] } },
    { type: 'assistant', uuid: 'w1e-s3', timestamp: w1eNow, sessionId: providerSessionId, message: { role: 'assistant', content: [{ type: 'text', text: '确认 settled 段经 memo 锁定。' }] } },
  ];
  fs.writeFileSync(path.join(subagentDir, 'agent-w1e-a1.jsonl'), `${subagentRows.map((row) => JSON.stringify(row)).join('\n')}\n`);
  fs.writeFileSync(path.join(subagentDir, 'agent-w1e-a1.meta.json'), JSON.stringify({ agentType: 'Explore', description: '检查 diff 行号映射' }));

  // 重开 pane：/messages 现读 → 容器行出 C05 产品卡（折叠态：头可见、体闭合——class-即-状态）。
  await openSessionPane(page, sessionId);
  const card = page.locator('#pane-chat #transcript .toolcard.tc-subagent');
  await expect(card).toBeVisible({ timeout: 15_000 });
  // 卡头锚 = 卡内第一个 .tc-head（DOM 序外层在前）：时间线的注册表工具卡（.tc-body 里）自带
  // 同构 .tc-head/.tc-name/.tc-sub/.tc-badge——裸类名在 DOM 里是双匹配（strict mode 违例；
  // tc-body 未展开时只是 CSS 隐藏，节点仍在 DOM，后代选择器跨不掉这层）。
  const head = card.locator('.tc-head').first();
  await expect(head.locator('.tc-name')).toHaveText('Explore');
  await expect(head.locator('.tc-sub')).toHaveText(' / 检查 diff 行号映射');
  await expect(head.locator('.tc-badge'), 'completed 徽标 = 工具次数（1 个工具条目）').toContainText('1 次工具');
  expect(await card.getAttribute('class'), '折叠态默认闭合').not.toContain('open');
  // 展开态（补稿 c05-subagent-open 的结构）：点按 → meta/任务/时间线/结果。
  await head.click();
  await expect(card.locator('.sa-meta .prov-chip')).toHaveText('claude-sonnet-4-5');
  await expect(card.locator('.sa-prompt')).toHaveText('把 calculateDiff 的行号语义梳理出来');
  await expect(card.locator('.sa-timeline .sa-note.thinking')).toHaveText(/先读 calculateDiff 的边界条件/);
  await expect(card.locator('.sa-timeline .toolcard .tc-name')).toHaveText('Grep');
  await expect(card.locator('.sa-timeline .sa-note:not(.thinking)')).toHaveText(/确认 settled 段经 memo 锁定/);
  await expect(card.locator('.sa-box').last()).toContainText('calculateDiff 在空新行边界上与行号一致');
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c05-subagent', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C20 推理行（W1-e 小批①）：CLI 转录注入思考 content 块 → .tc-reason 卡可见、data-sup=c06-reasoning；展开出 markdown 正文与复制钮', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '思考行注入');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  const w1eNow = new Date().toISOString();

  // 真实 CLI 形状：thinking + text 同在一个 assistant 行的 content 块里（服务端拆成
  // kind:'thinking' 与 kind:'text' 两行——claude-sessions.provider L1129 的分支）。
  w1eAppendRows(transcriptPath, providerSessionId, [
    {
      type: 'assistant', uuid: 'w1e-c06-a1', timestamp: w1eNow, parentUuid: null,
      message: { role: 'assistant', model: 'claude-sonnet-4-5', content: [{ type: 'thinking', thinking: '先核对两条路径：Markdown.tsx 在 useEffect 里把 Prism 主题写进 style 标签。' }, { type: 'text', text: `${RUN} 根因是旧版语法主题把色值写死了。` }] },
    },
  ]);

  await openSessionPane(page, sessionId);
  const card = page.locator('#pane-chat #transcript .toolcard.tc-reason');
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.locator('.rs-title'), '秒数未知 → 锚点 duration=undefined 分支的中文呈现').toHaveText('思考了片刻');
  expect(await card.getAttribute('class'), '稳态折叠').not.toContain('open');
  await card.locator('.tc-head').click();
  await expect(card.locator('.rs-body .md'), '正文走 markdown（路径 A）').toContainText('Prism 主题');
  await expect(card.locator('.rs-actions .icon-btn'), '展开态带复制钮（补稿契约件）').toHaveCount(2);
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c06-reasoning', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C21 记忆引用脚注（W1-e 小批①）：codex 回复带 <oai-mem-citation> → .mc-wrap 可见、data-sup=c07-memory-citations；点开清单出 source/note', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 判别探针 = 产品自身的 auth 出口（GET /api/providers/codex/auth/status，R-PERM-1「先探后跑」
  // 同款手法）：authenticated !== true 的机器上条件跳过——跳过不是通过（SSOT §9.4），真实数据
  // 半边 BLOCKED 随本批报告申报（本机 2026-12-11 取证：`codex login status` → Not logged in）。
  const auth = await page.request.get('/api/providers/codex/auth/status');
  const authBody = (await auth.json()) as { data?: { authenticated?: boolean } };
  test.skip(
    authBody.data?.authenticated !== true,
    'C21 需要 codex 凭据：判据 = 产品自身 auth 出口（服务端读 ~/.codex/auth.json 与 config.toml '
    + '第三方 bearer——CLI `codex login status` 字串不是判据，12-11 实证其假阴性）。'
    + '本机探针 authenticated !== true，真实 codex 回合不可产生。',
  );

  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  // codex 会话（POST 只建行、不起回合）：与 claude 四条同账本（recordSession）、同夹具项目、
  // 同收尾（retireSpec 按账本抹）。
  const create = await page.request.post('/api/providers/sessions', {
    data: { provider: 'codex', projectPath: fixture.fullPath, initialMessage: `${RUN} 记忆引用注入` },
  });
  expect(create.status(), 'codex 会话建行').toBe(201);
  const { data: created } = (await create.json()) as { data: { sessionId: string } };
  recordSession(created.sessionId, `${RUN} 记忆引用注入`, SPEC);
  const sessionId = created.sessionId;

  await w1eSeedTurn(page, sessionId, 'seed');
  const providerSessionId = await providerSessionIdOf(page.request, sessionId);
  if (!providerSessionId) throw new Error('providerSessionId 未指派——codex 回合没有跑过？');
  const rolloutPath = w1eFindCodexRollout(providerSessionId);
  const w1eNow = new Date().toISOString();

  // 真实 codex 行形状（与 server 侧 codex-sessions.test「Codex memory citations are lifted out
  // of the reply they trail」的 rollout fixture 同构）：response_item 的 assistant message 文本
  // 尾部带 <oai-mem-citation> 块——provider 摘出 memoryCitations、正文剥离引用标记（含
  // <rollout_ids> 丢弃）。
  w1eAppendRows(rolloutPath, providerSessionId, [
    {
      type: 'response_item',
      timestamp: w1eNow,
      payload: {
        type: 'message',
        role: 'assistant',
        id: 'w1e-c21-1',
        content: [{
          type: 'output_text',
          text: `${RUN} 直接复用已签名缓存，跳过旧镜像重建。\n\n<oai-mem-citation>\n<citation_entries>\nMEMORY.md:137-142|note=[used verified container provisioning details]\nnotes/deploy.md:4-9\n</citation_entries>\n<rollout_ids>\n019eda6d-c2f7-70c1-8b42-bf03c44a1f35\n</rollout_ids>\n</oai-mem-citation>`,
        }],
      },
    },
  ]);

  // 重开 pane：/messages 现读 → .mc-wrap 脚注可见（正文不含引用标记）→ 展开清单出 source/note。
  await openSessionPane(page, sessionId);
  const wrap = page.locator('#pane-chat #transcript .mc-wrap');
  await expect(wrap).toBeVisible({ timeout: 15_000 });
  await expect(wrap.locator('.mc-trigger')).toContainText('引用了 2 条记忆');
  await wrap.locator('.mc-trigger').click();
  await expect(wrap.locator('.mc-item')).toHaveCount(2);
  await expect(wrap.locator('.mc-item').first()).toContainText('MEMORY.md:137-142');
  await expect(wrap.locator('.mc-note').first()).toContainText('used verified container provisioning details');
  await expect(page.locator('#pane-chat #transcript'), '引用标记不入正文（不显示假数据）').not.toContainText('oai-mem-citation');
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c07-memory-citations', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C22 压缩分隔行（W1-e 小批①）：CLI 转录注入 compact_boundary + isCompactSummary 摘要 → .cmp-block 可见、data-sup=c08-compaction；摘要 details 展开走 Md 管线', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '压缩行注入');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  const w1eNow = new Date().toISOString();

  // 真实 CLI 形状：system compact_boundary（compact_metadata 由服务端格式化成胶囊文案）+
  // isCompactSummary 摘要行（user 行、服务端转 assistant、客户端折叠进边界行）。
  w1eAppendRows(transcriptPath, providerSessionId, [
    {
      type: 'system', subtype: 'compact_boundary', uuid: 'w1e-c08-sys', timestamp: w1eNow,
      compact_metadata: { trigger: 'manual', pre_tokens: 335000, post_tokens: 10000, duration_ms: 142000 },
    },
    {
      type: 'user', uuid: 'w1e-c08-sum', timestamp: w1eNow, isCompactSummary: true,
      message: { role: 'user', content: '已保留当前分支的修改上下文与未完成测试项，折叠早先的原始日志输出。' },
    },
  ]);

  await openSessionPane(page, sessionId);
  const row = page.locator('#pane-chat #transcript .cmp-block');
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toHaveAttribute('role', 'separator');
  await expect(row).toHaveAttribute('aria-label', '上下文压缩记录');
  await expect(row.locator('.cmp-txt'), '胶囊文案 = 服务端格式化的真实 compact 元数据（不显示假数据）').toContainText('Compacted · manual');
  await expect(row.locator('.cmp-txt')).toContainText('tokens');
  // 原生 details 开合（无 JS 状态）：summary 点开 → 摘要走 Md 真实管线可见。
  await expect(row.locator('.cmp-details .cmp-summary')).toContainText('完整摘要');
  await row.locator('.cmp-summary').click();
  await expect(row.locator('.cmp-summary-body .md')).toBeVisible();
  await expect(row.locator('.cmp-summary-body .md')).toContainText('已保留当前分支的修改上下文');
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c08-compaction', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C23 任务通知行（W1-e 小批①）：CLI 转录注入 task-notification XML → .tn-row 绿/琥珀两态 + 伴随结果行、data-sup=c09-task-notification', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '任务通知注入');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  const w1eNow = new Date().toISOString();

  // 真实 CLI 形状：后台任务的收尾通知以 task-notification XML 进用户行（客户端
  // parseTaskNotification 解析——useChatMessages L47-71 的既有语义；<result> 拆成伴随助手行）。
  w1eAppendRows(transcriptPath, providerSessionId, [
    {
      type: 'user', uuid: 'w1e-c09-u1', timestamp: w1eNow, parentUuid: null,
      message: { role: 'user', content: `<task-notification><status>completed</status><summary>后台扫描已完成</summary><result>${RUN} 23 项直接通过，仅一处旧夹具需要核对。</result></task-notification>` },
    },
    {
      type: 'user', uuid: 'w1e-c09-u2', timestamp: w1eNow, parentUuid: null,
      message: { role: 'user', content: '<task-notification><status>stopped</status><summary>基准采集进程已自动终止</summary></task-notification>' },
    },
  ]);

  await openSessionPane(page, sessionId);
  const rows = page.locator('#pane-chat #transcript .tn-row');
  await expect(rows).toHaveCount(2, { timeout: 15_000 });
  await expect(rows.nth(0), 'completed → 绿态').toHaveClass(/ok/);
  await expect(rows.nth(0).locator('.tn-tag')).toHaveText('已完成');
  await expect(rows.nth(0).locator('.tn-text')).toHaveText('后台扫描已完成');
  await expect(rows.nth(1), '非 completed → 琥珀态').toHaveClass(/warn/);
  await expect(rows.nth(1).locator('.tn-tag')).toHaveText('已中止');
  // <result> 的伴随助手结果行（useChatMessages 的既有追加）在同一管线里照常出行。
  await expect(page.locator('#pane-chat #transcript .msg-ai .md', { hasText: '23 项直接通过' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c09-task-notification', { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

// —— W1-e 小批②（对话框类补稿进产品 2026-12-11）：C24–C27 ——
// 手段 = 产品自身命令执行链（submitMessage 的斜杠拦截 → api.commands.execute 服务端真结果 →
// commandModalPayload → App 开补稿弹窗 + SessionChatPane 真值上报 → data-sup 同窗）：/help
// /status /models 都是客户端拦截的 builtin 命令（不起回合、无 REPLY_ONLY 需要），弹窗数据全部
// 来自服务端真结果与既有模型目录出口——产品树零 mock。
// 编号：C24=c04-help、C25=c04-status、C26=c04-models、C27=c03-modellib（常规态 + custom-only
// 分支真值）——五态每态可见性级断言（toBeVisible；SSOT §9.4），c03 的 custom-only 分支用真实
// 目录开关（PUT custom-only）与真实自定义模型（POST /models 造数——C10「REST API 造数」同款
// 手法，隔离后端 DEVANYWHERE_HOME 内、finally 里经同一 API 复原）驱动。
// Esc 关闭走 keyboard 链④ → useDialogs closeTopmost（本批追加的四类被认领）——弹窗底栏
// 「按 Esc 关闭弹窗」契约的产品钉。链④ gate 于小批②跟进批（2026-12-12）扩入 .dialog-layer.sup
// （补稿壳常挂形态无 .open；此前只查 .open 时壳漏检，Esc 落层级分支 ⑨ toCanvas 把用户踢回
// 画布——弹窗虽关、路由被破坏，评审 P1）；每条用例 Esc 后补「仍在会话路由」断言钉住机制。

const w1e2RunCommand = async (page: Page, command: string): Promise<void> => {
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(command);
  await page.locator('#pane-chat #sendBtn').click();
};

/** 小批②会话进入（带斜杠列表装载门）：composer 挂载即异步拉 POST /api/commands/list——
 *  列表未到场时发送会把 builtin 命令当普通消息起真回合（2026-12-12 窗口 C25 两连败根因；
 *  /help 有硬编码兜底故 C24 不踩空，/status /models 裸依赖列表；静机跑赢时序、负载下输掉）。
 *  等待器必须在导航前安装（waitForResponse 只看未来响应）；到场后断言 ok——装载失败的页面
 *  会永久空表，如实红出来而非静默走真回合。C26/C27 的首轮拦截与 C24 同门（'/help' 别名不
 *  过此门也能拦，统一走门保一致）。
 *  12-14 行窗口加强（C25/C26 三连败同签名定性后）：useSlashCommands 的表 = list 响应 **之后**
 *  再串行拉 providers.skills，两段齐才 setSlashCommands——本门原先只等第一段响应，第二段未
 *  提交时发送照旧走真回合（快照证据：徽标已 79、模型却回了「/status isn't available」）。
 *  nbadge 的 count 与拦截是同一状态源（SessionChatPane「空表如实空」注释）——count 在场 =
 *  拦截判定就绪；列表为空（0）会如实超时红，不掩盖。 */
const openSessionForCommands = async (page: Page, sessionId: string): Promise<void> => {
  const listLoaded = page.waitForResponse(
    (res) => res.url().includes('/api/commands/list') && res.request().method() === 'POST',
    { timeout: 20_000 },
  );
  await openSessionPane(page, sessionId);
  const resp = await listLoaded;
  expect(resp.ok(), '斜杠命令列表装载成功（拦截判定依赖）').toBe(true);
  await expect(
    page.locator('#pane-chat #btnSlash .nbadge'),
    '斜杠拦截表已提交（nbadge 真实计数在场，两段串行装载齐）',
  ).toHaveText(/[1-9]/, { timeout: 20_000 });
};

test('C24 /help 命令结果弹窗（W1-e 小批②）：产品命令链 → #dlgCmdHelp .dlg 可见（6 张真实命令卡）、data-sup=c04-help；Esc 经 useDialogs 关闭', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'help 弹窗');
  await openSessionForCommands(page, sessionId);

  await w1e2RunCommand(page, '/help');
  const dlg = page.locator('#dlgCmdHelp .dlg');
  await expect(dlg, '命令结果弹窗按命令结果真值打开').toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c04-help', { timeout: 15_000 });

  // 服务端真结果的 6 张 builtin 命令卡（commands.routes.ts builtInCommands——真实命令表，非演示词表）。
  const cards = page.locator('#dlgCmdHelp #helpCards .cmd-card');
  await expect(cards).toHaveCount(6);
  const statusCard = cards.filter({ hasText: '/status' });
  await expect(statusCard).toBeVisible();
  await expect(statusCard.locator('.cmd-name')).toHaveText('/status');
  await expect(statusCard.locator('.statuschip'), 'namespace 徽标 = 服务端真 namespace').toHaveText('builtin');
  await expect(statusCard.locator('.cmd-desc')).toHaveText('Show system status and version information');
  await expect(dlg.locator('#helpSearch'), '命令搜索框（真实 UI 元素）').toBeVisible();

  // Esc 关闭：keyboard 链④ → useDialogs closeTopmost（追加四类被认领）→ data-sup 摘除。
  await page.keyboard.press('Escape');
  await expect(dlg, 'Esc 关闭后弹窗不可见').not.toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas'), '关闭后 data-sup 摘除').not.toHaveAttribute('data-sup', 'c04-help', { timeout: 15_000 });
  // 仍在会话路由（跟进批补钉：gate 漏检时 Esc 落层级分支 ⑨ toCanvas——弹窗虽关、用户被踢回画布）。
  await expect(page.locator('#canvas'), 'Esc 后仍在会话路由（data-level 保持 0）').toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat #ta'), '会话 pane 保持挂载（closeTopmost 认领，非导航关闭）').toBeVisible();
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C25 /status 命令结果弹窗（W1-e 小批②）：服务端真指标 → #dlgCmdStatus .dlg 可见（健康横幅 + 8 行指标）、data-sup=c04-status', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'status 弹窗');
  await openSessionForCommands(page, sessionId);

  await w1e2RunCommand(page, '/status');
  const dlg = page.locator('#dlgCmdStatus .dlg');
  await expect(dlg).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c04-status', { timeout: 15_000 });

  // 运行时健康横幅：进程 pid 是服务端 process.pid 的真值（动态 → 形状断言）。
  await expect(dlg.locator('.cmd-health-t')).toHaveText('运行时在线');
  await expect(dlg.locator('.cmd-health-s'), '进程号 = 服务端真 pid 的形状').toHaveText(/进程 #\d+ 响应正常/);
  // 8 行指标（STATUS_ROWS 契约）；提供者行的 chip = 会话真实 provider 的展示标签。
  const rows = dlg.locator('.cmd-metrics .set-row');
  await expect(rows).toHaveCount(8);
  await expect(rows.filter({ hasText: '提供者' }).locator('.statuschip')).toHaveText('Claude');
  await expect(rows.filter({ hasText: 'Node.js' }).locator('.mono'), 'Node 版本 = 服务端真值形状').toHaveText(/^v\d+\./);
  await expect(rows.filter({ hasText: '内存' }).locator('.mono'), '内存 = 服务端 rss 真值形状').toHaveText(/^\d+ MB RSS$/);

  await page.keyboard.press('Escape');
  await expect(dlg).not.toBeVisible({ timeout: 15_000 });
  // 仍在会话路由（跟进批补钉：链④ closeTopmost 认领，不落 toCanvas）。
  await expect(page.locator('#canvas'), 'Esc 后仍在会话路由（data-level 保持 0）').toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat #ta'), '会话 pane 保持挂载').toBeVisible();
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C26 /models 命令结果弹窗（W1-e 小批②）：当前模型条 = 目录 DEFAULT 真值、选卡 = 真实目录、管理模型就地切模型库再切回', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, 'models 弹窗');
  await openSessionForCommands(page, sessionId);

  // 交叉核对基准 = 服务端目录（GET /api/providers/claude/models 的 DEFAULT 与 OPTIONS——
  // 与产品 useChatProviderState 的同一出口同源）。
  const catalog = await page.request.get('/api/providers/claude/models');
  expect(catalog.status(), '目录接口应 200').toBe(200);
  const catalogBody = (await catalog.json()) as { data?: { models?: { OPTIONS?: Array<{ value: string }>; DEFAULT?: string } } };
  const options = catalogBody.data?.models?.OPTIONS ?? [];
  const defaultModel = catalogBody.data?.models?.DEFAULT ?? '';

  await w1e2RunCommand(page, '/models');
  const dlg = page.locator('#dlgCmdModels .dlg');
  await expect(dlg).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c04-models', { timeout: 15_000 });

  // 当前模型条 = 目录 DEFAULT 真值（新会话无会话级选择 → 目录默认）；选卡 = 真实目录逐项。
  await expect(dlg.locator('#cmdActiveModel'), '当前模型 = 目录 DEFAULT（服务端交叉核对）').toHaveText(defaultModel);
  const cards = dlg.locator('#cmdModelGrid .cmd-mopt');
  await expect(cards, '选卡数 = 目录 OPTIONS 数').toHaveCount(options.length);
  await expect(dlg.locator('#cmdModelGrid .cmd-mopt.sel')).toHaveCount(1);

  // 管理模型 → 就地切模型库（锚点 ModelsContent managingModels 同语义）：c03 常规态成立。
  await dlg.locator('#cmdManageModelsBtn').click();
  const mlDlg = page.locator('#dlgModelLib .dlg');
  await expect(mlDlg).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c03-modellib', { timeout: 15_000 });
  await expect(mlDlg, '产品弹窗不显示草案演示样例（规则五②）').not.toContainText('Gateway Sonnet');
  await expect(mlDlg.locator('.ppill'), '胶囊 = 真实目录键（至少 claude）').not.toHaveCount(0);

  // 返回模型列表（ModelLibraryPanel onDone 同语义）→ 就地切回命令结果屏。
  await mlDlg.locator('#mlBackBtn').click();
  await expect(dlg).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c04-models', { timeout: 15_000 });

  await page.keyboard.press('Escape');
  await expect(dlg).not.toBeVisible({ timeout: 15_000 });
  // 仍在会话路由（跟进批补钉：链④ closeTopmost 认领，不落 toCanvas）。
  await expect(page.locator('#canvas'), 'Esc 后仍在会话路由（data-level 保持 0）').toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat #ta'), '会话 pane 保持挂载').toBeVisible();
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C27 模型库弹窗（W1-e 小批②）：c03 常规态（添加表单+内置列表）→ 真实开关切 custom-only 分支（编辑态+内置隐藏）→ 行内删确认；API 造的自定义模型经开关回执进目录', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '模型库弹窗');
  await openSessionForCommands(page, sessionId);

  // 种子自定义模型（真实端点 POST /api/providers/claude/models——隔离后端 DEVANYWHERE_HOME 内；
  // C10「REST API 造数」同款手法）。recordId 留给 finally 复原。
  const seedName = `C27 Reach ${Date.now()}`;
  const seed = await page.request.post('/api/providers/claude/models', {
    data: { model: seedName, id: `reach-c27-${Date.now()}` },
  });
  expect(seed.status(), '种子自定义模型应 201').toBe(201);
  const seedBody = (await seed.json()) as { data?: { model?: { recordId?: number } } };
  const seedRecordId = seedBody.data?.model?.recordId ?? null;
  expect(seedRecordId, '创建应回 recordId').toBeTruthy();

  // 复原（真实端点同一路径）：开关拨回 + 删种子模型——断言失败也要走（try/finally）。
  const restore = async (): Promise<void> => {
    await page.request.put('/api/providers/claude/models/custom-only', { data: { enabled: false } });
    if (seedRecordId !== null) {
      await page.request.delete(`/api/providers/claude/models/${seedRecordId}`);
    }
  };

  try {
    await w1e2RunCommand(page, '/models');
    await expect(page.locator('#dlgCmdModels .dlg')).toBeVisible({ timeout: 15_000 });
    await page.locator('#dlgCmdModels #cmdManageModelsBtn').click();
    const mlDlg = page.locator('#dlgModelLib .dlg');
    await expect(mlDlg).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c03-modellib', { timeout: 15_000 });

    // 常规态（c03-modellib 分支）：添加表单 + 「仅我的模型」关位 + 内置只读列表（真实目录行）。
    await expect(mlDlg.locator('.ml-mode-add'), '常规态放出添加表单').toBeVisible();
    await expect(mlDlg.locator('.ml-mode-add .tfield').first(), '表单输入无演示 value').toHaveValue('');
    await expect(mlDlg.locator('.ml-only-off [role="switch"]'), '开关在关位').toHaveAttribute('aria-checked', 'false');
    const builtinRows = mlDlg.locator('.ml-builtins-list .set-row');
    await expect(builtinRows, '内置模型 = 真实目录（claude 目录非空）').not.toHaveCount(0);
    await expect(mlDlg.locator('.ml-builtins-hidden'), '常规态不显示内置隐藏提示').not.toBeVisible();

    // 产品开关（data-ml-toggle-only=on）→ 既有 setCustomModelsOnly 出口 → 服务端回执合并目录
    // （含 API 种子模型）→ 前端目录真值翻转 → custom-only 分支成立。
    await mlDlg.locator('[data-ml-toggle-only="on"]').click();
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c03-modellib-custom-only', { timeout: 15_000 });

    // custom-only 分支（c03-modellib-custom-only）：编辑表单（无演示编辑目标 → 空 inputs）+
    // 开关 on 位 + 内置隐藏提示 + 种子自定义模型行（API 造数经开关回执进目录的真值）。
    // 行定位按 .ml-custom（产品 confirmDeleteRecordId 缺省 null → 行是裸单行，无 .sup 分支类——
    // confirm/plain 对只在删除确认目标行上渲染，fixture 的 ml-custom-row-plain 形态绑定演示值）。
    await expect(mlDlg.locator('.ml-mode-edit')).toBeVisible();
    await expect(mlDlg.locator('.ml-only-on [role="switch"]'), '开关回执在开位').toHaveAttribute('aria-checked', 'true');
    await expect(mlDlg.locator('.ml-builtins-hidden')).toBeVisible();
    await expect(mlDlg.locator('.ml-readonly-group'), '内置列表整组隐藏（ml-builtins-list 双匹配：徽标+组，组按唯一类取）').not.toBeVisible();
    const customRow = mlDlg.locator('.ml-custom', { hasText: seedName });
    await expect(customRow, '种子自定义模型行可见（真实目录回执）').toBeVisible();
    await expect(mlDlg.locator('.ml-mode-add')).not.toBeVisible();

    // 产品开关拨回（data-ml-toggle-only=off）→ 常规态；行内删除确认（c03-modellib 的 confirm 行）。
    // 注意：常规态下非确认目标的行是裸 .set-row.ml-custom（无 .sup 分支类——plain 类只在
    // custom-only 态的确认对里），删除钮定位按裸行取。
    await mlDlg.locator('[data-ml-toggle-only="off"]').click();
    await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c03-modellib', { timeout: 15_000 });
    await expect(mlDlg.locator('.ml-only-off [role="switch"]')).toHaveAttribute('aria-checked', 'false');
    const plainRow = mlDlg.locator('.ml-custom', { hasText: seedName });
    await expect(plainRow).toBeVisible();
    await plainRow.locator(`[aria-label="删除 ${seedName}"]`).click();
    await expect(mlDlg.locator('.ml-custom-row-confirm .ml-confirm'), '行内二次确认分支可见').toBeVisible();
    await expect(mlDlg.locator('.ml-custom-row-confirm')).toContainText('从所有模型选择器中删除此模型？');
    await mlDlg.locator('.ml-custom-row-confirm .ml-confirm .btn-text', { hasText: '取消' }).click();
    await expect(mlDlg.locator('.ml-custom-row-confirm .ml-confirm')).not.toBeVisible();

    // Esc 关闭（useDialogs 追加四类被链④认领）。
    await page.keyboard.press('Escape');
    await expect(mlDlg).not.toBeVisible({ timeout: 15_000 });
    // 仍在会话路由（跟进批补钉：链④ closeTopmost 认领，不落 toCanvas）。
    await expect(page.locator('#canvas'), 'Esc 后仍在会话路由（data-level 保持 0）').toHaveAttribute('data-level', '0', { timeout: 15_000 });
    await expect(page.locator('#pane-chat #ta'), '会话 pane 保持挂载').toBeVisible();
    expect(errors, '页面不应有未捕获异常').toEqual([]);
  } finally {
    await restore();
  }
});

// ---------------- W1-e 小批③（composer 类补稿进产品 2026-12-12）：C28–C31 ----------------
// 编号：小批② 已用到 C27，本批从 C28 起连续顺延无空号。四条 =
//   C28 c14-file-mention（@ 文件提及：真实工作区文件表 + 键盘选择回填）；
//   C29 c14-input-history（输入历史：真实发送条目 + 徽标显示位 + ↓ 恢复草稿 + 点击回填）；
//   C30 c16-scroll-bottom（长转录上翻浮钮：滚轮/脚本滚动 → 浮钮可见 → 点击回底撤）；
//   C31 c16-load-all(-done)（「加载全部」胶囊：滚到顶 → 待触发可见 → 点击全量拉取 →
//      完成态 → 2500ms 自动淡出）。
// c14 两值的已知呈现边界（supState.ts 头注「W1-e 小批③」段）：状态切片的 #ta 隐藏规则与实时
// 输入互斥（focus 随 display:none 丢失）——data-sup 的 c14 两值不作产品条件，assist 窗以
// 「数据在场才挂载」承载（c11 先例）、可见性经 .menu.open；C28/C29 断言菜单/徽标可见 + 真实
// 数据 + 既有链动作，不落 data-sup=c14-*。转录非空是 assist 窗的可见前提（空会话
// c24-transcript 持有 data-sup 时 .sup 基线把弹层藏起——同段申报）：两例都先发一条真实消息。
// C30/C31 的长转录用批①「CLI 转录注入」同款手法（w1eSeedTurn + w1eAppendRows，纯 text 行——
// C20/C23 同形状），重开 pane 走 /messages 分页（首屏 20 行，hasMore 即浮层窗的前提）。

/** C28 的真实工作区文件（写进夹具项目目录——mention 菜单的数据源 = GET 文件树；用完即删，
    三查要求夹具目录跑后为空）。 */
const w1e3WriteMentionFile = (name: string, content: string): void => {
  fs.writeFileSync(path.join(fixture.fullPath, name), content);
};

test('C28 文件提及（W1-e 小批③）：转录非空会话输入 @ → 提及菜单可见（真实工作区文件表）→ ↓ 选中 → Enter 回填路径 → 菜单撤；data-sup 不落 c14-*', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '文件提及接线');
  await openSessionPane(page, sessionId);

  // 转录非空（data-sup 让出 c24-transcript）：产品发一条（本地回显行即真值，回合由 afterEach 停）。
  turnStarted(sessionId);
  const ta = page.locator('#pane-chat #ta');
  await ta.fill(`${RUN} 提及接线种子${REPLY_ONLY}`);
  await page.locator('#pane-chat #sendBtn').click();
  await expect(page.locator('#pane-chat #transcript .msg-user').first()).toBeVisible({ timeout: 15_000 });

  // 真实工作区文件（夹具项目目录；查询词唯一命中两枚）。
  const mentionStamp = `${Date.now()}`;
  const mentionA = `w1e3-mention-${mentionStamp}-alpha.md`;
  const mentionB = `w1e3-mention-${mentionStamp}-beta.md`;
  w1e3WriteMentionFile(mentionA, 'reachability mention target a\n');
  w1e3WriteMentionFile(mentionB, 'reachability mention target b\n');
  try {
    // 输入 @ 查询（useFileMentions：@ 后按名称过滤；弹层开时重读文件树——刚写入的两枚必在）。
    await ta.fill(`对比 @w1e3-mention-${mentionStamp}`);
    const menu = page.locator('#pane-chat #c14MentionMenu');
    await expect(menu, '提及菜单可见（.menu.up.open——断言可见性级）').toBeVisible({ timeout: 15_000 });
    await expect(menu, '产品实例 bare 形态（.sup token 摘除——c15 类名归一先例；其余 sup-01 迁入段逐字）').toHaveClass(
      /menu up open c14-menu sup-c14-mention/,
    );
    // bare 判据用整串相等（\bsup\b 会误中 sup-c14-mention 的连字符词界）。
    await expect(menu, 'bare 实例整串相等（无 .sup token——免 [data-sup] .sup 基线隐藏）').toHaveClass(
      'menu up open c14-menu sup-c14-mention',
    );
    const items = menu.locator('button.mi');
    await expect(items, '两枚真实文件都在列（过滤词命中）').toHaveCount(2);
    await expect(menu.locator(`[data-mention-path="${mentionA}"]`)).toBeVisible();
    await expect(menu.locator(`[data-mention-path="${mentionB}"]`)).toBeVisible();
    // data-sup 不落 c14-file-mention（产品不作条件——切片 #ta 隐藏与实时输入互斥，头注申报）。
    expect(
      await page.locator('#canvas').getAttribute('data-sup'),
      'c14-file-mention 不作产品条件：data-sup 不落 c14（转录非空窗应为空属性）',
    ).toBeNull();

    // 键盘链（逻辑层既有）：↓ 选中首行 → Enter 走 selectFile 回填路径 → 菜单撤、路径进输入框。
    await ta.press('ArrowDown');
    await expect(items.nth(0), '↓ 后首行带 .sel').toHaveClass(/sel/);
    await ta.press('Enter');
    await expect(ta, 'Tab/Enter 插入路径（useFileMentions selectFile 同链——命中文件按目录序首枚）').toHaveValue(
      new RegExp(`对比 w1e3-mention-${mentionStamp}-(alpha|beta)\\.md `),
    );
    await expect(menu, '选择后菜单撤').toHaveCount(0, { timeout: 15_000 });
    expect(errors, '页面不应有未捕获异常').toEqual([]);
  } finally {
    // 夹具目录跑后为空（三查②）：两枚真实文件用完即删。
    for (const name of [mentionA, mentionB]) {
      try {
        fs.unlinkSync(path.join(fixture.fullPath, name));
      } catch {
        cleanupFailures.push(`mention 文件删除失败：${name}`);
      }
    }
  }
});

test('C29 输入历史（W1-e 小批③）：真实发送两条 → 空输入 ↑ → 徽标（历史 2/2）+ 弹层可见（真实条目）→ ↓ 恢复草稿 → 再 ↑↑ 走到旧条点选回填', async ({ page }) => {
  test.setTimeout(180_000); // 等两次真实回合收束（供应商节奏）——C09/C12 同款只放宽墙钟不改断言
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '输入历史接线');
  const historyA = `${RUN} 历史甲（第一条真实发送）`;
  const historyB = `${RUN} 历史乙（第二条真实发送）`;

  // 第一条：起真实回合（REPLY_ONLY）并等收束——第二条才有「正常发送」窗（忙碌窗的第二次发送
  // 走排队，输入历史照样记，但排队卡会出现；用收束窗保证断言面干净）。
  await openSessionPane(page, sessionId);
  turnStarted(sessionId);
  let ta = page.locator('#pane-chat #ta');
  await ta.fill(`${historyA}${REPLY_ONLY}`);
  await page.locator('#pane-chat #sendBtn').click();
  await expect(page.locator('#pane-chat #transcript .msg-user').first()).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 90; i++) {
    const running = await runningSessionIds(page.request);
    if (!running.has(sessionId)) break;
    await page.waitForTimeout(2_000);
  }
  expect((await runningSessionIds(page.request)).has(sessionId), '第一条回合已收束').toBe(false);

  // 第二条：正常发送（回合已停——recordSentMessage 记入本会话历史）。回显行即真值，回合由收尾停。
  ta = page.locator('#pane-chat #ta');
  await ta.fill(historyB);
  await page.locator('#pane-chat #sendBtn').click();
  await expect(page.locator('#pane-chat #transcript .msg-user').nth(1)).toContainText(historyB, { timeout: 15_000 });
  for (let i = 0; i < 90; i++) {
    const running = await runningSessionIds(page.request);
    if (!running.has(sessionId)) break;
    await page.waitForTimeout(2_000);
  }

  // 清空输入 → ↑ → 徽标 + 弹层可见（真实条目、显示位 = 最新一条 2/2）。
  await ta.fill('');
  await ta.press('ArrowUp');
  const badge = page.locator('#pane-chat #c14HistBox');
  await expect(badge, '回溯徽标可见（.c14-hist-box——可见性级）').toBeVisible({ timeout: 15_000 });
  await expect(badge.locator('#c14HistVal')).toHaveText(historyB);
  await expect(badge.locator('#c14HistBadge')).toHaveText('历史 2/2');
  const menu = page.locator('#pane-chat #c14HistoryMenu');
  await expect(menu, '历史弹层可见（bare 实例——c06 推理行在场仍可见，免 [data-sup] .sup 基线隐藏）').toBeVisible();
  await expect(menu, '产品实例 bare 形态（.sup token 摘除、其余逐字）').toHaveClass(/menu up open c14-menu sup-c14-history/);
  const items = menu.locator('button.mi');
  await expect(items, '两条真实历史（追加序；甲条原文带 REPLY_ONLY 约束——recordSentMessage 记发送原文）').toHaveCount(2);
  await expect(items.nth(0)).toHaveAttribute('data-hist-text', `${historyA}${REPLY_ONLY}`);
  await expect(items.nth(1)).toHaveAttribute('data-hist-text', historyB);
  await expect(items.nth(1), '当前回溯位 B 带选中').toHaveClass(/sel/);

  // ↓ 过最新位 → 草稿（空）恢复 → 徽标/弹层撤。
  await ta.press('ArrowDown');
  await expect(ta, '↓ 过最新位恢复草稿（useInputHistory 同语义）').toHaveValue('');
  await expect(badge, '草稿恢复后徽标撤').toHaveCount(0, { timeout: 15_000 });
  await expect(menu, '弹层同步撤').toHaveCount(0);

  // 再 ↑↑（B 位 → A 位）→ 点选 B 条目 → 点击回填（Q22 批准形态）→ 输入 = B、显示位收起。
  await ta.press('ArrowUp');
  await expect(badge, '再 ↑ 重新唤出').toBeVisible({ timeout: 15_000 });
  await ta.press('ArrowUp');
  await expect(ta, '再 ↑ 走到更早一条 A（历史记发送原文——含 REPLY_ONLY 约束，与菜单 data-hist-text 同口径）').toHaveValue(`${historyA}${REPLY_ONLY}`);
  await menu.locator(`[data-hist-text="${historyB}"]`).click();
  await expect(ta, '点击回填条目 B 原文（经真实输入管线——inputValueRef 同步）').toHaveValue(historyB);
  await expect(badge, '回填后显示位收起').toHaveCount(0, { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

/** C30/C31 的长转录：注入 N 对纯 text 行（真实 CLI 形状——C20/C23 同形状）。 */
const w1e3AppendTextRows = (transcriptPath: string, providerSessionId: string, pairs: number): void => {
  const now = new Date().toISOString();
  const rows: Array<object> = [];
  for (let i = 0; i < pairs; i++) {
    rows.push(
      {
        type: 'user', uuid: `w1e3-load-${i}-u`, timestamp: now, parentUuid: null,
        message: { role: 'user', content: [{ type: 'text', text: `${RUN} 载入行 ${i}——用户半句，用于把转录撑过分页窗` }] },
      },
      {
        type: 'assistant', uuid: `w1e3-load-${i}-a`, timestamp: now, parentUuid: `w1e3-load-${i}-u`,
        message: { role: 'assistant', model: 'claude-sonnet-4-5', content: [{ type: 'text', text: `载入行 ${i} 回复半句。` }] },
      },
    );
  }
  w1eAppendRows(transcriptPath, providerSessionId, rows);
};

test('C30 滚动到底浮钮（W1-e 小批③）：长转录上翻 → 浮钮可见（data-sup=c16-scroll-bottom）→ 点击回底 → 浮钮撤、data-sup 摘除', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '滚动浮钮接线');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  w1e3AppendTextRows(transcriptPath, providerSessionId, 40);

  // 重开 pane（/messages 现读：首屏 20 行、hasMore）→ 上翻到中部（非近顶——避开胶囊窗）。
  await openSessionPane(page, sessionId);
  const scroller = page.locator('#pane-chat #chatScroll');
  await expect(scroller.locator('.msg-user').first()).toBeVisible({ timeout: 15_000 });
  await scroller.evaluate((el) => {
    el.scrollTop = el.scrollHeight / 2;
  });

  // 浮钮可见（.sup c16-scroll-wrap——切片 c16-scroll-bottom 放出；可见性级断言）+ 属性如实。
  const wrap = page.locator('#pane-chat #c16ScrollWrap');
  await expect(wrap, '上翻后浮钮可见').toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c16-scroll-bottom', { timeout: 15_000 });

  // 点击 → 既有 scrollToBottomAndReset 出口 → 贴底（近底）→ 浮钮撤、data-sup 摘除。
  await page.locator('#pane-chat #c16ScrollBtn').click();
  await expect
    .poll(async () => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight), {
      timeout: 15_000,
      message: '点击回底（距底 < 50px 的近底阈值）',
    })
    .toBeLessThan(50);
  await expect(wrap, '回底后浮钮撤').toHaveCount(0, { timeout: 15_000 });
  await expect
    .poll(async () => page.locator('#canvas').getAttribute('data-sup'), { timeout: 15_000 })
    .toBe(null);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('C31 加载全部胶囊（W1-e 小批③）：hasMore 会话滚到顶 → 待触发胶囊可见（data-sup=c16-load-all、浮钮同屏）→ 点击全量拉取 → 完成态（c16-load-all-done）→ 2500ms 自动淡出', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // i18n 语言钉 zh-CN（完成态胶囊文案「全部消息已加载」= chat.json 既有键；隔离环境无语言偏好
  // 缺省 en——写偏好镜像 blob 的 userLanguage 位，getSavedLanguage 同源读取）。
  await page.addInitScript(() => {
    window.localStorage.setItem('user-preferences', JSON.stringify({ userLanguage: 'zh-CN' }));
  });
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '加载全部接线');
  await w1eSeedTurn(page, sessionId, 'seed');
  const { transcriptPath, providerSessionId } = await w1eTranscriptPath(page, sessionId);
  w1e3AppendTextRows(transcriptPath, providerSessionId, 60);

  await openSessionPane(page, sessionId);
  const scroller = page.locator('#pane-chat #chatScroll');
  await expect(scroller.locator('.msg-user').first()).toBeVisible({ timeout: 15_000 });

  // 滚到顶 → 「加载全部」胶囊可见（真实 total = 服务端 /messages total；浮钮同屏——切片
  // c16-load-all 两枚都放，states.ts「同屏共存」注释）+ 属性如实。
  await scroller.evaluate((el) => {
    el.scrollTop = 0;
  });
  const pill = page.locator('#pane-chat #c16LoadAllBtn');
  await expect(pill, '待触发胶囊可见').toBeVisible({ timeout: 15_000 });
  await expect(pill).toContainText(/加载全部消息 \(\d+\)/);
  await expect(page.locator('#pane-chat #c16ScrollBtn'), '浮钮同屏（c16-load-all 切片两枚都放）').toBeVisible();
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c16-load-all', { timeout: 15_000 });

  // 点击 → 既有 loadAllMessages 出口（limit=null）→ 全量落转录（> 首屏页宽）→ 完成态胶囊可见 +
  // 属性翻 c16-load-all-done。
  await pill.click();
  await expect(page.locator('#pane-chat #c16LoadDoneBtn'), '完成态胶囊可见').toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#pane-chat #c16LoadDoneBtn')).toContainText('全部消息已加载');
  await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c16-load-all-done', { timeout: 15_000 });
  const userRows = scroller.locator('.msg-user');
  expect(await userRows.count(), '全量行落转录（分页窗打开——60 对注入 + 种子回合 > 首屏 20）').toBeGreaterThan(20);

  // 2500ms 自动淡出（hook 内既有定时器——「完成态自动淡出归产品承接」）→ 胶囊撤；用户仍在
  // 上翻位（load-all 恢复了滚动位置）→ c16-scroll-bottom 合法接管（浮钮重回——优先链 done >
  // load-all > scroll-bottom 的同窗顺序）。
  await expect(page.locator('#pane-chat #c16LoadDoneBtn'), '完成态胶囊 2500ms 自动淡出').toHaveCount(0, {
    timeout: 15_000,
  });
  await expect
    .poll(async () => page.locator('#canvas').getAttribute('data-sup'), { timeout: 15_000 })
    .toBe('c16-scroll-bottom');
  await expect(page.locator('#pane-chat #c16ScrollWrap'), '浮钮重回（上翻位未变）').toBeVisible();
  expect(userRows, '淡出不拆转录（数据仍全量在窗）').not.toHaveCount(0);
  // 回底收尾：浮钮点击 → 贴底 → 撤、data-sup 摘除（C30 同款链的复用收尾）。
  await page.locator('#pane-chat #c16ScrollBtn').click();
  await expect
    .poll(async () => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight), {
      timeout: 15_000,
    })
    .toBeLessThan(50);
  await expect(page.locator('#pane-chat #c16ScrollWrap')).toHaveCount(0, { timeout: 15_000 });
  await expect
    .poll(async () => page.locator('#canvas').getAttribute('data-sup'), { timeout: 15_000 })
    .toBe(null);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
