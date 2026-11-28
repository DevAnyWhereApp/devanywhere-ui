import { createRequire } from 'node:module'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { getConnectableHost } from './shared/networkHosts.js'

// The client shows the installed package version so it can be compared against the
// version the server process is actually running. Reading package.json here and
// injecting it keeps the frontend free of imports that reach outside src/.
const pkg = createRequire(import.meta.url)('./package.json')

// 迁移期（第 3 期任务 4，补充说明 §1.2）：新壳 BrowserRouter 的 basename 是 /m3x.html，
// §4.3 的五个路径以 /m3x.html/ 为前缀。dev 服务器把这样的 GET 改写回 /m3x.html（保留 query），
// 让 history 深链真正落到 m3x.html。不改写 / 与 /session/:id——旧 App（index.html）在迁移期
// 仍然使用这些路径（通知点击打开的 /session/:id 现在落到旧壳）。
// 仅 dev：configureServer 不参与 build，npm run build 产物不变；第 10 期入口互换后整体移除。
function m3xHtmlHistoryFallback() {
  return {
    name: 'm3x-html-history-fallback',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url || ''
        const q = url.indexOf('?')
        const path = q === -1 ? url : url.slice(0, q)
        if (req.method === 'GET' && path.startsWith('/m3x.html/')) {
          req.url = '/m3x.html' + (q === -1 ? '' : url.slice(q))
        }
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, process.cwd(), '')

  // Owner ruling 2026-11-05: unset HOST binds loopback only. This dev server
  // fronts the same workspace (it proxies /api and /ws to the backend), so it
  // follows the same default; HOST=0.0.0.0 opts both dev servers into the LAN
  // explicitly.
  const configuredHost = env.HOST || '127.0.0.1'
  // `HOST` declares where this server binds, so it is passed through verbatim:
  // binding a name is not the same as binding an address, and the OS resolves a
  // name to a single family (`localhost` is IPv6-only on macOS). Rewriting
  // `127.0.0.1` into `localhost` here is how `HOST=127.0.0.1 npm run dev` came
  // to listen on IPv6 only while `npm run desktop:dev` dialled IPv4 and was
  // refused — electron/devServerBinding.test.js pins the pair.
  const host = configuredHost

  const proxyHost = getConnectableHost(configuredHost)
  // TODO: Remove support for legacy PORT variables in all locations in a future major release, leaving only SERVER_PORT.
  const serverPort = env.SERVER_PORT || env.PORT || 3001

  return {
    plugins: [react(), m3xHtmlHistoryFallback()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version)
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      host,
      port: parseInt(env.VITE_PORT) || 5173,
      proxy: {
        '/api': `http://${proxyHost}:${serverPort}`,
        '/ws': {
          target: `ws://${proxyHost}:${serverPort}`,
          ws: true
        },
        '/shell': {
          target: `ws://${proxyHost}:${serverPort}`,
          ws: true
        },
        '/plugin-ws': {
          target: `ws://${proxyHost}:${serverPort}`,
          ws: true
        }
      }
    },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        // 施工期间新旧两个入口并存：index.html 是现有应用，m3x.html 是新壳（第 10 期互换后移除 m3x）
        input: { index: 'index.html', m3x: 'm3x.html' },
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-codemirror': [
              '@uiw/react-codemirror',
              '@codemirror/lang-css',
              '@codemirror/lang-html',
              '@codemirror/lang-javascript',
              '@codemirror/lang-json',
              '@codemirror/lang-markdown',
              '@codemirror/lang-python',
              '@codemirror/theme-one-dark'
            ],
            'vendor-xterm': ['@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-clipboard', '@xterm/addon-webgl']
          }
        }
      }
    }
  }
})
