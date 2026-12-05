// tests/design-geometry/composer.spec.ts —— Composer 工具条的 W5 归零线（§7.5 任务 5.7 Step 5）。
// 判据（子计划原文）：en 语言下 composer 工具条 394 宽无溢出；zh-CN/en 两语言各一遍。
// 固定装置 ?state=l0.chat&size=compact（compact = 394 内容宽，Review Focus 3 的溢出判据档）。
// V-31 排除规则沿用（第 3 期台账：SSOT 有意形态不报）：compact 档 SSOT 切片把 composer 的
// 触控目标设计为 40px（s21 L873–874 .tchip / .sb-main / .sb-arrow 家族，id 词表见 V31_IDS）——
// 审计的 44px 阈值会把它们全数报出；按词表排除后只对「词表外的新触控目标」保持报警力
// （如组件误加的小按钮）。几何与主题无关，只跑 spring（stress.spec 同例，已申报口径）。
import { test, expect, type Browser } from '@playwright/test';

import { freeze } from '../design-parity/freeze';
import { DESIGN_VIEWPORT, trackContext } from '../design-parity/harness';
import { auditGeometry, type GeometryArgs } from './audit';

const LANGS = ['zh-CN', 'en'] as const;

// SSOT 契约的触控目标 id 词表（design-X1-refine-412.html L1284–1330 的 composer 按钮；
// name 口径 = auditGeometry 的 tag.class 串，运行时按当前 DOM 算，避免字符串漂移）。
const V31_IDS = ['#sendBtn', '#sbArrow', '#btnSlash', '#btnAttach', '#tokenChip', '#modelChip', '#permChip'];

const composerCase = async ({ browser }: { browser: Browser }, lang: (typeof LANGS)[number]) => {
  const ctx = trackContext(await browser.newContext({ viewport: DESIGN_VIEWPORT.compact, deviceScaleFactor: 1 }));
  // m3x.html 的首帧脚本从 localStorage 的偏好镜像读 userLanguage 设 <html lang>；i18n 初值同源
  // （modules/i18n/config.ts getSavedLanguage）——init script 在任何页面脚本之前落盘。
  await ctx.addInitScript((language) => {
    localStorage.setItem('user-preferences', JSON.stringify({ userLanguage: language }));
  }, lang);
  const page = await ctx.newPage();
  await page.goto(`/m3x.html?__design=1&state=l0.chat&size=compact&theme=spring&lang=${lang}`);
  await page.waitForFunction(() => {
    const tools = document.querySelector('#composer .comp-tools');
    return tools !== null && tools.querySelector('#sendBtn') !== null && tools.querySelector('#permChip') !== null;
  });
  expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
  await page.evaluate(freeze); // 停掉微漂动画再量（stress.spec 同款）
  const args: GeometryArgs = { root: '#composer', compact: true, cards: [] };
  const report = await page.evaluate(auditGeometry, args);
  // 横向溢出 = 0（394 宽工具条；en 长文案判据）
  expect(report.hOverflow, `lang=${lang} 横向溢出`).toEqual([]);
  // tinyTargets：词表（SSOT 设计 40px 家族）之外为 0。先证词表确实在报——排除前的报告必须
  // 非空（否则 compact 审计没量到按钮、断言空转），再证排除后无新增。
  const intendedNames = await page.evaluate((ids) => {
    const name = (el: Element) => el.tagName.toLowerCase() + '.' + [...(el as HTMLElement).classList].join('.');
    return ids
      .map((id) => document.querySelector(`${id}`))
      .filter((el): el is Element => el !== null)
      .map(name);
  }, V31_IDS);
  const reported = new Set(report.tinyTargets);
  const intended = new Set(intendedNames);
  for (const name of intendedNames) {
    expect(reported.has(name), `SSOT 词表触控目标 ${name} 应在 compact tinyTargets 里（审计有效性的探针）`).toBe(true);
  }
  const unexpected = report.tinyTargets.filter((name) => !intended.has(name));
  expect(unexpected, `lang=${lang} 词表外的小触控目标`).toEqual([]);
  await ctx.close();
};

for (const lang of LANGS) {
  test(`composer 工具条 @ compact（lang=${lang}）：横向溢出 0，tinyTargets 仅 SSOT 词表（V-31）`, ({ browser }) => composerCase({ browser }, lang));
}
