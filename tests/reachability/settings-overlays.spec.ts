/// <reference types="node" />
// tests/reachability/settings-overlays.spec.ts —— 第 7 期任务 5（= §7.5 任务 7.4）：
// 设置 → 安全 → 需要登录 + 登录屏 + C21 首账户初始化的真实后端可达性测试（隔离实例 3015）。
//
// 自建自清原则（补充说明 §1.5）：
// - 开跑前通过 DEVANYWHERE_HOME/auth.db 对 users 与 app_config(auth_required) 拍快照，并先落盘（写在前）；
// - 流程跑完（或任何步骤异常退出）在 finally 还原快照，保证隔离后端始终回到跑前原状，
//   既不残留测试账户、也不把 auth_required 留在开启态，可任意次幂等重跑；
// - 还原是一个绕过服务端、直写 auth.db 的事务：怎么拿写锁、撞锁怎么办、还原不了如何让下一轮自愈，
//   都在 support/auth-db.ts（2026-12-10 reachability 卫生批：对照实验 E1 实测原写法撞
//   `database is locked` 后把系统用户行留在了被认领后的形态）。
import { expect, test, type Page } from '@playwright/test';
import {
  authDbPath,
  clearAuthDbSnapshotStash,
  readAuthDbSnapshot,
  restoreAuthDbSnapshot,
  stashAuthDbSnapshot,
} from './support/auth-db';

type AuthStatus = {
  authRequired?: boolean;
  needsSetup?: boolean;
  isAuthenticated?: boolean;
};

const fetchAuthStatus = async (page: Page): Promise<AuthStatus> =>
  page.evaluate(async () => {
    const res = await fetch('/api/auth/status');
    if (!res.ok) throw new Error(`GET /api/auth/status → ${res.status}`);
    return res.json() as Promise<AuthStatus>;
  });

test('N06 需要登录流程可达：开「需要登录」→ C21 首账户初始化 → 登录屏与失败反馈 → 登录进工作区 → 关回免登录恢复', async ({ page }) => {
  // 多轮真实页面重载 + bcrypt 哈希/校验，放宽单测超时避免 30s 临界截断。60s → 120s（2026-12-10
  // reachability 卫生批）：W1-d 全量跑整机负载高时本用例走到 50.8s（60s 的 85%），与其它 spec 对齐
  // 留出余量——只放宽墙钟，断言不动。
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 跑前快照：读出来先落盘（写在前）——收尾还原不了、或进程被硬杀，下一轮套件起跑时的卫生按它还原。
  // 落不了盘就抛，不动实例。
  const authDb = authDbPath();
  const snapshot = authDb ? readAuthDbSnapshot(authDb) : null;
  if (snapshot) stashAuthDbSnapshot(snapshot);
  // 隔离实例 auth.db 的预期状态：只有系统用户、auth_required 不为 true。快照非空但与预期不符 =
  // 上一轮失败的残留（链 14 实测：restore 撞锁泄漏的 m3x_reach_* 用户令 needsSetup=false，走
  // 到下面的兜底分支静默 skip、伪装成绿）——硬失败让残留发声，先清残留再跑（GATE-RECORD 链 14）。
  if (snapshot) {
    const stray = snapshot.users.filter((u) => !u.is_system);
    const authOn = snapshot.authRequiredValue === 'true';
    expect(
      stray.length === 0 && !authOn,
      `隔离实例 auth.db 有残留：非系统用户 [${stray.map((u) => u.username).join(', ')}]，auth_required=${snapshot.authRequiredValue ?? 'null'}。先清残留（手工删用户 + 关 auth_required）再跑本用例`,
    ).toBe(true);
  }
  const suffix = Date.now().toString(36).slice(-5);
  const testUser = `m3x_reach_${suffix}`;
  const testPass = 'ReachPass123!';

  await page.goto('/m3x.html');
  const initialStatus = await fetchAuthStatus(page);

  test.skip(
    initialStatus.authRequired === true && initialStatus.needsSetup === false,
    '隔离实例已开启登录保护且存在外部真实账户，测试无法得知其密码；请先恢复隔离实例免登录状态后再跑',
  );

  try {
    // 1) 免登录进入工作区
    await page.waitForSelector('#canvas');
    await expect(page.locator('#cvFab')).toBeVisible();
    await expect(page.locator('#scrLogin')).toHaveCount(0);

    // 2) 设置 → 安全 → 开启「需要登录」（先等 GET /api/settings/security 回来，避免 authRequired=null 时点击无效）
    const initialSecurityResp = page.waitForResponse(
      (res) => res.url().includes('/api/settings/security') && res.request().method() === 'GET',
    );
    await page.locator('#l2 .gearBtn').click();
    await expect(page.locator('#dlgSettingsLayer')).toHaveClass(/open/);
    await initialSecurityResp;
    await page.locator('#setNav .ni[data-sec="security"]').click();

    const authSwitch = page.locator('#authSwitch');
    await expect(authSwitch).toBeVisible();
    await expect(authSwitch).toHaveAttribute('aria-checked', 'false');

    const enableResp = page.waitForResponse(
      (res) => res.url().includes('/api/settings/security') && res.request().method() === 'PUT',
    );
    await authSwitch.click();
    const enableRes = await enableResp;
    expect(enableRes.ok()).toBe(true);
    // P2-2（9b-乙裁定落地 2026-12-11）：开启成功后产品整页重载（旧壳 SecuritySettingsTab 同款
    // ——让 AuthGate 重探测 needsSetup，避免持旧 user 的 401 死路）。重载会立刻拆掉设置对话框
    // （2026-12-12 窗口实测：原 aria-checked 断言在重载竞态下 element not found），开启态的
    // 组件级断言归 settingsDialog.test（「开启 reload 恰一次」）；本用例改为等开启在服务端
    // 生效（authRequired=true），自动重载被下一步既有的显式 reload 覆盖，流程其余不变。
    // poll 回调吞掉重载拆毁执行上下文的 evaluate 异常（expect.poll 对回调抛错不重试，直接判负
    // ——2026-12-12 复跑实测），异常期返回 undefined 继续轮询，重载完成后取到 true 收敛。
    await expect.poll(async () => {
      try {
        return (await fetchAuthStatus(page)).authRequired;
      } catch {
        return undefined;
      }
    }, { timeout: 15_000 }).toBe(true);

    // 3) 清掉本地 token 并重载，触发鉴权门
    await page.evaluate(() => localStorage.removeItem('auth-token'));
    await page.reload();

    const afterEnableStatus = await fetchAuthStatus(page);
    expect(afterEnableStatus.authRequired).toBe(true);

    if (afterEnableStatus.needsSetup) {
      // 3a) 无真实账户：走 C21 首账户初始化（#canvas[data-sup="c21-setup"] + .login-card.sup）
      await expect(page.locator('#canvas')).toHaveAttribute('data-sup', 'c21-setup');
      await expect(page.locator('#scrLogin')).toHaveClass(/open/);
      await expect(page.locator('#scrLogin .login-card.sup')).toBeVisible();
      await expect(page.locator('#scrLogin .login-steps')).toContainText('创建账户');

      // 裁定④：真实鉴权门不可 Esc 退出
      await page.keyboard.press('Escape');
      await expect(page.locator('#scrLogin')).toHaveClass(/open/);

      // 填写并提交 C21 初始化，进入工作区
      await page.locator('#setupUser').fill(testUser);
      await page.locator('#setupPass').fill(testPass);
      await page.locator('#setupPass2').fill(testPass);
      await page.locator('#setupGo').click();

      await expect(page.locator('#scrLogin')).toHaveCount(0);
      await expect(page.locator('#cvFab')).toBeVisible();
      await expect(page.locator('#canvas')).not.toHaveAttribute('data-sup', 'c21-setup');

      // 清掉刚创建的会话 token 并重载，验证现在进入常规登录屏
      await page.evaluate(() => localStorage.removeItem('auth-token'));
      await page.reload();
    } else {
      // 实例已有既有真实账户且由环境变量提供凭证的兜底分支
      test.skip(
        !process.env.REACH_TEST_USER || !process.env.REACH_TEST_PASS,
        '隔离实例已有非测试真实账户且未提供 REACH_TEST_USER / REACH_TEST_PASS，跳过登录验证',
      );
    }

    const loginUser = afterEnableStatus.needsSetup ? testUser : process.env.REACH_TEST_USER!;
    const loginPass = afterEnableStatus.needsSetup ? testPass : process.env.REACH_TEST_PASS!;

    // 4) 登录屏：DOM + Esc 不退出 + 密码显隐 + 错误密码 snackbar + 正确登录进工作区
    await expect(page.locator('#scrLogin')).toHaveClass(/open/);
    await expect(page.locator('#scrLogin .login-card:not(.sup)')).toBeVisible();
    await expect(page.locator('#canvas')).not.toHaveAttribute('data-sup', 'c21-setup');

    // Esc ⑧ 不可解除鉴权门
    await page.keyboard.press('Escape');
    await expect(page.locator('#scrLogin')).toHaveClass(/open/);

    // 眼睛切换密码显隐
    const passInput = page.locator('#loginPass');
    const eyeBtn = page.locator('#scrLogin .field .icon-btn.trail');
    await expect(passInput).toHaveAttribute('type', 'password');
    await eyeBtn.click();
    await expect(passInput).toHaveAttribute('type', 'text');
    await eyeBtn.click();
    await expect(passInput).toHaveAttribute('type', 'password');

    // 错误密码 → showSnackbar 可见且不被 #scrLogin 遮挡（点击「知道了」可关闭）
    await page.locator('#loginUser').fill(loginUser);
    await passInput.fill('WrongPassword999');
    await page.locator('#loginGo').click();
    const snackbar = page.locator('#snackbar');
    await expect(snackbar).toHaveClass(/show/);
    await expect(snackbar).toBeVisible();
    await page.locator('#snackClose').click();
    await expect(snackbar).not.toHaveClass(/show/);

    // 正确凭证登录 → 工作区可达
    await passInput.fill(loginPass);
    await page.locator('#loginGo').click();
    await expect(page.locator('#scrLogin')).toHaveCount(0);
    await expect(page.locator('#cvFab')).toBeVisible();

    // 5) 关回「需要登录」并确认免登录恢复
    const recheckSecurityResp = page.waitForResponse(
      (res) => res.url().includes('/api/settings/security') && res.request().method() === 'GET',
    );
    await page.locator('#l2 .gearBtn').click();
    await expect(page.locator('#dlgSettingsLayer')).toHaveClass(/open/);
    await recheckSecurityResp;
    await page.locator('#setNav .ni[data-sec="security"]').click();
    await expect(authSwitch).toHaveAttribute('aria-checked', 'true');

    const disableResp = page.waitForResponse(
      (res) => res.url().includes('/api/settings/security') && res.request().method() === 'PUT',
    );
    await authSwitch.click();
    const disableRes = await disableResp;
    expect(disableRes.ok()).toBe(true);
    await expect(authSwitch).toHaveAttribute('aria-checked', 'false');

    await page.evaluate(() => localStorage.removeItem('auth-token'));
    await page.reload();
    await expect(page.locator('#scrLogin')).toHaveCount(0);
    await expect(page.locator('#cvFab')).toBeVisible();
    const finalStatus = await fetchAuthStatus(page);
    expect(finalStatus.authRequired).toBe(false);

    expect(errors, '整个鉴权流程不应有未捕获异常').toEqual([]);
  } finally {
    // 自清：无论通过与否，把 auth.db 还原回测试前快照（系统用户 + auth_required 原值）。写回去走
    // BEGIN IMMEDIATE + 回查（support/auth-db.ts）；真还原不了就抛错，盘上的跑前快照留给下一轮套件卫生。
    await restoreAuthDbSnapshot(snapshot, { label: 'N06 收尾' });
    if (snapshot) clearAuthDbSnapshotStash(snapshot.dbPath);
  }
});
