import { CanvasRoot } from '@/m3x/shell/CanvasRoot'
import { DesignFixture } from '@/m3x/fixture/DesignFixtureRoute'

// 本期真实外壳只渲染产品根；三层画布从第 3 期起挂进来。?__design=1 时换成固定装置页。
export function M3xApp() {
  return (
    <DesignFixture>
      <CanvasRoot size="expanded" level={2} />
    </DesignFixture>
  )
}
