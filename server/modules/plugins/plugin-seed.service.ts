import fs from 'node:fs';
import path from 'node:path';

import { getPluginsConfig, getPluginsDir, savePluginsConfig, validateManifest } from './plugin-registry.service.js';

//----------------- BUNDLED PLUGIN SEEDING ------------

/**
 * Per-plugin entry shape of `plugins.json` that seeding consults. The registry
 * writes other keys onto the same entries (e.g. `enabled`), so this is a
 * partial view, not the whole document.
 */
type PluginSeedConfigEntry = {
  /**
   * Set by `uninstallPlugin()` when the user removes a plugin from the UI, so
   * the bundled seed knows the removal was deliberate and must not be undone
   * on the next boot.
   */
  userUninstalled?: boolean;
};

/** The parsed `plugins.json` document, keyed by plugin manifest name. */
type PluginSeedConfig = Record<string, PluginSeedConfigEntry>;

/** How seeding ended for one bundled plugin. */
export type PluginSeedOutcome = {
  /** The bundled plugin's manifest name, when a manifest could be read. */
  name: string;
  action: 'seeded' | 'already-installed' | 'user-uninstalled' | 'invalid-bundle' | 'failed';
  /** Human-readable context for `failed` / non-obvious outcomes. */
  detail?: string;
};

/**
 * Injectable knobs of the seed service. Everything defaults to the registry's
 * real filesystem behavior; tests override these to point seeding at temp
 * directories and in-memory config without touching the user's install.
 */
export type PluginSeedOptions = {
  /** Runtime plugins directory; defaults to the registry's `~/.devanywhere/plugins`. */
  pluginsDir?: string;
  /** Reads `plugins.json`; defaults to the registry's reader. */
  readConfig?: () => PluginSeedConfig;
  /** Writes `plugins.json`; defaults to the registry's writer. */
  saveConfig?: (config: PluginSeedConfig) => void;
  /** Progress logging; defaults to console.log. */
  log?: (message: string) => void;
};

/**
 * Names the registry would currently discover under `pluginsDir` — every
 * directory carrying a valid manifest, deduped by manifest name the same way
 * `scanPlugins()` dedupes. Directories without a valid manifest do not count:
 * they are leftovers, not installs.
 */
function installedPluginNames(pluginsDir: string): Set<string> {
  const names = new Set<string>();
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(pluginsDir, { withFileTypes: true });
  } catch {
    return names;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.tmp-')) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(pluginsDir, entry.name, 'manifest.json'), 'utf-8'));
      const validation = validateManifest(manifest);
      if (validation.valid && typeof manifest.name === 'string') {
        names.add(manifest.name);
      }
    } catch {
      // Unreadable/missing manifest — not an installed plugin by this definition.
    }
  }
  return names;
}

/**
 * Seeds ONE pre-bundled plugin payload into the runtime plugins directory.
 *
 * Rules, in evaluation order:
 * 1. A payload whose manifest is missing, unreadable, or fails registry
 *    validation is never copied — a broken payload must not reach the
 *    registry (it would install cleanly and fail later).
 * 2. A plugin the user uninstalled (marker in `plugins.json`) is never
 *    resurrected.
 * 3. A plugin already installed — under this directory name or any other — is
 *    never overwritten. Idempotency is keyed on the manifest NAME, matching
 *    the registry's own dedupe.
 * 4. Otherwise the payload is staged into a `.tmp-seed-*` directory and
 *    renamed into place, so `scanPlugins()` never observes a partially copied
 *    plugin.
 *
 * Consumers: `seedBundledPlugins()` (the orchestrator the server entrypoint
 * calls) and the seed tests, which exercise each rule against real temp dirs.
 */
export function seedBundledPlugin(
  bundledPluginDir: string,
  options: PluginSeedOptions = {},
): PluginSeedOutcome {
  const log = options.log ?? ((message: string) => console.log(message));
  const readConfig = options.readConfig ?? (getPluginsConfig as () => PluginSeedConfig);
  const pluginsDir = options.pluginsDir ?? getPluginsDir();
  const dirName = path.basename(bundledPluginDir);

  let manifest: { name?: unknown };
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(bundledPluginDir, 'manifest.json'), 'utf-8'));
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { name: dirName, action: 'invalid-bundle', detail: `unreadable manifest.json: ${detail}` };
  }

  const validation = validateManifest(manifest);
  if (!validation.valid) {
    return { name: dirName, action: 'invalid-bundle', detail: validation.error };
  }
  const name = manifest.name as string;

  if (readConfig()[name]?.userUninstalled === true) {
    return { name, action: 'user-uninstalled' };
  }

  if (installedPluginNames(pluginsDir).has(name)) {
    return { name, action: 'already-installed' };
  }

  const targetDir = path.join(pluginsDir, dirName);
  if (fs.existsSync(targetDir)) {
    // The name is free but this directory is occupied — a leftover from a
    // corrupted install. Never overwrite on disk we did not lay down.
    return { name, action: 'already-installed', detail: `directory exists without a valid manifest; not overwriting ${targetDir}` };
  }

  if (!fs.existsSync(pluginsDir)) {
    fs.mkdirSync(pluginsDir, { recursive: true });
  }
  // Stage-then-rename keeps the registry from ever seeing a half-written plugin.
  const stagingDir = fs.mkdtempSync(path.join(pluginsDir, `.tmp-seed-${name}-`));
  try {
    fs.cpSync(bundledPluginDir, path.join(stagingDir, dirName), { recursive: true });
    fs.renameSync(path.join(stagingDir, dirName), targetDir);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    fs.rmSync(stagingDir, { recursive: true, force: true });
    return { name, action: 'failed', detail };
  }
  fs.rmSync(stagingDir, { recursive: true, force: true });
  log(`[Plugins] Seeded bundled plugin "${name}" (${dirName}) → ${targetDir}`);
  return { name, action: 'seeded' };
}

/**
 * Seeds every pre-bundled plugin payload shipped under `bundledRoot`
 * (payloads are subdirectories carrying a `manifest.json`). Called once on
 * server boot by the server entrypoint, BEFORE plugin server processes start,
 * so a first-boot install serves on the same boot that ships it.
 *
 * Never throws: a bad payload or an unwritable plugins directory must not
 * block the server from starting. A missing `bundledRoot` (older bundle, or a
 * checkout before vendoring) logs and seeds nothing.
 *
 * Consumers: the server entrypoint (`server/index.ts`) and the seed tests.
 */
export function seedBundledPlugins(
  bundledRoot: string,
  options: PluginSeedOptions = {},
): PluginSeedOutcome[] {
  const log = options.log ?? ((message: string) => console.log(message));

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(bundledRoot, { withFileTypes: true });
  } catch {
    log(`[Plugins] No bundled plugin payload directory at ${bundledRoot}; skipping seed`);
    return [];
  }

  const outcomes: PluginSeedOutcome[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (!fs.existsSync(path.join(bundledRoot, entry.name, 'manifest.json'))) continue;
    try {
      outcomes.push(seedBundledPlugin(path.join(bundledRoot, entry.name), options));
    } catch (err) {
      // seedBundledPlugin handles its own filesystem failures; this guard is
      // for anything unexpected (bad option shapes, registry import errors).
      const detail = err instanceof Error ? err.message : String(err);
      outcomes.push({ name: entry.name, action: 'failed', detail });
    }
  }
  return outcomes;
}
