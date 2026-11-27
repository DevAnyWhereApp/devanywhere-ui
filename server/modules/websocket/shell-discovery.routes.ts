import express from 'express';

import { listDiscoveredShells } from './services/shell-discovery.service.js';

/**
 * Creates thin shell-discovery routes. The Terminal tab's picker reads the
 * list; nothing here accepts input, so there is no service round-trip to
 * factor out — the route only serializes what discovery found.
 */
export function createShellDiscoveryRouter(): express.Router {
  const router = express.Router();

  router.get('/', (_request, response) => {
    response.json({ success: true, shells: listDiscoveredShells() });
  });

  return router;
}
