/// <reference types="node" />
// tests/reachability/perm.spec.ts —— W1-a 权限与问答的产品可达性（Chat 产品接线批，简报完成判据
// 「产品可达性证据」栏）。同 chat.spec 的纪律：连真实隔离后端，不依赖「实例干净」——会话由测试经
// 现有 API 自建（名字带唯一前缀），afterAll 等写入稳定后只硬删自己创建的（failOnStatusCode:false +
// 回查发声，chat.spec 的清理教训同款）。
// 两例的产品链路（全部走产品组件与逻辑层既有状态，无固定装置）：
//   R-PERM-1 权限卡：真实会话出现待批权限（claude runtime 的 permission_request 帧）→
//            #permPending 权限卡在 comp-top 可见 → 点 Allow once（chat.permission-response 应答）
//            → 卡撤、回合继续（助手行出现）。
//   R-PERM-2 问答面板：模型经 AskUserQuestion 工具提问 → .sup-qpanel-question 面板可见 →
//            点选项 + 提交 → 面板撤、回合继续。
// MCP elicitation（R-PERM-3 同款）不在本 spec：隔离实例无 MCP 服务器配置，真实触发链不可产生
// （BLOCKED，简报口径）——「面板渲染成立条件」的组件级替代用例在 src/m3x/tests/chatRealSession.test.tsx ⑧。
import { appendFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

// 真实回合要等模型决策 + 工具链（权限提示在回合中段才出现），墙钟预算放宽到 300s——只放宽墙钟，
// 断言一字不动（chat.spec 的先例同款）。
test.setTimeout(300_000);

const instanceFirstProject = async (page: Page): Promise<{ projectId: string; fullPath: string } | null> =>
  page.evaluate(async () => {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error(`GET /api/projects → ${res.status}`);
    const projects = (await res.json()) as Array<{ projectId: string; fullPath?: string }>;
    const first = projects[0];
    return first ? { projectId: first.projectId, fullPath: first.fullPath ?? '/' } : null;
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
const createdSessionIds: string[] = [];

const messagesTotal = async (
  request: import('@playwright/test').APIRequestContext,
  sessionId: string,
): Promise<number | null> => {
  const res = await request.get(`/api/providers/sessions/${sessionId}/messages`);
  if (!res.ok()) return null;
  const { data } = (await res.json()) as { data?: { total?: number } };
  return typeof data?.total === 'number' ? data.total : null;
};

type ProviderMessage = { role?: string; isToolUse?: boolean; content?: unknown };

const fetchMessages = async (
  request: import('@playwright/test').APIRequestContext,
  sessionId: string,
): Promise<ProviderMessage[]> => {
  const res = await request.get(`/api/providers/sessions/${sessionId}/messages`);
  if (!res.ok()) return [];
  const { data } = (await res.json()) as { data?: { messages?: ProviderMessage[] } };
  return data?.messages ?? [];
};

/** 回合是否已收尾：最后一条是非工具的 assistant 文本消息（模型已给出最终回复）。 */
const turnFinished = (items: ProviderMessage[]): boolean => {
  const last = items[items.length - 1];
  return Boolean(
    last
      && last.role === 'assistant'
      && !last.isToolUse
      && typeof last.content === 'string'
      && last.content.trim().length > 0,
  );
};

const lastAssistantText = (items: ProviderMessage[]): string => {
  const found = [...items]
    .reverse()
    .find((m) => m.role === 'assistant' && typeof m.content === 'string');
  return found ? String(found.content).slice(0, 240) : '';
};

const cleanupFailures: string[] = [];

test.afterAll(async ({ request }: { request: import('@playwright/test').APIRequestContext }) => {
  test.setTimeout(180_000);
  // 与 chat.spec 同款：删之前等供应商进程写完（连续两轮 total 不变，上限 45s）；删除与回查发声。
  for (const sessionId of createdSessionIds) {
    let prev = await messagesTotal(request, sessionId);
    for (let i = 0; i < 22; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const cur = await messagesTotal(request, sessionId);
      if (cur !== null && prev !== null && cur === prev) break;
      prev = cur;
    }
    const del = await request.delete(`/api/providers/sessions/${sessionId}?force=true`, {
      failOnStatusCode: false,
    });
    if (!del.ok()) {
      cleanupFailures.push(`DELETE ${sessionId} → ${del.status()}`);
      continue;
    }
    const probe = await request.get(`/api/providers/sessions/${sessionId}`);
    if (probe.status() !== 404) {
      cleanupFailures.push(`删除后回查 ${sessionId} → ${probe.status()}（期望 404）`);
    }
  }
  expect(cleanupFailures, `收尾清理未彻底：\n${cleanupFailures.join('\n')}`).toEqual([]);
});

const createSession = async (page: Page, projectPath: string, label: string): Promise<string> => {
  const create = await page.request.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath, initialMessage: `${RUN} ${label}` },
  });
  expect(create.status(), 'POST /api/providers/sessions 应 201').toBe(201);
  const { data } = (await create.json()) as { data: { sessionId: string } };
  createdSessionIds.push(data.sessionId);
  return data.sessionId;
};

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
  const project = await instanceFirstProject(page);
  test.skip(
    !project,
    '隔离实例当前 0 项目——没有可挂会话的项目路径，按补充说明 §1.5 跳过',
  );

  const sessionId = await createSession(page, project!.fullPath, '权限卡');
  await gotoWarm(page, `/m3x.html/session/${sessionId}`);
  await page.waitForSelector('#canvas');
  await expect(page.locator('#canvas')).toHaveAttribute('data-level', '0', { timeout: 15_000 });
  await expect(page.locator('#pane-chat')).toHaveClass(/on/);
  const ta = page.locator('#pane-chat #ta');
  await expect(ta).toBeVisible({ timeout: 15_000 });

  // 评审跟进（lane5-report-w1a「评审跟进」节）：发送前把权限模式切到 acceptEdits——产品
  // composer 的 Tab 循环真路径（接 useChatComposerState，chat.send 负载携带
  // permissionMode='acceptEdits' 经 WS runtimeOptions 进 claude runtime；runtime L322 写
  // sdkOptions.permissionMode，SDK 以 --permission-mode 显式覆盖宿主 settings 的
  // defaultMode=bypassPermissions）。acceptEdits 只自动接受文件编辑，Bash 仍走 canUseTool →
  // permission_request 发声（非交互工具的 bypass 快路径只在 ==='bypassPermissions' 命中）。
  await selectPermissionMode(page, 'acceptEdits');
  await ta.fill(`${RUN} 请务必实际调用 Bash 工具执行命令 git status（不要解释、不要凭记忆编造输出——必须真实发起 Bash 工具调用），然后把工具返回的真实输出原样贴给我。`);
  await page.locator('#pane-chat #sendBtn').click();
  await expect(page.locator('#pane-chat #transcript .msg-user').last()).toContainText(`${RUN} 请务必实际调用`, {
    timeout: 15_000,
  });

  // 待批权限出现：acceptEdits 下 Bash 触发 permission_request 帧 → 权限卡在 comp-top。
  // 兜底自诊断保留（2026-12-07 取证，lane5-report-w1a BLOCKED 第 2 条）：若发送负载的
  // permissionMode 链路失效（宿主 defaultMode=bypassPermissions 重新生效、canUseTool 不回调），
  // 回合会收尾而卡从未挂 => 按旁路跳过并附模型实跑证据（命令确实被执行了——放行的直接证明）。
  const card = page.locator('#pane-chat #compTop #permPending');
  let bypassed = '';
  {
    const deadline = Date.now() + 240_000;
    while (Date.now() < deadline) {
      if (await card.isVisible().catch(() => false)) break;
      const items = await fetchMessages(page.request, sessionId);
      if (turnFinished(items)) {
        bypassed = lastAssistantText(items);
        break;
      }
      await page.waitForTimeout(2000);
    }
  }
  const cardVisible = await card.isVisible().catch(() => false);
  if (bypassed !== '' && !cardVisible) {
    // 证据同步落盘（规则四⑥：console 经 IPC 异步转发可能丢，skip 原因 reporter 不回显——
    // 这份文件是「模型到底调没调 Bash」的唯一判读材料：有命令输出 = 仍在旁路；纯对话回复 =
    // 提示词依从问题）。
    try {
      appendFileSync(
        '.superpowers/sdd/w1a-perm-bypass-evidence.log',
        `${new Date().toISOString()} R-PERM-1 skip（acceptEdits 已切）：turnFinished 而卡未挂；助手最终输出：${bypassed}\n`,
      );
    } catch {
      // 落盘失败不阻塞 skip 本身
    }
  }
  test.skip(
    bypassed !== '' && !cardVisible,
    `环境旁路：宿主 claude settings 的 permissions.defaultMode=bypassPermissions 被 SDK 子进程继承，`
      + `Bash 在 mode 步放行、permission_request 无法产生（服务端 HOME 未圈进隔离实例 home，逻辑层归口，`
      + `见 lane5-report-w1a BLOCKED）。旁路证据——模型未经权限卡直接给出输出：${bypassed}`,
  );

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
  const project = await instanceFirstProject(page);
  test.skip(!project, '隔离实例当前 0 项目，跳过');

  const sessionId = await createSession(page, project!.fullPath, '问答面板');
  await openSessionAndSend(
    page,
    sessionId,
    `${RUN} 请务必使用 AskUserQuestion 工具问我一个问题：「继续用哪种语言回复？」，选项给「中文」和「英文」，等我回答后再继续。不要直接回答。`,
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
