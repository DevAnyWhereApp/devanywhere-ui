import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type {
  CliApplication,
  CliPackageMetadata,
  ComponentAvailability,
  ComponentUpdateCapability,
  ComponentUpdateOutcome,
  ComponentUpdateOwner,
  InstalledComponent,
} from '@/shared/types.js';
import { findApplicationRoot, getConfigDir, getModuleDirectory, resolveInstallMode } from '@/shared/utils.js';

import brand from '../../../shared/brand.js';
import {
  checkComponentAvailability,
  isHandedOverProcess,
  resolveActivatedComponent,
  resolveComponentInstallRoot,
  resolveComponentManifestUrl,
  resolveComponentUpdateOwner,
  runStandaloneUpdate,
} from '../../../shared/componentInstaller.js';

import { createCliService } from './cli.service.js';

/**
 * Creates the production CLI application for the executable entrypoint. This is
 * the CLI module's single composition root: it reads package metadata and wires
 * all concrete Node filesystem, subprocess, environment, clock, and module-start
 * adapters before passing them into otherwise isolated services.
 */
export function createCliApplication(): CliApplication {
  const applicationRoot = findApplicationRoot(getModuleDirectory(import.meta.url));
  const packageMetadataJson = JSON.parse(
    fs.readFileSync(path.join(applicationRoot, 'package.json'), 'utf8'),
  ) as { version: string; homepage?: string; bugs?: { url?: string }; bin?: Record<string, string> };
  const packageMetadata: CliPackageMetadata = {
    version: packageMetadataJson.version,
    homepage: packageMetadataJson.homepage,
    bugsUrl: packageMetadataJson.bugs?.url,
  };
  // What a hand-over should start in the installed tree: *this* program, not the
  // server entry the host spawns. `bin` is the field npm itself uses to create the
  // `devanywhere-ui` command, so the launcher cannot drift from the published
  // layout by naming the file a second time. Missing `bin` means this is not a
  // launchable install, and the launcher then simply runs its own copy.
  const cliEntryRelative = packageMetadataJson.bin?.[brand.cliBin];
  const fileSystem = {
    pathExists: (filePath: string) => fs.existsSync(filePath),
    getFileStats: (filePath: string) => {
      const stats = fs.statSync(filePath);
      return { size: stats.size, modifiedAt: stats.mtime };
    },
  };
  const output = {
    log: (message?: string) => console.log(message),
    error: (message?: string) => console.error(message),
  };
  const homeDirectory = os.homedir();

  const runningVersion = packageMetadata.version;
  const installRoot = resolveComponentInstallRoot({ environment: process.env });
  const manifestUrl = resolveComponentManifestUrl(process.env);
  const updateOwner = resolveComponentUpdateOwner({
    environment: process.env,
    installMode: resolveInstallMode(),
  }) as ComponentUpdateOwner;
  // A handed-over process never hands over again, so a mislabelled artifact (a
  // version directory whose `package.json` disagrees with its name) cannot turn the
  // launcher into a process loop — it just runs.
  const handedOver = isHandedOverProcess();

  const componentUpdate: ComponentUpdateCapability = {
    owner: updateOwner,

    async check(): Promise<ComponentAvailability> {
      // Nothing to ask the network about when updates are not ours to perform.
      if (updateOwner !== 'self') return { status: 'unknown' };
      const availability = await checkComponentAvailability({ manifestUrl, runningVersion });
      // Diagnostic only, and therefore stderr: `update --check --json` promises
      // exactly one line on stdout, and this must not become a second one.
      if (availability.status === 'unknown') {
        output.error(`[CLI] Update check skipped (component manifest not readable): ${availability.reason ?? 'unknown error'}`);
      }
      return availability as ComponentAvailability;
    },

    async runUpdate({ force, onLog }) {
      if (updateOwner !== 'self') return { status: 'not-due' };
      const outcome = await runStandaloneUpdate({
        installRoot,
        manifestUrl,
        runningVersion,
        force,
        onLog: onLog ?? (() => {}),
      });
      if (outcome.status === 'unknown') {
        output.error(`[CLI] Update check skipped (component manifest not readable): ${outcome.reason ?? 'unknown error'}`);
      }
      return outcome as ComponentUpdateOutcome;
    },

    resolveActivated() {
      if (updateOwner !== 'self' || handedOver || !cliEntryRelative) return null;
      const activated = resolveActivatedComponent({
        installRoot,
        runningVersion,
        entryRelative: cliEntryRelative,
      });
      return activated ? (activated as InstalledComponent) : null;
    },

    handOver(component, argumentsList) {
      return new Promise<number>((resolve) => {
        const child = spawn(process.execPath, [component.entry, ...argumentsList], {
          // Inherited stdio, so the delegated process owns the terminal it was
          // started from: prompts, progress and Ctrl-C behave as if it had been
          // started directly. The working directory stays the user's, because the
          // server resolves `.env` and workspaces against it.
          cwd: process.cwd(),
          stdio: 'inherit',
          env: { ...process.env, DEVANYWHERE_LAUNCH_HANDOFF: component.version },
          windowsHide: true,
        });
        child.once('error', (error) => {
          output.error(`${brand.cliBin}: could not start component ${component.version}: ${error.message}`);
          resolve(1);
        });
        child.once('exit', (code, signal) => {
          if (signal === 'SIGINT') return resolve(130);
          if (signal === 'SIGTERM') return resolve(143);
          resolve(signal ? 1 : code ?? 0);
        });
      });
    },
  };

  return createCliService({
    applicationRoot,
    defaultDatabasePath: path.join(getConfigDir(), 'auth.db'),
    homeDirectory,
    packageMetadata,
    environment: process.env,
    fileSystem,
    output,
    componentUpdate,
    startServer: async () => {
      // The server executable is an entrypoint rather than a feature module,
      // so it has no barrel contract to import through.
      // eslint-disable-next-line boundaries/no-unknown
      await import('../../index.js');
    },
  });
}
