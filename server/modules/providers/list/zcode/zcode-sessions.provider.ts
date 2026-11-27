import fsSync from 'node:fs';

import Database from 'better-sqlite3';

import { parseFilesInputTag, parseImagesInputTag } from '@/shared/image-attachments.js';
import type { IProviderSessions } from '@/shared/interfaces.js';
import type { AnyRecord, FetchHistoryOptions, FetchHistoryResult, NormalizedMessage } from '@/shared/types.js';
import {
  createNormalizedMessage,
  generateMessageId,
  getZcodeDatabasePath,
  normalizeProviderTimestamp,
  readObjectRecord,
  readJsonRecord,
  readOptionalString,
  sliceTailPage,
  unwrapJsonStringLiteral,
} from '@/shared/utils.js';

const PROVIDER = 'zcode';

type ZcodeHistoryRow = {
  message_id: string;
  message_time_created: number | null;
  message_data: string | null;
  part_id: string | null;
  part_time_created: number | null;
  part_data: string | null;
};

type ZcodeTokenTotals = {
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
};

const openZcodeDatabase = (): Database.Database | null => {
  const dbPath = getZcodeDatabasePath();
  if (!fsSync.existsSync(dbPath)) {
    return null;
  }

  return new Database(dbPath, { readonly: true, fileMustExist: true });
};

/**
 * Lists a table's column names through `PRAGMA table_info`.
 *
 * 【实测】2026-11-07: on the live zcode database this returns `[]` for tables
 * that do not exist (no throw), so callers can degrade a missing or renamed
 * table to an empty result — the official zcode docs declare the schema NOT a
 * stable API.
 */
const readTableColumns = (db: Database.Database, table: string): Set<string> => {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return new Set(columns.map((column) => column.name));
};

const formatToolContent = (value: unknown): string => {
  if (value === undefined || value === null) {
    return '';
  }

  if (typeof value === 'string') {
    return value;
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const extractText = (value: unknown): string => {
  if (typeof value === 'string') {
    return unwrapJsonStringLiteral(value);
  }

  const record = readObjectRecord(value);
  const text = readOptionalString(record?.text)
    ?? readOptionalString(record?.content)
    ?? '';
  return unwrapJsonStringLiteral(text);
};

/**
 * Flattens the assistant payload of a zcode `result` stream event.
 *
 * 【实测】2026-11-07 (measured `zcode run` samples consumed by the runtime):
 * `response` arrives as a plain string, `{content:[{type:'text',text}]}`,
 * `{text}`, or `{message:{content}}`; usage may ride alongside on the event or
 * on the response object.
 */
const extractZcodeResponseText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value.trim();
  }

  const record = readObjectRecord(value);
  if (!record) {
    return '';
  }

  const content = record.content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        const partRecord = readObjectRecord(part);
        return partRecord && partRecord.type === 'text' ? readOptionalString(partRecord.text) ?? '' : '';
      })
      .join('')
      .trim();
  }

  const nestedContent = readObjectRecord(record.message)?.content;
  if (Array.isArray(nestedContent)) {
    return extractZcodeResponseText({ content: nestedContent });
  }

  return readOptionalString(record.text)?.trim() ?? '';
};

const buildZcodeTokenUsage = (totals: ZcodeTokenTotals | undefined): AnyRecord | undefined => {
  if (!totals) {
    return undefined;
  }

  // Cache creation tokens bill as prompt input, same as cache reads.
  const displayInputTokens = totals.inputTokens + totals.cacheCreationTokens + totals.cacheReadTokens;
  const used = displayInputTokens + totals.outputTokens + totals.reasoningTokens;
  if (used <= 0) {
    return undefined;
  }

  return {
    used,
    inputTokens: displayInputTokens,
    outputTokens: totals.outputTokens,
    breakdown: {
      input: displayInputTokens,
      output: totals.outputTokens,
    },
  };
};

/**
 * Sums per-turn token counters from zcode's `turn_usage` table.
 *
 * 【实测】2026-11-07: the live table carries `input_tokens`,
 * `output_tokens`, `reasoning_tokens`, `cache_creation_input_tokens`, and
 * `cache_read_input_tokens` per (session_id, turn_id). Missing table or
 * missing columns (older builds) degrade to `undefined`.
 */
const readZcodeTurnUsageTotals = (
  db: Database.Database,
  sessionId: string,
): ZcodeTokenTotals | undefined => {
  const columnNames = readTableColumns(db, 'turn_usage');
  const requiredColumns = [
    'session_id',
    'input_tokens',
    'output_tokens',
    'reasoning_tokens',
    'cache_creation_input_tokens',
    'cache_read_input_tokens',
  ];
  if (!requiredColumns.every((column) => columnNames.has(column))) {
    return undefined;
  }

  const row = db.prepare(`
    SELECT
      COALESCE(SUM(input_tokens), 0) AS inputTokens,
      COALESCE(SUM(output_tokens), 0) AS outputTokens,
      COALESCE(SUM(reasoning_tokens), 0) AS reasoningTokens,
      COALESCE(SUM(cache_creation_input_tokens), 0) AS cacheCreationTokens,
      COALESCE(SUM(cache_read_input_tokens), 0) AS cacheReadTokens
    FROM turn_usage
    WHERE session_id = ?
  `).get(sessionId) as ZcodeTokenTotals | undefined;

  if (!row) {
    return undefined;
  }

  return {
    inputTokens: Number(row.inputTokens ?? 0),
    outputTokens: Number(row.outputTokens ?? 0),
    reasoningTokens: Number(row.reasoningTokens ?? 0),
    cacheCreationTokens: Number(row.cacheCreationTokens ?? 0),
    cacheReadTokens: Number(row.cacheReadTokens ?? 0),
  };
};

/**
 * Aggregates per-assistant-message token counts from `message.data` JSON.
 *
 * Fallback for zcode builds without the `turn_usage` columns: the message
 * JSON carries `tokens.{input,output,reasoning}` plus `tokens.cache.{read,write}`
 * (same shape family as opencode). Missing or corrupt rows contribute zero.
 */
const aggregateZcodeMessageTokenTotals = (
  db: Database.Database,
  sessionId: string,
): ZcodeTokenTotals | undefined => {
  const columnNames = readTableColumns(db, 'message');
  if (!columnNames.has('session_id') || !columnNames.has('data')) {
    return undefined;
  }

  const rows = db.prepare('SELECT data FROM message WHERE session_id = ?').all(sessionId) as Array<{ data: string | null }>;

  const totals: ZcodeTokenTotals = {
    inputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    cacheCreationTokens: 0,
    cacheReadTokens: 0,
  };

  for (const row of rows) {
    const info = readJsonRecord(row.data);
    if (readOptionalString(info?.role) !== 'assistant') {
      continue;
    }

    const tokens = readObjectRecord(info?.tokens);
    if (!tokens) {
      continue;
    }

    totals.inputTokens += Number(tokens.input ?? 0);
    totals.outputTokens += Number(tokens.output ?? 0);
    totals.reasoningTokens += Number(tokens.reasoning ?? 0);
    const cache = readObjectRecord(tokens.cache);
    totals.cacheReadTokens += Number(cache?.read ?? 0);
    totals.cacheCreationTokens += Number(cache?.write ?? 0);
  }

  return totals;
};

/**
 * Sessions facet for the ZCode provider: normalizes live stream events and
 * loads history from ZCode's shared SQLite session database.
 *
 * `resolveEditAnchor` and `rewindSession` are intentionally unimplemented:
 * ZCode has no message-edit channel in v1 (the capability matrix reports
 * `supportsMessageEditing: false`, so the composer never asks).
 */
export class ZcodeProviderSessions implements IProviderSessions {
  /**
   * Normalizes live zcode `stream-json` runtime events into frontend messages.
   *
   * 【实测】2026-11-07: the CLI emits typed events — `result` carries the final
   * assistant payload, `turn.failed` / `unknown_error` carry
   * `payload.error.message`. Span-internal types (session.updated,
   * turn.started, model_request_*) have no honest UI kind in v1 and are
   * dropped, mirroring the runtime's own parser.
   */
  normalizeMessage(rawMessage: unknown, sessionId: string | null): NormalizedMessage[] {
    const raw = readObjectRecord(rawMessage);
    if (!raw) {
      return [];
    }

    const type = readOptionalString(raw.type);
    const eventSessionId = readOptionalString(raw.sessionId) ?? sessionId;
    const timestamp = normalizeProviderTimestamp(raw.time ?? raw.timestamp);
    const baseId = readOptionalString(raw.id) ?? generateMessageId('zcode');

    if (type === 'result') {
      const content = extractZcodeResponseText(raw.response ?? raw.text);
      if (!content.trim()) {
        return [];
      }

      return [createNormalizedMessage({
        id: baseId,
        sessionId: eventSessionId,
        timestamp,
        provider: PROVIDER,
        kind: 'text',
        role: 'assistant',
        content,
      })];
    }

    if (type === 'turn.failed' || type === 'unknown_error') {
      const payloadError = readObjectRecord(readObjectRecord(raw.payload)?.error);
      const content = readOptionalString(payloadError?.message)
        ?? readOptionalString(raw.message)
        ?? 'Unknown ZCode error';
      return [createNormalizedMessage({
        id: baseId,
        sessionId: eventSessionId,
        timestamp,
        provider: PROVIDER,
        kind: 'error',
        content,
      })];
    }

    return [];
  }

  /**
   * Loads ZCode history from the shared SQLite session database.
   *
   * 【实测】2026-11-07: turns live in `message` (role/timestamp/tokens JSON)
   * joined with `part` rows (`data.type` ∈ text | reasoning | tool |
   * step-start | step-finish | file | timeline | compaction). The plan brief
   * named `session_entry`/`part`, but live introspection shows `session_entry`
   * holds only runtime metadata (workspace checkpoints, model selections,
   * command facts) — no user-visible chat content — so history assembles from
   * `message`+`part` instead. The official zcode docs declare the schema NOT a
   * stable API, so every table is PRAGMA-guarded: missing tables or columns
   * degrade to an empty page, never a throw.
   */
  async fetchHistory(
    sessionId: string,
    options: FetchHistoryOptions = {},
  ): Promise<FetchHistoryResult> {
    const { limit = null, offset = 0 } = options;
    // ZCode's shared sqlite database keys messages by the provider-native
    // session id, not the app-facing id this method is addressed with.
    const providerSessionId = options.providerSessionId ?? sessionId;
    const db = openZcodeDatabase();
    if (!db) {
      return { messages: [], total: 0, hasMore: false, offset: 0, limit: null };
    }

    try {
      const messageColumns = readTableColumns(db, 'message');
      const partColumns = readTableColumns(db, 'part');
      const requiredMessageColumns = ['id', 'session_id', 'time_created', 'data'];
      const requiredPartColumns = ['id', 'message_id', 'session_id', 'time_created', 'data'];
      if (!requiredMessageColumns.every((column) => messageColumns.has(column))
        || !requiredPartColumns.every((column) => partColumns.has(column))) {
        return { messages: [], total: 0, hasMore: false, offset: 0, limit: null };
      }

      const rows = db.prepare(`
        SELECT
          m.id AS message_id,
          m.time_created AS message_time_created,
          m.data AS message_data,
          p.id AS part_id,
          p.time_created AS part_time_created,
          p.data AS part_data
        FROM message m
        LEFT JOIN part p
          ON p.session_id = m.session_id
         AND p.message_id = m.id
        WHERE m.session_id = ?
        ORDER BY
          COALESCE(m.time_created, 0),
          m.id,
          COALESCE(p.time_created, 0),
          p.id
      `).all(providerSessionId) as ZcodeHistoryRow[];

      const normalized = this.normalizeHistoryRows(rows, sessionId);
      const tokenUsage = buildZcodeTokenUsage(
        readZcodeTurnUsageTotals(db, providerSessionId)
          ?? aggregateZcodeMessageTokenTotals(db, providerSessionId),
      );

      const normalizedOffset = Math.max(0, offset);
      const normalizedLimit = limit === null ? null : Math.max(0, limit);
      const total = normalized.length;
      const { page, hasMore } = sliceTailPage(normalized, normalizedLimit, normalizedOffset);

      return {
        messages: page,
        total,
        hasMore,
        offset: normalizedOffset,
        limit: normalizedLimit,
        tokenUsage,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[ZcodeProvider] Failed to load session ${sessionId}:`, message);
      return { messages: [], total: 0, hasMore: false, offset: 0, limit: null };
    } finally {
      db.close();
    }
  }

  private normalizeHistoryRows(rows: ZcodeHistoryRow[], sessionId: string): NormalizedMessage[] {
    const normalized: NormalizedMessage[] = [];
    const emittedMessageErrors = new Set<string>();

    for (const row of rows) {
      const timestamp = normalizeProviderTimestamp(row.part_time_created ?? row.message_time_created);
      const baseId = `${row.message_id}_${row.part_id ?? normalized.length}`;
      const messageInfo = readJsonRecord(row.message_data);
      if (!messageInfo) {
        // Corrupt message rows cannot be attributed to a role, so their parts
        // are skipped rather than rendered as assistant content.
        continue;
      }
      const messageRole = readOptionalString(messageInfo.role);

      if (
        messageRole === 'assistant'
        && messageInfo.error != null
        && !emittedMessageErrors.has(row.message_id)
      ) {
        emittedMessageErrors.add(row.message_id);
        normalized.push(createNormalizedMessage({
          id: `${baseId}_error`,
          sessionId,
          timestamp,
          provider: PROVIDER,
          kind: 'error',
          content: formatToolContent(messageInfo.error),
        }));
      }

      if (!row.part_id) {
        continue;
      }

      const partData = readJsonRecord(row.part_data);
      if (!partData) {
        // Corrupt part rows (invalid JSON) are skipped, not fabricated.
        continue;
      }
      const partType = readOptionalString(partData.type);
      if (!partType) {
        continue;
      }

      if (partType === 'text') {
        const rawContent = extractText(partData);
        // User prompts sent with attachments carry an <images_input> path
        // list; strip it for display and surface the paths as images.
        const parsedImages = messageRole === 'user'
          ? parseImagesInputTag(rawContent)
          : { text: rawContent, attachments: [] };
        const parsedFiles = messageRole === 'user'
          ? parseFilesInputTag(parsedImages.text)
          : { text: rawContent, attachments: [] };
        if (
          parsedFiles.text.trim()
          || parsedImages.attachments.length > 0
          || parsedFiles.attachments.length > 0
        ) {
          normalized.push(createNormalizedMessage({
            id: baseId,
            sessionId,
            timestamp,
            provider: PROVIDER,
            kind: 'text',
            role: messageRole === 'user' ? 'user' : 'assistant',
            content: parsedFiles.text,
            images: parsedImages.attachments.length > 0 ? parsedImages.attachments : undefined,
            files: parsedFiles.attachments.length > 0 ? parsedFiles.attachments : undefined,
          }));
        }
        continue;
      }

      if (partType === 'reasoning') {
        const content = extractText(partData);
        if (content.trim()) {
          normalized.push(createNormalizedMessage({
            id: baseId,
            sessionId,
            timestamp,
            provider: PROVIDER,
            kind: 'thinking',
            content,
          }));
        }
        continue;
      }

      if (partType === 'tool') {
        const state = readObjectRecord(partData.state) ?? {};
        const status = readOptionalString(state.status);
        const toolMessage = createNormalizedMessage({
          id: baseId,
          sessionId,
          timestamp,
          provider: PROVIDER,
          kind: 'tool_use',
          toolName: readOptionalString(partData.tool) ?? 'Tool',
          toolInput: state.input ?? partData.input ?? {},
          toolId: readOptionalString(partData.callID) ?? row.part_id,
        });

        if (status === 'completed' || status === 'error') {
          toolMessage.toolResult = {
            content: formatToolContent(state.output ?? state.error),
            isError: status === 'error',
          };
        }

        normalized.push(toolMessage);
        continue;
      }

      if (partType === 'step-finish') {
        normalized.push(createNormalizedMessage({
          id: baseId,
          sessionId,
          timestamp,
          provider: PROVIDER,
          kind: 'stream_end',
        }));
        continue;
      }

      // 【实测】2026-11-07: `step-start` is a model-step lifecycle marker, and
      // `file` parts carry `zcode-artifact://` URIs that this app cannot
      // resolve client-side; `timeline`/`compaction` are lifecycle bookkeeping.
      // None has an honest UI kind in v1, so they are skipped rather than
      // fabricated into the transcript.
    }

    return normalized;
  }
}
