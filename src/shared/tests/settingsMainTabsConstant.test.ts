import assert from 'node:assert/strict';

import { test } from 'vitest';

import { SETTINGS_MAIN_TABS } from '@/shared/constants';
import type { SettingsMainTab } from '@/shared/types';

/**
 * §1.6 三份分区清单修正（第 7 期任务 2，裁定②）：SETTINGS_MAIN_TABS（shared/constants.ts）
 * 统一到 SettingsMainTab 的 8 值——旧表缺 security / remoteAccess，命令面板因此少两条
 * 「打开设置」命令。顺序 = SSOT set-nav 的呈现序（agents/appear/git/api/notif/remote/
 * security/about，SettingsSidebar 同序），集合 = types.ts:1301 的联合（无序）。
 */

const UNION_VALUES: SettingsMainTab[] = [
  'agents', 'appearance', 'git', 'api', 'notifications', 'security', 'remoteAccess', 'about',
];

test('SETTINGS_MAIN_TABS = 8 项，顺序照 SSOT set-nav（remote 在 security 前）', () => {
  assert.equal(SETTINGS_MAIN_TABS.length, 8);
  assert.deepEqual(
    SETTINGS_MAIN_TABS.map((entry) => entry.id),
    ['agents', 'appearance', 'git', 'api', 'notifications', 'remoteAccess', 'security', 'about'],
  );
});

test('id 集合与 SettingsMainTab 联合完全相等（不重不漏，两侧各有单测）', () => {
  const ids = [...SETTINGS_MAIN_TABS.map((entry) => entry.id)].sort();
  assert.deepEqual(ids, [...UNION_VALUES].sort());
});

test('每项带 label / keywords / icon（命令面板与侧栏直接渲染这份数据）', () => {
  for (const entry of SETTINGS_MAIN_TABS) {
    assert.ok(entry.label.length > 0, `${entry.id} 缺 label`);
    assert.ok(entry.keywords.length > 0, `${entry.id} 缺 keywords`);
    assert.ok(entry.icon != null, `${entry.id} 缺 icon`);
  }
});
