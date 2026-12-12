import React from 'react'
import ReactDOM from 'react-dom/client'

import { M3xApp } from '@/m3x/App'
import { M3xThemeProvider } from '@/m3x/context/M3xThemeProvider'
import { installSpringTokens } from '@/m3x/motion/spring'
import '@/modules/i18n'
// 样式的导入顺序就是 SSOT 的级联顺序（切片 → 手写覆盖层），不可调换
import '@/m3x/generated/index.css'
import '@/m3x/styles/o01-root.css'
import '@/m3x/styles/o02-safe-area.css'
import '@/m3x/styles/o03-sup-coexist.css'
import 'katex/dist/katex.min.css'

// 首帧之前把 spring 曲线与 effects 时长写到 :root（SSOT L1834–1851），否则第一帧的过渡会用 CSS 里的 fallback
installSpringTokens(document.documentElement.style)

const container = document.getElementById('app')
if (!container) throw new Error('m3x.html 缺少 #app 挂载点')

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <M3xThemeProvider>
      <M3xApp />
    </M3xThemeProvider>
  </React.StrictMode>
)
