# X1-412 第 4 期（轨道与预览）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 移植 Medium 档轨道视图（一维投影行 + 详情面板 + 轨道拖动）、Expanded 档预览环（spring 跟随）、节点拖动重排（px↔% 落盘）与 compact 长按——上位计划 §7.5 第 4 期（N02、N03）。

**Architecture:** 轨道视图是 `#orbit` 静态骨架（第 3 期已在 World.tsx 立）的内容化：`OrbitView` 按 SSOT `renderOrbit`/`orbitDetail` 的模板逐元素复刻，详情面板是组件内部 state；预览环是 `#previewRing`（SSOT L1138，#l2 尾部）的 React 化，spring 跟随（rAF 逐帧 lerp）走 ref + 直接写 style，与导航引擎同一裁定；拖动/长按是 `bindNode` 留空的 pointer 事件层（Node.tsx 头注释已预留「pointerdown 拖动（任务 4.3）与 mouseenter/leave 预览环（任务 4.2）留待对应任务」），纯数学（clamp、px↔%）抽成可单测的 `nodeDrag.ts`，落盘走既有 `saveLayout` 注入链（`writeUserPreference`，服务端同步）。

**Tech Stack:** React 18 + TypeScript、@playwright/test 1.65.1、vitest。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §7.5 第 4 期表（范围/来源/判据，本子计划不得改动这三样）；SSOT = `design-proposals/m3x/design-X1-refine-412.html`。上位计划对第 4 期**没有预设的待 CP 裁定项**；本子计划执行中新发现的需要用户拍板项集中在文末「需用户确认的裁定」（三条，随下一 CP 一并请裁定）。

## SSOT 行号（2026-11-30 重勘；第 2 期修订 +3 与 CP3 修订（PROP-004/005）+2 两段漂移均已按当前 SSOT 逐锚点核实）

| 函数/区域 | 实际行号 | 上位计划引用（漂移前） |
|---|---|---|
| `onNodeDown`（拖动重排 + 释放回弹） | L2015–2043 | L2010–2038 |
| `armLongPress`（长按 → 气泡，Compact） | L2045–2061 | L2040–2057 |
| 预览环 `pr`/`prShowFor`/`prLoop`/`prMove`/`prHideSoon`/`prHide` 与绑定 | L2064–2101 | L2059–2095 |
| `renderOrbit`（Medium 轨道视图） | L2103–2132 | L2098–2127 |
| `orbitDetail`（详情面板） | L2133–2145 | L2128–2140 |
| 轨道拖动 IIFE `orbitDrag` | L2146–2150 | L2141–2146 |
| `#orbit` / `#previewRing` 静态 DOM | L1123–1129 / L1138 | — |

关键子行：拖动档位守卫 L2018、移动阈值 L2025、clamp 原式 L2027–2028；长按 450ms L2055、取消半径 L2056；`prShowFor` 档位守卫 L2066、首显定位 L2079；`prLoop` rAF L2084–2089；`prMove` clamp L2093–2094。实现时如再漂移，**先 grep 再引用**；`npm run design:check` 校验提取，`src/m3x/generated/**` 禁手改。

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改。**本期无新增切片**：轨道与预览环样式已在 s03-orbit.css（`#orbit` 仅 `#canvas[data-size="medium"]` 显示 flex）、s04-preview-ring.css（`#previewRing.show` 展开，transition = `--sp-fast-d`/`--ef-fast-d`）、s20-compact-v1.css（compact 档 `display:none!important` 兜底）。级联顺序 §3.2 不动。
- DOM 契约（§4.2）：ID 与 class 名不改（`#orbit/#orbitTrack/#orbitRow/#orbitDetail/#previewRing`、`.orbit-proj/.orb-node/.orb-tool/.od-*`、`.node.dragging/.node.settle`）；动态内容 DOM 以 SSOT 的 JS 模板为准；静态中文逐字取自 SSOT（第 3 期裁定①常设，i18n 键位第 9 期回填）。
- 对账豁免只能引用 `X1-412-DEVIATIONS.md` **已批准**编号；本期新增的「App 与 SSOT 工件不同」之处按登记表规则追加一行（PROP-008，任务 3）——第 3 期任务 5 评审 M4 的教训：每一处差异都必须有一行，漏登即评审发现。
- 偏好持久化只走 `writeUserPreference`：拖动落盘复用既有 `saveLayout`/`loadLayout` 注入链（`viewmodels.ts` LAYOUT_KEY；第 3 期任务 3.1 与任务 5 `useCanvasActions` 同款先例），不改数据库。这是上位计划 4.3「松手后把 nx, ny 存回偏好」的锁定范围与既有先例，不是新裁定。
- 共享文件 `tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`X1-412-DEVIATIONS.md` **只允许追加**。例外一处且显式申报：`tests/design-parity/zoom-frames.spec.ts` 在任务 2 改为 import 抽出的 frame-kit（该文件不在追加-only 三件套内；这是第 3 期 deferred minor「zoom-frames 复制 harness 逻辑」的偿还，测试语义不变）。
- 第 3 期 W4 教训（照办）：① headless 页面未渲染过帧时 CSS transition 不启动——任何定格帧触发前先 `firstFrame`（两帧 rAF）；② 装饰/位置归一放**定格之后**（触发引起的重渲染会覆盖此前写入的 inline 值）；③ harness 的 `freeze()` 会取消全部 pending rAF 与 setTimeout——凡依赖 rAF/定时器的状态（预览环弹簧、settle 摘除），归一与定格时序要在步骤里写死。
- SDD 施工纪律沿袭第 3 期 preflight 裁定：实现代理**串行**执行（同一 git 工作树，禁并行实现代理）；文件所有权表用于防跨任务越界；每批独立评审。scoped `git add`，禁 `add -A`。
- 每个任务收尾：全绿（`npm run test:client` + 该任务新增的对账/单测；全量 parity 用 `--workers=2`，第 3 期任务 4 裁定）→ commit（conventional 中文 message）。

## Review Focus

1. **rAF 弹簧冻不住（预览环的隐形雷，W4 教训的姊妹条款）**：`#previewRing` 的 left/top 由 `prLoop`（L2084-2089，每帧 `+=(prTX-prX)*0.18`）驱动；`document.getAnimations()` 只冻 CSS 过渡（transform scale/opacity），**冻不住 rAF**——两侧帧数不同则落点不同、逐帧比必挂。静态对账在 interact 里同值归一 left/top 并**就地取消 pending rAF**；W4 帧比在 freezeAt 之后归一，并申报「spring 位置不参与逐帧比，入场 scale/opacity 参与」。帧位选 0/100/250 不是任意的：入场过渡是 `transform --sp-fast-d 240ms` + `opacity --ef-fast-d 110ms`（s04 切片），0 = 未动、100 = opacity 接近完成而 transform 中段、250 = 两者皆终态——三帧各测一段。→ 任务 2 Step 5/7。
2. **跨任务接线显式登记**：本期 6 条新 prop/回调链每条都在「接线登记表」写明生产者、消费者、对账路径（第 3 期曾漏 L1 鼠标可达——const-label 接线在任务 8 接管时才补上）；实现代理不得生产无消费者的 prop，评审代理按表逐条核对。→ 执行拓扑。
3. **拖动与 React 重渲染的相互作用**：拖动中 `el.style.left/top` 写 px（SSOT 原样，覆盖 % 初值），React 的 style prop 无 diff 不清理——落盘并 bump `layoutVersion` 重算 VM 之前，无关重渲染不会覆盖拖拽位置（视觉一致），VM 真值靠 layoutVersion 兜底。落盘只在 pointerup 且 moved 时**一次写入**（`writeUserPreference` 是服务端同步请求，不在 pointermove 高频写）。→ 任务 3 Step 3。
4. **`armLongPress` 在 SSOT 是死代码**：全稿仅 L2045 定义与 L2046 `_lpBound` 守卫两处出现、**无任何调用点**（grep 证实）。上位计划 4.3 锁定范围含它——按其函数语义接线（compact、450ms、移动 >8px 或抬起取消 → `onBubbleRequest` 占位回调，气泡本体第 8 期），与 SSOT 工件的行为差异登记 PROP-008 待用户决定。→ 任务 3 Step 5。
5. **三处档位守卫，别串**：拖动仅 expanded（`onNodeDown` L2018 守卫）；长按仅 compact（armLongPress L2048 内部守卫）；预览环仅 expanded（`prShowFor` L2066 守卫 + s20 切片 compact 兜底）。单测各一条档位矩阵用例，不靠「碰巧在别的档位没触发」。→ 任务 2/3 Step 1。

---

## 执行拓扑（子代理分批 + 每批独立评审；实现串行）

| 批 | 任务 | 执行者 | 文件所有权（防冲突） |
|---|---|---|---|
| 1 | 任务 1（轨道视图） | 实现代理 → 独立评审代理 | Create `src/m3x/shell/OrbitView.tsx`、`src/m3x/tests/orbitView.test.tsx`；Modify `World.tsx`、`App.tsx`、`DesignFixturePage.tsx`、`tests/design-parity/states.ts`（追加） |
| 2 | 任务 2（预览环） | 实现代理 → 独立评审代理 | Create `src/m3x/shell/PreviewRing.tsx`、`src/m3x/tests/previewRing.test.tsx`、`tests/design-parity/frame-kit.ts`、`tests/design-parity/preview-frames.spec.ts`；Modify `Node.tsx`（hover 层）、`Constellation.tsx`、`World.tsx`、`zoom-frames.spec.ts`（frame-kit 改 import，例外已申报）、`DesignFixturePage.tsx`、`states.ts`（追加） |
| 3 | 任务 3（拖动与长按） | 实现代理 → 独立评审代理 | Create `src/m3x/shell/nodeDrag.ts`、`src/m3x/tests/nodeDrag.test.ts`、`tests/design-parity/drag-frames.spec.ts`；Modify `Node.tsx`（pointer 层）、`Constellation.tsx`、`World.tsx`、`useCanvasActions.ts`、`App.tsx`、`X1-412-DEVIATIONS.md`（追加 PROP-008） |
| 4 | 任务 4（收尾） | 主会话（原生） | 文档与记录 |

`Node.tsx`/`Constellation.tsx`/`World.tsx`/`App.tsx`/`DesignFixturePage.tsx` 被多批先后修改——SDD 串行施工天然化解（第 3 期同款，所有权表只防越界）。

**接线登记表**（每条新 prop 必须有消费者与对账路径；评审按此表逐条核对）：

| prop / 回调 | 生产者 | 消费者 | 对账/钉住路径 |
|---|---|---|---|
| `World.onOpenTool` | 任务 1 | App（`nav.openTool`）；DesignFixturePage 新分支（同接） | `orbitView.test` 断言分发；`l2.orbit-detail` 静态比 |
| `OrbitView.onOpenNode`（od-open） | 任务 1 | World 既有 `onOpenNode`（App/fixture 均已接 nav） | `orbitView.test`；`l2.orbit-detail` |
| `preview: PreviewRingController` | 任务 2（World 内部闭环，不出 World） | Constellation → Node（mouseenter / mouseleave / 拖动 mm） | `previewRing.test`；`l2.preview-ring`；preview-frames |
| `PreviewRing.onOpenNode/onOpenProject`（pr 两钮） | 任务 2 | World 既有同名 props（产品与 fixture 分支均已接 nav） | `previewRing.test` |
| `onSaveNodePosition` | 任务 3 | Constellation → World → App（`canvas.onNodeMoved` + layoutVersion bump） | `nodeDrag.test`；drag-frames；产品冒烟（固定装置 `l2.world` 不接，任务 3 Step 6 申报） |
| `useCanvasActions.onNodeMoved` | 任务 3 | App 的 World prop 包装 | `nodeDrag.test`（accent 保留、浅克隆、一次写入） |

每个对账状态两侧的 designSetup / fixture / interact 具体内容在对应任务给出。**第 3 期教训落实索引**：W4 firstFrame → 任务 2 Step 7 / 任务 3 Step 6；归一放定格后 → 同上 + Review Focus 1；共享文件只追加 → Global Constraints；生成物禁手改 + 行号先 grep → SSOT 行号节 + Global Constraints；跨任务接线登记 → 本节表格。

**帧驱动统一注意点**（preview-frames / drag-frames 共同遵守，全部经 frame-kit）：两侧都先 `firstFrame`（两帧 rAF，headless 未渲染过帧时 transition 不启动）；触发动作之后才 `freezeAt(T)`（`getAnimations` 逐个 pause + currentTime）；有 setTimeout 参与的状态（settle 520ms 摘类）在 freezeAt 后 `killPendingTimers`；装饰归一（`normalizeDecorations`：节点微漂 9s/-i s、星尘 37/53 网格）**放在定格之后**——触发引起的重渲染会覆盖此前写入；截图裁 `#canvas` 内容框（`canvasClip`，设计侧扣稿架边框）；门槛一律 `pixelDiffRatio ≤ 0.001`。

---

### 任务 1：Medium 轨道视图（= §7.5 任务 4.1）

**Files:**
- Create: `src/m3x/shell/OrbitView.tsx`、`src/m3x/tests/orbitView.test.tsx`
- Modify: `src/m3x/shell/World.tsx`（`#orbit` 静态骨架换成 `<OrbitView constellations={constellations} onOpenNode onOpenTool/>`，容器 id 与空态文案迁入组件，DOM 契约不变）、`src/m3x/App.tsx`（World 接 `onOpenTool={(toolId, projectId) => nav.openTool(toolId, projectId)}`）、`src/m3x/fixture/DesignFixturePage.tsx`（新增 `l2.orbit-detail` 分支，见 Step 5）、`tests/design-parity/states.ts`（追加 `l2.orbit-detail`）

**Interfaces:**
- Consumes: `ConstellationVM/NodeVM`（第 3 期 VM，字段即 SSOT 字面量）；`FIXED_TOOLS`（`viewmodels.ts`——SSOT `renderOrbit` 读全局 `TOOLS` 字面量，App 等价物就是它；`t.s` = `ToolVM.sub`，第 3 期裁定 2 的「产品与固定装置同一组固定值」）；`acc`；`Icon`
- Produces:

```ts
export function OrbitView(props: {
  constellations: ConstellationVM[]
  onOpenNode?: (sessionId: string, projectId: string) => void
  onOpenTool?: (toolId: string, projectId: string) => void
}): JSX.Element
// 渲染 <div id="orbit">（#orbit/#orbitTrack/#orbitRow/#orbitDetail 四个 id 与层级照 SSOT L1123-1129，
// .orbit-line 空杆照留；detail===null 时 #orbitDetail 带 .empty + 空态文案逐字）。
```

**移植对照**（逐函数，只给签名与出处，不抄组件体）：
- `renderOrbit`（L2103-2132）：每项目一行 `.orbit-proj`（`.orbit-proj-label`，title=项目名）+ 每会话一枚 `button.orb-node.<st>`（run 加 `lg`；`data-orb`、`--na`、title=节点题；内部 `span.ring` + `span.node-ava`（`n.icon`）+ `span.node-t` + `span.node-meta`（`prov-chip` + 非零才渲染 `unread-badge`））+ `.orb-tools`（每工具一枚 `button.orb-tool`：`data-orbtool`、`--na:acc(t.a)`、title=`名 · sub`、`t.icon`）。click：`[data-orb]` → setDetail（nodeById 等价 = `findNodeVM`）；`[data-orbtool]` → `onOpenTool(toolId, 第一个星座 id)`（SSOT `openTool(id, PROJECTS[0])` 原样，与第 3 期裁定④同源）。
- `orbitDetail(n, p)`（L2133-2145）：详情 = 内部 state `{node, proj} | null`；渲染时移除 `.empty`、容器 `--na`；`od-head`（`od-ava` 图标 + `od-t`（title）+ `od-meta`：`prov-chip` + **`{p.name} · {n.msgs} 条`** 拼接 + statuschip 三态：run→`ok`运行中 / attn→`warn`需注意 / 其余→`off`空闲）+ `button[data-od-open]`（`btn btn-filled sm`，`i-maximize`，文案「zoom 进入」）→ `onOpenNode`；`od-body` = `n.sub || ''`。**panein 动画重启**（L2144 三连：`animation='none' → offsetHeight → animation='panein 300ms cubic-bezier(0,0,0,1) both'`）在 `useLayoutEffect` + ref 直接操作（与 nav 的 classList 裁定同款；每次切 detail 都重启，无 RM 分支——SSOT 原样）。
- `orbitDrag`（L2146-2150）：effect 里对 `#orbitTrack` 绑 pointerdown（记 startX/scrollLeft、加 `.dragging`）+ document pointermove（`scrollLeft = sl − dx`）/pointerup（摘 `.dragging`）；元素缺失安全跳过（useM3xNav 的 dom() 同款守卫）。

**模板结构对照**（手抄期望 DOM 的依据，W1 逐元素比这条）：

```
#orbitRow（每项目一行）
.orbit-proj
├─ span.orbit-proj-label（title=项目名）
├─ button.orb-node.<st>[data-orb][title] × 会话数（run 追加 lg）
│   ├─ span.ring
│   ├─ span.node-ava > svg.ic.s16 > use#<n.icon>
│   ├─ span.node-t（title=节点题）
│   └─ span.node-meta > span.prov-chip + span.unread-badge（unread 非零才渲染）
└─ .orb-tools > button.orb-tool[data-orbtool][title] × 5（svg.ic.s20 > use#<t.icon>）

#orbitDetail（detail 态，.empty 移除、容器 --na）
└─ .od-head
   ├─ span.od-ava > svg.ic.s18 > use#<icon>
   ├─ span（flex:1;min-width:0）
   │  ├─ span.od-t（title=节点题）
   │  └─ span.od-meta（display:flex;margin-top:2px）
   │     ├─ span.prov-chip
   │     ├─ span.node-msgs（"{p.name} · {n.msgs} 条"）
   │     └─ span.statuschip.ok|warn|off（运行中/需注意/空闲）
   └─ button.btn.btn-filled.sm[data-od-open]（svg.ic.s16 use#i-maximize + 文本「zoom 进入」）
└─ .od-body（{n.sub || ''}）
```

- [ ] **Step 1 写失败测试**（`orbitView.test.tsx`，vitest + jsdom）：`renderToStaticMarkup` 与手抄期望 DOM 相等（orb-node 的 st class/run 加 lg/--na/title、unread 条件、orb-tools 五件 icon/accent/title=`名 · sub`）；点击 orb-node 后 detail DOM（`.empty` 移除、od-meta 的 `p.name · msgs 条` 拼接、statuschip 三态映射表逐态断言、od-open 按钮存在与文案、空态文案消失）；od-open click → `onOpenNode(sessionId, projectId)` 恰一次；orb-tool click → `onOpenTool(toolId, 第一个星座 id)`；0 项目时 `#orbitRow` 无行。
- [ ] **Step 2 跑** `npx vitest run src/m3x/tests/orbitView.test.tsx` → FAIL（模块不存在）。
- [ ] **Step 3 最小实现** `OrbitView.tsx` + World 换装 + App/fixture 接线。
- [ ] **Step 4 跑** → PASS；`npm run test:client` 回归——`world.test` 对 `#orbit` 容器的断言随换装更新（改断言不改纪律：四个 id 与空态文案逐字不变）。
- [ ] **Step 5 fixture 分支 + 对账状态登记**。DesignFixturePage（该文件可编辑，非追加-only）新增分支——全接线组合，与 c24 状态同款写法：

```tsx
{(state === 'l2.orbit-detail' || state === 'l2.preview-ring') && (
  <>
    <CanvasTopBar />
    <Stars />
    <World constellations={constellations} level={2}
      onOpenProject={nav.openProject} onOpenNode={(id) => nav.openNode(id)}
      onOpenTool={(t, p) => nav.openTool(t, p)} />
  </>
)}
```

`tests/design-parity/states.ts` 追加（只追加）：

```ts
{
  // Medium 轨道视图 + 详情面板（renderOrbit L2103-2132 / orbitDetail L2133-2145，任务 4.1）。
  // #orbit 仅 medium 显示（s03 切片），expanded/compact 两侧一致 display:none → isolateRoot
  // 全透明回退、W3 记 0（l2.world@medium 同款口径），只登记 medium 避免整幅透明的无效用例。
  // renderOrbit 在 SSOT init() 已跑（L2898），#orbitRow 两侧同源；详情态由两侧同一段 interact
  // 点第一个 orb-node 呈现——App 侧走真实 click → OrbitView 内部 state，不手写 class 冒充
  // （l1.project「走引擎」同一纪律）；panein 过渡由 freeze 的 getAnimations().finish() 推到终态。
  id: 'l2.orbit-detail', sizes: ['medium'], root: '#orbit',
  interact: "document.querySelector('#orbitRow [data-orb]').click();",
},
```
- [ ] **Step 6 跑** `npm run parity --workers=2 -- --grep l2.orbit-detail`（1 档 × 4 主题 = 4 用例）→ 全过。
- [ ] **Step 7 Commit**: `feat(m3x): Medium 轨道视图与详情面板（l2.orbit-detail 对账过）`

---

### 任务 2：Expanded 预览环（= §7.5 任务 4.2）

**Files:**
- Create: `src/m3x/shell/PreviewRing.tsx`、`src/m3x/tests/previewRing.test.tsx`、`tests/design-parity/frame-kit.ts`、`tests/design-parity/preview-frames.spec.ts`
- Modify: `src/m3x/shell/Node.tsx`（mouseenter/leave 绑定，hover 层）、`src/m3x/shell/Constellation.tsx`（`preview` 透传）、`src/m3x/shell/World.tsx`（挂 `<PreviewRing/>` 于 FabMenu 之后 = SSOT L1138 位置；持 ref 组装控制器内部闭环；透传给 Constellation）、`tests/design-parity/zoom-frames.spec.ts`（firstFrame/freezeAt/normalizeDecorations/canvasClip 改 import frame-kit——例外已申报）、`src/m3x/fixture/DesignFixturePage.tsx`（`l2.preview-ring` 分支，任务 1 的 snippet 已含）、`tests/design-parity/states.ts`（追加 `l2.preview-ring`）

**Interfaces:**
- Consumes: `findNodeVM`（`useM3xNav` 已导出，nodeById 等价物）；World 既有 `constellations/onOpenNode/onOpenProject`
- Produces:

```ts
export type PreviewRingController = {
  show(el: Element, nodeId: string): void   // prShowFor（L2065-2083；el 参数 SSOT 未用，保留签名）
  hideSoon(): void                          // prHideSoon（L2097，220ms）
  hide(): void                              // prHide（L2098，立即摘 .show 并复位）
}
export function PreviewRing(props: {
  projects: ConstellationVM[]
  onOpenNode?: (sessionId: string, projectId: string) => void
  onOpenProject?: (projectId: string) => void
  ref?: Ref<PreviewRingController>          // useImperativeHandle；World 持 ref 组装控制器
}): JSX.Element
```

**移植对照**：
- `prShowFor`（L2065-2083）：档位守卫（仅 expanded，L2066）；容器 `--na` + innerHTML 模板逐元素——`pr-head`（`pr-ava` 图标 s18 + `pr-t` title）、`pr-meta`（`prov-chip` + **`p.name`**（星座名，不是 msgs 条数——与 od-meta 不同，评审易混点）+ 条件 `unread-badge`（内联 `--na`）+ statuschip 三态）、`pr-body`（`n.sub||''`）、`pr-actions` 两钮 `data-pr-open`「进入节点」（btn-filled sm）→ `onOpenNode`、`data-pr-proj`「聚焦星座」（btn-text sm）→ `onOpenProject`，两钮点击先 `hide()`；首显定位 `r0.width*0.62 / r0.height*0.42`（L2079，仅 `prX===0&&prY===0` 时）；清 `prT` 定时器、`.show`、启动 rAF 循环。
- `prLoop/prMove/prHideSoon/prHide`（L2084-2098）：rAF 循环直接写 `style.left/top`（与 nav 的 DOM 直操裁定同款，不进 React 状态）；`prMove` 绑 `#l2` 的 mousemove（effect 里 `getElementById('l2')`，缺失安全跳过），clamp `min(w−280, max(8, x+22)) / min(h−190, max(8, y+18))`（L2093-2094）；`pr` 自身 mouseenter 清定时器 / mouseleave hideSoon（L2100-2101）；`aria-hidden="true"` 保留。
- 实现注记（等价 SSOT 归零语义，随任务报告申报）：App 的 `show()` 在 ring 不可见时一律重新初始化位置——SSOT 靠 `prHide` 把 `prX/prY` 归零达成，而导航引擎既有 `prHide`（第 3 期占位）只摘 `.show`；此注记覆盖「引擎隐藏后再显」的路径，对 SSOT 全部既有流等价。

**模板结构对照**：

```
#previewRing.show（容器 style --na:acc(n.a)；aria-hidden="true" 保留）
├─ .pr-head
│   ├─ span.pr-ava > svg.ic.s18 > use#<n.icon>
│   └─ .pr-t（title=节点题，文本=节点题）
├─ .pr-meta
│   ├─ span.prov-chip（n.provider）
│   ├─ span.node-msgs（★ 星座名 p.name——不是 msgs 条数，与 od-meta 不同）
│   ├─ [span.unread-badge（unread 非零才渲染，内联 style --na）]
│   └─ span.statuschip.ok|warn|off（运行中/需注意/空闲）
├─ .pr-body（{n.sub || ''}）
└─ .pr-actions
    ├─ button.btn.btn-filled.sm[data-pr-open]（文本「进入节点」→ onOpenNode）
    └─ button.btn.btn-text.sm[data-pr-proj]（文本「聚焦星座」→ onOpenProject）
```

- [ ] **Step 1 写失败测试**（`previewRing.test.tsx`，vitest + jsdom + fake timers）：static markup 与手抄模板相等（statuschip 三态表、unread 条件与内联 `--na`、pr-actions 两钮文案与 data 属性、pr-meta 是星座名）；`show()` → `.show` 类 + 容器 `--na` + 内容；size=medium 时 `show()` no-op；两钮 click → 对应回调恰一次 + 类摘除；`hideSoon` 220ms 后 hide（fake timers）；`hide()` 立即摘类；`hide()` 后再 `show()` 位置重新初始化（可观察行为：style.left 被重写）。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现** PreviewRing + World 内部闭环 + Node hover 层（mouseenter → `preview?.show(el, id)`；mouseleave → `preview?.hideSoon()`；`preview` prop 三级透传 World→Constellation→Node）。
- [ ] **Step 4 跑** → PASS；`frame-kit.ts` 抽出（`firstFrame`/`freezeAt`/`killPendingTimers`/`normalizeDecorations`/`canvasClip`，自 zoom-frames 原样搬家并 export——`killPendingTimers` 是 freeze.ts 清定时器手法的函数化，供任务 3 用）；zoom-frames 改 import 后 `npx playwright test tests/design-parity/zoom-frames.spec.ts` 回归（转正 2 序列 × 5 帧仍过）。
- [ ] **Step 5 对账状态登记**（`states.ts` 追加）：

```ts
{
  // Expanded 预览环（prShowFor/prLoop/prMove/prHide L2064-2101，任务 4.2）。仅 expanded：
  // prShowFor 档位守卫（L2066），compact 另有 s20 切片 display:none!important 兜底。
  // interact 两侧同段执行（Review Focus 1）：mouseenter 呈现 show 态 + mousemove 定目标 +
  // left/top 同值归一 + 就地取消 pending rAF——prLoop 冻不住（getAnimations 只冻 CSS 过渡），
  // 两侧帧数不同落点必不同；与 c24-l2 轨道行归一同一既有做法，App 侧同值写入为等值写。
  // CSS 过渡（scale/opacity）由 freeze 的 getAnimations().finish() 推到终态。
  id: 'l2.preview-ring', sizes: ['expanded'], root: '#previewRing',
  interact: "const n=document.querySelector('#world .node'); const l2=document.getElementById('l2'); n.dispatchEvent(new MouseEvent('mouseenter')); l2.dispatchEvent(new MouseEvent('mousemove',{clientX:l2.getBoundingClientRect().left+300,clientY:l2.getBoundingClientRect().top+200})); const pr=document.getElementById('previewRing'); pr.style.left='300px'; pr.style.top='200px'; for(let i=requestAnimationFrame(function(){});i>0;i--)cancelAnimationFrame(i);",
},
```
- [ ] **Step 6 跑** `npm run parity --workers=2 -- --grep l2.preview-ring`（1 档 × 4 主题 = 4 用例）→ 全过。
- [ ] **Step 7 W4 悬停定格帧**（`preview-frames.spec.ts`，判据「悬停后 0 / 100 / 250ms 三帧像素一致」，门槛 `pixelDiffRatio ≤ 0.001`，复用 frame-kit）：

| 序列 | arrive | trigger | 帧 |
|---|---|---|---|
| hover-ring | 无（L2 稳定态） | 两侧同参数 mouseenter + mousemove（interact 去掉归一段） | T ∈ {0, 100, 250} |

流程：`firstFrame` → trigger → `freezeAt(T)` → `normalizeDecorations` + 归一 ring left/top（两侧同值，定格后写）→ 截 `#canvas` 比。App 侧走 `state=l2.world`（World 内部闭环让 hover 直接可用，无需 `__m3xNav`）；视口 = 设计侧 `#canvas` 内容区（zoom-frames openAppSide 同款，顺带修掉其注释自报的视口隐患）。申报：spring left/top 不参与逐帧比，入场 scale/opacity 参与。
- [ ] **Step 8 Commit**: `feat(m3x): Expanded 预览环（对账 + W4 悬停定格帧 3 帧全过）`

---

### 任务 3：拖动重排与长按（= §7.5 任务 4.3）

**Files:**
- Create: `src/m3x/shell/nodeDrag.ts`、`src/m3x/tests/nodeDrag.test.ts`、`tests/design-parity/drag-frames.spec.ts`
- Modify: `src/m3x/shell/Node.tsx`（pointerdown 拖动层 + 长按）、`src/m3x/shell/Constellation.tsx` / `World.tsx`（`onSaveNodePosition` 透传）、`src/m3x/shell/useCanvasActions.ts`（新增 `onNodeMoved`）、`src/m3x/App.tsx`（World 接 `onSaveNodePosition` + `layoutVersion` 重算）、`X1-412-DEVIATIONS.md`（追加 PROP-008）

**Interfaces:**
- Consumes: Node 的 `preview` 控制器（任务 2；拖动 mm 里 `preview?.hide()` = SSOT mm 的 `prHide()`）；`_moved` 判定（Node.tsx 既有 `MovableArticle` 类型，click 抑制已就位）
- Produces:

```ts
// nodeDrag.ts（纯函数；阈值 L2025 / clamp L2027-2028 / 长按 L2055-2056）
export const DRAG_THRESHOLD_PX = 6       // L2025：|dx|+|dy| < 6 不算拖
export const LONG_PRESS_MS = 450         // L2055
export const LONG_PRESS_CANCEL_PX = 8    // L2056
export function clampDragPos(ox: number, oy: number, dx: number, dy: number,
  fieldW: number, fieldH: number, nodeW: number, nodeH: number): { nx: number; ny: number }
// nx∈[-40, fieldW-nodeW+40]，ny∈[-24, fieldH-nodeH+24]（L2027-2028 原式）
export function dragPxToLayoutPos(nxPx: number, nyPx: number, fieldW: number, fieldH: number):
  { nx: number; ny: number } | null
// px→%（nx/fieldW*100，round2 同 viewmodels；字段宽/高为 0 → null）
export type SaveNodePosition = (nodeId: string, projectId: string, nx: number, ny: number) => void
// useCanvasActions 新增：
onNodeMoved(nodeId: string, projectId: string, nx: number, ny: number): void
// loadLayout() 浅合并 nodes（accent 取当前 VM 值保留），saveLayout 一次写入；不改 projects、
// 不动 loadLayout() 返回值（第 3 期裁定 6 与 deferred minor 的浅克隆纪律）
```

**移植对照**：
- `onNodeDown`（L2015-2043）：button≠0 忽略；`.node-more/.menu` 目标忽略；仅 expanded（L2018）；`fr/nr` 取 rect 记 `ox/oy`；mm 里过阈值（L2025）后 `el._moved=true`、加 `.dragging`、`transition='none'`、clamp（L2027-2028）后写 px left/top、`preview?.hide()`；up 里摘 `.dragging`、恢复 transition、加 `.settle`、520ms 摘（SSOT 原样，RM 同处理）、60ms 后清 `_moved`。document 级监听 pointerdown 时挂、up 时摘（SSOT 同款）。持久化：**up 且 moved 时** `dragPxToLayoutPos(nx, ny, fr.width, fr.height)` → `onSaveNodePosition`（一次写入，Review Focus 3）。
- `armLongPress`（L2045-2061）：`_lpBound` 一次性绑定守卫照搬；仅 compact（L2048）；450ms（L2055）→ `onBubbleRequest`（第 8 期气泡，回调占位——Node 既有 prop，长按与 compact dblclick 汇同一回调）；移动 >8px（L2056）或抬起取消。

- [ ] **Step 1 写失败测试**（`nodeDrag.test.ts` + Node 交互用例，vitest + jsdom + fake timers）：`clampDragPos` 逐值表格（左界 -40、右界 fieldW−nodeW+40、上 -24、下同式、中间值）；`dragPxToLayoutPos`（0→0、100/400→25、33.333…→round2 两位、字段 0→null）；档位矩阵——仅 expanded 可拖（medium/compact 下 pointer 序列无 `.dragging`）、仅 compact 长按（expanded 长按不触发）；拖动交互（pointerdown+move≥6px → `.dragging` + px 位置 + `preview.hide()` 被调；up → `.settle`、520ms 摘、`onSaveNodePosition` 以 % 被调恰一次；<6px 不拖不落盘）；长按（compact + 450ms → `onBubbleRequest` 一次；提前抬起或移动 >8px 不触发）；`onNodeMoved` 合并写入且 accent 保留、projects 不动、`loadLayout()` 返回值未被改。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现**：nodeDrag 纯函数 → Node pointer 层（SSOT 原样时序）→ `useCanvasActions.onNodeMoved` → App 接线——`constellations` 的 useMemo 现在不依赖 layout（App.tsx 既有依赖数组），加 `layoutVersion` state 进依赖数组，World 的 `onSaveNodePosition` 包装 = `canvas.onNodeMoved(id, pid, nx, ny)` + `setLayoutVersion(v => v+1)`——VM 真值与落盘一致（Review Focus 3）。
- [ ] **Step 4 跑** → PASS；`npm run test:client` 回归（nodeMenu/useCanvasActions 既有用例全绿）。
- [ ] **Step 5 登记 PROP-008**（`X1-412-DEVIATIONS.md` 追加一行，「待用户决定」列）：`armLongPress` 在 SSOT 是无调用的死代码（全稿仅定义与守卫两处），App 按其函数语义接到节点 pointerdown（compact 长按 → 气泡回调占位），行为与 SSOT 工件不同、与上位计划 4.3 锁定范围一致。
- [ ] **Step 6 对账帧（判据「拖动中与回弹各 1 帧」）**：`drag-frames.spec.ts` 两条序列（仅 expanded；两侧同参数合成 PointerEvent：down → move(+40,+24) → [up]；复用 frame-kit）：

| 序列 | arrive | trigger | 定格 | 说明 |
|---|---|---|---|---|
| node-drag-mid | 无 | down+move | freezeAt(0) | 拖动态无动画（transition none），两侧静态可比 |
| node-drag-settle | 无 | down+move+up | freezeAt(250) → killPendingTimers → normalizeDecorations | settle 是 CSS 动画（.5s），定格在 250ms；**520ms 摘除定时器必须清**，否则截图瞬间类被摘（W4 教训③） |

App 侧走 `state=l2.world`。申报：固定装置 `l2.world` 不接 `onSaveNodePosition`（WorldState 追加-only 不能改；落盘正确性由 nodeDrag.test 与产品冒烟钉住，帧比只比拖动/回弹的呈现）。
- [ ] **Step 7 Commit**: `feat(m3x): 节点拖动重排与长按（px↔% 落盘 + 拖动/回弹定格帧）`

---

### 任务 4：收尾（= §7.5 任务 4.4，主会话原生执行）

- [ ] 全门禁：`npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity --workers=2 && npm run geometry && npm run reachability`。
- [ ] `git fetch origin && git rebase main` 后重跑。
- [ ] 结果写入 `X1-412-GATE-RECORD.md` 第 4 期行；上位计划 §7.5 第 4 期表勾选。
- [ ] 把「需用户确认的裁定」三条汇总进下一 CP（CP4）清单；N02/N03 的验收项（对账通过、W4 悬停三帧、拖动/回弹两帧、px↔% 单测、档位守卫矩阵）逐条核对门禁覆盖。

## 新增对账与测试总览

| 类别 | 条目 | 数量 |
|---|---|---|
| 对账状态（states.ts 追加） | `l2.orbit-detail`（medium）、`l2.preview-ring`（expanded） | 2 状态 = 8 用例（各 1 档 × 4 主题） |
| W4 定格帧 | preview-frames（悬停 0/100/250ms）+ drag-frames（拖动中、回弹） | 3 + 2 = 5 用例 |
| 单测 | orbitView / previewRing / nodeDrag | 3 文件 ≈ 30 断言 |
| 偏差登记 | PROP-008（死代码接线） | 1 行（追加） |

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 4 期表 4.1–4.4 逐项 → 任务 1/2/3/4 一一对应；4.1 的三个来源（renderOrbit L2103-2132 / orbitDetail L2133-2145 / 轨道拖动 L2146-2150）全在任务 1 移植对照；4.2 判据「对账通过 + W4 悬停 0/100/250ms」→ 任务 2 Step 5/7；4.3 判据「px↔% 换算单测 + 仅 expanded 可拖、仅 compact 长按」与对账「拖动中与回弹各 1 帧」→ 任务 3 Step 1/6；「松手后把 nx, ny 存回偏好」→ 任务 3 的 pointerup 一次写入 + saveLayout 先例（上位计划锁定范围，非新裁定）。N02/N03 由 4.1/4.2/4.3 的门禁承担。
2. **Step 扫描**：每步一个可检结果；实现步骤只给签名、DOM 对照出处与裁定，组件体不写；每个对账状态都给出两侧可执行的 designSetup/interact 具体串。
3. **类型一致**：`PreviewRingController/SaveNodePosition/clampDragPos/dragPxToLayoutPos/onNodeMoved` 在任务 2/3 定义、仅被接线登记表列出的消费者消费；`FIXED_TOOLS/findNodeVM/acc/saveLayout` 均引用第 3 期已落地签名（viewmodels.ts / useM3xNav.ts 实读核对）；frame-kit 五个导出与 zoom-frames/freeze 既有实现同名同义。
4. **Review Focus**：rAF 弹簧（任务 2 Step 5 interact 归一 + Step 7 申报）、接线登记表（执行拓扑节）、拖动×重渲染（任务 3 Step 3 的 layoutVersion）、死代码接线（任务 3 Step 5 PROP-008）、三处档位守卫（任务 2/3 Step 1 矩阵）。
5. **比例**：计划 317 行（300–450 区间内），对应 9 个新文件、9 个修改文件、13 条新对账/帧用例、1 行偏差登记——无组件体转录（模板结构对照是 SSOT DOM 骨架，不是实现代码）。

**需用户确认的裁定**（随下一 CP 逐项裁定）：
- ① `armLongPress` 是 SSOT 死代码（全稿无调用点）：按上位计划 4.3 锁定范围把其函数语义接到节点 pointerdown（compact、450ms、8px/抬起取消 → `onBubbleRequest`），并登记 PROP-008；若用户裁定不接线，则回退为仅登记、不实现（约十行回退）。
- ② 拖动落盘的换算精度：px→% 按「拖动时 `.const-field` 矩形」换算并 round2 保留两位（与 viewmodels 的 placeProject 同一口径）；落盘时机 = pointerup 且 moved 一次写入。单位与时机是上位计划锁定的范围，**精度取整**是新裁量，请确认。
- ③ 对账口径两处申报（沿用第 3 期既有做法，可打回）：`l2.preview-ring` 的 spring left/top 两侧同值归一 + interact 内就地取消 pending rAF（c24-l2 轨道行归一同款）；W4 悬停帧与拖动帧里 spring 位置不参与逐帧比（入场 scale/opacity、拖动位移、settle 相位参与）。
