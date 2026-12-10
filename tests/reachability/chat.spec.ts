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
import {
  createFixtureProject,
  createTrackedSession,
  REPLY_ONLY,
  retireSpec,
  stopTurns,
  THEN_STOP,
  type FixtureProject,
} from './support/fixtures';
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
  // 已知产品侧缺陷（2026-12-10 reachability 卫生批取证，归后续批次；断言不放宽）：claude runtime 对
  // 全零的 assistant 用量也置 assistantBudgetSent，回合结束时不再回落到 result 的真实账单——供应商
  // 网关这一路的实时帧 usage 为 0 时（当日隔离实验 11/11，转录落盘却是真值），胶囊停在「—」直到
  // 下次加载会话。败在这里 = 抓到了这个缺陷，不是实例脏、也不是画布慢。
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
  // 8–10s 过）。现在冻结计时器：装上页面时钟（时间照常流动），snackbar 一露头就暂停它——此时能
  // 关掉 snackbar 的只可能是这一下点击，断言反而更严：冻结后按真实时间等 4s，它必须还在场。
  await page.clock.install();
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  // 冷深链指向不存在的会话：引擎维持 L2（回画布，nav.test N2 钉死口径）+ snackbar 一条
  // （.snackbar.show + #snackText 逐字）。
  await gotoWarm(page, `/m3x.html/session/00000000-0000-4000-8000-000000000000`);
  const snack = page.locator('#snackbar.show');
  await expect(snack).toBeVisible({ timeout: 15_000 });
  await page.clock.pauseAt(Date.now() + 200);
  await page.waitForTimeout(4_000); // 真实时间，远超 2600ms 的自动退场窗口
  await expect(snack, '时钟冻结 4s 后 snackbar 仍在场（自动退场没有触发）').toBeVisible();
  await expect(page.locator('#snackText')).toHaveText('找不到这个会话');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '2', { timeout: 15_000 });
  // 「知道了」可立即关（snackbar 三通道之一——feedback.test 的 store 语义在真实页面上的端到端）。
  await page.locator('#snackClose').click();
  await expect(page.locator('#snackbar.show')).toHaveCount(0);
  await page.clock.resume();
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
