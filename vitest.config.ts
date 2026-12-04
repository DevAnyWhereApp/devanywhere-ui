import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

// The client test suite runs under jsdom because the hook and component tests
// added alongside the state refactor rely on real effects, DOM events and
// localStorage — none of which run under react-dom/server.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify('0.0.0-test'),
  },
  test: {
    environment: 'jsdom',
    // Pinned so the suite does not silently change shape with a developer's
    // local .env — this workspace has VITE_IS_PLATFORM=true, CI has no .env at
    // all, and the flag decides whether the app authenticates with a bearer
    // token. The tests that care stub it per case and assert both modes.
    env: {
      VITE_IS_PLATFORM: 'false',
    },
    setupFiles: ['./vitest.setup.ts'],
    // electron/ is plain ESM with node built-ins, so those files opt into the
    // node environment with a `@vitest-environment node` docblock.
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'electron/**/*.test.js', 'tests/**/*.test.ts'],
    restoreMocks: true,
    // 2026-12-03 OOM 整改：worker 封顶 2 个（默认开满核数）——与 NODE_OPTIONS 的 4GB V8 堆顶
    // 组合成「每进程 ≤4GB × 并发 ≤2」的内存上界，单个无界分配循环不再能压死整机
    // （事件与调查见 design-proposals/m3x/X1-412-GATE-RECORD.md 的 OOM 根因报告）。
    maxWorkers: 2,
  },
});
