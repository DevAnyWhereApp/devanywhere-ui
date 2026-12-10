/// <reference types="node" />
// tests/reachability/settings-sup.spec.ts —— 9b-乙（2026-12-11）：设置面五状态产品接线的可达性钉子
// （真实后端隔离实例，3013/5175）。批准出处 = GATE-RECORD p7 任务 9a 行【12-06 预裁】Q1–Q12；
// 裁定 6 = 内层对话框经 DialogLayer 承载进 #canvas。可见性核验一律 toBeVisible（C01 盲区先例）。
//
// C24（编号连续化：C19–C23 已由 W1-e 小批① 使用，2026-12-11 裁定）：gear → 设置对话框 →
//   ① 外观分区 QuickSettings 三键真值（C17：旧键 showRawParameters/showThinking/sendByCtrlEnter 的
//      真实读写——切换 → aria-checked 翻转 + 写穿 user-preferences 镜像；收尾恢复原值）；
//   ② agents 三入口各开内层对话框且都在 #canvas 之内（C22-a 登录终端 / C22-b MCP 表单 /
//      C22-c Skills 添加），Esc 先关内层（Q8 取 a）后设置层仍在。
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

test('C24 设置面五状态产品接线可达：C17 三键真值读写 + C22 三内层对话框进 #canvas + Esc 先关内层', async ({ page }) => {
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
