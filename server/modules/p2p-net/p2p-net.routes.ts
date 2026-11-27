import express from 'express';

import { DaemonUnavailableError, type P2pNetService } from './p2p-net.service.js';

/**
 * Route table for the settings panel's daemon access (二期 W1-T1, spec
 * 2026-10-28-w1t1). Every entry is a deliberate treaty-C1/C7 allowlist row:
 * the proxy never forwards a path that is not listed here.
 * [client path, daemon plane, daemon path, method]
 */
const ROUTES: ReadonlyArray<readonly ['get' | 'post', 'control' | 'discovery', string, string]> = [
  ['get', 'control', '/status', '/status'],
  ['get', 'control', '/health', '/health'],
  ['get', 'control', '/account', '/account'],
  ['get', 'control', '/devices', '/devices'],
  ['get', 'discovery', '/services', '/services'],
  ['post', 'control', '/login', '/login'],
  ['post', 'control', '/logout', '/logout'],
  ['post', 'control', '/pair-ticket', '/pair/ticket'],
  ['post', 'control', '/devices/unbind', '/devices/unbind'],
  ['post', 'control', '/service/restart', '/service/restart'],
];

/** Used by p2p-net.module.ts to build the router mounted under /api/p2p. */
export function createP2pNetRouter(service: P2pNetService): express.Router {
  const router = express.Router();

  for (const [verb, plane, clientPath, daemonPath] of ROUTES) {
    const port = plane === 'control' ? service.controlPort : service.discoveryPort;
    router[verb](clientPath, async (req, res, next) => {
      try {
        const reply = await service.callDaemon(port, daemonPath, {
          method: verb === 'get' ? 'GET' : 'POST',
          // GET 转发不携带请求体；POST 原样透传面板载荷（daemon 侧自带 16KB 上限与字段校验）
          ...(verb === 'post' ? { body: req.body ?? {} } : {}),
        });
        res.status(reply.status).json(reply.body ?? {});
      } catch (error) {
        if (error instanceof DaemonUnavailableError) {
          res.status(503).json({ error: error.message });
          return;
        }
        next(error);
      }
    });
  }

  return router;
}
