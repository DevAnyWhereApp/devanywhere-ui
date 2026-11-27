import { readFileSync } from 'node:fs';

/**
 * The version this build *is* — the number the component reports over `/health`
 * and stamps into its state marker, and therefore the number a shell has to
 * compare against before it adopts a running server.
 *
 * Electron's own `app.getVersion()` is not that number when the app runs
 * unpackaged: measured on 2026-09-16, it returns the Electron version
 * (`38.8.6`), because the app path has no `package.json` to read. A packaged
 * build does have one, so there the two agree.
 *
 * Consumers: the Electron shell's main process (`electron/main.js`), which hands
 * the result to the local-server controller as `appVersion`.
 */
export function resolveAppVersion({ isPackaged, electronVersion, packageJsonPath, readFile = readFileSync }) {
  if (isPackaged) return electronVersion;
  try {
    const parsed = JSON.parse(readFile(packageJsonPath, 'utf8'));
    return parsed?.version || electronVersion;
  } catch {
    return electronVersion;
  }
}
