/// <reference types="node" />
// tests/design-parity/global-setup.ts —— parity/geometry 的预热（CP5 议程②【12-06 预裁】）。
// webServer 就绪后先真实加载一次固定装置入口页：Vite 首次转换整张模块图（约 25s）改由 globalSetup
// 承担，最先起跑的用例不再贴 30s 默认预算（2026-12-05 p7 f8f3a04 实测：预热 + workers=2 全量
// 423 例零超时；冷起 Vite 的同规模运行每轮 1–8 例超时）。entry.spec 两例的 page.goto 同受益。
import { chromium } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const FIXTURE_URL = `http://127.0.0.1:${VITE_PORT}/m3x.html?__design=1&state=l2.topbar&size=expanded&theme=spring`;

export default async function globalSetup(): Promise<void> {
  // 与测试同通道（本机系统 Chrome；CI 用自带 chromium）。预热失败不挡门禁——它只是把冷启动
  // 的成本前移；起不来时各用例按原预算自处（等价于没有预热的行为）。webServer 与 globalSetup
  // 的先后顺序在 Playwright 各版本间有差异，这里自带一段「等服务就绪」的重试，两种顺序都成立。
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
      try {
        const page = await browser.newPage();
        await page.goto(FIXTURE_URL, { timeout: 120_000, waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#app > #canvas', { timeout: 120_000 });
      } finally {
        await browser.close();
      }
      return;
    } catch (err) {
      console.warn(`[global-setup] 预热第 ${attempt}/3 次失败（不挡门禁）：${err}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 15_000));
    }
  }
}
