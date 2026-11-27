import express from 'express';

import type { createSystemUpdateService, SystemUpdateResult } from './system.service.js';

/**
 * The HTTP status each outcome deserves.
 *
 * A refusal is not a server error: "the desktop app owns this component" is a
 * statement about the request's context (409), while an unreadable download
 * channel (503) says the service — not the request — is unavailable.
 */
const STATUS_BY_CODE: Record<SystemUpdateResult['code'], number> = {
  current: 200,
  updated: 200,
  unsupported: 409,
  unreachable: 503,
  failed: 500,
};

/** Creates thin system routes that delegate update execution to the service. */
export function createSystemRouter(
  systemUpdateService: ReturnType<typeof createSystemUpdateService>,
): express.Router {
  const router = express.Router();

  router.post('/update', async (_request, response, next) => {
    try {
      const result = await systemUpdateService.updateSystem();
      response.status(STATUS_BY_CODE[result.code]).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
