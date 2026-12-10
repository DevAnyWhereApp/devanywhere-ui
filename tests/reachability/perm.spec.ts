/// <reference types="node" />
// tests/reachability/perm.spec.ts —— W1-a 权限与问答的产品可达性（Chat 产品接线批，简报完成判据
// 「产品可达性证据」栏）。同 chat.spec 的纪律：连真实隔离后端，不依赖「实例干净」——会话由测试经
// 现有 API 自建。数据纪律同 chat.spec（2026-12-10 reachability 卫生批）：会话挂在本 spec 自己的空
// 夹具项目上；用例一结束就停掉它发的回合；收尾按出生账本对账（停写 → 删 → 扫描回查）。
// 两例的产品链路（全部走产品组件与逻辑层既有状态，无固定装置）：
//   R-PERM-1 权限卡：真实会话出现待批权限（claude runtime 的 permission_request 帧）→
//            #permPending 权限卡在 comp-top 可见 → 点 Allow once（chat.permission-response 应答）
//            → 卡撤、回合继续（助手行出现）。
//   R-PERM-2 问答面板：模型经 AskUserQuestion 工具提问 → .sup-qpanel-question 面板可见 →
//            点选项 + 提交 → 面板撤、回合继续。
// MCP elicitation（R-PERM-3 同款）不在本 spec：隔离实例无 MCP 服务器配置，真实触发链不可产生
// （BLOCKED，简报口径）——「面板渲染成立条件」的组件级替代用例在 src/m3x/tests/chatRealSession.test.tsx ⑧。
import { expect, test, type Page } from '@playwright/test';
import {
  createFixtureProject,
  createTrackedSession,
  retireSpec,
  stopTurns,
  THEN_STOP,
  type FixtureProject,
} from './support/fixtures';

// 真实回合要等模型决策 + 工具链（权限提示在回合中段才出现），墙钟预算放宽到 300s——只放宽墙钟，
// 断言一字不动（chat.spec 的先例同款）。
test.setTimeout(300_000);

const SPEC = 'perm.spec.ts';

// 本 spec 的夹具项目（beforeAll 建；真实回合的 cwd 就是它——一个空目录）。
let fixture: FixtureProject;

// 这一轮发过回合、需要在用例收尾停掉的会话（app 会话 id）。
const liveTurns: string[] = [];
const turnStarted = (sessionId: string): void => {
  if (!liveTurns.includes(sessionId)) liveTurns.push(sessionId);
};

test.beforeAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(60_000);
  fixture = await createFixtureProject(request, 'perm', SPEC);
});

// 冷服务器首编译可超 goto 的默认预算（chat.spec 同款：重试 + 放宽单次预算）。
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

const RUN = `reach-perm-${Date.now()}`;

// 收尾失败先记账、afterAll 统一判红——用例中途失败时 afterEach 的失败不盖掉用例本来的结论。
const cleanupFailures: string[] = [];

// 用例级收尾：这一轮发过回合的会话立刻停掉，不等 afterAll（理由同 chat.spec）。权限卡 / 问答面板
// 用例断言完「回合继续」就结束，回合本身还要再跑一阵——不停掉它就会在后面的 spec 里继续占供应商
// 配额与 CPU，并把已删的转录写回来。
test.afterEach(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(180_000);
  if (liveTurns.length === 0) return;
  cleanupFailures.push(...(await stopTurns(request, liveTurns, SPEC)));
  liveTurns.length = 0;
});

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(240_000);
  await retireSpec(request, SPEC);
  expect(cleanupFailures, `收尾清理未彻底：\n${cleanupFailures.join('\n')}`).toEqual([]);
});

const messagesTotal = async (
  request: import('@playwright/test').APIRequestContext,
  sessionId: string,
): Promise<number | null> => {
  const res = await request.get(`/api/providers/sessions/${sessionId}/messages`);
  if (!res.ok()) return null;
  const { data } = (await res.json()) as { data?: { total?: number } };
  return typeof data?.total === 'number' ? data.total : null;
};

/** 自建会话并记账（挂在本 spec 的夹具项目上）。 */
const createSession = async (page: Page, label: string): Promise<string> =>
  createTrackedSession(page.request, fixture.fullPath, `${RUN} ${label}`, SPEC);

/** 深链打开真实会话并发出一条消息（C01 的同款产品链路：#ta 输入 → #sendBtn）。 */
const openSessionAndSend = async (page: Page, sessionId: string, message: string): Promise<void> => {
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  const ta = page.locator('#pane-chat #ta');
  await expect(ta).toBeVisible({ timeout: 15_000 });
  await ta.fill(message);
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);
  await expect(page.locator('#pane-chat #transcript .msg-user').last()).toContainText(message.slice(0, 20), {
    timeout: 15_000,
  });
};

/**
 * 产品 composer 的权限模式切换（键盘①的真路径）：#ta 聚焦时 Tab preventDefault、按
 * default → acceptEdits → plan → bypassPermissions 循环（useChatComposerState 的
 * handleKeyDown，改的是发送负载真实携带的 permissionMode）。PermMenu 的 mi 点击是
 * DOM 直写的演示契约、不经 hook，不能用它切。循环读到 target 文案为止，上限 5 步。
 */
const selectPermissionMode = async (page: Page, target: string): Promise<void> => {
  const chip = page.locator('#pane-chat #permChipTxt');
  const ta = page.locator('#pane-chat #ta');
  for (let i = 0; i < 5; i += 1) {
    const current = (await chip.textContent())?.trim();
    if (current === target) return;
    await ta.press('Tab');
  }
  throw new Error(`权限模式切不到 ${target}：#permChipTxt 仍为 ${await chip.textContent()}`);
};

test('R-PERM-1 权限卡可达：真实会话出现待批权限 → #permPending 可见 → Allow once → 卡撤、回合继续', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '权限卡');
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  const ta = page.locator('#pane-chat #ta');
  await expect(ta).toBeVisible({ timeout: 15_000 });

  // 评审跟进（lane5-report-w1a「评审跟进」节）：发送前把权限模式切到 acceptEdits——产品
  // composer 的 Tab 循环真路径（接 useChatComposerState，chat.send 负载携带
  // permissionMode='acceptEdits' 经 WS runtimeOptions 进 claude runtime）。P-1（裁定
  // 「12-10 控制者拍板」第 1 条）后 runtime 对四态显式下发 permissionMode 并注入
  // --settings 旗标设置层，acceptEdits 就是 CLI 实际执行的模式，不再被宿主 settings 的
  // defaultMode=bypassPermissions 顶掉（探针矩阵见 lane-perm-report-p1.md）。判别命令用
  // curl：P-1 探针实测 CLI 2.1.337 的 acceptEdits 会自动放行安全只读命令（git status——
  // permissionDecision reasonType=subcommandResults accept、canUseTool 不回调，权限卡对它
  // 结构性无法发声），网络命令才进 canUseTool（SDK 探针 S5 同命令实测回调 1 次）。
  // 目标 = http://127.0.0.1:9（闭合端口，瞬断 Exit 7）：评审 P1 指出 example.com 会让
  // R-PERM-1 每次运行真实外发一次 HTTPS——补充探针（2026-12-10-p1-followup-gates/
  // sdk-probe-P1-LH-curl.log）实测 127.0.0.1:9 同样触发 canUseTool（回调 1 次、零外发），
  // 故用例换成闭合端口；断言链零变化（不引用响应内容）。
  await selectPermissionMode(page, 'acceptEdits');
  await ta.fill(
    `${RUN} 请务必实际调用 Bash 工具执行命令 curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:9（不要解释、不要凭记忆编造输出——必须真实发起 Bash 工具调用），然后把工具返回的真实输出原样贴给我。${THEN_STOP}`,
  );
  await page.locator('#pane-chat #sendBtn').click();
  turnStarted(sessionId);
  await expect(page.locator('#pane-chat #transcript .msg-user').last()).toContainText(`${RUN} 请务必实际调用`, {
    timeout: 15_000,
  });

  // 待批权限出现：acceptEdits 下 curl（非自动放行命令）触发 permission_request 帧 → 权限卡在
  // comp-top。R-PERM-1 的条件跳过（环境旁路）已随 P-1 解封删除——权限模式现在由 runtime 保证。
  const card = page.locator('#pane-chat #compTop #permPending');
  // 模型决策 + 工具链在回合中段才发声，先按 240s 兜 wait 等卡挂上（原旁路轮询的墙钟口径），
  // 随后的断言逐字保留。
  await page.waitForSelector('#pane-chat #compTop #permPending', { state: 'visible', timeout: 240_000 });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.locator('.perm-t')).toContainText('Bash');
  await expect(card.getByRole('button', { name: 'Allow once' })).toBeVisible();

  // 批准（Allow once）→ 既有 chat.permission-response 应答 → 卡撤、回合继续。
  const totalBefore = await messagesTotal(page.request, sessionId);
  await card.getByRole('button', { name: 'Allow once' }).click();
  await expect(card).toBeHidden({ timeout: 30_000 });
  // 会话继续：批准后模型拿到工具结果并给出最终回复（/messages 数据通道计数增长。转录按
  // groupTurns 把整回合合并成一行 .msg-ai——行数不随 continuation 增长，W1-a 续跑更正）。
  await expect
    .poll(async () => messagesTotal(page.request, sessionId), { timeout: 240_000 })
    .toBeGreaterThan(totalBefore ?? 0);
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});

test('R-PERM-2 问答面板可达：AskUserQuestion 待答 → .sup-qpanel-question 可见 → 选项提交 → 面板撤、回合继续', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoWarm(page, '/m3x.html');
  await page.waitForSelector('#canvas');

  const sessionId = await createSession(page, '问答面板');
  await openSessionAndSend(
    page,
    sessionId,
    `${RUN} 请务必使用 AskUserQuestion 工具问我一个问题：「继续用哪种语言回复？」，选项给「中文」和「英文」，等我回答后再继续。不要直接回答。${THEN_STOP}`,
  );

  // 问答面板出现：先等 data-sup=c10-question（状态链的根——expect.poll 失败时直接报实际值，
  // W1-a 续跑曾据此定位 c24-transcript 遮蔽），再等面板放出、composer 隐藏。
  await expect
    .poll(() => page.evaluate(() => document.getElementById('canvas')?.getAttribute('data-sup') ?? null), {
      timeout: 240_000,
    })
    .toBe('c10-question');
  const panel = page.locator('#pane-chat .sup-qpanel-question');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#pane-chat .composer')).toBeHidden();

  // 回答：点一个选项（qp-opt）→ 提交（qp-foot 的 btn-filled）→ 面板撤、回合继续。
  // 「回合继续」走 /messages 数据通道计数（转录按 groupTurns 合并整回合为一行 .msg-ai，
  // continuation 落回同一行——行数判定在结构上恒假，W1-a 续跑更正）。
  const totalBefore = await messagesTotal(page.request, sessionId);
  await panel.locator('.qp-opt').first().click();
  await panel.getByRole('button', { name: '提交' }).click();
  await expect(panel).toBeHidden({ timeout: 30_000 });
  await expect
    .poll(async () => messagesTotal(page.request, sessionId), { timeout: 240_000 })
    .toBeGreaterThan(totalBefore ?? 0);
  // data-sup 回到摘除（c10 条件消失——面板唯一成立条件就是这条待答）。
  await expect(page.locator('#canvas')).not.toHaveAttribute('data-sup', /c10/, { timeout: 15_000 });
  expect(errors, '页面不应有未捕获异常').toEqual([]);
});
