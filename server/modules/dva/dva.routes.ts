import express from 'express';

import { createModelSourcesRouter } from './model-sources.routes.js';
import type { createDvaService } from './dva.service.js';

/**
 * Creates the DVA transport adapter. Handlers only delegate to the injected
 * application service; authentication is applied by the server entrypoint at
 * the `/api/dva` mount point.
 */
export function createDvaRouter(
  service: ReturnType<typeof createDvaService>,
): express.Router {
  const router = express.Router();

  router.get('/tcc-warmup', async (_req, res, next) => {
    try {
      res.json(await service.warmupTccDomains());
    } catch (error) {
      next(error);
    }
  });

  // 模型来源登记 REST 面：CRUD/默认位/掩码，随 /api/dva 一同被 authenticateToken 保护。
  router.use('/model-sources', createModelSourcesRouter());

  return router;
}
