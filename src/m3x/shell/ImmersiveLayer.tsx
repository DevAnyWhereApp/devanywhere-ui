// src/m3x/shell/ImmersiveLayer.tsx —— L0 沉浸层的壳（SSOT L1159-1174 的容器骨架）：
// #l0 > .cv-top.l0-top（任务 4 的 L0TrailTop）+ .l0-panes 面板容器。
// 面板按 SSOT 静态骨架的 id / 顺序逐字符对照（L1177 chat / L1344 term / L1347 files /
// L1396 git / L1470 board / L1500 stats）；#pane-cli 随 C01 补稿在 #pane-term 之后追加
// （sup-01 L1765 同序，子计划跨任务接线登记），内容经 PanePortal 进来（任务 2 的 CliSurface；
// CLI 面的产品挂载随第 6 期 8b-4）。其余面板已各就各位：chat 由第 5 期（composer / 转录）经
// children 填进 #pane-chat，工具面由第 6 期经 PanePortal 填。
// .on 的显隐：React 按 pane prop 写（setPane L2261-2265 的状态侧），导航引擎的 setPaneDom
// 在动作时同步写 DOM（动画时序不进渲染）；两侧算出同一个类串，互不打架（引擎每次写 .on 都
// 配套 setPaneState，React 提交时 vdom 与引擎写过的 DOM 一致，不产生第二次 DOM 写）。
import type { ReactNode } from 'react'

import { L0TrailTop } from '@/m3x/shell/ZoomTrail'

export function ImmersiveLayer({ pane, projName, nodeName, supCli, wsOffline, children }: {
  pane: string
  projName: string
  nodeName: string
  /** C01 补稿（c01-cli）成立时由宿主传入：L0 顶栏的 #trailNodeCli 随之渲染（ZoomTrail）。 */
  supCli?: boolean
  /** C15 补稿（W1-d2）成立时由宿主传入：L0 顶栏的 #wsChip 随之渲染（ZoomTrail）。真值 =
   *  App 层消费 useWebSocket().connectionStatus 折成的布尔（消费通道见 ZoomTrail 头注）；
   *  固定装置按 URL 状态名折算（c01-cli supCli 同款宿主传入）。 */
  wsOffline?: boolean
  /** #pane-chat 的内容（第 5 期起填充）；其余面板本期是空容器。 */
  children?: ReactNode
}) {
  const paneClass = (id: string) => (pane === id ? 'l0pane on' : 'l0pane')
  return (
    <div id="l0">
      <L0TrailTop projName={projName} nodeName={nodeName} supCli={supCli} wsOffline={wsOffline} />
      <div className="l0-panes">
        <section className={paneClass('chat')} id="pane-chat">{children}</section>
        <section className={paneClass('term')} id="pane-term" />
        <section className={paneClass('cli')} id="pane-cli" />
        <section className={paneClass('files')} id="pane-files" />
        <section className={paneClass('git')} id="pane-git" />
        <section className={paneClass('board')} id="pane-board" />
        <section className={paneClass('stats')} id="pane-stats" />
      </div>
    </div>
  )
}
