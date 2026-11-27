import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Shell discovery and interactive-shell resolution for the Terminal tab.
 *
 * Discovery and resolution logic ported from the CloudCLI web-terminal
 * plugin's src/shell.ts (https://github.com/cloudcli-ai/cloudcli-plugin-terminal,
 * MIT). Only the discovery half was ported: this server's PTY launcher owns its
 * own environment assembly, so the plugin's buildShellEnv/resolveCwd half does
 * not apply here.
 *
 * The requested shell comes from the browser, so it is honoured only when it
 * resolves to a shell this server discovered — it is never spawned verbatim.
 * Upstream states the invariant this port keeps: a client can never turn the
 * picker into an arbitrary-exec channel.
 */

/** Shells we look for when building the picker, most-preferred first (upstream list). */
const POSIX_SHELL_CANDIDATES = [
  '/bin/zsh', '/usr/bin/zsh',
  '/bin/bash', '/usr/bin/bash', '/usr/local/bin/bash', '/opt/homebrew/bin/bash',
  '/usr/bin/fish', '/usr/local/bin/fish', '/opt/homebrew/bin/fish',
  '/bin/sh', '/usr/bin/sh',
];

/** Windows shells probed on PATH in preference order (upstream list). */
const WINDOWS_SHELL_CANDIDATES = ['pwsh.exe', 'powershell.exe', 'cmd.exe'];

/** One picker entry: the spawnable path and the human-facing basename. */
export type DiscoveredShell = {
  path: string;
  name: string;
};

/**
 * Used by the shell-discovery route (Terminal tab picker) and by the shell
 * websocket service, which validates an interactive plain session's requested
 * shell against this list before spawning it.
 */
export function listDiscoveredShells(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): DiscoveredShell[] {
  if (platform === 'win32') {
    const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path');
    const dirs = (pathKey ? env[pathKey] : undefined)?.split(path.delimiter).filter(Boolean) ?? [];
    const found: DiscoveredShell[] = [];
    for (const candidate of WINDOWS_SHELL_CANDIDATES) {
      for (const dir of dirs) {
        const full = path.join(dir, candidate);
        if (isExecutableFile(full)) {
          found.push({ path: full, name: candidate });
          break;
        }
      }
    }
    return found.length > 0 ? found : [{ path: 'powershell.exe', name: 'powershell.exe' }];
  }

  const seen = new Set<string>();
  const shells: DiscoveredShell[] = [];
  const add = (candidate: string | null | undefined): void => {
    if (!candidate || seen.has(candidate)) {
      return;
    }
    if (!isExecutableFile(candidate)) {
      return;
    }
    seen.add(candidate);
    shells.push({ path: candidate, name: path.basename(candidate) });
  };

  add(passwdShell());
  add(env.SHELL);
  for (const candidate of POSIX_SHELL_CANDIDATES) {
    add(candidate);
  }
  for (const candidate of readEtcShells()) {
    add(candidate);
  }

  return shells.length > 0 ? shells : [{ path: '/bin/sh', name: 'sh' }];
}

/**
 * Resolves an interactive plain session's requested shell to a discovered
 * entry. Accepted shapes: a path exactly as discovered (what the picker sends
 * back), or a bare name matching one discovered entry's `name`. Anything else
 * — an unknown path, a traversal, a name with separators — returns null and
 * the caller refuses the spawn.
 */
export function resolveInteractiveShellRequest(
  requested: string | null | undefined,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): DiscoveredShell | null {
  const shells = listDiscoveredShells(platform, env);
  if (shells.length === 0) {
    return null;
  }

  const candidate = typeof requested === 'string' ? requested.trim() : '';
  if (!candidate) {
    // No preference: the first discovered entry (the login shell where the
    // passwd database provides one, else the most-preferred candidate).
    return shells[0];
  }

  const exact = shells.find((shell) => shell.path === candidate);
  if (exact) {
    return exact;
  }

  const isBareName =
    !candidate.includes('/') &&
    !candidate.includes('\\') &&
    !path.isAbsolute(candidate);
  if (isBareName) {
    const normalizedName = platform === 'win32' ? candidate.toLowerCase() : candidate;
    return shells.find((shell) => {
      const shellName = platform === 'win32' ? shell.name.toLowerCase() : shell.name;
      return shellName === normalizedName;
    }) ?? null;
  }

  return null;
}

function isExecutableFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/** Reads /etc/shells, ignoring comments. Returns [] when unavailable. */
function readEtcShells(): string[] {
  try {
    return fs.readFileSync('/etc/shells', 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('/'));
  } catch {
    return [];
  }
}

/** The login shell recorded for this user in the passwd database, if any. */
function passwdShell(): string | null {
  try {
    const info = os.userInfo() as { shell?: string | null };
    return typeof info.shell === 'string' && info.shell.startsWith('/') ? info.shell : null;
  } catch {
    return null;
  }
}
