/// <reference types="node" />
// tests/reachability/support/instance.ts —— reachability 与隔离实例打交道的出口（测试辅助，不是产品代码）。
//
// 为什么要有它（2026-12-10 reachability 卫生批的取证结论，数字见该批报告）：
// 1. `DELETE /api/providers/sessions/:id?force=true` 不会先停供应商进程——claude runtime 没有实现
//    disposeSession（server/modules/providers/services/sessions.service.ts 的删除分支对它只做
//    `provider.runtime.disposeSession?.(sessionId)`，只有 kimi 有）。回合还在飞时硬删 = 转录文件被删掉
//    之后 CLI 继续把转录写回来，下一次磁盘扫描（每次页面加载的 GET /api/projects 都会触发）把它
//    重新收录成一行新会话：id = 供应商会话 id，标题取模型生成的 ai-title（标记可能整个丢失）。
//    原清理判据「/messages total 连续两轮不变」拦不住一个还在思考的回合。
// 2. 「停写」在服务端没有 REST 出口，只有 WS 的 chat.abort——就是产品自己的停止链（Esc ⑥ 的
//    onIndicatorStop → chat.abort 同一条）。这里经页面同源的 `/ws`（Vite 代理）发它，不碰进程表。
// 所以收容次序固定为：停（chat.abort）→ 等供应商进程退场 → 等转录落定 → 删 → 触发一次扫描回查
// （app id 与供应商 id 都不得重现）→ 重试有上限；仍不干净就抛错，绝不静默。
import WebSocket from 'ws';
import type { APIRequestContext, APIResponse } from '@playwright/test';

export type Api = APIRequestContext;

export type SessionRow = { id: string; title: string; projectPath: string; archived: boolean };
export type ProjectRow = { projectId: string; displayName: string; fullPath: string };

/**
 * 一次收容要抹掉的会话。`sessionId` 是 app 会话 id；`providerSessionId` 是供应商会话 id（转录
 * 文件名）——被重新收录的行会改用它当 id、标题换成 ai-title，所以回查两个 id 都要看。
 * `hadTurn`：这条会话发过真实回合（需要等转录落定）；只建没跑的会话不等。
 */
export type SessionRef = {
  sessionId: string;
  providerSessionId?: string | null;
  hadTurn?: boolean;
};

/** 服务端单页上限（projects-with-sessions-fetch.service.ts 的 MAX_PROJECT_SESSIONS_PAGE_SIZE）。 */
const SESSIONS_PAGE = 200;

const wsBase = (): string => `ws://127.0.0.1:${process.env.VITE_PORT || '5174'}`;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** 轮询到谓词为真；超时抛错（带 label），不吞。 */
export const waitUntil = async (
  probe: () => Promise<boolean>,
  opts: { timeoutMs: number; intervalMs?: number; label: string },
): Promise<void> => {
  const intervalMs = opts.intervalMs ?? 500;
  const deadline = Date.now() + opts.timeoutMs;
  for (;;) {
    if (await probe()) return;
    if (Date.now() >= deadline) throw new Error(`等待超时（${opts.timeoutMs}ms）：${opts.label}`);
    await sleep(intervalMs);
  }
};

const mustOk = async (res: APIResponse, what: string): Promise<APIResponse> => {
  if (!res.ok()) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`${what} → ${res.status()}${body ? ` ${body}` : ''}`);
  }
  return res;
};

/**
 * 等后端真正可用。配置里的 webServer 探针打的是 Vite（`/`），Vite 先起来、后端还在初始化——这时打
 * 后端接口会拿到 500（代理连不上）。用例都先过一遍页面加载，撞不上这个窗口；globalSetup 是第一
 * 个直接打接口的，所以要在这里等（2026-12-10 首跑实测：冷启动第 1 秒 GET /api/projects → 500）。
 */
export const waitApiReady = async (api: Api, timeoutMs = 120_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await api.get('/api/providers/sessions/running', { timeout: 10_000 });
      if (res.ok()) return;
      if (Date.now() >= deadline) throw new Error(`后端 ${timeoutMs}ms 内未就绪：GET /api/providers/sessions/running → ${res.status()}`);
    } catch (err) {
      if (Date.now() >= deadline) throw err;
    }
    await sleep(500);
  }
};

// ---------------- 读实例 ----------------

/** 全部活动项目 + 全部会话行（活动逐页取全 + 归档）。只读 DB，不触发磁盘扫描。 */
export async function listInstance(api: Api): Promise<{ projects: ProjectRow[]; sessions: SessionRow[] }> {
  const res = await mustOk(
    await api.get(`/api/projects?skipSynchronization=1&sessionsLimit=${SESSIONS_PAGE}`),
    'GET /api/projects',
  );
  const listed = (await res.json()) as Array<{
    projectId: string;
    displayName: string;
    fullPath: string;
    sessionMeta: { total: number };
    sessions: Array<{ id: string; summary?: string }>;
  }>;
  const sessions: SessionRow[] = [];
  const projects: ProjectRow[] = [];
  for (const p of listed) {
    projects.push({ projectId: p.projectId, displayName: p.displayName, fullPath: p.fullPath });
    const toRow = (s: { id: string; summary?: string }): SessionRow => ({
      id: s.id,
      title: s.summary ?? '',
      projectPath: p.fullPath,
      archived: false,
    });
    sessions.push(...p.sessions.map(toRow));
    // 每个项目只带一页；超出单页的逐页取全（残留可能落在第二页之后）。
    for (let offset = SESSIONS_PAGE; offset < p.sessionMeta.total; offset += SESSIONS_PAGE) {
      const more = await mustOk(
        await api.get(`/api/projects/${encodeURIComponent(p.projectId)}/sessions?limit=${SESSIONS_PAGE}&offset=${offset}`),
        `GET /api/projects/${p.projectId}/sessions`,
      );
      sessions.push(...((await more.json()) as { sessions: Array<{ id: string; summary?: string }> }).sessions.map(toRow));
    }
  }
  // 归档会话不在项目列表里，单独取（归档流中断时会留下）。
  const archived = await mustOk(await api.get('/api/providers/sessions/archived'), 'GET /api/providers/sessions/archived');
  const archivedBody = (await archived.json()) as {
    data?: { sessions?: Array<{ sessionId: string; sessionTitle: string; projectPath?: string }> };
  };
  for (const s of archivedBody.data?.sessions ?? []) {
    sessions.push({ id: s.sessionId, title: s.sessionTitle, projectPath: s.projectPath ?? '', archived: true });
  }
  return { projects, sessions };
}

/** 正在跑的回合（app 会话 id）：登记表里的 run + 还在忙的 Claude CLI 进程。 */
export async function runningSessionIds(api: Api): Promise<Set<string>> {
  const res = await mustOk(await api.get('/api/providers/sessions/running'), 'GET /api/providers/sessions/running');
  const body = (await res.json()) as { data?: { sessions?: Array<{ sessionId: string }> } };
  return new Set((body.data?.sessions ?? []).map((s) => s.sessionId));
}

/** 会话行在不在（app id 或供应商 id 都能查）。 */
export async function sessionExists(api: Api, sessionId: string): Promise<boolean> {
  const res = await api.get(`/api/providers/sessions/${encodeURIComponent(sessionId)}`, { failOnStatusCode: false });
  if (res.ok()) return true;
  if (res.status() === 404) return false;
  throw new Error(`GET /api/providers/sessions/${sessionId} → ${res.status()}`);
}

/** 供应商会话 id（转录文件名）；行不在或尚未指派时为 null。 */
export async function providerSessionIdOf(api: Api, sessionId: string): Promise<string | null> {
  const res = await api.get(`/api/providers/sessions/${encodeURIComponent(sessionId)}/provider-id`, {
    failOnStatusCode: false,
  });
  if (!res.ok()) return null;
  const body = (await res.json()) as { data?: { sessionId?: string | null } };
  return body.data?.sessionId ?? null;
}

/** 触发一次磁盘扫描（页面加载同款：不带 skipSynchronization 的 GET /api/projects）。 */
export async function triggerScan(api: Api): Promise<void> {
  await mustOk(
    await api.get(`/api/projects?sessionsLimit=${SESSIONS_PAGE}`, { timeout: 180_000 }),
    'GET /api/projects（带同步）',
  );
}

// ---------------- 停回合 ----------------

/** 经产品自己的停止链停掉一个回合。对方不回执（complete 只发给订阅者），所以发完即关，靠 /running 判定。 */
function sendChatAbort(sessionId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const ws = new WebSocket(`${wsBase()}/ws`);
    const settle = (fail?: Error): void => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      ws.close();
      if (fail) reject(fail);
      else resolve();
    };
    timer = setTimeout(() => settle(), 2_000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'chat.abort', sessionId })));
    ws.on('error', (err) => settle(new Error(`chat.abort(${sessionId}) 的 WS 连接失败：${String(err)}`)));
    ws.on('close', () => settle());
  });
}

const aliasesOf = (ref: SessionRef): string[] =>
  [ref.sessionId, ...(ref.providerSessionId && ref.providerSessionId !== ref.sessionId ? [ref.providerSessionId] : [])];

/**
 * 停写：有回合在飞就 abort，等供应商进程退场；发过回合的再等转录落定。
 * 幂等——没在跑、没发过回合的会话直接返回。收尾清理调它，失败向上抛（调用方记硬失败）。
 */
export async function stopTurn(api: Api, ref: SessionRef): Promise<void> {
  const ids = aliasesOf(ref);
  const busy = async (): Promise<boolean> => {
    const running = await runningSessionIds(api);
    return ids.some((id) => running.has(id));
  };
  let aborted = false;
  for (const id of ids) {
    if ((await runningSessionIds(api)).has(id)) {
      await sendChatAbort(id);
      aborted = true;
    }
  }
  if (!aborted && !(await busy()) && !ref.hadTurn) return;
  await waitUntil(async () => !(await busy()), { timeoutMs: 90_000, label: `会话 ${ref.sessionId} 的供应商进程退场` });
  // 转录落定：/messages 的 total 连续两轮读数相同（间隔 ≥1s）。行已不可读（404）同样算落定。
  let prev: number | null | undefined;
  let stable = 0;
  for (let i = 0; stable < 2 && i < 30; i += 1) {
    const res = await api.get(`/api/providers/sessions/${encodeURIComponent(ref.sessionId)}/messages`, {
      failOnStatusCode: false,
    });
    const reading = res.ok() ? (((await res.json()) as { data?: { total?: number } }).data?.total ?? null) : null;
    stable = reading === prev ? stable + 1 : 1;
    prev = reading;
    if (stable < 2) await sleep(1_000);
  }
}

// ---------------- 删 + 回查 ----------------

/**
 * 抹掉一组会话：逐个停写 → 硬删 → 触发一次扫描 → 回查（app id / 供应商 id 都不得重现）。
 * 重现 = 供应商把已删的转录写了回来并被重新收录：回到停写重来，最多 3 轮；仍重现则抛错。
 */
export async function retireSessions(api: Api, refs: SessionRef[], opts: { label?: string } = {}): Promise<void> {
  const label = opts.label ?? '收尾清理';
  let pending = refs.filter((r, i) => refs.findIndex((o) => o.sessionId === r.sessionId) === i);
  if (pending.length === 0) return; // 没有要抹的就不白跑一次磁盘扫描
  for (let round = 1; round <= 3; round += 1) {
    for (const ref of pending) {
      if (!ref.providerSessionId) ref.providerSessionId = await providerSessionIdOf(api, ref.sessionId);
      await stopTurn(api, ref);
      for (const id of aliasesOf(ref)) {
        const del = await api.delete(`/api/providers/sessions/${encodeURIComponent(id)}?force=true`, {
          failOnStatusCode: false,
        });
        if (!del.ok() && del.status() !== 404) {
          throw new Error(`${label}：DELETE /api/providers/sessions/${id}?force=true → ${del.status()}`);
        }
      }
    }
    await triggerScan(api);
    const survivors: SessionRef[] = [];
    for (const ref of pending) {
      for (const id of aliasesOf(ref)) {
        if (await sessionExists(api, id)) {
          survivors.push(ref);
          break;
        }
      }
    }
    if (survivors.length === 0) return;
    if (round === 3) {
      throw new Error(
        `${label}未彻底——删后回查仍可见（疑似供应商仍在写、被磁盘扫描重新收录）：`
          + survivors.map((r) => aliasesOf(r).join('/')).join('、'),
      );
    }
    pending = survivors;
  }
}

/** 抹掉一个项目：先抹它名下的会话（逐个停写），再硬删项目行，回查 404。调用前先 listInstance。 */
export async function retireProject(
  api: Api,
  project: ProjectRow,
  sessions: SessionRow[],
  opts: { label?: string } = {},
): Promise<void> {
  await retireSessions(
    api,
    sessions.filter((s) => !s.archived && s.projectPath === project.fullPath).map((s) => ({ sessionId: s.id })),
    opts,
  );
  const del = await api.delete(`/api/projects/${encodeURIComponent(project.projectId)}?force=true`, {
    failOnStatusCode: false,
  });
  if (!del.ok() && del.status() !== 404) {
    throw new Error(`${opts.label ?? '收尾清理'}：DELETE /api/projects/${project.projectId}?force=true → ${del.status()}`);
  }
  const { projects } = await listInstance(api);
  if (projects.some((p) => p.projectId === project.projectId)) {
    throw new Error(`${opts.label ?? '收尾清理'}：项目 ${project.projectId}（${project.displayName}）删后回查仍可见`);
  }
}
