/// <reference types="node" />
// tests/reachability/settings-sup.spec.ts —— 9b-乙（2026-12-11）：设置面五状态产品接线的可达性钉子
// （真实后端隔离实例，3013/5175）。批准出处 = GATE-RECORD p7 任务 9a 行【12-06 预裁】Q1–Q12；
// 裁定 6 = 内层对话框经 DialogLayer 承载进 #canvas。可见性核验一律 toBeVisible（C01 盲区先例）。
//
// S 族（编号终裁 2026-12-12 控制者：设置面 spec 用独立 S 族前缀——chat.spec.ts 转录族保 C01–C27
// 连续（C24–C27 = W1-e 小批②，控制者简报显式分配在先），设置族后续 spec 顺延 S02+；两评审的
// 撞族建议各取其一，裁定理由见 GATE-RECORD「9b-乙行收口」节）。C 编号 19–23 已由 W1-e 小批①
// 使用、24–27 由 W1-e 小批② 使用。
// S01：gear → 设置对话框 →
//   ① 外观分区 QuickSettings 三键真值（C17：旧键 showRawParameters/showThinking/sendByCtrlEnter 的
//      真实读写——切换 → aria-checked 翻转 + 写穿 user-preferences 镜像；收尾恢复原值）；
//   ② agents 三入口各开内层对话框且都在 #canvas 之内（C22-a 登录终端 / C22-b MCP 表单 /
//      C22-c Skills 添加），Esc 先关内层（Q8 取 a）后设置层仍在。
// S02（跟进批 2026-12-12，评审 P2-② 补验）：remote 分区责任面——设备段真值渲染（隔离实例引擎
//   注册本机为设备 → 段随 useRemoteAccess 真值渲染、本机行禁解绑）+ Q10 重启确认链
//   （requestConfirm 开 → 取消 → 不动引擎、设置层保持）+ Q9 徽标 false 面（桌面通知 socket
//   未连 → 徽标不渲染）。
// 数据纪律（tools.spec 同款）：不依赖「实例干净」——本 spec 不建项目/会话；C17 的偏好开关收尾恢复
// 跑前值（隔离实例 auth.db 的 uiPreferences 键），其余动作只开合对话框、零持久副作用。
import { expect, test, type Page } from '@playwright/test';

test.setTimeout(120_000);

const gotoWorkspace = async (page: Page): Promise<void> => {
  for (let i = 0; ; i++) {
    try {
      await page.goto('/m3x.html', { timeout: 60_000 });
      break;
    } catch (e) {
      if (i >= 2) throw e;
      await page.waitForTimeout(3000);
    }
  }
  await page.waitForSelector('#canvas');
};

/** 打开设置对话框（gearBtn → useDialogs 状态开层；项目竞态重试 = N04 同款）。
 *  定位器用 #l2（CanvasTopBar 的可点 gear）：#canvas 里 ZoomTrail 的 L1/L2 尾迹条各有一枚
 *  同名装饰 gear（SSOT 视觉词汇、无 onClick），按 #canvas 全局找会撞 strict mode。 */
const openSettings = async (page: Page): Promise<void> => {
  await expect(async () => {
    await page.locator('#l2 button.gearBtn').click();
    await expect(page.locator('#dlgSettingsLayer .dlg')).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
};

const openSection = async (page: Page, sec: string, pane: string): Promise<void> => {
  await page.locator(`#setNav .ni[data-sec="${sec}"]`).click();
  await expect(page.locator(`#setBody [data-pane="${pane}"]`)).toBeVisible();
};

test('S01 设置面五状态产品接线可达：C17 三键真值读写 + C22 三内层对话框进 #canvas + Esc 先关内层', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await gotoWorkspace(page);

  // —— C17：外观分区 QuickSettings 三键（真实偏好读写） ——
  await openSettings(page);
  await openSection(page, 'appear', 'appear');
  const rawSwitch = page.locator('#setBody [data-pane="appear"] .switch[data-pref="showRawParameters"]');
  await expect(rawSwitch, 'C17 三键段在场（sup-01 c17 段同位）').toBeVisible();
  await expect(page.locator('#setBody [data-pane="appear"] .switch[data-pref="showThinking"]')).toBeVisible();
  await expect(page.locator('#setBody [data-pane="appear"] .switch[data-pref="sendByCtrlEnter"]')).toBeVisible();
  const before = await rawSwitch.getAttribute('aria-checked');
  await rawSwitch.click();
  const after = await rawSwitch.getAttribute('aria-checked');
  expect(after, '切换翻转 aria-checked（真实偏好链）').not.toBe(before);
  expect(
    await page.evaluate(() => {
      const mirror = JSON.parse(localStorage.getItem('user-preferences') ?? '{}') as { uiPreferences?: { showRawParameters?: boolean } };
      return mirror.uiPreferences?.showRawParameters;
    }),
    '写穿 writeUserPreference 同键（镜像持久化）',
  ).toBe(after === 'true');
  // 收尾恢复跑前值（隔离实例偏好不留测试痕迹）
  if (after !== before) await rawSwitch.click();
  await expect(rawSwitch).toHaveAttribute('aria-checked', before ?? 'false');

  // —— C22-a：登录内层对话框（Q5 接真交互终端；Esc 先关内层 = Q8 取 a） ——
  await openSection(page, 'agents', 'agents');
  await page.locator('#setBody [data-subpane="account"] button.btn-tonal', { hasText: '登录' }).click();
  const loginDlg = page.locator('#canvas #dlgProviderLogin');
  await expect(loginDlg, '内层经 DialogLayer 承载进 #canvas（裁定 6）').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(loginDlg, 'Esc 先关内层').toBeHidden();
  await expect(page.locator('#dlgSettingsLayer .dlg'), '设置层保持').toBeVisible();

  // —— C22-b：MCP 表单内层对话框（container prop 承载；表单真实挂载） ——
  await page.locator('#provSub [data-sub="mcp"]').click();
  await page.locator('#setBody [data-subpane="mcp"] button', { hasText: '添加 MCP 服务器' }).click();
  const mcpDlg = page.locator('#canvas #dlgMcpForm');
  await expect(mcpDlg).toBeVisible();
  await expect(mcpDlg.locator('form input').first(), 'McpServerFormModal 表单经 container 挂进 .dlg').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(mcpDlg).toBeHidden();

  // —— C22-c：Skills 添加内层对话框（Q7 取 A：底层段维持，拖入行为入口） ——
  await page.locator('#provSub [data-sub="skills"]').click();
  await page.locator('#setBody [data-subpane="skills"] .set-row').first().click();
  const skillsDlg = page.locator('#canvas #dlgSkills');
  await expect(skillsDlg).toBeVisible();
  await expect(skillsDlg.locator('h2')).toHaveText('添加 Claude 技能');
  await page.keyboard.press('Escape');
  await expect(skillsDlg).toBeHidden();
  await expect(page.locator('#dlgSettingsLayer .dlg')).toBeVisible();

  // data-sup 的五状态登记在产品里是契约性真值（supStateFor 第 11 参），不在此断言——
  // 产品可见性不依赖 data-sup（c15 裁决 / W1-e 行族先例），组件级断言见 settingsDialog.test。

  expect(errors, '零 pageerror（整树未被卸载）').toStrictEqual([]);
});

test('S02 设置面 remote 分区责任面（跟进批 2026-12-12）：设备段真值渲染 + 本机行禁解绑 + Q10 重启确认链开/取消不动引擎 + Q9 徽标断连不显', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await gotoWorkspace(page);
  await openSettings(page);

  // —— C23 设备段：useRemoteAccess 真值（隔离实例引擎注册本机为设备 → 段渲染 ≥1 行；
  //    本机行（isSelf）禁解绑；行内容全部来自真实设备列表，非演示词表）。 ——
  await openSection(page, 'remote', 'remote');
  await expect(page.locator('#setBody [data-pane="remote"] .set-sec', { hasText: '设备' }),
    '设备段随真实设备列表渲染').toBeVisible();
  const devRows = page.locator('#setBody [data-pane="remote"] [data-dev]');
  await expect(devRows.first(), '设备行来自 useRemoteAccess 真值').toBeVisible();
  const selfRow = devRows.filter({ hasText: '本机' });
  if (await selfRow.count() > 0) {
    await expect(selfRow.first().locator('button[title="本机不能在这里解绑"]'),
      '本机行禁解绑（isSelf 语义）').toBeDisabled();
  }

  // —— Q10：重启引擎 → 既有确认原语 requestConfirm（#dlgConfirm）→ 取消 → 不动引擎。 ——
  await page.locator('#setBody [data-pane="remote"] button', { hasText: '重启引擎' }).click();
  const confirmDlg = page.locator('#dlgConfirm .dlg');
  await expect(confirmDlg, '两步确认开（不画新 UI，requestConfirm 原语）').toBeVisible({ timeout: 5_000 });
  await expect(confirmDlg).toContainText('重启引擎');
  await confirmDlg.locator('button', { hasText: '取消' }).click();
  await expect(confirmDlg, '取消即回（resolve(false) 不动引擎）').toBeHidden();
  await expect(page.locator('#dlgSettingsLayer .dlg'), '设置层保持').toBeVisible();

  // —— Q9 false 面：桌面通知 socket 通道未连（隔离实例无桌面宿主）→ 「已连接」徽标不渲染
  //    （NotifPane：desktopConnected && chip；true 面由 settingsDialog.test 组件级钉住）。 ——
  await openSection(page, 'notif', 'notif');
  await expect(page.locator('#setBody [data-pane="notif"] .statuschip[title="useDesktopNotifications connected"]'),
    '通道未连则徽标不渲染（false 面）').toHaveCount(0);

  expect(errors, '零 pageerror').toStrictEqual([]);
});
