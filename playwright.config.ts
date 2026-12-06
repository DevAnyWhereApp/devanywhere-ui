import { defineConfig } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // CP5 议程②【12-06 预裁】：4 物理核上 4 worker ≈25s/例、2 worker ≈11s/例（吞吐反而不低），
  // 默认 2；重用例的超时单独给（entry.spec / geometry 的 sessions200），不抬 30s 默认预算。
  workers: 2,
  retries: 0,
  // 预热（同上议程②）：webServer 就绪后先真实加载一次固定装置入口页，Vite 首次转换整张
  // 模块图的约 25s 由 globalSetup 承担，最先起跑的用例不再贴 30s 默认预算。
  globalSetup: './tests/design-parity/global-setup.ts',
  reporter: [['list']],
  use: {
    baseURL: BASE,
    // 本机用系统 Chrome：和用户屏幕上是同一个渲染引擎（计划 V-03）。CI 用 Playwright 自带的 chromium。
    ...(process.env.CI ? {} : { channel: 'chrome' }),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'parity', testMatch: /design-parity\/.*\.spec\.ts$/ },
    { name: 'geometry', testMatch: /design-geometry\/.*\.spec\.ts$/ },
  ],
  webServer: {
    command: 'npm run client',           // 只起 Vite：固定装置不发网络请求
    // vite.config.js 读 VITE_PORT 决定绑定端口（默认 5173），不透传就跟上面探测的端口错位，
    // 60s 必超时（2026-11-30 serial23 事故：vite 起在 5173、探测 5174）。
    env: { ...process.env, VITE_PORT: String(VITE_PORT) },
    // 用根路径探测就绪：m3x.html 到任务 1.3 才存在，而 404 会让 Playwright 误以为端口空闲、另起一个 Vite。
    url: `${BASE}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
