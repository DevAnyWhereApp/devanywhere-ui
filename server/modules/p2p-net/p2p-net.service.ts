/**
 * p2p-net daemon loopback client（二期 W1-T1：GUI 薄壳的服务端同源代理面）。
 *
 * The daemon's control (19727) and discovery (19728) planes bind 127.0.0.1 only
 * and hold the operator's session; this module is the workbench server's way of
 * reaching them so the settings panel never touches credentials itself.
 * Ports are the treaty C1 contract (PeerToPeer-net contracts/ports.json) and are
 * injectable for tests. Every call carries a bounded timeout — a hung loopback
 * is an incident (daemon wedged), never a silent wait.
 */

/** Thrown when the daemon cannot be reached at all (not running / wedged). */
export class DaemonUnavailableError extends Error {
  constructor() {
    super('p2p-net 引擎未在运行或暂不可达：请先启动引擎（devanywhere start），再打开本页');
    this.name = 'DaemonUnavailableError';
  }
}

export type DaemonReply = {
  status: number;
  body: unknown;
};

export type P2pNetServiceDeps = {
  controlPort?: number;
  discoveryPort?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** Used by p2p-net.module.ts to assemble the service consumed by the routes. */
export function createP2pNetService(deps: P2pNetServiceDeps = {}) {
  const controlPort = deps.controlPort ?? 19727;
  const discoveryPort = deps.discoveryPort ?? 19728;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const timeoutMs = deps.timeoutMs ?? 5000;

  async function callDaemon(
    port: number,
    path: string,
    init: { method: 'GET' | 'POST'; body?: unknown },
  ): Promise<DaemonReply> {
    let res: Response;
    try {
      res = await fetchImpl(`http://127.0.0.1:${port}${path}`, {
        method: init.method,
        headers: init.body === undefined ? undefined : { 'content-type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new DaemonUnavailableError();
    }
    // The daemon answers JSON on every documented route; a non-JSON body (a
    // foreign listener squatting the port) degrades to null instead of throwing.
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  }

  return { callDaemon, controlPort, discoveryPort };
}

export type P2pNetService = ReturnType<typeof createP2pNetService>;
