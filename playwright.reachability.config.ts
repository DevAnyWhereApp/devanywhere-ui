import { defineConfig } from '@playwright/test';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

// 可达性测试连真实的隔离后端。启动前先 source 计划 §6 的环境脚本，变量随进程环境继承进来。
// 全部可达性 spec 共享同一隔离后端实例（如 settings-overlays 会翻转服务端全局 auth_required），
// workers 固定为 1，防止跨 spec 并行读写全局鉴权状态互相干扰。
export default defineConfig({
  testDir: './tests/reachability',
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `${BASE}/m3x.html`, ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: {
    command: 'npm run dev',              // 隔离后端 + Vite
    url: `${BASE}/`,                     // 探测 `/` 而非 /m3x.html：dev 转换期的 404 会被误判为端口就绪（同 playwright.config.ts 的注释）
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
