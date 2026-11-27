import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import pty, { type IPty } from 'node-pty';
import { WebSocket, type RawData } from 'ws';

import { dvaEnsureCodexShim, dvaEnvForSession, dvaSourceRegistryService } from '@/modules/dva/index.js';
import { getConfigDir, parseIncomingJsonObject, stripAnsiSequences } from '@/shared/utils.js';

import { resolveInteractiveShellRequest, type DiscoveredShell } from './shell-discovery.service.js';

type ShellIncomingMessage = {
  type?: string;
  data?: string;
  cols?: number;
  rows?: number;
  projectPath?: string;
  sessionId?: string;
  hasSession?: boolean;
  provider?: string;
  initialCommand?: string;
  isPlainShell?: boolean;
  forceRestart?: boolean;
  bypassPermissions?: boolean;
  colorScheme?: string;
  /**
   * Plain-shell launch mode. Only 'interactive' is recognised: it turns the
   * plain-shell branch into a general-purpose terminal that spawns the shell
   * itself with no command arguments. Absent (or any other value) keeps the
   * historical one-shot `bash -c <command>` launch, unchanged.
   */
  mode?: string;
  /**
   * The shell an interactive plain session asks for, as a path or bare name
   * from the discovery endpoint. Honoured only when it resolves to a shell
   * this server discovered; anything else refuses the spawn.
   */
  shellId?: string;
  /**
   * Terminal v2 multi-tab: a client-generated tag (e.g. `t1`, `t2`) that
   * namespaces the interactive plain session key per TAB, so two tabs on the
   * same project + shell each get their own PTY. Absent (v1 single-session
   * clients) keeps the untagged key, and anything failing the safe pattern is
   * ignored, so a crafted tag can never collide with or impersonate a key.
   */
  interactiveTag?: string;
};

type ShellColorScheme = 'light' | 'dark';

/**
 * Builds the session-key suffix that namespaces an interactive plain session
 * by its shell: sanitized basename plus a short digest of the absolute path,
 * so /bin/bash and /usr/bin/bash get separate persistent sessions while the
 * same picker entry always reconnects to its own PTY.
 */
function interactiveShellSessionToken(shell: DiscoveredShell): string {
  const base =
    path
      .basename(shell.path)
      .replace(/\.[^.]*$/, '')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 24) || 'shell';
  const digest = crypto.createHash('sha256').update(path.resolve(shell.path)).digest('hex').slice(0, 8);
  return `${base}_${digest}`;
}

// A tab tag joins the plain_ session key, so it must never be able to rewrite
// the key's structure. Only a short alphanumeric run is accepted; anything
// else (empty, long, separators beyond -_) is treated as no tag at all.
const INTERACTIVE_TAG_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;

function readInteractiveTag(value: unknown): string {
  return typeof value === 'string' && INTERACTIVE_TAG_PATTERN.test(value) ? value : '';
}

type PtySessionEntry = {
  pty: IPty;
  ws: WebSocket | null;
  buffer: string[];
  timeoutId: NodeJS.Timeout | null;
  projectPath: string;
  sessionId: string | null;
  /**
   * Provider 线程 id（codex rollout / claude jsonl 的 resume id），供 codex 单写者接管
   * 按「projectPath + providerSessionId」双条件匹配持锁 PTY；新会话恒为 null。
   */
  providerSessionId: string | null;
  // The app theme a Claude CLI in this pty was launched for; null for any other
  // program. A running CLI keeps its launch-time colours, so a reattaching
  // client needs this, not its own current theme, to know if they differ.
  claudeColorScheme: ShellColorScheme | null;
};

const ptySessionsMap = new Map<string, PtySessionEntry>();
const PTY_SESSION_TIMEOUT = 30 * 60 * 1000;
const SHELL_URL_PARSE_BUFFER_LIMIT = 32768;
const TRAILING_URL_PUNCTUATION_REGEX = /[)\]}>.,;:!?]+$/;

function normalizeDetectedUrl(url: string): string | null {
  const cleanedUrl = url.trim().replace(TRAILING_URL_PUNCTUATION_REGEX, '');
  if (!cleanedUrl) {
    return null;
  }

  try {
    const parsedUrl = new URL(cleanedUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return null;
    }
    return parsedUrl.toString();
  } catch {
    return null;
  }
}

function extractUrlsFromText(value: string): string[] {
  const directMatches = value.match(/https?:\/\/[^\s<>"'`\\\x1b\x07]+/gi) ?? [];

  // Terminal width can split a URL across lines, so valid URL characters on
  // immediately following lines are joined before the URL is validated.
  const wrappedMatches: string[] = [];
  const urlContinuationPattern = /^[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+$/;
  const lines = value.split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex].trim();
    const startMatch = line.match(/https?:\/\/[^\s<>"'`\\\x1b\x07]+/i);
    if (!startMatch) {
      continue;
    }

    let combinedUrl = startMatch[0];
    let continuationIndex = lineIndex + 1;
    while (continuationIndex < lines.length) {
      const continuation = lines[continuationIndex].trim();
      if (!continuation || !urlContinuationPattern.test(continuation)) {
        break;
      }
      combinedUrl += continuation;
      continuationIndex += 1;
    }

    wrappedMatches.push(combinedUrl);
  }

  return Array.from(new Set([...directMatches, ...wrappedMatches]));
}

function shouldAutoOpenUrlFromOutput(value: string): boolean {
  const normalizedOutput = value.toLowerCase();
  return (
    normalizedOutput.includes("browser didn't open") ||
    normalizedOutput.includes('open this url') ||
    normalizedOutput.includes('continue in your browser') ||
    normalizedOutput.includes('press enter to open') ||
    normalizedOutput.includes('open_url:')
  );
}

type ShellWebSocketDependencies = {
  resolveProviderSessionId: (
    sessionId: string,
    provider: string,
  ) => string | null | undefined;
  spawnPty?: typeof pty.spawn;
};

/**
 * Reads a string field from untyped payloads and falls back when absent.
 */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Reads a boolean field from untyped payloads and falls back when absent.
 */
function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Reads a finite number field from untyped payloads and falls back when absent.
 */
function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Tells the client which app theme the Claude CLI in its pty was launched for,
 * so the Shell can suggest a restart once the app theme no longer matches it.
 * Clients that predate this frame ignore unknown frame types.
 */
function sendClaudeColorScheme(ws: WebSocket, colorScheme: ShellColorScheme | null): void {
  if (colorScheme && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'claude_theme', colorScheme }));
  }
}

/**
 * Reads the app theme the Shell tab is painted in. Older clients send none and
 * anything unexpected is ignored, which keeps the launch exactly as before.
 */
function readColorScheme(value: unknown): ShellColorScheme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/**
 * Parses incoming websocket shell messages and keeps processing safe when
 * malformed payloads are received.
 */
function parseShellMessage(rawMessage: RawData): ShellIncomingMessage | null {
  const payload = parseIncomingJsonObject(rawMessage);
  if (!payload) {
    return null;
  }

  return payload as ShellIncomingMessage;
}

const SAFE_SESSION_ID_PATTERN = /^[a-zA-Z0-9_.\-:]+$/;

function resolveResumeSessionId(
  message: ShellIncomingMessage,
  dependencies: ShellWebSocketDependencies
): string {
  const hasSession = readBoolean(message.hasSession);
  const sessionId = readString(message.sessionId);
  const provider = readString(message.provider, 'claude');

  if (!hasSession || !sessionId) {
    return '';
  }

  let resumeSessionId: string | null | undefined;
  try {
    resumeSessionId = dependencies.resolveProviderSessionId(sessionId, provider);
  } catch (error) {
    console.error('Failed to resolve provider session ID:', error);
    resumeSessionId = undefined;
  }

  const resolvedSessionId = resumeSessionId === undefined ? sessionId : resumeSessionId;
  if (!resolvedSessionId || !SAFE_SESSION_ID_PATTERN.test(resolvedSessionId)) {
    return '';
  }

  return resolvedSessionId;
}

type ShellLaunch = {
  command: string;
  /**
   * Whether the command starts a Claude CLI that paints in the app's colour
   * scheme, so a later theme toggle can be applied by restarting it.
   */
  claudeFollowsAppTheme: boolean;
};

/**
 * Resolves provider command line for plain shell and agent-backed shell modes.
 */
function buildShellCommand(
  message: ShellIncomingMessage,
  dependencies: ShellWebSocketDependencies,
  projectPath: string
): ShellLaunch {
  const hasSession = readBoolean(message.hasSession);
  const initialCommand = readString(message.initialCommand);
  const provider = readString(message.provider, 'claude');
  const resumeSessionId = resolveResumeSessionId(message, dependencies);
  const isPlainShell =
    readBoolean(message.isPlainShell) ||
    (!!initialCommand && !hasSession) ||
    provider === 'plain-shell';

  const otherProgram = (command: string): ShellLaunch => ({ command, claudeFollowsAppTheme: false });

  if (isPlainShell) {
    return otherProgram(initialCommand);
  }

  if (provider === 'cursor') {
    if (resumeSessionId) {
      return otherProgram(`cursor-agent --resume="${resumeSessionId}"`);
    }
    return otherProgram('cursor-agent');
  }

  if (provider === 'codex') {
    if (resumeSessionId) {
      // resume 失败兜底提示（2026-08-14 实锤：外部终端持锁/会话缺失时 || codex 静默开全新会话，
      // 用户误以为还在原会话操作——会话错位）。失败时先打印醒目提示再进新会话。
      if (os.platform() === 'win32') {
        return otherProgram(`codex resume "${resumeSessionId}"; if ($LASTEXITCODE -ne 0) { Write-Host "[DevAnyWhere] Could not resume this conversation - started a NEW session instead; history preserved. Restart to retry resume."; codex }`);
      }
      return otherProgram(`codex resume "${resumeSessionId}" || { echo; echo "[DevAnyWhere] Could not resume this conversation (it is open in another terminal or still shutting down) - started a NEW session instead; history preserved. Click Restart to retry resume."; codex; }`);
    }
    return otherProgram('codex');
  }

  if (provider === 'opencode') {
    if (resumeSessionId) {
      return otherProgram(`opencode --session "${resumeSessionId}"`);
    }
    return otherProgram(initialCommand || 'opencode');
  }

  // Launching with the flag is what unlocks "bypass permissions" in the CLI's
  // shift+tab permission-mode cycle; it cannot be enabled from inside a
  // session started without it.
  const bypassFlag = readBoolean(message.bypassPermissions)
    ? ' --dangerously-skip-permissions'
    : '';
  const theme = buildClaudeThemeLaunch(readColorScheme(message.colorScheme), projectPath);
  const launchFlags = `${bypassFlag}${theme.flag}`;
  if (resumeSessionId) {
    const command = os.platform() === 'win32'
      ? `claude --resume "${resumeSessionId}"${launchFlags}; if ($LASTEXITCODE -ne 0) { claude${launchFlags} }`
      : `claude --resume "${resumeSessionId}"${launchFlags} || claude${launchFlags}`;
    return { command, claudeFollowsAppTheme: theme.followsAppTheme };
  }
  if (initialCommand) {
    // A caller's own command (e.g. `claude /login`) is launched as given.
    return otherProgram(initialCommand);
  }
  return { command: `claude${launchFlags}`, claudeFollowsAppTheme: theme.followsAppTheme };
}

// Claude Code's built-in theme ids (the `/theme` picker of CLI 2.1.280). A
// `custom:<slug>` theme is valid too; any other value is ignored by the CLI.
const CLAUDE_THEME_IDS = new Set([
  'auto',
  'dark',
  'light',
  'dark-daltonized',
  'light-daltonized',
  'dark-ansi',
  'light-ansi',
]);

// Dark themes and their light counterparts. A light theme, `auto` (it asks the
// terminal for its background, which xterm answers from the live theme) or a
// custom theme is the user's own choice and is left alone.
const LIGHT_CLAUDE_THEME_BY_DARK_THEME = new Map([
  ['dark', 'light'],
  ['dark-daltonized', 'light-daltonized'],
  ['dark-ansi', 'light-ansi'],
]);

// The CLI refuses settings files over 2 MiB, so a bigger one holds no theme it
// would use. The legacy global config (`~/.claude.json`) is not a settings file
// and can grow to several MB; its cap is only there so a huge file is never
// pulled into the server's memory.
const MAX_CLAUDE_SETTINGS_FILE_BYTES = 2 * 1024 * 1024;
const MAX_CLAUDE_GLOBAL_CONFIG_FILE_BYTES = 64 * 1024 * 1024;

/**
 * Reads a config file only when it is a regular, non-empty file of sane size,
 * else returns null. The project can be a cloned repository whose
 * `.claude/settings.local.json` is a symlink to a FIFO or to a device such as
 * /dev/zero: reading one would stall the server's event loop or exhaust its
 * memory. `statSync` follows the symlink without opening the target. Empty
 * files are skipped too: they hold no theme, and kernel pseudo-files (procfs,
 * tracefs) report a size of 0 even when a read would block.
 */
function readRegularConfigFile(filePath: string, maxBytes = MAX_CLAUDE_SETTINGS_FILE_BYTES): string | null {
  try {
    const stats = fs.statSync(filePath);
    if (!stats.isFile() || stats.size === 0 || stats.size > maxBytes) {
      return null;
    }
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Reads the `theme` key of one Claude config file. A missing, unreadable,
 * special (FIFO, device) or unparsable file, or a value the CLI would reject,
 * counts as unset.
 */
function readClaudeThemeFile(filePath: string, maxBytes: number): string | null {
  const text = readRegularConfigFile(filePath, maxBytes);
  if (text === null) {
    return null;
  }
  try {
    const config: unknown = JSON.parse(text);
    const theme = config && typeof config === 'object' ? (config as Record<string, unknown>).theme : undefined;
    if (typeof theme !== 'string') {
      return null;
    }
    return CLAUDE_THEME_IDS.has(theme) || theme.startsWith('custom:') ? theme : null;
  } catch {
    return null;
  }
}

/**
 * Finds the theme Claude Code would start with in `projectPath`, read-only and
 * in the CLI's own order: local, project and user settings, then the legacy
 * global config key, then its "dark" default. Managed settings are not read:
 * they outrank `--settings`, so no flag could change their theme anyway.
 */
function resolveClaudeTheme(projectPath: string): string {
  const configDirOverride = process.env.CLAUDE_CONFIG_DIR;
  const configHome = configDirOverride || path.join(os.homedir(), '.claude');
  const legacyGlobalConfigPath = path.join(configHome, '.config.json');
  const configFiles: Array<[string, number]> = [
    [path.join(projectPath, '.claude', 'settings.local.json'), MAX_CLAUDE_SETTINGS_FILE_BYTES],
    [path.join(projectPath, '.claude', 'settings.json'), MAX_CLAUDE_SETTINGS_FILE_BYTES],
    [path.join(configHome, 'settings.json'), MAX_CLAUDE_SETTINGS_FILE_BYTES],
    [
      fs.existsSync(legacyGlobalConfigPath)
        ? legacyGlobalConfigPath
        : path.join(configDirOverride || os.homedir(), '.claude.json'),
      MAX_CLAUDE_GLOBAL_CONFIG_FILE_BYTES,
    ],
  ];

  for (const [filePath, maxBytes] of configFiles) {
    const theme = readClaudeThemeFile(filePath, maxBytes);
    if (theme) {
      return theme;
    }
  }
  return 'dark';
}

let hasLoggedThemeSettingsFileError = false;

/**
 * Returns a settings file that holds only `{"theme": theme}`, writing it when
 * it is missing or differs. It lives in the app's own data folder
 * (`getConfigDir()`, like the chat assets); the user's Claude config is never
 * written. The write goes through a temp file and a rename, so a CLI starting
 * at the same time never reads half a file. Returns null, and logs once, when
 * the file cannot be written (a read-only home, say): the launch then simply
 * goes ahead without a theme.
 */
function ensureClaudeThemeSettingsFile(theme: string): string | null {
  const contents = `${JSON.stringify({ theme })}\n`;
  let tempPath: string | null = null;
  try {
    const filePath = path.join(getConfigDir(), `claude-shell-theme-${theme}.json`);
    // Anything but the expected regular file is replaced; the rename never
    // opens what it replaces.
    if (readRegularConfigFile(filePath) !== contents) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      tempPath = `${filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tempPath, contents);
      fs.renameSync(tempPath, filePath);
    }
    return filePath;
  } catch (error) {
    if (tempPath) {
      // Asynchronous and unchecked: cleaning up must not throw into the launch.
      fs.rm(tempPath, { force: true }, () => undefined);
    }
    if (!hasLoggedThemeSettingsFileError) {
      hasLoggedThemeSettingsFileError = true;
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[WARN] Shell: cannot write the Claude theme settings file, launching without it: ${message}`);
    }
    return null;
  }
}

/**
 * Quotes one argument for the shell that runs the launch command. bash takes
 * everything between single quotes literally, so a `'` closes the quote, adds
 * an escaped one and reopens it. PowerShell (win32) single quotes are literal
 * too, backslashes included; a quote is doubled, and PowerShell also treats
 * the typographic single quotes as quote characters.
 */
function quoteShellArgument(value: string): string {
  if (os.platform() === 'win32') {
    return `'${value.replace(/['‘’‚‛]/g, '$&$&')}'`;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

type ClaudeThemeLaunch = {
  flag: string;
  /** Whether the CLI will paint in the app's colour scheme. */
  followsAppTheme: boolean;
};

/**
 * Claude Code paints its own colours in its own theme, dark by default, so in
 * a light Shell tab its prompt rows became dark bands. Only a light tab gets a
 * flag, and only when the user's theme is a dark one: it is swapped for the
 * matching light variant. `--settings` applies it to this launch only. It is
 * given a file path rather than inline JSON because PowerShell strips the
 * JSON's double quotes when it passes an argument to a native program.
 *
 * The CLI follows the app theme when it gets that flag, when a dark tab runs a
 * dark theme, and with `auto` (it asks the terminal, which xterm answers from
 * the live theme). A light or custom theme the user chose, or a flag that
 * could not be written, paints the same in either app theme, so restarting
 * after a toggle would change nothing.
 */
function buildClaudeThemeLaunch(colorScheme: ShellColorScheme | null, projectPath: string): ClaudeThemeLaunch {
  if (!colorScheme) {
    return { flag: '', followsAppTheme: false };
  }
  const userTheme = resolveClaudeTheme(projectPath);
  if (userTheme === 'auto') {
    return { flag: '', followsAppTheme: true };
  }
  const lightTheme = LIGHT_CLAUDE_THEME_BY_DARK_THEME.get(userTheme);
  if (!lightTheme) {
    return { flag: '', followsAppTheme: false };
  }
  if (colorScheme === 'dark') {
    return { flag: '', followsAppTheme: true };
  }
  const settingsPath = ensureClaudeThemeSettingsFile(lightTheme);
  return settingsPath
    ? { flag: ` --settings ${quoteShellArgument(settingsPath)}`, followsAppTheme: true }
    : { flag: '', followsAppTheme: false };
}

function readEnvValue(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const resolvedKey = Object.keys(env).find((envKey) => envKey.toLowerCase() === key.toLowerCase());
  return resolvedKey ? env[resolvedKey] : undefined;
}

function getPathEnvKey(env: NodeJS.ProcessEnv): string {
  return Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
}

function prioritizeUserNpmGlobalBin(env: NodeJS.ProcessEnv): { key: string; value: string | undefined } {
  const pathKey = getPathEnvKey(env);
  const currentPath = env[pathKey];
  if (!currentPath) {
    return { key: pathKey, value: currentPath };
  }

  const delimiter = path.delimiter;
  const pathEntries = currentPath.split(delimiter).filter(Boolean);
  const npmPrefix = readEnvValue(env, 'npm_config_prefix');
  const appData = readEnvValue(env, 'APPDATA');
  const candidates = [
    npmPrefix || '',
    npmPrefix ? path.join(npmPrefix, 'bin') : '',
    appData ? path.join(appData, 'npm') : '',
    path.join(os.homedir(), 'AppData', 'Roaming', 'npm'),
    path.join(os.homedir(), '.npm-global', 'bin'),
  ].filter(Boolean);

  const normalizedPathEntries = pathEntries.map((entry) => os.platform() === 'win32' ? entry.toLowerCase() : entry);
  const preferredEntries = candidates.filter((candidate, index) => {
    const normalizedCandidate = os.platform() === 'win32' ? candidate.toLowerCase() : candidate;
    return (
      candidates.indexOf(candidate) === index &&
      normalizedPathEntries.includes(normalizedCandidate)
    );
  });

  if (preferredEntries.length === 0) {
    return { key: pathKey, value: currentPath };
  }

  const normalizedPreferredEntries = preferredEntries.map((entry) =>
    os.platform() === 'win32' ? entry.toLowerCase() : entry
  );

  const value = [
    ...preferredEntries,
    ...pathEntries.filter((entry) => {
      const normalizedEntry = os.platform() === 'win32' ? entry.toLowerCase() : entry;
      return !normalizedPreferredEntries.includes(normalizedEntry);
    }),
  ].join(delimiter);

  return { key: pathKey, value };
}

/**
 * codex thread 单写者接管（2026-08-14 demo 实锤 -32600 already has an active writer）：
 * 按 app 会话路径 + provider 线程 id 双条件匹配，杀掉本服务器内持锁的 Shell PTY 并告知对端；
 * 返回杀掉的数量。rollout 文件持续落盘，历史不丢。
 * Consumed by this module's chat websocket service（chat 发送前预防接管）and by the spawn
 * path below（Shell 打开/重启时反向接管）.
 */
export function terminateShellSessionsHoldingThread(
  projectPath: string,
  providerSessionId: string | null
): number {
  if (!providerSessionId) {
    return 0;
  }
  let target: string;
  try {
    target = path.resolve(projectPath);
  } catch {
    return 0;
  }
  let terminated = 0;
  for (const [key, entry] of ptySessionsMap) {
    if (!entry.providerSessionId || entry.providerSessionId !== providerSessionId) {
      continue;
    }
    try {
      if (path.resolve(entry.projectPath) !== target) {
        continue;
      }
    } catch {
      continue;
    }
    if (entry.timeoutId) {
      clearTimeout(entry.timeoutId);
    }
    try {
      entry.pty.kill();
    } catch {
      // PTY 已退出
    }
    if (entry.ws && entry.ws.readyState === WebSocket.OPEN) {
      try {
        entry.ws.send(
          JSON.stringify({
            type: 'output',
            // 措辞双向中立（v2）：接管方可能是 Chat tab，也可能是另一台设备的 Shell。
            data: '\r\n\x1b[33m[DevAnyWhere] This conversation was taken over by another DevAnyWhere client; this terminal has been closed (history preserved). Reopen Shell to reconnect.\r\n\x1b[0m',
          })
        );
      } catch {
        // ws 已断
      }
    }
    ptySessionsMap.delete(key);
    terminated++;
  }
  return terminated;
}

/**
 * Builds the PATH the shell PTY runs with. Keeps the existing Windows npm
 * global hoist, then appends every version-manager bin dir agents commonly get
 * installed into (nvm, ~/.local, ~/.opencode, bun, cargo, ~/opt/node-*,
 * Homebrew) that actually exists on this machine. Appends at the END so the
 * user's own PATH priority is untouched, and never duplicates an entry.
 */
export function buildAgentCliPathEnv(
  env: NodeJS.ProcessEnv,
  homedir: string = os.homedir(),
): { key: string; value: string | undefined } {
  const prioritized = prioritizeUserNpmGlobalBin(env);
  const pathKey = prioritized.key;
  const entries = (prioritized.value ?? '').split(path.delimiter).filter(Boolean);
  const seen = new Set(
    entries.map((entry) => (os.platform() === 'win32' ? entry.toLowerCase() : entry)),
  );

  const candidates: string[] = [];
  const nvmVersionsDir = path.join(homedir, '.nvm', 'versions', 'node');
  try {
    const versions = fs.readdirSync(nvmVersionsDir).sort().reverse();
    if (versions.length > 0) {
      candidates.push(path.join(nvmVersionsDir, versions[0], 'bin'));
    }
  } catch {
    // nvm 未安装
  }
  candidates.push(
    path.join(homedir, '.local', 'bin'),
    path.join(homedir, '.opencode', 'bin'),
    path.join(homedir, '.bun', 'bin'),
    path.join(homedir, '.cargo', 'bin'),
  );
  // 非标准自解压前缀（实测形态：~/opt/node-v24.13.1-darwin-x64/bin）
  const homeOptDir = path.join(homedir, 'opt');
  try {
    const found = fs
      .readdirSync(homeOptDir)
      .filter((name) => name.startsWith('node-'))
      .sort()
      .reverse();
    if (found.length > 0) {
      candidates.push(path.join(homeOptDir, found[0], 'bin'));
    }
  } catch {
    // ~/opt 不存在
  }
  candidates.push('/opt/homebrew/bin', '/home/linuxbrew/.linuxbrew/bin');

  const appended: string[] = [];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) {
        continue;
      }
    } catch {
      continue;
    }
    const normalized = os.platform() === 'win32' ? candidate.toLowerCase() : candidate;
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    appended.push(candidate);
  }

  return { key: pathKey, value: [...entries, ...appended].join(path.delimiter) || prioritized.value };
}

/**
 * Used by this module's websocket gateway to connect the standalone Shell UI
 * to a retained PTY while keeping process lifecycle ownership on the server.
 */
export function handleShellConnection(
  ws: WebSocket,
  dependencies: ShellWebSocketDependencies
): void {
  console.log('[INFO] Shell websocket connected');

  let shellProcess: IPty | null = null;
  let ptySessionKey: string | null = null;
  let urlDetectionBuffer = '';
  const announcedAuthUrls = new Set<string>();

  ws.on('message', async (rawMessage) => {
    try {
      const data = parseShellMessage(rawMessage);
      if (!data?.type) {
        throw new Error('Invalid websocket payload');
      }

      if (data.type === 'init') {
        const projectPath = readString(data.projectPath, process.cwd());
        const sessionId = readString(data.sessionId) || null;
        const hasSession = readBoolean(data.hasSession);
        const provider = readString(data.provider, 'claude');
        const initialCommand = readString(data.initialCommand);
        const forceRestart = readBoolean(data.forceRestart);
        const colorScheme = readColorScheme(data.colorScheme);
        const isPlainShell =
          readBoolean(data.isPlainShell) ||
          (!!initialCommand && !hasSession) ||
          provider === 'plain-shell';

        // Interactive plain-shell branch (Terminal tab): mode === 'interactive'
        // on a plain-shell launch spawns the requested shell itself with no
        // command arguments — a general-purpose terminal, not a one-shot
        // command. Resolution happens before the session-key computation
        // because the key namespaces these sessions by shell.
        let interactiveShell: DiscoveredShell | null = null;
        if (isPlainShell && readString(data.mode) === 'interactive') {
          interactiveShell = resolveInteractiveShellRequest(readString(data.shellId));
          if (!interactiveShell) {
            ws.send(JSON.stringify({ type: 'error', message: 'Unsupported shell' }));
            return;
          }
        }

        urlDetectionBuffer = '';
        announcedAuthUrls.clear();

        const isLoginCommand =
          !!initialCommand &&
          (initialCommand.includes('setup-token') ||
            initialCommand.includes('cursor-agent login') ||
            initialCommand.includes('auth login'));

        const commandSuffix =
          isPlainShell && initialCommand
            ? `_cmd_${Buffer.from(initialCommand).toString('base64').slice(0, 16)}`
            : '';
        ptySessionKey = interactiveShell
          ? // The `plain_` prefix is a namespace disjoint from agent keys
            // (`${projectPath}_${sessionId...}`), so an interactive plain
            // session and an agent session on the same project coexist and
            // each reconnects to its own PTY. The tab tag (Terminal v2)
            // namespaces further per tab, so two tabs on the same shell are
            // two independent PTYs; untagged v1 clients keep the v1 key.
            `plain_${projectPath}_${interactiveShellSessionToken(interactiveShell)}${
              readInteractiveTag(data.interactiveTag) ? `_${readInteractiveTag(data.interactiveTag)}` : ''
            }`
          : `${projectPath}_${sessionId ?? 'default'}${commandSuffix}`;

        if (isLoginCommand || forceRestart) {
          const oldSession = ptySessionsMap.get(ptySessionKey);
          if (oldSession) {
            if (oldSession.timeoutId) {
              clearTimeout(oldSession.timeoutId);
            }
            oldSession.pty.kill();
            ptySessionsMap.delete(ptySessionKey);
          }
        }

        const existingSession =
          isLoginCommand || forceRestart ? null : ptySessionsMap.get(ptySessionKey);
        if (existingSession) {
          shellProcess = existingSession.pty;
          if (existingSession.timeoutId) {
            clearTimeout(existingSession.timeoutId);
            existingSession.timeoutId = null;
          }

          ws.send(
            JSON.stringify({
              type: 'output',
              data: '\x1b[36m[Reconnected to existing session]\x1b[0m\r\n',
            })
          );

          if (existingSession.buffer.length > 0) {
            existingSession.buffer.forEach((bufferedData) => {
              ws.send(
                JSON.stringify({
                  type: 'output',
                  data: bufferedData,
                })
              );
            });
          }

          existingSession.ws = ws;

          // The PTY still has the size of the terminal that started it, but this
          // client's terminal is new and may differ (window resized while the
          // Shell tab was closed, another device). Its earlier resize messages
          // arrived before this init and were dropped, so match the PTY to it
          // here. The resize also makes TUIs repaint after the replay above.
          const clientCols = readNumber(data.cols, 0);
          const clientRows = readNumber(data.rows, 0);
          if (
            Number.isInteger(clientCols) &&
            Number.isInteger(clientRows) &&
            clientCols > 0 &&
            clientRows > 0 &&
            (existingSession.pty.cols !== clientCols || existingSession.pty.rows !== clientRows)
          ) {
            existingSession.pty.resize(clientCols, clientRows);
          }
          sendClaudeColorScheme(ws, existingSession.claudeColorScheme);
          return;
        }

        const resolvedProjectPath = path.resolve(projectPath);
        try {
          const stats = fs.statSync(resolvedProjectPath);
          if (!stats.isDirectory()) {
            throw new Error('Not a directory');
          }
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid project path' }));
          return;
        }

        const safeSessionIdPattern = /^[a-zA-Z0-9_.\-:]+$/;
        if (sessionId && !safeSessionIdPattern.test(sessionId)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid session ID' }));
          return;
        }

        const { command: shellCommand, claudeFollowsAppTheme } = buildShellCommand(
          data,
          dependencies,
          resolvedProjectPath,
        );
        const resumeSessionId = resolveResumeSessionId(data, dependencies);
        const claudeColorScheme = claudeFollowsAppTheme ? colorScheme : null;
        const shell = interactiveShell
          ? interactiveShell.path
          : os.platform() === 'win32' ? 'powershell.exe' : 'bash';
        // The args array stays empty on the interactive branch: the shell is
        // spawned bare, with nothing for a crafted request to inject.
        const shellArgs = interactiveShell
          ? []
          : os.platform() === 'win32' ? ['-Command', shellCommand] : ['-c', shellCommand];
        const termCols = readNumber(data.cols, 80);
        const termRows = readNumber(data.rows, 24);
        const agentPathEnv = buildAgentCliPathEnv(process.env);
        // 决策 7-A：新 shell 打开前重新生成 codex shim（内嵌此刻解析到的真身路径 +
        // 默认 openai 来源的 --config 组；key 只经上面的 defaultEnvForFamily 进 PTY env）。
        // 有 shim 才把托管 bin 目录前置进 PATH；无来源/无真身时 shimDir 为 null，PATH
        // 保持不动（决策 6 零动作）。shim 失败永不抛错，绝不让 shell 打不开。
        const codexShimDir = dvaEnsureCodexShim().shimDir;

        // codex 单写者反向接管（2026-08-14 实锤：一台设备的 Shell resume 持锁后，另一台再开同会话
        // Shell → ptySessionKey 不一致 → map 复用失效 → 第二个 codex resume 撞 -32600 → || codex
        // 静默开全新会话）。spawn 前杀掉本服务器内其他持有同一线程的 Shell PTY 并等其释放
        // thread-writer 文件锁；本机其他终端（iTerm 等，管不到）持锁时由 resume 兜底提示文案兜底。
        if (provider === 'codex' && resumeSessionId) {
          try {
            const killed = terminateShellSessionsHoldingThread(projectPath, resumeSessionId);
            if (killed > 0) {
              console.log(`[DVA] codex 单写者反向接管：Shell 已关闭其他持有该会话的 PTY ×${killed}`);
              // 等被杀 PTY 释放 thread-writer 文件锁
              await new Promise((resolve) => setTimeout(resolve, 400));
            }
          } catch {
            // 接管失败不阻塞主流程
          }
        }

        const ptyEnv: NodeJS.ProcessEnv = {
            ...process.env,
            // 按族默认来源（model_sources 默认位）注入：新 shell 即备好 claude / opencode
            // CLI 的默认来源 env（openai 族含 OPENCODE_CONFIG）。默认先写、resume 三元组
            // 后写——dvaEnvForSession 保持优先；无登记来源时两个展开均为 {}，零动作。
            ...dvaSourceRegistryService.defaultEnvForFamily('anthropic'),
            ...dvaSourceRegistryService.defaultEnvForFamily('openai'),
            // resume 场景精确复用原会话的三元组（protectedAccess 门控，异常/新会话恒 {}）
            ...dvaEnvForSession(resumeSessionId),
            // 强制 claude 经典主屏渲染器（2.1.x alt-screen ?1049h + 全量鼠标捕获致 Web shell
            // 无法滚动，Mac/手机双端同症）；用户显式设置过该 env 时尊重用户
            ...(process.env.CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN === undefined
              ? { CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN: '1' }
              : {}),
            [agentPathEnv.key]: agentPathEnv.value,
            // shimDir 非 null 时前置托管 bin 目录：PTY 里裸敲 codex 先命中 shim，
            // 吃到默认 openai 来源的 --config 组；null 时整行展开为 {}，PATH 不动。
            // 前置对象是 buildAgentCliPathEnv 的组装结果（npm 全局/nvm/本地 bin
            // 追加全保留），不得从 process.env.PATH 重拼；键名沿用 agentPathEnv.key
            // （Windows 上是 'Path'，硬编码 'PATH' 会造重复键）——同键二次展开，
            // 覆盖上行原值。终审 Fix（whole-branch review）。
            ...(codexShimDir ? { [agentPathEnv.key]: `${codexShimDir}${path.delimiter}${agentPathEnv.value ?? ''}` } : {}),
            TERM: 'xterm-256color',
            COLORTERM: 'truecolor',
            FORCE_COLOR: '3',
            // rxvt's "foreground;background" palette indices (15 = white, 0 = black).
            // Programs that cannot query the terminal (vim, Claude Code's "auto"
            // theme before its OSC 11 reply arrives) read it to pick light or dark.
            ...(colorScheme ? { COLORFGBG: colorScheme === 'light' ? '0;15' : '15;0' } : {}),
        };
        // A general-purpose terminal must not inherit a production NODE_ENV:
        // it silently makes `npm install` skip devDependencies in the user's
        // shell (the same reasoning as the ported upstream buildShellEnv).
        // Agent launches keep the environment byte-identical to before.
        if (interactiveShell) {
          delete ptyEnv.NODE_ENV;
        }

        shellProcess = (dependencies.spawnPty ?? pty.spawn)(shell, shellArgs, {
          name: 'xterm-256color',
          cols: termCols,
          rows: termRows,
          cwd: resolvedProjectPath,
          env: ptyEnv,
        });

        ptySessionsMap.set(ptySessionKey, {
          pty: shellProcess,
          ws,
          buffer: [],
          timeoutId: null,
          projectPath,
          sessionId,
          providerSessionId: resumeSessionId || null,
          claudeColorScheme,
        });

        shellProcess.onData((chunk) => {
          if (!ptySessionKey) {
            return;
          }

          const session = ptySessionsMap.get(ptySessionKey);
          if (!session) {
            return;
          }

          if (session.buffer.length < 5000) {
            session.buffer.push(chunk);
          } else {
            session.buffer.shift();
            session.buffer.push(chunk);
          }

          if (session.ws && session.ws.readyState === WebSocket.OPEN) {
            let outputData = chunk;
            const cleanChunk = stripAnsiSequences(chunk);
            urlDetectionBuffer = `${urlDetectionBuffer}${cleanChunk}`.slice(-SHELL_URL_PARSE_BUFFER_LIMIT);

            outputData = outputData.replace(
              /OPEN_URL:\s*(https?:\/\/[^\s\x1b\x07]+)/g,
              '[INFO] Opening in browser: $1'
            );

            const emitAuthUrl = (detectedUrl: string, autoOpen = false) => {
              const normalizedUrl = normalizeDetectedUrl(detectedUrl);
              if (!normalizedUrl) {
                return;
              }

              const isNewUrl = !announcedAuthUrls.has(normalizedUrl);
              if (isNewUrl) {
                announcedAuthUrls.add(normalizedUrl);
                session.ws?.send(
                  JSON.stringify({
                    type: 'auth_url',
                    url: normalizedUrl,
                    autoOpen,
                  })
                );
              }
            };

            const normalizedDetectedUrls = extractUrlsFromText(urlDetectionBuffer)
              .map((url) => normalizeDetectedUrl(url))
              .filter((url): url is string => Boolean(url));

            const dedupedDetectedUrls = Array.from(new Set(normalizedDetectedUrls)).filter(
              (url, _, urls) =>
                !urls.some((otherUrl) => otherUrl !== url && otherUrl.startsWith(url))
            );

            dedupedDetectedUrls.forEach((url) => emitAuthUrl(url, false));

            if (
              shouldAutoOpenUrlFromOutput(cleanChunk) &&
              dedupedDetectedUrls.length > 0
            ) {
              const bestUrl = dedupedDetectedUrls.reduce((longest, current) =>
                current.length > longest.length ? current : longest
              );
              emitAuthUrl(bestUrl, true);
            }

            session.ws.send(
              JSON.stringify({
                type: 'output',
                data: outputData,
              })
            );
          }
        });

        shellProcess.onExit((exitCode) => {
          if (!ptySessionKey) {
            return;
          }

          const session = ptySessionsMap.get(ptySessionKey);
          if (session && session.pty !== shellProcess) {
            return;
          }

          if (session && session.ws && session.ws.readyState === WebSocket.OPEN) {
            // 127 = the spawned command itself was not found (POSIX). For a
            // provider-backed shell that means the agent CLI is missing from
            // the server's PATH — tell the user what to do instead of leaving
            // a bare exit code. Plain-shell 127 is the user's own typo: no hint.
            const notFoundHint =
              !isPlainShell && exitCode.exitCode === 127
                ? `\r\n\x1b[33m[DevAnyWhere] "${provider}" was not found on the server's PATH. Install it on this machine (or make it available on PATH) and click Restart.\x1b[0m\r\n`
                : '';
            session.ws.send(
              JSON.stringify({
                type: 'output',
                data: `\r\n\x1b[33mProcess exited with code ${exitCode.exitCode}${
                  exitCode.signal != null ? ` (${exitCode.signal})` : ''
                }\x1b[0m\r\n${notFoundHint}`,
              })
            );
          }

          if (session?.timeoutId) {
            clearTimeout(session.timeoutId);
          }

          ptySessionsMap.delete(ptySessionKey);
          shellProcess = null;
        });

        let welcomeMsg = `\x1b[36mStarting terminal in: ${projectPath}\x1b[0m\r\n`;
        if (!isPlainShell) {
          const providerName =
            provider === 'cursor'
              ? 'Cursor'
              : provider === 'codex'
                ? 'Codex'
                : provider === 'opencode'
                    ? 'OpenCode'
                  : 'Claude';
          welcomeMsg = hasSession && resumeSessionId
            ? `\x1b[36mResuming ${providerName} session ${resumeSessionId} in: ${projectPath}\x1b[0m\r\n`
            : `\x1b[36mStarting new ${providerName} session in: ${projectPath}\x1b[0m\r\n`;
        }

        ws.send(
          JSON.stringify({
            type: 'output',
            data: welcomeMsg,
          })
        );
        sendClaudeColorScheme(ws, claudeColorScheme);
        return;
      }

      if (data.type === 'close') {
        // Terminal v2 undo-close: the client held the tab in a client-side
        // reopen window and now asks for its PTY to be terminated right away,
        // instead of leaving it to idle out the full 30-minute reap timer.
        if (ptySessionKey) {
          const session = ptySessionsMap.get(ptySessionKey);
          // Only the socket that currently owns the PTY may terminate it — a
          // stale socket's close must never kill a session another socket has
          // already reattached to.
          if (session && session.ws === ws) {
            if (session.timeoutId) {
              clearTimeout(session.timeoutId);
            }
            try {
              session.pty.kill();
            } catch {
              // PTY 已退出
            }
            ptySessionsMap.delete(ptySessionKey);
          }
          // Clear the key so this socket's own close handler does not re-arm
          // the reap timer for a session that is already gone.
          ptySessionKey = null;
          shellProcess = null;
        }
        return;
      }

      if (data.type === 'input') {
        if (shellProcess) {
          shellProcess.write(readString(data.data));
        }
        return;
      }

      if (data.type === 'resize') {
        if (shellProcess) {
          shellProcess.resize(readNumber(data.cols, 80), readNumber(data.rows, 24));
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[ERROR] Shell WebSocket error:', message);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'output',
            data: `\r\n\x1b[31mError: ${message}\x1b[0m\r\n`,
          })
        );
      }
    }
  });

  ws.on('close', () => {
    if (!ptySessionKey) {
      return;
    }

    const session = ptySessionsMap.get(ptySessionKey);
    if (!session) {
      return;
    }

    // Mobile networks can deliver an old socket's close after its replacement
    // has attached. Only the socket that currently owns the PTY may detach it.
    if (session.ws !== ws) {
      return;
    }

    session.ws = null;
    if (session.timeoutId) {
      clearTimeout(session.timeoutId);
    }
    session.timeoutId = setTimeout(() => {
      // A reconnect may win just as this timer becomes runnable. Re-check the
      // active socket so a queued cleanup can never kill a reattached PTY.
      if (ptySessionsMap.get(ptySessionKey as string) !== session || session.ws !== null) {
        return;
      }

      session.pty.kill();
      ptySessionsMap.delete(ptySessionKey as string);
    }, PTY_SESSION_TIMEOUT);
  });

  ws.on('error', (error) => {
    console.error('[ERROR] Shell WebSocket error:', error);
  });
}
