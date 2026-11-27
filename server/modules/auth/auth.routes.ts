import express from 'express';
import type { RequestHandler } from 'express';

import type { createAuthService } from './auth.service.js';

type AuthenticatedRequest = express.Request & { user?: unknown };

/**
 * Creates the Auth transport adapter. Handlers only parse request data and
 * delegate authentication behavior to the injected application service.
 */
export function createAuthRouter(
  service: ReturnType<typeof createAuthService>,
  authenticateToken: RequestHandler,
): express.Router {
  const router = express.Router();

  router.get('/status', (_req, res, next) => {
    try {
      res.json(service.getStatus());
    } catch (error) {
      next(error);
    }
  });

  // DevAnyWhere 免登端点：票据匹配则为首个用户铸 JWT，回 HTML 写
  // localStorage['auth-token'] 后跳回首页；票据不匹配（含 env 未设）恒 403。
  // W1-T2：可选 next 参数携带站内深链（如 /?settings=remoteAccess——Electron 宿主
  // 「远程访问」入口）。只收站内路径（/ 开头且非 // 协议相对），其余静默回落首页——
  // 开放重定向洞不许开。
  router.get('/auto', (req, res, next) => {
    try {
      const ticket = String(req.query.ticket || '');
      const { token } = service.loginWithTicket(ticket);
      const rawNext = typeof req.query.next === 'string' ? req.query.next : '';
      const safeNext = /^\/(?!\/)[a-zA-Z0-9/?=&%_.-]*$/.test(rawNext) ? rawNext : '/';
      const html = '<!doctype html><meta charset="utf-8"><title>DevAnyWhere 免登</title>'
        + '<script>localStorage.setItem("auth-token",'
        + JSON.stringify(token)
        + ');location.replace('
        + JSON.stringify(safeNext)
        + ')</script>';
      res.type('html').send(html);
    } catch (error) {
      next(error);
    }
  });

  router.post('/register', async (req, res, next) => {
    try {
      const body = req.body as { username?: unknown; password?: unknown };
      res.json(await service.register(body.username, body.password));
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const body = req.body as { username?: unknown; password?: unknown };
      res.json(await service.login(body.username, body.password));
    } catch (error) {
      next(error);
    }
  });

  router.get('/user', authenticateToken, (req, res) => {
    res.json(service.getCurrentUser((req as AuthenticatedRequest).user));
  });

  router.post('/refresh', authenticateToken, (req, res) => {
    res.json(service.refreshSession((req as AuthenticatedRequest).user));
  });

  router.post('/logout', authenticateToken, (_req, res) => {
    res.json(service.logout());
  });

  return router;
}
