import { useCallback, useEffect, useState } from 'react';

import { api } from '@/shared/api';
import type { P2pNetAccount, P2pNetDevice, P2pNetDevicesReply, P2pNetPairTicket, P2pNetService, P2pNetStatus } from '@/shared/types';

/**
 * State machine of the remote-access settings tab (二期 W1-T1). The daemon is
 * reached only through the workbench server's /api/p2p proxy; this hook never
 * holds tokens. Every read happens on mount or on an explicit user action —
 * the daemon's shared 30/min rate window is not a polling budget.
 */

export type RemoteAccessPhase = 'loading' | 'daemon-down' | 'ready';

export type RemoteAccessState = {
  phase: RemoteAccessPhase;
  /** True when the daemon answers but predates the management endpoints. */
  engineOutdated: boolean;
  /** True when the daemon is up but no operator session exists (401). */
  loggedOut: boolean;
  /** True while an engine restart is in flight (daemon exits and the supervisor brings it back). */
  restarting: boolean;
  account: P2pNetAccount | null;
  devices: P2pNetDevice[];
  selfDeviceId: string | null;
  status: P2pNetStatus | null;
  services: P2pNetService[];
  pairTicket: P2pNetPairTicket | null;
  busy: boolean;
  error: string | null;
};

const INITIAL: RemoteAccessState = {
  phase: 'loading',
  engineOutdated: false,
  loggedOut: false,
  restarting: false,
  account: null,
  devices: [],
  selfDeviceId: null,
  status: null,
  services: [],
  pairTicket: null,
  busy: false,
  error: null,
};

/** Reads a daemon reply through the proxy: body JSON with ok-check. The
 * daemon's error bodies are `{ error: human text }`; anything else becomes a
 * generic failure carrying the HTTP status. */
async function readDaemon<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as ({ error?: unknown } & T) | null;
  if (!res.ok) {
    const message = body && typeof body.error === 'string' ? body.error : `请求失败（HTTP ${res.status}）`;
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return body as T;
}

/** Used by RemoteAccessTab to load and drive the daemon-backed settings panel. */
export function useRemoteAccess() {
  const [state, setState] = useState<RemoteAccessState>(INITIAL);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, phase: 'loading', error: null }));
    try {
      await api.p2pNet.health().then((r) => readDaemon(r));
    } catch {
      setState((s) => ({ ...s, phase: 'daemon-down', busy: false }));
      return;
    }
    const [statusRes, servicesRes, accountRes, devicesRes] = await Promise.allSettled([
      api.p2pNet.status().then((r) => readDaemon<P2pNetStatus>(r)),
      api.p2pNet.services().then((r) => readDaemon<{ services?: P2pNetService[] }>(r)),
      api.p2pNet.account().then((r) => readDaemon<P2pNetAccount>(r)),
      api.p2pNet.devices().then((r) => readDaemon<P2pNetDevicesReply>(r)),
    ]);
    const accountErr = accountRes.status === 'rejected' ? (accountRes.reason as { status?: number }) : null;
    setState((s) => ({
      ...s,
      phase: 'ready',
      status: statusRes.status === 'fulfilled' ? statusRes.value : null,
      services: servicesRes.status === 'fulfilled' ? servicesRes.value.services ?? [] : [],
      account: accountRes.status === 'fulfilled' ? accountRes.value : null,
      devices: devicesRes.status === 'fulfilled' ? devicesRes.value.devices : [],
      selfDeviceId: devicesRes.status === 'fulfilled' ? devicesRes.value.selfDeviceId : null,
      loggedOut: accountErr?.status === 401,
      engineOutdated: accountErr?.status === 404,
      busy: false,
      error: null,
    }));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      await action();
      await load();
      return true;
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }, [load]);

  const login = useCallback(
    (email: string, password: string) =>
      run(async () => {
        await api.p2pNet.login(email, password).then((r) => readDaemon(r));
      }),
    [run],
  );

  const logout = useCallback(
    () =>
      run(async () => {
        await api.p2pNet.logout().then((r) => readDaemon(r));
      }),
    [run],
  );

  const unbindDevice = useCallback(
    (deviceId: string) =>
      run(async () => {
        await api.p2pNet.unbindDevice(deviceId).then((r) => readDaemon(r));
      }),
    [run],
  );

  /** Issues a pairing ticket and keeps it on screen until replaced or reloaded. */
  const issuePairTicket = useCallback(async () => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const ticket = await api.p2pNet.issuePairTicket().then((r) => readDaemon<P2pNetPairTicket>(r));
      setState((s) => ({ ...s, busy: false, pairTicket: ticket }));
      return true;
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }, []);

  const dismissPairTicket = useCallback(() => {
    setState((s) => ({ ...s, pairTicket: null }));
  }, []);

  /** W1-T2「重启引擎」：daemon 退出后由托管器拉回。回来的证据 = /status 的 pid 换了
   *  一代（Task 2 ready 身份语义），不是「端口又通了」（旧进程 250ms 内仍在应答）。 */
  const restartEngine = useCallback(async () => {
    const oldPid = state.status?.pid;
    setState((s) => ({ ...s, busy: true, error: null, restarting: true }));
    try {
      await api.p2pNet.restartService().then((r) => readDaemon(r));
      const deadline = Date.now() + 30_000;
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          const st = await api.p2pNet.status().then((r) => readDaemon<P2pNetStatus>(r));
          if (typeof oldPid !== 'number' || (typeof st.pid === 'number' && st.pid !== oldPid)) break;
        } catch {
          // 引擎尚在退出/重拉途中：连接被拒即「还没回来」，继续等有界窗
        }
        if (Date.now() > deadline) throw new Error('引擎重启超时（30s）：请检查引擎状态后手动重试');
      }
      await load();
      setState((s) => ({ ...s, busy: false, restarting: false }));
      return true;
    } catch (e) {
      setState((s) => ({ ...s, busy: false, restarting: false, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }, [load, state.status?.pid]);

  return { state, load, login, logout, unbindDevice, issuePairTicket, dismissPairTicket, restartEngine };
}
