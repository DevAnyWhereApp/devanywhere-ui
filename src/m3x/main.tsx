import React from 'react'
import ReactDOM from 'react-dom/client'

import { M3xApp } from '@/m3x/App'
import '@/modules/i18n'
// 样式的导入顺序就是 SSOT 的级联顺序（切片 → 手写覆盖层），不可调换
import '@/m3x/generated/index.css'
import '@/m3x/styles/o01-root.css'
import '@/m3x/styles/o02-safe-area.css'
import 'katex/dist/katex.min.css'

const container = document.getElementById('app')
if (!container) throw new Error('m3x.html 缺少 #app 挂载点')

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <M3xApp />
  </React.StrictMode>
)
