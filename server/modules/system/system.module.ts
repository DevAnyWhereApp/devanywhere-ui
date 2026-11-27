import type { Router } from 'express';

import type { ComponentUpdateOutcome, ComponentUpdateOwner } from '@/shared/types.js';
import {
  findApplicationRoot,
  getModuleDirectory,
  readApplicationVersion,
  resolveInstallMode,
} from '@/shared/utils.js';

import {
  resolveComponentInstallRoot,
  resolveComponentManifestUrl,
  resolveComponentUpdateOwner,
  runStandaloneUpdate,
} from '../../../shared/componentInstaller.js';

import { createSystemRouter } from './system.routes.js';
import { createSystemUpdateService } from './system.service.js';

/**
 * Builds the authenticated system router for the server entrypoint.
 *
 * The update workflow is wired here, in the composition root, so the service stays
 * free of environment, filesystem and network access — the same boundary the CLI
 * module uses, because this is the same channel.
 */
export function createSystemModule(): Router {
  const applicationRoot = findApplicationRoot(getModuleDirectory(import.meta.url));
  const installRoot = resolveComponentInstallRoot({ environment: process.env });
  const manifestUrl = resolveComponentManifestUrl(process.env);
  const updateOwner = resolveComponentUpdateOwner({
    environment: process.env,
    installMode: resolveInstallMode(),
  }) as ComponentUpdateOwner;

  const systemUpdateService = createSystemUpdateService({
    updateOwner,
    runUpdate: async ({ force }) => {
      // The running version is read here, at request time, rather than captured at
      // boot: a standalone install compares the *published* version against the one
      // this process is, and after an install the process is still the old one.
      const runningVersion = readApplicationVersion(applicationRoot) ?? '0.0.0';
      return await runStandaloneUpdate({
        installRoot,
        manifestUrl,
        runningVersion,
        force,
        onLog: (line) => console.log(line),
      }) as ComponentUpdateOutcome;
    },
    logInfo: (message, detail) => console.log(message, detail ?? ''),
  });

  return createSystemRouter(systemUpdateService);
}
