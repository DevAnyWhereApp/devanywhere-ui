import os from 'node:os';
import path from 'node:path';

import type { IProviderMcp } from '@/shared/interfaces.js';
import type {
  McpScope,
  ProviderMcpServer,
  UpsertProviderMcpServerInput,
} from '@/shared/types.js';
import { AppError, readJsonConfig, readObjectRecord, readOptionalString, readStringArray, readStringRecord } from '@/shared/utils.js';

type KimiProviderMcpDependencies = {
  /** Env seam for the `KIMI_CODE_HOME` override (kimi's own override; tests point it at a temp home). */
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
};

/**
 * Maps one raw `$KIMI_CODE_HOME/mcp.json` server entry onto the shared shape.
 *
 * The measured real file (developer machine, 2026-11-07 spike) keeps stdio
 * entries as `command`/`args` with no `type` field and remote entries as
 * `type: "http" | "sse"` + `url` (+ optional `headers`); anything that names
 * neither a command nor a url is not a server kimi could launch and is
 * dropped. Returns null for such entries so the caller skips them.
 */
function parseKimiMcpServerEntry(scope: McpScope, name: string, rawConfig: unknown): ProviderMcpServer | null {
  const config = readObjectRecord(rawConfig);
  if (!config) {
    return null;
  }

  const command = readOptionalString(config.command);
  if (command) {
    return {
      provider: 'kimi',
      name,
      scope,
      transport: 'stdio',
      command,
      args: readStringArray(config.args) ?? [],
      env: readStringRecord(config.env) ?? {},
    };
  }

  const url = readOptionalString(config.url);
  if (url) {
    return {
      provider: 'kimi',
      name,
      scope,
      transport: readOptionalString(config.type) === 'sse' ? 'sse' : 'http',
      url,
      headers: readStringRecord(config.headers) ?? {},
    };
  }

  return null;
}

/**
 * Parses the `mcpServers` envelope of one kimi mcp.json record into shared
 * server records. Never throws: a malformed envelope or entry is skipped, so
 * a half-edited config still lists the servers that parse.
 */
export function parseKimiMcpServers(rawConfig: unknown, scope: McpScope): ProviderMcpServer[] {
  const envelope = readObjectRecord(readObjectRecord(rawConfig)?.mcpServers);
  if (!envelope) {
    return [];
  }

  const servers: ProviderMcpServer[] = [];
  for (const [name, entry] of Object.entries(envelope)) {
    const server = parseKimiMcpServerEntry(scope, name, entry);
    if (server) {
      servers.push(server);
    }
  }
  return servers;
}

/**
 * Kimi MCP status facet — read-only by design.
 *
 * 【实测 2026-11-07 spike, real `kimi acp` 2.5.1 on this machine】 ACP sessions
 * load `$KIMI_CODE_HOME/mcp.json` natively: with one harmless stdio probe
 * server in a temp fixture home the agent reported and successfully called
 * `mcp__echo-probe__echo_probe` (returning ECHO_PROBE_OK); the same home
 * without the file reported NONE; re-adding the file restored the tool.
 * Cross-checking, the wire transcript records `mcp.tools_discovered` for the
 * probe server. So the agent already sees whatever the user's config says,
 * and an app-side `session/new` mcpServers injection would be a second,
 * divergent source of truth — v1 displays the files and never writes them
 * (the NO list also forbids writes into the kimi home).
 *
 * Scopes: `user` = `$KIMI_CODE_HOME/mcp.json` (default `~/.kimi-code`);
 * `project` = `<workspacePath>/.kimi-code/mcp.json`; `local` stays empty —
 * kimi has no third store (measured home layout).
 *
 * Consumers: `providerRegistry` (the mcp facet of `KimiProvider`), reached
 * through the MCP services that iterate every provider; the frontend write
 * entry is hidden by Task 7.
 */
export class KimiProviderMcp implements IProviderMcp {
  private readonly env: NodeJS.ProcessEnv;
  private readonly homedir: () => string;

  constructor(dependencies: KimiProviderMcpDependencies = {}) {
    this.env = dependencies.env ?? process.env;
    this.homedir = dependencies.homedir ?? os.homedir;
  }

  async listServers(options: { workspacePath?: string } = {}): Promise<Record<McpScope, ProviderMcpServer[]>> {
    const [user, project] = await Promise.all([
      this.listServersForScope('user'),
      this.listServersForScope('project', options),
    ]);
    return { user, local: [], project };
  }

  async listServersForScope(scope: McpScope, options: { workspacePath?: string } = {}): Promise<ProviderMcpServer[]> {
    if (scope === 'local') {
      return [];
    }
    const filePath = scope === 'user'
      ? path.join(this.resolveKimiHome(), 'mcp.json')
      : path.join(options.workspacePath ?? '', '.kimi-code', 'mcp.json');
    if (!options.workspacePath && scope === 'project') {
      return [];
    }
    // The dirty-JSON safe default is owned here, not by readJsonConfig (which
    // deliberately rethrows parse errors for existing files): a half-edited
    // mcp.json must degrade to an empty scope, never take the MCP listing
    // routes down.
    try {
      return parseKimiMcpServers(await readJsonConfig(filePath), scope);
    } catch {
      return [];
    }
  }

  async upsertServer(_input: UpsertProviderMcpServerInput): Promise<ProviderMcpServer> {
    throw this.readOnlyError('Adding');
  }

  async removeServer(_input: { name: string; scope?: McpScope; workspacePath?: string }): Promise<{
    removed: boolean;
    provider: 'kimi';
    name: string;
    scope: McpScope;
  }> {
    throw this.readOnlyError('Removing');
  }

  /**
   * kimi acp sessions load this file natively (spike evidence in the class
   * doc), so writing it from the app would race the user's own CLI edits;
   * v1 is display-only and the frontend hides the write entry.
   */
  private readOnlyError(verb: string): AppError {
    return new AppError(
      `${verb} Kimi MCP servers is not supported: kimi acp sessions load ~/.kimi-code/mcp.json natively, so Kimi MCP is display-only in DevAnyWhere. Edit the file with the kimi CLI instead.`,
      { code: 'KIMI_MCP_READ_ONLY', statusCode: 501 },
    );
  }

  /** `$KIMI_CODE_HOME`, else `~/.kimi-code` — the same seam every kimi facet resolves. */
  private resolveKimiHome(): string {
    const override = readOptionalString(this.env.KIMI_CODE_HOME);
    return override ?? path.join(this.homedir(), '.kimi-code');
  }
}
