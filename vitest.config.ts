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
    // 2026-12-03/04 OOM 事故整改：worker 封顶 2 个（默认开满核数−1=7）。只收窄失控面的宽度——
    // 单个 worker 的堆外分配不受 V8 堆顶约束（见 GATE-RECORD「12-04 二次崩溃根因」），
    // 真正的进程内存上界由 guarded-test 包装器与机器级看门狗提供。
    maxWorkers: 2,
  },
});
