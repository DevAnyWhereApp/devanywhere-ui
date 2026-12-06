/// <reference types="node" />
// tests/reachability/settings-overlays.spec.ts —— 第 7 期任务 5（= §7.5 任务 7.4）：
// 设置 → 安全 → 需要登录 + 登录屏 + C21 首账户初始化的真实后端可达性测试（隔离实例 3015）。
//
// 自建自清原则（补充说明 §1.5）：
// - 开跑前通过 DEVANYWHERE_HOME/auth.db 对 users 与 app_config(auth_required) 拍快照；
// - 流程跑完（或任何步骤异常退出）在 finally 还原快照，保证隔离后端始终回到跑前原状，
//   既不残留测试账户、也不把 auth_required 留在开启态，可任意次幂等重跑。
import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';
import { expect, test, type Page } from '@playwright/test';

type UserSnapshotRow = {
  id: number;
  username: string;
  password_hash: string;
  is_active: number;
  is_system: number;
};

type AuthDbSnapshot = {
  dbPath: string;
  users: UserSnapshotRow[];
  authRequiredValue: string | null;
};

const readAuthDbSnapshot = (): AuthDbSnapshot | null => {
  const home = process.env.DEVANYWHERE_HOME;
  if (!home) return null;
  const dbPath = path.join(home, 'auth.db');
  if (!fs.existsSync(dbPath)) return null;
  const db = new Database(dbPath, { readonly: true });
  try {
    const users = db
      .prepare('SELECT id, username, password_hash, is_active, is_system FROM users')
      .all() as UserSnapshotRow[];
    const cfg = db
      .prepare("SELECT value FROM app_config WHERE key = 'auth_required'")
      .get() as { value: string } | undefined;
    return {
      dbPath,
      users,
      authRequiredValue: cfg ? cfg.value : null,
    };
  } finally {
    db.close();
  }
};

const restoreAuthDbSnapshot = (snap: AuthDbSnapshot | null): void => {
  if (!snap || !fs.existsSync(snap.dbPath)) return;
  // busy timeout 15s（B0 集成侧清障）：链 13c 实测首启负载下服务端写窗口锁库，还原连接的
  // better-sqlite3 默认 5s 不够，UPDATE 撞 SqliteError 后整个事务 ROLLBACK，泄漏当轮创建的
  // 测试用户并把 auth_required 留在 true，毒化后续轮次。
  const db = new Database(snap.dbPath, { timeout: 15_000 });
  try {
    db.exec('BEGIN');
    const keepIds = new Set(snap.users.map((u) => u.id));
    const currentRows = db.prepare('SELECT id FROM users').all() as Array<{ id: number }>;
    for (const row of currentRows) {
      if (!keepIds.has(row.id)) {
        db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
      }
    }
    const updateStmt = db.prepare(
      'UPDATE users SET username = ?, password_hash = ?, is_active = ?, is_system = ? WHERE id = ?',
    );
    const insertStmt = db.prepare(
      'INSERT INTO users (id, username, password_hash, is_active, is_system) VALUES (?, ?, ?, ?, ?)',
    );
    const currentIdSet = new Set(currentRows.map((r) => r.id));
    for (const u of snap.users) {
      if (currentIdSet.has(u.id)) {
        updateStmt.run(u.username, u.password_hash, u.is_active, u.is_system, u.id);
      } else {
        insertStmt.run(u.id, u.username, u.password_hash, u.is_active, u.is_system);
      }
    }
    if (snap.authRequiredValue === null) {
      db.prepare("DELETE FROM app_config WHERE key = 'auth_required'").run();
    } else {
      db.prepare(
        "INSERT INTO app_config (key, value) VALUES ('auth_required', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run(snap.authRequiredValue);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.close();
  }
};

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
  // 多轮真实页面重载 + bcrypt 哈希/校验，放宽单测超时避免 30s 临界截断
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  const snapshot = readAuthDbSnapshot();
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
    await expect(authSwitch).toHaveAttribute('aria-checked', 'true');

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
    // 自清：无论通过与否，把 auth.db 还原回测试前快照（系统用户 + auth_required 原值）
    restoreAuthDbSnapshot(snapshot);
  }
});
