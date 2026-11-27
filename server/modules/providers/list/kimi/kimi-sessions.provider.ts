import fsSync from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

import { sessionsDb } from '@/modules/database/index.js';
import type { IProviderSessions } from '@/shared/interfaces.js';
import type {
  AnyRecord,
  FetchHistoryOptions,
  FetchHistoryResult,
  NormalizedMessage,
} from '@/shared/types.js';
import {
  createNormalizedMessage,
  generateMessageId,
  readObjectRecord,
  sliceTailPage,
} from '@/shared/utils.js';

const PROVIDER = 'kimi';

/**
 * One line of kimi's `session_index.jsonl` in the shape measured on a real
 * `$KIMI_CODE_HOME` (2026-11-06 spike): `sessionId` is the provider-native
 * `session_<uuid>` id, `sessionDir` the absolute directory holding the
 * session's artifacts, `workDir` the absolute project path the session ran in.
 */
export type KimiSessionIndexEntry = {
  sessionId: string;
  sessionDir: string;
  workDir: string;
};

/**
 * Parses one line of kimi's `session_index.jsonl`.
 *
 * Never throws: a line that is blank, truncated mid-write, not JSON, not an
 * object, or missing any of the three fields as a non-empty string is corrupt
 * and returns null so the caller can skip it and keep indexing the rest.
 * `sessionId` must carry the measured `session_` prefix — every other id
 * shape is not a kimi session id.
 *
 * Consumers: `KimiSessionSynchronizer` (full scans and watcher file events)
 * and `kimi-sessions.provider.test.ts`.
 */
export function parseKimiSessionIndex(indexJsonlLine: string): KimiSessionIndexEntry | null {
  const trimmed = indexJsonlLine.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const record = readObjectRecord(parsed);
  if (!record) {
    return null;
  }

  const sessionId = typeof record.sessionId === 'string' ? record.sessionId : '';
  const sessionDir = typeof record.sessionDir === 'string' ? record.sessionDir.trim() : '';
  const workDir = typeof record.workDir === 'string' ? record.workDir.trim() : '';

  if (!sessionId.startsWith('session_') || sessionId.length === 'session_'.length) {
    return null;
  }
  if (!sessionDir || !workDir) {
    return null;
  }

  return { sessionId, sessionDir, workDir };
}

/**
 * Reads the `agent.message.appended` wire events of one kimi transcript
 * (`agents/main/wire.jsonl`). Never throws: a missing, unreadable, or
 * half-written transcript yields the events read so far.
 *
 * Consumed by `KimiSessionsProvider.fetchHistory`.
 */
async function readKimiWireEvents(filePath: string): Promise<AnyRecord[]> {
  const events: AnyRecord[] = [];
  const stream = fsSync.createReadStream(filePath);
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });

  try {
    for await (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }

      try {
        const record = readObjectRecord(JSON.parse(trimmed));
        if (record && record.type === 'agent.message.appended') {
          events.push(record);
        }
      } catch {
        // A row can be half-written while the CLI streams the transcript.
      }
    }
  } catch {
    // Missing or unreadable transcript: return the events read so far.
  } finally {
    lines.close();
    stream.destroy();
  }

  return events;
}

/** The chat transcript file a kimi session directory keeps for its main agent. */
const WIRE_TRANSCRIPT_RELATIVE_PATH = path.join('agents', 'main', 'wire.jsonl');

/**
 * Kimi Code session reader.
 *
 * Reads the wire transcript under each `sessions/wd_<workspace>/session_<id>/` directory
 * (located through the DB row's `jsonl_path`, which the session synchronizer
 * records — the workspace directory name embeds a workDir hash the reader
 * cannot recompute). User and assistant turns are surfaced as text, the
 * model's `think` parts as thinking rows; tool rows are skipped — v1 renders
 * the conversation only.
 *
 * Consumers: `providerRegistry` (the sessions facet of `KimiProvider`),
 * reached through the session history and search services.
 */
export class KimiSessionsProvider implements IProviderSessions {
  /**
   * Resolves the transcript path of a session addressed by either its app id
   * or, when the caller only knows it, its provider-native id. Returns
   * undefined when no indexed row carries a transcript path yet — app-created
   * sessions gain one once the watcher notices the session directory.
   */
  private resolveTranscriptPath(sessionId: string, providerSessionId?: string): string | undefined {
    const byAppId = sessionsDb.getSessionById(sessionId);
    if (byAppId?.jsonl_path) {
      return byAppId.jsonl_path;
    }

    const byProviderId = providerSessionId
      ? sessionsDb.getSessionByProviderSessionId(providerSessionId)
      : sessionsDb.getSessionByProviderSessionId(sessionId);
    return byProviderId?.jsonl_path ?? undefined;
  }

  /**
   * Normalizes one persisted or live `agent.message.appended` wire event into
   * the shared transcript shape. Tool roles and non-message events produce
   * nothing. A missing timestamp degrades to "now", matching every provider.
   */
  private normalizeWireEvent(raw: AnyRecord, sessionId: string | null): NormalizedMessage[] {
    if (raw.type !== 'agent.message.appended') {
      return [];
    }

    const envelope = readObjectRecord(raw.message);
    const message = readObjectRecord(envelope?.message);
    if (!message) {
      return [];
    }

    const role = message.role === 'user' ? 'user' : message.role === 'assistant' ? 'assistant' : undefined;
    if (!role) {
      return [];
    }

    const parts = Array.isArray(message.content)
      ? message.content
      : typeof message.content === 'string' ? [{ text: message.content }] : [];
    const timestamp = typeof raw.time === 'number' && Number.isFinite(raw.time)
      ? new Date(raw.time).toISOString()
      : new Date().toISOString();

    const messages: NormalizedMessage[] = [];
    for (const part of parts) {
      const record = readObjectRecord(part);
      if (!record) {
        continue;
      }

      if (typeof record.think === 'string' && record.think.trim()) {
        messages.push(createNormalizedMessage({
          id: generateMessageId('kimi'),
          sessionId,
          timestamp,
          provider: PROVIDER,
          kind: 'thinking',
          content: record.think,
        }));
        continue;
      }

      if (typeof record.text === 'string' && record.text.trim()) {
        messages.push(createNormalizedMessage({
          id: generateMessageId('kimi'),
          sessionId,
          timestamp,
          provider: PROVIDER,
          kind: 'text',
          role,
          content: record.text,
        }));
      }
    }

    return messages;
  }

  /**
   * Maps one live kimi wire event onto the shared transcript shape.
   * Persisted history is normalized from the wire transcript in fetchHistory().
   */
  normalizeMessage(rawMessage: unknown, sessionId: string | null): NormalizedMessage[] {
    const raw = readObjectRecord(rawMessage);
    if (!raw) {
      return [];
    }

    return this.normalizeWireEvent(raw, sessionId);
  }

  /**
   * Loads a kimi wire transcript and returns its conversation turns under the
   * shared tail-page contract (offset 0 is the most recent page).
   */
  async fetchHistory(
    sessionId: string,
    options: FetchHistoryOptions = {},
  ): Promise<FetchHistoryResult> {
    const { limit = null, offset = 0 } = options;
    const transcriptPath = this.resolveTranscriptPath(sessionId, options.providerSessionId);

    if (!transcriptPath) {
      console.warn(`Kimi session transcript not found for session ${sessionId}`);
      return { messages: [], total: 0, hasMore: false, offset: 0, limit: null };
    }

    const normalized: NormalizedMessage[] = [];
    for (const event of await readKimiWireEvents(transcriptPath)) {
      normalized.push(...this.normalizeWireEvent(event, sessionId));
    }

    const normalizedOffset = Math.max(0, offset);
    const normalizedLimit = limit === null ? null : Math.max(0, limit);
    const { page, hasMore } = sliceTailPage(normalized, normalizedLimit, normalizedOffset);

    return {
      messages: page,
      total: normalized.length,
      hasMore,
      offset: normalizedOffset,
      limit: normalizedLimit,
    };
  }
}

/**
 * Path of a kimi session's main-agent transcript, relative to its session
 * directory. Consumed by the session synchronizer when it records a row's
 * `jsonl_path`.
 */
export function getKimiWireTranscriptPath(sessionDir: string): string {
  return path.join(sessionDir, WIRE_TRANSCRIPT_RELATIVE_PATH);
}
