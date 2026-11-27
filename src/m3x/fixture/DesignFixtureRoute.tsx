import { Suspense, lazy, type ReactNode } from 'react'

// 只在开发态存在。生产构建里 import.meta.env.DEV 是 false 字面量，这个三元表达式被折叠成 null，
// 未选中的分支整体消失，动态导入也就不会留下孤儿块。
// 不能写成 `const X = lazy(...)` 再在 if (DEV && …) 里用：变量没人用之后，那句 lazy(...) 调用会被当成
// 有副作用的表达式语句保留下来，DesignFixturePage-*.js 照样会被打出来。
const DesignFixturePage = import.meta.env.DEV ? lazy(() => import('@/m3x/fixture/DesignFixturePage')) : null

// ?__design=1 时把真实外壳换成固定装置页（计划 §3.3）。
export function DesignFixture({ children }: { children: ReactNode }) {
  if (import.meta.env.DEV && DesignFixturePage && new URLSearchParams(location.search).get('__design') === '1') {
    return <Suspense fallback={null}><DesignFixturePage /></Suspense>
  }
  return <>{children}</>
}
