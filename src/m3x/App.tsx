import { DesignFixture } from '@/m3x/fixture/DesignFixtureRoute'
import { CanvasRoot } from '@/m3x/shell/CanvasRoot'
import { useWindowSize } from '@/m3x/shell/useWindowSize'

// 本期真实外壳只渲染产品根；三层画布从第 3 期起挂进来。?__design=1 时换成固定装置页（它从 URL 取档位，不走这个 hook）。
export function M3xApp() {
  const size = useWindowSize()

  return (
    <DesignFixture>
      <CanvasRoot size={size} level={2} />
    </DesignFixture>
  )
}
