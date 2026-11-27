import { defineConfig } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

// 可达性测试连真实的隔离后端。启动前先 source 计划 §6 的环境脚本，变量随进程环境继承进来。
export default defineConfig({
  testDir: './tests/reachability',
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `${BASE}/m3x.html`, ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: {
    command: 'npm run dev',              // 隔离后端 + Vite
    url: `${BASE}/`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
