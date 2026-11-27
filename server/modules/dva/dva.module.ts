import { promises as fsPromises } from 'node:fs';
import os from 'node:os';

import { createDvaRouter } from './dva.routes.js';
import { createDvaService } from './dva.service.js';

const dvaService = createDvaService({
  homeDirectory: os.homedir(),
  readDirectoryEntries: (directoryPath) => fsPromises.readdir(directoryPath),
});

/** DVA router assembled for the server entrypoint (`/api/dva`). */
export const dvaRoutes = createDvaRouter(dvaService);

/**
 * TCC directory probe bound to the production service instance. The File Tree
 * composition root injects it into its service so the browse/create guards share
 * this module's in-flight probe deduplication with the warmup endpoint.
 */
export const probeTccDirectory = dvaService.probeDirectory;
