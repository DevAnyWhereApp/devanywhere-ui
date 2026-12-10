/// <reference types="node" />
// tests/reachability/support/fixtures.ts —— 发真实回合的 spec（chat / perm）共用的夹具与收尾（测试辅助）。
//
// 夹具项目：真实回合由服务端 spawn 一个带全套工具、带用户 MCP 的 claude CLI 来跑，cwd 就是会话的项目
// 路径。原先挂「实例的第一个项目」——在这台机器上是 `/`（文件系统根），模型拿到一行没有动词的标签
// 就会在整个磁盘上自主行事（2026-12-10 取证）。现在每个 spec 自己建一个空的夹具项目，回合的 cwd
// 只会是这个空目录。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Api } from './instance';
import { providerSessionIdOf, stopTurn, waitApiReady } from './instance';
import { recordProject, recordProviderIds, recordSession } from './ledger';
import { sweepInstance } from './hygiene';

export type FixtureProject = { projectId: string; fullPath: string; customName: string };

/**
 * 发给真实模型的「只回复不动手」约束。断言只用「包含这段文本」定位行，约束语不改变任何断言。
 * 不带约束的一行标签会被模型当成任务：用例已经结束、页面已经关了，回合还在跑——读仓库、写文件、
 * 连用户的 MCP（邮件、桌面控制、Chrome 调试）一起带上，一跑就是几分钟。
 */
export const REPLY_ONLY = '（请只回复两个字：收到；不要使用任何工具，不要读写任何文件，不要执行任何命令）';

/** 需要工具的回合（权限卡 / 问答 / 工具失败卡）用这个收口：做完指定的事就停。 */
export const THEN_STOP = '做完上面这一件事就立即结束回复，不要做任何其它操作，不要修改任何文件。';

/**
 * 建夹具项目：空目录 + 项目行。路径固定（不带时间戳）——每次运行复用同一个，上次被硬杀没删干净时
 * 服务端回 409，按路径找回即可，残留由套件卫生与收尾抹掉。目录不随收尾删除（下次还要用）。
 */
export async function createFixtureProject(api: Api, key: 'chat' | 'perm', spec: string): Promise<FixtureProject> {
  await waitApiReady(api); // beforeAll 也可能先于后端就绪（配置的 webServer 探针只探 Vite）
  const customName = `reach-${key}-fixture`;
  const fullPath = path.join(process.env.WORKSPACES_ROOT || os.homedir(), customName);
  fs.mkdirSync(fullPath, { recursive: true });
  const created = await api.post('/api/projects/create-project', {
    data: { path: fullPath, customName },
    failOnStatusCode: false,
  });
  let projectId: string | null = null;
  if (created.ok()) {
    projectId = ((await created.json()) as { project?: { projectId?: string } }).project?.projectId ?? null;
  } else {
    const listed = (await (await api.get('/api/projects?skipSynchronization=1')).json()) as Array<{
      projectId: string;
      fullPath: string;
    }>;
    projectId = listed.find((p) => p.fullPath === fullPath)?.projectId ?? null;
  }
  if (!projectId) throw new Error(`夹具项目建不出来：POST /api/projects/create-project → ${created.status()}`);
  recordProject(projectId, customName, spec);
  return { projectId, fullPath, customName };
}

/** 建会话并记账（POST /api/providers/sessions 只建行、不起回合——initialMessage 只是会话名）。 */
export async function createTrackedSession(
  api: Api,
  projectPath: string,
  initialMessage: string,
  spec: string,
): Promise<string> {
  const create = await api.post('/api/providers/sessions', {
    data: { provider: 'claude', projectPath, initialMessage },
  });
  if (create.status() !== 201) throw new Error(`POST /api/providers/sessions → ${create.status()}`);
  const { data } = (await create.json()) as { data: { sessionId: string } };
  recordSession(data.sessionId, initialMessage, spec);
  return data.sessionId;
}

/**
 * 用例级收尾：停掉这一轮发过回合的会话。先把供应商会话 id 补进账本（被重新收录的行靠它对账），
 * 再走停写。返回失败描述而不抛——由 afterAll 汇总判红，免得盖掉用例本来的结论。
 */
export async function stopTurns(api: Api, sessionIds: string[], spec: string): Promise<string[]> {
  const failures: string[] = [];
  for (const sessionId of [...new Set(sessionIds)]) {
    try {
      const providerSessionId = await providerSessionIdOf(api, sessionId);
      if (providerSessionId) recordProviderIds(sessionId, [providerSessionId]);
      await stopTurn(api, { sessionId, providerSessionId, hadTurn: true });
    } catch (err) {
      failures.push(`${spec} 停回合失败 ${sessionId.slice(0, 8)}：${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return failures;
}

/** spec 级收尾：按账本抹掉本 spec 建的全部会话与夹具项目（停写 → 删 → 扫描回查），抹不干净抛错。 */
export async function retireSpec(api: Api, spec: string): Promise<void> {
  await sweepInstance(api, { spec, log: (line) => console.log(`[hygiene] ${line}`) });
}
