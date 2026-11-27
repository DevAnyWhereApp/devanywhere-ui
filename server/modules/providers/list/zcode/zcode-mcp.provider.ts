import os from 'node:os';
import path from 'node:path';

import { McpProvider } from '@/modules/providers/shared/mcp/mcp.provider.js';
import type { McpScope, ProviderMcpServer, UpsertProviderMcpServerInput } from '@/shared/types.js';
import {
  AppError,
  readJsonConfig,
  readObjectRecord,
  readOptionalString,
  readStringArray,
  readStringRecord,
  writeJsonConfig,
} from '@/shared/utils.js';

/**
 * MCP facet for the ZCode provider: reads and writes the top-level `mcp` key of
 * `~/.zcode/cli/config.json` (user scope) and `<workspacePath>/.zcode/cli/config.json`
 * (project scope). Consumed by `zcode.provider.ts` (Task 6 assembly).
 */
export class ZcodeProviderMcp extends McpProvider {
  constructor() {
    super('zcode', ['user', 'project'], ['stdio', 'http', 'sse']);
  }

  /**
   * Resolves the config file a scope lives in: the user scope owns
   * `~/.zcode/cli/config.json`, the project scope the workspace-local
   * `<workspacePath>/.zcode/cli/config.json`. Both carry servers under the
   * top-level `mcp` key.
   */
  private configFilePath(scope: McpScope, workspacePath: string): string {
    if (scope === 'project') {
      return path.join(workspacePath, '.zcode', 'cli', 'config.json');
    }
    return path.join(os.homedir(), '.zcode', 'cli', 'config.json');
  }

  protected async readScopedServers(scope: McpScope, workspacePath: string): Promise<Record<string, unknown>> {
    const config = await readJsonConfig(this.configFilePath(scope, workspacePath));
    return readObjectRecord(config.mcp) ?? {};
  }

  protected async writeScopedServers(
    scope: McpScope,
    workspacePath: string,
    servers: Record<string, unknown>,
  ): Promise<void> {
    const filePath = this.configFilePath(scope, workspacePath);
    // Read-modify-write of the whole file, replacing only the `mcp` key: every
    // other top-level key keeps its content and position, because
    // JSON.stringify emits properties in insertion order.
    const config = await readJsonConfig(filePath);
    config.mcp = servers;
    await writeJsonConfig(filePath, config);
  }

  protected buildServerConfig(input: UpsertProviderMcpServerInput): Record<string, unknown> {
    if (input.transport === 'stdio') {
      if (!input.command?.trim()) {
        throw new AppError('command is required for stdio MCP servers.', {
          code: 'MCP_COMMAND_REQUIRED',
          statusCode: 400,
        });
      }

      return {
        type: 'stdio',
        command: input.command,
        args: input.args ?? [],
        env: input.env ?? {},
      };
    }

    if (!input.url?.trim()) {
      throw new AppError('url is required for http/sse MCP servers.', {
        code: 'MCP_URL_REQUIRED',
        statusCode: 400,
      });
    }

    return {
      type: input.transport,
      url: input.url,
      headers: input.headers ?? {},
    };
  }

  protected normalizeServerConfig(
    scope: McpScope,
    name: string,
    rawConfig: unknown,
  ): ProviderMcpServer | null {
    if (!rawConfig || typeof rawConfig !== 'object') {
      return null;
    }

    const config = rawConfig as Record<string, unknown>;
    if (typeof config.command === 'string') {
      return {
        provider: 'zcode',
        name,
        scope,
        transport: 'stdio',
        command: config.command,
        args: readStringArray(config.args),
        env: readStringRecord(config.env),
      };
    }

    if (typeof config.url === 'string') {
      const transport = readOptionalString(config.type) === 'sse' ? 'sse' : 'http';
      return {
        provider: 'zcode',
        name,
        scope,
        transport,
        url: config.url,
        headers: readStringRecord(config.headers),
      };
    }

    return null;
  }
}
