import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

const VITE_PORT = process.env.VITE_PORT || '5174';
const BASE = `http://127.0.0.1:${VITE_PORT}`;

// 隔离守卫（2026-12-10 reachability 卫生批）：本套件会起真实回合（服务端 spawn 带全套工具的 claude CLI）、
// 建删会话与项目——必须打在隔离实例上。没有 DEVANYWHERE_HOME 就等于对着真实实例跑（本机桌面版正在
// 用那一个）；变量指到真实实例的缺省目录（server/load-env.ts：DEVANYWHERE_HOME 或 ~/.devanywhere）同理——
// 套件卫生按账本与标题硬删会话，只能落在隔离实例上。宁可在这里判红，也不往下走。
// 启动前先 source 计划 §6 的环境脚本。
const REAL_HOME = path.join(os.homedir(), '.devanywhere');
const isolatedHome = (process.env.DEVANYWHERE_HOME || '').trim();
if (!isolatedHome || path.resolve(isolatedHome) === path.resolve(REAL_HOME)) {
  throw new Error(
    `reachability 必须跑在隔离实例上：先 \`source ~/.devanywhere-wt-m3x/env.sh\`（DEVANYWHERE_HOME 当前${
      isolatedHome ? '指向真实实例目录 ' : '缺省，即 '
    }${REAL_HOME}）`,
  );
}

// 可达性测试连真实的隔离后端。变量随进程环境继承进来。
// 全部可达性 spec 共享同一隔离后端实例（如 settings-overlays 会翻转服务端全局 auth_required），
// workers 固定为 1，防止跨 spec 并行读写全局鉴权状态互相干扰。
// globalSetup = 套件级实例卫生：起跑前把先前运行留下的自建对象抹干净（抹不干净直接判红），
// 见 tests/reachability/support/hygiene.ts。
export default defineConfig({
  testDir: './tests/reachability',
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './tests/reachability/support/global-setup.ts',
  use: { baseURL: `${BASE}/m3x.html`, ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: {
    command: 'npm run dev',              // 隔离后端 + Vite
    url: `${BASE}/`,                     // 探测 `/` 而非 /m3x.html：dev 转换期的 404 会被误判为端口就绪（同 playwright.config.ts 的注释）
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
