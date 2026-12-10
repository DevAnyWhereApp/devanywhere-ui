/// <reference types="node" -*-
// tests/reachability/support/auth-db.ts —— N06 直接读写隔离实例 auth.db 的出口（测试辅助，不是产品代码）。
//
// 为什么要有它（2026-12-10 reachability 卫生批对照实验 E1 的实证，日志 07-runE1-dirty-NOhygiene-full）：
// N06 会翻转服务端全局的 auth_required，并在 C21 首账户初始化里把「系统用户」那一行认领成测试账户
// （server/modules/database/repositories/users.ts 的 claimSystemUser：同一行改 username / password_hash /
// is_system=0），所以收尾必须把跑前快照写回 auth.db——一个来自测试进程、绕过服务端的写。
// auth.db 跑在 rollback-journal 模式（journal_mode=delete），而服务端此刻完全可能正握着写锁（每次页面
// 加载触发的磁盘扫描都会写 scan_state / 会话行）。原写法 `BEGIN`（延迟事务）→ SELECT（拿读锁）→
// UPDATE（把读锁升成写锁）：只要别的连接此刻握着写锁，这次升级就立刻返回 SQLITE_BUSY，busy handler
// 根本不会被调用——15s 超时形同虚设（机理实验 exp-auth-lock.log：旧写法 0–1ms 抛错；同样局面下
// BEGIN IMMEDIATE 等到锁后 2.2–2.9s 写回成功）。E1 实测：还原抛 `SqliteError: database is locked`，
// 事务 ROLLBACK，系统用户行停在被认领后的形态（m3x_reach_8k5xk，is_system=0）——此后免登录模式会
// 直接以这个测试账户身份运行（getOrCreateLocalUser：有真实账户就用真实账户），下一轮 N06 在前置
// 检查上判红。一次撞锁，毒化后面每一轮。
// 所以这里三件事：
// 1. 写锁用 BEGIN IMMEDIATE 一步拿（拿不到就按 busy timeout 等待，不走升级那条路），整段有上限地重试，写完回查；
// 2. 改实例之前先把跑前快照落盘（写在前），还原成功才删——上一轮被硬杀或还原失败，下一轮套件卫生按它还原；
// 3. 快照落不了盘就不许改实例。
import fs from 'node:fs';
import path from 'node:path';

import Database, { type Database as DatabaseType } from 'better-sqlite3';

export type UserSnapshotRow = {
  id: number;
  username: string;
  password_hash: string;
  is_active: number;
  is_system: number;
};

export type AuthDbSnapshot = {
  dbPath: string;
  users: UserSnapshotRow[];
  authRequiredValue: string | null;
};

/** 写在前的跑前快照落在实例 HOME 里，与 auth.db、出生账本同目录。 */
const STASH_FILE = 'reachability-auth-snapshot.json';
/** N06 建的测试账户固定前缀（settings-overlays.spec.ts 的 `m3x_reach_${suffix}`）。 */
export const SUITE_TEST_USER_PREFIX = 'm3x_reach_';
/** 撞锁时单次等锁的上限；与重试次数相乘就是最坏情况下的收尾耗时。 */
const BUSY_TIMEOUT_MS = 15_000;
const RESTORE_ATTEMPTS = 4;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** 隔离实例的 auth.db 路径；没有 DEVANYWHERE_HOME 或文件不存在时为 null。 */
export const authDbPath = (): string | null => {
  const home = process.env.DEVANYWHERE_HOME;
  if (!home) return null;
  const dbPath = path.join(home, 'auth.db');
  return fs.existsSync(dbPath) ? dbPath : null;
};

const stashPathOf = (dbPath: string): string => path.join(path.dirname(dbPath), STASH_FILE);

const isBusy = (err: unknown): boolean => {
  const e = err as { code?: unknown; message?: unknown } | null;
  return e?.code === 'SQLITE_BUSY' || /database is locked|SQLITE_BUSY/.test(String(e?.message ?? err));
};

/** 只读快照：users 全表 + app_config.auth_required。 */
export function readAuthDbSnapshot(dbPath: string): AuthDbSnapshot {
  const db = new Database(dbPath, { readonly: true, timeout: BUSY_TIMEOUT_MS });
  try {
    const users = db
      .prepare('SELECT id, username, password_hash, is_active, is_system FROM users ORDER BY id')
      .all() as UserSnapshotRow[];
    const cfg = db.prepare("SELECT value FROM app_config WHERE key = 'auth_required'").get() as
      | { value: string }
      | undefined;
    return { dbPath, users, authRequiredValue: cfg ? cfg.value : null };
  } finally {
    db.close();
  }
}

const sameState = (a: AuthDbSnapshot, b: AuthDbSnapshot): boolean =>
  a.authRequiredValue === b.authRequiredValue &&
  a.users.length === b.users.length &&
  a.users.every((u) => {
    const v = b.users.find((x) => x.id === u.id);
    return (
      v !== undefined &&
      v.username === u.username &&
      v.password_hash === u.password_hash &&
      v.is_active === u.is_active &&
      v.is_system === u.is_system
    );
  });

/**
 * 把快照写回 auth.db：一步拿写锁的事务（BEGIN IMMEDIATE——拿不到就按 busy timeout 等，不走升级那条路）。
 * 不依赖事务函数的 `this`（better-sqlite3 12 把调用方的 this 原样传进去，不是数据库连接）。
 */
function writeSnapshot(db: DatabaseType, snap: AuthDbSnapshot): void {
  const apply = (s: AuthDbSnapshot): void => {
    const keepIds = new Set(s.users.map((u) => u.id));
    const currentRows = db.prepare('SELECT id FROM users ORDER BY id').all() as Array<{ id: number }>;
    for (const row of currentRows) {
      if (!keepIds.has(row.id)) db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
    }
    const updateStmt = db.prepare(
      'UPDATE users SET username = ?, password_hash = ?, is_active = ?, is_system = ? WHERE id = ?',
    );
    const insertStmt = db.prepare(
      'INSERT INTO users (id, username, password_hash, is_active, is_system) VALUES (?, ?, ?, ?, ?)',
    );
    const currentIdSet = new Set(currentRows.map((r) => r.id));
    for (const u of s.users) {
      if (currentIdSet.has(u.id)) {
        updateStmt.run(u.username, u.password_hash, u.is_active, u.is_system, u.id);
      } else {
        insertStmt.run(u.id, u.username, u.password_hash, u.is_active, u.is_system);
      }
    }
    if (s.authRequiredValue === null) {
      db.prepare("DELETE FROM app_config WHERE key = 'auth_required'").run();
    } else {
      db
        .prepare(
          "INSERT INTO app_config (key, value) VALUES ('auth_required', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        )
        .run(s.authRequiredValue);
    }
  };
  db.transaction(apply).immediate(snap);
}

const describe = (snap: AuthDbSnapshot): string =>
  `users=[${snap.users.map((u) => `${u.username}${u.is_system ? '(系统)' : ''}`).join(', ') || '∅'}]，auth_required=${snap.authRequiredValue ?? 'null'}`;

/**
 * 把快照写回 auth.db：BEGIN IMMEDIATE 一步拿写锁（撞锁就等，不升级），整段最多重试 RESTORE_ATTEMPTS 次，
 * 写完回查。仍写不进去才抛——抛的时候跑前快照还在盘上，下一轮套件卫生会接着还原。
 */
export async function restoreAuthDbSnapshot(
  snap: AuthDbSnapshot | null,
  opts: { label?: string } = {},
): Promise<void> {
  if (!snap || !fs.existsSync(snap.dbPath)) return;
  const label = opts.label ?? 'auth.db 还原';
  let lastErr: unknown;
  for (let attempt = 1; attempt <= RESTORE_ATTEMPTS; attempt += 1) {
    if (attempt > 1) await sleep(attempt * 1000);
    const db = new Database(snap.dbPath, { timeout: BUSY_TIMEOUT_MS });
    try {
      writeSnapshot(db, snap);
      const after = readAuthDbSnapshot(snap.dbPath);
      if (!sameState(snap, after)) {
        throw new Error(`${label}：写回后回查与快照不一致（${describe(after)}，快照为 ${describe(snap)}）`);
      }
      return;
    } catch (err) {
      lastErr = err;
      if (!isBusy(err)) throw err;
    } finally {
      db.close();
    }
  }
  throw new Error(
    `${label}：auth.db 持续被占用，${RESTORE_ATTEMPTS} 次重试后仍写不进去（${String((lastErr as Error | undefined)?.message ?? lastErr)}）。`
      + `跑前快照保留在 ${stashPathOf(snap.dbPath)}，下一轮套件起跑时的卫生会按它还原`,
  );
}

/** 写在前：把跑前快照原子落到实例 HOME（仅本人可读）。落不了盘就抛——调用方不得继续改实例。 */
export function stashAuthDbSnapshot(snap: AuthDbSnapshot): string {
  const file = stashPathOf(snap.dbPath);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(snap), { mode: 0o600 });
  fs.renameSync(tmp, file);
  return file;
}

/** 读回写在前的那份快照；没有就是 null。路径一律以当前实例为准，不信任文件里记的路径。 */
export function readStashedAuthDbSnapshot(dbPath: string): AuthDbSnapshot | null {
  const file = stashPathOf(dbPath);
  if (!fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<AuthDbSnapshot>;
  if (
    !Array.isArray(parsed.users) ||
    !parsed.users.every(
      (u) =>
        typeof u === 'object' && u !== null &&
        typeof u.id === 'number' &&
        typeof u.username === 'string' &&
        typeof u.password_hash === 'string' &&
        typeof u.is_active === 'number' &&
        typeof u.is_system === 'number',
    ) ||
    !(parsed.authRequiredValue === null || typeof parsed.authRequiredValue === 'string')
  ) {
    throw new Error(`跑前快照文件损坏，无法据它还原 auth.db：${file}`);
  }
  return { dbPath, users: parsed.users, authRequiredValue: parsed.authRequiredValue };
}

/** 还原成功后销掉写在前的那份快照。 */
export function clearAuthDbSnapshotStash(dbPath: string): void {
  fs.rmSync(stashPathOf(dbPath), { force: true });
}

/**
 * 套件起跑时的 auth 状态卫生（只在全套件卫生里调，不在单个 spec 的收尾里调）：
 * - 盘上留着写在前的快照 = 上一轮 N06 没还原完（进程被硬杀，或还原撞锁到上限）→ 按它还原，还原不了就抛；
 * - 没有快照却残留着本套件的测试账户 = 快照机制之前的老残留 → 不猜（认领会改写系统用户那一行，原样已无从
 *   得知），直接判红并给出修复指引；
 * - auth_required 开着却没有任何真实账户 = 走到哪都是首账户初始化屏，本套件没法跑 → 同样判红。
 */
export async function repairAuthDbState(log: (line: string) => void): Promise<void> {
  const dbPath = authDbPath();
  if (!dbPath) return;
  const tag = '套件卫生（auth.db）';
  const stashed = readStashedAuthDbSnapshot(dbPath);
  if (stashed) {
    log(`${tag}：盘上留着上一轮的跑前快照（${describe(stashed)}）——上一轮 N06 的还原没有完成，按它还原`);
    await restoreAuthDbSnapshot(stashed, { label: `${tag}：按跑前快照还原` });
    clearAuthDbSnapshotStash(dbPath);
    log(`${tag}：已按跑前快照还原并回查一致（${describe(stashed)}）`);
    return;
  }
  const current = readAuthDbSnapshot(dbPath);
  const stray = current.users.filter((u) => !u.is_system && u.username.startsWith(SUITE_TEST_USER_PREFIX));
  if (stray.length > 0) {
    throw new Error(
      `${tag}：隔离实例 auth.db 残留本套件的测试账户 [${stray.map((u) => u.username).join(', ')}]，且没有可据以还原的跑前快照。`
        + '它多半是原来的系统用户那一行被首账户初始化认领后的形态（同一行改写）：把这一行的 username 改回 local、'
        + 'password_hash 改成任意非 bcrypt 的 local-<hex>、is_system 改回 1；若是独立插入的一行则直接删除。',
    );
  }
  if (current.authRequiredValue === 'true' && !current.users.some((u) => !u.is_system && u.is_active)) {
    throw new Error(
      `${tag}：隔离实例开着 auth_required 却没有任何真实账户（当前 ${describe(current)}）——本套件按免登录运行，`
        + '这种状态下每个用例都会卡在首账户初始化屏。先把 auth_required 关回去再跑',
    );
  }
}
