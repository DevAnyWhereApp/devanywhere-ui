import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';

import brand from './brand.js';

/**
 * Where the component comes from, how it is verified, and how a completed tree
 * becomes the one that runs — one implementation for every consumer inside this
 * repository.
 *
 * The same sequence exists a third time in the desktop host's manager
 * (`APP/manager/src/install.js`), deliberately: the host must install the
 * component before any component code exists to run, so it cannot import this
 * module. That copy is the bootstrap; this one serves the two consumers that do
 * run component code — the Electron shell (`electron/localServer.js`) and the
 * standalone CLI (`server/modules/cli/`). Both read the *same* manifest URL
 * (`brand.componentManifestUrl`), which is the point: two consumers assembling
 * their own download URL from their own assumptions is how they end up
 * disagreeing about where the same artifact lives.
 *
 * Two properties are load-bearing and are why the order below is not negotiable:
 *
 *   1. **A tree is either complete or invisible.** The archive is downloaded,
 *      verified and unpacked in a staging directory, and only the finished tree is
 *      renamed into `<installRoot>/<version>/`. Extracting over the install
 *      directory instead would leave a half-written tree that *looks* installed
 *      (the archive carries its own `.installed.json`), which presents as a
 *      component that installs cleanly and dies at first use.
 *   2. **The manifest's digest is the authority.** No digest, no install: an
 *      artifact entry without a `sha256` is treated as absent, never as "skip
 *      verification".
 *
 * Layout, for every consumer:
 *
 *   <stateRoot>/server/<version>/dist-server/server/index.js
 *
 * `stateRoot` is `DEVANYWHERE_HOME` when the host declared one, and
 * `~/.devanywhere` otherwise — the same root the component keeps its own state
 * in, so an install and the state it writes can never end up in two places.
 */

/** Manifest component name. Fixed by `scripts/release/runtime-profile.json`. */
const COMPONENT_NAME = 'workbench';

/** Entry point inside an installed component tree (`runtime-profile.json` → `entry`). */
const COMPONENT_ENTRY = 'dist-server/server/index.js';

/** Manifest schema this build can read. A newer schema is refused, not guessed at. */
const MANIFEST_SCHEMA = 1;

/** Bookkeeping file that rate-limits the background update check. */
const UPDATE_CHECK_FILE = 'last-update-check.json';

/** Six hours between background checks, matching the host's own interval. */
const UPDATE_CHECK_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_MANIFEST_BYTES = 1 << 20;
const INSTALL_MARKER = '.installed.json';

// Plain HTTP is accepted only for the loopback interface, which is what lets the
// tests exercise a real download against a local server without a certificate.
// Anywhere else the transport must be HTTPS: the digest check would catch a naive
// substitution, but trusting the wire is not a decision worth making when HTTPS
// costs nothing here.
const LOCAL_DOWNLOAD_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Maps a Node platform name to the manifest's short vocabulary.
 */
function mapPlatform(platform = process.platform) {
  if (platform === 'darwin' || platform === 'mac') return 'mac';
  if (platform === 'win32' || platform === 'win') return 'win';
  return 'linux';
}

/**
 * Maps a Node architecture name to the manifest's vocabulary. Anything that is
 * not arm64 is x64, exactly as the release pipeline publishes it.
 */
function mapArch(arch = process.arch) {
  return arch === 'arm64' ? 'arm64' : 'x64';
}

/** The manifest key this machine is addressed by, e.g. `mac-arm64`. */
function platformKey(platform = process.platform, arch = process.arch) {
  return `${mapPlatform(platform)}-${mapArch(arch)}`;
}

/**
 * Compares two dotted numeric versions: -1, 0 or 1.
 *
 * Missing segments count as zero, so `3.1` and `3.1.0` compare equal. Pre-release
 * suffixes are not modelled — every artifact this pipeline publishes is a plain
 * three-part version, and inventing ordering for suffixes nobody publishes would
 * be untestable behavior.
 *
 * Consumers: `isNewerVersion()` below, which is what the CLI's update report and
 * the activation rule are both expressed in.
 */
function compareVersions(left, right) {
  const leftParts = String(left ?? '').split('.').map((part) => Number.parseInt(part, 10) || 0);
  const rightParts = String(right ?? '').split('.').map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = leftParts[index] ?? 0;
    const rightPart = rightParts[index] ?? 0;
    if (leftPart > rightPart) return 1;
    if (leftPart < rightPart) return -1;
  }
  return 0;
}

/**
 * True when `candidate` is strictly newer than `current`.
 *
 * Strict on purpose: equal versions must not trigger an install, a switch, or a
 * second handover (the handover guard below depends on that).
 *
 * Consumers: the CLI update path, and `resolveActivatedComponent()` below.
 */
export function isNewerVersion(candidate, current) {
  return compareVersions(candidate, current) > 0;
}

/**
 * The configuration root this install keeps its state in: `DEVANYWHERE_HOME`
 * when declared (trimmed; blank counts as unset), `~/.devanywhere` otherwise.
 *
 * This mirrors `getConfigDir()` in `server/shared/utils.ts` for the consumers
 * that run before — or outside — the TypeScript build. Both sides must agree;
 * `docs/env-contract.md` owns the rule, and the Electron shell reading a
 * hard-coded `~/.devanywhere` while the server wrote into a redirected root is
 * exactly the divergence this function removes.
 */
function resolveStateRoot({ environment = process.env, homeDirectory = os.homedir() } = {}) {
  const configured = String(environment?.DEVANYWHERE_HOME ?? '').trim();
  return configured ? path.resolve(configured) : path.join(homeDirectory, brand.configDirName);
}

/**
 * Where component versions are installed: `<stateRoot>/server`.
 *
 * One root per state root rather than one per launcher, so the Electron shell and
 * a standalone CLI on the same machine share installed versions instead of each
 * downloading its own copy of the same bytes.
 */
export function resolveComponentInstallRoot(options = {}) {
  return path.join(resolveStateRoot(options), 'server');
}

/**
 * The manifest URL to read, overridable for local testing.
 *
 * The override exists so a build can be pointed at a staging manifest without
 * editing brand identity. The brand default is empty in the open-source build
 * (update channel disabled); operators inject their own at build time.
 */
export function resolveComponentManifestUrl(environment = process.env) {
  const configured = String(environment?.DEVANYWHERE_COMPONENT_MANIFEST_URL ?? '').trim();
  return configured || brand.componentManifestUrl;
}

/**
 * The directory one version lives in.
 *
 * A version containing a path separator is refused rather than sanitised: it
 * could only come from a malformed manifest, and joining it would place files
 * outside the install root.
 */
function componentVersionDir(installRoot, version) {
  const value = String(version ?? '');
  if (!value || /[/\\]/.test(value)) {
    throw new Error(`Refusing to use a version string containing a path separator: ${version}`);
  }
  return path.join(installRoot, value);
}

/**
 * True when this exact version is fully installed.
 *
 * Both halves matter: a marker without the entry point is a half-written tree,
 * and an entry point without a matching marker is not a verified install.
 */
function isComponentInstalled({ installRoot, version, entryRelative = COMPONENT_ENTRY }) {
  try {
    const marker = JSON.parse(
      readFileSync(path.join(componentVersionDir(installRoot, version), INSTALL_MARKER), 'utf8'),
    );
    if (marker?.version !== String(version)) return false;
    return existsSync(path.join(componentVersionDir(installRoot, version), entryRelative));
  } catch {
    return false;
  }
}

/**
 * Every completely installed version under the root, newest first.
 *
 * Consumers: `resolveActivatedComponent()` below and the CLI's status output.
 * A directory that fails the completeness check (no marker, no entry) is skipped
 * rather than reported — it is staging debris, not an install.
 */
function listInstalledComponents({ installRoot, entryRelative = COMPONENT_ENTRY }) {
  let entries;
  try {
    entries = readdirSync(installRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  const installed = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const version = entry.name;
    if (!/^\d+\.\d+\.\d+/.test(version)) continue;
    if (!isComponentInstalled({ installRoot, version, entryRelative })) continue;
    installed.push({ version, dir: componentVersionDir(installRoot, version) });
  }

  return installed.sort((left, right) => compareVersions(right.version, left.version));
}

/**
 * The installed component a launcher should hand over to, or null to run itself.
 *
 * This is the "switch" half of an upgrade, and it is deliberately a *read*: a
 * completed tree appears in the root and the next launch runs it, so a running
 * process never has its own files rewritten underneath it (the root cause of the
 * Windows file-lock failures, and the reason the host also installs into scratch
 * and renames).
 *
 * Consumers: the CLI's composition root, which refuses to call it in host context
 * (the host owns activation there) and when it has already been handed over to
 * once (see `DEVANYWHERE_LAUNCH_HANDOFF` in `docs/env-contract.md`).
 */
export function resolveActivatedComponent({
  installRoot,
  runningVersion,
  entryRelative = COMPONENT_ENTRY,
}) {
  const candidate = listInstalledComponents({ installRoot, entryRelative })
    .find((item) => isNewerVersion(item.version, runningVersion));
  if (!candidate) return null;
  return {
    version: candidate.version,
    dir: candidate.dir,
    entry: path.join(candidate.dir, entryRelative),
  };
}

/** Reads the rate-limit record, or null when there is none to read. */
function readUpdateCheck(installRoot) {
  try {
    return JSON.parse(readFileSync(path.join(installRoot, UPDATE_CHECK_FILE), 'utf8'));
  } catch {
    return null;
  }
}

/** Writes the rate-limit record. Errors are the caller's to ignore: this is bookkeeping. */
function writeUpdateCheck(installRoot, record) {
  mkdirSync(installRoot, { recursive: true });
  writeFileSync(
    path.join(installRoot, UPDATE_CHECK_FILE),
    `${JSON.stringify(record, null, 2)}\n`,
    'utf8',
  );
}

/**
 * Whether a background update check is due.
 *
 * The manifest is small and cached at the edge, but a resident app that checks on
 * every start turns a slow network into a slow launch for no benefit; an explicit
 * user action passes `force`. Mirrors the host's `shouldCheck()`.
 */
function shouldCheckForUpdate({
  installRoot,
  force = false,
  now = Date.now(),
  intervalMs = UPDATE_CHECK_MIN_INTERVAL_MS,
}) {
  if (force) return true;
  const last = readUpdateCheck(installRoot);
  const checkedAt = Date.parse(last?.checkedAt ?? '');
  if (!Number.isFinite(checkedAt)) return true;
  return now - checkedAt > intervalMs;
}

/**
 * True when this process was started by a launcher that already handed over to it.
 *
 * `handOver()` below sets this name for the process it starts, so the guard is
 * about the process rather than about any caller: a handed-over copy runs itself
 * and never looks for something newer to hand over to. Without it, a version
 * directory whose `package.json` disagrees with its own name would make every
 * launch hand over to the same tree again — a process loop.
 *
 * Consumers: the CLI composition root (`server/modules/cli/cli.module.ts`), which
 * consults it before deciding to hand over.
 */
export function isHandedOverProcess(environment = process.env) {
  return String(environment?.DEVANYWHERE_LAUNCH_HANDOFF ?? '').trim() !== '';
}

/**
 * Who owns updates for the process described by `environment`.
 *
 * One rule for every surface that can trigger an update (the CLI, the panel's
 * update endpoint), because a second copy of it would eventually disagree with the
 * first about whether this installation is allowed to replace itself:
 *
 *   `host` — the desktop host set `DVA_COMPONENT_HOST=1`: it owns activation, and
 *            the component must never install anything (no package manager in that
 *            PATH, and the directory is the host's).
 *   `host` — installed as a component (`DEVANYWHERE_INSTALL_MODE=component`):
 *            whoever installed it owns its lifetime. The Electron shell installs
 *            the runtime it runs, exactly as the desktop host does.
 *   `dev`  — a working copy: updates arrive by git, not by download.
 *   `self` — a standalone install: this is the case the download channel exists
 *            for.
 *
 * `installMode` is passed in rather than re-read so the vocabulary has exactly one
 * implementation, `resolveInstallMode()` in `server/shared/utils.ts`.
 */
export function resolveComponentUpdateOwner({ environment = process.env, installMode = 'npm' } = {}) {
  if (String(environment?.DVA_COMPONENT_HOST ?? '').trim() === '1') return 'host';
  if (installMode === 'component') return 'host';
  return installMode === 'dev' ? 'dev' : 'self';
}

/**
 * Whether a newer component is published — without touching the disk.
 *
 * Callers: the CLI's `update --check --json` (the host asks this on a schedule,
 * and an answer that mutates the machine would be a side effect nobody asked for)
 * and the panel's update endpoint.
 *
 * A manifest that cannot be read answers `unknown` with the reason attached,
 * never "current": reporting the installed version as the latest is exactly how a
 * failed check became a silent false "you are up to date".
 *
 * @param {object} options
 * @param {string} options.manifestUrl
 * @param {string} options.runningVersion
 * @param {(url: string) => Promise<string>} [options.fetchText]
 */
export async function checkComponentAvailability({
  manifestUrl = brand.componentManifestUrl,
  runningVersion,
  fetchText = fetchTextOverHttp,
} = {}) {
  if (!manifestUrl) {
    return { status: 'unknown', reason: 'update channel not configured in this build' };
  }
  try {
    const artifact = await resolveComponentArtifact({ manifestUrl, fetchText });
    return isNewerVersion(artifact.version, runningVersion)
      ? { status: 'available', version: artifact.version }
      : { status: 'current', version: artifact.version };
  } catch (error) {
    return {
      status: 'unknown',
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * One standalone update attempt: rate limit → resolve → download → verify →
 * install → record.
 *
 * This is the *single* path a standalone installation upgrades itself through,
 * called by the CLI (manual command and silent startup check) and by the panel's
 * update endpoint. The triggers differ only in `force` and in what they report.
 *
 * Rate-limited unless `force`, so a resident install that keeps failing to reach
 * the channel cannot re-download the same artifact on every launch.
 *
 * @param {object} options
 * @param {string} options.installRoot
 * @param {string} options.manifestUrl
 * @param {string} options.runningVersion
 * @param {boolean} [options.force]
 * @param {(line: string) => void} [options.onLog]
 * @param {(url: string) => Promise<string>} [options.fetchText]
 */
export async function runStandaloneUpdate({
  installRoot,
  manifestUrl = brand.componentManifestUrl,
  runningVersion,
  force = false,
  onLog = () => {},
  fetchText = fetchTextOverHttp,
} = {}) {
  if (!manifestUrl) {
    return { status: 'unknown', reason: 'update channel not configured in this build' };
  }
  if (!force && !shouldCheckForUpdate({ installRoot })) return { status: 'not-due' };

  // The manifest is read once here rather than through `checkComponentAvailability`
  // and then again: an update that reads the same document twice can act on a
  // different artifact from the one it just reported.
  let artifact;
  try {
    artifact = await resolveComponentArtifact({ manifestUrl, fetchText });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    recordUpdateCheck(installRoot, 'unknown', null);
    return { status: 'unknown', reason };
  }

  if (!isNewerVersion(artifact.version, runningVersion)) {
    recordUpdateCheck(installRoot, 'current', artifact.version);
    return { status: 'current', version: artifact.version };
  }

  try {
    const component = await installComponent({ installRoot, artifact, onLog });
    recordUpdateCheck(installRoot, 'updated', artifact.version);
    return {
      status: 'updated',
      version: artifact.version,
      previous: runningVersion,
      component,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    recordUpdateCheck(installRoot, 'failed', artifact.version);
    return { status: 'failed', message };
  }
}

function recordUpdateCheck(installRoot, outcome, version) {
  try {
    writeUpdateCheck(installRoot, { checkedAt: new Date().toISOString(), outcome, version });
  } catch {
    // Bookkeeping only: a rate-limit file that cannot be written must never turn a
    // completed update — or a completed startup — into a failure.
  }
}

/**
 * Reads the component manifest and returns the artifact for this machine.
 *
 * `fetchText` is injectable so the resolution can be tested without a network; the
 * default performs a real HTTPS request with a timeout, a redirect limit and a
 * size cap. Errors are thrown rather than returned: "the manifest could not be
 * read" and "the manifest says there is nothing newer" are different facts, and
 * collapsing them is how an unreachable download endpoint becomes a false "you are
 * up to date".
 */
export async function resolveComponentArtifact({
  manifestUrl = brand.componentManifestUrl,
  platform = process.platform,
  arch = process.arch,
  componentName = COMPONENT_NAME,
  fetchText = fetchTextOverHttp,
} = {}) {
  if (!manifestUrl) {
    throw new Error('No component manifest URL is configured');
  }

  const manifest = JSON.parse(await fetchText(manifestUrl));
  if (manifest?.schema !== MANIFEST_SCHEMA) {
    throw new Error(`Unsupported component manifest schema: ${manifest?.schema}`);
  }

  const component = manifest?.components?.[componentName];
  if (!component) {
    throw new Error(`Component manifest does not list a "${componentName}" component`);
  }

  const key = platformKey(platform, arch);
  const artifact = component?.artifacts?.[key];
  // Absent, not "usable without a digest": installing unverified bytes would
  // defeat the point of publishing a digest at all.
  if (!artifact?.key || !artifact?.sha256) {
    throw new Error(`Component manifest lists no ${componentName} artifact for ${key}`);
  }

  return {
    version: String(component.version),
    platformKey: key,
    url: assertSecureUrl(new URL(artifact.key, manifestUrl).toString()),
    sha256: String(artifact.sha256).toLowerCase(),
    size: Number(artifact.size) || null,
  };
}

/**
 * Installs one artifact: download → verify digest → unpack in staging → verify the
 * entry point → rename into place → record the install.
 *
 * Returns `{ version, dir, entry }`. Throws on failure, having left nothing
 * behind: a caller that sees an error can keep using what it already had.
 *
 * Consumers: the CLI's manual/background update path and the Electron shell's
 * first-run install.
 *
 * @param {object} options
 * @param {string} options.installRoot
 * @param {{ version: string, url: string, sha256: string, platformKey?: string }} options.artifact
 * @param {string} [options.entryRelative]
 * @param {(line: string) => void} [options.onLog]
 */
export async function installComponent({
  installRoot,
  artifact,
  entryRelative = COMPONENT_ENTRY,
  onLog = () => {},
}) {
  const version = String(artifact?.version ?? '');
  const versionDir = componentVersionDir(installRoot, version);
  const stagingDir = path.join(installRoot, `.staging-${version}-${process.pid}-${Date.now()}`);
  const archivePath = path.join(stagingDir, 'component.tar.gz');
  const unpackedDir = path.join(stagingDir, 'unpacked');

  await fs.mkdir(stagingDir, { recursive: true });
  try {
    onLog('Downloading component…');
    onLog(artifact.url);
    await downloadFile(artifact.url, archivePath, { onLog });

    const actualDigest = await sha256File(archivePath);
    if (String(artifact.sha256).toLowerCase() !== actualDigest) {
      throw new Error('Checksum mismatch — refusing to install');
    }
    onLog('Checksum verified.');

    await assertArchiveIsSafe(archivePath);
    await fs.mkdir(unpackedDir, { recursive: true });
    await extractTarGz(archivePath, unpackedDir);

    const unpackedEntry = path.join(unpackedDir, entryRelative);
    try {
      await fs.access(unpackedEntry);
    } catch {
      throw new Error(`Component does not contain its entry point (${entryRelative})`);
    }

    await fs.writeFile(
      path.join(unpackedDir, INSTALL_MARKER),
      `${JSON.stringify({
        version,
        platformKey: artifact.platformKey ?? null,
        sha256: String(artifact.sha256).toLowerCase(),
        entry: entryRelative,
        installedAt: new Date().toISOString(),
      }, null, 2)}\n`,
      'utf8',
    );

    // The switch: one rename, so the version directory can never be observed half
    // written. A previous incomplete attempt at the same version is cleared first.
    await fs.rm(versionDir, { recursive: true, force: true });
    await fs.mkdir(path.dirname(versionDir), { recursive: true });
    await fs.rename(unpackedDir, versionDir);
    onLog(`Component ${version} installed.`);

    return { version, dir: versionDir, entry: path.join(versionDir, entryRelative) };
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Internals: transport, hashing, extraction.

function assertSecureUrl(value) {
  const url = new URL(value);
  if (url.protocol === 'https:') return url.toString();
  if (url.protocol === 'http:' && LOCAL_DOWNLOAD_HOSTS.has(url.hostname)) return url.toString();
  throw new Error(`Refusing unsupported component URL: ${url.toString()}`);
}

function requestOnce(url, { timeoutMs, onResponse, onError, redirectsLeft }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    onError(new Error(`Not a URL: ${url}`));
    return;
  }

  const transport = parsed.protocol === 'https:' ? https : http;
  const request = transport.get(parsed, { timeout: timeoutMs }, (response) => {
    const { statusCode, headers } = response;

    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      response.resume();
      if (redirectsLeft <= 0) {
        onError(new Error('Too many redirects'));
        return;
      }
      requestOnce(new URL(headers.location, parsed).toString(), {
        timeoutMs,
        onResponse,
        onError,
        redirectsLeft: redirectsLeft - 1,
      });
      return;
    }

    onResponse(response, statusCode);
  });

  request.on('timeout', () => {
    request.destroy();
    onError(new Error(`Request stalled for more than ${timeoutMs} ms`));
  });
  request.on('error', onError);
}

/**
 * Fetches a small text document (the manifest, or a `.sha256` sibling file).
 *
 * Not exported: every consumer wants the manifest *resolved*, not the raw bytes,
 * and a second caller assembling its own interpretation of the same document is
 * how the two ended up disagreeing in the first place.
 */
function fetchTextOverHttp(url, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    requestOnce(url, {
      timeoutMs: FETCH_TIMEOUT_MS,
      redirectsLeft,
      onError: reject,
      onResponse: (response, statusCode) => {
        if (statusCode !== 200) {
          response.resume();
          reject(new Error(`HTTP ${statusCode} while reading ${url}`));
          return;
        }
        let body = '';
        let bytes = 0;
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          bytes += chunk.length;
          if (bytes > MAX_MANIFEST_BYTES) {
            response.destroy();
            reject(new Error('Document is implausibly large'));
            return;
          }
          body += chunk;
        });
        response.on('end', () => resolve(body));
        response.on('error', reject);
      },
    });
  });
}

function downloadFile(url, destinationPath, { onLog = () => {}, redirectsLeft = MAX_REDIRECTS } = {}) {
  return new Promise((resolve, reject) => {
    requestOnce(url, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      redirectsLeft,
      onError: reject,
      onResponse: (response, statusCode) => {
        if (statusCode !== 200) {
          response.resume();
          reject(new Error(`Download failed with HTTP ${statusCode}`));
          return;
        }

        const total = Number(response.headers['content-length']) || 0;
        let received = 0;
        let lastReportedPercent = -1;
        const output = createWriteStream(destinationPath);

        response.on('data', (chunk) => {
          received += chunk.length;
          if (!total) return;
          const percent = Math.floor((received / total) * 100);
          if (percent !== lastReportedPercent && percent % 10 === 0) {
            lastReportedPercent = percent;
            onLog(`Downloading… ${percent}%`);
          }
        });
        response.pipe(output);
        output.on('finish', () => output.close(resolve));
        output.on('error', reject);
        response.on('error', reject);
      },
    });
  });
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

/**
 * Refuses an archive whose entries would escape the extraction directory.
 *
 * The digest already proves the bytes are the published ones; this is the second
 * lock, and it is cheap. `tar` is the same program the extraction below uses, so
 * the two cannot disagree about what an entry name means.
 */
function assertArchiveIsSafe(archivePath) {
  return new Promise((resolve, reject) => {
    const child = spawn('tar', ['-tzf', archivePath], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => { stdout += chunk; });
    child.stderr?.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Archive listing failed with code ${code}: ${stderr.trim()}`));
        return;
      }
      for (const entry of stdout.split(/\r?\n/).filter(Boolean)) {
        const normalized = entry.replace(/\\/g, '/');
        if (
          path.isAbsolute(normalized)
          || /^[a-zA-Z]:\//.test(normalized)
          || normalized.split('/').includes('..')
        ) {
          reject(new Error(`Refusing unsafe archive entry: ${entry}`));
          return;
        }
      }
      resolve();
    });
  });
}

function extractTarGz(archivePath, destinationDir) {
  return new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xzf', archivePath, '-C', destinationDir], {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    let stderr = '';
    child.stderr?.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tar exited with code ${code}: ${stderr.trim()}`));
    });
  });
}
