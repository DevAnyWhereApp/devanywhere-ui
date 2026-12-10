/// <reference types="node" />
// tests/reachability/support/global-setup.ts —— 套件起跑时的实例卫生（Playwright globalSetup）。
//
// 在第一个用例之前把先前运行留下的自建对象抹干净：账本里未销账的会话/项目 + 按标题标记兜底的历史
// 残留。抹不干净就抛错——在脏实例上跑出来的红绿都没有意义，直接判红比出一个时序敏感的假失败便宜。
// 顺带把这一次磁盘扫描（页面加载同款）在冷服务器上先走一遍，第一个用例不再替它买单。
import { request } from '@playwright/test';
import { sweepInstance } from './hygiene';

export default async function globalSetup(): Promise<void> {
  const api = await request.newContext({ baseURL: `http://127.0.0.1:${process.env.VITE_PORT || '5174'}` });
  try {
    await sweepInstance(api, { log: (line: string) => console.log(`[hygiene] ${line}`) });
  } finally {
    await api.dispose();
  }
}
