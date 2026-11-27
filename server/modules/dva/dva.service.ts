import path from 'node:path';

import type { TccProbeOutcome } from '@/shared/types.js';

type DvaServiceDependencies = {
  homeDirectory: string;
  readDirectoryEntries(directoryPath: string): Promise<unknown>;
  // Race window for one probe. Desktop default is 1200ms; tests shrink it.
  probeTimeoutMs?: number;
};

// macOS TCC 按 Desktop/Documents/Downloads 三个文件夹域分别记账；服务器以用户态
// 进程运行时，首次触碰未授权域会把 syscall 阻塞在 Mac 屏幕弹窗上。
const TCC_FOLDER_DOMAINS = ['Desktop', 'Documents', 'Downloads'] as const;

const DEFAULT_PROBE_TIMEOUT_MS = 1200;

function readErrorCode(error: unknown): string | null {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : null;
}

/**
 * Creates the DVA application service: macOS TCC domain probing shared by the
 * warmup route (this module) and the File Tree guards (via the module barrel).
 *
 * The in-flight map deduplicates probes per directory while an authorization
 * prompt is pending, so repeated warmup/guard calls never stack multiple
 * reads (or multiple prompts) on the same domain.
 */
export function createDvaService(dependencies: DvaServiceDependencies) {
  const probeTimeoutMs = dependencies.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const inflightProbes = new Map<string, Promise<TccProbeOutcome>>();

  /**
   * 竞速探测：probeTimeoutMs 内落盘返回 'ok'；弹窗待答返回 'pending'（底层 Promise
   * 留在 inflight 等用户点击，点击后自然完成并被下次轮询观察到）；明确拒绝返回
   * 'denied'；其余错误返回 'error:<code>'。
   */
  function probeDirectory(directoryPath: string): Promise<TccProbeOutcome> {
    if (!inflightProbes.has(directoryPath)) {
      const probe = dependencies.readDirectoryEntries(directoryPath).then(
        (): TccProbeOutcome => 'ok',
        (error): TccProbeOutcome => {
          const code = readErrorCode(error);
          if (code === 'EPERM' || code === 'EACCES') {
            return 'denied';
          }
          return `error:${code ?? String(error)}`;
        },
      );
      inflightProbes.set(directoryPath, probe);
      void probe.finally(() => {
        if (inflightProbes.get(directoryPath) === probe) {
          inflightProbes.delete(directoryPath);
        }
      });
    }

    return Promise.race([
      inflightProbes.get(directoryPath) as Promise<TccProbeOutcome>,
      new Promise<TccProbeOutcome>((resolve) => {
        setTimeout(() => resolve('pending'), probeTimeoutMs);
      }),
    ]);
  }

  return {
    probeDirectory,

    /** 以服务器身份探测 Desktop/Documents/Downloads 三域；全部 ok = 远程零弹窗。 */
    async warmupTccDomains(): Promise<{ ok: boolean; domains: Record<string, TccProbeOutcome> }> {
      const domains: Record<string, TccProbeOutcome> = {};
      for (const domain of TCC_FOLDER_DOMAINS) {
        domains[domain] = await probeDirectory(path.join(dependencies.homeDirectory, domain));
      }
      return { ok: Object.values(domains).every((outcome) => outcome === 'ok'), domains };
    },
  };
}
