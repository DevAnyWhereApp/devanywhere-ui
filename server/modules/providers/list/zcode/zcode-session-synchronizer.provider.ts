import fsSync from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';

import { sessionsDb } from '@/modules/database/index.js';
import type { IProviderSessionSynchronizer } from '@/shared/interfaces.js';
import {
  getZcodeDatabasePath,
  normalizeProviderTimestamp,
  normalizeSessionName,
  readJsonRecord,
  readOptionalString,
  unwrapJsonStringLiteral,
} from '@/shared/utils.js';

const ZCODE_DATABASE_FILENAME = 'db.sqlite';

type ZcodeSessionRow = {
  id: string;
  directory: string | null;
  path: string | null;
  title: string | null;
  parent_id: string | null;
  time_created: number | null;
  time_updated: number | null;
  time_archived: number | null;
  time_deleted: number | null;
};

type SynchronizeRowsResult = {
  processed: number;
  firstSessionId: string | null;
};

type ZcodeChildSessionRow = {
  id: string;
};

/**
 * Session indexer for ZCode's SQLite-backed session store.
 */
export class ZcodeSessionSynchronizer implements IProviderSessionSynchronizer {
  private readonly provider = 'zcode' as const;
  private childSessionsReconciled = false;

  /**
   * Scans ZCode's shared db.sqlite and upserts active sessions into DB.
   */
  async synchronize(since?: Date): Promise<number> {
    // The first provider-wide scan also reconciles child rows indexed by
    // older versions.
    const result = this.synchronizeRows(since, undefined, !this.childSessionsReconciled);
    return result.processed;
  }

  /**
   * Handles watcher changes for db.sqlite; every other file is ignored.
   */
  async synchronizeFile(filePath: string): Promise<string | null> {
    if (path.basename(filePath) !== ZCODE_DATABASE_FILENAME) {
      return null;
    }

    const result = this.synchronizeRows(undefined, 1);
    return result.firstSessionId;
  }

  private synchronizeRows(
    since?: Date,
    limit?: number,
    pruneChildSessions = false,
  ): SynchronizeRowsResult {
    const dbPath = getZcodeDatabasePath();
    if (!fsSync.existsSync(dbPath)) {
      return { processed: 0, firstSessionId: null };
    }

    const db = new Database(dbPath, { readonly: true, fileMustExist: true });
    try {
      const rows = this.readSessionRows(db);

      if (pruneChildSessions) {
        this.pruneChildSessions(db);
        this.childSessionsReconciled = true;
      }

      const sinceMillis = since?.getTime() ?? null;
      const candidates = rows
        .filter((row) => !row.parent_id)
        .filter((row) => !row.time_archived)
        .filter((row) => !row.time_deleted)
        .filter((row) => sinceMillis === null
          || Math.max(row.time_updated ?? 0, row.time_created ?? 0) >= sinceMillis)
        .sort((left, right) =>
          (right.time_updated ?? right.time_created ?? 0) - (left.time_updated ?? left.time_created ?? 0)
          || right.id.localeCompare(left.id));

      let processed = 0;
      let firstSessionId: string | null = null;
      for (const row of limit ? candidates.slice(0, limit) : candidates) {
        const indexedSessionId = this.upsertSession(row);
        if (!indexedSessionId) {
          continue;
        }

        if (!firstSessionId) {
          firstSessionId = indexedSessionId;
        }
        processed += 1;
      }

      return { processed, firstSessionId };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn('[ZcodeProvider] Failed to synchronize sessions:', message);
      return { processed: 0, firstSessionId: null };
    } finally {
      db.close();
    }
  }

  /**
   * Reads session rows with every column beyond `id` optional.
   *
   * 【实测】2026-11-07: zcode's own docs declare the sqlite schema NOT a
   * stable API, and live values show `parent_id`/`time_archived`/`time_deleted`
   * stored as empty strings rather than NULL — so presence filters run on the
   * JS side (empty string is falsy) and unknown columns degrade to `undefined`
   * instead of failing the whole scan.
   */
  private readSessionRows(db: Database.Database): ZcodeSessionRow[] {
    const columns = db.prepare('PRAGMA table_info(session)').all() as Array<{ name: string }>;
    const columnNames = new Set(columns.map((column) => column.name));
    if (!columnNames.has('id')) {
      return [];
    }

    const selectColumns = ['id', 'directory', 'path', 'title', 'parent_id', 'time_created', 'time_updated', 'time_archived', 'time_deleted']
      .filter((column) => columnNames.has(column));
    const rows = db.prepare(`SELECT ${selectColumns.join(', ')} FROM session`).all() as ZcodeSessionRow[];
    return rows.map((row) => ({
      ...row,
      // Empty-string defaults and NULLs must both read as "not set".
      directory: row.directory || null,
      path: row.path || null,
      title: row.title || null,
      parent_id: row.parent_id || null,
      time_archived: row.time_archived || null,
      time_deleted: row.time_deleted || null,
    }));
  }

  private pruneChildSessions(db: Database.Database): void {
    const childSessions = db.prepare(`
      SELECT id
      FROM session
      WHERE parent_id IS NOT NULL
        AND parent_id != ''
    `).all() as ZcodeChildSessionRow[];

    for (const childSession of childSessions) {
      sessionsDb.deleteSessionByProviderSessionId(childSession.id, this.provider);
    }
  }

  private upsertSession(row: ZcodeSessionRow): string | null {
    const sessionId = readOptionalString(row.id);
    const projectPath = readOptionalString(row.directory) ?? readOptionalString(row.path);
    if (!sessionId || !projectPath) {
      return null;
    }

    const fallbackTitle = 'Untitled ZCode Session';
    const pendingAppSession = sessionsDb.getSessionByProviderSessionId(sessionId)
      ?? sessionsDb.getSessionById(sessionId)
      ?? sessionsDb.findLatestPendingAppSession(this.provider, projectPath);
    if (pendingAppSession && !pendingAppSession.provider_session_id) {
      // Slow networks can let the sqlite watcher index db.sqlite before the
      // runtime reports its provider id back through the websocket mapping.
      // Bind that id to the fresh app row first so the watcher does not create
      // a temporary provider-id sidebar entry for the same session.
      sessionsDb.assignProviderSessionId(pendingAppSession.session_id, sessionId);
    }

    // App-created sessions are keyed by an app id, so disk-discovered provider
    // ids must be resolved through the provider-id mapping first.
    const existingSession = sessionsDb.getSessionByProviderSessionId(sessionId)
      ?? sessionsDb.getSessionById(sessionId);
    const existingName = existingSession?.custom_name;

    let nextName: string | undefined;
    if (existingName && existingName !== fallbackTitle) {
      nextName = existingName;
    } else {
      nextName = readOptionalString(row.title) ?? this.readFirstUserText(sessionId);
    }

    // ZCode stores every session in one shared sqlite database, so jsonl_path
    // must stay null to avoid deleting db.sqlite when one app session is
    // removed. Return the canonical stored row id so watcher-triggered sidebar
    // updates stay on the app session once provider_session_id has been mapped.
    return sessionsDb.createSession(
      sessionId,
      this.provider,
      projectPath,
      normalizeSessionName(nextName, fallbackTitle),
      normalizeProviderTimestamp(row.time_created),
      normalizeProviderTimestamp(row.time_updated ?? row.time_created),
      null,
    );
  }

  /**
   * Reads the first user prompt of a session as a derived sidebar title.
   *
   * 【实测】2026-11-07: zcode persists text parts as plain strings (unlike
   * opencode's JSON string literals); `unwrapJsonStringLiteral` stays in the
   * read path so a future re-encoding cannot surface quoted titles. Every
   * failure mode here — missing tables, missing columns, corrupt JSON —
   * degrades to `undefined`.
   */
  private readFirstUserText(sessionId: string): string | undefined {
    const dbPath = getZcodeDatabasePath();
    if (!fsSync.existsSync(dbPath)) {
      return undefined;
    }

    let db: Database.Database | null = null;
    try {
      db = new Database(dbPath, { readonly: true, fileMustExist: true });
      // Candidate rows are filtered in JS rather than with json_extract in SQL:
      // SQLite does not guarantee predicate evaluation order, so one corrupt
      // data blob anywhere in the join would abort the whole query with
      // "malformed JSON". Reading raw rows and parsing defensively keeps the
      // title fallback alive on databases with corrupt rows.
      const rows = db.prepare(`
        SELECT
          m.data AS message_data,
          p.data AS part_data
        FROM message m
        INNER JOIN part p
          ON p.session_id = m.session_id
         AND p.message_id = m.id
        WHERE m.session_id = ?
        ORDER BY COALESCE(m.time_created, 0), COALESCE(p.time_created, 0)
      `).all(sessionId) as Array<{ message_data: string | null; part_data: string | null }>;

      for (const row of rows) {
        const messageInfo = readJsonRecord(row.message_data);
        if (readOptionalString(messageInfo?.role) !== 'user') {
          continue;
        }

        const partInfo = readJsonRecord(row.part_data);
        if (readOptionalString(partInfo?.type) !== 'text') {
          continue;
        }

        const text = readOptionalString(partInfo?.text);
        if (text !== undefined) {
          return unwrapJsonStringLiteral(text);
        }
      }

      return undefined;
    } catch {
      return undefined;
    } finally {
      db?.close();
    }
  }
}
