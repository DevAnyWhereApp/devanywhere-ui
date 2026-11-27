import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { sessionsDb } from '@/modules/database/index.js';
import {
  getKimiWireTranscriptPath,
  parseKimiSessionIndex,
  type KimiSessionIndexEntry,
} from '@/modules/providers/list/kimi/kimi-sessions.provider.js';
import type { IProviderSessionSynchronizer } from '@/shared/interfaces.js';
import { normalizeSessionName, readObjectRecord, readOptionalString, readFileTimestamps } from '@/shared/utils.js';

const PROVIDER = 'kimi';
const SESSION_INDEX_FILE_NAME = 'session_index.jsonl';
const SESSIONS_DIRECTORY_NAME = 'sessions';
const WORKSPACE_DIRECTORY_PREFIX = 'wd_';
const SESSION_DIRECTORY_PREFIX = 'session_';
const SESSION_NAME_FALLBACK = 'Untitled Kimi Session';

type KimiSessionSynchronizerDependencies = {
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
};

/**
 * The fields this facet reads out of a session's `state.json` (measured key
 * names, 2026-11-06 spike): the display title, the working directory the
 * session ran in, and the epoch-millisecond timestamps kimi keeps on it.
 */
type KimiSessionState = {
  title?: string;
  cwd?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
};

/**
 * Reads every parseable entry of kimi's `session_index.jsonl`, skipping
 * corrupt lines. A missing or unreadable index means "no sessions indexed by
 * kimi itself" — directories are then only discoverable through watcher
 * events, never through a full scan.
 */
async function readKimiSessionIndexEntries(indexPath: string): Promise<KimiSessionIndexEntry[]> {
  const entries: KimiSessionIndexEntry[] = [];
  const stream = fsp.readFile(indexPath, 'utf8').catch(() => null);
  const content = await stream;
  if (content === null) {
    return entries;
  }

  for (const line of content.split(/\r?\n/)) {
    const entry = parseKimiSessionIndex(line);
    if (entry) {
      entries.push(entry);
    }
  }

  return entries;
}

/**
 * True when an index entry describes a `sessions/wd_<workspace>/session_<id>/` workspace
 * session — the only session kind this facet merges into the DB. kimi also
 * writes `wm_*` (managed) workspace directories whose index shape is the same;
 * they stay out of scope until a task pulls them in.
 */
function isWorkspaceSessionEntry(entry: KimiSessionIndexEntry): boolean {
  return path.basename(entry.sessionDir) === entry.sessionId
    && path.basename(path.dirname(entry.sessionDir)).startsWith(WORKSPACE_DIRECTORY_PREFIX)
    && entry.sessionId.startsWith(SESSION_DIRECTORY_PREFIX);
}

/**
 * Reads a session's `state.json` best-effort. A missing, unreadable, or
 * malformed state file is an empty record — the session is still indexed,
 * from directory metadata and the index's workDir.
 */
async function readKimiSessionState(sessionDir: string): Promise<KimiSessionState> {
  try {
    const content = await fsp.readFile(path.join(sessionDir, 'state.json'), 'utf8');
    const state = readObjectRecord(JSON.parse(content)) ?? {};
    const epochMs = (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isFinite(value) ? value : undefined;

    return {
      title: readOptionalString(state.title),
      cwd: readOptionalString(state.cwd),
      createdAtMs: epochMs(state.createdAt),
      updatedAtMs: epochMs(state.updatedAt),
    };
  } catch {
    return {};
  }
}

/** Converts kimi's epoch-millisecond timestamps to the DB's ISO form. */
const epochMsToIso = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : new Date(value).toISOString();

/**
 * Session indexer for kimi transcript artifacts.
 *
 * Drives off `$KIMI_CODE_HOME/session_index.jsonl` (one JSON line per session:
 * `sessionId`, `sessionDir`, `workDir`) and merges every
 * `sessions/wd_<workspace>/session_<id>/` workspace session into the DB with
 * `provider='kimi'` and `provider_session_id=sessionId`. `state.json` inside
 * each session directory supplies the display title and timestamps when it is
 * readable; the transcript path is recorded only while
 * `agents/main/wire.jsonl` exists, so a row whose transcript has not been
 * written yet is not pruned as an orphan.
 *
 * Consumers: `providerRegistry` (the sessionSynchronizer facet of
 * `KimiProvider`), reached through `sessionSynchronizerService` by the scan
 * loop and the sessions watcher.
 */
export class KimiSessionSynchronizer implements IProviderSessionSynchronizer {
  private readonly provider = PROVIDER;
  private readonly env: NodeJS.ProcessEnv;
  private readonly homedir: () => string;

  constructor(dependencies: KimiSessionSynchronizerDependencies = {}) {
    this.env = dependencies.env ?? process.env;
    this.homedir = dependencies.homedir ?? os.homedir;
  }

  /**
   * Resolves the kimi home directory: `KIMI_CODE_HOME` when the environment
   * points at one (the tests' seam; kimi's own override), else `~/.kimi-code`.
   */
  private resolveKimiHome(): string {
    const override = readOptionalString(this.env.KIMI_CODE_HOME);
    return override ?? path.join(this.homedir(), '.kimi-code');
  }

  /**
   * Scans `$KIMI_CODE_HOME/session_index.jsonl` and upserts each workspace
   * session into DB. `since` skips sessions whose `state.json` has not been
   * touched since the last scan boundary; sessions without a readable state
   * file always pass.
   */
  async synchronize(since?: Date): Promise<number> {
    const indexPath = path.join(this.resolveKimiHome(), SESSION_INDEX_FILE_NAME);
    const entries = await readKimiSessionIndexEntries(indexPath);

    let processed = 0;
    for (const entry of entries) {
      if (!isWorkspaceSessionEntry(entry)) {
        continue;
      }
      if (await this.indexSessionDirectory(entry.sessionId, entry.sessionDir, entry.workDir, since)) {
        processed += 1;
      }
    }

    return processed;
  }

  /**
   * Parses and upserts the one session a watcher-reported artifact belongs to,
   * resolved from the file's position under `sessions/wd_<workspace>/session_<id>/`.
   * Anything else (the index file itself, other kimi files, `wm_*` sessions)
   * returns null.
   */
  async synchronizeFile(filePath: string): Promise<string | null> {
    const sessionDir = this.resolveSessionDirectoryFromFile(filePath);
    if (!sessionDir) {
      return null;
    }

    const sessionId = path.basename(sessionDir);
    const workDir = await this.resolveWorkDirectory(sessionId, sessionDir);
    if (!workDir) {
      return null;
    }

    return this.indexSessionDirectory(sessionId, sessionDir, workDir, undefined);
  }

  /**
   * Maps a file path under the kimi home onto its enclosing
   * `sessions/wd_<workspace>/session_<id>/` directory, or null when the file does not sit
   * at least two levels inside the sessions root under a `wd_` workspace.
   */
  private resolveSessionDirectoryFromFile(filePath: string): string | null {
    const sessionsRoot = path.join(this.resolveKimiHome(), SESSIONS_DIRECTORY_NAME);
    const containingDirectory = path.dirname(path.resolve(filePath));
    const relative = path.relative(sessionsRoot, containingDirectory);
    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
      return null;
    }

    const segments = relative.split(path.sep);
    if (segments.length < 2) {
      return null;
    }

    const [workspaceDirectoryName, sessionDirectoryName] = segments;
    if (
      !workspaceDirectoryName.startsWith(WORKSPACE_DIRECTORY_PREFIX)
      || !sessionDirectoryName.startsWith(SESSION_DIRECTORY_PREFIX)
    ) {
      return null;
    }

    return path.join(sessionsRoot, workspaceDirectoryName, sessionDirectoryName);
  }

  /**
   * Resolves a session's working directory: the index entry's `workDir` when
   * the index carries the session, else `state.json`'s `cwd`. The index is
   * the authority (the spike's contract), state.json the fallback for a
   * session created after the last index flush.
   */
  private async resolveWorkDirectory(sessionId: string, sessionDir: string): Promise<string | undefined> {
    const indexPath = path.join(this.resolveKimiHome(), SESSION_INDEX_FILE_NAME);
    const entries = await readKimiSessionIndexEntries(indexPath);
    const indexed = entries.find((entry) => entry.sessionId === sessionId);
    if (indexed && isWorkspaceSessionEntry(indexed)) {
      return indexed.workDir;
    }

    return (await readKimiSessionState(sessionDir)).cwd;
  }

  /**
   * Upserts one session directory into DB and returns the app-facing session
   * id, or null when the session has nothing newer than `since`.
   */
  private async indexSessionDirectory(
    sessionId: string,
    sessionDir: string,
    workDir: string,
    since?: Date,
  ): Promise<string | null> {
    const state = await readKimiSessionState(sessionDir);

    let createdAt = epochMsToIso(state.createdAtMs);
    let updatedAt = epochMsToIso(state.updatedAtMs);
    if (createdAt === undefined || updatedAt === undefined) {
      const timestamps = await readFileTimestamps(sessionDir);
      createdAt = createdAt ?? timestamps.createdAt;
      updatedAt = updatedAt ?? timestamps.updatedAt;
    }

    if (since && updatedAt !== undefined && new Date(updatedAt).getTime() <= since.getTime()) {
      return null;
    }

    // Record the transcript path only while the file exists: an empty
    // session directory would otherwise be pruned as an orphan on the next
    // scan, because the row would point at a path that never appeared.
    let jsonlPath: string | null = null;
    try {
      if ((await fsp.stat(getKimiWireTranscriptPath(sessionDir))).isFile()) {
        jsonlPath = getKimiWireTranscriptPath(sessionDir);
      }
    } catch {
      // The transcript is written once the first turn runs.
    }

    return sessionsDb.createSession(
      sessionId,
      this.provider,
      workDir,
      normalizeSessionName(state.title, SESSION_NAME_FALLBACK),
      createdAt,
      updatedAt,
      jsonlPath,
    );
  }
}
