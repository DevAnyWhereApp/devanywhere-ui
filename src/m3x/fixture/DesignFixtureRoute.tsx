import { Suspense, lazy, type ReactNode } from 'react'

// 只在开发态存在。生产构建里 import.meta.env.DEV 是 false 字面量，这个三元表达式被折叠成 null，
// 未选中的分支整体消失，动态导入也就不会留下孤儿块。
// 不能写成 `const X = lazy(...)` 再在 if (DEV && …) 里用：变量没人用之后，那句 lazy(...) 调用会被当成
// 有副作用的表达式语句保留下来，DesignFixturePage-*.js 照样会被打出来。
const DesignFixturePage = import.meta.env.DEV ? lazy(() => import('@/m3x/fixture/DesignFixturePage')) : null

// 「是不是固定装置」在模块求值时定格一次（任务 7 附带项，任务 6 评审的 Minor；与 DesignFixturePage
// 的 FIXTURE_PARAMS 同款处理）：导航引擎的动作会 push 新路径（/project/:id 等，query 不随 push 保留）
// ——若在渲染期重读 location.search，push 之后的任何重渲染（如窗口尺寸变化触发 M3xApp 重渲染）
// 都会把固定装置换成真实外壳。对既有状态零影响：它们从不导航，URL 配置本来就一字不变。
// 生产构建里 import.meta.env.DEV 是 false 字面量，整个与表达式被折叠成 false，__design 字符串不会进包。
const IS_DESIGN_FIXTURE = import.meta.env.DEV && new URLSearchParams(location.search).get('__design') === '1'

// ?__design=1 时把真实外壳换成固定装置页（计划 §3.3）。
export function DesignFixture({ children }: { children: ReactNode }) {
  if (IS_DESIGN_FIXTURE && DesignFixturePage) {
    return <Suspense fallback={null}><DesignFixturePage /></Suspense>
  }
  return <>{children}</>
}
