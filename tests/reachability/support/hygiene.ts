/// <reference types="node" />
// tests/reachability/support/hygiene.ts —— 套件级实例卫生：把先前运行留下的自建对象可靠地抹干净（测试辅助）。
//
// 两个入口共用一套抹除流程（support/instance.ts 的 retireSessions：停写 → 删 → 扫描回查）：
// - 套件起跑（globalSetup）：账本里所有未销账的会话/项目 + 按标题标记兜底的历史残留；
// - 每个 spec 的收尾（afterAll）：只对账本里属于本 spec 的条目。
// 抹不干净就抛错——globalSetup 抛 = 本次运行直接判红、不进用例（在脏实例上跑出来的红绿都没有意义）；
// afterAll 抛 = 该 spec 判红。两种都不允许静默。
// 全套件卫生还管一份服务端全局状态：auth.db（N06 会翻转 auth_required 并把系统用户认领成测试账户）——
// 上一轮还原没完成，就按 N06 写在前的那份跑前快照还原（support/auth-db.ts）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listInstance, retireProject, retireSessions, triggerScan, waitApiReady, type Api, type SessionRef } from './instance';
import { forgetLedger, readLedger } from './ledger';
import { repairAuthDbState } from './auth-db';

/** 本套件自建对象的标题标记：会话 initialMessage / 项目 customName 的固定前缀（数字段 = 时间戳）。 */
const SUITE_SESSION_TITLE = /^(reach-chat-\d|reach-perm-\d|R-C18-reachability |reach-tools-\d|reach-gitdlg-\d)/;
// tools / git-dialogs 带时间戳（每次运行一个新项目）；chat / perm 路径固定（每次运行复用同一个）。
const SUITE_PROJECT_NAME = /^reach-(tools|gitdlg)-\d+$|^reach-(chat|perm)-fixture$/;
/** tools.spec / git-dialogs.spec 的夹具目录：账本标题是 RUN（reach-tools|gitdlg-<时间戳>），目录是 `${RUN}-fixture`。 */
const SUITE_FIXTURE_RUN = /^reach-(tools|gitdlg)-\d+$/;

export const isSuiteSessionTitle = (title: string): boolean => SUITE_SESSION_TITLE.test(title);

const fixtureDir = (title: string): string | null =>
  SUITE_FIXTURE_RUN.test(title) ? path.join(process.env.WORKSPACES_ROOT || os.homedir(), `${title}-fixture`) : null;

export type SweepOptions = {
  /** 只处理这个 spec 的账本条目（afterAll 用）；缺省 = 全部账本 + 按名兜底（globalSetup 用）。 */
  spec?: string;
  log: (line: string) => void;
};

export type SweepReport = { sessions: number; projects: number };

const emit = (log: (line: string) => void, line: string): void => {
  log(line);
  const file = process.env.REACH_HYGIENE_LOG;
  if (!file) return;
  try {
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  } catch {
    // 取证日志落不了盘不影响卫生本身
  }
};

/** 上次运行被硬杀时留下的夹具目录：只认名字严丝合缝的那一个，删后回查。 */
const removeFixtureDir = (title: string, tag: string): void => {
  const dir = fixtureDir(title);
  if (!dir || !fs.existsSync(dir)) return;
  fs.rmSync(dir, { recursive: true, force: true });
  if (fs.existsSync(dir)) throw new Error(`${tag}：夹具目录 ${dir} 删后仍在`);
};

export async function sweepInstance(api: Api, opts: SweepOptions): Promise<SweepReport> {
  const { log } = opts;
  const tag = opts.spec ? `收尾卫生（${opts.spec}）` : '套件卫生';
  // auth.db 是服务端全局状态，只有全套件卫生管它：上一轮 N06 没还原完就按盘上的跑前快照还原（support/auth-db.ts）。
  // 必须排在等后端就绪之前——上一轮若死在「需要登录」还开着的时候，接口一律 401，waitApiReady 会白等到超时
  // （2026-12-10 定向验证实测：120s 后抛「后端 120000ms 内未就绪 → 401」）；这一步只动 sqlite 文件，不走接口。
  if (!opts.spec) await repairAuthDbState((line) => emit(log, line));
  await waitApiReady(api);
  const ledger = readLedger().filter((e) => !opts.spec || e.spec === opts.spec);
  const before = await listInstance(api);
  const ledgerIds = new Set(ledger.map((e) => e.id));

  const sessions: SessionRef[] = ledger
    .filter((e) => e.kind === 'session')
    .map((e) => ({
      sessionId: e.id,
      providerSessionId: e.providerIds?.[0] ?? null,
      hadTurn: (e.providerIds?.length ?? 0) > 0,
    }));
  const projects: Array<{ id: string; title: string }> = ledger
    .filter((e) => e.kind === 'project')
    .map((e) => ({ id: e.id, title: e.title }));
  let orphanFixtureRuns: string[] = [];

  // 按名兜底只在做全套件卫生时启用：账本建立之前的残留、或建完还没来得及记账就被硬杀的那一个。
  if (!opts.spec) {
    for (const s of before.sessions) {
      if (!ledgerIds.has(s.id) && isSuiteSessionTitle(s.title)) sessions.push({ sessionId: s.id });
    }
    for (const p of before.projects) {
      if (!ledgerIds.has(p.projectId) && SUITE_PROJECT_NAME.test(p.displayName)) {
        projects.push({ id: p.projectId, title: p.displayName });
      }
    }
    // 账本还没写就被硬杀的夹具目录：按目录名严丝合缝地兜底。
    orphanFixtureRuns = fs
      .readdirSync(process.env.WORKSPACES_ROOT || os.homedir())
      .filter((name) => name.endsWith('-fixture') && SUITE_FIXTURE_RUN.test(name.slice(0, -'-fixture'.length)))
      .map((name) => name.slice(0, -'-fixture'.length));
  }

  const report: SweepReport = { sessions: sessions.length, projects: projects.length + orphanFixtureRuns.length };
  if (sessions.length === 0 && projects.length === 0 && orphanFixtureRuns.length === 0) {
    emit(log, `${tag}：实例干净（账本 ${ledger.length} 条，无标记残留）`);
    return report;
  }
  emit(
    log,
    `${tag}：待抹除 会话 ${sessions.length} 个、项目 ${projects.length} 个——`
      + sessions.map((s) => s.sessionId.slice(0, 8)).join(' ')
      + (projects.length > 0 ? ` | 项目 ${projects.map((p) => p.title || p.id.slice(0, 8)).join(' ')}` : '')
      + (orphanFixtureRuns.length > 0 ? ` | 夹具目录 ${orphanFixtureRuns.join(' ')}` : ''),
  );

  for (const run of orphanFixtureRuns) removeFixtureDir(run, tag);
  for (const entry of projects) {
    const byId = before.projects.find((p) => p.projectId === entry.id);
    const byName = SUITE_PROJECT_NAME.test(entry.title)
      ? before.projects.find((p) => p.displayName === entry.title)
      : undefined;
    const target = byId ?? byName;
    if (target) await retireProject(api, target, before.sessions, { label: tag });
    removeFixtureDir(entry.title, tag);
  }
  await retireSessions(api, sessions, { label: tag });

  // 回查：扫一遍再列一遍——账本里的 id、兜底命中的标记行、项目行都不得再出现。
  await triggerScan(api);
  const after = await listInstance(api);
  const stillThere: string[] = [];
  for (const ref of sessions) {
    for (const id of [ref.sessionId, ...(ref.providerSessionId ? [ref.providerSessionId] : [])]) {
      if (after.sessions.some((s) => s.id === id)) stillThere.push(id);
    }
  }
  const projectIds = new Set(projects.map((p) => p.id));
  for (const p of after.projects) {
    if (projectIds.has(p.projectId) || (!opts.spec && SUITE_PROJECT_NAME.test(p.displayName))) {
      stillThere.push(`项目 ${p.displayName}`);
    }
  }
  if (!opts.spec) {
    for (const s of after.sessions) {
      if (isSuiteSessionTitle(s.title)) stillThere.push(`标记残留 ${s.id.slice(0, 8)}「${s.title.slice(0, 40)}」`);
    }
  }
  if (stillThere.length > 0) {
    throw new Error(`${tag}未彻底，回查仍可见：${stillThere.join('、')}`);
  }
  forgetLedger([...sessions.map((s) => s.sessionId), ...projects.map((p) => p.id)]);
  emit(log, `${tag}：已抹除并回查干净（会话 ${sessions.length}、项目 ${projects.length}）`);
  return report;
}
